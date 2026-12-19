import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInvitationLink,
  canJoinCapacity,
  generateInvitationToken,
  generateInviteCode,
  getInvitationState,
  getRemainingSeats,
  parseJoinInput,
} from './invitations';
import {
  extractDriveFileId,
  isSafeHttpUrl,
  parseDocumentUrl,
  toDriveAttachment,
} from './drive';
import {
  calculateElapsedMinutes,
  calculateRemainingSeconds,
  formatTimerClock,
} from './focusTimer';
import {
  formatThaiDate,
  isOverdue,
  parseBangkokDateTimeLocal,
  toBangkokDateKey,
} from './thaiDate';
import {
  calculateClassroomAnalytics,
  calculateStudentStats,
  computeEffectiveStatus,
} from './analytics';
import type { Assignment, FocusSession, Submission } from '../types';

test('invitation tokens and codes are unique and meet length/character rules', () => {
  const t1 = generateInvitationToken();
  const t2 = generateInvitationToken();
  assert.equal(t1.length, 32);
  assert.notEqual(t1, t2);
  assert.match(t1, /^[a-zA-Z0-9_-]{32}$/);

  const c1 = generateInviteCode();
  const c2 = generateInviteCode();
  assert.equal(c1.length, 8);
  assert.match(c1, /^[A-Z0-9]{8}$/);
  assert.notEqual(c1, c2);
});

test('buildInvitationLink and parseJoinInput handle links and manual codes', () => {
  const token = 'AbCdEfGhIjKlMnOpQrStUvWxYz123456';
  const link = buildInvitationLink('https://studyspace.example.com/', 'class_123', token);
  assert.equal(link, `https://studyspace.example.com/join?class=class_123&invite=${token}`);

  const parsedLink = parseJoinInput(link);
  assert.deepEqual(parsedLink, { classroomId: 'class_123', invitationToken: token });

  const parsedCode = parseJoinInput('  k7p9-m2xq  ');
  assert.deepEqual(parsedCode, { inviteCode: 'K7P9M2XQ' });

  assert.equal(parseJoinInput('javascript:alert(1)'), null);
  assert.equal(parseJoinInput('ab'), null);
});

test('invitation state and capacity enforcement reject full, revoked, and expired invites', () => {
  const now = new Date('2026-12-19T12:00:00Z');
  assert.equal(getInvitationState('active', new Date('2026-12-20T12:00:00Z'), now), 'active');
  assert.equal(getInvitationState('revoked', new Date('2026-12-20T12:00:00Z'), now), 'revoked');
  assert.equal(getInvitationState('active', new Date('2026-12-18T12:00:00Z'), now), 'expired');

  assert.equal(getRemainingSeats(49, 50), 1);
  assert.equal(canJoinCapacity(49, 50), true);
  assert.equal(getRemainingSeats(50, 50), 0);
  assert.equal(canJoinCapacity(50, 50), false);
  assert.equal(canJoinCapacity(50, 100), false);
});

test('drive URL validation blocks unsafe schemes and extracts Drive IDs', () => {
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHttpUrl('https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQr/edit'), true);

  assert.equal(
    extractDriveFileId('https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQr/edit'),
    '1AbCdEfGhIjKlMnOpQr'
  );
  const parsed = parseDocumentUrl('https://docs.google.com/spreadsheets/d/1XyZ9876543210abcdef/edit');
  assert.equal(parsed?.mimeType, 'application/vnd.google-apps.spreadsheet');
  assert.equal(toDriveAttachment('javascript:void(0)'), null);
});

test('Thai Bangkok timezone formatting avoids UTC day drift', () => {
  // 2026-12-19 18:00 UTC is 2026-12-20 01:00 Asia/Bangkok (+07:00)
  const utcEvening = new Date('2026-12-19T18:00:00Z');
  assert.equal(toBangkokDateKey(utcEvening), '2026-12-20');
  const local = parseBangkokDateTimeLocal('2026-12-20T09:30');
  assert.equal(local.toISOString(), '2026-12-20T02:30:00.000Z');
  assert.ok(formatThaiDate(utcEvening).includes('2569'));
  assert.equal(isOverdue(new Date('2026-12-18T00:00:00Z'), new Date('2026-12-19T00:00:00Z')), true);
});

test('focus timer computes accurate remaining time from timestamps', () => {
  assert.equal(calculateRemainingSeconds(10000 + 90000, 0, 10000 + 15000), 75);
  assert.equal(calculateRemainingSeconds(10000, 0, 50000), 0);
  assert.equal(calculateRemainingSeconds(null, 125, 999999), 125);
  assert.equal(formatTimerClock(1500), '25:00');
  assert.equal(formatTimerClock(65), '01:05');
  assert.equal(calculateElapsedMinutes(1500, 600), 15);
});

test('student and classroom analytics calculate real rates accurately', () => {
  const now = new Date('2026-12-19T12:00:00Z');
  const assignments = [
    { id: 'a1', status: 'active', dueAt: new Date('2026-12-25T12:00:00Z') },
    { id: 'a2', status: 'active', dueAt: new Date('2026-12-10T12:00:00Z') },
  ] as unknown as Assignment[];

  const subs: Record<string, Submission> = {
    a1: {
      uid: 'u1',
      classroomId: 'c1',
      assignmentId: 'a1',
      studentName: 'นักเรียน ก',
      status: 'submitted',
      isLate: false,
    } as unknown as Submission,
  };

  assert.equal(computeEffectiveStatus(assignments[0].dueAt, subs.a1, now), 'submitted');
  assert.equal(computeEffectiveStatus(assignments[1].dueAt, undefined, now), 'late');

  const sessions = [
    { id: 's1', durationMinutes: 25, completedAt: new Date('2026-12-18T10:00:00Z') },
    { id: 's2', durationMinutes: 50, completedAt: new Date('2026-12-01T10:00:00Z') },
  ] as unknown as FocusSession[];

  const stats = calculateStudentStats(assignments, subs, sessions, now);
  assert.equal(stats.total, 2);
  assert.equal(stats.completed, 1);
  assert.equal(stats.overdue, 1);
  assert.equal(stats.onTimeRate, 50);
  assert.equal(stats.weeklyFocusMinutes, 25);

  const classSummary = calculateClassroomAnalytics(assignments, 4, { a1: [subs.a1] });
  assert.equal(classSummary.submittedCount, 1);
  assert.equal(classSummary.missingCount, 7);
  assert.equal(classSummary.submissionRate, 13);
});
