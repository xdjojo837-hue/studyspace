import React, { useMemo, useState } from 'react';
import { ExternalLink, Info, Plus, Trash2 } from 'lucide-react';
import { useMediaLab } from '../context/MediaLabContext';
import { TimerPanel } from '../components/TimerPanel';
import { YouTubePlayerView } from '../components/YouTubePlayerView';
import { YouTubeUrlImporter } from '../components/YouTubeUrlImporter';
import { getOpenOnYouTubeUrl } from '../utils/youtubeUrl';
import { PLAYBACK_STATUS_LABELS_TH } from '../types';

export const YouTubeFocusPage: React.FC = () => {
  const { youtubeEntries, youtubeCollections, deleteYouTubeEntry, setPage } = useMediaLab();

  const focusEntries = useMemo(
    () => youtubeEntries.filter((e) => e.category === 'focus'),
    [youtubeEntries]
  );
  const focusCollections = useMemo(
    () => youtubeCollections.filter((c) => c.category === 'focus'),
    [youtubeCollections]
  );

  const [selectedId, setSelectedId] = useState<string | null>(() => focusEntries[0]?.id ?? null);
  const [collectionFilter, setCollectionFilter] = useState('all');
  const [showImporter, setShowImporter] = useState(false);

  const filtered = useMemo(() => {
    if (collectionFilter === 'all') return focusEntries;
    return focusEntries.filter((e) => e.collection === collectionFilter);
  }, [focusEntries, collectionFilter]);

  const activeEntry = useMemo(
    () => focusEntries.find((e) => e.id === selectedId) ?? null,
    [focusEntries, selectedId]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-[#302820]">YouTube Focus (Mode B)</h1>
          <p className="text-sm text-[#87796C]">
            เปิดเครื่องเล่น YouTube แบบแสดงหน้าจอคู่กับตัวจับเวลา โดยตัวจับเวลาและสื่อทำงานอิสระจากกัน
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowImporter((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F] whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          {showImporter ? 'ซ่อนฟอร์มเพิ่มเพลง' : 'เพิ่มลิงก์ YouTube Focus'}
        </button>
      </div>

      {/* Mandatory Compliance Informational Message */}
      <div className="p-4 rounded-xl bg-[#FBF3E7] border border-[#E6D4B8] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 text-xs text-[#735229]">
        <div className="flex items-start gap-2.5 leading-relaxed">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#8B6B52]" />
          <p>
            การเล่นเพลงจาก YouTube ต้องแสดงเครื่องเล่นวิดีโอไว้บนหน้าจอ หากต้องการฟังเฉพาะเสียง ให้เลือกเพลง MP3
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPage('mp3')}
          className="font-medium underline underline-offset-2 whitespace-nowrap shrink-0 self-start sm:self-auto pl-6 sm:pl-0"
        >
          ไปหน้าเพลง MP3
        </button>
      </div>

      {showImporter && (
        <YouTubeUrlImporter
          defaultCategory="focus"
          lockCategory
          onAdded={() => {
            setShowImporter(false);
          }}
        />
      )}

      {/* Split-screen desktop / vertical stack mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: Independent Study Timer */}
        <section className="lg:col-span-5">
          <TimerPanel sourceContext="youtube_focus" compact />
        </section>

        {/* RIGHT: Visible YouTube Player (Never Hidden) */}
        <section className="lg:col-span-7 space-y-4">
          <YouTubePlayerView
            entry={activeEntry}
            playerKey="focus"
            contextLabel="youtube_focus"
          />

          {/* Collection Filter & Saved Tracks */}
          <div className="bg-white border border-[#E0D7CB] rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#302820]">รายการเพลงและบรรยากาศ YouTube</h2>
              <div className="flex items-center gap-1 overflow-x-auto max-w-full p-0.5 rounded-lg bg-[#F5F1EA]">
                <button
                  type="button"
                  onClick={() => setCollectionFilter('all')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                    collectionFilter === 'all' ? 'bg-white text-[#302820] shadow-xs' : 'text-[#87796C]'
                  }`}
                >
                  ทั้งหมด
                </button>
                {focusCollections.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCollectionFilter(c.name)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                      collectionFilter === c.name ? 'bg-white text-[#302820] shadow-xs' : 'text-[#87796C]'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>

            {filtered.length === 0 ? (
              <p className="text-xs text-[#87796C] text-center py-6">
                ยังไม่มีเพลงหรือเพลย์ลิสต์ YouTube ในหมวดนี้ กด &quot;เพิ่มลิงก์ YouTube Focus&quot; เพื่อบันทึก Lofi, Jazz, Rain หรือ Classical
              </p>
            ) : (
              <ul className="divide-y divide-[#F0EAE0] max-h-72 overflow-y-auto">
                {filtered.map((item) => {
                  const isActive = activeEntry?.id === item.id;
                  return (
                    <li
                      key={item.id}
                      className={`py-2.5 px-2 rounded-lg flex items-center justify-between gap-3 ${
                        isActive ? 'bg-[#FBF6EE]' : 'hover:bg-[#FAF7F2]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedId(item.id)}
                        className="text-left flex-1 min-w-0 space-y-0.5"
                      >
                        <p className="text-sm font-medium text-[#302820] truncate">{item.title}</p>
                        <p className="text-xs text-[#87796C] truncate">
                          {item.contentType === 'playlist' ? 'เพลย์ลิสต์' : 'วิดีโอ'} · {item.collection} ·{' '}
                          {PLAYBACK_STATUS_LABELS_TH[item.lastStatus]}
                        </p>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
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
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
