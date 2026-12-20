import type { YouTubeContentType, YouTubeEntry } from '../types';

export interface ParsedYouTubeUrl {
  valid: boolean;
  contentType?: YouTubeContentType;
  videoId?: string;
  playlistId?: string;
  normalizedUrl?: string;
  error?: string;
  warning?: string;
}

const YOUTUBE_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const YOUTUBE_PLAYLIST_ID_RE = /^[a-zA-Z0-9_-]{10,64}$/;

const ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be',
  'www.youtu.be',
]);

/**
 * Validates and normalizes YouTube video/playlist URLs.
 * Rejects unrelated domains, unsafe schemes, and malformed IDs.
 * Never outputs raw HTML or iframe markup.
 */
export function parseYouTubeUrl(rawInput: string): ParsedYouTubeUrl {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, error: 'กรุณาวางลิงก์ YouTube' };
  }

  let withProtocol = trimmed;
  if (!/^https?:\/\//i.test(withProtocol)) {
    if (/^(www\.|m\.|music\.)?(youtube\.com|youtube-nocookie\.com|youtu\.be)\//i.test(withProtocol)) {
      withProtocol = `https://${withProtocol}`;
    } else {
      return {
        valid: false,
        error: 'รูปแบบลิงก์ไม่ถูกต้อง กรุณาใช้ลิงก์ https://www.youtube.com/... หรือ https://youtu.be/...',
      };
    }
  }

  let url: URL;
  try {
    url = new URL(withProtocol);
  } catch {
    return { valid: false, error: 'ไม่สามารถอ่านรูปแบบ URL นี้ได้' };
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return { valid: false, error: 'รองรับเฉพาะโปรโตคอล http/https เท่านั้น' };
  }

  const host = url.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.has(host)) {
    return {
      valid: false,
      error: `ไม่อนุญาตโดเมน "${host}" — รองรับเฉพาะลิงก์จาก YouTube เท่านั้น`,
    };
  }

  const path = url.pathname;
  const listParam = url.searchParams.get('list')?.trim() || '';
  const validListId = listParam && YOUTUBE_PLAYLIST_ID_RE.test(listParam) ? listParam : undefined;
  let videoId: string | undefined;

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    const seg = path.split('/').filter(Boolean)[0] || '';
    if (YOUTUBE_VIDEO_ID_RE.test(seg)) {
      videoId = seg;
    }
  } else if (path === '/watch' || path === '/watch/') {
    const v = url.searchParams.get('v')?.trim() || '';
    if (YOUTUBE_VIDEO_ID_RE.test(v)) {
      videoId = v;
    }
  } else if (path.startsWith('/shorts/')) {
    const seg = path.slice('/shorts/'.length).split('/')[0] || '';
    if (YOUTUBE_VIDEO_ID_RE.test(seg)) {
      videoId = seg;
    }
  } else if (path.startsWith('/embed/')) {
    const seg = path.slice('/embed/'.length).split('/')[0] || '';
    if (YOUTUBE_VIDEO_ID_RE.test(seg)) {
      videoId = seg;
    }
  } else if (path.startsWith('/playlist')) {
    if (!validListId) {
      return { valid: false, error: 'ไม่พบ Playlist ID ที่ถูกต้องในลิงก์นี้' };
    }
    return {
      valid: true,
      contentType: 'playlist',
      playlistId: validListId,
      normalizedUrl: `https://www.youtube.com/playlist?list=${validListId}`,
    };
  }

  if (videoId && validListId) {
    return {
      valid: true,
      contentType: 'playlist',
      videoId,
      playlistId: validListId,
      normalizedUrl: `https://www.youtube.com/watch?v=${videoId}&list=${validListId}`,
      warning: 'พบทั้งรหัสวิดีโอและเพลย์ลิสต์ ระบบจะเล่นในโหมดเพลย์ลิสต์โดยเริ่มจากวิดีโอนี้หาก YouTube อนุญาต',
    };
  }

  if (videoId) {
    return {
      valid: true,
      contentType: 'video',
      videoId,
      normalizedUrl: `https://www.youtube.com/watch?v=${videoId}`,
    };
  }

  if (validListId) {
    return {
      valid: true,
      contentType: 'playlist',
      playlistId: validListId,
      normalizedUrl: `https://www.youtube.com/playlist?list=${validListId}`,
    };
  }

  return {
    valid: false,
    error: 'ไม่พบ Video ID (11 ตัวอักษร) หรือ Playlist ID ที่ถูกต้องในลิงก์ YouTube นี้',
  };
}

export function findDuplicateEntry(
  entries: YouTubeEntry[],
  parsed: ParsedYouTubeUrl
): YouTubeEntry | undefined {
  if (!parsed.valid) return undefined;
  return entries.find((e) => {
    if (parsed.contentType === 'playlist' && parsed.playlistId) {
      if (parsed.videoId) {
        return e.videoId === parsed.videoId && e.playlistId === parsed.playlistId;
      }
      return e.contentType === 'playlist' && e.playlistId === parsed.playlistId && !e.videoId;
    }
    if (parsed.contentType === 'video' && parsed.videoId) {
      return e.contentType === 'video' && e.videoId === parsed.videoId;
    }
    return false;
  });
}

export function getOpenOnYouTubeUrl(entry: Pick<YouTubeEntry, 'contentType' | 'videoId' | 'playlistId' | 'normalizedUrl'>): string {
  if (entry.contentType === 'playlist' && entry.playlistId) {
    return entry.videoId
      ? `https://www.youtube.com/watch?v=${entry.videoId}&list=${entry.playlistId}`
      : `https://www.youtube.com/playlist?list=${entry.playlistId}`;
  }
  if (entry.videoId) {
    return `https://www.youtube.com/watch?v=${entry.videoId}`;
  }
  return entry.normalizedUrl;
}
