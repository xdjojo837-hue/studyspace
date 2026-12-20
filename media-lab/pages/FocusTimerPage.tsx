import React, { useMemo } from 'react';
import { Clock, Eye, History } from 'lucide-react';
import { useMediaLab } from '../context/MediaLabContext';
import { TimerPanel } from '../components/TimerPanel';

export const FocusTimerPage: React.FC = () => {
  const { timerSessions, lastTabVisibilityEvent, setPage } = useMediaLab();

  const stats = useMemo(() => {
    const focusSessions = timerSessions.filter((s) => s.phase === 'focus');
    const totalMinutes = focusSessions.reduce((sum, s) => sum + s.durationMinutes, 0);
    return {
      count: focusSessions.length,
      totalMinutes,
    };
  }, [timerSessions]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#8B6B52]">ตัวจับเวลาโฟกัสอิสระ (Timestamp-based)</p>
          <h1 className="text-2xl font-semibold text-[#302820]">Focus Timer</h1>
          <p className="text-sm text-[#87796C]">
            คำนวณเวลาจาก timestamp จริงเพื่อไม่ให้เพี้ยนเมื่อสลับแท็บ และไม่สั่งเล่นหรือหยุดสื่อใดๆ โดยอัตโนมัติ
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPage('focus')}
          className="text-xs font-medium text-[#8B6B52] hover:underline whitespace-nowrap self-start sm:self-auto"
        >
          เปิดคู่กับ YouTube Focus →
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-4">
          <TimerPanel sourceContext="timer" />

          <div className="bg-white border border-[#E0D7CB] rounded-2xl p-4 flex items-center gap-3 text-xs text-[#6A5D52]">
            <Eye className="w-4 h-4 text-[#8B6B52] shrink-0" />
            <div className="min-w-0">
              <p className="font-medium text-[#302820]">สถานะการสังเกตสลับแท็บ (Page Visibility API)</p>
              <p className="text-[#87796C]">
                {lastTabVisibilityEvent
                  ? `เหตุการณ์ล่าสุด: ${lastTabVisibilityEvent}`
                  : 'ยังไม่มีเหตุการณ์สลับแท็บระหว่างเปิดหน้านี้ (ลองสลับแท็บชั่วคราวแล้วกลับมาดูเวลา)'}
              </p>
            </div>
          </div>
        </div>

        <aside className="lg:col-span-5 bg-white border border-[#E0D7CB] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F0EAE0]">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#8B6B52]" />
              <h2 className="text-sm font-semibold text-[#302820]">ประวัติการโฟกัส</h2>
            </div>
            <span className="text-xs text-[#87796C] tabular-nums">
              รวม {stats.totalMinutes} นาที ({stats.count} รอบ)
            </span>
          </div>

          {timerSessions.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Clock className="w-6 h-6 text-[#B7AA9B] mx-auto" />
              <p className="text-xs text-[#87796C] leading-relaxed">
                ยังไม่มีประวัติรอบโฟกัส กดเริ่มจับเวลาและจบรอบ (อย่างน้อย 1 นาที) เพื่อบันทึกในเบราว์เซอร์นี้
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#F0EAE0] max-h-[420px] overflow-y-auto">
              {timerSessions.map((session) => {
                const dateLabel = new Date(session.completedAt).toLocaleString('th-TH', {
                  dateStyle: 'short',
                  timeStyle: 'short',
                });
                return (
                  <li key={session.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-medium text-[#302820] truncate">{session.objective}</p>
                      <p className="text-xs text-[#87796C]">
                        {session.phase === 'focus' ? 'โฟกัส' : 'พัก'} ·{' '}
                        {session.sourceContext === 'youtube_focus' ? 'YouTube Focus' : 'Focus Timer'} · {dateLabel}
                      </p>
                    </div>
                    <span className="text-xs font-mono font-medium text-[#8B6B52] whitespace-nowrap tabular-nums shrink-0">
                      {session.durationMinutes} น.
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
};
