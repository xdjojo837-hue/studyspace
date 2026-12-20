import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Download,
  PlayCircle,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { useMediaLab } from '../context/MediaLabContext';
import {
  TEST_STATUS_LABELS_TH,
  type FeasibilityTestItem,
  type TestCategoryId,
  type TestStatus,
} from '../types';
import { TEST_CATEGORY_LABELS_TH, summarizeTests } from '../utils/testRegistry';
import { parseYouTubeUrl } from '../utils/youtubeUrl';
import { calculateRemainingSeconds } from '../utils/timer';
import { probeIndexedDbPersistence } from '../utils/mp3Db';
import { probeLocalStorage } from '../utils/storage';

const CATEGORY_ORDER: TestCategoryId[] = [
  'youtube_video',
  'youtube_playlist',
  'focus_integration',
  'mp3',
];

const STATUS_STYLE: Record<TestStatus, string> = {
  passed: 'text-[#35553E] bg-[#EDF3EE] border-[#C7DBC9]',
  failed: 'text-[#7A322C] bg-[#F9ECEA] border-[#E6C5C1]',
  limited: 'text-[#735229] bg-[#FBF3E7] border-[#E6D4B8]',
  not_tested: 'text-[#6A5D52] bg-[#F5F1EA] border-[#E0D7CB]',
};

const MODE_LABEL: Record<FeasibilityTestItem['mode'], string> = {
  auto: 'ตรวจสอบอัตโนมัติ',
  runtime: 'อัปเดตจากการใช้งานจริง',
  manual: 'ทดสอบและบันทึกด้วยตนเอง',
};

export const FeasibilityDashboardPage: React.FC = () => {
  const { tests, recordTestResult, resetTestResults, lastTabVisibilityEvent, pushToast } = useMediaLab();
  const [runningAuto, setRunningAuto] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState('');

  const summary = useMemo(() => summarizeTests(tests), [tests]);

  const runAutomatedChecks = async () => {
    setRunningAuto(true);
    try {
      // 1. YouTube URL validation checks
      const validCases = [
        'https://www.youtube.com/watch?v=M7lc1UVf-VE',
        'https://youtu.be/M7lc1UVf-VE',
        'https://www.youtube.com/shorts/M7lc1UVf-VE',
        'https://www.youtube.com/embed/M7lc1UVf-VE',
      ];
      const invalidCases = [
        'https://example.com/watch?v=M7lc1UVf-VE',
        'not-a-url',
        'https://www.youtube.com/watch?v=short',
      ];
      const allValidOk = validCases.every((u) => {
        const res = parseYouTubeUrl(u);
        return res.valid && res.contentType === 'video' && res.videoId === 'M7lc1UVf-VE';
      });
      const allInvalidRejected = invalidCases.every((u) => !parseYouTubeUrl(u).valid);

      if (allValidOk && allInvalidRejected) {
        recordTestResult(
          'yt_url_validation',
          'passed',
          `ผ่านทั้ง ${validCases.length} รูปแบบลิงก์ที่รองรับ และปฏิเสธ ${invalidCases.length} ลิงก์ที่ไม่ถูกต้อง`,
          { verified: true }
        );
      } else {
        recordTestResult(
          'yt_url_validation',
          'failed',
          'พบกรณีตรวจสอบ URL ไม่ตรงตามที่คาดหวัง',
          {
            errorInfo: `validOk=${String(allValidOk)}, invalidRejected=${String(allInvalidRejected)}`,
            verified: true,
          }
        );
      }

      // 2. YouTube Playlist URL parsing
      const plOnly = parseYouTubeUrl('https://www.youtube.com/playlist?list=PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI');
      const watchWithPl = parseYouTubeUrl('https://www.youtube.com/watch?v=M7lc1UVf-VE&list=PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI');
      const plBad = parseYouTubeUrl('https://www.youtube.com/playlist?list=12');
      if (
        plOnly.valid &&
        plOnly.contentType === 'playlist' &&
        plOnly.playlistId === 'PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI' &&
        watchWithPl.valid &&
        watchWithPl.playlistId === 'PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI' &&
        !plBad.valid
      ) {
        recordTestResult(
          'pl_url_parsing',
          'passed',
          'แยกรหัส Playlist ID จาก playlist?list= และ watch?v=...&list= สำเร็จ และปฏิเสธรหัสสั้นเกินไป',
          { verified: true }
        );
      } else {
        recordTestResult('pl_url_parsing', 'failed', 'แยก Playlist ID ไม่ถูกต้องตามกรณีทดสอบ', { verified: true });
      }

      // 3. Layout horizontal overflow check on current viewport
      const vw = window.innerWidth;
      const scrollW = document.documentElement.scrollWidth;
      const noOverflow = scrollW <= vw + 1;
      recordTestResult(
        'focus_mobile_layout',
        noOverflow ? 'passed' : 'failed',
        noOverflow
          ? `ไม่มีการล้นแนวนอนบนหน้าจอปัจจุบัน (${vw}px, scrollWidth=${scrollW}px) — ควรตรวจสอบขนาดเครื่องเล่นซ้ำในหน้า YouTube Focus`
          : `พบการล้นแนวนอน (${scrollW}px > ${vw}px)`,
        {
          errorInfo: noOverflow ? undefined : `scrollWidth=${scrollW}, innerWidth=${vw}`,
          verified: true,
        }
      );

      // 4. Timestamp-based timer & Page Visibility API check
      const visibilitySupported = typeof document !== 'undefined' && 'hidden' in document;
      const remAfter10s = calculateRemainingSeconds(100_000, 0, 90_000);
      const remExpired = calculateRemainingSeconds(100_000, 0, 105_000);
      const mathOk = remAfter10s === 10 && remExpired === 0;
      if (visibilitySupported && mathOk) {
        recordTestResult(
          'focus_tab_visibility',
          lastTabVisibilityEvent ? 'passed' : 'limited',
          lastTabVisibilityEvent
            ? `คำนวณ timestamp แม่นยำ และตรวจจับเหตุการณ์สลับแท็บจริงแล้ว (${lastTabVisibilityEvent})`
            : 'คำนวณ timestamp แม่นยำ และรองรับ Page Visibility API (ยังไม่พบการสลับแท็บจริงในเซสชันนี้)',
          { verified: true }
        );
      } else {
        recordTestResult('focus_tab_visibility', 'failed', 'ไม่รองรับ Visibility API หรือการคำนวณเวลาคลาดเคลื่อน', {
          verified: true,
        });
      }

      // 5. LocalStorage & IndexedDB real Blob round-trip probe
      const lsProbe = probeLocalStorage();
      const idbProbe = await probeIndexedDbPersistence();
      if (idbProbe.ok && lsProbe.ok) {
        recordTestResult(
          'mp3_idb_storage',
          'passed',
          'เขียน-อ่าน-ลบ Blob 4 ไบต์ใน IndexedDB และตรวจสิทธิ์ localStorage สำเร็จ',
          { verified: true }
        );
      } else {
        recordTestResult(
          'mp3_idb_storage',
          'failed',
          'การทดสอบพื้นที่จัดเก็บข้อมูลในเบราว์เซอร์ไม่สำเร็จ',
          {
            errorInfo: [idbProbe.error, lsProbe.error].filter(Boolean).join(' · '),
            verified: true,
          }
        );
      }

      pushToast('รันชุดทดสอบอัตโนมัติเสร็จแล้ว (รายการที่ต้องกดเล่นจริงยังคงสถานะตามความจริง)', 'success');
    } finally {
      setRunningAuto(false);
    }
  };

  const handleExportReport = () => {
    const payload = {
      app: 'Study Media Lab',
      exportedAt: new Date().toISOString(),
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      viewport: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : '',
      summary,
      tests,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `study-media-lab-report-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('ส่งออกรายงานผลการทดสอบ (JSON) แล้ว', 'success');
  };

  const statusIcon = (status: TestStatus) => {
    switch (status) {
      case 'passed':
        return <CheckCircle2 className="w-4 h-4 text-[#35553E] shrink-0" />;
      case 'failed':
        return <XCircle className="w-4 h-4 text-[#7A322C] shrink-0" />;
      case 'limited':
        return <AlertTriangle className="w-4 h-4 text-[#735229] shrink-0" />;
      default:
        return <CircleDashed className="w-4 h-4 text-[#87796C] shrink-0" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#8B6B52]">รายงานความสามารถจริง (ไม่มีการจำลองผลผ่าน)</p>
          <h1 className="text-2xl font-semibold text-[#302820]">ผลการทดสอบความเป็นไปได้</h1>
          <p className="text-sm text-[#87796C]">
            แยกชัดเจนระหว่างลิงก์ถูกต้อง, เริ่มต้นเครื่องเล่นได้, เล่นได้จริง, ล้มเหลว และยังไม่ได้ทดสอบ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={runningAuto}
            onClick={() => void runAutomatedChecks()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F] disabled:opacity-60 whitespace-nowrap"
          >
            <PlayCircle className="w-4 h-4" />
            {runningAuto ? 'กำลังตรวจสอบ...' : 'รันชุดทดสอบอัตโนมัติ'}
          </button>
          <button
            type="button"
            onClick={handleExportReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D9CFC2] bg-white text-xs font-medium text-[#302820] hover:bg-[#FAF7F2] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            ส่งออก JSON
          </button>
          <button
            type="button"
            onClick={resetTestResults}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D9CFC2] bg-white text-xs font-medium text-[#6A5D52] hover:bg-[#FAF7F2] whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            รีเซ็ตผล
          </button>
        </div>
      </div>

      {/* Honest Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {(
          [
            { key: 'passed', label: 'ผ่าน', color: 'text-[#35553E]' },
            { key: 'limited', label: 'มีข้อจำกัด', color: 'text-[#735229]' },
            { key: 'failed', label: 'ไม่ผ่าน', color: 'text-[#7A322C]' },
            { key: 'not_tested', label: 'ยังไม่ได้ทดสอบ', color: 'text-[#6A5D52]' },
          ] as const
        ).map((s) => (
          <div key={s.key} className="bg-white border border-[#E0D7CB] rounded-xl p-4">
            <p className="text-xs text-[#87796C]">{s.label}</p>
            <p className={`text-2xl font-semibold tabular-nums mt-1 ${s.color}`}>
              {summary[s.key]}
              <span className="text-xs font-normal text-[#87796C] ml-1">/ {tests.length}</span>
            </p>
          </div>
        ))}
      </div>

      {/* Test Categories */}
      <div className="space-y-5">
        {CATEGORY_ORDER.map((categoryId) => {
          const items = tests.filter((t) => t.category === categoryId);
          return (
            <section key={categoryId} className="bg-white border border-[#E0D7CB] rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#F0EAE0] bg-[#FAF7F2] flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#302820]">{TEST_CATEGORY_LABELS_TH[categoryId]}</h2>
                <span className="text-xs text-[#87796C] tabular-nums">{items.length} รายการ</span>
              </div>

              <ul className="divide-y divide-[#F0EAE0]">
                {items.map((item) => {
                  const isEditing = editingNoteId === item.id;
                  return (
                    <li key={item.id} className="p-4 sm:px-5 space-y-2.5">
                      <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="mt-0.5">{statusIcon(item.status)}</div>
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-sm font-medium text-[#302820]">{item.name}</p>
                            <p className="text-xs text-[#87796C]">{item.description}</p>
                            <p className="text-xs text-[#5B4F44] pt-1">
                              ผลล่าสุด: <span className="font-medium">{item.result}</span>
                            </p>
                            {item.errorInfo && (
                              <p className="text-xs text-[#7A322C] font-mono break-all">
                                รายละเอียดข้อผิดพลาด: {item.errorInfo}
                              </p>
                            )}
                            <p className="text-[11px] text-[#9A8C7D]">
                              วิธีทดสอบ: {MODE_LABEL[item.mode]}
                              {item.updatedAt
                                ? ` · อัปเดต ${new Date(item.updatedAt).toLocaleString('th-TH', {
                                    dateStyle: 'short',
                                    timeStyle: 'short',
                                  })}`
                                : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-col items-start md:items-end gap-2 shrink-0">
                          <select
                            aria-label={`เปลี่ยนสถานะ ${item.name}`}
                            value={item.status}
                            onChange={(e) => {
                              const nextStatus = e.target.value as TestStatus;
                              recordTestResult(
                                item.id,
                                nextStatus,
                                item.result.startsWith('รอ') || item.result.startsWith('ต้อง') || item.result.startsWith('ยังไม่')
                                  ? `บันทึกสถานะด้วยตนเองเป็น "${TEST_STATUS_LABELS_TH[nextStatus]}"`
                                  : item.result,
                                { verified: nextStatus !== 'not_tested' }
                              );
                            }}
                            className={`text-xs font-medium pl-3 pr-6 py-1.5 min-w-[144px] rounded-lg border outline-none ${STATUS_STYLE[item.status]}`}
                          >
                            <option value="not_tested">ยังไม่ได้ทดสอบ</option>
                            <option value="passed">ผ่าน</option>
                            <option value="limited">มีข้อจำกัด</option>
                            <option value="failed">ไม่ผ่าน</option>
                          </select>

                          {!isEditing && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteId(item.id);
                                setDraftNote(item.result);
                              }}
                              className="text-[11px] text-[#8B6B52] hover:underline"
                            >
                              บันทึกหมายเหตุผลทดสอบ
                            </button>
                          )}
                        </div>
                      </div>

                      {isEditing && (
                        <div className="flex flex-col sm:flex-row gap-2 pl-6">
                          <input
                            type="text"
                            value={draftNote}
                            onChange={(e) => setDraftNote(e.target.value)}
                            placeholder="ระบุสิ่งที่พบจริง เช่น ทดสอบบน Chrome มือถือแล้วเล่นได้ปกติ"
                            className="flex-1 px-3 py-1.5 rounded-lg border border-[#D9CFC2] text-xs bg-[#FAF7F2] focus:bg-white outline-none"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                recordTestResult(item.id, item.status, draftNote.trim() || item.result, {
                                  verified: item.status !== 'not_tested',
                                });
                                setEditingNoteId(null);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#8B6B52] text-white text-xs font-medium"
                            >
                              บันทึก
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingNoteId(null)}
                              className="px-3 py-1.5 rounded-lg border border-[#D9CFC2] text-xs text-[#6A5D52]"
                            >
                              ยกเลิก
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
};
