import type {
  ExportedMediaLabData,
  FeasibilityTestItem,
  MediaLabSettings,
  Mp3Playlist,
  TimerSession,
  YouTubeCollection,
  YouTubeEntry,
} from '../types';
import { DEFAULT_FOCUS_COLLECTIONS, DEFAULT_STUDY_COLLECTIONS } from '../types';
import { parseYouTubeUrl } from './youtubeUrl';

const STORAGE_KEYS = {
  ytEntries: 'sml_youtube_entries_v1',
  ytCollections: 'sml_youtube_collections_v1',
  mp3Playlists: 'sml_mp3_playlists_v1',
  timerSessions: 'sml_timer_sessions_v1',
  testResults: 'sml_feasibility_tests_v1',
  settings: 'sml_settings_v1',
} as const;

export const DEFAULT_SETTINGS: MediaLabSettings = {
  preferredPlayerWidth: 640,
  showTechnicalEvents: true,
  timerPrefs: {
    preset: '25_5',
    focusMinutes: 25,
    breakMinutes: 5,
  },
};

export function createId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function buildDefaultCollections(): YouTubeCollection[] {
  const now = new Date().toISOString();
  return [
    ...DEFAULT_STUDY_COLLECTIONS.map((name, i) => ({
      id: `col_study_${i}`,
      name,
      category: 'study' as const,
      createdAt: now,
    })),
    ...DEFAULT_FOCUS_COLLECTIONS.map((name, i) => ({
      id: `col_focus_${i}`,
      name,
      category: 'focus' as const,
      createdAt: now,
    })),
  ];
}

export interface StorageReadResult<T> {
  value: T;
  error?: string;
}

function readJson<T>(key: string, fallback: T): StorageReadResult<T> {
  try {
    if (typeof localStorage === 'undefined') return { value: fallback };
    const raw = localStorage.getItem(key);
    if (!raw) return { value: fallback };
    return { value: JSON.parse(raw) as T };
  } catch (err) {
    return {
      value: fallback,
      error: `ไม่สามารถอ่านข้อมูลในเครื่อง (${key}): ${err instanceof Error ? err.message : 'ข้อมูลเสียหาย'}`,
    };
  }
}

export function writeJsonSafe(key: string, data: unknown): { ok: boolean; error?: string } {
  try {
    if (typeof localStorage === 'undefined') {
      return { ok: false, error: 'เบราว์เซอร์ไม่รองรับ localStorage' };
    }
    localStorage.setItem(key, JSON.stringify(data));
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isQuota = /quota|exceeded|full/i.test(msg);
    return {
      ok: false,
      error: isQuota
        ? 'พื้นที่ localStorage เต็มแล้ว กรุณาลบรายการเก่าหรือส่งออกข้อมูล JSON สำรองไว้'
        : `บันทึกข้อมูลไม่สำเร็จ: ${msg}`,
    };
  }
}

export function loadYouTubeEntries(): StorageReadResult<YouTubeEntry[]> {
  return readJson<YouTubeEntry[]>(STORAGE_KEYS.ytEntries, []);
}

export function saveYouTubeEntries(entries: YouTubeEntry[]): { ok: boolean; error?: string } {
  return writeJsonSafe(STORAGE_KEYS.ytEntries, entries);
}

export function loadYouTubeCollections(): StorageReadResult<YouTubeCollection[]> {
  const res = readJson<YouTubeCollection[]>(STORAGE_KEYS.ytCollections, []);
  if (res.value.length === 0 && !res.error) {
    return { value: buildDefaultCollections() };
  }
  return res;
}

export function saveYouTubeCollections(collections: YouTubeCollection[]): { ok: boolean; error?: string } {
  return writeJsonSafe(STORAGE_KEYS.ytCollections, collections);
}

export function loadMp3Playlists(): StorageReadResult<Mp3Playlist[]> {
  const res = readJson<Mp3Playlist[]>(STORAGE_KEYS.mp3Playlists, []);
  if (res.value.length === 0 && !res.error) {
    return {
      value: [
        {
          id: 'mp3_pl_default',
          name: 'เพลงฟังตอนอ่านหนังสือ',
          createdAt: new Date().toISOString(),
        },
      ],
    };
  }
  return res;
}

export function saveMp3Playlists(playlists: Mp3Playlist[]): { ok: boolean; error?: string } {
  return writeJsonSafe(STORAGE_KEYS.mp3Playlists, playlists);
}

export function loadTimerSessions(): StorageReadResult<TimerSession[]> {
  return readJson<TimerSession[]>(STORAGE_KEYS.timerSessions, []);
}

export function saveTimerSessions(sessions: TimerSession[]): { ok: boolean; error?: string } {
  return writeJsonSafe(STORAGE_KEYS.timerSessions, sessions.slice(0, 200));
}

export function loadStoredTests(): StorageReadResult<FeasibilityTestItem[]> {
  return readJson<FeasibilityTestItem[]>(STORAGE_KEYS.testResults, []);
}

export function saveStoredTests(items: FeasibilityTestItem[]): { ok: boolean; error?: string } {
  return writeJsonSafe(STORAGE_KEYS.testResults, items);
}

export function loadSettings(): StorageReadResult<MediaLabSettings> {
  const res = readJson<Partial<MediaLabSettings>>(STORAGE_KEYS.settings, DEFAULT_SETTINGS);
  return {
    error: res.error,
    value: {
      preferredPlayerWidth:
        typeof res.value.preferredPlayerWidth === 'number' && res.value.preferredPlayerWidth >= 200
          ? res.value.preferredPlayerWidth
          : DEFAULT_SETTINGS.preferredPlayerWidth,
      showTechnicalEvents:
        typeof res.value.showTechnicalEvents === 'boolean'
          ? res.value.showTechnicalEvents
          : DEFAULT_SETTINGS.showTechnicalEvents,
      timerPrefs: {
        preset: res.value.timerPrefs?.preset ?? DEFAULT_SETTINGS.timerPrefs.preset,
        focusMinutes:
          typeof res.value.timerPrefs?.focusMinutes === 'number' && res.value.timerPrefs.focusMinutes > 0
            ? res.value.timerPrefs.focusMinutes
            : DEFAULT_SETTINGS.timerPrefs.focusMinutes,
        breakMinutes:
          typeof res.value.timerPrefs?.breakMinutes === 'number' && res.value.timerPrefs.breakMinutes >= 0
            ? res.value.timerPrefs.breakMinutes
            : DEFAULT_SETTINGS.timerPrefs.breakMinutes,
      },
    },
  };
}

export function saveSettings(settings: MediaLabSettings): { ok: boolean; error?: string } {
  return writeJsonSafe(STORAGE_KEYS.settings, settings);
}

export function clearAllLabMetadata(): void {
  if (typeof localStorage === 'undefined') return;
  for (const key of Object.values(STORAGE_KEYS)) {
    if (key !== STORAGE_KEYS.mp3Playlists) {
      localStorage.removeItem(key);
    }
  }
}

export function buildExportPayload(data: {
  youtubeEntries: YouTubeEntry[];
  youtubeCollections: YouTubeCollection[];
  timerSessions: TimerSession[];
  settings: MediaLabSettings;
}): ExportedMediaLabData {
  return {
    app: 'Study Media Lab',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    youtubeEntries: data.youtubeEntries,
    youtubeCollections: data.youtubeCollections,
    timerSessions: data.timerSessions,
    settings: data.settings,
  };
}

/**
 * Validates imported JSON metadata and re-verifies every YouTube URL safely.
 * Never imports MP3 Blobs or raw HTML.
 */
export function parseImportedMetadataJson(rawJson: string): {
  ok: boolean;
  entries?: YouTubeEntry[];
  collections?: YouTubeCollection[];
  rejectedCount?: number;
  error?: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'ไฟล์ JSON ไม่ถูกต้องตามรูปแบบ' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'ไม่พบข้อมูล JSON ที่รองรับ' };
  }
  const obj = parsed as Partial<ExportedMediaLabData>;
  if (!Array.isArray(obj.youtubeEntries)) {
    return { ok: false, error: 'ไม่พบรายการ youtubeEntries ในไฟล์ JSON' };
  }

  const validEntries: YouTubeEntry[] = [];
  let rejectedCount = 0;

  for (const raw of obj.youtubeEntries) {
    if (!raw || typeof raw !== 'object') {
      rejectedCount++;
      continue;
    }
    const candidate = raw as Partial<YouTubeEntry>;
    const urlCheck = parseYouTubeUrl(candidate.normalizedUrl || candidate.originalUrl || '');
    if (!urlCheck.valid || !urlCheck.contentType || !urlCheck.normalizedUrl) {
      rejectedCount++;
      continue;
    }
    validEntries.push({
      id: typeof candidate.id === 'string' && candidate.id.trim() ? candidate.id : createId('yt'),
      contentType: urlCheck.contentType,
      videoId: urlCheck.videoId,
      playlistId: urlCheck.playlistId,
      originalUrl: String(candidate.originalUrl || urlCheck.normalizedUrl).slice(0, 500),
      normalizedUrl: urlCheck.normalizedUrl,
      title: String(candidate.title || 'วิดีโอ YouTube').trim().slice(0, 160),
      category: candidate.category === 'focus' ? 'focus' : 'study',
      collection: String(candidate.collection || 'ทั่วไป').trim().slice(0, 60),
      subject: candidate.subject ? String(candidate.subject).trim().slice(0, 60) : undefined,
      tags: Array.isArray(candidate.tags)
        ? candidate.tags.map((t) => String(t).trim().slice(0, 30)).filter(Boolean).slice(0, 10)
        : [],
      notes: String(candidate.notes || '').slice(0, 2000),
      watched: Boolean(candidate.watched),
      dateAdded: typeof candidate.dateAdded === 'string' ? candidate.dateAdded : new Date().toISOString(),
      lastStatus: 'url_valid',
    });
  }

  const validCollections: YouTubeCollection[] = Array.isArray(obj.youtubeCollections)
    ? obj.youtubeCollections
        .filter((c): c is YouTubeCollection => Boolean(c && typeof c === 'object' && typeof c.name === 'string'))
        .map((c) => ({
          id: typeof c.id === 'string' && c.id ? c.id : createId('col'),
          name: c.name.trim().slice(0, 60),
          category: c.category === 'focus' ? 'focus' : 'study',
          createdAt: typeof c.createdAt === 'string' ? c.createdAt : new Date().toISOString(),
        }))
    : [];

  return { ok: true, entries: validEntries, collections: validCollections, rejectedCount };
}

export function probeLocalStorage(): { ok: boolean; error?: string } {
  const probeKey = '__sml_probe__';
  try {
    localStorage.setItem(probeKey, '1');
    const val = localStorage.getItem(probeKey);
    localStorage.removeItem(probeKey);
    return { ok: val === '1', error: val === '1' ? undefined : 'อ่านค่าที่เขียนลง localStorage ไม่ตรงกัน' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
