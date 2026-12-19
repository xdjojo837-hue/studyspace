export const BANGKOK_TZ = 'Asia/Bangkok';

export function toJsDate(value: unknown): Date {
  if (value instanceof Date) return value;
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate();
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

export function formatThaiDate(value: unknown): string {
  const date = toJsDate(value);
  return new Intl.DateTimeFormat('th-TH-u-ca-buddhist', {
    timeZone: BANGKOK_TZ,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatThaiDateLong(value: unknown): string {
  const date = toJsDate(value);
  return new Intl.DateTimeFormat('th-TH-u-ca-buddhist', {
    timeZone: BANGKOK_TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatThaiDateTime(value: unknown): string {
  const date = toJsDate(value);
  return new Intl.DateTimeFormat('th-TH-u-ca-buddhist', {
    timeZone: BANGKOK_TZ,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date) + ' น.';
}

export function formatThaiTime(value: unknown): string {
  const date = toJsDate(value);
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: BANGKOK_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatThaiMonthYear(date: Date): string {
  return new Intl.DateTimeFormat('th-TH-u-ca-buddhist', {
    timeZone: BANGKOK_TZ,
    month: 'long',
    year: 'numeric',
  }).format(date);
}

/**
 * Returns YYYY-MM-DD key strictly evaluated in Asia/Bangkok timezone
 * to prevent UTC date shifts.
 */
export function toBangkokDateKey(value: unknown): string {
  const date = toJsDate(value);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BANGKOK_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function isSameBangkokDay(a: unknown, b: unknown): boolean {
  return toBangkokDateKey(a) === toBangkokDateKey(b);
}

export function isOverdue(dueAt: unknown, now: Date = new Date()): boolean {
  return toJsDate(dueAt).getTime() < now.getTime();
}

export function getBangkokDateInputValue(value: unknown): string {
  const date = toJsDate(value);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BANGKOK_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
}

/**
 * Parses a datetime-local string explicitly as Asia/Bangkok (+07:00)
 */
export function parseBangkokDateTimeLocal(input: string): Date {
  if (!input) return new Date();
  const normalized = input.length === 10 ? `${input}T23:59` : input;
  const iso = `${normalized}:00+07:00`;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? new Date(input) : parsed;
}

export function getMonthGridDays(year: number, monthIndex: number): Date[] {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1, 5, 0, 0));
  const startWeekday = new Date(firstDay).getUTCDay();
  const days: Date[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(Date.UTC(year, monthIndex, 1 - startWeekday + i, 5, 0, 0));
    days.push(d);
  }
  return days;
}

export function getRelativeThaiDueLabel(dueAt: unknown, now: Date = new Date()): string {
  const due = toJsDate(dueAt);
  const diffMs = due.getTime() - now.getTime();
  const diffHours = Math.round(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMs < 0) {
    const overdueDays = Math.max(1, Math.ceil(Math.abs(diffMs) / 86400000));
    return `เลยกำหนด ${overdueDays} วัน`;
  }
  if (isSameBangkokDay(due, now)) {
    return `ครบกำหนดวันนี้ ${formatThaiTime(due)} น.`;
  }
  if (diffHours <= 24) {
    return `ครบกำหนดพรุ่งนี้ ${formatThaiTime(due)} น.`;
  }
  return `อีก ${diffDays} วัน`;
}
