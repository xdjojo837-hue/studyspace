import type { FocusMode } from '../types';

export interface FocusPreset {
  mode: FocusMode;
  label: string;
  focusMinutes: number;
  breakMinutes: number;
}

export const FOCUS_PRESETS: FocusPreset[] = [
  { mode: '25_5', label: '25 / 5 นาที', focusMinutes: 25, breakMinutes: 5 },
  { mode: '50_10', label: '50 / 10 นาที', focusMinutes: 50, breakMinutes: 10 },
  { mode: 'custom', label: 'กำหนดเอง', focusMinutes: 30, breakMinutes: 5 },
];

/**
 * Timestamp-based remaining seconds calculation resilient to tab switching.
 */
export function calculateRemainingSeconds(
  endTimeMs: number | null,
  pausedRemainingSeconds: number,
  nowMs: number = Date.now()
): number {
  if (endTimeMs === null) {
    return Math.max(0, Math.ceil(pausedRemainingSeconds));
  }
  return Math.max(0, Math.ceil((endTimeMs - nowMs) / 1000));
}

export function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function calculateElapsedMinutes(
  plannedSeconds: number,
  remainingSeconds: number
): number {
  const elapsed = Math.max(0, plannedSeconds - remainingSeconds);
  return Math.max(1, Math.round(elapsed / 60));
}
