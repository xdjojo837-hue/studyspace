import type { JoinIntent } from '../types';

export const DEFAULT_CLASSROOM_CAPACITY = 50;
export const MAX_CLASSROOM_CAPACITY = 50;

const TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789-_';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('ไม่รองรับตัวสร้างรหัสสุ่มแบบปลอดภัยในสภาพแวดล้อมนี้');
  }
  return bytes;
}

/**
 * Generates a cryptographically strong unpredictable invitation token (32 chars).
 */
export function generateInvitationToken(length = 32): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += TOKEN_ALPHABET[bytes[i] % TOKEN_ALPHABET.length];
  }
  return out;
}

/**
 * Generates a human-friendly, random 8-character uppercase invitation code.
 */
export function generateInviteCode(length = 8): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

export function generateSafeId(prefix = ''): string {
  const random = generateInvitationToken(16).replace(/[^a-zA-Z0-9]/g, '').slice(0, 12);
  const stamp = Date.now().toString(36);
  return prefix ? `${prefix}_${stamp}_${random}` : `${stamp}_${random}`;
}

export function buildInvitationLink(origin: string, classroomId: string, token: string): string {
  const base = origin.replace(/\/$/, '');
  const params = new URLSearchParams({
    class: classroomId,
    invite: token,
  });
  return `${base}/join?${params.toString()}`;
}

export function parseJoinInput(raw: string): JoinIntent | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Try full URL or query-string link first
  if (trimmed.includes('invite=') || trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.includes('/join?')) {
    try {
      const url = trimmed.startsWith('http://') || trimmed.startsWith('https://')
        ? new URL(trimmed)
        : new URL(trimmed.startsWith('/') ? `https://studyspace.local${trimmed}` : `https://studyspace.local/${trimmed}`);
      const classId = url.searchParams.get('class')?.trim();
      const inviteToken = url.searchParams.get('invite')?.trim();
      if (classId && inviteToken && /^[a-zA-Z0-9_-]{1,128}$/.test(classId) && /^[a-zA-Z0-9_-]{16,128}$/.test(inviteToken)) {
        return { classroomId: classId, invitationToken: inviteToken };
      }
      const code = url.searchParams.get('code')?.trim().toUpperCase();
      if (code && /^[A-Z0-9]{6,16}$/.test(code)) {
        return { inviteCode: code };
      }
      return null;
    } catch {
      return null;
    }
  }

  // Reject anything containing URL schemes or punctuation other than spaces/hyphens
  if (!/^[a-zA-Z0-9\s-]+$/.test(trimmed)) {
    return null;
  }

  // Fallback: manual uppercase invite code
  const code = trimmed.toUpperCase().replace(/[\s-]/g, '');
  if (/^[A-Z0-9]{6,16}$/.test(code)) {
    return { inviteCode: code };
  }
  return null;
}

export function normalizeInviteCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
}

export function getInvitationState(
  status: 'active' | 'revoked',
  expiresAt: Date,
  now: Date = new Date()
): 'active' | 'revoked' | 'expired' {
  if (status === 'revoked') return 'revoked';
  if (expiresAt.getTime() <= now.getTime()) return 'expired';
  return 'active';
}

export function getRemainingSeats(memberCount: number, capacity: number = DEFAULT_CLASSROOM_CAPACITY): number {
  const safeCap = Math.min(Math.max(1, capacity), MAX_CLASSROOM_CAPACITY);
  return Math.max(0, safeCap - Math.max(0, memberCount));
}

export function canJoinCapacity(memberCount: number, capacity: number = DEFAULT_CLASSROOM_CAPACITY): boolean {
  return getRemainingSeats(memberCount, capacity) > 0 && memberCount < MAX_CLASSROOM_CAPACITY;
}

export function sanitizeFirestoreId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '');
}
