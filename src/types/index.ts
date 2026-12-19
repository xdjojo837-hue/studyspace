import type { Timestamp } from 'firebase/firestore';

export type ClassroomRole = 'owner' | 'admin' | 'member' | 'teacher' | 'student';
export type ClassroomStatus = 'active' | 'archived';
export type AssignmentPriority = 'low' | 'medium' | 'high';
export type HomeworkStatus = 'not_started' | 'in_progress' | 'completed';
export type HomeworkCategory =
  | 'homework'
  | 'report'
  | 'exercise'
  | 'reading'
  | 'project'
  | 'exam'
  | 'other';
export type SubmissionStatus = 'not_started' | 'in_progress' | 'submitted' | 'reviewed' | 'late';
export type MaterialCategory = 'document' | 'lecture' | 'worksheet' | 'reference' | 'video';
export type CalendarEventType = 'deadline' | 'exam' | 'event' | 'study';
export type FocusMode = '25_5' | '50_10' | 'custom';
export type NotificationType =
  | 'assignment'
  | 'announcement'
  | 'deadline'
  | 'review'
  | 'feedback'
  | 'invitation'
  | 'comment'
  | 'group';

export type MainNavRoute =
  | 'home'
  | 'tasks'
  | 'calendar'
  | 'subjects'
  | 'timetable'
  | 'notes'
  | 'focus'
  | 'groups'
  | 'analytics'
  | 'settings'
  | 'join'
  | 'classroom';

export type ClassroomTab =
  | 'overview'
  | 'sharedTasks'
  | 'announcements'
  | 'members'
  | 'materials'
  | 'calendar'
  | 'settings'
  | 'assignments';

export interface DriveAttachment {
  name: string;
  url: string;
  driveFileId?: string;
  mimeType?: string;
}

export interface SubtaskItem {
  id: string;
  title: string;
  completed: boolean;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  defaultRole: 'student' | 'teacher';
  browserNotifications?: boolean;
  reminderLeadMinutes?: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Subject {
  id: string;
  ownerId: string;
  name: string;
  color: string;
  icon: string;
  description?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface HomeworkTask {
  id: string;
  ownerId: string;
  title: string;
  description?: string;
  subjectId?: string;
  subjectName?: string;
  category: HomeworkCategory;
  dueAt?: Timestamp;
  dueTime?: string; // HH:mm
  priority: AssignmentPriority;
  status: HomeworkStatus;
  estimatedMinutes?: number;
  notes?: string;
  driveLinks?: DriveAttachment[];
  subtasks?: SubtaskItem[];
  completedAt?: Timestamp;
  sharedToClassroomId?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PersonalEvent {
  id: string;
  ownerId: string;
  title: string;
  description?: string;
  type: CalendarEventType;
  subjectId?: string;
  subjectName?: string;
  startAt: Timestamp;
  endAt?: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface UserMembership {
  classroomId: string;
  classroomName: string;
  subject?: string;
  teacherName?: string;
  gradeLevel?: string;
  roomNumber?: string;
  coverImage?: string;
  role: ClassroomRole;
  joinedAt: Timestamp;
}

export interface Classroom {
  id: string;
  name: string;
  description?: string;
  subject: string;
  teacherName: string;
  ownerId: string;
  gradeLevel?: string;
  roomNumber?: string;
  coverImage?: string;
  memberCount: number;
  capacity: number;
  status: ClassroomStatus;
  allowStudentComments?: boolean;
  allowLateSubmission?: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ClassroomMember {
  uid: string;
  displayName: string;
  photoURL?: string;
  role: ClassroomRole;
  membershipStatus: 'active';
  invitationToken?: string;
  joinedAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Invitation {
  token: string;
  code: string;
  classroomId: string;
  classroomName: string;
  subject?: string;
  teacherName?: string;
  gradeLevel?: string;
  roomNumber?: string;
  createdBy: string;
  roleToGrant: 'member' | 'student';
  status: 'active' | 'revoked';
  expiresAt: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface InviteCodeLookup {
  code: string;
  classroomId: string;
  invitationToken: string;
  classroomName: string;
  subject?: string;
  teacherName?: string;
  gradeLevel?: string;
  roomNumber?: string;
  roleToGrant: 'member' | 'student';
  status: 'active' | 'revoked';
  createdBy: string;
  expiresAt: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SharedGroupTask {
  id: string;
  classroomId: string;
  createdBy: string;
  createdByName: string;
  title: string;
  description?: string;
  subjectName?: string;
  category: HomeworkCategory;
  dueAt?: Timestamp;
  priority: AssignmentPriority;
  status: HomeworkStatus;
  assigneeIds?: string[];
  completedByIds?: string[];
  driveLinks?: DriveAttachment[];
  sourceTaskId?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SharedTaskComment {
  id: string;
  classroomId: string;
  taskId: string;
  authorId: string;
  authorName: string;
  content: string;
  replyToId?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Announcement {
  id: string;
  classroomId: string;
  title: string;
  content: string;
  authorId: string;
  authorName: string;
  pinned: boolean;
  archived: boolean;
  attachments?: DriveAttachment[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface AnnouncementComment {
  id: string;
  classroomId: string;
  announcementId: string;
  authorId: string;
  authorName: string;
  authorRole?: ClassroomRole;
  content: string;
  replyToId?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Assignment {
  id: string;
  classroomId: string;
  title: string;
  description?: string;
  subject: string;
  teacherId: string;
  teacherName: string;
  dueAt: Timestamp;
  priority: AssignmentPriority;
  allowResubmit?: boolean;
  maxScore?: number;
  targetStudentIds?: string[];
  attachments?: DriveAttachment[];
  status: 'active' | 'archived';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Submission {
  uid: string;
  classroomId: string;
  assignmentId: string;
  studentName: string;
  status: SubmissionStatus;
  note?: string;
  attachments?: DriveAttachment[];
  isLate?: boolean;
  feedback?: string;
  score?: number;
  reviewedBy?: string;
  submittedAt?: Timestamp;
  reviewedAt?: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Material {
  id: string;
  classroomId: string;
  title: string;
  description?: string;
  category: MaterialCategory;
  driveFileId?: string;
  fileName?: string;
  mimeType?: string;
  webViewLink: string;
  addedBy: string;
  addedByName: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CalendarEvent {
  id: string;
  classroomId: string;
  title: string;
  description?: string;
  type: CalendarEventType;
  subject?: string;
  startAt: Timestamp;
  endAt?: Timestamp;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PersonalTask {
  id: string;
  uid: string;
  title: string;
  subject?: string;
  classroomId?: string;
  dueAt?: Timestamp;
  completed: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface StudyNote {
  id: string;
  uid: string;
  title: string;
  content: string;
  subject?: string;
  subjectId?: string;
  linkedTaskId?: string;
  linkedTaskTitle?: string;
  externalLinks?: DriveAttachment[];
  classroomId?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface FocusSession {
  id: string;
  uid: string;
  mode: FocusMode;
  durationMinutes: number;
  subject?: string;
  subjectId?: string;
  linkedTaskId?: string;
  classroomId?: string;
  taskTitle?: string;
  completedAt: Timestamp;
  createdAt: Timestamp;
}

export interface NotificationItem {
  id: string;
  uid: string;
  type: NotificationType;
  title: string;
  message?: string;
  classroomId?: string;
  itemId?: string;
  read: boolean;
  createdAt: Timestamp;
}

export interface TimetableSlot {
  id: string;
  uid: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  subject: string;
  subjectId?: string;
  color?: string;
  room?: string;
  teacherName?: string;
  classroomId?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface JoinIntent {
  classroomId?: string;
  invitationToken?: string;
  inviteCode?: string;
}

export const ROLE_LABELS_TH: Record<ClassroomRole, string> = {
  owner: 'เจ้าของกลุ่ม',
  admin: 'ผู้ดูแลกลุ่ม',
  member: 'สมาชิก',
  teacher: 'ผู้ดูแลกลุ่ม',
  student: 'สมาชิก',
};

export const HOMEWORK_STATUS_LABELS_TH: Record<HomeworkStatus, string> = {
  not_started: 'ยังไม่เริ่ม',
  in_progress: 'กำลังทำ',
  completed: 'เสร็จแล้ว',
};

export const HOMEWORK_CATEGORY_LABELS_TH: Record<HomeworkCategory, string> = {
  homework: 'การบ้าน',
  report: 'รายงาน',
  exercise: 'แบบฝึกหัด',
  reading: 'อ่านหนังสือ',
  project: 'โปรเจกต์',
  exam: 'สอบ',
  other: 'อื่น ๆ',
};

export const SUBMISSION_STATUS_LABELS_TH: Record<SubmissionStatus, string> = {
  not_started: 'ยังไม่เริ่ม',
  in_progress: 'กำลังทำ',
  submitted: 'เสร็จแล้ว',
  reviewed: 'เรียบร้อย',
  late: 'เลยกำหนด',
};

export const MATERIAL_CATEGORY_LABELS_TH: Record<MaterialCategory, string> = {
  document: 'เอกสารประกอบ',
  lecture: 'สรุปเนื้อหา',
  worksheet: 'ใบงาน',
  reference: 'แหล่งอ้างอิง',
  video: 'วิดีโอและลิงก์',
};

export const PRIORITY_LABELS_TH: Record<AssignmentPriority, string> = {
  low: 'ต่ำ',
  medium: 'ปานกลาง',
  high: 'สูง',
};

export const EVENT_TYPE_LABELS_TH: Record<CalendarEventType, string> = {
  deadline: 'กำหนดส่งการบ้าน',
  exam: 'สอบ',
  event: 'กิจกรรม',
  study: 'ช่วงอ่านหนังสือ',
};

export const SUBJECT_COLORS = [
  { name: 'น้ำตาลกาแฟ', value: '#8B6B52' },
  { name: 'คาราเมล', value: '#B18B6A' },
  { name: 'เขียวเสจ', value: '#5B7C65' },
  { name: 'ฟ้าหม่น', value: '#5B768B' },
  { name: 'อำพันอุ่น', value: '#A27136' },
  { name: 'กุหลาบหม่น', value: '#9B5A5A' },
  { name: 'ม่วงหม่น', value: '#7A6885' },
  { name: 'เทาหิน', value: '#6A655E' },
];

export const SUBJECT_ICONS = [
  'book',
  'calculator',
  'flask',
  'globe',
  'code',
  'pen',
  'atom',
  'music',
] as const;

export const THAI_DAY_NAMES = [
  'อาทิตย์',
  'จันทร์',
  'อังคาร',
  'พุธ',
  'พฤหัสบดี',
  'ศุกร์',
  'เสาร์',
];

export const THAI_SHORT_DAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
