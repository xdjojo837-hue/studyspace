import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  ExternalLink,
  FolderPlus,
  Pencil,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { YouTubeEntry } from '../types';
import { PLAYBACK_STATUS_LABELS_TH } from '../types';
import { useMediaLab } from '../context/MediaLabContext';
import { YouTubeUrlImporter } from '../components/YouTubeUrlImporter';
import { YouTubePlayerView } from '../components/YouTubePlayerView';
import { getOpenOnYouTubeUrl, parseYouTubeUrl } from '../utils/youtubeUrl';

export const StudyVideosPage: React.FC = () => {
  const {
    youtubeEntries,
    youtubeCollections,
    updateYouTubeEntry,
    deleteYouTubeEntry,
    addYouTubeCollection,
    renameYouTubeCollection,
    deleteYouTubeCollection,
    pushToast,
  } = useMediaLab();

  const studyEntries = useMemo(
    () => youtubeEntries.filter((e) => e.category === 'study'),
    [youtubeEntries]
  );
  const studyCollections = useMemo(
    () => youtubeCollections.filter((c) => c.category === 'study'),
    [youtubeCollections]
  );

  const [selectedId, setSelectedId] = useState<string | null>(() => studyEntries[0]?.id ?? null);
  const [search, setSearch] = useState('');
  const [collectionFilter, setCollectionFilter] = useState('all');
  const [watchFilter, setWatchFilter] = useState<'all' | 'unwatched' | 'watched'>('all');
  const [newCollectionName, setNewCollectionName] = useState('');
  const [showColManager, setShowColManager] = useState(false);

  // Edit modal state
  const [editing, setEditing] = useState<YouTubeEntry | null>(null);
  const [editUrl, setEditUrl] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [editCollection, setEditCollection] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return studyEntries.filter((e) => {
      if (collectionFilter !== 'all' && e.collection !== collectionFilter) return false;
      if (watchFilter === 'watched' && !e.watched) return false;
      if (watchFilter === 'unwatched' && e.watched) return false;
      if (q) {
        const hay = `${e.title} ${e.subject || ''} ${e.collection} ${e.tags.join(' ')} ${e.notes} ${e.videoId || e.playlistId || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [studyEntries, search, collectionFilter, watchFilter]);

  const activeEntry = useMemo(
    () => studyEntries.find((e) => e.id === selectedId) ?? null,
    [studyEntries, selectedId]
  );

  const openEdit = (entry: YouTubeEntry) => {
    setEditing(entry);
    setEditUrl(entry.originalUrl);
    setEditTitle(entry.title);
    setEditSubject(entry.subject || '');
    setEditCollection(entry.collection);
    setEditTags(entry.tags.join(', '));
    setEditNotes(entry.notes);
    setEditError(null);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const parsed = parseYouTubeUrl(editUrl);
    if (!parsed.valid || !parsed.contentType || !parsed.normalizedUrl) {
      setEditError(parsed.error || 'ลิงก์ YouTube ไม่ถูกต้อง');
      return;
    }
    updateYouTubeEntry(editing.id, {
      contentType: parsed.contentType,
      videoId: parsed.videoId,
      playlistId: parsed.playlistId,
      originalUrl: editUrl.trim(),
      normalizedUrl: parsed.normalizedUrl,
      title: editTitle.trim() || editing.title,
      subject: editSubject.trim() || undefined,
      collection: editCollection || 'ทั่วไป',
      tags: editTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 10),
      notes: editNotes.trim(),
    });
    setEditing(null);
    pushToast('อัปเดตรายการคลิปเรียนแล้ว', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-[#302820]">คลิปสำหรับเรียน (Mode A)</h1>
          <p className="text-sm text-[#87796C]">
            จัดเก็บและทดสอบวิดีโอความรู้และเพลย์ลิสต์ YouTube ด้วยตนเอง (ไม่ดึง metadata หรือ thumbnail อัตโนมัติ)
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowColManager((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D9CFC2] bg-white text-xs font-medium text-[#302820] hover:bg-[#FAF7F2] whitespace-nowrap self-start sm:self-auto"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          จัดการคอลเลกชัน
        </button>
      </div>

      {/* Collection Manager */}
      {showColManager && (
        <div className="bg-white border border-[#E0D7CB] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#302820]">คอลเลกชันคลิปเรียน</h2>
            <button type="button" onClick={() => setShowColManager(false)} aria-label="ปิดจัดการคอลเลกชัน">
              <X className="w-4 h-4 text-[#87796C]" />
            </button>
          </div>
          <div className="flex gap-2 max-w-md">
            <input
              type="text"
              value={newCollectionName}
              onChange={(e) => setNewCollectionName(e.target.value)}
              placeholder="ชื่อคอลเลกชันใหม่ เช่น ชีววิทยา ม.5"
              className="flex-1 px-3 py-2 rounded-lg border border-[#E0D7CB] text-sm"
            />
            <button
              type="button"
              onClick={() => {
                const res = addYouTubeCollection(newCollectionName, 'study');
                if (res.ok) {
                  setNewCollectionName('');
                  pushToast('เพิ่มคอลเลกชันแล้ว', 'success');
                } else {
                  pushToast(res.error || 'เพิ่มคอลเลกชันไม่สำเร็จ', 'error');
                }
              }}
              className="px-4 py-2 rounded-lg bg-[#8B6B52] text-white text-xs font-medium hover:bg-[#74563F] whitespace-nowrap"
            >
              เพิ่ม
            </button>
          </div>
          <div className="divide-y divide-[#F0EAE0] max-h-56 overflow-y-auto">
            {studyCollections.map((c) => (
              <div key={c.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                <input
                  type="text"
                  defaultValue={c.name}
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (v && v !== c.name) renameYouTubeCollection(c.id, v);
                  }}
                  aria-label={`เปลี่ยนชื่อคอลเลกชัน ${c.name}`}
                  className="px-2 py-1 rounded border border-transparent hover:border-[#E0D7CB] focus:border-[#8B6B52] bg-transparent outline-none flex-1 min-w-0"
                />
                <button
                  type="button"
                  onClick={() => deleteYouTubeCollection(c.id)}
                  aria-label={`ลบคอลเลกชัน ${c.name}`}
                  className="p-1.5 text-[#87796C] hover:text-[#9B4B44]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Importer */}
      <YouTubeUrlImporter
        defaultCategory="study"
        lockCategory
        onAdded={() => {
          setSelectedId(null);
        }}
      />

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Visible YouTube Player */}
        <section className="lg:col-span-7 space-y-3">
          <YouTubePlayerView
            entry={activeEntry}
            playerKey="study"
            contextLabel="study"
            onEditEntry={openEdit}
          />
          {activeEntry?.notes && (
            <div className="bg-white border border-[#E0D7CB] rounded-xl p-4 space-y-1">
              <p className="text-xs font-medium text-[#8B6B52]">บันทึกส่วนตัวของคลิปนี้</p>
              <p className="text-sm text-[#302820] whitespace-pre-wrap leading-relaxed">{activeEntry.notes}</p>
            </div>
          )}
        </section>

        {/* Library List */}
        <aside className="lg:col-span-5 bg-white border border-[#E0D7CB] rounded-2xl p-5 space-y-4">
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#87796C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อคลิป วิชา แท็ก หรือ ID..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E0D7CB] text-sm outline-none focus:border-[#8B6B52]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={collectionFilter}
                onChange={(e) => setCollectionFilter(e.target.value)}
                aria-label="กรองคอลเลกชัน"
                className="px-2.5 py-1.5 rounded-lg border border-[#E0D7CB] bg-white text-xs text-[#302820]"
              >
                <option value="all">ทุกคอลเลกชัน</option>
                {studyCollections.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#F5F1EA]">
                {(
                  [
                    ['all', 'ทั้งหมด'],
                    ['unwatched', 'ยังไม่ดู'],
                    ['watched', 'ดูแล้ว'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setWatchFilter(id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                      watchFilter === id ? 'bg-white text-[#302820] shadow-xs' : 'text-[#87796C]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className="text-xs text-[#87796C] text-center py-8 leading-relaxed">
              ยังไม่มีคลิปเรียนในรายการที่กรอง ลองวางลิงก์ YouTube ด้านบนเพื่อเริ่มต้นทดสอบ
            </p>
          ) : (
            <ul className="divide-y divide-[#F0EAE0] max-h-[540px] overflow-y-auto">
              {filtered.map((item) => {
                const isActive = activeEntry?.id === item.id;
                return (
                  <li
                    key={item.id}
                    className={`py-3.5 px-2 rounded-lg transition-colors space-y-2 ${
                      isActive ? 'bg-[#FBF6EE]' : 'hover:bg-[#FAF7F2]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => updateYouTubeEntry(item.id, { watched: !item.watched })}
                        aria-label={item.watched ? `เปลี่ยน ${item.title} เป็นยังไม่ดู` : `ทำเครื่องหมาย ${item.title} ว่าดูแล้ว`}
                        className="mt-0.5 text-[#8B6B52] shrink-0"
                      >
                        {item.watched ? <CheckCircle2 className="w-4 h-4 text-[#4F7259]" /> : <Circle className="w-4 h-4" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedId(item.id)}
                        className="text-left flex-1 min-w-0 space-y-1"
                      >
                        <p className={`text-sm font-semibold leading-snug ${item.watched ? 'text-[#87796C] line-through' : 'text-[#302820]'}`}>
                          {item.title}
                        </p>
                        <p className="text-xs text-[#87796C] truncate">
                          {[
                            item.contentType === 'playlist' ? 'เพลย์ลิสต์' : 'วิดีโอ',
                            item.collection,
                            item.subject,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        <p className="text-[11px] text-[#87796C]">
                          <span className="font-mono">{item.playlistId || item.videoId}</span>
                          {' · '}
                          <span>{PLAYBACK_STATUS_LABELS_TH[item.lastStatus]}</span>
                        </p>
                        {item.tags.length > 0 && (
                          <p className="text-[11px] text-[#8B6B52] truncate">{item.tags.join(' · ')}</p>
                        )}
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          aria-label={`แก้ไข ${item.title}`}
                          className="p-1.5 text-[#87796C] hover:text-[#302820]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <a
                          href={getOpenOnYouTubeUrl(item)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`เปิด ${item.title} บน YouTube`}
                          className="p-1.5 text-[#87796C] hover:text-[#8B6B52]"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            if (selectedId === item.id) setSelectedId(null);
                            deleteYouTubeEntry(item.id);
                          }}
                          aria-label={`ลบ ${item.title}`}
                          className="p-1.5 text-[#87796C] hover:text-[#9B4B44]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>

      {/* Edit Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 bg-[#302820]/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="แก้ไขรายการคลิปเรียน"
        >
          <form
            onSubmit={handleSaveEdit}
            className="bg-white border border-[#E0D7CB] rounded-2xl p-6 w-full max-w-lg space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#302820]">แก้ไขข้อมูลคลิปเรียน</h3>
              <button type="button" onClick={() => setEditing(null)} aria-label="ปิดหน้าต่างแก้ไข">
                <X className="w-4 h-4 text-[#87796C]" />
              </button>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#302820]">ลิงก์ YouTube</label>
              <input
                required
                value={editUrl}
                onChange={(e) => {
                  setEditUrl(e.target.value);
                  setEditError(null);
                }}
                className="w-full px-3 py-2 rounded-lg border border-[#E0D7CB] text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#302820]">ชื่อเรียกส่วนตัว</label>
              <input
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E0D7CB] text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#302820]">คอลเลกชัน</label>
                <select
                  value={editCollection}
                  onChange={(e) => setEditCollection(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E0D7CB] bg-white text-sm"
                >
                  {studyCollections.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#302820]">รายวิชา</label>
                <input
                  value={editSubject}
                  onChange={(e) => setEditSubject(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E0D7CB] text-sm"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#302820]">แท็ก (คั่นด้วยลูกน้ำ)</label>
              <input
                value={editTags}
                onChange={(e) => setEditTags(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E0D7CB] text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#302820]">บันทึกส่วนตัว</label>
              <textarea
                rows={3}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E0D7CB] text-sm"
              />
            </div>
            {editError && <p className="text-xs text-[#9B4B44]">{editError}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg border border-[#D9CFC2] text-sm"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F]"
              >
                บันทึก
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
