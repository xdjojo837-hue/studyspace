import type { TimerPreset } from '../types';

export interface PresetDefinition {
  preset: TimerPreset;
  label: string;
  focusMinutes: number;
  breakMinutes: number;
}

export const TIMER_PRESETS: PresetDefinition[] = [
  { preset: '25_5', label: '25 / 5', focusMinutes: 25, breakMinutes: 5 },
  { preset: '50_10', label: '50 / 10', focusMinutes: 50, breakMinutes: 10 },
  { preset: 'custom', label: 'กำหนดเอง', focusMinutes: 30, breakMinutes: 5 },
];

export function calculateRemainingSeconds(
  endTimeMs: number | null,
  pausedRemainingSec: number,
  nowMs: number = Date.now()
): number {
  if (endTimeMs === null) {
    return Math.max(0, Math.floor(pausedRemainingSec));
  }
  return Math.max(0, Math.ceil((endTimeMs - nowMs) / 1000));
}

export function calculateElapsedMinutes(plannedSeconds: number, remainingSeconds: number): number {
  const elapsed = Math.max(0, plannedSeconds - remainingSeconds);
  return Math.floor(elapsed / 60);
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
