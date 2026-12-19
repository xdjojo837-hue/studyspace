import type { DriveAttachment } from '../types';

export interface ParsedDriveLink {
  url: string;
  driveFileId?: string;
  mimeType: string;
  suggestedName: string;
}

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function extractDriveFileId(rawUrl: string): string | undefined {
  if (!isSafeHttpUrl(rawUrl)) return undefined;
  const trimmed = rawUrl.trim();
  const patterns = [
    /\/file\/d\/([a-zA-Z0-9_-]{10,})/,
    /\/document\/d\/([a-zA-Z0-9_-]{10,})/,
    /\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,})/,
    /\/presentation\/d\/([a-zA-Z0-9_-]{10,})/,
    /\/folders\/([a-zA-Z0-9_-]{10,})/,
    /[?&]id=([a-zA-Z0-9_-]{10,})/,
  ];
  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match?.[1]) return match[1];
  }
  return undefined;
}

export function parseDocumentUrl(rawUrl: string, customName?: string): ParsedDriveLink | null {
  const trimmed = rawUrl.trim();
  if (!isSafeHttpUrl(trimmed)) return null;

  const lower = trimmed.toLowerCase();
  const driveFileId = extractDriveFileId(trimmed);

  let mimeType = 'text/html';
  let suggestedName = 'ลิงก์เอกสาร';

  if (lower.includes('docs.google.com/document')) {
    mimeType = 'application/vnd.google-apps.document';
    suggestedName = 'เอกสาร Google Docs';
  } else if (lower.includes('docs.google.com/spreadsheets')) {
    mimeType = 'application/vnd.google-apps.spreadsheet';
    suggestedName = 'ตาราง Google Sheets';
  } else if (lower.includes('docs.google.com/presentation')) {
    mimeType = 'application/vnd.google-apps.presentation';
    suggestedName = 'งานนำเสนอ Google Slides';
  } else if (lower.includes('drive.google.com/drive/folders')) {
    mimeType = 'application/vnd.google-apps.folder';
    suggestedName = 'โฟลเดอร์ Google Drive';
  } else if (lower.includes('drive.google.com')) {
    mimeType = 'application/octet-stream';
    suggestedName = 'ไฟล์ Google Drive';
  } else if (lower.endsWith('.pdf')) {
    mimeType = 'application/pdf';
    suggestedName = 'ไฟล์ PDF';
  } else if (lower.includes('youtube.com') || lower.includes('youtu.be')) {
    mimeType = 'video/external';
    suggestedName = 'วิดีโอประกอบการเรียน';
  }

  return {
    url: trimmed,
    driveFileId,
    mimeType,
    suggestedName: customName?.trim() || suggestedName,
  };
}

export function getMimeLabelTh(mimeType?: string): string {
  switch (mimeType) {
    case 'application/vnd.google-apps.document':
      return 'Google Docs';
    case 'application/vnd.google-apps.spreadsheet':
      return 'Google Sheets';
    case 'application/vnd.google-apps.presentation':
      return 'Google Slides';
    case 'application/vnd.google-apps.folder':
      return 'โฟลเดอร์ Drive';
    case 'application/pdf':
      return 'PDF';
    case 'video/external':
      return 'วิดีโอ';
    default:
      if (mimeType?.startsWith('image/')) return 'รูปภาพ';
      return 'เอกสาร / ลิงก์';
  }
}

export function toDriveAttachment(url: string, name?: string): DriveAttachment | null {
  const parsed = parseDocumentUrl(url, name);
  if (!parsed) return null;
  const attachment: DriveAttachment = {
    name: parsed.suggestedName.slice(0, 250),
    url: parsed.url.slice(0, 1000),
    mimeType: parsed.mimeType,
  };
  if (parsed.driveFileId) {
    attachment.driveFileId = parsed.driveFileId;
  }
  return attachment;
}
