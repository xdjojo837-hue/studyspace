import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  Eye,
  FolderOpen,
  Link2,
  NotebookPen,
  Pencil,
  Pin,
  Plus,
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
import {
  ConfirmDialog,
  EmptyState,
  LoadingRows,
  PrimaryButton,
  SafeImage,
  SearchField,
} from '../components/ui/Common';
import { getThaiErrorMessage } from '../services/firebase/config';

const NOTE_CATEGORIES = ['ทั้งหมด', 'สรุปบทเรียน', 'สูตรสำคัญ', 'เตรียมสอบ', 'ไอเดีย / อื่น ๆ'] as const;

interface NotePrefs {
  pinnedIds: string[];
  categories: Record<string, string>;
}

function loadNotePrefs(uid?: string): NotePrefs {
  if (!uid || typeof localStorage === 'undefined') return { pinnedIds: [], categories: {} };
  try {
    const raw = localStorage.getItem(`studyspace_note_prefs_${uid}`);
    if (!raw) return { pinnedIds: [], categories: {} };
    const parsed = JSON.parse(raw) as Partial<NotePrefs>;
    return {
      pinnedIds: Array.isArray(parsed.pinnedIds) ? parsed.pinnedIds : [],
      categories: parsed.categories && typeof parsed.categories === 'object' ? parsed.categories : {},
    };
  } catch {
    return { pinnedIds: [], categories: {} };
  }
}

function saveNotePrefs(uid: string | undefined, prefs: NotePrefs) {
  if (!uid || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`studyspace_note_prefs_${uid}`, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Lightweight safe Markdown preview rendered purely with React elements (no raw HTML injection).
 */
const SafeMarkdownPreview: React.FC<{ content: string }> = ({ content }) => {
  if (!content.trim()) {
    return <p className="text-sm text-[#887A6D] italic">ยังไม่มีเนื้อหาสำหรับแสดงตัวอย่าง</p>;
  }
  const lines = content.split('\n');
  return (
    <div className="space-y-2 text-sm text-[#342A23] leading-relaxed">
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
              <span className="text-[#795B45]">•</span>
              <span>{line.slice(2)}</span>
            </div>
          );
        }
        if (line.startsWith('> ')) {
          return (
            <blockquote key={i} className="border-l-2 border-[#B58B68] pl-3 text-[#6A5C50] italic">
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
  const [categoryFilter, setCategoryFilter] = useState<string>('ทั้งหมด');
  const [prefs, setPrefs] = useState<NotePrefs>({ pinnedIds: [], categories: {} });

  // Editor state
  const [editingNoteId, setEditingNoteId] = useState<string | undefined>(undefined);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteSubjectId, setNoteSubjectId] = useState('');
  const [noteSubject, setNoteSubject] = useState('');
  const [noteTaskId, setNoteTaskId] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteLinks, setNoteLinks] = useState<DriveAttachment[]>([]);
  const [noteCategory, setNoteCategory] = useState<string>('สรุปบทเรียน');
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

  useEffect(() => {
    setPrefs(loadNotePrefs(user?.uid));
  }, [user?.uid]);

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

  const togglePin = (noteId: string) => {
    setPrefs((prev) => {
      const exists = prev.pinnedIds.includes(noteId);
      const next: NotePrefs = {
        ...prev,
        pinnedIds: exists ? prev.pinnedIds.filter((id) => id !== noteId) : [noteId, ...prev.pinnedIds],
      };
      saveNotePrefs(user?.uid, next);
      return next;
    });
  };

  const setLocalCategory = (noteId: string | undefined, category: string) => {
    setNoteCategory(category);
    if (!noteId) return;
    setPrefs((prev) => {
      const next: NotePrefs = {
        ...prev,
        categories: { ...prev.categories, [noteId]: category },
      };
      saveNotePrefs(user?.uid, next);
      return next;
    });
  };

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
        setPrefs((prev) => {
          const next: NotePrefs = {
            ...prev,
            categories: { ...prev.categories, [saved.id]: noteCategory },
          };
          saveNotePrefs(user.uid, next);
          return next;
        });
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
    [
      user,
      noteTitle,
      noteSubjectId,
      noteSubject,
      noteTaskId,
      noteContent,
      noteLinks,
      noteCategory,
      subjects,
      homeworkTasks,
      pushToast,
    ]
  );

  // Debounced autosave (1.5s)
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
    setNoteCategory('สรุปบทเรียน');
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
    setNoteCategory(prefs.categories[n.id] || 'สรุปบทเรียน');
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
    const list = notes.filter((n) => {
      const cat = prefs.categories[n.id] || 'สรุปบทเรียน';
      if (categoryFilter !== 'ทั้งหมด' && cat !== categoryFilter) return false;
      if (!q) return true;
      return `${n.title} ${n.subject || ''} ${n.linkedTaskTitle || ''} ${n.content}`
        .toLowerCase()
        .includes(q);
    });
    return [...list].sort((a, b) => {
      const ap = prefs.pinnedIds.includes(a.id) ? 1 : 0;
      const bp = prefs.pinnedIds.includes(b.id) ? 1 : 0;
      return bp - ap;
    });
  }, [notes, search, categoryFilter, prefs]);

  const filteredMaterials = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return materials;
    return materials.filter((m) =>
      `${m.title} ${m.classroomName} ${m.description || ''}`.toLowerCase().includes(q)
    );
  }, [materials, search]);

  return (
    <div className="space-y-6">
      {/* Subtle Paper Journal Header */}
      <section className="relative overflow-hidden rounded-2xl border border-[#E6DED3] bg-[#EEE7DD] min-h-[112px] flex items-center">
        <SafeImage
          src="/assets/cafe/cafe_journal_paper.jpg"
          alt="สมุดกระดาษครีมและดินสอบนโต๊ะไม้ในคาเฟ่ยามเช้า"
          containerClassName="!absolute inset-0 w-full h-full"
          className="w-full h-full object-cover object-center"
          overlayClassName="absolute inset-0 bg-gradient-to-r from-[#FFFEFB]/95 via-[#FFFEFB]/88 to-[#FFFEFB]/55"
        />
        <div className="relative z-10 w-full px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-[#342A23] tracking-tight">สมุดบันทึกส่วนตัว</h2>
            <p className="text-sm text-[#6A5C50] mt-0.5">
              จดสรุปเนื้อหา ผูกกับรายวิชาและการบ้าน พร้อมบันทึกอัตโนมัติในพื้นที่กระดาษอ่านสบายตา
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-[10px] bg-[#EEE7DD]/90 border border-[#E6DED3] shrink-0">
            <button
              type="button"
              onClick={() => setTab('notes')}
              className={`cafe-press px-3.5 py-1.5 rounded-[8px] text-xs font-medium whitespace-nowrap ${
                tab === 'notes' ? 'bg-[#FFFEFB] text-[#342A23] shadow-xs' : 'text-[#6A5C50]'
              }`}
            >
              บันทึกส่วนตัว ({notes.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('materials')}
              className={`cafe-press px-3.5 py-1.5 rounded-[8px] text-xs font-medium whitespace-nowrap ${
                tab === 'materials' ? 'bg-[#FFFEFB] text-[#342A23] shadow-xs' : 'text-[#6A5C50]'
              }`}
            >
              เอกสารจากกลุ่ม ({materials.length})
            </button>
          </div>
        </div>
      </section>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder={
            tab === 'notes' ? 'ค้นหาหัวข้อ รายวิชา หรือการบ้านที่เชื่อม...' : 'ค้นหาเอกสารจากกลุ่ม...'
          }
          className="w-full md:max-w-sm"
        />
        {tab === 'notes' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {NOTE_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`cafe-press px-3 py-1.5 rounded-[8px] text-xs font-medium border ${
                  categoryFilter === cat
                    ? 'bg-[#795B45] text-[#FFFEFB] border-[#795B45]'
                    : 'bg-[#FFFEFB] border-[#E6DED3] text-[#6A5C50] hover:bg-[#FAF6F0]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <LoadingRows count={4} />
      ) : tab === 'notes' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 space-y-3">
            <PrimaryButton onClick={() => guardSwitch(applyNewNote)} className="w-full">
              <Plus className="w-4 h-4" />
              สร้างบันทึกใหม่
            </PrimaryButton>

            <div className="cafe-card divide-y divide-[#F5F1EA] max-h-[540px] overflow-y-auto">
              {filteredNotes.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#887A6D]">
                  <NotebookPen className="w-6 h-6 mx-auto mb-2 text-[#B58B68]" />
                  ยังไม่มีบันทึกในหมวดนี้
                </div>
              ) : (
                filteredNotes.map((n) => {
                  const pinned = prefs.pinnedIds.includes(n.id);
                  const cat = prefs.categories[n.id] || 'สรุปบทเรียน';
                  return (
                    <div
                      key={n.id}
                      className={`p-4 flex items-start justify-between gap-2 transition-colors ${
                        editingNoteId === n.id ? 'bg-[#FBF6EE]' : 'hover:bg-[#FAF6F0]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => guardSwitch(() => applySelectNote(n))}
                        className="text-left min-w-0 flex-1"
                      >
                        <div className="flex items-center gap-1.5">
                          {pinned && (
                            <Pin className="w-3 h-3 text-[#795B45] shrink-0 fill-[#795B45]/25" />
                          )}
                          <p className="text-sm font-semibold text-[#342A23] truncate">{n.title}</p>
                        </div>
                        <p className="text-xs text-[#887A6D] truncate tabular-nums mt-0.5">
                          {n.subject ? `${n.subject} · ` : ''}
                          {cat} · {formatThaiDate(n.updatedAt)}
                        </p>
                        {n.linkedTaskTitle && (
                          <p className="text-[11px] text-[#795B45] truncate mt-0.5">
                            เชื่อมงาน: {n.linkedTaskTitle}
                          </p>
                        )}
                      </button>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => togglePin(n.id)}
                          aria-label={pinned ? `เลิกปักหมุด ${n.title}` : `ปักหมุด ${n.title}`}
                          className={`p-1 rounded-md transition-colors ${
                            pinned ? 'text-[#795B45]' : 'text-[#887A6D] hover:text-[#795B45]'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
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
                          className="p-1 rounded-md text-[#887A6D] hover:text-[#B66D62]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            <p className="text-[11px] text-[#887A6D] px-1">
              * การปักหมุดและหมวดบันทึกจัดเก็บเฉพาะอุปกรณ์นี้ เพื่อรักษาความเข้ากันได้ของข้อมูลคลาวด์
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void persistCurrentNote(false);
            }}
            className="lg:col-span-8 cafe-card paper-surface p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[#887A6D]">
                {savingNote
                  ? 'กำลังบันทึก...'
                  : dirty
                  ? 'มีการเปลี่ยนแปลงที่ยังไม่บันทึก (ระบบจะบันทึกอัตโนมัติ)'
                  : lastSavedText || 'พร้อมเขียนบันทึก'}
              </div>
              <div className="flex items-center gap-1 p-1 rounded-[10px] bg-[#F5F1EA]">
                <button
                  type="button"
                  onClick={() => setPreviewMode(false)}
                  className={`cafe-press inline-flex items-center gap-1 px-3 py-1 rounded-[8px] text-xs font-medium ${
                    !previewMode ? 'bg-[#FFFEFB] text-[#342A23] shadow-xs' : 'text-[#887A6D]'
                  }`}
                >
                  <Pencil className="w-3 h-3" />
                  เขียน
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode(true)}
                  className={`cafe-press inline-flex items-center gap-1 px-3 py-1 rounded-[8px] text-xs font-medium ${
                    previewMode ? 'bg-[#FFFEFB] text-[#342A23] shadow-xs' : 'text-[#887A6D]'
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
              className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-base font-semibold text-[#342A23] placeholder:text-[#887A6D]/60 focus:border-[#795B45] outline-none"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={noteCategory}
                onChange={(e) => setLocalCategory(editingNoteId, e.target.value)}
                aria-label="หมวดบันทึก"
                className="px-3 py-2 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm focus:border-[#795B45] outline-none"
              >
                {NOTE_CATEGORIES.filter((c) => c !== 'ทั้งหมด').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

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
                className="px-3 py-2 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm focus:border-[#795B45] outline-none"
              >
                <option value="">เชื่อมรายวิชา (ไม่บังคับ)</option>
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
                className="px-3 py-2 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm focus:border-[#795B45] outline-none"
              >
                <option value="">เชื่อมการบ้าน (ไม่บังคับ)</option>
                {homeworkTasks.slice(0, 60).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>

            {previewMode ? (
              <div className="min-h-[270px] p-5 rounded-xl border border-[#EEE7DD] bg-[#FAF6F0]/70">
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
                className="w-full px-4 py-3.5 rounded-xl border border-[#E6DED3] bg-[#FFFEFB] text-sm leading-relaxed focus:border-[#795B45] outline-none resize-y"
              />
            )}

            {/* External / Google Drive Links */}
            <div className="space-y-2 pt-2 border-t border-[#F5F1EA]">
              <p className="text-xs font-medium text-[#342A23] inline-flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-[#795B45]" />
                ลิงก์อ้างอิง / Google Drive ({noteLinks.length}/8)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  value={newLinkName}
                  onChange={(e) => setNewLinkName(e.target.value)}
                  placeholder="ชื่อลิงก์"
                  className="sm:col-span-4 px-3 py-2 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-xs focus:border-[#795B45] outline-none"
                />
                <input
                  value={newLinkUrl}
                  onChange={(e) => setNewLinkUrl(e.target.value)}
                  placeholder="วาง URL เอกสารหรือ Drive"
                  className="sm:col-span-6 px-3 py-2 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-xs focus:border-[#795B45] outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddExternalLink}
                  className="cafe-press sm:col-span-2 px-3 py-2 rounded-[10px] bg-[#EEE7DD] text-xs font-medium text-[#342A23] hover:bg-[#E6DED3]"
                >
                  เพิ่มลิงก์
                </button>
              </div>
              {noteLinks.length > 0 && (
                <ul className="space-y-1.5">
                  {noteLinks.map((l, idx) => (
                    <li
                      key={`${l.url}-${idx}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] bg-[#FAF6F0] border border-[#EEE7DD] text-xs"
                    >
                      {isSafeHttpUrl(l.url) ? (
                        <a
                          href={l.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-[#795B45] hover:underline truncate"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">{l.name}</span>
                        </a>
                      ) : (
                        <span className="truncate text-[#887A6D]">{l.name}</span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setNoteLinks((prev) => prev.filter((_, i) => i !== idx));
                          setDirty(true);
                        }}
                        className="text-[#887A6D] hover:text-[#B66D62]"
                      >
                        ลบ
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex justify-end">
              <PrimaryButton type="submit" loading={savingNote} disabled={!noteTitle.trim()}>
                บันทึกทันที
              </PrimaryButton>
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
            <div key={m.id} className="cafe-card cafe-card-interactive p-5 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <FolderOpen className="w-5 h-5 text-[#795B45] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs text-[#795B45] font-medium truncate">
                    {m.classroomName} · {MATERIAL_CATEGORY_LABELS_TH[m.category]}
                  </p>
                  <h3 className="text-sm font-semibold text-[#342A23] truncate">{m.title}</h3>
                </div>
              </div>
              {m.description && (
                <p className="text-xs text-[#887A6D] line-clamp-2">{m.description}</p>
              )}
              <div className="pt-2 border-t border-[#F5F1EA] flex items-center justify-between text-xs">
                <span className="text-[#887A6D] tabular-nums">{formatThaiDate(m.createdAt)}</span>
                <a
                  href={m.webViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#795B45] hover:underline"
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
