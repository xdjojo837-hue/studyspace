import React, { useEffect, useRef, useState } from 'react';
import { Download, HardDrive, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useMediaLab } from '../context/MediaLabContext';
import { buildExportPayload, parseImportedMetadataJson } from '../utils/storage';
import { estimateStorageUsage } from '../utils/mp3Db';
import { formatBytes } from '../utils/mp3Validation';

export const SettingsPage: React.FC = () => {
  const {
    youtubeEntries,
    youtubeCollections,
    mp3Tracks,
    timerSessions,
    settings,
    updateSettings,
    importYouTubeLibrary,
    clearMetadataOnly,
    clearMp3Library,
    pushToast,
  } = useMediaLab();

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmClearMeta, setConfirmClearMeta] = useState(false);
  const [confirmClearMp3, setConfirmClearMp3] = useState(false);
  const [storageInfo, setStorageInfo] = useState<{ supported: boolean; usageBytes: number; quotaBytes: number }>({
    supported: false,
    usageBytes: 0,
    quotaBytes: 0,
  });

  useEffect(() => {
    void estimateStorageUsage().then(setStorageInfo);
  }, [mp3Tracks.length]);

  const handleExport = () => {
    const payload = buildExportPayload({
      youtubeEntries,
      youtubeCollections,
      timerSessions,
      settings,
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `study-media-lab-metadata-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('ส่งออกข้อมูลเมตา YouTube และประวัติเป็น JSON แล้ว (ไม่รวมไฟล์ MP3)', 'success');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportedMetadataJson(text);
      if (!parsed.ok || !parsed.entries) {
        pushToast(parsed.error || 'นำเข้าไฟล์ JSON ไม่สำเร็จ', 'error');
        return;
      }
      importYouTubeLibrary(parsed.entries, parsed.collections || []);
      pushToast(
        `นำเข้าลิงก์ YouTube ที่ผ่านการตรวจสอบ ${parsed.entries.length} รายการ${
          parsed.rejectedCount ? ` (ข้ามรายการไม่ถูกต้อง ${parsed.rejectedCount} รายการ)` : ''
        }`,
        'success'
      );
    } catch {
      pushToast('ไม่สามารถอ่านไฟล์ JSON ที่เลือกได้', 'error');
    }
  };

  const totalMp3Bytes = mp3Tracks.reduce((sum, t) => sum + t.sizeBytes, 0);

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="space-y-1">
        <p className="text-xs font-medium text-[#8B6B52]">พื้นที่จัดเก็บในเครื่องและการปฏิบัติตามนโยบาย</p>
        <h1 className="text-2xl font-semibold text-[#302820]">ตั้งค่า</h1>
        <p className="text-sm text-[#87796C]">
          ข้อมูลทั้งหมดเก็บอยู่เฉพาะในเบราว์เซอร์เครื่องนี้ ไม่เชื่อมต่อ StudySpace Firebase และไม่มีค่าใช้จ่าย
        </p>
      </div>

      {/* Storage Overview */}
      <section className="bg-white border border-[#E0D7CB] rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <HardDrive className="w-4 h-4 text-[#8B6B52]" />
          <h2 className="text-sm font-semibold text-[#302820]">พื้นที่จัดเก็บข้อมูลบนอุปกรณ์</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-[#FAF7F2] border border-[#EDE6DC]">
            <p className="text-[#87796C]">รายการ YouTube (localStorage)</p>
            <p className="text-lg font-semibold text-[#302820] tabular-nums mt-0.5">{youtubeEntries.length}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#FAF7F2] border border-[#EDE6DC]">
            <p className="text-[#87796C]">ไฟล์ MP3 (IndexedDB)</p>
            <p className="text-lg font-semibold text-[#302820] tabular-nums mt-0.5">
              {mp3Tracks.length} <span className="text-xs font-normal text-[#87796C]">({formatBytes(totalMp3Bytes)})</span>
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#FAF7F2] border border-[#EDE6DC]">
            <p className="text-[#87796C]">โควตาเบราว์เซอร์โดยประมาณ</p>
            <p className="text-sm font-semibold text-[#302820] font-mono tabular-nums mt-1">
              {storageInfo.supported
                ? `${formatBytes(storageInfo.usageBytes)} / ${formatBytes(storageInfo.quotaBytes)}`
                : 'เบราว์เซอร์ไม่รายงานค่า'}
            </p>
          </div>
        </div>
      </section>

      {/* Player Preferences */}
      <section className="bg-white border border-[#E0D7CB] rounded-2xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-[#302820]">ตัวเลือกการแสดงผลเครื่องเล่น</h2>
        <label className="flex items-start justify-between gap-4 cursor-pointer">
          <div className="space-y-0.5">
            <p className="text-sm text-[#302820]">แสดงเหตุการณ์ทางเทคนิคใต้เครื่องเล่น YouTube</p>
            <p className="text-xs text-[#87796C]">
              แสดงขนาดกล่องจริง (px) และสถานะเหตุการณ์จาก Official YouTube IFrame API เพื่อช่วยตรวจสอบผล
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.showTechnicalEvents}
            onChange={(e) => updateSettings({ showTechnicalEvents: e.target.checked })}
            className="mt-1 accent-[#8B6B52] w-4 h-4 shrink-0"
          />
        </label>
      </section>

      {/* Backup / Restore JSON */}
      <section className="bg-white border border-[#E0D7CB] rounded-2xl p-5 space-y-4">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-[#302820]">สำรองและนำเข้าข้อมูลเมตา (JSON)</h2>
          <p className="text-xs text-[#87796C]">
            ส่งออกเฉพาะลิงก์ YouTube คอลเลกชัน โน้ต และประวัติ Focus Timer — ไฟล์นำเข้าทุก URL จะถูกตรวจสอบซ้ำก่อนบันทึก
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#8B6B52] text-white text-xs font-medium hover:bg-[#74563F]"
          >
            <Download className="w-3.5 h-3.5" />
            ส่งออกข้อมูล JSON
          </button>

          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#D9CFC2] bg-white text-xs font-medium text-[#302820] hover:bg-[#FAF7F2]"
          >
            <Upload className="w-3.5 h-3.5" />
            นำเข้าไฟล์ JSON
          </button>
        </div>
      </section>

      {/* Danger Zone with inline confirmation (no window.confirm) */}
      <section className="bg-white border border-[#E6C5C1] rounded-2xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-[#7A322C]">ล้างข้อมูลเฉพาะส่วน</h2>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2 border-b border-[#F3E6E4]">
          <div>
            <p className="text-sm text-[#302820]">ล้างข้อมูลเมตา YouTube ประวัติ และผลทดสอบ</p>
            <p className="text-xs text-[#87796C]">ไฟล์เพลง MP3 ใน IndexedDB จะยังคงอยู่ไม่ถูกลบ</p>
          </div>
          {!confirmClearMeta ? (
            <button
              type="button"
              onClick={() => setConfirmClearMeta(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E6C5C1] text-xs font-medium text-[#7A322C] hover:bg-[#F9ECEA] whitespace-nowrap self-start sm:self-auto"
            >
              <Trash2 className="w-3.5 h-3.5" />
              ล้างข้อมูลเมตา
            </button>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  clearMetadataOnly();
                  setConfirmClearMeta(false);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#9B4B44] text-white text-xs font-medium"
              >
                ยืนยันลบ
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearMeta(false)}
                className="px-3 py-1.5 rounded-lg border border-[#D9CFC2] text-xs text-[#6A5D52]"
              >
                ยกเลิก
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-1">
          <div>
            <p className="text-sm text-[#302820]">ล้างคลังไฟล์เพลง MP3 ใน IndexedDB</p>
            <p className="text-xs text-[#87796C]">ลบไฟล์เสียงทั้งหมดออกจากฐานข้อมูลในเครื่องนี้ (กู้คืนไม่ได้)</p>
          </div>
          {!confirmClearMp3 ? (
            <button
              type="button"
              onClick={() => setConfirmClearMp3(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E6C5C1] text-xs font-medium text-[#7A322C] hover:bg-[#F9ECEA] whitespace-nowrap self-start sm:self-auto"
            >
              <Trash2 className="w-3.5 h-3.5" />
              ล้างไฟล์ MP3
            </button>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  void clearMp3Library().then(() => estimateStorageUsage().then(setStorageInfo));
                  setConfirmClearMp3(false);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#9B4B44] text-white text-xs font-medium"
              >
                ยืนยันลบ
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearMp3(false)}
                className="px-3 py-1.5 rounded-lg border border-[#D9CFC2] text-xs text-[#6A5D52]"
              >
                ยกเลิก
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Compliance Summary */}
      <section className="bg-[#FAF7F2] border border-[#E0D7CB] rounded-2xl p-5 space-y-2.5 text-xs text-[#6A5D52]">
        <div className="flex items-center gap-2 text-[#302820] font-semibold">
          <ShieldCheck className="w-4 h-4 text-[#8B6B52]" />
          <span>การปฏิบัติตามข้อกำหนด YouTube Player</span>
        </div>
        <ul className="list-disc pl-5 space-y-1 leading-relaxed">
          <li>ใช้ Official YouTube IFrame Player API เท่านั้น ไม่ใช้ YouTube Data API และไม่ดึงข้อมูลแบบ scraping</li>
          <li>เครื่องเล่น YouTube แสดงผลให้เห็นชัดเจน (ขนาดขั้นต่ำ 200×200 px) ไม่มีองค์ประกอบทับตัวควบคุมหรือโลโก้</li>
          <li>ไม่เล่นอัตโนมัติ (autoplay = 0) ไม่ดึงเฉพาะเสียง ไม่ดาวน์โหลดวิดีโอ และไม่หลีกเลี่ยงโฆษณาหรือข้อจำกัด</li>
          <li>ไฟล์เสียง MP3 แยกใช้ HTMLAudioElement และ IndexedDB ของผู้ใช้เองโดยสิ้นเชิง</li>
        </ul>
      </section>
    </div>
  );
};
