import type {
  AssignmentPriority,
  FocusSession,
  HomeworkStatus,
  HomeworkTask,
  Subject,
  SubtaskItem,
} from '../types';
import { isOverdue, isSameBangkokDay, toBangkokDateKey, toJsDate } from './thaiDate';

export type HomeworkViewFilter =
  | 'all'
  | 'today'
  | 'upcoming'
  | 'overdue'
  | 'completed'
  | 'by_subject'
  | 'by_priority';

export type HomeworkSortBy = 'due_asc' | 'due_desc' | 'priority' | 'updated';

const PRIORITY_WEIGHT: Record<AssignmentPriority, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

export function getSubtaskProgress(subtasks?: SubtaskItem[]): {
  done: number;
  total: number;
  percent: number;
} {
  if (!subtasks || subtasks.length === 0) return { done: 0, total: 0, percent: 0 };
  const done = subtasks.filter((s) => s.completed).length;
  return {
    done,
    total: subtasks.length,
    percent: Math.round((done / subtasks.length) * 100),
  };
}

export function isHomeworkOverdue(task: HomeworkTask, now: Date = new Date()): boolean {
  if (task.status === 'completed' || !task.dueAt) return false;
  return isOverdue(task.dueAt, now);
}

export function isHomeworkToday(task: HomeworkTask, now: Date = new Date()): boolean {
  if (!task.dueAt) return false;
  return isSameBangkokDay(task.dueAt, now);
}

export function filterAndSortHomework(
  tasks: HomeworkTask[],
  options: {
    view?: HomeworkViewFilter;
    subjectId?: string;
    status?: HomeworkStatus | 'all';
    priority?: AssignmentPriority | 'all';
    search?: string;
    sortBy?: HomeworkSortBy;
    now?: Date;
  } = {}
): HomeworkTask[] {
  const {
    view = 'all',
    subjectId = 'all',
    status = 'all',
    priority = 'all',
    search = '',
    sortBy = 'due_asc',
    now = new Date(),
  } = options;

  const q = search.trim().toLowerCase();

  const filtered = tasks.filter((task) => {
    if (view === 'today' && (!isHomeworkToday(task, now) || task.status === 'completed')) {
      return false;
    }
    if (view === 'upcoming' && (task.status === 'completed' || !task.dueAt || isHomeworkOverdue(task, now))) {
      return false;
    }
    if (view === 'overdue' && !isHomeworkOverdue(task, now)) {
      return false;
    }
    if (view === 'completed' && task.status !== 'completed') {
      return false;
    }
    if (subjectId !== 'all') {
      if (subjectId === 'unassigned') {
        if (task.subjectId) return false;
      } else if (task.subjectId !== subjectId) {
        return false;
      }
    }
    if (status !== 'all' && task.status !== status) {
      return false;
    }
    if (priority !== 'all' && task.priority !== priority) {
      return false;
    }
    if (q) {
      const hay = `${task.title} ${task.description || ''} ${task.subjectName || ''} ${task.notes || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === 'priority') {
      const diff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (diff !== 0) return diff;
    }
    if (sortBy === 'updated') {
      return toJsDate(b.updatedAt).getTime() - toJsDate(a.updatedAt).getTime();
    }
    const aDue = a.dueAt ? toJsDate(a.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
    const bDue = b.dueAt ? toJsDate(b.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
    if (sortBy === 'due_desc') {
      if (!a.dueAt && !b.dueAt) return 0;
      if (!a.dueAt) return 1;
      if (!b.dueAt) return -1;
      return bDue - aDue;
    }
    if (aDue !== bDue) return aDue - bDue;
    return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
  });
}

export interface PersonalProductivityStats {
  total: number;
  completed: number;
  pending: number;
  overdue: number;
  dueToday: number;
  onTimeRate: number;
  weeklyCompletionRate: number;
  focusMinutes: number;
  focusSessionsCount: number;
}

export function calculatePersonalProductivity(
  tasks: HomeworkTask[],
  focusSessions: FocusSession[],
  range: 'day' | 'week' | 'month' = 'week',
  now: Date = new Date()
): PersonalProductivityStats {
  const daysBack = range === 'day' ? 1 : range === 'week' ? 7 : 30;
  const cutoffMs = now.getTime() - daysBack * 86400000;
  const weekCutoffMs = now.getTime() - 7 * 86400000;

  let completed = 0;
  let pending = 0;
  let overdue = 0;
  let dueToday = 0;
  let onTimeCompleted = 0;
  let completedWithDue = 0;
  let weekDueTotal = 0;
  let weekDueDone = 0;

  for (const t of tasks) {
    if (t.status === 'completed') {
      completed++;
      if (t.dueAt) {
        completedWithDue++;
        const doneAt = t.completedAt ? toJsDate(t.completedAt).getTime() : toJsDate(t.updatedAt).getTime();
        if (doneAt <= toJsDate(t.dueAt).getTime()) {
          onTimeCompleted++;
        }
      }
    } else {
      if (isHomeworkOverdue(t, now)) overdue++;
      else pending++;
      if (isHomeworkToday(t, now)) dueToday++;
    }

    if (t.dueAt) {
      const dueMs = toJsDate(t.dueAt).getTime();
      if (dueMs >= weekCutoffMs && dueMs <= now.getTime() + 86400000) {
        weekDueTotal++;
        if (t.status === 'completed') weekDueDone++;
      }
    }
  }

  const onTimeRate =
    completedWithDue > 0
      ? Math.round((onTimeCompleted / completedWithDue) * 100)
      : completed > 0
      ? 100
      : 0;

  const weeklyCompletionRate =
    weekDueTotal > 0
      ? Math.round((weekDueDone / weekDueTotal) * 100)
      : tasks.length > 0
      ? Math.round((completed / tasks.length) * 100)
      : 0;

  const filteredSessions = focusSessions.filter((s) => {
    const t = toJsDate(s.completedAt).getTime();
    if (range === 'day') return toBangkokDateKey(s.completedAt) === toBangkokDateKey(now);
    return t >= cutoffMs;
  });

  const focusMinutes = Math.round(
    filteredSessions.reduce(
      (sum, s) => sum + (Number.isFinite(s.durationMinutes) ? s.durationMinutes : 0),
      0
    )
  );

  return {
    total: tasks.length,
    completed,
    pending,
    overdue,
    dueToday,
    onTimeRate,
    weeklyCompletionRate,
    focusMinutes,
    focusSessionsCount: filteredSessions.length,
  };
}

export function groupFocusBySubject(
  sessions: FocusSession[],
  subjects: Subject[]
): { name: string; minutes: number; color: string }[] {
  const map = new Map<string, { name: string; minutes: number; color: string }>();
  const subjById = new Map(subjects.map((s) => [s.id, s]));

  for (const s of sessions) {
    const mins = Number.isFinite(s.durationMinutes) ? s.durationMinutes : 0;
    if (mins <= 0) continue;
    const matched = s.subjectId ? subjById.get(s.subjectId) : undefined;
    const key = matched?.id || s.subject?.trim() || 'ทั่วไป';
    const existing = map.get(key);
    if (existing) {
      existing.minutes += mins;
    } else {
      map.set(key, {
        name: matched?.name || s.subject?.trim() || 'ทั่วไป',
        minutes: mins,
        color: matched?.color || '#B18B6A',
      });
    }
  }

  return Array.from(map.values())
    .map((item) => ({ ...item, minutes: Math.round(item.minutes) }))
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 8);
}

export function buildThaiGreeting(now: Date = new Date()): string {
  const hourStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    hour12: false,
  }).format(now);
  const hour = Number(hourStr);
  if (hour < 12) return 'สวัสดีตอนเช้า';
  if (hour < 17) return 'สวัสดีตอนบ่าย';
  return 'สวัสดีตอนเย็น';
}

export function buildBangkokDueTimestampDate(dateStr: string, timeStr = '23:59'): Date | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const safeTime = /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : '23:59';
  const parsed = new Date(`${dateStr}T${safeTime}:00+07:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
