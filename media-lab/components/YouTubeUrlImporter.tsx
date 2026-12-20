import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Link2, Plus } from 'lucide-react';
import type { MediaCategory } from '../types';
import { findDuplicateEntry, parseYouTubeUrl } from '../utils/youtubeUrl';
import { useMediaLab } from '../context/MediaLabContext';

interface YouTubeUrlImporterProps {
  defaultCategory: MediaCategory;
  lockCategory?: boolean;
  onAdded?: (normalizedUrl: string) => void;
}

export const YouTubeUrlImporter: React.FC<YouTubeUrlImporterProps> = ({
  defaultCategory,
  lockCategory = false,
  onAdded,
}) => {
  const { youtubeEntries, youtubeCollections, addYouTubeEntry, pushToast } = useMediaLab();

  const [urlInput, setUrlInput] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<MediaCategory>(defaultCategory);
  const categoryCollections = useMemo(
    () => youtubeCollections.filter((c) => c.category === category),
    [youtubeCollections, category]
  );
  const [collection, setCollection] = useState<string>(() => categoryCollections[0]?.name || 'ทั่วไป');
  const [subject, setSubject] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [notes, setNotes] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);

  const parsed = useMemo(() => (urlInput.trim() ? parseYouTubeUrl(urlInput) : null), [urlInput]);
  const duplicate = useMemo(
    () => (parsed?.valid ? findDuplicateEntry(youtubeEntries, parsed) : undefined),
    [youtubeEntries, parsed]
  );

  const handleCategoryChange = (next: MediaCategory) => {
    setCategory(next);
    const first = youtubeCollections.find((c) => c.category === next)?.name || 'ทั่วไป';
    setCollection(first);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const check = parseYouTubeUrl(urlInput);
    if (!check.valid || !check.contentType || !check.normalizedUrl) {
      setSubmitError(check.error || 'ลิงก์ YouTube ไม่ถูกต้อง');
      return;
    }
    const dup = findDuplicateEntry(youtubeEntries, check);
    if (dup) {
      setSubmitError(`ลิงก์นี้ถูกบันทึกไว้แล้วในชื่อ "${dup.title}"`);
      return;
    }

    const fallbackTitle =
      check.contentType === 'playlist'
        ? `เพลย์ลิสต์ ${check.playlistId?.slice(0, 12)}`
        : `วิดีโอ ${check.videoId}`;
    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 10);

    addYouTubeEntry({
      contentType: check.contentType,
      videoId: check.videoId,
      playlistId: check.playlistId,
      originalUrl: urlInput.trim(),
      normalizedUrl: check.normalizedUrl,
      title: title.trim() || fallbackTitle,
      category,
      collection: collection || categoryCollections[0]?.name || 'ทั่วไป',
      subject: category === 'study' ? subject.trim() || undefined : undefined,
      tags,
      notes: notes.trim(),
    });

    pushToast(
      `บันทึก${check.contentType === 'playlist' ? 'เพลย์ลิสต์' : 'วิดีโอ'}แล้ว (ยังไม่ยืนยันว่าเล่นได้จนกว่าจะโหลดเครื่องเล่น)`,
      'success'
    );
    setUrlInput('');
    setTitle('');
    setSubject('');
    setTagsInput('');
    setNotes('');
    onAdded?.(check.normalizedUrl);
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white border border-[#E0D7CB] rounded-2xl p-5 space-y-4">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Link2 className="w-4 h-4 text-[#8B6B52]" />
          <h3 className="text-base font-semibold text-[#302820]">นำเข้าลิงก์ YouTube ด้วยตนเอง</h3>
        </div>
        <p className="text-xs text-[#87796C]">
          รองรับ watch?v=, youtu.be/, shorts/, embed/, playlist?list= และ watch?v=...&list= โดยไม่ใช้ YouTube Data API
        </p>
      </div>

      <div className="space-y-1.5">
        <label htmlFor={`yt-url-${defaultCategory}`} className="sr-only">
          ลิงก์ YouTube
        </label>
        <input
          id={`yt-url-${defaultCategory}`}
          type="text"
          value={urlInput}
          onChange={(e) => {
            setUrlInput(e.target.value);
            setSubmitError(null);
          }}
          placeholder="วางลิงก์ YouTube ที่นี่..."
          className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] bg-[#FAF7F2] text-sm text-[#302820] focus:bg-white focus:border-[#8B6B52] outline-none"
        />
        {parsed && !parsed.valid && (
          <p className="text-xs text-[#9B4B44] flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{parsed.error}</span>
          </p>
        )}
        {parsed?.valid && duplicate && (
          <p className="text-xs text-[#A27136] flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>พบลิงก์ซ้ำ: บันทึกไว้แล้วในชื่อ &quot;{duplicate.title}&quot;</span>
          </p>
        )}
        {parsed?.valid && !duplicate && (
          <p className="text-xs text-[#4F7259] flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>
              URL ถูกต้อง · ประเภท: {parsed.contentType === 'playlist' ? 'เพลย์ลิสต์' : 'วิดีโอ'} · ID:{' '}
              <span className="font-mono">{parsed.playlistId || parsed.videoId}</span>
            </span>
          </p>
        )}
        {parsed?.warning && <p className="text-[11px] text-[#87796C]">{parsed.warning}</p>}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <div className="space-y-1">
          <label className="block text-xs font-medium text-[#302820]">ชื่อเรียกส่วนตัว (ไม่ดึงข้อมูลอัตโนมัติ)</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="เช่น สรุป DNA Replication 15 นาที"
            className="w-full px-3 py-2 rounded-lg border border-[#E0D7CB] bg-white text-sm outline-none focus:border-[#8B6B52]"
          />
        </div>

        {!lockCategory && (
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#302820]">หมวดหมู่</label>
            <select
              value={category}
              onChange={(e) => handleCategoryChange(e.target.value as MediaCategory)}
              className="w-full px-3 py-2 rounded-lg border border-[#E0D7CB] bg-white text-sm outline-none focus:border-[#8B6B52]"
            >
              <option value="study">คลิปสำหรับเรียน</option>
              <option value="focus">YouTube Focus (เพลง/บรรยากาศ)</option>
            </select>
          </div>
        )}

        <div className="space-y-1">
          <label className="block text-xs font-medium text-[#302820]">คอลเลกชัน</label>
          <select
            value={collection}
            onChange={(e) => setCollection(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#E0D7CB] bg-white text-sm outline-none focus:border-[#8B6B52]"
          >
            {categoryCollections.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {category === 'study' && (
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#302820]">รายวิชา</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="เช่น ชีววิทยา / ฟิสิกส์"
              className="w-full px-3 py-2 rounded-lg border border-[#E0D7CB] bg-white text-sm outline-none focus:border-[#8B6B52]"
            />
          </div>
        )}

        <div className="space-y-1">
          <label className="block text-xs font-medium text-[#302820]">แท็ก (คั่นด้วยลูกน้ำ)</label>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="เช่น สอบกลางภาค, ทบทวน"
            className="w-full px-3 py-2 rounded-lg border border-[#E0D7CB] bg-white text-sm outline-none focus:border-[#8B6B52]"
          />
        </div>

        <div className="space-y-1 sm:col-span-2 lg:col-span-3">
          <label className="block text-xs font-medium text-[#302820]">บันทึกส่วนตัวเพิ่มเติม</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="จุดที่ต้องเน้น หรือช่วงเวลาที่สำคัญ"
            className="w-full px-3 py-2 rounded-lg border border-[#E0D7CB] bg-white text-sm outline-none focus:border-[#8B6B52]"
          />
        </div>
      </div>

      {submitError && (
        <div className="p-3 rounded-lg bg-[#F9ECEA] border border-[#E6C5C1] text-xs text-[#9B4B44]">
          {submitError}
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] text-[#87796C]">
          หมายเหตุ: URL ที่ถูกต้องไม่ได้รับประกันว่าวิดีโอจะฝังได้ จนกว่าจะทดสอบเล่นจริงในเครื่องเล่น
        </span>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F] whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          บันทึกรายการ
        </button>
      </div>
    </form>
  );
};
