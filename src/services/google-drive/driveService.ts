import type { DriveAttachment } from '../../types';
import {
  clearDriveAccessToken,
  connectGoogleDriveAccess,
  getCachedDriveAccessToken,
} from '../authentication/authService';
import { parseDocumentUrl } from '../../utils/drive';

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  webViewLink: string;
  modifiedTime?: string;
}

/**
 * Ensures we have an active in-memory Google Drive access token using
 * only the narrow `https://www.googleapis.com/auth/drive.file` scope.
 */
export async function ensureDriveToken(): Promise<string> {
  const existing = getCachedDriveAccessToken();
  if (existing) return existing;
  return connectGoogleDriveAccess();
}

/**
 * Lists files previously created or granted to StudySpace under `drive.file` scope.
 * Never scans the entire user Drive.
 */
export async function listAppDriveFiles(): Promise<DriveFileItem[]> {
  const token = await ensureDriveToken();
  const params = new URLSearchParams({
    fields: 'files(id,name,mimeType,webViewLink,modifiedTime)',
    pageSize: '30',
    q: 'trashed = false',
    orderBy: 'modifiedTime desc',
  });

  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (res.status === 401 || res.status === 403) {
    clearDriveAccessToken();
    throw new Error('สิทธิ์เข้าถึง Google Drive หมดอายุหรือถูกเพิกถอน กรุณาเชื่อมต่อใหม่อีกครั้ง');
  }
  if (!res.ok) {
    throw new Error('ไม่สามารถโหลดรายการไฟล์จาก Google Drive ได้ในขณะนี้');
  }

  const data = (await res.json()) as { files?: DriveFileItem[] };
  return (data.files ?? []).filter((f) => Boolean(f.id && f.name && f.webViewLink));
}

/**
 * Uploads a user-chosen local file directly into the user's own Google Drive
 * (zero Firebase Storage cost, governed by `drive.file` scope).
 */
export async function uploadFileToGoogleDrive(file: File): Promise<DriveAttachment> {
  const token = await ensureDriveToken();
  const metadata = {
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', file);

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    }
  );

  if (res.status === 401 || res.status === 403) {
    clearDriveAccessToken();
    throw new Error('สิทธิ์เข้าถึง Google Drive หมดอายุหรือถูกปฏิเสธ กรุณาเชื่อมต่อใหม่');
  }
  if (!res.ok) {
    throw new Error('อัปโหลดไฟล์ไปยัง Google Drive ไม่สำเร็จ กรุณาลองอีกครั้งหรือวางลิงก์ Drive โดยตรง');
  }

  const created = (await res.json()) as DriveFileItem;
  return {
    name: created.name.slice(0, 250),
    url: (created.webViewLink || `https://drive.google.com/file/d/${created.id}/view`).slice(0, 1000),
    driveFileId: created.id,
    mimeType: created.mimeType,
  };
}

/**
 * Disconnects the cached in-memory Drive token cleanly.
 */
export async function disconnectGoogleDrive(): Promise<void> {
  const token = getCachedDriveAccessToken();
  clearDriveAccessToken();
  if (token) {
    try {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
    } catch {
      // Best-effort revoke
    }
  }
}

export function buildAttachmentFromManualUrl(rawUrl: string, customName?: string): DriveAttachment {
  const parsed = parseDocumentUrl(rawUrl, customName);
  if (!parsed) {
    throw new Error('ลิงก์ไม่ถูกต้อง กรุณาใส่ URL ที่ขึ้นต้นด้วย https:// เช่น ลิงก์ Google Docs, Sheets, Slides หรือ Drive');
  }
  return {
    name: parsed.suggestedName.slice(0, 250),
    url: parsed.url.slice(0, 1000),
    ...(parsed.driveFileId ? { driveFileId: parsed.driveFileId } : {}),
    mimeType: parsed.mimeType,
  };
}
