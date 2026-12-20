import React from 'react';
import {
  ClipboardCheck,
  Disc3,
  FlaskConical,
  Home,
  Settings,
  Timer,
  Video,
  X,
  Youtube,
} from 'lucide-react';
import type { NavPage } from '../types';
import { useMediaLab } from '../context/MediaLabContext';

const NAV_ITEMS: { id: NavPage; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'หน้าหลัก', shortLabel: 'หน้าหลัก', icon: Home },
  { id: 'study', label: 'คลิปสำหรับเรียน', shortLabel: 'เรียน', icon: Video },
  { id: 'focus', label: 'YouTube Focus', shortLabel: 'YT Focus', icon: Youtube },
  { id: 'mp3', label: 'เพลง MP3', shortLabel: 'MP3', icon: Disc3 },
  { id: 'timer', label: 'Focus Timer', shortLabel: 'Timer', icon: Timer },
  { id: 'tests', label: 'ผลการทดสอบ', shortLabel: 'ผลทดสอบ', icon: ClipboardCheck },
  { id: 'settings', label: 'ตั้งค่า', shortLabel: 'ตั้งค่า', icon: Settings },
];

export const SidebarLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { page, setPage, storageWarning, toasts, dismissToast } = useMediaLab();
  const current = NAV_ITEMS.find((n) => n.id === page) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#F5F1EA] text-[#302820] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-60 shrink-0 bg-white border-r border-[#E0D7CB] sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-[#F0EAE0] flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#8B6B52] text-white flex items-center justify-center shrink-0">
            <FlaskConical className="w-4 h-4" />
          </div>
          <span className="font-display font-semibold text-base tracking-tight text-[#302820] whitespace-nowrap">
            Study Media Lab
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="เมนูหลัก Study Media Lab">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setPage(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#EBE4DA] text-[#302820]'
                    : 'text-[#6A5D52] hover:bg-[#FAF7F2] hover:text-[#302820]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#8B6B52]' : 'text-[#87796C]'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#F0EAE0] text-xs text-[#87796C] space-y-1">
          <p className="font-medium text-[#302820]">โหมดทดสอบแยกอิสระ (PoC)</p>
          <p>ข้อมูลเก็บเฉพาะในเบราว์เซอร์นี้ ไม่เชื่อมต่อ Firebase</p>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Single-Row Top Header */}
        <header className="sticky top-0 z-20 h-14 bg-[#F5F1EA]/95 backdrop-blur-sm border-b border-[#E0D7CB] px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden w-7 h-7 rounded-md bg-[#8B6B52] text-white flex items-center justify-center shrink-0">
              <FlaskConical className="w-3.5 h-3.5" />
            </div>
            <span className="font-display font-semibold text-sm lg:text-base text-[#302820] whitespace-nowrap truncate">
              {current.label}
            </span>
          </div>
          <a
            href="/"
            className="text-xs font-medium text-[#8B6B52] hover:underline whitespace-nowrap shrink-0"
          >
            กลับ StudySpace
          </a>
        </header>

        {storageWarning && (
          <div className="mx-4 lg:mx-8 mt-4 p-3 rounded-xl bg-[#FBF3E7] border border-[#E6D4B8] text-xs text-[#735229]">
            {storageWarning}
          </div>
        )}

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 lg:px-8 py-6 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (compact <= 15% of 844px) */}
      <nav
        aria-label="เมนูมือถือ Study Media Lab"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white border-t border-[#E0D7CB] grid grid-cols-7 px-1"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = page === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setPage(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium px-0.5 min-w-0 ${
                active ? 'text-[#8B6B52]' : 'text-[#87796C]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate w-full text-center">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Toasts */}
      {toasts.length > 0 && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 z-50 space-y-2 max-w-sm w-[calc(100%-2rem)]">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`flex items-start justify-between gap-3 px-4 py-3 rounded-xl border text-xs shadow-sm ${
                t.tone === 'error'
                  ? 'bg-[#F9ECEA] border-[#E6C5C1] text-[#7A322C]'
                  : t.tone === 'success'
                  ? 'bg-[#EDF3EE] border-[#C7DBC9] text-[#35553E]'
                  : 'bg-white border-[#E0D7CB] text-[#302820]'
              }`}
            >
              <span className="leading-relaxed">{t.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="ปิดการแจ้งเตือน"
                className="shrink-0 opacity-70 hover:opacity-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
