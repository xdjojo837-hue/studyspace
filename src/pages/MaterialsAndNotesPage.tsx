import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  Eye,
  FolderOpen,
  Link2,
  Loader2,
  NotebookPen,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { DriveAttachment, Material, StudyNote } from '../types';
import { MATERIAL_CATEGORY_LABELS_TH } from '../types';
import {
  deleteNote,
  listMaterials,
  listNotes,
  saveNote,
} from '../services/firestore/academicService';
import { buildAttachmentFromManualUrl } from '../services/google-drive/driveService';
import { isSafeHttpUrl } from '../utils/drive';
import { formatThaiDate } from '../utils/thaiDate';
import { ConfirmDialog, EmptyState, LoadingRows } from '../components/ui/Common';
import { getThaiErrorMessage } from '../services/firebase/config';

/**
 * Lightweight safe Markdown preview rendered purely with React elements (no raw HTML injection).
 */
const SafeMarkdownPreview: React.FC<{ content: string }> = ({ content }) => {
  if (!content.trim()) {
    return <p className="text-sm text-[#87796C] italic">ยังไม่มีเนื้อหาสำหรับแสดงตัวอย่าง</p>;
  }
  const lines = content.split('\n');
  return (
    <div className="space-y-2 text-sm text-[#302820] leading-relaxed">
      {lines.map((line, i) => {
        if (line.startsWith('### ')) {
          return <h4 key={i} className="text-base font-semibold pt-2">{line.slice(4)}</h4>;
        }
        if (line.startsWith('## ')) {
          return <h3 key={i} className="text-lg font-semibold pt-2">{line.slice(3)}</h3>;
        }
        if (line.startsWith('# ')) {
          return <h2 key={i} className="text-xl font-bold pt-2">{line.slice(2)}</h2>;
        }
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <div key={i} className="flex gap-2 pl-2">
              <span className="text-[#8B6B52]">•</span>
              <span>{line.slice(2)}</span>
            </div>
          );
        }
        if (line.startsWith('> ')) {
          return (
            <blockquote key={i} className="border-l-2 border-[#B18B6A] pl-3 text-[#6A5D52] italic">
              {line.slice(2)}
            </blockquote>
          );
        }
        if (!line.trim()) return <div key={i} className="h-2" />;
        return <p key={i}>{line}</p>;
      })}
    </div>
  );
};

export const MaterialsAndNotesPage: React.FC = () => {
  const { user, subjects, homeworkTasks, memberships, pushToast } = useApp();
  const [tab, setTab] = useState<'notes' | 'materials'>('notes');
  const [materials, setMaterials] = useState<(Material & { classroomName: string })[]>([]);
  const [notes, setNotes] = useState<StudyNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Editor state
  const [editingNoteId, setEditingNoteId] = useState<string | undefined>(undefined);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteSubjectId, setNoteSubjectId] = useState('');
  const [noteSubject, setNoteSubject] = useState('');
  const [noteTaskId, setNoteTaskId] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteLinks, setNoteLinks] = useState<DriveAttachment[]>([]);
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [newLinkName, setNewLinkName] = useState('');
  const [previewMode, setPreviewMode] = useState(false);

  const [dirty, setDirty] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [lastSavedText, setLastSavedText] = useState('');
  const [pendingSwitchAction, setPendingSwitchAction] = useState<(() => void) | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);
  const activeNoteIdRef = useRef<string | undefined>(undefined);
  const savingInFlightRef = useRef(false);
  const pendingResaveRef = useRef(false);

  const draftSignature = useMemo(
    () =>
      JSON.stringify([
        noteTitle.trim(),
        noteSubjectId,
        noteSubject.trim(),
        noteTaskId,
        noteContent,
        noteLinks,
      ]),
    [noteTitle, noteSubjectId, noteSubject, noteTaskId, noteContent, noteLinks]
  );
  const latestDraftSigRef = useRef(draftSignature);
  latestDraftSigRef.current = draftSignature;

  useEffect(() => {
    if (!user) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [noteList, ...classMats] = await Promise.all([
          listNotes(user.uid).catch(() => [] as StudyNote[]),
          ...memberships.slice(0, 12).map(async (m) => {
            const list = await listMaterials(m.classroomId).catch(() => [] as Material[]);
            return list.map((item) => ({ ...item, classroomName: m.classroomName }));
          }),
        ]);
        if (!active) return;
        setNotes(noteList);
        setMaterials(classMats.flat());
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [user, memberships]);

  const persistCurrentNote = useCallback(
    async (silent = false) => {
      if (!user || !noteTitle.trim()) return;
      if (savingInFlightRef.current) {
        pendingResaveRef.current = true;
        return;
      }
      savingInFlightRef.current = true;
      const capturedSig = latestDraftSigRef.current;
      const targetId = activeNoteIdRef.current;
      setSavingNote(true);
      try {
        const subj = subjects.find((s) => s.id === noteSubjectId);
        const task = homeworkTasks.find((t) => t.id === noteTaskId);
        const saved = await saveNote(user.uid, {
          id: targetId,
          title: noteTitle.trim(),
          subjectId: subj?.id ?? '',
          subject: subj?.name || noteSubject.trim(),
          linkedTaskId: task?.id ?? '',
          linkedTaskTitle: task?.title ?? '',
          content: noteContent,
          externalLinks: noteLinks,
        });
        activeNoteIdRef.current = saved.id;
        setEditingNoteId(saved.id);
        setNotes((prev) =>
          prev.some((n) => n.id === saved.id)
            ? prev.map((n) => (n.id === saved.id ? saved : n))
            : [saved, ...prev]
        );
        if (latestDraftSigRef.current === capturedSig) {
          setDirty(false);
        }
        const hhmm = new Intl.DateTimeFormat('th-TH', {
          timeZone: 'Asia/Bangkok',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date());
        setLastSavedText(`บันทึกล่าสุด ${hhmm} น.`);
        if (!silent) pushToast('บันทึกสมุดโน้ตเรียบร้อยแล้ว', 'success');
      } catch (err) {
        setLastSavedText('บันทึกไม่สำเร็จ กรุณากดบันทึกอีกครั้ง');
        if (!silent) pushToast(getThaiErrorMessage(err), 'error');
      } finally {
        savingInFlightRef.current = false;
        setSavingNote(false);
        if (pendingResaveRef.current) {
          pendingResaveRef.current = false;
        }
      }
    },
    [user, noteTitle, noteSubjectId, noteSubject, noteTaskId, noteContent, noteLinks, subjects, homeworkTasks, pushToast]
  );

  // Debounced autosave (1.5s) when editing an existing/titled note
  useEffect(() => {
    if (!dirty || !noteTitle.trim() || !user || savingNote) return;
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => {
      void persistCurrentNote(true);
    }, 1500);
    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, [dirty, savingNote, draftSignature, noteTitle, user, persistCurrentNote]);

  // Warn before closing tab with unsaved changes
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const clearPendingAutosave = () => {
    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    pendingResaveRef.current = false;
  };

  const applyNewNote = () => {
    clearPendingAutosave();
    activeNoteIdRef.current = undefined;
    setEditingNoteId(undefined);
    setNoteTitle('');
    setNoteSubjectId('');
    setNoteSubject('');
    setNoteTaskId('');
    setNoteContent('');
    setNoteLinks([]);
    setDirty(false);
    setLastSavedText('');
    setPreviewMode(false);
  };

  const applySelectNote = (n: StudyNote) => {
    clearPendingAutosave();
    activeNoteIdRef.current = n.id;
    setEditingNoteId(n.id);
    setNoteTitle(n.title);
    setNoteSubjectId(n.subjectId || '');
    setNoteSubject(n.subject || '');
    setNoteTaskId(n.linkedTaskId || '');
    setNoteContent(n.content);
    setNoteLinks(n.externalLinks || []);
    setDirty(false);
    setLastSavedText('');
    setPreviewMode(false);
  };

  const guardSwitch = (action: () => void) => {
    if (dirty) {
      setPendingSwitchAction(() => action);
    } else {
      action();
    }
  };

  const handleAddExternalLink = () => {
    if (!newLinkUrl.trim()) return;
    try {
      const att = buildAttachmentFromManualUrl(newLinkUrl, newLinkName);
      setNoteLinks((prev) => [...prev, att].slice(0, 8));
      setNewLinkUrl('');
      setNewLinkName('');
      setDirty(true);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'ลิงก์ไม่ถูกต้อง', 'error');
    }
  };

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter((n) =>
      `${n.title} ${n.subject || ''} ${n.linkedTaskTitle || ''} ${n.content}`.toLowerCase().includes(q)
    );
  }, [notes, search]);

  const filteredMaterials = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return materials;
    return materials.filter((m) =>
      `${m.title} ${m.classroomName} ${m.description || ''}`.toLowerCase().includes(q)
    );
  }, [materials, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#302820]">บันทึกส่วนตัว</h2>
          <p className="text-sm text-[#87796C]">
            จดสรุปเนื้อหา ผูกกับรายวิชาและการบ้าน รองรับตัวอย่าง Markdown และบันทึกอัตโนมัติ
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#EBE4DA]/70">
          <button
            type="button"
            onClick={() => setTab('notes')}
            className={`px-4 py-1.5 rounded-md text-xs font-medium ${
              tab === 'notes' ? 'bg-white text-[#302820] shadow-xs' : 'text-[#6A5D52]'
            }`}
          >
            บันทึกส่วนตัว ({notes.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('materials')}
            className={`px-4 py-1.5 rounded-md text-xs font-medium ${
              tab === 'materials' ? 'bg-white text-[#302820] shadow-xs' : 'text-[#6A5D52]'
            }`}
          >
            เอกสารจากกลุ่ม ({materials.length})
          </button>
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-[#87796C] absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={tab === 'notes' ? 'ค้นหาหัวข้อ รายวิชา หรือการบ้านที่เชื่อม...' : 'ค้นหาเอกสารจากกลุ่ม...'}
          className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E0D7CB] bg-white text-sm focus:border-[#8B6B52] outline-none"
        />
      </div>

      {loading ? (
        <LoadingRows count={4} />
      ) : tab === 'notes' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 space-y-3">
            <button
              type="button"
              onClick={() => guardSwitch(applyNewNote)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F]"
            >
              <Plus className="w-4 h-4" />
              สร้างบันทึกใหม่
            </button>

            <div className="bg-white border border-[#E0D7CB] rounded-2xl divide-y divide-[#F5F1EA] max-h-[520px] overflow-y-auto">
              {filteredNotes.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#87796C]">
                  <NotebookPen className="w-6 h-6 mx-auto mb-2 text-[#B18B6A]" />
                  ยังไม่มีบันทึกส่วนตัวที่เก็บไว้
                </div>
              ) : (
                filteredNotes.map((n) => (
                  <div
                    key={n.id}
                    className={`p-4 flex items-start justify-between gap-2 transition-colors ${
                      editingNoteId === n.id ? 'bg-[#FBF6EE]' : 'hover:bg-[#FAF7F2]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => guardSwitch(() => applySelectNote(n))}
                      className="text-left min-w-0 flex-1"
                    >
                      <p className="text-sm font-semibold text-[#302820] truncate">{n.title}</p>
                      <p className="text-xs text-[#87796C] truncate tabular-nums mt-0.5">
                        {n.subject ? `${n.subject} · ` : ''}
                        {formatThaiDate(n.updatedAt)}
                      </p>
                      {n.linkedTaskTitle && (
                        <p className="text-[11px] text-[#8B6B52] truncate mt-0.5">
                          เชื่อมงาน: {n.linkedTaskTitle}
                        </p>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!user) return;
                        try {
                          await deleteNote(user.uid, n.id);
                          setNotes((prev) => prev.filter((item) => item.id !== n.id));
                          if (activeNoteIdRef.current === n.id) applyNewNote();
                          pushToast('ลบบันทึกเรียบร้อยแล้ว', 'success');
                        } catch (err) {
                          pushToast(getThaiErrorMessage(err), 'error');
                        }
                      }}
                      aria-label={`ลบบันทึก ${n.title}`}
                      className="text-[#87796C] hover:text-[#9B4B44] shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void persistCurrentNote(false);
            }}
            className="lg:col-span-8 bg-white border border-[#E0D7CB] rounded-2xl p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[#87796C]">
                {savingNote
                  ? 'กำลังบันทึก...'
                  : dirty
                  ? 'มีการเปลี่ยนแปลงที่ยังไม่บันทึก (ระบบจะบันทึกอัตโนมัติ)'
                  : lastSavedText || 'พร้อมเขียนบันทึก'}
              </div>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F5F1EA]">
                <button
                  type="button"
                  onClick={() => setPreviewMode(false)}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-md text-xs font-medium ${
                    !previewMode ? 'bg-white text-[#302820] shadow-xs' : 'text-[#87796C]'
                  }`}
                >
                  <Pencil className="w-3 h-3" />
                  เขียน
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode(true)}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-md text-xs font-medium ${
                    previewMode ? 'bg-white text-[#302820] shadow-xs' : 'text-[#87796C]'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  ดูตัวอย่าง
                </button>
              </div>
            </div>

            <input
              required
              value={noteTitle}
              onChange={(e) => {
                setNoteTitle(e.target.value);
                setDirty(true);
              }}
              placeholder="หัวข้อบันทึก..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] text-base font-semibold text-[#302820] focus:border-[#8B6B52] outline-none"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={noteSubjectId}
                onChange={(e) => {
                  const id = e.target.value;
                  setNoteSubjectId(id);
                  const found = subjects.find((s) => s.id === id);
                  setNoteSubject(found?.name || '');
                  setDirty(true);
                }}
                aria-label="เลือกรายวิชา"
                className="px-3 py-2 rounded-lg border border-[#E0D7CB] bg-white text-sm"
              >
                <option value="">เชื่อมกับรายวิชา (ไม่บังคับ)</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                value={noteTaskId}
                onChange={(e) => {
                  setNoteTaskId(e.target.value);
                  setDirty(true);
                }}
                aria-label="เชื่อมกับรายการการบ้าน"
                className="px-3 py-2 rounded-lg border border-[#E0D7CB] bg-white text-sm"
              >
                <option value="">เชื่อมกับการบ้าน (ไม่บังคับ)</option>
                {homeworkTasks.slice(0, 60).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>

            {previewMode ? (
              <div className="min-h-[260px] p-4 rounded-xl border border-[#EBE4DA] bg-[#FAF7F2]">
                <SafeMarkdownPreview content={noteContent} />
              </div>
            ) : (
              <textarea
                rows={11}
                value={noteContent}
                onChange={(e) => {
                  setNoteContent(e.target.value);
                  setDirty(true);
                }}
                placeholder="จดสรุปเนื้อหา สูตรสำคัญ รองรับหัวข้อ (#, ##), รายการ (-) และข้อความอ้างอิง (>)"
                className="w-full px-4 py-3 rounded-xl border border-[#E0D7CB] text-sm leading-relaxed focus:border-[#8B6B52] outline-none resize-y"
              />
            )}

            {/* External / Google Drive Links */}
            <div className="space-y-2 pt-2 border-t border-[#F5F1EA]">
              <p className="text-xs font-medium text-[#302820] inline-flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-[#8B6B52]" />
                ลิงก์อ้างอิง / Google Drive ({noteLinks.length}/8)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  value={newLinkName}
                  onChange={(e) => setNewLinkName(e.target.value)}
                  placeholder="ชื่อลิงก์"
                  className="sm:col-span-4 px-3 py-2 rounded-lg border border-[#E0D7CB] text-xs"
                />
                <input
                  value={newLinkUrl}
                  onChange={(e) => setNewLinkUrl(e.target.value)}
                  placeholder="วาง URL เอกสารหรือ Drive"
                  className="sm:col-span-6 px-3 py-2 rounded-lg border border-[#E0D7CB] text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddExternalLink}
                  className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#EBE4DA] text-xs font-medium text-[#302820] hover:bg-[#E0D7CB]"
                >
                  เพิ่มลิงก์
                </button>
              </div>
              {noteLinks.length > 0 && (
                <ul className="space-y-1.5">
                  {noteLinks.map((l, idx) => (
                    <li
                      key={`${l.url}-${idx}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FAF7F2] border border-[#EBE4DA] text-xs"
                    >
                      {isSafeHttpUrl(l.url) ? (
                        <a
                          href={l.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-[#8B6B52] hover:underline truncate"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">{l.name}</span>
                        </a>
                      ) : (
                        <span className="truncate text-[#87796C]">{l.name}</span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setNoteLinks((prev) => prev.filter((_, i) => i !== idx));
                          setDirty(true);
                        }}
                        className="text-[#87796C] hover:text-[#9B4B44]"
                      >
                        ลบ
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingNote || !noteTitle.trim()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F] disabled:opacity-50"
              >
                {savingNote && <Loader2 className="w-4 h-4 animate-spin" />}
                บันทึกทันที
              </button>
            </div>
          </form>
        </div>
      ) : filteredMaterials.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-6 h-6" />}
          title="ยังไม่มีเอกสารจากกลุ่ม"
          description="เมื่อสมาชิกในกลุ่มที่คุณเข้าร่วมแชร์เอกสาร Google Drive รายการจะแสดงที่นี่"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredMaterials.map((m) => (
            <div key={m.id} className="bg-white border border-[#E0D7CB] rounded-xl p-5 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <FolderOpen className="w-5 h-5 text-[#8B6B52] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs text-[#8B6B52] font-medium truncate">
                    {m.classroomName} · {MATERIAL_CATEGORY_LABELS_TH[m.category]}
                  </p>
                  <h3 className="text-sm font-semibold text-[#302820] truncate">{m.title}</h3>
                </div>
              </div>
              {m.description && <p className="text-xs text-[#87796C] line-clamp-2">{m.description}</p>}
              <div className="pt-2 border-t border-[#F5F1EA] flex items-center justify-between text-xs">
                <span className="text-[#87796C] tabular-nums">{formatThaiDate(m.createdAt)}</span>
                <a
                  href={m.webViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#8B6B52] hover:underline"
                >
                  เปิดเอกสาร
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingSwitchAction)}
        title="มีการเปลี่ยนแปลงที่ยังไม่บันทึก"
        description="คุณต้องการเปลี่ยนไปเปิดบันทึกอื่นโดยไม่บันทึกการเปลี่ยนแปลงล่าสุดใช่หรือไม่?"
        confirmLabel="เปลี่ยนโดยไม่บันทึก"
        onConfirm={() => {
          const fn = pendingSwitchAction;
          setPendingSwitchAction(null);
          fn?.();
        }}
        onCancel={() => setPendingSwitchAction(null)}
      />
    </div>
  );
};
