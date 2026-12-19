import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import type {
  AssignmentPriority,
  CalendarEventType,
  DriveAttachment,
  HomeworkCategory,
  HomeworkStatus,
  HomeworkTask,
  PersonalEvent,
  SharedGroupTask,
  SharedTaskComment,
  Subject,
  SubtaskItem,
} from '../../types';
import { generateSafeId } from '../../utils/invitations';

// === Subjects (Personal: ownerId == uid) ===
export async function listSubjects(uid: string): Promise<Subject[]> {
  const path = `users/${uid}/subjects`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Subject)
      .sort((a, b) => a.name.localeCompare(b.name, 'th'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveSubject(
  uid: string,
  input: {
    id?: string;
    name: string;
    color: string;
    icon: string;
    description?: string;
  }
): Promise<Subject> {
  const id = input.id || generateSafeId('sbj');
  const path = `users/${uid}/subjects/${id}`;
  const ref = doc(db, 'users', uid, 'subjects', id);
  try {
    if (input.id) {
      await updateDoc(ref, {
        name: input.name.trim().slice(0, 100),
        color: input.color.slice(0, 20),
        icon: input.icon.slice(0, 40),
        description: (input.description ?? '').trim().slice(0, 500),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        ownerId: uid,
        name: input.name.trim().slice(0, 100),
        color: input.color.slice(0, 20),
        icon: input.icon.slice(0, 40),
        description: (input.description ?? '').trim().slice(0, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const snap = await getDoc(ref);
    return snap.data() as Subject;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Deletes a subject safely without deleting any homework task.
 * Tasks referencing this subject are either reassigned to another subject or unlinked.
 */
export async function deleteSubjectSafely(
  uid: string,
  subjectId: string,
  tasks: HomeworkTask[],
  reassignTo?: { id: string; name: string } | null
): Promise<void> {
  const path = `users/${uid}/subjects/${subjectId}`;
  try {
    const affected = tasks.filter((t) => t.subjectId === subjectId);
    const batch = writeBatch(db);
    for (const t of affected) {
      const taskRef = doc(db, 'users', uid, 'tasks', t.id);
      if (reassignTo) {
        batch.update(taskRef, {
          subjectId: reassignTo.id,
          subjectName: reassignTo.name.slice(0, 100),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(taskRef, {
          subjectId: '',
          subjectName: '',
          updatedAt: serverTimestamp(),
        });
      }
    }
    batch.delete(doc(db, 'users', uid, 'subjects', subjectId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// === Personal Homework Tasks (ownerId == uid) ===
export interface HomeworkTaskInput {
  title: string;
  description?: string;
  subjectId?: string;
  subjectName?: string;
  category?: HomeworkCategory;
  dueAt?: Date | null;
  dueTime?: string;
  priority?: AssignmentPriority;
  status?: HomeworkStatus;
  estimatedMinutes?: number | null;
  notes?: string;
  driveLinks?: DriveAttachment[];
  subtasks?: SubtaskItem[];
}

export async function listHomeworkTasks(uid: string): Promise<HomeworkTask[]> {
  const path = `users/${uid}/tasks`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(250));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as HomeworkTask);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createHomeworkTask(uid: string, input: HomeworkTaskInput): Promise<HomeworkTask> {
  const id = generateSafeId('hw');
  const path = `users/${uid}/tasks/${id}`;
  const ref = doc(db, 'users', uid, 'tasks', id);
  const status: HomeworkStatus = input.status ?? 'not_started';
  try {
    const payload: Record<string, unknown> = {
      id,
      ownerId: uid,
      title: input.title.trim().slice(0, 200),
      description: (input.description ?? '').trim().slice(0, 5000),
      subjectId: input.subjectId ?? '',
      subjectName: (input.subjectName ?? '').trim().slice(0, 100),
      category: input.category ?? 'homework',
      priority: input.priority ?? 'medium',
      status,
      notes: (input.notes ?? '').slice(0, 10000),
      driveLinks: (input.driveLinks ?? []).slice(0, 8),
      subtasks: (input.subtasks ?? []).slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.dueAt) {
      payload.dueAt = Timestamp.fromDate(input.dueAt);
    }
    if (input.dueTime) {
      payload.dueTime = input.dueTime.slice(0, 10);
    }
    if (typeof input.estimatedMinutes === 'number' && input.estimatedMinutes > 0) {
      payload.estimatedMinutes = Math.min(1440, Math.round(input.estimatedMinutes));
    }
    if (status === 'completed') {
      payload.completedAt = Timestamp.now();
    }
    await setDoc(ref, payload);
    const snap = await getDoc(ref);
    return snap.data() as HomeworkTask;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateHomeworkTask(
  uid: string,
  taskId: string,
  updates: Partial<HomeworkTaskInput> & { sharedToClassroomId?: string }
): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  const ref = doc(db, 'users', uid, 'tasks', taskId);
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.title !== undefined) payload.title = updates.title.trim().slice(0, 200);
    if (updates.description !== undefined) payload.description = updates.description.trim().slice(0, 5000);
    if (updates.subjectId !== undefined) payload.subjectId = updates.subjectId;
    if (updates.subjectName !== undefined) payload.subjectName = updates.subjectName.trim().slice(0, 100);
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.priority !== undefined) payload.priority = updates.priority;
    if (updates.dueTime !== undefined) payload.dueTime = updates.dueTime.slice(0, 10);
    if (updates.notes !== undefined) payload.notes = updates.notes.slice(0, 10000);
    if (updates.driveLinks !== undefined) payload.driveLinks = updates.driveLinks.slice(0, 8);
    if (updates.subtasks !== undefined) payload.subtasks = updates.subtasks.slice(0, 40);
    if (updates.sharedToClassroomId !== undefined) payload.sharedToClassroomId = updates.sharedToClassroomId;
    if (updates.dueAt !== undefined) {
      payload.dueAt = updates.dueAt ? Timestamp.fromDate(updates.dueAt) : deleteField();
    }
    if (updates.estimatedMinutes !== undefined) {
      payload.estimatedMinutes =
        typeof updates.estimatedMinutes === 'number' && updates.estimatedMinutes > 0
          ? Math.min(1440, Math.round(updates.estimatedMinutes))
          : 0;
    }
    if (updates.status !== undefined) {
      payload.status = updates.status;
      payload.completedAt = updates.status === 'completed' ? Timestamp.now() : deleteField();
    }
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleHomeworkComplete(
  uid: string,
  taskId: string,
  completed: boolean
): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      status: completed ? 'completed' : 'not_started',
      completedAt: completed ? Timestamp.now() : deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function duplicateHomeworkTask(uid: string, source: HomeworkTask): Promise<HomeworkTask> {
  return createHomeworkTask(uid, {
    title: `${source.title} (สำเนา)`.slice(0, 200),
    description: source.description,
    subjectId: source.subjectId,
    subjectName: source.subjectName,
    category: source.category,
    dueAt: source.dueAt ? source.dueAt.toDate() : null,
    dueTime: source.dueTime,
    priority: source.priority,
    status: 'not_started',
    estimatedMinutes: source.estimatedMinutes,
    notes: source.notes,
    driveLinks: source.driveLinks,
    subtasks: (source.subtasks ?? []).map((s) => ({
      ...s,
      id: generateSafeId('sub'),
      completed: false,
    })),
  });
}

export async function deleteHomeworkTask(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// === Personal Calendar Events (ownerId == uid) ===
export async function listPersonalEvents(uid: string): Promise<PersonalEvent[]> {
  const path = `users/${uid}/events`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as PersonalEvent)
      .sort((a, b) => a.startAt.toMillis() - b.startAt.toMillis());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function savePersonalEvent(
  uid: string,
  input: {
    id?: string;
    title: string;
    description?: string;
    type: CalendarEventType;
    subjectId?: string;
    subjectName?: string;
    startAt: Date;
    endAt?: Date | null;
  }
): Promise<PersonalEvent> {
  const id = input.id || generateSafeId('pevt');
  const path = `users/${uid}/events/${id}`;
  const ref = doc(db, 'users', uid, 'events', id);
  try {
    const payload: Record<string, unknown> = {
      id,
      ownerId: uid,
      title: input.title.trim().slice(0, 200),
      description: (input.description ?? '').trim().slice(0, 2000),
      type: input.type,
      subjectId: input.subjectId ?? '',
      subjectName: (input.subjectName ?? '').trim().slice(0, 100),
      startAt: Timestamp.fromDate(input.startAt),
      updatedAt: serverTimestamp(),
    };
    if (input.id) {
      delete payload.id;
      delete payload.ownerId;
      payload.endAt = input.endAt ? Timestamp.fromDate(input.endAt) : deleteField();
      await updateDoc(ref, payload);
    } else {
      if (input.endAt) {
        payload.endAt = Timestamp.fromDate(input.endAt);
      }
      payload.createdAt = serverTimestamp();
      await setDoc(ref, payload);
    }
    const snap = await getDoc(ref);
    return snap.data() as PersonalEvent;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePersonalEvent(uid: string, eventId: string): Promise<void> {
  const path = `users/${uid}/events/${eventId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'events', eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// === Shared Group Tasks & Realtime Comments ===
export function subscribeSharedTasks(
  classroomId: string,
  onData: (tasks: SharedGroupTask[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `classrooms/${classroomId}/sharedTasks`;
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as SharedGroupTask)),
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function createSharedGroupTask(
  classroomId: string,
  author: { uid: string; displayName: string },
  input: {
    title: string;
    description?: string;
    subjectName?: string;
    category?: HomeworkCategory;
    dueAt?: Date | null;
    priority?: AssignmentPriority;
    assigneeIds?: string[];
    driveLinks?: DriveAttachment[];
    sourceTaskId?: string;
  }
): Promise<SharedGroupTask> {
  const id = generateSafeId('shw');
  const path = `classrooms/${classroomId}/sharedTasks/${id}`;
  const ref = doc(db, 'classrooms', classroomId, 'sharedTasks', id);
  try {
    const payload: Record<string, unknown> = {
      id,
      classroomId,
      createdBy: author.uid,
      createdByName: author.displayName.slice(0, 100),
      title: input.title.trim().slice(0, 200),
      description: (input.description ?? '').trim().slice(0, 5000),
      subjectName: (input.subjectName ?? '').trim().slice(0, 100),
      category: input.category ?? 'homework',
      priority: input.priority ?? 'medium',
      status: 'not_started',
      assigneeIds: (input.assigneeIds ?? []).slice(0, 50),
      completedByIds: [],
      driveLinks: (input.driveLinks ?? []).slice(0, 6),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.dueAt) payload.dueAt = Timestamp.fromDate(input.dueAt);
    if (input.sourceTaskId) payload.sourceTaskId = input.sourceTaskId;
    await setDoc(ref, payload);
    const snap = await getDoc(ref);
    return snap.data() as SharedGroupTask;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Shares safe fields of a personal HomeworkTask into a peer group without copying private notes.
 */
export async function shareTaskToGroup(
  uid: string,
  displayName: string,
  task: HomeworkTask,
  classroomId: string
): Promise<SharedGroupTask> {
  const shared = await createSharedGroupTask(classroomId, { uid, displayName }, {
    title: task.title,
    description: task.description,
    subjectName: task.subjectName,
    category: task.category,
    dueAt: task.dueAt ? task.dueAt.toDate() : null,
    priority: task.priority,
    driveLinks: task.driveLinks,
    sourceTaskId: task.id,
  });
  await updateHomeworkTask(uid, task.id, { sharedToClassroomId: classroomId });
  return shared;
}

export async function updateSharedGroupTask(
  classroomId: string,
  taskId: string,
  updates: {
    title?: string;
    description?: string;
    subjectName?: string;
    category?: HomeworkCategory;
    dueAt?: Date | null;
    priority?: AssignmentPriority;
    status?: HomeworkStatus;
    driveLinks?: DriveAttachment[];
  }
): Promise<void> {
  const path = `classrooms/${classroomId}/sharedTasks/${taskId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.title !== undefined) payload.title = updates.title.trim().slice(0, 200);
    if (updates.description !== undefined) payload.description = updates.description.trim().slice(0, 5000);
    if (updates.subjectName !== undefined) payload.subjectName = updates.subjectName.trim().slice(0, 100);
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.priority !== undefined) payload.priority = updates.priority;
    if (updates.status !== undefined) payload.status = updates.status;
    if (updates.dueAt !== undefined) payload.dueAt = updates.dueAt ? Timestamp.fromDate(updates.dueAt) : deleteField();
    if (updates.driveLinks !== undefined) payload.driveLinks = updates.driveLinks.slice(0, 6);
    await updateDoc(doc(db, 'classrooms', classroomId, 'sharedTasks', taskId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleSharedTaskCompletedByMe(
  classroomId: string,
  taskId: string,
  uid: string,
  completed: boolean
): Promise<void> {
  const path = `classrooms/${classroomId}/sharedTasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'classrooms', classroomId, 'sharedTasks', taskId), {
      completedByIds: completed ? arrayUnion(uid) : arrayRemove(uid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSharedGroupTask(classroomId: string, taskId: string): Promise<void> {
  const path = `classrooms/${classroomId}/sharedTasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'classrooms', classroomId, 'sharedTasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeSharedTaskComments(
  classroomId: string,
  taskId: string,
  onData: (comments: SharedTaskComment[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `classrooms/${classroomId}/sharedTasks/${taskId}/comments`;
  const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(120));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as SharedTaskComment)),
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function addSharedTaskComment(
  classroomId: string,
  taskId: string,
  author: { uid: string; displayName: string },
  content: string,
  replyToId?: string
): Promise<void> {
  const id = generateSafeId('scmt');
  const path = `classrooms/${classroomId}/sharedTasks/${taskId}/comments/${id}`;
  try {
    await setDoc(doc(db, 'classrooms', classroomId, 'sharedTasks', taskId, 'comments', id), {
      id,
      classroomId,
      taskId,
      authorId: author.uid,
      authorName: author.displayName.slice(0, 100),
      content: content.trim().slice(0, 2000),
      ...(replyToId ? { replyToId } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSharedTaskComment(
  classroomId: string,
  taskId: string,
  commentId: string,
  content: string
): Promise<void> {
  const path = `classrooms/${classroomId}/sharedTasks/${taskId}/comments/${commentId}`;
  try {
    await updateDoc(doc(db, 'classrooms', classroomId, 'sharedTasks', taskId, 'comments', commentId), {
      content: content.trim().slice(0, 2000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSharedTaskComment(
  classroomId: string,
  taskId: string,
  commentId: string
): Promise<void> {
  const path = `classrooms/${classroomId}/sharedTasks/${taskId}/comments/${commentId}`;
  try {
    await deleteDoc(doc(db, 'classrooms', classroomId, 'sharedTasks', taskId, 'comments', commentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listSharedTasksOnce(classroomId: string): Promise<SharedGroupTask[]> {
  const path = `classrooms/${classroomId}/sharedTasks`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SharedGroupTask);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
