import type { LocalMp3Track } from '../types';

const DB_NAME = 'study_media_lab_mp3_db';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';

export interface StoredMp3Record {
  id: string;
  meta: LocalMp3Track;
  blob: Blob;
}

function ensureIndexedDb(): IDBFactory {
  if (typeof indexedDB === 'undefined') {
    throw new Error('เบราว์เซอร์นี้ไม่รองรับ IndexedDB');
  }
  return indexedDB;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const idb = ensureIndexedDb();
    const request = idb.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('ไม่สามารถเปิดฐานข้อมูล IndexedDB ได้'));
  });
}

export async function saveMp3TrackRecord(meta: LocalMp3Track, blob: Blob): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: StoredMp3Record = { id: meta.id, meta, blob };
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => {
        const err = tx.error;
        if (err && /QuotaExceededError/i.test(err.name)) {
          reject(new Error('พื้นที่เก็บข้อมูล IndexedDB เต็มแล้ว กรุณาลบเพลงบางส่วนก่อนนำเข้าเพิ่ม'));
        } else {
          reject(err || new Error('บันทึกไฟล์ MP3 ลง IndexedDB ไม่สำเร็จ'));
        }
      };
      tx.onabort = () => {
        const err = tx.error;
        reject(
          err && /QuotaExceededError/i.test(err.name)
            ? new Error('พื้นที่เก็บข้อมูล IndexedDB เต็มแล้ว กรุณาลบเพลงบางส่วนก่อนนำเข้าเพิ่ม')
            : err || new Error('การบันทึกไฟล์ MP3 ถูกยกเลิก')
        );
      };
    });
  } finally {
    db.close();
  }
}

export async function listMp3TrackMetadata(): Promise<LocalMp3Track[]> {
  const db = await openDb();
  try {
    return await new Promise<LocalMp3Track[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const records = (req.result || []) as StoredMp3Record[];
        const tracks = records
          .filter((r) => r && r.meta && r.blob instanceof Blob && r.blob.size > 0)
          .map((r) => ({ ...r.meta, storageVerified: true }))
          .sort((a, b) => a.order - b.order);
        resolve(tracks);
      };
      req.onerror = () => reject(req.error || new Error('ไม่สามารถอ่านรายการเพลงจาก IndexedDB ได้'));
    });
  } finally {
    db.close();
  }
}

export async function getMp3TrackBlob(id: string): Promise<Blob | null> {
  const db = await openDb();
  try {
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        const record = req.result as StoredMp3Record | undefined;
        resolve(record?.blob instanceof Blob ? record.blob : null);
      };
      req.onerror = () => reject(req.error || new Error('ไม่สามารถอ่านไฟล์เสียงจาก IndexedDB ได้'));
    });
  } finally {
    db.close();
  }
}

export async function updateMp3TrackMetadata(id: string, patch: Partial<LocalMp3Track>): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const existing = getReq.result as StoredMp3Record | undefined;
        if (!existing) {
          resolve();
          return;
        }
        store.put({
          ...existing,
          meta: { ...existing.meta, ...patch },
        });
      };
      getReq.onerror = () => reject(getReq.error);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('อัปเดตข้อมูลเพลงไม่สำเร็จ'));
    });
  } finally {
    db.close();
  }
}

export async function deleteMp3TrackRecord(id: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('ลบไฟล์เพลงจาก IndexedDB ไม่สำเร็จ'));
    });
  } finally {
    db.close();
  }
}

export async function clearAllMp3Records(): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('ล้างคลัง MP3 ไม่สำเร็จ'));
    });
  } finally {
    db.close();
  }
}

export async function estimateStorageUsage(): Promise<{
  supported: boolean;
  usageBytes: number;
  quotaBytes: number;
}> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
      return { supported: false, usageBytes: 0, quotaBytes: 0 };
    }
    const est = await navigator.storage.estimate();
    return {
      supported: true,
      usageBytes: est.usage ?? 0,
      quotaBytes: est.quota ?? 0,
    };
  } catch {
    return { supported: false, usageBytes: 0, quotaBytes: 0 };
  }
}

export async function probeIndexedDbPersistence(): Promise<{ ok: boolean; error?: string }> {
  const testId = '__sml_idb_probe__';
  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put({
          id: testId,
          meta: {
            id: testId,
            name: 'probe',
            sizeBytes: 4,
            mimeType: 'audio/mpeg',
            playlistId: '__probe__',
            order: -1,
            dateAdded: new Date().toISOString(),
          },
          blob: new Blob([new Uint8Array([0x49, 0x44, 0x33, 0x03])], { type: 'audio/mpeg' }),
        } satisfies StoredMp3Record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      const blob = await getMp3TrackBlob(testId);
      await deleteMp3TrackRecord(testId);
      const ok = Boolean(blob && blob.size === 4);
      return { ok, error: ok ? undefined : 'อ่าน Blob กลับจาก IndexedDB ไม่ตรงกับที่เขียน' };
    } finally {
      db.close();
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
