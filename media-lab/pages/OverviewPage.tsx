import React from 'react';
import { ArrowRight, ClipboardCheck, Disc3, ShieldCheck, Timer, Video, Youtube } from 'lucide-react';
import { useMediaLab } from '../context/MediaLabContext';
import { summarizeTests } from '../utils/testRegistry';
import { formatBytes } from '../utils/mp3Validation';

export const OverviewPage: React.FC = () => {
  const { setPage, youtubeEntries, mp3Tracks, timerSessions, tests, mp3LoadedFromDb } = useMediaLab();

  const studyCount = youtubeEntries.filter((e) => e.category === 'study').length;
  const focusCount = youtubeEntries.filter((e) => e.category === 'focus').length;
  const playlistCount = youtubeEntries.filter((e) => e.contentType === 'playlist').length;
  const totalMp3Bytes = mp3Tracks.reduce((sum, t) => sum + t.sizeBytes, 0);
  const testSummary = summarizeTests(tests);

  return (
    <div className="space-y-8">
      {/* Header Intro */}
      <section className="space-y-3 max-w-3xl">
        <p className="text-xs font-medium text-[#8B6B52]">
          Proof of Concept · แยกอิสระจาก StudySpace · ไม่ใช้ Firebase หรือ API Key
        </p>
        <h1 className="text-3xl sm:text-4xl font-semibold text-[#302820] tracking-tight leading-tight text-balance">
          ห้องทดลองเล่นสื่อการเรียน YouTube และไฟล์เพลง MP3 ในเครื่อง
        </h1>
        <p className="text-sm sm:text-base text-[#87796C] leading-relaxed">
          ทดสอบความเป็นไปได้จริงของการฝัง YouTube Educational Videos, YouTube Playlists,
          โหมดโฟกัสแบบแสดงหน้าจอ และไฟล์เสียง MP3 ที่เก็บใน IndexedDB ของเบราว์เซอร์นี้
        </p>
      </section>

      {/* Real Stats Row (unboxed tabular figures) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E0D7CB] rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#87796C]">คลิปสำหรับเรียน</p>
          <p className="font-mono text-2xl font-semibold text-[#302820] tabular-nums">{studyCount}</p>
          <p className="text-[11px] text-[#87796C] tabular-nums">รวมเพลย์ลิสต์ทั้งหมด {playlistCount} รายการ</p>
        </div>
        <div className="bg-white border border-[#E0D7CB] rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#87796C]">YouTube Focus</p>
          <p className="font-mono text-2xl font-semibold text-[#302820] tabular-nums">{focusCount}</p>
          <p className="text-[11px] text-[#87796C]">ต้องแสดงวิดีโอตลอดการเล่น</p>
        </div>
        <div className="bg-white border border-[#E0D7CB] rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#87796C]">เพลง MP3 ในเครื่อง</p>
          <p className="font-mono text-2xl font-semibold text-[#302820] tabular-nums">
            {mp3LoadedFromDb ? mp3Tracks.length : '…'}
          </p>
          <p className="text-[11px] text-[#87796C] tabular-nums">
            IndexedDB · {formatBytes(totalMp3Bytes)}
          </p>
        </div>
        <div className="bg-white border border-[#E0D7CB] rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#87796C]">เซสชัน Focus Timer</p>
          <p className="font-mono text-2xl font-semibold text-[#302820] tabular-nums">{timerSessions.length}</p>
          <p className="text-[11px] text-[#87796C] tabular-nums">
            ผลทดสอบผ่าน {testSummary.passed}/{tests.length}
          </p>
        </div>
      </section>

      {/* Three Independent Media Modes */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <button
          type="button"
          onClick={() => setPage('study')}
          className="text-left bg-white border border-[#E0D7CB] rounded-2xl p-6 space-y-3 hover:border-[#8B6B52] transition-colors flex flex-col justify-between"
        >
          <div className="space-y-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#EBE4DA] text-[#8B6B52] flex items-center justify-center">
              <Video className="w-4 h-4" />
            </div>
            <p className="text-xs font-medium text-[#8B6B52]">โหมด A · YouTube Study</p>
            <h2 className="text-lg font-semibold text-[#302820]">คลิปสำหรับเรียน</h2>
            <p className="text-xs text-[#87796C] leading-relaxed">
              เก็บลิงก์บทเรียนฟิสิกส์ เคมี DNA Replication หรือคณิตศาสตร์ แยกตามคอลเลกชัน แท็ก โน้ต และสถานะการดู
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#8B6B52] pt-2">
            เปิดคลังคลิปเรียน
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => setPage('focus')}
          className="text-left bg-white border border-[#E0D7CB] rounded-2xl p-6 space-y-3 hover:border-[#8B6B52] transition-colors flex flex-col justify-between"
        >
          <div className="space-y-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#EBE4DA] text-[#8B6B52] flex items-center justify-center">
              <Youtube className="w-4 h-4" />
            </div>
            <p className="text-xs font-medium text-[#8B6B52]">โหมด B · Visible YouTube</p>
            <h2 className="text-lg font-semibold text-[#302820]">YouTube Focus</h2>
            <p className="text-xs text-[#87796C] leading-relaxed">
              หน้าจอแบ่งซ้าย-ขวา: ตัวจับเวลา Pomodoro ทำงานอิสระคู่กับเครื่องเล่น YouTube ที่แสดงอยู่บนหน้าจอตลอดเวลา
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#8B6B52] pt-2">
            เปิดโหมด YouTube Focus
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => setPage('mp3')}
          className="text-left bg-white border border-[#E0D7CB] rounded-2xl p-6 space-y-3 hover:border-[#8B6B52] transition-colors flex flex-col justify-between"
        >
          <div className="space-y-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#EBE4DA] text-[#8B6B52] flex items-center justify-center">
              <Disc3 className="w-4 h-4" />
            </div>
            <p className="text-xs font-medium text-[#8B6B52]">โหมด C · Local Audio</p>
            <h2 className="text-lg font-semibold text-[#302820]">เพลง MP3 ในเครื่อง</h2>
            <p className="text-xs text-[#87796C] leading-relaxed">
              นำเข้าไฟล์ MP3 จากอุปกรณ์ของคุณ (ไม่เกิน 25 MB/เพลง) เก็บใน IndexedDB เพื่อฟังเฉพาะเสียงอย่างถูกนโยบาย
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#8B6B52] pt-2">
            เปิดเครื่องเล่น MP3
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>
      </section>

      {/* Feasibility Status & Quick Actions */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 bg-white border border-[#E0D7CB] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-[#8B6B52]" />
              <h2 className="text-base font-semibold text-[#302820]">สรุปผลการทดสอบความเป็นไปได้ (จริงเท่านั้น)</h2>
            </div>
            <button
              type="button"
              onClick={() => setPage('tests')}
              className="text-xs font-medium text-[#8B6B52] hover:underline whitespace-nowrap"
            >
              ดูรายละเอียดทั้งหมด
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="p-3 rounded-xl bg-[#EDF3EE] text-[#35553E]">
              <p className="font-mono text-xl font-semibold tabular-nums">{testSummary.passed}</p>
              <p className="text-xs">ผ่าน</p>
            </div>
            <div className="p-3 rounded-xl bg-[#F9ECEA] text-[#7A322C]">
              <p className="font-mono text-xl font-semibold tabular-nums">{testSummary.failed}</p>
              <p className="text-xs">ไม่ผ่าน</p>
            </div>
            <div className="p-3 rounded-xl bg-[#FBF3E7] text-[#735229]">
              <p className="font-mono text-xl font-semibold tabular-nums">{testSummary.limited}</p>
              <p className="text-xs">มีข้อจำกัด</p>
            </div>
            <div className="p-3 rounded-xl bg-[#F5F1EA] text-[#6A5D52]">
              <p className="font-mono text-xl font-semibold tabular-nums">{testSummary.not_tested}</p>
              <p className="text-xs">ยังไม่ได้ทดสอบ</p>
            </div>
          </div>
          <p className="text-xs text-[#87796C] leading-relaxed">
            ระบบจะไม่ตั้งสถานะ &quot;ผ่าน&quot; เพียงเพราะมีโค้ดอยู่ ต้องรันชุดทดสอบจริง ใช้งานเครื่องเล่นจริง หรือบันทึกผลการตรวจสอบด้วยตนเองเท่านั้น
          </p>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E0D7CB] rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#4F7259]" />
            <h2 className="text-base font-semibold text-[#302820]">หลักการปฏิบัติตามนโยบาย YouTube</h2>
          </div>
          <ul className="space-y-1.5 text-xs text-[#6A5D52] leading-relaxed">
            <li>• ใช้ Official YouTube IFrame Player API เท่านั้น ไม่ใช้ YouTube Data API</li>
            <li>• ไม่ดึงเสียง ไม่ดาวน์โหลด ไม่ซ่อนเครื่องเล่น และไม่ปิดบังโลโก้หรือโฆษณา</li>
            <li>• ขนาดเครื่องเล่นขั้นต่ำ 200×200 px และไม่บังคับเล่นอัตโนมัติ (No autoplay)</li>
            <li>• แยกเครื่องเล่น YouTube และ Local MP3 ออกจากกันอย่างเด็ดขาด</li>
          </ul>
          <button
            type="button"
            onClick={() => setPage('timer')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8B6B52] hover:underline pt-1"
          >
            <Timer className="w-3.5 h-3.5" />
            ไปที่ Focus Timer แบบเดี่ยว
          </button>
        </div>
      </section>
    </div>
  );
};
