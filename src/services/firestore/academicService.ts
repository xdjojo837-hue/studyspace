import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import type {
  Announcement,
  AnnouncementComment,
  Assignment,
  AssignmentPriority,
  CalendarEvent,
  CalendarEventType,
  ClassroomRole,
  DriveAttachment,
  FocusMode,
  FocusSession,
  Material,
  MaterialCategory,
  PersonalTask,
  StudyNote,
  Submission,
  SubmissionStatus,
  TimetableSlot,
} from '../../types';
import { generateSafeId } from '../../utils/invitations';
import { toJsDate } from '../../utils/thaiDate';

// === Announcements ===
export async function listAnnouncements(classroomId: string): Promise<Announcement[]> {
  const path = `classrooms/${classroomId}/announcements`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Announcement)
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAnnouncement(
  classroomId: string,
  author: { uid: string; displayName: string },
  input: { title: string; content: string; pinned?: boolean; attachments?: DriveAttachment[] }
): Promise<Announcement> {
  const id = generateSafeId('ann');
  const path = `classrooms/${classroomId}/announcements/${id}`;
  try {
    const payload = {
      id,
      classroomId,
      title: input.title.trim().slice(0, 200),
      content: input.content.trim().slice(0, 5000),
      authorId: author.uid,
      authorName: author.displayName.slice(0, 100),
      pinned: Boolean(input.pinned),
      archived: false,
      attachments: (input.attachments ?? []).slice(0, 5),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'classrooms', classroomId, 'announcements', id), payload);
    const snap = await getDoc(doc(db, 'classrooms', classroomId, 'announcements', id));
    return snap.data() as Announcement;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAnnouncement(
  classroomId: string,
  announcementId: string,
  updates: { title?: string; content?: string; pinned?: boolean; archived?: boolean; attachments?: DriveAttachment[] }
): Promise<void> {
  const path = `classrooms/${classroomId}/announcements/${announcementId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.title !== undefined) payload.title = updates.title.trim().slice(0, 200);
    if (updates.content !== undefined) payload.content = updates.content.trim().slice(0, 5000);
    if (typeof updates.pinned === 'boolean') payload.pinned = updates.pinned;
    if (typeof updates.archived === 'boolean') payload.archived = updates.archived;
    if (updates.attachments) payload.attachments = updates.attachments.slice(0, 5);
    await updateDoc(doc(db, 'classrooms', classroomId, 'announcements', announcementId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAnnouncement(classroomId: string, announcementId: string): Promise<void> {
  const path = `classrooms/${classroomId}/announcements/${announcementId}`;
  try {
    await deleteDoc(doc(db, 'classrooms', classroomId, 'announcements', announcementId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// === Comments ===
export async function listComments(classroomId: string, announcementId: string): Promise<AnnouncementComment[]> {
  const path = `classrooms/${classroomId}/announcements/${announcementId}/comments`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AnnouncementComment);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createComment(
  classroomId: string,
  announcementId: string,
  author: { uid: string; displayName: string; role?: ClassroomRole },
  content: string,
  replyToId?: string
): Promise<AnnouncementComment> {
  const id = generateSafeId('cmt');
  const path = `classrooms/${classroomId}/announcements/${announcementId}/comments/${id}`;
  try {
    await setDoc(doc(db, 'classrooms', classroomId, 'announcements', announcementId, 'comments', id), {
      id,
      classroomId,
      announcementId,
      authorId: author.uid,
      authorName: author.displayName.slice(0, 100),
      ...(author.role ? { authorRole: author.role } : {}),
      content: content.trim().slice(0, 2000),
      ...(replyToId ? { replyToId } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(doc(db, 'classrooms', classroomId, 'announcements', announcementId, 'comments', id));
    return snap.data() as AnnouncementComment;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteComment(classroomId: string, announcementId: string, commentId: string): Promise<void> {
  const path = `classrooms/${classroomId}/announcements/${announcementId}/comments/${commentId}`;
  try {
    await deleteDoc(doc(db, 'classrooms', classroomId, 'announcements', announcementId, 'comments', commentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// === Assignments ===
export async function listAssignments(classroomId: string): Promise<Assignment[]> {
  const path = `classrooms/${classroomId}/assignments`;
  try {
    const q = query(collection(db, path), orderBy('dueAt', 'asc'), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Assignment);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAssignment(
  classroomId: string,
  teacher: { uid: string; displayName: string },
  input: {
    title: string;
    description?: string;
    subject: string;
    dueAt: Date;
    priority: AssignmentPriority;
    allowResubmit?: boolean;
    maxScore?: number;
    targetStudentIds?: string[];
    attachments?: DriveAttachment[];
  }
): Promise<Assignment> {
  const id = generateSafeId('asg');
  const path = `classrooms/${classroomId}/assignments/${id}`;
  try {
    await setDoc(doc(db, 'classrooms', classroomId, 'assignments', id), {
      id,
      classroomId,
      title: input.title.trim().slice(0, 200),
      description: (input.description ?? '').trim().slice(0, 5000),
      subject: input.subject.trim().slice(0, 100),
      teacherId: teacher.uid,
      teacherName: teacher.displayName.slice(0, 100),
      dueAt: Timestamp.fromDate(input.dueAt),
      priority: input.priority,
      allowResubmit: input.allowResubmit ?? true,
      ...(typeof input.maxScore === 'number' ? { maxScore: Math.min(1000, Math.max(0, input.maxScore)) } : {}),
      ...(input.targetStudentIds?.length ? { targetStudentIds: input.targetStudentIds.slice(0, 50) } : {}),
      attachments: (input.attachments ?? []).slice(0, 5),
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(doc(db, 'classrooms', classroomId, 'assignments', id));
    return snap.data() as Assignment;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAssignment(
  classroomId: string,
  assignmentId: string,
  updates: Partial<{
    title: string;
    description: string;
    subject: string;
    dueAt: Date;
    priority: AssignmentPriority;
    status: 'active' | 'archived';
    attachments: DriveAttachment[];
  }>
): Promise<void> {
  const path = `classrooms/${classroomId}/assignments/${assignmentId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.title !== undefined) payload.title = updates.title.trim().slice(0, 200);
    if (updates.description !== undefined) payload.description = updates.description.trim().slice(0, 5000);
    if (updates.subject !== undefined) payload.subject = updates.subject.trim().slice(0, 100);
    if (updates.dueAt) payload.dueAt = Timestamp.fromDate(updates.dueAt);
    if (updates.priority) payload.priority = updates.priority;
    if (updates.status) payload.status = updates.status;
    if (updates.attachments) payload.attachments = updates.attachments.slice(0, 5);
    await updateDoc(doc(db, 'classrooms', classroomId, 'assignments', assignmentId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAssignment(classroomId: string, assignmentId: string): Promise<void> {
  const path = `classrooms/${classroomId}/assignments/${assignmentId}`;
  try {
    await deleteDoc(doc(db, 'classrooms', classroomId, 'assignments', assignmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// === Independent Submissions ===
export async function getOwnSubmission(
  classroomId: string,
  assignmentId: string,
  uid: string
): Promise<Submission | null> {
  const path = `classrooms/${classroomId}/assignments/${assignmentId}/submissions/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'classrooms', classroomId, 'assignments', assignmentId, 'submissions', uid));
    return snap.exists() ? (snap.data() as Submission) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listSubmissionsForAssignment(
  classroomId: string,
  assignmentId: string
): Promise<Submission[]> {
  const path = `classrooms/${classroomId}/assignments/${assignmentId}/submissions`;
  try {
    const q = query(collection(db, path), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Submission);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitStudentWork(
  assignment: Assignment,
  student: { uid: string; displayName: string },
  input: { status: 'in_progress' | 'submitted'; note?: string; attachments?: DriveAttachment[] }
): Promise<void> {
  const path = `classrooms/${assignment.classroomId}/assignments/${assignment.id}/submissions/${student.uid}`;
  const ref = doc(db, 'classrooms', assignment.classroomId, 'assignments', assignment.id, 'submissions', student.uid);
  const now = new Date();
  const isLate = input.status === 'submitted' && toJsDate(assignment.dueAt).getTime() < now.getTime();
  const effectiveStatus: SubmissionStatus = isLate ? 'late' : input.status;

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        status: effectiveStatus,
        note: (input.note ?? '').trim().slice(0, 3000),
        attachments: (input.attachments ?? []).slice(0, 5),
        isLate,
        ...(input.status === 'submitted' ? { submittedAt: serverTimestamp() } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: student.uid,
        classroomId: assignment.classroomId,
        assignmentId: assignment.id,
        studentName: student.displayName.slice(0, 100),
        status: effectiveStatus,
        note: (input.note ?? '').trim().slice(0, 3000),
        attachments: (input.attachments ?? []).slice(0, 5),
        isLate,
        ...(input.status === 'submitted' ? { submittedAt: serverTimestamp() } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function reviewStudentSubmission(
  assignment: Assignment,
  student: { uid: string; displayName: string },
  teacherUid: string,
  input: { feedback: string; score?: number }
): Promise<void> {
  const path = `classrooms/${assignment.classroomId}/assignments/${assignment.id}/submissions/${student.uid}`;
  const ref = doc(db, 'classrooms', assignment.classroomId, 'assignments', assignment.id, 'submissions', student.uid);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        status: 'reviewed',
        feedback: input.feedback.trim().slice(0, 2000),
        ...(typeof input.score === 'number' && !Number.isNaN(input.score) ? { score: Math.min(1000, Math.max(0, input.score)) } : {}),
        reviewedBy: teacherUid,
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: student.uid,
        classroomId: assignment.classroomId,
        assignmentId: assignment.id,
        studentName: student.displayName.slice(0, 100),
        status: 'reviewed',
        feedback: input.feedback.trim().slice(0, 2000),
        ...(typeof input.score === 'number' && !Number.isNaN(input.score) ? { score: Math.min(1000, Math.max(0, input.score)) } : {}),
        reviewedBy: teacherUid,
        reviewedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// === Materials ===
export async function listMaterials(classroomId: string): Promise<Material[]> {
  const path = `classrooms/${classroomId}/materials`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Material);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createMaterial(
  classroomId: string,
  user: { uid: string; displayName: string },
  input: {
    title: string;
    description?: string;
    category: MaterialCategory;
    webViewLink: string;
    driveFileId?: string;
    fileName?: string;
    mimeType?: string;
  }
): Promise<Material> {
  const id = generateSafeId('mat');
  const path = `classrooms/${classroomId}/materials/${id}`;
  try {
    await setDoc(doc(db, 'classrooms', classroomId, 'materials', id), {
      id,
      classroomId,
      title: input.title.trim().slice(0, 200),
      description: (input.description ?? '').trim().slice(0, 1500),
      category: input.category,
      webViewLink: input.webViewLink.trim().slice(0, 1000),
      ...(input.driveFileId ? { driveFileId: input.driveFileId.slice(0, 200) } : {}),
      ...(input.fileName ? { fileName: input.fileName.slice(0, 300) } : {}),
      ...(input.mimeType ? { mimeType: input.mimeType.slice(0, 150) } : {}),
      addedBy: user.uid,
      addedByName: user.displayName.slice(0, 100),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(doc(db, 'classrooms', classroomId, 'materials', id));
    return snap.data() as Material;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteMaterial(classroomId: string, materialId: string): Promise<void> {
  const path = `classrooms/${classroomId}/materials/${materialId}`;
  try {
    await deleteDoc(doc(db, 'classrooms', classroomId, 'materials', materialId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// === Classroom Calendar Events ===
export async function listClassroomEvents(classroomId: string): Promise<CalendarEvent[]> {
  const path = `classrooms/${classroomId}/events`;
  try {
    const q = query(collection(db, path), orderBy('startAt', 'asc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CalendarEvent);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createClassroomEvent(
  classroomId: string,
  uid: string,
  input: {
    title: string;
    description?: string;
    type: CalendarEventType;
    subject?: string;
    startAt: Date;
    endAt?: Date;
  }
): Promise<CalendarEvent> {
  const id = generateSafeId('evt');
  const path = `classrooms/${classroomId}/events/${id}`;
  try {
    await setDoc(doc(db, 'classrooms', classroomId, 'events', id), {
      id,
      classroomId,
      title: input.title.trim().slice(0, 200),
      description: (input.description ?? '').trim().slice(0, 2000),
      type: input.type,
      ...(input.subject ? { subject: input.subject.trim().slice(0, 100) } : {}),
      startAt: Timestamp.fromDate(input.startAt),
      ...(input.endAt ? { endAt: Timestamp.fromDate(input.endAt) } : {}),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(doc(db, 'classrooms', classroomId, 'events', id));
    return snap.data() as CalendarEvent;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteClassroomEvent(classroomId: string, eventId: string): Promise<void> {
  const path = `classrooms/${classroomId}/events/${eventId}`;
  try {
    await deleteDoc(doc(db, 'classrooms', classroomId, 'events', eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// === Personal Tasks ===
export async function listPersonalTasks(uid: string): Promise<PersonalTask[]> {
  const path = `users/${uid}/personalTasks`;
  try {
    const q = query(collection(db, path), where('uid', '==', uid), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PersonalTask);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createPersonalTask(
  uid: string,
  input: { title: string; subject?: string; classroomId?: string; dueAt?: Date }
): Promise<PersonalTask> {
  const id = generateSafeId('tsk');
  const path = `users/${uid}/personalTasks/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'personalTasks', id), {
      id,
      uid,
      title: input.title.trim().slice(0, 200),
      ...(input.subject ? { subject: input.subject.trim().slice(0, 100) } : {}),
      ...(input.classroomId ? { classroomId: input.classroomId } : {}),
      ...(input.dueAt ? { dueAt: Timestamp.fromDate(input.dueAt) } : {}),
      completed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(doc(db, 'users', uid, 'personalTasks', id));
    return snap.data() as PersonalTask;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function togglePersonalTask(uid: string, taskId: string, completed: boolean): Promise<void> {
  const path = `users/${uid}/personalTasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'personalTasks', taskId), {
      completed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePersonalTask(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/personalTasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'personalTasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// === Study Notes ===
export async function listNotes(uid: string): Promise<StudyNote[]> {
  const path = `users/${uid}/notes`;
  try {
    const q = query(collection(db, path), where('uid', '==', uid), orderBy('updatedAt', 'desc'), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as StudyNote);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveNote(
  uid: string,
  input: {
    id?: string;
    title: string;
    content: string;
    subject?: string;
    subjectId?: string;
    linkedTaskId?: string;
    linkedTaskTitle?: string;
    externalLinks?: DriveAttachment[];
    classroomId?: string;
  }
): Promise<StudyNote> {
  const id = input.id || generateSafeId('nte');
  const path = `users/${uid}/notes/${id}`;
  const ref = doc(db, 'users', uid, 'notes', id);
  try {
    const common = {
      title: input.title.trim().slice(0, 200),
      content: input.content.slice(0, 20000),
      subject: (input.subject ?? '').trim().slice(0, 100),
      subjectId: input.subjectId ?? '',
      linkedTaskId: input.linkedTaskId ?? '',
      linkedTaskTitle: (input.linkedTaskTitle ?? '').trim().slice(0, 200),
      externalLinks: (input.externalLinks ?? []).slice(0, 8),
      classroomId: input.classroomId ?? '',
      updatedAt: serverTimestamp(),
    };
    if (input.id) {
      await updateDoc(ref, common);
    } else {
      await setDoc(ref, {
        id,
        uid,
        ...common,
        createdAt: serverTimestamp(),
      });
    }
    const snap = await getDoc(ref);
    return snap.data() as StudyNote;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteNote(uid: string, noteId: string): Promise<void> {
  const path = `users/${uid}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// === Focus Sessions ===
export async function listFocusSessions(uid: string): Promise<FocusSession[]> {
  const path = `users/${uid}/focusSessions`;
  try {
    const q = query(collection(db, path), where('uid', '==', uid), orderBy('completedAt', 'desc'), limit(120));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as FocusSession);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function recordFocusSession(
  uid: string,
  input: {
    mode: FocusMode;
    durationMinutes: number;
    subject?: string;
    subjectId?: string;
    linkedTaskId?: string;
    classroomId?: string;
    taskTitle?: string;
  }
): Promise<FocusSession> {
  const id = generateSafeId('fcs');
  const path = `users/${uid}/focusSessions/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'focusSessions', id), {
      id,
      uid,
      mode: input.mode,
      durationMinutes: Math.min(480, Math.max(1, Math.round(input.durationMinutes))),
      ...(input.subject ? { subject: input.subject.trim().slice(0, 100) } : {}),
      ...(input.subjectId ? { subjectId: input.subjectId } : {}),
      ...(input.linkedTaskId ? { linkedTaskId: input.linkedTaskId } : {}),
      ...(input.classroomId ? { classroomId: input.classroomId } : {}),
      ...(input.taskTitle ? { taskTitle: input.taskTitle.trim().slice(0, 200) } : {}),
      completedAt: Timestamp.now(),
      createdAt: serverTimestamp(),
    });
    const snap = await getDoc(doc(db, 'users', uid, 'focusSessions', id));
    return snap.data() as FocusSession;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// === Timetable ===
export async function listTimetableSlots(uid: string): Promise<TimetableSlot[]> {
  const path = `users/${uid}/timetable`;
  try {
    const q = query(collection(db, path), where('uid', '==', uid), limit(70));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as TimetableSlot)
      .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveTimetableSlot(
  uid: string,
  input: {
    id?: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    subject: string;
    subjectId?: string;
    color?: string;
    room?: string;
    teacherName?: string;
    classroomId?: string;
  }
): Promise<TimetableSlot> {
  const id = input.id || generateSafeId('tt');
  const path = `users/${uid}/timetable/${id}`;
  const ref = doc(db, 'users', uid, 'timetable', id);
  try {
    const common = {
      dayOfWeek: input.dayOfWeek,
      startTime: input.startTime,
      endTime: input.endTime,
      subject: input.subject.trim().slice(0, 120),
      subjectId: input.subjectId ?? '',
      color: (input.color ?? '').slice(0, 20),
      room: (input.room ?? '').trim().slice(0, 60),
      teacherName: (input.teacherName ?? '').trim().slice(0, 100),
      classroomId: input.classroomId ?? '',
      updatedAt: serverTimestamp(),
    };
    if (input.id) {
      await updateDoc(ref, common);
    } else {
      await setDoc(ref, {
        id,
        uid,
        ...common,
        createdAt: serverTimestamp(),
      });
    }
    const snap = await getDoc(ref);
    return snap.data() as TimetableSlot;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTimetableSlot(uid: string, slotId: string): Promise<void> {
  const path = `users/${uid}/timetable/${slotId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'timetable', slotId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
