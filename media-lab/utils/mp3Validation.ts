export const MAX_MP3_FILE_BYTES = 25 * 1024 * 1024; // 25 MB per track

export interface Mp3ValidationResult {
  valid: boolean;
  error?: string;
}

const ALLOWED_MP3_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/x-mpeg',
  'audio/x-mp3',
]);

export function validateMp3FileMetadata(file: {
  name: string;
  size: number;
  type: string;
}): Mp3ValidationResult {
  const lowerName = file.name.toLowerCase();
  const hasMp3Ext = lowerName.endsWith('.mp3');
  const lowerMime = (file.type || '').toLowerCase();

  if (file.size <= 0) {
    return { valid: false, error: `ไฟล์ "${file.name}" ไม่มีข้อมูล (0 bytes)` };
  }

  if (file.size > MAX_MP3_FILE_BYTES) {
    return {
      valid: false,
      error: `ไฟล์ "${file.name}" มีขนาด ${formatBytes(file.size)} เกินขีดจำกัด 25 MB ต่อเพลง`,
    };
  }

  if (!hasMp3Ext && !ALLOWED_MP3_MIMES.has(lowerMime)) {
    return {
      valid: false,
      error: `ไฟล์ "${file.name}" ไม่ใช่ไฟล์ MP3 (ประเภทที่ตรวจพบ: ${file.type || 'ไม่ระบุ'})`,
    };
  }

  if (lowerMime && !ALLOWED_MP3_MIMES.has(lowerMime) && lowerMime !== 'application/octet-stream') {
    return {
      valid: false,
      error: `ประเภทไฟล์ "${lowerMime}" ไม่รองรับสำหรับโหมด MP3`,
    };
  }

  return { valid: true };
}

/**
 * Verifies MP3 header magic bytes (ID3v2 tag or MPEG audio frame sync 0xFF 0xE0..0xFF).
 */
export function hasValidMp3HeaderBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  // ID3v2 header: "ID3"
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    return true;
  }
  // MPEG frame sync: 11 set bits (0xFF followed by byte with top 3 bits set)
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) {
    return true;
  }
  return false;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
