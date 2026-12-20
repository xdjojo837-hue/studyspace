import React from 'react';
import { CheckCircle2, Pause, Play, RotateCcw } from 'lucide-react';
import { TIMER_PRESETS, formatClock } from '../utils/timer';
import { useMediaLab } from '../context/MediaLabContext';

interface TimerPanelProps {
  sourceContext: 'timer' | 'youtube_focus';
  compact?: boolean;
}

export const TimerPanel: React.FC<TimerPanelProps> = ({ sourceContext, compact = false }) => {
  const {
    timerPreset,
    timerPhase,
    focusMinutes,
    breakMinutes,
    timerObjective,
    setTimerObjective,
    timerRunning,
    timerRemainingSec,
    timerPlannedSec,
    selectTimerPreset,
    setCustomTimerDurations,
    setTimerPhaseMode,
    startTimer,
    pauseTimer,
    resetTimer,
    endTimerSession,
  } = useMediaLab();

  const progress = Math.min(
    100,
    Math.max(0, ((timerPlannedSec - timerRemainingSec) / Math.max(1, timerPlannedSec)) * 100)
  );

  return (
    <div className={`bg-white border border-[#E0D7CB] rounded-2xl ${compact ? 'p-5' : 'p-6 sm:p-8'} space-y-5`}>
      {/* Phase & Preset Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F5F1EA]">
          <button
            type="button"
            onClick={() => setTimerPhaseMode('focus')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
              timerPhase === 'focus' ? 'bg-white text-[#302820] shadow-xs' : 'text-[#87796C]'
            }`}
          >
            โฟกัส ({focusMinutes} น.)
          </button>
          <button
            type="button"
            onClick={() => setTimerPhaseMode('break')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
              timerPhase === 'break' ? 'bg-white text-[#302820] shadow-xs' : 'text-[#87796C]'
            }`}
          >
            พัก ({breakMinutes} น.)
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F5F1EA]">
          {TIMER_PRESETS.map((p) => (
            <button
              key={p.preset}
              type="button"
              onClick={() => selectTimerPreset(p.preset)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                timerPreset === p.preset ? 'bg-white text-[#302820] shadow-xs' : 'text-[#87796C]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {timerPreset === 'custom' && !timerRunning && (
        <div className="grid grid-cols-2 gap-3 text-xs">
          <label className="space-y-1 text-[#302820]">
            <span>เวลาโฟกัส (นาที)</span>
            <input
              type="number"
              min={1}
              max={180}
              value={focusMinutes}
              onChange={(e) => setCustomTimerDurations(Number(e.target.value), breakMinutes)}
              className="w-full px-3 py-2 rounded-lg border border-[#E0D7CB] text-sm tabular-nums"
            />
          </label>
          <label className="space-y-1 text-[#302820]">
            <span>เวลาพัก (นาที)</span>
            <input
              type="number"
              min={1}
              max={60}
              value={breakMinutes}
              onChange={(e) => setCustomTimerDurations(focusMinutes, Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-[#E0D7CB] text-sm tabular-nums"
            />
          </label>
        </div>
      )}

      {/* Clock Display */}
      <div className="text-center py-3 space-y-3">
        <p className="font-mono text-5xl sm:text-6xl font-semibold text-[#302820] tabular-nums tracking-tight">
          {formatClock(timerRemainingSec)}
        </p>
        <div className="h-1.5 rounded-full bg-[#EBE4DA] overflow-hidden max-w-sm mx-auto">
          <div
            className="h-full bg-[#8B6B52] transition-[transform] duration-300 origin-left"
            style={{ transform: `scaleX(${progress / 100})` }}
          />
        </div>
        <p className="text-xs text-[#87796C]">
          {timerRunning
            ? `กำลังนับเวลา${timerPhase === 'focus' ? 'โฟกัส' : 'พัก'} (ใช้ timestamp จริง)`
            : 'ตัวจับเวลาทำงานอิสระ — ไม่สั่งเล่นหรือหยุดสื่อ YouTube/MP3'}
        </p>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {!timerRunning ? (
          <button
            type="button"
            onClick={startTimer}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F] whitespace-nowrap"
          >
            <Play className="w-4 h-4" />
            {timerRemainingSec < timerPlannedSec && timerRemainingSec > 0 ? 'ทำต่อ' : 'เริ่มจับเวลา'}
          </button>
        ) : (
          <button
            type="button"
            onClick={pauseTimer}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#302820] text-white text-sm font-medium hover:bg-[#44392F] whitespace-nowrap"
          >
            <Pause className="w-4 h-4" />
            พักชั่วคราว
          </button>
        )}
        <button
          type="button"
          onClick={resetTimer}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#D9CFC2] text-sm font-medium text-[#302820] hover:bg-[#FAF7F2] whitespace-nowrap"
        >
          <RotateCcw className="w-4 h-4" />
          รีเซ็ต
        </button>
        <button
          type="button"
          onClick={() => endTimerSession(sourceContext)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#C7DBC9] bg-[#EDF3EE] text-sm font-medium text-[#4F7259] hover:bg-[#E1ECE3] whitespace-nowrap"
        >
          <CheckCircle2 className="w-4 h-4" />
          จบรอบ
        </button>
      </div>

      {/* Study Objective */}
      <div className="pt-2 border-t border-[#F0EAE0] space-y-1.5">
        <label htmlFor={`obj-${sourceContext}`} className="block text-xs font-medium text-[#302820]">
          เป้าหมายรอบนี้
        </label>
        <input
          id={`obj-${sourceContext}`}
          type="text"
          value={timerObjective}
          onChange={(e) => setTimerObjective(e.target.value)}
          placeholder="เช่น ดูบท DNA Replication และจดสรุป"
          className="w-full px-3.5 py-2 rounded-lg border border-[#E0D7CB] bg-[#FAF7F2] text-sm text-[#302820] focus:bg-white focus:border-[#8B6B52] outline-none"
        />
      </div>
    </div>
  );
};
