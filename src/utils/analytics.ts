import type { Assignment, FocusSession, Submission, SubmissionStatus } from '../types';
import { isOverdue, toBangkokDateKey, toJsDate } from './thaiDate';

export interface StudentStats {
  total: number;
  completed: number; // submitted + reviewed
  reviewed: number;
  pending: number;
  overdue: number;
  onTimeRate: number; // 0..100
  weeklyFocusMinutes: number;
}

export interface ClassroomAnalyticsSummary {
  totalAssignments: number;
  totalStudents: number;
  submittedCount: number;
  reviewedCount: number;
  missingCount: number;
  lateCount: number;
  submissionRate: number; // 0..100
}

export function computeEffectiveStatus(
  assignmentDueAt: unknown,
  submission?: Submission | null,
  now: Date = new Date()
): SubmissionStatus {
  if (submission) {
    if (submission.status === 'reviewed') return 'reviewed';
    if (submission.status === 'submitted') return submission.isLate ? 'late' : 'submitted';
    if (submission.status === 'late') return 'late';
    if (isOverdue(assignmentDueAt, now)) return 'late';
    return submission.status;
  }
  return isOverdue(assignmentDueAt, now) ? 'late' : 'not_started';
}

export function calculateStudentStats(
  assignments: Assignment[],
  submissionsByAssignmentId: Record<string, Submission | undefined>,
  focusSessions: FocusSession[],
  now: Date = new Date()
): StudentStats {
  const active = assignments.filter((a) => a.status === 'active');
  let completed = 0;
  let reviewed = 0;
  let pending = 0;
  let overdue = 0;
  let onTimeSubmitted = 0;

  for (const assignment of active) {
    const sub = submissionsByAssignmentId[assignment.id];
    const effective = computeEffectiveStatus(assignment.dueAt, sub, now);
    if (sub && (sub.status === 'submitted' || sub.status === 'reviewed' || sub.status === 'late')) {
      completed++;
      if (sub.status === 'reviewed') reviewed++;
      if (!sub.isLate && sub.status !== 'late') onTimeSubmitted++;
    } else if (effective === 'late') {
      overdue++;
    } else {
      pending++;
    }
  }

  const onTimeRate = active.length > 0 ? Math.round((onTimeSubmitted / active.length) * 100) : 0;

  const sevenDaysAgoMs = now.getTime() - 7 * 86400000;
  const weeklyFocusMinutes = focusSessions
    .filter((s) => toJsDate(s.completedAt).getTime() >= sevenDaysAgoMs)
    .reduce((acc, s) => acc + (Number.isFinite(s.durationMinutes) ? s.durationMinutes : 0), 0);

  return {
    total: active.length,
    completed,
    reviewed,
    pending,
    overdue,
    onTimeRate,
    weeklyFocusMinutes: Math.round(weeklyFocusMinutes),
  };
}

export function calculateClassroomAnalytics(
  assignments: Assignment[],
  studentCount: number,
  submissionsByAssignment: Record<string, Submission[]>
): ClassroomAnalyticsSummary {
  const active = assignments.filter((a) => a.status === 'active');
  const expectedTotal = active.length * Math.max(0, studentCount);

  let submittedCount = 0;
  let reviewedCount = 0;
  let lateCount = 0;

  for (const assignment of active) {
    const subs = submissionsByAssignment[assignment.id] ?? [];
    for (const s of subs) {
      if (s.status === 'submitted' || s.status === 'reviewed' || s.status === 'late') {
        submittedCount++;
      }
      if (s.status === 'reviewed') reviewedCount++;
      if (s.isLate || s.status === 'late') lateCount++;
    }
  }

  const missingCount = Math.max(0, expectedTotal - submittedCount);
  const submissionRate = expectedTotal > 0 ? Math.min(100, Math.round((submittedCount / expectedTotal) * 100)) : 0;

  return {
    totalAssignments: active.length,
    totalStudents: Math.max(0, studentCount),
    submittedCount,
    reviewedCount,
    missingCount,
    lateCount,
    submissionRate,
  };
}

export function groupFocusMinutesByLast7Days(
  sessions: FocusSession[],
  now: Date = new Date()
): { dateKey: string; label: string; minutes: number }[] {
  const days: { dateKey: string; label: string; minutes: number }[] = [];
  const map = new Map<string, number>();

  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    const key = toBangkokDateKey(d);
    const label = new Intl.DateTimeFormat('th-TH', {
      timeZone: 'Asia/Bangkok',
      weekday: 'short',
    }).format(d);
    days.push({ dateKey: key, label, minutes: 0 });
    map.set(key, 0);
  }

  for (const s of sessions) {
    const key = toBangkokDateKey(s.completedAt);
    if (map.has(key)) {
      map.set(key, (map.get(key) ?? 0) + (Number.isFinite(s.durationMinutes) ? s.durationMinutes : 0));
    }
  }

  return days.map((d) => ({ ...d, minutes: Math.round(map.get(d.dateKey) ?? 0) }));
}
