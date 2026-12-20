import React, { useEffect, useRef, useState } from 'react';
import {
  BellOff,
  CheckCircle2,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { FocusMode, FocusSession } from '../types';
import {
  FOCUS_PRESETS,
  calculateElapsedMinutes,
  calculateRemainingSeconds,
  formatTimerClock,
} from '../utils/focusTimer';
import { AmbientSoundEngine, AMBIENT_SOUND_LABELS_TH, type AmbientSoundType } from '../utils/ambientSound';
import { listFocusSessions, recordFocusSession } from '../services/firestore/academicService';
import { formatThaiDateTime } from '../utils/thaiDate';
import { getThaiErrorMessage } from '../services/firebase/config';

export const FocusModePage: React.FC = () => {
  const { user, subjects, homeworkTasks, setFocusMuteNotifications, pushToast } = useApp();
  const [mode, setMode] = useState<FocusMode>('25_5');
  const [customMinutes, setCustomMinutes] = useState(30);
  const [isRunning, setIsRunning] = useState(false);
  const [endTimeMs, setEndTimeMs] = useState<number | null>(null);
  const [pausedRemaining, setPausedRemaining] = useState(25 * 60);
  const [displaySeconds, setDisplaySeconds] = useState(25 * 60);

  const [subjectId, setSubjectId] = useState('');
  const [taskId, setTaskId] = useState('');
  const [objective, setObjective] = useState('');
  const [lockInMode, setLockInMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [history, setHistory] = useState<FocusSession[]>([]);

  // Ambient sound state (original Web Audio synthesis)
  const soundEngineRef = useRef<AmbientSoundEngine | null>(null);
  const [soundType, setSoundType] = useState<AmbientSoundType>('rain');
  const [soundPlaying, setSoundPlaying] = useState(false);
  const [soundMuted, setSoundMuted] = useState(false);
  const [soundVolume, setSoundVolume] = useState(0.3);

  const plannedMinutes =
    mode === '25_5' ? 25 : mode === '50_10' ? 50 : Math.min(180, Math.max(1, customMinutes));
  const plannedSeconds = plannedMinutes * 60;

  const selectedSubject = subjects.find((s) => s.id === subjectId);
  const selectedTask = homeworkTasks.find((t) => t.id === taskId);
  const completedForEndTimeRef = useRef<number | null>(null);
  const handleCompleteRef = useRef<(overrideMinutes?: number) => Promise<void>>(async () => {});

  useEffect(() => {
    soundEngineRef.current = new AmbientSoundEngine();
    return () => {
      soundEngineRef.current?.stop();
      setFocusMuteNotifications(false);
    };
  }, [setFocusMuteNotifications]);

  useEffect(() => {
    setFocusMuteNotifications(lockInMode);
  }, [lockInMode, setFocusMuteNotifications]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!user) return;
    listFocusSessions(user.uid)
      .then(setHistory)
      .catch(() => setHistory([]));
  }, [user]);

  useEffect(() => {
    if (!isRunning) return;
    const tick = () => {
      const rem = calculateRemainingSeconds(endTimeMs, pausedRemaining, Date.now());
      setDisplaySeconds(rem);
      if (rem <= 0 && endTimeMs !== null && completedForEndTimeRef.current !== endTimeMs) {
        completedForEndTimeRef.current = endTimeMs;
        setIsRunning(false);
        setEndTimeMs(null);
        setPausedRemaining(0);
        void handleCompleteRef.current(plannedMinutes);
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [isRunning, endTimeMs, pausedRemaining, plannedMinutes]);

  const toggleSound = (nextType?: AmbientSoundType) => {
    const engine = soundEngineRef.current;
    if (!engine) return;
    const target = nextType ?? soundType;
    if (nextType) setSoundType(nextType);
    if (soundPlaying && !nextType) {
      engine.stop();
      setSoundPlaying(false);
    } else {
      engine.setVolume(soundVolume);
      engine.setMuted(soundMuted);
      engine.start(target);
      setSoundPlaying(true);
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      pushToast('เบราว์เซอร์นี้ไม่รองรับโหมดเต็มหน้าจอ', 'info');
    }
  };

  const selectMode = (next: FocusMode) => {
    completedForEndTimeRef.current = null;
    setIsRunning(false);
    setEndTimeMs(null);
    setMode(next);
    const mins = next === '25_5' ? 25 : next === '50_10' ? 50 : customMinutes;
    setPausedRemaining(mins * 60);
    setDisplaySeconds(mins * 60);
  };

  const handleStart = () => {
    completedForEndTimeRef.current = null;
    const startRem = displaySeconds > 0 ? displaySeconds : plannedSeconds;
    setPausedRemaining(startRem);
    setEndTimeMs(Date.now() + startRem * 1000);
    setIsRunning(true);
  };

  const handlePause = () => {
    const rem = calculateRemainingSeconds(endTimeMs, pausedRemaining, Date.now());
    completedForEndTimeRef.current = null;
    setIsRunning(false);
    setEndTimeMs(null);
    setPausedRemaining(rem);
    setDisplaySeconds(rem);
  };

  const handleReset = () => {
    completedForEndTimeRef.current = null;
    setIsRunning(false);
    setEndTimeMs(null);
    setPausedRemaining(plannedSeconds);
    setDisplaySeconds(plannedSeconds);
  };

  const handleComplete = async (overrideMinutes?: number) => {
    if (!user) return;
    const mins = overrideMinutes ?? calculateElapsedMinutes(plannedSeconds, displaySeconds);
    setIsRunning(false);
    setEndTimeMs(null);
    if (mins < 1) {
      pushToast('ยังไม่มีเวลาโฟกัสสะสมสำหรับบันทึก', 'info');
      return;
    }
    try {
      const saved = await recordFocusSession(user.uid, {
        mode,
        durationMinutes: mins,
        subjectId: selectedSubject?.id,
        subject: selectedSubject?.name || selectedTask?.subjectName || undefined,
        linkedTaskId: selectedTask?.id,
        taskTitle: objective.trim() || selectedTask?.title || undefined,
      });
      setHistory((prev) => [saved, ...prev]);
      setPausedRemaining(plannedSeconds);
      setDisplaySeconds(plannedSeconds);
      setLockInMode(false);
      pushToast(`บันทึกเวลาโฟกัส ${mins} นาทีเรียบร้อยแล้ว`, 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    }
  };
  handleCompleteRef.current = handleComplete;

  const progress = Math.min(100, Math.max(0, ((plannedSeconds - displaySeconds) / Math.max(1, plannedSeconds)) * 100));

  const soundControls = (
    <div className="w-full space-y-3 pt-4 border-t border-[#F0EAE0]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#302820]">เสียงบรรยากาศระหว่างอ่าน (สร้างสดด้วย Web Audio)</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const nextMuted = !soundMuted;
              setSoundMuted(nextMuted);
              soundEngineRef.current?.setMuted(nextMuted);
            }}
            aria-label={soundMuted ? 'เปิดเสียง' : 'ปิดเสียง'}
            className="p-1.5 rounded-lg border border-[#E0D7CB] text-[#6A5D52] hover:bg-[#FAF7F2]"
          >
            {soundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={soundVolume}
            onChange={(e) => {
              const v = Number(e.target.value);
              setSoundVolume(v);
              soundEngineRef.current?.setVolume(v);
            }}
            aria-label="ระดับเสียงบรรยากาศ"
            className="w-24 accent-[#8B6B52]"
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {(['rain', 'cafe', 'waves'] as AmbientSoundType[]).map((t) => {
          const active = soundPlaying && soundType === t;
          return (
            <button
              key={t}
              type="button"
              onClick={() => {
                if (active) toggleSound();
                else toggleSound(t);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                active
                  ? 'bg-[#8B6B52] text-white border-[#8B6B52]'
                  : 'bg-[#FAF7F2] text-[#6A5D52] border-[#E0D7CB] hover:bg-[#EFE9DF]'
              }`}
            >
              {active ? '❚❚ ' : '♪ '}
              {AMBIENT_SOUND_LABELS_TH[t]}
            </button>
          );
        })}
      </div>
    </div>
  );

  // Lock-in Distraction-Free Overlay
  if (lockInMode) {
    return (
      <div className="fixed inset-0 z-50 bg-[#2C241E] text-[#F5F1EA] flex flex-col items-center justify-between p-6 sm:p-10">
        <div className="w-full max-w-4xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-[#D5C9B9]">
            <BellOff className="w-4 h-4 text-[#B18B6A]" />
            <span>ปิดเสียงแจ้งเตือนใน StudySpace ชั่วคราว</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#53463B] text-xs hover:bg-[#3A3028]"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              {isFullscreen ? 'ออกเต็มจอ' : 'เต็มหน้าจอ'}
            </button>
            <button
              type="button"
              onClick={() => setLockInMode(false)}
              className="px-3.5 py-1.5 rounded-lg bg-[#473B31] text-xs font-medium hover:bg-[#57493D]"
            >
              ออกจากโหมดล็อกสมาธิ
            </button>
          </div>
        </div>

        <div className="flex flex-col items-center text-center space-y-6 my-auto">
          {(objective || selectedTask || selectedSubject) && (
            <div className="space-y-1">
              <p className="text-xs tracking-wide text-[#B18B6A]">เป้าหมายรอบนี้</p>
              <h2 className="text-xl sm:text-2xl font-semibold text-white max-w-xl">
                {objective.trim() || selectedTask?.title || selectedSubject?.name}
              </h2>
            </div>
          )}

          <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="52" fill="none" stroke="#473B31" strokeWidth="5" />
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke="#B18B6A"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 52}`}
                strokeDashoffset={`${2 * Math.PI * 52 * (1 - progress / 100)}`}
              />
            </svg>
            <span className="absolute font-mono text-6xl font-semibold text-white tabular-nums">
              {formatTimerClock(displaySeconds)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {!isRunning ? (
              <button
                type="button"
                onClick={handleStart}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#B18B6A] text-[#2C241E] text-sm font-semibold hover:bg-[#C39E7C]"
              >
                <Play className="w-4 h-4" />
                เริ่มจับเวลา
              </button>
            ) : (
              <button
                type="button"
                onClick={handlePause}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-white/15 text-white text-sm font-medium hover:bg-white/25"
              >
                <Pause className="w-4 h-4" />
                พักชั่วคราว
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleComplete()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#5B7C65] text-[#C8DFCE] text-sm font-medium hover:bg-[#5B7C65]/20"
            >
              <CheckCircle2 className="w-4 h-4" />
              จบและบันทึก
            </button>
          </div>
        </div>

        <div className="w-full max-w-xl text-center space-y-2">
          <div className="flex flex-wrap justify-center gap-2">
            {(['rain', 'cafe', 'waves'] as AmbientSoundType[]).map((t) => {
              const active = soundPlaying && soundType === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    if (active) toggleSound();
                    else toggleSound(t);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs border ${
                    active
                      ? 'bg-[#B18B6A] text-[#2C241E] border-[#B18B6A] font-medium'
                      : 'border-[#53463B] text-[#D5C9B9] hover:bg-[#3A3028]'
                  }`}
                >
                  {AMBIENT_SOUND_LABELS_TH[t]}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-[#A89A8B]">
            หมายเหตุ: เว็บแอปสามารถปิดการแจ้งเตือนภายใน StudySpace เท่านั้น ไม่สามารถปิดการแจ้งเตือนจากระบบปฏิบัติการหรือแอปอื่นได้
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold text-[#302820]">โหมดโฟกัส</h2>
          <p className="text-sm text-[#87796C]">
            จับเวลาจาก timestamp จริง แม่นยำแม้สลับแท็บ พร้อมเสียงบรรยากาศและโหมดล็อกสมาธิ
          </p>
        </div>
        <button
          type="button"
          onClick={() => setLockInMode(true)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#302820] text-white text-sm font-medium hover:bg-[#44392F] whitespace-nowrap"
        >
          <Lock className="w-4 h-4" />
          เข้าสู่โหมดล็อกสมาธิ
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-[#E0D7CB] rounded-2xl p-6 sm:p-8 flex flex-col items-center space-y-6">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F5F1EA]">
            {FOCUS_PRESETS.map((p) => (
              <button
                key={p.mode}
                type="button"
                onClick={() => selectMode(p.mode)}
                className={`px-4 py-2 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  mode === p.mode ? 'bg-white text-[#302820] shadow-xs' : 'text-[#87796C]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {mode === 'custom' && !isRunning && (
            <div className="flex items-center gap-2 text-sm text-[#302820]">
              <label htmlFor="custom-mins">กำหนดเวลา (นาที):</label>
              <input
                id="custom-mins"
                type="number"
                min={1}
                max={180}
                value={customMinutes}
                onChange={(e) => {
                  const val = Math.min(180, Math.max(1, Number(e.target.value) || 1));
                  setCustomMinutes(val);
                  setPausedRemaining(val * 60);
                  setDisplaySeconds(val * 60);
                }}
                className="w-20 px-2.5 py-1.5 rounded-lg border border-[#E0D7CB] text-center tabular-nums"
              />
            </div>
          )}

          {/* Circular Timer */}
          <div className="relative w-56 h-56 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="52" fill="none" stroke="#EBE4DA" strokeWidth="6" />
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke="#8B6B52"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 52}`}
                strokeDashoffset={`${2 * Math.PI * 52 * (1 - progress / 100)}`}
                className="transition-[stroke-dashoffset] duration-300"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-5xl font-semibold text-[#302820] tabular-nums tracking-tight">
                {formatTimerClock(displaySeconds)}
              </span>
              <span className="text-xs text-[#87796C] mt-1">
                {isRunning ? 'กำลังโฟกัส...' : 'พร้อมเริ่มต้น'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {!isRunning ? (
              <button
                type="button"
                onClick={handleStart}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F]"
              >
                <Play className="w-4 h-4" />
                {displaySeconds < plannedSeconds && displaySeconds > 0 ? 'ทำต่อ' : 'เริ่มจับเวลา'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handlePause}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#302820] text-white text-sm font-medium hover:bg-[#44392F]"
              >
                <Pause className="w-4 h-4" />
                พักชั่วคราว
              </button>
            )}
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#D9CFC2] text-sm font-medium text-[#302820] hover:bg-[#FAF7F2]"
            >
              <RotateCcw className="w-4 h-4" />
              รีเซ็ต
            </button>
            <button
              type="button"
              onClick={() => void handleComplete()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#C7DBC9] bg-[#EDF3EE] text-sm font-medium text-[#4F7259] hover:bg-[#E1ECE3]"
            >
              <CheckCircle2 className="w-4 h-4" />
              จบและบันทึก
            </button>
          </div>

          <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[#F5F1EA]">
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              aria-label="เลือกรายวิชา"
              className="px-3 py-2 rounded-lg border border-[#E0D7CB] bg-white text-xs"
            >
              <option value="">เลือกรายวิชา (ไม่บังคับ)</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={taskId}
              onChange={(e) => {
                const id = e.target.value;
                setTaskId(id);
                const found = homeworkTasks.find((t) => t.id === id);
                if (found && !subjectId && found.subjectId) {
                  setSubjectId(found.subjectId);
                }
              }}
              aria-label="เลือกการบ้านที่กำลังทำ"
              className="px-3 py-2 rounded-lg border border-[#E0D7CB] bg-white text-xs"
            >
              <option value="">เลือกการบ้าน (ไม่บังคับ)</option>
              {homeworkTasks
                .filter((t) => t.status !== 'completed')
                .slice(0, 50)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
            </select>
            <input
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              placeholder="เป้าหมายการอ่านรอบนี้ เช่น สรุปจบ 2 บท"
              className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#E0D7CB] text-xs"
            />
          </div>

          {soundControls}
        </section>

        <aside className="lg:col-span-5 bg-white border border-[#E0D7CB] rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Timer className="w-4 h-4 text-[#8B6B52]" />
            <h3 className="text-base font-semibold text-[#302820]">ประวัติการโฟกัสล่าสุด</h3>
          </div>
          {history.length === 0 ? (
            <p className="text-xs text-[#87796C] py-6 text-center">
              ยังไม่มีประวัติการโฟกัส เริ่มรอบแรกและกด &quot;จบและบันทึก&quot; เพื่อเก็บสถิติ
            </p>
          ) : (
            <ul className="divide-y divide-[#F5F1EA]">
              {history.slice(0, 12).map((s) => (
                <li key={s.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-[#302820] truncate">
                      {s.taskTitle || s.subject || 'อ่านหนังสือทั่วไป'}
                    </p>
                    <p className="text-xs text-[#87796C] tabular-nums">
                      {s.subject ? `${s.subject} · ` : ''}
                      {formatThaiDateTime(s.completedAt)}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-semibold text-[#8B6B52] tabular-nums shrink-0">
                    {s.durationMinutes} นาที
                  </span>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
};
