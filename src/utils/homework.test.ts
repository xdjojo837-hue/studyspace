import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePersonalProductivity,
  filterAndSortHomework,
  getSubtaskProgress,
  groupFocusBySubject,
  buildBangkokDueTimestampDate,
} from './homework';
import type { FocusSession, HomeworkTask, Subject } from '../types';
import { Timestamp } from 'firebase/firestore';

function makeTask(partial: Partial<HomeworkTask> & { id: string; title: string }): HomeworkTask {
  const now = Timestamp.fromDate(new Date('2026-12-19T05:00:00Z'));
  return {
    ownerId: 'u1',
    category: 'homework',
    priority: 'medium',
    status: 'not_started',
    createdAt: now,
    updatedAt: now,
    ...partial,
  };
}

test('getSubtaskProgress calculates completion percent accurately', () => {
  assert.deepEqual(getSubtaskProgress([]), { done: 0, total: 0, percent: 0 });
  assert.deepEqual(
    getSubtaskProgress([
      { id: '1', title: 'ค้นคว้า', completed: true },
      { id: '2', title: 'ร่างบทนำ', completed: true },
      { id: '3', title: 'ตรวจทาน', completed: false },
      { id: '4', title: 'ส่งงาน', completed: false },
    ]),
    { done: 2, total: 4, percent: 50 }
  );
});

test('filterAndSortHomework handles today, overdue, completed, search, and priority sort', () => {
  const now = new Date('2026-12-19T05:00:00Z'); // 12:00 Asia/Bangkok
  const tasks: HomeworkTask[] = [
    makeTask({
      id: 't1',
      title: 'แบบฝึกหัดแคลคูลัส',
      subjectId: 'math',
      priority: 'low',
      status: 'not_started',
      dueAt: Timestamp.fromDate(new Date('2026-12-19T10:00:00Z')), // today 17:00 BKK
    }),
    makeTask({
      id: 't2',
      title: 'รายงานชีววิทยา',
      subjectId: 'bio',
      priority: 'high',
      status: 'in_progress',
      dueAt: Timestamp.fromDate(new Date('2026-12-18T10:00:00Z')), // overdue
    }),
    makeTask({
      id: 't3',
      title: 'อ่านบทที่ 3 เคมี',
      subjectId: 'chem',
      priority: 'medium',
      status: 'completed',
      dueAt: Timestamp.fromDate(new Date('2026-12-18T10:00:00Z')),
      completedAt: Timestamp.fromDate(new Date('2026-12-18T08:00:00Z')),
    }),
    makeTask({
      id: 't4',
      title: 'โปรเจกต์ฟิสิกส์',
      subjectId: 'phys',
      priority: 'high',
      status: 'not_started',
      dueAt: Timestamp.fromDate(new Date('2026-12-22T10:00:00Z')), // upcoming
    }),
  ];

  assert.deepEqual(filterAndSortHomework(tasks, { view: 'today', now }).map((t) => t.id), ['t1']);
  assert.deepEqual(filterAndSortHomework(tasks, { view: 'overdue', now }).map((t) => t.id), ['t2']);
  assert.deepEqual(filterAndSortHomework(tasks, { view: 'completed', now }).map((t) => t.id), ['t3']);
  assert.deepEqual(filterAndSortHomework(tasks, { view: 'upcoming', now }).map((t) => t.id), ['t1', 't4']);
  assert.deepEqual(filterAndSortHomework(tasks, { search: 'ชีววิทยา', now }).map((t) => t.id), ['t2']);
  assert.deepEqual(
    filterAndSortHomework(tasks, { view: 'all', sortBy: 'priority', now }).slice(0, 2).map((t) => t.id),
    ['t2', 't4']
  );
});

test('calculatePersonalProductivity computes real completion and focus minutes', () => {
  const now = new Date('2026-12-19T05:00:00Z');
  const tasks: HomeworkTask[] = [
    makeTask({
      id: 't1',
      title: 'ส่งตรงเวลา',
      status: 'completed',
      dueAt: Timestamp.fromDate(new Date('2026-12-18T10:00:00Z')),
      completedAt: Timestamp.fromDate(new Date('2026-12-18T08:00:00Z')),
    }),
    makeTask({
      id: 't2',
      title: 'เลยกำหนด',
      status: 'not_started',
      dueAt: Timestamp.fromDate(new Date('2026-12-17T10:00:00Z')),
    }),
  ];
  const sessions: FocusSession[] = [
    {
      id: 'f1',
      uid: 'u1',
      mode: '25_5',
      durationMinutes: 25,
      subjectId: 'math',
      completedAt: Timestamp.fromDate(new Date('2026-12-19T02:00:00Z')),
      createdAt: Timestamp.fromDate(new Date('2026-12-19T02:00:00Z')),
    },
    {
      id: 'f2',
      uid: 'u1',
      mode: '50_10',
      durationMinutes: 50,
      subjectId: 'bio',
      completedAt: Timestamp.fromDate(new Date('2026-12-16T02:00:00Z')),
      createdAt: Timestamp.fromDate(new Date('2026-12-16T02:00:00Z')),
    },
  ];
  const stats = calculatePersonalProductivity(tasks, sessions, 'week', now);
  assert.equal(stats.total, 2);
  assert.equal(stats.completed, 1);
  assert.equal(stats.overdue, 1);
  assert.equal(stats.onTimeRate, 100);
  assert.equal(stats.focusMinutes, 75);
  assert.equal(stats.focusSessionsCount, 2);

  const subjects: Subject[] = [
    {
      id: 'math',
      ownerId: 'u1',
      name: 'คณิตศาสตร์',
      color: '#8B6B52',
      icon: 'calculator',
      createdAt: Timestamp.fromDate(now),
      updatedAt: Timestamp.fromDate(now),
    },
  ];
  const grouped = groupFocusBySubject(sessions, subjects);
  assert.equal(grouped[0].name, 'ทั่วไป');
  assert.equal(grouped[1].name, 'คณิตศาสตร์');
});

test('buildBangkokDueTimestampDate converts local Bangkok date/time without UTC shift', () => {
  const d = buildBangkokDueTimestampDate('2026-12-19', '23:30');
  assert.ok(d);
  assert.equal(d.toISOString(), '2026-12-19T16:30:00.000Z');
  assert.equal(buildBangkokDueTimestampDate('invalid'), null);
});
