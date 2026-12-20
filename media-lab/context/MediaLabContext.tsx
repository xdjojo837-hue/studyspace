import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
  FeasibilityTestItem,
  LocalMp3Track,
  MediaCategory,
  MediaLabSettings,
  Mp3Playlist,
  NavPage,
  PlaybackLifecycleStatus,
  TestStatus,
  TimerPreset,
  TimerSession,
  YouTubeCollection,
  YouTubeEntry,
} from '../types';
import {
  clearAllLabMetadata,
  createId,
  DEFAULT_SETTINGS,
  loadMp3Playlists,
  loadSettings,
  loadStoredTests,
  loadTimerSessions,
  loadYouTubeCollections,
  loadYouTubeEntries,
  saveMp3Playlists,
  saveSettings,
  saveStoredTests,
  saveTimerSessions,
  saveYouTubeCollections,
  saveYouTubeEntries,
} from '../utils/storage';
import {
  clearAllMp3Records,
  deleteMp3TrackRecord,
  listMp3TrackMetadata,
  saveMp3TrackRecord,
  updateMp3TrackMetadata,
} from '../utils/mp3Db';
import { mergeStoredTests, createInitialFeasibilityTests } from '../utils/testRegistry';
import { calculateElapsedMinutes, calculateRemainingSeconds } from '../utils/timer';

interface ToastMsg {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'error';
}

interface MediaLabContextValue {
  page: NavPage;
  setPage: (p: NavPage) => void;

  // YouTube
  youtubeEntries: YouTubeEntry[];
  youtubeCollections: YouTubeCollection[];
  addYouTubeEntry: (entry: Omit<YouTubeEntry, 'id' | 'dateAdded' | 'watched' | 'lastStatus'>) => boolean;
  updateYouTubeEntry: (id: string, patch: Partial<YouTubeEntry>) => void;
  deleteYouTubeEntry: (id: string) => void;
  addYouTubeCollection: (name: string, category: MediaCategory) => { ok: boolean; error?: string };
  renameYouTubeCollection: (id: string, nextName: string) => void;
  deleteYouTubeCollection: (id: string) => void;
  importYouTubeLibrary: (entries: YouTubeEntry[], collections: YouTubeCollection[]) => void;

  // Single active YouTube player coordinator
  activeYtPlayerOwner: string | null;
  claimActiveYtPlayer: (ownerId: string, pausePrevious: () => void) => void;
  releaseActiveYtPlayer: (ownerId: string) => void;

  // Local MP3 (IndexedDB)
  mp3Tracks: LocalMp3Track[];
  mp3Playlists: Mp3Playlist[];
  mp3LoadedFromDb: boolean;
  mp3LoadError: string | null;
  addMp3Track: (meta: LocalMp3Track, blob: Blob) => Promise<{ ok: boolean; error?: string }>;
  removeMp3Track: (id: string) => Promise<void>;
  reorderMp3Track: (id: string, direction: 'up' | 'down') => Promise<void>;
  addMp3Playlist: (name: string) => { ok: boolean; id?: string; error?: string };
  renameMp3Playlist: (id: string, nextName: string) => void;
  deleteMp3Playlist: (id: string) => Promise<void>;
  clearMp3Library: () => Promise<void>;

  // Independent Focus Timer
  timerPreset: TimerPreset;
  timerPhase: 'focus' | 'break';
  focusMinutes: number;
  breakMinutes: number;
  timerObjective: string;
  setTimerObjective: (v: string) => void;
  timerRunning: boolean;
  timerRemainingSec: number;
  timerPlannedSec: number;
  timerSessions: TimerSession[];
  selectTimerPreset: (preset: TimerPreset) => void;
  setCustomTimerDurations: (focusMins: number, breakMins: number) => void;
  setTimerPhaseMode: (phase: 'focus' | 'break') => void;
  startTimer: () => void;
  pauseTimer: () => void;
  resetTimer: () => void;
  endTimerSession: (sourceContext: 'timer' | 'youtube_focus') => void;

  // Feasibility Tests
  tests: FeasibilityTestItem[];
  recordTestResult: (
    id: string,
    status: TestStatus,
    result: string,
    options?: { errorInfo?: string; verified?: boolean }
  ) => void;
  resetTestResults: () => void;

  // Settings & Utilities
  settings: MediaLabSettings;
  updateSettings: (patch: Partial<MediaLabSettings>) => void;
  clearMetadataOnly: () => void;
  storageWarning: string | null;
  toasts: ToastMsg[];
  pushToast: (text: string, tone?: ToastMsg['tone']) => void;
  dismissToast: (id: string) => void;
  lastTabVisibilityEvent: string | null;
  recordYtPlaybackStatus: (
    entryId: string,
    status: PlaybackLifecycleStatus,
    errorCode?: number,
    errorMessage?: string
  ) => void;
}

const MediaLabContext = createContext<MediaLabContextValue | null>(null);

export const MediaLabProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [page, setPage] = useState<NavPage>('overview');
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMsg[]>([]);

  const pushToast = useCallback((text: string, tone: ToastMsg['tone'] = 'info') => {
    const id = createId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Load local metadata
  const [youtubeEntries, setYoutubeEntries] = useState<YouTubeEntry[]>(() => {
    const res = loadYouTubeEntries();
    if (res.error) setStorageWarning(res.error);
    return res.value;
  });
  const [youtubeCollections, setYoutubeCollections] = useState<YouTubeCollection[]>(() => loadYouTubeCollections().value);
  const [mp3Playlists, setMp3Playlists] = useState<Mp3Playlist[]>(() => loadMp3Playlists().value);
  const [mp3Tracks, setMp3Tracks] = useState<LocalMp3Track[]>([]);
  const [mp3LoadedFromDb, setMp3LoadedFromDb] = useState(false);
  const [mp3LoadError, setMp3LoadError] = useState<string | null>(null);
  const [timerSessions, setTimerSessions] = useState<TimerSession[]>(() => loadTimerSessions().value);
  const [settings, setSettings] = useState<MediaLabSettings>(() => loadSettings().value);
  const [tests, setTests] = useState<FeasibilityTestItem[]>(() => mergeStoredTests(loadStoredTests().value));

  // Single active YouTube player coordinator
  const [activeYtPlayerOwner, setActiveYtPlayerOwner] = useState<string | null>(null);
  const activeYtPauseRef = useRef<{ ownerId: string; pauseFn: () => void } | null>(null);

  const claimActiveYtPlayer = useCallback((ownerId: string, pausePrevious: () => void) => {
    if (activeYtPauseRef.current && activeYtPauseRef.current.ownerId !== ownerId) {
      try {
        activeYtPauseRef.current.pauseFn();
      } catch {
        // Ignore stale player destroy errors
      }
    }
    activeYtPauseRef.current = { ownerId, pauseFn: pausePrevious };
    setActiveYtPlayerOwner(ownerId);
  }, []);

  const releaseActiveYtPlayer = useCallback((ownerId: string) => {
    if (activeYtPauseRef.current?.ownerId === ownerId) {
      activeYtPauseRef.current = null;
      setActiveYtPlayerOwner(null);
    }
  }, []);

  // Test recorder helper
  const recordTestResult = useCallback(
    (
      id: string,
      status: TestStatus,
      result: string,
      options?: { errorInfo?: string; verified?: boolean }
    ) => {
      setTests((prev) => {
        const next = prev.map((item) =>
          item.id === id
            ? {
                ...item,
                status,
                result,
                errorInfo: options?.errorInfo,
                verified: options?.verified ?? true,
                updatedAt: new Date().toISOString(),
              }
            : item
        );
        saveStoredTests(next);
        return next;
      });
    },
    []
  );

  const resetTestResults = useCallback(() => {
    const fresh = createInitialFeasibilityTests();
    setTests(fresh);
    saveStoredTests(fresh);
    pushToast('รีเซ็ตตารางผลการทดสอบแล้ว', 'info');
  }, [pushToast]);

  // Hydrate MP3 metadata from IndexedDB on boot
  useEffect(() => {
    let active = true;
    listMp3TrackMetadata()
      .then((list) => {
        if (!active) return;
        setMp3Tracks(list);
        setMp3LoadedFromDb(true);
        setMp3LoadError(null);
        if (list.length > 0) {
          recordTestResult(
            'mp3_refresh_persistence',
            'passed',
            `โหลดไฟล์ MP3 ที่เก็บไว้ ${list.length} เพลงกลับมาจาก IndexedDB หลังเปิดหน้าเว็บได้จริง`,
            { verified: true }
          );
        }
      })
      .catch((err) => {
        if (!active) return;
        setMp3LoadError(err instanceof Error ? err.message : 'ไม่สามารถโหลดคลัง MP3 จาก IndexedDB ได้');
        setMp3LoadedFromDb(true);
      });
    return () => {
      active = false;
    };
  }, [recordTestResult]);

  // Persist localStorage changes safely
  useEffect(() => {
    const res = saveYouTubeEntries(youtubeEntries);
    if (!res.ok) setStorageWarning(res.error || null);
  }, [youtubeEntries]);

  useEffect(() => {
    const res = saveYouTubeCollections(youtubeCollections);
    if (!res.ok) setStorageWarning(res.error || null);
  }, [youtubeCollections]);

  useEffect(() => {
    const res = saveMp3Playlists(mp3Playlists);
    if (!res.ok) setStorageWarning(res.error || null);
  }, [mp3Playlists]);

  useEffect(() => {
    saveTimerSessions(timerSessions);
  }, [timerSessions]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Track Page Visibility changes for Focus Timer test verification
  const [lastTabVisibilityEvent, setLastTabVisibilityEvent] = useState<string | null>(null);
  useEffect(() => {
    const handler = () => {
      const ts = new Date().toLocaleTimeString('th-TH', { hour12: false });
      const label = document.hidden ? `ออกจากแท็บเวลา ${ts}` : `กลับมาที่แท็บเวลา ${ts}`;
      setLastTabVisibilityEvent(label);
    };
    document.addEventListener('visibilitychange', handler);
    return () => document.removeEventListener('visibilitychange', handler);
  }, []);

  // YouTube Library actions
  const addYouTubeEntry = useCallback(
    (input: Omit<YouTubeEntry, 'id' | 'dateAdded' | 'watched' | 'lastStatus'>) => {
      const entry: YouTubeEntry = {
        ...input,
        id: createId('yt'),
        dateAdded: new Date().toISOString(),
        watched: false,
        lastStatus: 'url_valid',
      };
      setYoutubeEntries((prev) => [entry, ...prev]);
      return true;
    },
    []
  );

  const updateYouTubeEntry = useCallback((id: string, patch: Partial<YouTubeEntry>) => {
    setYoutubeEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }, []);

  const recordYtPlaybackStatus = useCallback(
    (
      entryId: string,
      status: PlaybackLifecycleStatus,
      errorCode?: number,
      errorMessage?: string
    ) => {
      setYoutubeEntries((prev) =>
        prev.map((e) =>
          e.id === entryId
            ? {
                ...e,
                lastStatus: status,
                lastErrorCode: status === 'failed' ? errorCode : undefined,
                lastErrorMessage: status === 'failed' ? errorMessage : undefined,
                lastTestedAt: new Date().toISOString(),
              }
            : e
        )
      );
    },
    []
  );

  const deleteYouTubeEntry = useCallback(
    (id: string) => {
      setYoutubeEntries((prev) => prev.filter((e) => e.id !== id));
      pushToast('ลบรายการ YouTube แล้ว', 'info');
    },
    [pushToast]
  );

  const addYouTubeCollection = useCallback(
    (name: string, category: MediaCategory) => {
      const clean = name.trim();
      if (!clean) return { ok: false, error: 'กรุณากรอกชื่อคอลเลกชัน' };
      const dup = youtubeCollections.some(
        (c) => c.category === category && c.name.toLowerCase() === clean.toLowerCase()
      );
      if (dup) return { ok: false, error: 'มีคอลเลกชันชื่อนี้อยู่แล้ว' };
      setYoutubeCollections((prev) => [
        ...prev,
        { id: createId('col'), name: clean.slice(0, 60), category, createdAt: new Date().toISOString() },
      ]);
      return { ok: true };
    },
    [youtubeCollections]
  );

  const renameYouTubeCollection = useCallback((id: string, nextName: string) => {
    const clean = nextName.trim().slice(0, 60);
    if (!clean) return;
    setYoutubeCollections((prev) => {
      const target = prev.find((c) => c.id === id);
      if (!target) return prev;
      setYoutubeEntries((entries) =>
        entries.map((e) =>
          e.category === target.category && e.collection === target.name ? { ...e, collection: clean } : e
        )
      );
      return prev.map((c) => (c.id === id ? { ...c, name: clean } : c));
    });
  }, []);

  const deleteYouTubeCollection = useCallback((id: string) => {
    setYoutubeCollections((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const importYouTubeLibrary = useCallback(
    (entries: YouTubeEntry[], collections: YouTubeCollection[]) => {
      setYoutubeEntries((prev) => {
        const seen = new Set(prev.map((e) => e.normalizedUrl));
        const added = entries.filter((e) => !seen.has(e.normalizedUrl));
        return [...added, ...prev];
      });
      if (collections.length > 0) {
        setYoutubeCollections((prev) => {
          const seen = new Set(prev.map((c) => `${c.category}:${c.name.toLowerCase()}`));
          const added = collections.filter((c) => !seen.has(`${c.category}:${c.name.toLowerCase()}`));
          return [...prev, ...added];
        });
      }
    },
    []
  );

  // Local MP3 actions (IndexedDB)
  const addMp3Track = useCallback(
    async (meta: LocalMp3Track, blob: Blob) => {
      try {
        await saveMp3TrackRecord(meta, blob);
        setMp3Tracks((prev) => [...prev, { ...meta, storageVerified: true }].sort((a, b) => a.order - b.order));
        recordTestResult(
          'mp3_import',
          'passed',
          `นำเข้า "${meta.name}" สำเร็จและบันทึก Blob ลง IndexedDB แล้ว`,
          { verified: true }
        );
        return { ok: true };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'ไม่สามารถบันทึกไฟล์ MP3 ลง IndexedDB ได้';
        recordTestResult('mp3_import', 'failed', 'นำเข้าไฟล์ MP3 ไม่สำเร็จ', {
          errorInfo: message,
          verified: true,
        });
        return { ok: false, error: message };
      }
    },
    [recordTestResult]
  );

  const removeMp3Track = useCallback(
    async (id: string) => {
      try {
        await deleteMp3TrackRecord(id);
        setMp3Tracks((prev) => prev.filter((t) => t.id !== id));
        pushToast('ลบไฟล์เพลงออกจากเครื่องแล้ว', 'info');
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'ลบไฟล์ไม่สำเร็จ', 'error');
      }
    },
    [pushToast]
  );

  const reorderMp3Track = useCallback(
    async (id: string, direction: 'up' | 'down') => {
      const target = mp3Tracks.find((t) => t.id === id);
      if (!target) return;
      const samePl = mp3Tracks
        .filter((t) => t.playlistId === target.playlistId)
        .sort((a, b) => a.order - b.order);
      const idx = samePl.findIndex((t) => t.id === id);
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= samePl.length) return;
      const a = samePl[idx];
      const b = samePl[swapIdx];
      const newOrderA = b.order === a.order ? (direction === 'up' ? a.order - 1 : a.order + 1) : b.order;
      const newOrderB = a.order;
      try {
        await Promise.all([
          updateMp3TrackMetadata(a.id, { order: newOrderA }),
          updateMp3TrackMetadata(b.id, { order: newOrderB }),
        ]);
        setMp3Tracks((prev) =>
          prev
            .map((t) => (t.id === a.id ? { ...t, order: newOrderA } : t.id === b.id ? { ...t, order: newOrderB } : t))
            .sort((x, y) => x.order - y.order)
        );
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'สลับลำดับเพลงไม่สำเร็จ', 'error');
      }
    },
    [mp3Tracks, pushToast]
  );

  const addMp3Playlist = useCallback(
    (name: string) => {
      const clean = name.trim();
      if (!clean) return { ok: false, error: 'กรุณากรอกชื่อเพลย์ลิสต์' };
      const id = createId('mp3_pl');
      setMp3Playlists((prev) => [...prev, { id, name: clean.slice(0, 60), createdAt: new Date().toISOString() }]);
      return { ok: true, id };
    },
    []
  );

  const renameMp3Playlist = useCallback((id: string, nextName: string) => {
    const clean = nextName.trim().slice(0, 60);
    if (!clean) return;
    setMp3Playlists((prev) => prev.map((p) => (p.id === id ? { ...p, name: clean } : p)));
  }, []);

  const deleteMp3Playlist = useCallback(
    async (id: string) => {
      if (mp3Playlists.length <= 1) {
        pushToast('ต้องมีเพลย์ลิสต์อย่างน้อย 1 รายการ', 'error');
        return;
      }
      const fallbackId = mp3Playlists.find((p) => p.id !== id)!.id;
      const affected = mp3Tracks.filter((t) => t.playlistId === id);
      try {
        await Promise.all(affected.map((t) => updateMp3TrackMetadata(t.id, { playlistId: fallbackId })));
        setMp3Tracks((prev) => prev.map((t) => (t.playlistId === id ? { ...t, playlistId: fallbackId } : t)));
        setMp3Playlists((prev) => prev.filter((p) => p.id !== id));
        pushToast('ลบเพลย์ลิสต์แล้ว (ย้ายเพลงไปยังเพลย์ลิสต์อื่น)', 'info');
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'ลบเพลย์ลิสต์ไม่สำเร็จ', 'error');
      }
    },
    [mp3Playlists, mp3Tracks, pushToast]
  );

  const clearMp3Library = useCallback(async () => {
    try {
      await clearAllMp3Records();
      setMp3Tracks([]);
      pushToast('ล้างไฟล์ MP3 ทั้งหมดใน IndexedDB เรียบร้อยแล้ว', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'ล้างคลัง MP3 ไม่สำเร็จ', 'error');
    }
  }, [pushToast]);

  // Independent Timestamp-Based Focus Timer
  const [timerPreset, setTimerPreset] = useState<TimerPreset>(settings.timerPrefs.preset);
  const [focusMinutes, setFocusMinutes] = useState<number>(settings.timerPrefs.focusMinutes);
  const [breakMinutes, setBreakMinutes] = useState<number>(settings.timerPrefs.breakMinutes);
  const [timerPhase, setTimerPhase] = useState<'focus' | 'break'>('focus');
  const [timerObjective, setTimerObjective] = useState('');
  const [timerRunning, setTimerRunning] = useState(false);
  const [endTimeMs, setEndTimeMs] = useState<number | null>(null);
  const [pausedRemaining, setPausedRemaining] = useState<number>(settings.timerPrefs.focusMinutes * 60);
  const [timerRemainingSec, setTimerRemainingSec] = useState<number>(settings.timerPrefs.focusMinutes * 60);
  const timerCompletedEndRef = useRef<number | null>(null);

  const activeMinutes = timerPhase === 'focus' ? focusMinutes : Math.max(1, breakMinutes || 5);
  const timerPlannedSec = activeMinutes * 60;

  const logSession = useCallback(
    (mins: number, sourceContext: 'timer' | 'youtube_focus', phase: 'focus' | 'break') => {
      if (mins < 1) return;
      const entry: TimerSession = {
        id: createId('sess'),
        preset: timerPreset,
        objective: timerObjective.trim() || (phase === 'focus' ? 'โฟกัสการเรียน' : 'พักสายตา'),
        durationMinutes: mins,
        phase,
        completedAt: new Date().toISOString(),
        sourceContext,
      };
      setTimerSessions((prev) => [entry, ...prev].slice(0, 200));
    },
    [timerPreset, timerObjective]
  );

  const timerContextRef = useRef<{ logSession: typeof logSession; page: NavPage; activeMinutes: number; timerPhase: 'focus' | 'break' }>({
    logSession,
    page,
    activeMinutes,
    timerPhase,
  });
  timerContextRef.current = { logSession, page, activeMinutes, timerPhase };

  useEffect(() => {
    if (!timerRunning) return;
    const tick = () => {
      const rem = calculateRemainingSeconds(endTimeMs, pausedRemaining, Date.now());
      setTimerRemainingSec(rem);
      if (rem <= 0 && endTimeMs !== null && timerCompletedEndRef.current !== endTimeMs) {
        timerCompletedEndRef.current = endTimeMs;
        setTimerRunning(false);
        setEndTimeMs(null);
        setPausedRemaining(0);
        const ctx = timerContextRef.current;
        const sourceCtx = ctx.page === 'focus' ? 'youtube_focus' : 'timer';
        ctx.logSession(ctx.activeMinutes, sourceCtx, ctx.timerPhase);
        pushToast(
          ctx.timerPhase === 'focus'
            ? `ครบเวลาโฟกัส ${ctx.activeMinutes} นาทีแล้ว (บันทึกประวัติแล้ว — ไม่หยุดสื่อ YouTube อัตโนมัติ)`
            : `หมดเวลาพัก ${ctx.activeMinutes} นาทีแล้ว`,
          'success'
        );
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [timerRunning, endTimeMs, pausedRemaining, pushToast]);

  const updateSettings = useCallback((patch: Partial<MediaLabSettings>) => {
    setSettings((prev) => ({
      ...prev,
      ...patch,
      timerPrefs: patch.timerPrefs ? { ...prev.timerPrefs, ...patch.timerPrefs } : prev.timerPrefs,
    }));
  }, []);

  const selectTimerPreset = useCallback(
    (preset: TimerPreset) => {
      timerCompletedEndRef.current = null;
      const f = preset === '25_5' ? 25 : preset === '50_10' ? 50 : focusMinutes;
      const b = preset === '25_5' ? 5 : preset === '50_10' ? 10 : breakMinutes;
      setTimerRunning(false);
      setEndTimeMs(null);
      setTimerPreset(preset);
      setTimerPhase('focus');
      setFocusMinutes(f);
      setBreakMinutes(b);
      setPausedRemaining(f * 60);
      setTimerRemainingSec(f * 60);
      updateSettings({ timerPrefs: { preset, focusMinutes: f, breakMinutes: b } });
    },
    [focusMinutes, breakMinutes, updateSettings]
  );

  const setCustomTimerDurations = useCallback(
    (fMins: number, bMins: number) => {
      const f = Math.min(180, Math.max(1, Math.round(fMins || 1)));
      const b = Math.min(60, Math.max(1, Math.round(bMins || 1)));
      timerCompletedEndRef.current = null;
      setTimerRunning(false);
      setEndTimeMs(null);
      setTimerPreset('custom');
      setFocusMinutes(f);
      setBreakMinutes(b);
      const nextSec = (timerPhase === 'focus' ? f : b) * 60;
      setPausedRemaining(nextSec);
      setTimerRemainingSec(nextSec);
      updateSettings({ timerPrefs: { preset: 'custom', focusMinutes: f, breakMinutes: b } });
    },
    [timerPhase, updateSettings]
  );

  const setTimerPhaseMode = useCallback(
    (phase: 'focus' | 'break') => {
      timerCompletedEndRef.current = null;
      setTimerRunning(false);
      setEndTimeMs(null);
      setTimerPhase(phase);
      const secs = (phase === 'focus' ? focusMinutes : breakMinutes) * 60;
      setPausedRemaining(secs);
      setTimerRemainingSec(secs);
    },
    [focusMinutes, breakMinutes]
  );

  const startTimer = useCallback(() => {
    timerCompletedEndRef.current = null;
    const rem = timerRemainingSec > 0 ? timerRemainingSec : timerPlannedSec;
    setPausedRemaining(rem);
    setEndTimeMs(Date.now() + rem * 1000);
    setTimerRunning(true);
  }, [timerRemainingSec, timerPlannedSec]);

  const pauseTimer = useCallback(() => {
    const rem = calculateRemainingSeconds(endTimeMs, pausedRemaining, Date.now());
    timerCompletedEndRef.current = null;
    setTimerRunning(false);
    setEndTimeMs(null);
    setPausedRemaining(rem);
    setTimerRemainingSec(rem);
  }, [endTimeMs, pausedRemaining]);

  const resetTimer = useCallback(() => {
    timerCompletedEndRef.current = null;
    setTimerRunning(false);
    setEndTimeMs(null);
    setPausedRemaining(timerPlannedSec);
    setTimerRemainingSec(timerPlannedSec);
  }, [timerPlannedSec]);

  const endTimerSession = useCallback(
    (sourceContext: 'timer' | 'youtube_focus') => {
      const rem = timerRunning
        ? calculateRemainingSeconds(endTimeMs, pausedRemaining, Date.now())
        : timerRemainingSec;
      const mins = calculateElapsedMinutes(timerPlannedSec, rem);
      timerCompletedEndRef.current = null;
      setTimerRunning(false);
      setEndTimeMs(null);
      setPausedRemaining(timerPlannedSec);
      setTimerRemainingSec(timerPlannedSec);
      if (mins >= 1) {
        logSession(mins, sourceContext, timerPhase);
        pushToast(`บันทึกเซสชัน ${mins} นาทีเรียบร้อย (เครื่องเล่นสื่อยังทำงานอิสระ)`, 'success');
      } else {
        pushToast('รีเซ็ตตัวจับเวลาแล้ว (ยังไม่ครบ 1 นาทีจึงไม่บันทึกประวัติ)', 'info');
      }
    },
    [timerRunning, endTimeMs, pausedRemaining, timerRemainingSec, timerPlannedSec, logSession, timerPhase, pushToast]
  );

  const clearMetadataOnly = useCallback(() => {
    clearAllLabMetadata();
    setYoutubeEntries([]);
    setYoutubeCollections(loadYouTubeCollections().value);
    setTimerSessions([]);
    setSettings(DEFAULT_SETTINGS);
    setTests(createInitialFeasibilityTests());
    setStorageWarning(null);
    pushToast('ล้างข้อมูลเมตา YouTube ประวัติ และผลทดสอบเรียบร้อยแล้ว (ไฟล์ MP3 ใน IndexedDB ยังอยู่)', 'success');
  }, [pushToast]);

  return (
    <MediaLabContext.Provider
      value={{
        page,
        setPage,
        youtubeEntries,
        youtubeCollections,
        addYouTubeEntry,
        updateYouTubeEntry,
        deleteYouTubeEntry,
        addYouTubeCollection,
        renameYouTubeCollection,
        deleteYouTubeCollection,
        importYouTubeLibrary,
        activeYtPlayerOwner,
        claimActiveYtPlayer,
        releaseActiveYtPlayer,
        mp3Tracks,
        mp3Playlists,
        mp3LoadedFromDb,
        mp3LoadError,
        addMp3Track,
        removeMp3Track,
        reorderMp3Track,
        addMp3Playlist,
        renameMp3Playlist,
        deleteMp3Playlist,
        clearMp3Library,
        timerPreset,
        timerPhase,
        focusMinutes,
        breakMinutes,
        timerObjective,
        setTimerObjective,
        timerRunning,
        timerRemainingSec,
        timerPlannedSec,
        timerSessions,
        selectTimerPreset,
        setCustomTimerDurations,
        setTimerPhaseMode,
        startTimer,
        pauseTimer,
        resetTimer,
        endTimerSession,
        tests,
        recordTestResult,
        resetTestResults,
        settings,
        updateSettings,
        clearMetadataOnly,
        storageWarning,
        toasts,
        pushToast,
        dismissToast,
        lastTabVisibilityEvent,
        recordYtPlaybackStatus,
      }}
    >
      {children}
    </MediaLabContext.Provider>
  );
};

export function useMediaLab(): MediaLabContextValue {
  const ctx = useContext(MediaLabContext);
  if (!ctx) {
    throw new Error('useMediaLab must be used inside MediaLabProvider');
  }
  return ctx;
}
