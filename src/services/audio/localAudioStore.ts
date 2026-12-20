export interface LocalMp3TrackMeta {
  id: string;
  name: string;
  size: number;
  type: string;
  addedAt: number;
}

interface StoredMp3Record extends LocalMp3TrackMeta {
  blob: Blob;
}

const DB_NAME = 'studyspace_local_mp3_db';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';
export const MAX_MP3_BYTES = 25 * 1024 * 1024; // 25 MB per file

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('เบราว์เซอร์นี้ไม่รองรับการจัดเก็บไฟล์ในเครื่อง (IndexedDB)'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('ไม่สามารถเปิดพื้นที่จัดเก็บไฟล์เสียงได้'));
  });
}

function isLikelyMp3(file: File, headerBytes: Uint8Array): boolean {
  const lowerName = file.name.toLowerCase();
  const extOk = lowerName.endsWith('.mp3');
  const mimeOk = file.type === 'audio/mpeg' || file.type === 'audio/mp3' || file.type === '';
  if (!extOk || !mimeOk) return false;
  if (headerBytes.length < 3) return false;
  // ID3v2 header or MPEG audio frame sync (0xFF 0xE0..0xFF)
  const hasId3 = headerBytes[0] === 0x49 && headerBytes[1] === 0x44 && headerBytes[2] === 0x33;
  const hasSync = headerBytes[0] === 0xff && (headerBytes[1] & 0xe0) === 0xe0;
  return hasId3 || hasSync;
}

export async function listStoredMp3Tracks(): Promise<LocalMp3TrackMeta[]> {
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const records = (req.result as StoredMp3Record[]) ?? [];
      resolve(
        records
          .map(({ id, name, size, type, addedAt }) => ({ id, name, size, type, addedAt }))
          .sort((a, b) => b.addedAt - a.addedAt)
      );
    };
    req.onerror = () => reject(req.error ?? new Error('อ่านรายการเพลงไม่สำเร็จ'));
    tx.oncomplete = () => db.close();
  });
}

export async function saveMp3Track(file: File): Promise<LocalMp3TrackMeta> {
  if (file.size <= 0) {
    throw new Error('ไฟล์เสียงไม่มีข้อมูล');
  }
  if (file.size > MAX_MP3_BYTES) {
    throw new Error('รองรับไฟล์ MP3 ขนาดไม่เกิน 25 MB ต่อไฟล์');
  }
  const slice = await file.slice(0, 16).arrayBuffer();
  if (!isLikelyMp3(file, new Uint8Array(slice))) {
    throw new Error('กรุณาเลือกไฟล์ .mp3 ที่ถูกต้องเท่านั้น');
  }

  const record: StoredMp3Record = {
    id: `mp3_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    name: file.name.replace(/\.mp3$/i, '').slice(0, 120) || 'เพลงโฟกัส',
    size: file.size,
    type: file.type || 'audio/mpeg',
    addedAt: Date.now(),
    blob: file,
  };

  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(record);
    req.onsuccess = () =>
      resolve({
        id: record.id,
        name: record.name,
        size: record.size,
        type: record.type,
        addedAt: record.addedAt,
      });
    req.onerror = () => reject(req.error ?? new Error('บันทึกไฟล์เพลงไม่สำเร็จ'));
    tx.oncomplete = () => db.close();
  });
}

export async function getMp3TrackBlob(id: string): Promise<Blob | null> {
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(id);
    req.onsuccess = () => {
      const rec = req.result as StoredMp3Record | undefined;
      resolve(rec?.blob ?? null);
    };
    req.onerror = () => reject(req.error ?? new Error('โหลดไฟล์เพลงไม่สำเร็จ'));
    tx.oncomplete = () => db.close();
  });
}

export async function deleteMp3Track(id: string): Promise<void> {
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('ลบไฟล์เพลงไม่สำเร็จ'));
    tx.oncomplete = () => db.close();
  });
}

export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatFileSizeMb(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// === Single-instance Audio Player Controller (persists across route navigation) ===
export interface AudioPlayerSnapshot {
  trackId: string | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  loop: boolean;
  error: string | null;
}

class LocalMp3Singleton {
  private audio: HTMLAudioElement | null = null;
  private objectUrl: string | null = null;
  private listeners = new Set<(snap: AudioPlayerSnapshot) => void>();
  private state: AudioPlayerSnapshot = {
    trackId: null,
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    volume: 0.65,
    muted: false,
    loop: true,
    error: null,
  };

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.audio) {
      const el = new Audio();
      el.preload = 'metadata';
      el.volume = this.state.volume;
      el.muted = this.state.muted;
      el.loop = this.state.loop;

      el.addEventListener('play', () => {
        this.state = { ...this.state, isPlaying: true, error: null };
        this.emit();
      });
      el.addEventListener('pause', () => {
        this.state = { ...this.state, isPlaying: false };
        this.emit();
      });
      el.addEventListener('timeupdate', () => {
        this.state = { ...this.state, currentTime: el.currentTime || 0 };
        this.emit();
      });
      el.addEventListener('loadedmetadata', () => {
        this.state = { ...this.state, duration: Number.isFinite(el.duration) ? el.duration : 0 };
        this.emit();
      });
      el.addEventListener('ended', () => {
        if (!el.loop) {
          this.state = { ...this.state, isPlaying: false, currentTime: 0 };
          this.emit();
        }
      });
      el.addEventListener('error', () => {
        this.state = {
          ...this.state,
          isPlaying: false,
          error: 'ไม่สามารถเล่นไฟล์เสียงนี้ได้ กรุณาลองเลือกไฟล์ MP3 อื่น',
        };
        this.emit();
      });

      this.audio = el;
    }
    return this.audio;
  }

  private emit() {
    const snapshot = { ...this.state };
    this.listeners.forEach((cb) => cb(snapshot));
  }

  getSnapshot(): AudioPlayerSnapshot {
    return { ...this.state };
  }

  subscribe(cb: (snap: AudioPlayerSnapshot) => void): () => void {
    this.listeners.add(cb);
    cb(this.getSnapshot());
    return () => {
      this.listeners.delete(cb);
    };
  }

  async playTrack(trackId: string): Promise<void> {
    const el = this.ensureAudio();
    if (!el) return;

    if (this.state.trackId === trackId && this.objectUrl) {
      try {
        await el.play();
      } catch {
        this.state = { ...this.state, error: 'กรุณากดเล่นอีกครั้งเพื่ออนุญาตเสียงในเบราว์เซอร์' };
        this.emit();
      }
      return;
    }

    const blob = await getMp3TrackBlob(trackId);
    if (!blob) {
      this.state = { ...this.state, error: 'ไม่พบไฟล์เสียงในเครื่อง', trackId: null, isPlaying: false };
      this.emit();
      return;
    }

    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }

    this.objectUrl = URL.createObjectURL(blob);
    el.src = this.objectUrl;
    el.currentTime = 0;
    this.state = { ...this.state, trackId, currentTime: 0, duration: 0, error: null };
    this.emit();

    try {
      await el.play();
    } catch {
      this.state = { ...this.state, isPlaying: false, error: 'เบราว์เซอร์บล็อกการเล่นอัตโนมัติ กรุณากดปุ่มเล่น' };
      this.emit();
    }
  }

  pause() {
    this.audio?.pause();
  }

  stopIfTrack(trackId: string) {
    if (this.state.trackId !== trackId) return;
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
    }
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    this.state = { ...this.state, trackId: null, isPlaying: false, currentTime: 0, duration: 0, error: null };
    this.emit();
  }

  seek(seconds: number) {
    const el = this.ensureAudio();
    if (!el || !Number.isFinite(seconds)) return;
    el.currentTime = Math.max(0, Math.min(el.duration || seconds, seconds));
    this.state = { ...this.state, currentTime: el.currentTime };
    this.emit();
  }

  setVolume(vol: number) {
    const clamped = Math.max(0, Math.min(1, vol));
    const el = this.ensureAudio();
    if (el) {
      el.volume = clamped;
      if (clamped > 0 && el.muted) el.muted = false;
    }
    this.state = { ...this.state, volume: clamped, muted: clamped > 0 ? false : this.state.muted };
    this.emit();
  }

  toggleMute() {
    const el = this.ensureAudio();
    const next = !this.state.muted;
    if (el) el.muted = next;
    this.state = { ...this.state, muted: next };
    this.emit();
  }

  toggleLoop() {
    const el = this.ensureAudio();
    const next = !this.state.loop;
    if (el) el.loop = next;
    this.state = { ...this.state, loop: next };
    this.emit();
  }
}

export const localMp3Player = new LocalMp3Singleton();
