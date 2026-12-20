import React, { useEffect, useRef, useState } from 'react';
import {
  BellOff,
  CheckCircle2,
  Coffee,
  Lock,
  Maximize2,
  Minimize2,
  Music,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  Timer,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { FocusMode, FocusSession } from '../types';
import {
  FOCUS_PRESETS,
  calculateElapsedMinutes,
  calculateRemainingSeconds,
  formatTimerClock,
} from '../utils/focusTimer';
import {
  AmbientSoundEngine,
  AMBIENT_SOUND_LABELS_TH,
  type AmbientSoundType,
} from '../utils/ambientSound';
import {
  deleteMp3Track,
  formatAudioTime,
  formatFileSizeMb,
  listStoredMp3Tracks,
  localMp3Player,
  saveMp3Track,
  type AudioPlayerSnapshot,
  type LocalMp3TrackMeta,
} from '../services/audio/localAudioStore';
import { listFocusSessions, recordFocusSession } from '../services/firestore/academicService';
import { formatThaiDateTime } from '../utils/thaiDate';
import { getThaiErrorMessage } from '../services/firebase/config';
import { PrimaryButton, SafeImage, SecondaryButton } from '../components/ui/Common';

type TimerPhase = 'focus' | 'break_5' | 'break_10';
type AudioTab = 'ambient' | 'mp3';

export const FocusModePage: React.FC = () => {
  const { user, subjects, homeworkTasks, setFocusMuteNotifications, pushToast } = useApp();
  const [phase, setPhase] = useState<TimerPhase>('focus');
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

  // Audio panel tab
  const [audioTab, setAudioTab] = useState<AudioTab>('ambient');

  // Ambient sound state (original Web Audio synthesis)
  const soundEngineRef = useRef<AmbientSoundEngine | null>(null);
  const [soundType, setSoundType] = useState<AmbientSoundType>('rain');
  const [soundPlaying, setSoundPlaying] = useState(false);
  const [soundMuted, setSoundMuted] = useState(false);
  const [soundVolume, setSoundVolume] = useState(0.3);

  // Local MP3 state (IndexedDB + single-instance HTMLAudioElement)
  const [mp3Tracks, setMp3Tracks] = useState<LocalMp3TrackMeta[]>([]);
  const [mp3State, setMp3State] = useState<AudioPlayerSnapshot>(() => localMp3Player.getSnapshot());
  const [mp3Busy, setMp3Busy] = useState(false);
  const mp3InputRef = useRef<HTMLInputElement | null>(null);

  const plannedMinutes =
    phase === 'break_5'
      ? 5
      : phase === 'break_10'
      ? 10
      : mode === '25_5'
      ? 25
      : mode === '50_10'
      ? 50
      : Math.min(180, Math.max(1, customMinutes));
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
    const unsub = localMp3Player.subscribe(setMp3State);
    listStoredMp3Tracks()
      .then(setMp3Tracks)
      .catch(() => setMp3Tracks([]));
    return unsub;
  }, []);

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
        if (phase === 'focus') {
          void handleCompleteRef.current(plannedMinutes);
        } else {
          pushToast('หมดเวลาพักแล้ว พร้อมกลับมาโฟกัสรอบถัดไปได้เลย', 'success');
          setPausedRemaining(plannedSeconds);
          setDisplaySeconds(plannedSeconds);
        }
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [isRunning, endTimeMs, pausedRemaining, plannedMinutes, plannedSeconds, phase, pushToast]);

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

  const handleImportMp3 = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setMp3Busy(true);
    try {
      let added = 0;
      for (const file of Array.from(files).slice(0, 5)) {
        const meta = await saveMp3Track(file);
        setMp3Tracks((prev) => [meta, ...prev]);
        added++;
      }
      pushToast(`เพิ่มไฟล์เพลงลงเครื่องแล้ว ${added} เพลง`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'นำเข้าไฟล์ MP3 ไม่สำเร็จ', 'error');
    } finally {
      setMp3Busy(false);
      if (mp3InputRef.current) mp3InputRef.current.value = '';
    }
  };

  const handlePrevNextMp3 = async (dir: -1 | 1) => {
    if (mp3Tracks.length === 0) return;
    const curIdx = mp3Tracks.findIndex((t) => t.id === mp3State.trackId);
    const nextIdx =
      curIdx === -1 ? 0 : (curIdx + dir + mp3Tracks.length) % mp3Tracks.length;
    await localMp3Player.playTrack(mp3Tracks[nextIdx].id);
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

  const selectPhase = (nextPhase: TimerPhase) => {
    completedForEndTimeRef.current = null;
    setIsRunning(false);
    setEndTimeMs(null);
    setPhase(nextPhase);
    const mins =
      nextPhase === 'break_5'
        ? 5
        : nextPhase === 'break_10'
        ? 10
        : mode === '25_5'
        ? 25
        : mode === '50_10'
        ? 50
        : customMinutes;
    setPausedRemaining(mins * 60);
    setDisplaySeconds(mins * 60);
  };

  const selectMode = (next: FocusMode) => {
    completedForEndTimeRef.current = null;
    setIsRunning(false);
    setEndTimeMs(null);
    setPhase('focus');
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
    if (phase !== 'focus') {
      selectPhase('focus');
      pushToast('จบรอบพักเรียบร้อย พร้อมกลับมาโฟกัสต่อ', 'info');
      return;
    }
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

  const progress = Math.min(
    100,
    Math.max(0, ((plannedSeconds - displaySeconds) / Math.max(1, plannedSeconds)) * 100)
  );
  const activeTrack = mp3Tracks.find((t) => t.id === mp3State.trackId);

  const audioPanel = (
    <div className="w-full space-y-4 pt-5 border-t border-[#EEE7DD]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 rounded-[10px] bg-[#F5F1EA]">
          <button
            type="button"
            onClick={() => setAudioTab('ambient')}
            className={`cafe-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-xs font-medium ${
              audioTab === 'ambient'
                ? 'bg-[#FFFEFB] text-[#342A23] shadow-xs'
                : 'text-[#887A6D] hover:text-[#342A23]'
            }`}
          >
            <Waves className="w-3.5 h-3.5" />
            เสียงบรรยากาศ
          </button>
          <button
            type="button"
            onClick={() => setAudioTab('mp3')}
            className={`cafe-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-xs font-medium ${
              audioTab === 'mp3'
                ? 'bg-[#FFFEFB] text-[#342A23] shadow-xs'
                : 'text-[#887A6D] hover:text-[#342A23]'
            }`}
          >
            <Music className="w-3.5 h-3.5" />
            เพลง MP3 ({mp3Tracks.length})
          </button>
        </div>

        {audioTab === 'ambient' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const nextMuted = !soundMuted;
                setSoundMuted(nextMuted);
                soundEngineRef.current?.setMuted(nextMuted);
              }}
              aria-label={soundMuted ? 'เปิดเสียง' : 'ปิดเสียง'}
              className="cafe-press p-1.5 rounded-[8px] border border-[#E6DED3] text-[#6A5C50] hover:bg-[#FAF6F0]"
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
              className="w-24 cafe-slider"
            />
          </div>
        )}
      </div>

      {audioTab === 'ambient' ? (
        <div className="space-y-2">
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
                  className={`cafe-press px-3.5 py-2 rounded-[10px] text-xs font-medium border ${
                    active
                      ? 'bg-[#795B45] text-[#FFFEFB] border-[#795B45]'
                      : 'bg-[#FAF6F0] text-[#6A5C50] border-[#E6DED3] hover:bg-[#EEE7DD]'
                  }`}
                >
                  {active ? '❚❚ ' : '♪ '}
                  {AMBIENT_SOUND_LABELS_TH[t]}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-[#887A6D]">
            สร้างเสียงสดในเบราว์เซอร์ด้วย Web Audio API ไม่ใช้ข้อมูลอินเทอร์เน็ตเพิ่ม
          </p>
        </div>
      ) : (
        <div className="space-y-3 rounded-2xl border border-[#E6DED3] bg-[#FAF6F0] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#342A23]">
                เครื่องเล่น MP3 ส่วนตัวในเครื่อง (IndexedDB)
              </p>
              <p className="text-[11px] text-[#887A6D]">
                ไฟล์เก็บเฉพาะในเบราว์เซอร์ของคุณ เล่นต่อเนื่องแม้สลับหน้า ไม่เล่นอัตโนมัติ
              </p>
            </div>
            <button
              type="button"
              disabled={mp3Busy}
              onClick={() => mp3InputRef.current?.click()}
              className="cafe-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#795B45] hover:bg-[#453326] text-[#FFFEFB] text-xs font-medium disabled:opacity-60"
            >
              <Upload className="w-3.5 h-3.5" />
              {mp3Busy ? 'กำลังนำเข้า...' : 'นำเข้า MP3'}
            </button>
            <input
              ref={mp3InputRef}
              type="file"
              accept=".mp3,audio/mpeg"
              multiple
              className="hidden"
              onChange={(e) => void handleImportMp3(e.target.files)}
            />
          </div>

          {mp3State.error && (
            <p className="text-xs text-[#B66D62] bg-[#F9ECE9] border border-[#E6C5BE] rounded-[8px] px-3 py-2">
              {mp3State.error}
            </p>
          )}

          {mp3Tracks.length > 0 && (
            <>
              <div className="rounded-xl bg-[#FFFEFB] border border-[#E6DED3] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[#342A23] truncate">
                    {activeTrack ? activeTrack.name : 'เลือกเพลงด้านล่างเพื่อเริ่มฟัง'}
                  </p>
                  <span className="text-[11px] font-mono text-[#887A6D] tabular-nums shrink-0">
                    {formatAudioTime(mp3State.currentTime)} / {formatAudioTime(mp3State.duration)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={mp3State.duration || 100}
                  step={0.5}
                  value={Math.min(mp3State.currentTime, mp3State.duration || 100)}
                  disabled={!activeTrack}
                  onChange={(e) => localMp3Player.seek(Number(e.target.value))}
                  aria-label="ตำแหน่งเวลาเพลง"
                  className="w-full cafe-slider disabled:opacity-40"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handlePrevNextMp3(-1)}
                      aria-label="เพลงก่อนหน้า"
                      className="cafe-press p-1.5 rounded-[8px] border border-[#E6DED3] text-[#342A23] hover:bg-[#FAF6F0]"
                    >
                      <SkipBack className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (mp3State.isPlaying) {
                          localMp3Player.pause();
                        } else {
                          const targetId = activeTrack?.id || mp3Tracks[0]?.id;
                          if (targetId) void localMp3Player.playTrack(targetId);
                        }
                      }}
                      aria-label={mp3State.isPlaying ? 'หยุดเพลงชั่วคราว' : 'เล่นเพลง'}
                      className="cafe-press px-3 py-1.5 rounded-[8px] bg-[#795B45] text-[#FFFEFB] hover:bg-[#453326] inline-flex items-center gap-1 text-xs font-medium"
                    >
                      {mp3State.isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      {mp3State.isPlaying ? 'หยุด' : 'เล่น'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePrevNextMp3(1)}
                      aria-label="เพลงถัดไป"
                      className="cafe-press p-1.5 rounded-[8px] border border-[#E6DED3] text-[#342A23] hover:bg-[#FAF6F0]"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => localMp3Player.toggleLoop()}
                      aria-label="เล่นวนซ้ำ"
                      title="เล่นวนซ้ำ"
                      className={`cafe-press p-1.5 rounded-[8px] border ${
                        mp3State.loop
                          ? 'border-[#795B45] bg-[#EEE7DD] text-[#795B45]'
                          : 'border-[#E6DED3] text-[#887A6D]'
                      }`}
                    >
                      <Repeat className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => localMp3Player.toggleMute()}
                      aria-label={mp3State.muted ? 'เปิดเสียงเพลง' : 'ปิดเสียงเพลง'}
                      className="text-[#6A5C50] hover:text-[#342A23]"
                    >
                      {mp3State.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={mp3State.volume}
                      onChange={(e) => localMp3Player.setVolume(Number(e.target.value))}
                      aria-label="ระดับเสียงเพลง MP3"
                      className="w-20 cafe-slider"
                    />
                  </div>
                </div>
              </div>

              <ul className="space-y-1.5 max-h-40 overflow-y-auto">
                {mp3Tracks.map((tr) => {
                  const isCurrent = tr.id === mp3State.trackId;
                  return (
                    <li
                      key={tr.id}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] border text-xs transition-colors ${
                        isCurrent
                          ? 'bg-[#FFFEFB] border-[#B58B68] text-[#342A23]'
                          : 'bg-[#FFFEFB]/70 border-[#EEE7DD] text-[#6A5C50]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (isCurrent && mp3State.isPlaying) localMp3Player.pause();
                          else void localMp3Player.playTrack(tr.id);
                        }}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left"
                      >
                        <Music className={`w-3.5 h-3.5 shrink-0 ${isCurrent ? 'text-[#795B45]' : 'text-[#887A6D]'}`} />
                        <span className="truncate font-medium">{tr.name}</span>
                        <span className="text-[11px] text-[#887A6D] shrink-0 tabular-nums">
                          {formatFileSizeMb(tr.size)}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          localMp3Player.stopIfTrack(tr.id);
                          await deleteMp3Track(tr.id);
                          setMp3Tracks((prev) => prev.filter((item) => item.id !== tr.id));
                          pushToast('ลบเพลงออกจากเครื่องแล้ว', 'info');
                        }}
                        aria-label={`ลบเพลง ${tr.name}`}
                        className="text-[#887A6D] hover:text-[#B66D62] shrink-0 p-0.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );

  // Lock-in Distraction-Free Overlay (with quiet café window mood)
  if (lockInMode) {
    return (
      <div className="fixed inset-0 z-50 bg-[#2C241E] text-[#F5F1EA] flex flex-col items-center justify-between p-6 sm:p-10 overflow-hidden">
        <SafeImage
          src="/assets/cafe/cafe_focus_window.jpg"
          alt="มุมริมหน้าต่างคาเฟ่เงียบสงบ"
          containerClassName="!absolute inset-0 w-full h-full opacity-20"
          className="w-full h-full object-cover"
          overlayClassName="absolute inset-0 bg-[#2C241E]/72"
        />
        <div className="relative z-10 w-full max-w-4xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-[#E6DED3]">
            <BellOff className="w-4 h-4 text-[#B58B68]" />
            <span>ปิดเสียงแจ้งเตือนใน StudySpace ชั่วคราว</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="cafe-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border border-[#6A5A4B] text-xs hover:bg-[#3A3028]"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              {isFullscreen ? 'ออกเต็มจอ' : 'เต็มหน้าจอ'}
            </button>
            <button
              type="button"
              onClick={() => setLockInMode(false)}
              className="cafe-press px-3.5 py-1.5 rounded-[10px] bg-[#453326] text-xs font-medium hover:bg-[#574131]"
            >
              ออกจากโหมดล็อกสมาธิ
            </button>
          </div>
        </div>

        <div className="relative z-10 flex flex-col items-center text-center space-y-6 my-auto">
          {(objective || selectedTask || selectedSubject || phase !== 'focus') && (
            <div className="space-y-1">
              <p className="text-xs tracking-wide text-[#B58B68]">
                {phase === 'focus' ? 'เป้าหมายรอบนี้' : 'ช่วงพักสายตา'}
              </p>
              <h2 className="text-xl sm:text-2xl font-semibold text-[#FFFEFB] max-w-xl">
                {phase === 'focus'
                  ? objective.trim() || selectedTask?.title || selectedSubject?.name
                  : phase === 'break_5'
                  ? 'พัก 5 นาที ยืดเหยียดและจิบน้ำ'
                  : 'พัก 10 นาที ปล่อยใจสบาย ๆ'}
              </h2>
            </div>
          )}

          <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="52" fill="none" stroke="#453326" strokeWidth="5" />
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke={phase === 'focus' ? '#B58B68' : '#71866C'}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 52}`}
                strokeDashoffset={`${2 * Math.PI * 52 * (1 - progress / 100)}`}
                className="transition-[stroke-dashoffset] duration-300"
              />
            </svg>
            <span className="absolute font-mono text-6xl font-semibold text-[#FFFEFB] tabular-nums">
              {formatTimerClock(displaySeconds)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {!isRunning ? (
              <button
                type="button"
                onClick={handleStart}
                className="cafe-press inline-flex items-center gap-2 px-6 py-2.5 rounded-[10px] bg-[#B58B68] text-[#2C241E] text-sm font-semibold hover:bg-[#C69F7D]"
              >
                <Play className="w-4 h-4" />
                เริ่มจับเวลา
              </button>
            ) : (
              <button
                type="button"
                onClick={handlePause}
                className="cafe-press inline-flex items-center gap-2 px-6 py-2.5 rounded-[10px] bg-white/15 text-[#FFFEFB] text-sm font-medium hover:bg-white/25"
              >
                <Pause className="w-4 h-4" />
                พักชั่วคราว
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleComplete()}
              className="cafe-press inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[10px] border border-[#71866C] text-[#D3E2CF] text-sm font-medium hover:bg-[#71866C]/20"
            >
              <CheckCircle2 className="w-4 h-4" />
              {phase === 'focus' ? 'จบและบันทึก' : 'จบรอบพัก'}
            </button>
          </div>
        </div>

        <div className="relative z-10 w-full max-w-xl text-center space-y-2">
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
                  className={`cafe-press px-3 py-1 rounded-[8px] text-xs border ${
                    active
                      ? 'bg-[#B58B68] text-[#2C241E] border-[#B58B68] font-medium'
                      : 'border-[#6A5A4B] text-[#E6DED3] hover:bg-[#3A3028]'
                  }`}
                >
                  {AMBIENT_SOUND_LABELS_TH[t]}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-[#B8AA9B]">
            หมายเหตุ: เว็บแอปสามารถปิดการแจ้งเตือนภายใน StudySpace เท่านั้น ไม่สามารถปิดการแจ้งเตือนจากระบบปฏิบัติการหรือแอปอื่นได้
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Quiet Café Window Seat Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[#E6DED3] bg-[#EEE7DD] min-h-[126px] flex items-center">
        <SafeImage
          src="/assets/cafe/cafe_focus_window.jpg"
          alt="ที่นั่งริมหน้าต่างในคาเฟ่เงียบสงบพร้อมแก้วกาแฟร้อนและหนังสือเปิดไว้"
          containerClassName="!absolute inset-0 w-full h-full"
          className="w-full h-full object-cover object-center"
          overlayClassName="absolute inset-0 bg-gradient-to-r from-[#342A23]/82 via-[#342A23]/55 to-[#342A23]/20"
        />
        <div className="relative z-10 w-full p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-2xl font-semibold text-[#FFFEFB] tracking-tight">มุมโฟกัสริมหน้าต่าง</h2>
            <p className="text-sm text-[#F5F1EA]/85">
              จับเวลาแม่นยำจาก timestamp จริง พร้อมเสียงบรรยากาศและเครื่องเล่น MP3 ส่วนตัวในเครื่อง
            </p>
          </div>
          <button
            type="button"
            onClick={() => setLockInMode(true)}
            className="cafe-press inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-[10px] bg-[#FFFEFB]/95 hover:bg-[#FFFEFB] text-[#342A23] text-sm font-medium shadow-xs whitespace-nowrap"
          >
            <Lock className="w-4 h-4 text-[#795B45]" />
            เข้าสู่โหมดล็อกสมาธิ
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 cafe-card p-6 sm:p-8 flex flex-col items-center space-y-6">
          {/* Focus / Break Phase Switch */}
          <div className="flex flex-wrap items-center justify-center gap-2 w-full">
            <div className="flex items-center gap-1 p-1 rounded-[10px] bg-[#F5F1EA]">
              <button
                type="button"
                onClick={() => selectPhase('focus')}
                className={`cafe-press px-3.5 py-1.5 rounded-[8px] text-xs font-medium whitespace-nowrap ${
                  phase === 'focus' ? 'bg-[#FFFEFB] text-[#342A23] shadow-xs' : 'text-[#887A6D]'
                }`}
              >
                เวลาโฟกัส
              </button>
              <button
                type="button"
                onClick={() => selectPhase('break_5')}
                className={`cafe-press inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] text-xs font-medium whitespace-nowrap ${
                  phase === 'break_5' ? 'bg-[#FFFEFB] text-[#71866C] shadow-xs' : 'text-[#887A6D]'
                }`}
              >
                <Coffee className="w-3 h-3" />
                พัก 5 น.
              </button>
              <button
                type="button"
                onClick={() => selectPhase('break_10')}
                className={`cafe-press inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] text-xs font-medium whitespace-nowrap ${
                  phase === 'break_10' ? 'bg-[#FFFEFB] text-[#71866C] shadow-xs' : 'text-[#887A6D]'
                }`}
              >
                <Coffee className="w-3 h-3" />
                พัก 10 น.
              </button>
            </div>
          </div>

          {phase === 'focus' && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {FOCUS_PRESETS.map((p) => (
                <button
                  key={p.mode}
                  type="button"
                  onClick={() => selectMode(p.mode)}
                  className={`cafe-press px-3.5 py-1.5 rounded-[8px] text-xs font-medium border whitespace-nowrap ${
                    mode === p.mode
                      ? 'bg-[#795B45] text-[#FFFEFB] border-[#795B45]'
                      : 'bg-[#FAF6F0] text-[#6A5C50] border-[#E6DED3] hover:bg-[#EEE7DD]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}

          {phase === 'focus' && mode === 'custom' && !isRunning && (
            <div className="flex items-center gap-2 text-sm text-[#342A23]">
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
                className="w-20 px-2.5 py-1.5 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-center tabular-nums focus:border-[#795B45] outline-none"
              />
            </div>
          )}

          {/* Calm Circular Timer */}
          <div className="relative w-56 h-56 sm:w-64 sm:h-64 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="52" fill="none" stroke="#EEE7DD" strokeWidth="6" />
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke={phase === 'focus' ? '#795B45' : '#71866C'}
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 52}`}
                strokeDashoffset={`${2 * Math.PI * 52 * (1 - progress / 100)}`}
                className="transition-[stroke-dashoffset] duration-300"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-5xl sm:text-[54px] font-semibold text-[#342A23] tabular-nums tracking-tight">
                {formatTimerClock(displaySeconds)}
              </span>
              <span className="text-xs text-[#887A6D] mt-1">
                {phase !== 'focus'
                  ? isRunning
                    ? 'กำลังพักสายตา...'
                    : 'พร้อมพักสักครู่'
                  : isRunning
                  ? 'กำลังโฟกัส...'
                  : 'พร้อมเริ่มต้น'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {!isRunning ? (
              <PrimaryButton onClick={handleStart} className="px-6">
                <Play className="w-4 h-4" />
                {displaySeconds < plannedSeconds && displaySeconds > 0 ? 'ทำต่อ' : 'เริ่มจับเวลา'}
              </PrimaryButton>
            ) : (
              <button
                type="button"
                onClick={handlePause}
                className="cafe-press inline-flex items-center gap-2 px-6 py-2.5 rounded-[10px] bg-[#342A23] text-[#FFFEFB] text-sm font-medium hover:bg-[#453326]"
              >
                <Pause className="w-4 h-4" />
                พักชั่วคราว
              </button>
            )}
            <SecondaryButton onClick={handleReset}>
              <RotateCcw className="w-4 h-4" />
              รีเซ็ต
            </SecondaryButton>
            <button
              type="button"
              onClick={() => void handleComplete()}
              className="cafe-press inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[10px] border border-[#C8D7C4] bg-[#EEF3EC] text-sm font-medium text-[#4E6449] hover:bg-[#E1ECE0]"
            >
              <CheckCircle2 className="w-4 h-4" />
              {phase === 'focus' ? 'จบและบันทึก' : 'จบรอบพัก'}
            </button>
          </div>

          {phase === 'focus' && (
            <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[#F5F1EA]">
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                aria-label="เลือกรายวิชา"
                className="px-3 py-2 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-xs focus:border-[#795B45] outline-none"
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
                className="px-3 py-2 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-xs focus:border-[#795B45] outline-none"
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
                className="sm:col-span-2 px-3 py-2 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-xs focus:border-[#795B45] outline-none"
              />
            </div>
          )}

          {audioPanel}
        </section>

        <aside className="lg:col-span-5 cafe-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Timer className="w-4 h-4 text-[#795B45]" />
            <h3 className="text-base font-semibold text-[#342A23]">ประวัติการโฟกัสล่าสุด</h3>
          </div>
          {history.length === 0 ? (
            <p className="text-xs text-[#887A6D] py-6 text-center leading-relaxed">
              ยังไม่มีประวัติการโฟกัส เริ่มรอบแรกและกด &quot;จบและบันทึก&quot; เพื่อเก็บสถิติ
            </p>
          ) : (
            <ul className="divide-y divide-[#F5F1EA]">
              {history.slice(0, 12).map((s) => (
                <li key={s.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-[#342A23] truncate">
                      {s.taskTitle || s.subject || 'อ่านหนังสือทั่วไป'}
                    </p>
                    <p className="text-xs text-[#887A6D] tabular-nums">
                      {s.subject ? `${s.subject} · ` : ''}
                      {formatThaiDateTime(s.completedAt)}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-semibold text-[#795B45] tabular-nums shrink-0">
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
