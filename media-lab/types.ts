export type NavPage =
  | 'overview'
  | 'study'
  | 'focus'
  | 'mp3'
  | 'timer'
  | 'tests'
  | 'settings';

export type MediaCategory = 'study' | 'focus';

export type YouTubeContentType = 'video' | 'playlist';

export type PlaybackLifecycleStatus =
  | 'not_tested'
  | 'url_valid'
  | 'initializing'
  | 'ready'
  | 'playing'
  | 'paused'
  | 'ended'
  | 'failed';

export interface YouTubeEntry {
  id: string;
  contentType: YouTubeContentType;
  videoId?: string;
  playlistId?: string;
  originalUrl: string;
  normalizedUrl: string;
  title: string;
  category: MediaCategory;
  collection: string;
  subject?: string;
  tags: string[];
  notes: string;
  watched: boolean;
  dateAdded: string;
  lastStatus: PlaybackLifecycleStatus;
  lastErrorCode?: number;
  lastErrorMessage?: string;
  lastTestedAt?: string;
}

export interface YouTubeCollection {
  id: string;
  name: string;
  category: MediaCategory;
  createdAt: string;
}

export interface LocalMp3Track {
  id: string;
  name: string;
  artist?: string;
  sizeBytes: number;
  mimeType: string;
  durationSec?: number;
  playlistId: string;
  order: number;
  dateAdded: string;
  storageVerified?: boolean;
}

export interface Mp3Playlist {
  id: string;
  name: string;
  createdAt: string;
}

export type TimerPreset = '25_5' | '50_10' | 'custom';

export interface TimerPreferences {
  preset: TimerPreset;
  focusMinutes: number;
  breakMinutes: number;
}

export interface TimerSession {
  id: string;
  preset: TimerPreset;
  objective: string;
  durationMinutes: number;
  phase: 'focus' | 'break';
  completedAt: string;
  sourceContext: 'timer' | 'youtube_focus';
}

export type TestCategoryId = 'youtube_video' | 'youtube_playlist' | 'focus_integration' | 'mp3';

export type TestStatus = 'passed' | 'failed' | 'limited' | 'not_tested';

export interface FeasibilityTestItem {
  id: string;
  category: TestCategoryId;
  name: string;
  description: string;
  status: TestStatus;
  result: string;
  errorInfo?: string;
  verified: boolean;
  mode: 'auto' | 'runtime' | 'manual';
  updatedAt?: string;
}

export interface MediaLabSettings {
  preferredPlayerWidth: number;
  showTechnicalEvents: boolean;
  timerPrefs: TimerPreferences;
}

export interface ExportedMediaLabData {
  app: 'Study Media Lab';
  schemaVersion: 1;
  exportedAt: string;
  youtubeEntries: YouTubeEntry[];
  youtubeCollections: YouTubeCollection[];
  timerSessions: TimerSession[];
  settings: MediaLabSettings;
}

export const TEST_STATUS_LABELS_TH: Record<TestStatus, string> = {
  passed: 'ผ่าน',
  failed: 'ไม่ผ่าน',
  limited: 'มีข้อจำกัด',
  not_tested: 'ยังไม่ได้ทดสอบ',
};

export const PLAYBACK_STATUS_LABELS_TH: Record<PlaybackLifecycleStatus, string> = {
  not_tested: 'ยังไม่ได้ทดสอบการเล่น',
  url_valid: 'ลิงก์ถูกต้อง (ยังไม่โหลดเครื่องเล่น)',
  initializing: 'กำลังเริ่มต้นเครื่องเล่น YouTube...',
  ready: 'เครื่องเล่นพร้อมใช้งาน (รอคุณกดเล่น)',
  playing: 'กำลังเล่น',
  paused: 'หยุดชั่วคราว',
  ended: 'เล่นจบแล้ว',
  failed: 'เล่นไม่สำเร็จ',
};

export const DEFAULT_STUDY_COLLECTIONS = [
  'ฟิสิกส์ ม.4',
  'เคมี',
  'DNA Replication',
  'Mathematics',
  'English Listening',
  'เขียนโปรแกรม',
  'ทั่วไป',
];

export const DEFAULT_FOCUS_COLLECTIONS = [
  'Lofi',
  'Deep Focus',
  'Jazz',
  'Rain',
  'Classical',
  'Ambient',
];
