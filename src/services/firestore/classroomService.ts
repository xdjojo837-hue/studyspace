import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import type {
  Classroom,
  ClassroomMember,
  ClassroomRole,
  UserMembership,
} from '../../types';
import { DEFAULT_CLASSROOM_CAPACITY, generateSafeId } from '../../utils/invitations';
import { createClassroomInvitation } from '../invitations/invitationService';

export const DEFAULT_COVER_IMAGES = [
  '/src/assets/images/classroom_study_cover_1797682269467.jpg',
  '/src/assets/images/classroom_science_cover_1797682266795.jpg',
  '/src/assets/images/studyspace_auth_hero_1797682267544.jpg',
];

export interface CreateClassroomInput {
  name: string;
  subject: string;
  description?: string;
  gradeLevel?: string;
  roomNumber?: string;
  coverImage?: string;
  capacity?: number;
}

export async function createClassroomWithInvite(
  user: { uid: string; displayName: string; photoURL?: string },
  input: CreateClassroomInput
): Promise<{ classroom: Classroom; invitationToken: string; inviteCode: string }> {
  const id = generateSafeId('cls');
  const safeCap = Math.min(Math.max(1, input.capacity ?? DEFAULT_CLASSROOM_CAPACITY), DEFAULT_CLASSROOM_CAPACITY);
  const coverImage = input.coverImage || DEFAULT_COVER_IMAGES[0];
  const teacherName = user.displayName.trim().slice(0, 100) || 'เจ้าของกลุ่ม';

  const classroomDoc = {
    id,
    name: input.name.trim().slice(0, 120),
    description: (input.description ?? '').trim().slice(0, 1000),
    subject: input.subject.trim().slice(0, 100),
    teacherName,
    ownerId: user.uid,
    gradeLevel: (input.gradeLevel ?? '').trim().slice(0, 40),
    roomNumber: (input.roomNumber ?? '').trim().slice(0, 40),
    coverImage,
    memberCount: 1,
    capacity: safeCap,
    status: 'active' as const,
    allowStudentComments: true,
    allowLateSubmission: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const path = `classrooms/${id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'classrooms', id), classroomDoc);
    batch.set(doc(db, 'classrooms', id, 'members', user.uid), {
      uid: user.uid,
      displayName: teacherName,
      ...(user.photoURL ? { photoURL: user.photoURL.slice(0, 500) } : {}),
      role: 'owner',
      membershipStatus: 'active',
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', user.uid, 'memberships', id), {
      classroomId: id,
      classroomName: classroomDoc.name,
      subject: classroomDoc.subject,
      teacherName,
      gradeLevel: classroomDoc.gradeLevel,
      roomNumber: classroomDoc.roomNumber,
      coverImage,
      role: 'owner',
      joinedAt: serverTimestamp(),
    });
    await batch.commit();

    const createdSnap = await getDoc(doc(db, 'classrooms', id));
    const createdClassroom = createdSnap.data() as Classroom;

    // Immediately generate an initial 7-day invite link + code + QR ready for sharing
    const invitation = await createClassroomInvitation(createdClassroom, user.uid, 7);

    return {
      classroom: createdClassroom,
      invitationToken: invitation.token,
      inviteCode: invitation.code,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listUserMemberships(uid: string): Promise<UserMembership[]> {
  const path = `users/${uid}/memberships`;
  try {
    const q = query(collection(db, path), orderBy('joinedAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserMembership);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getClassroomById(classroomId: string): Promise<Classroom | null> {
  const path = `classrooms/${classroomId}`;
  try {
    const snap = await getDoc(doc(db, 'classrooms', classroomId));
    return snap.exists() ? (snap.data() as Classroom) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listClassroomMembers(classroomId: string): Promise<ClassroomMember[]> {
  const path = `classrooms/${classroomId}/members`;
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ClassroomMember);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateClassroomSettings(
  classroomId: string,
  ownerUid: string,
  updates: {
    name?: string;
    description?: string;
    subject?: string;
    gradeLevel?: string;
    roomNumber?: string;
    coverImage?: string;
    status?: 'active' | 'archived';
    allowStudentComments?: boolean;
    allowLateSubmission?: boolean;
  }
): Promise<void> {
  const path = `classrooms/${classroomId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.name !== undefined) payload.name = updates.name.trim().slice(0, 120);
    if (updates.description !== undefined) payload.description = updates.description.trim().slice(0, 1000);
    if (updates.subject !== undefined) payload.subject = updates.subject.trim().slice(0, 100);
    if (updates.gradeLevel !== undefined) payload.gradeLevel = updates.gradeLevel.trim().slice(0, 40);
    if (updates.roomNumber !== undefined) payload.roomNumber = updates.roomNumber.trim().slice(0, 40);
    if (updates.coverImage !== undefined) payload.coverImage = updates.coverImage;
    if (updates.status !== undefined) payload.status = updates.status;
    if (typeof updates.allowStudentComments === 'boolean') payload.allowStudentComments = updates.allowStudentComments;
    if (typeof updates.allowLateSubmission === 'boolean') payload.allowLateSubmission = updates.allowLateSubmission;

    const batch = writeBatch(db);
    batch.update(doc(db, 'classrooms', classroomId), payload);

    const membershipPatch: Record<string, unknown> = {};
    if (payload.name) membershipPatch.classroomName = payload.name;
    if (payload.subject) membershipPatch.subject = payload.subject;
    if (payload.gradeLevel !== undefined) membershipPatch.gradeLevel = payload.gradeLevel;
    if (payload.roomNumber !== undefined) membershipPatch.roomNumber = payload.roomNumber;
    if (payload.coverImage) membershipPatch.coverImage = payload.coverImage;
    if (Object.keys(membershipPatch).length > 0) {
      batch.update(doc(db, 'users', ownerUid, 'memberships', classroomId), membershipPatch);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateMemberRole(
  classroomId: string,
  targetUid: string,
  role: ClassroomRole
): Promise<void> {
  const path = `classrooms/${classroomId}/members/${targetUid}`;
  try {
    await updateDoc(doc(db, 'classrooms', classroomId, 'members', targetUid), {
      role,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function transferClassroomOwnership(
  classroomId: string,
  currentOwnerUid: string,
  newOwnerUid: string
): Promise<void> {
  const path = `classrooms/${classroomId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'classrooms', classroomId), {
      ownerId: newOwnerUid,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'classrooms', classroomId, 'members', newOwnerUid), {
      role: 'owner',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'classrooms', classroomId, 'members', currentOwnerUid), {
      role: 'admin',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', currentOwnerUid, 'memberships', classroomId), {
      role: 'admin',
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncUserMembershipRole(
  uid: string,
  classroomId: string,
  role: ClassroomRole
): Promise<boolean> {
  try {
    await updateDoc(doc(db, 'users', uid, 'memberships', classroomId), { role });
    return true;
  } catch {
    return false;
  }
}

export async function leaveClassroom(classroomId: string, uid: string): Promise<void> {
  const classRef = doc(db, 'classrooms', classroomId);
  const memberRef = doc(db, 'classrooms', classroomId, 'members', uid);
  const userMembershipRef = doc(db, 'users', uid, 'memberships', classroomId);

  try {
    await runTransaction(db, async (tx) => {
      const [classSnap, memberSnap] = await Promise.all([tx.get(classRef), tx.get(memberRef)]);
      if (!memberSnap.exists()) throw new Error('คุณไม่ได้เป็นสมาชิกกลุ่มนี้');
      const member = memberSnap.data() as ClassroomMember;
      if (member.role === 'owner') {
        throw new Error('เจ้าของกลุ่มต้องโอนสิทธิ์ความเป็นเจ้าของก่อนออกจากกลุ่ม');
      }
      if (classSnap.exists()) {
        const cls = classSnap.data() as Classroom;
        tx.update(classRef, {
          memberCount: Math.max(1, cls.memberCount - 1),
          updatedAt: serverTimestamp(),
        });
      }
      tx.delete(memberRef);
      tx.delete(userMembershipRef);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `classrooms/${classroomId}/members/${uid}`);
  }
}

export async function removeMemberFromClassroom(classroomId: string, targetUid: string): Promise<void> {
  const classRef = doc(db, 'classrooms', classroomId);
  const memberRef = doc(db, 'classrooms', classroomId, 'members', targetUid);
  try {
    await runTransaction(db, async (tx) => {
      const [classSnap, memberSnap] = await Promise.all([tx.get(classRef), tx.get(memberRef)]);
      if (!memberSnap.exists()) return;
      if ((memberSnap.data() as ClassroomMember).role === 'owner') {
        throw new Error('ไม่สามารถนำเจ้าของกลุ่มออกได้');
      }
      if (classSnap.exists()) {
        const cls = classSnap.data() as Classroom;
        tx.update(classRef, {
          memberCount: Math.max(1, cls.memberCount - 1),
          updatedAt: serverTimestamp(),
        });
      }
      tx.delete(memberRef);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `classrooms/${classroomId}/members/${targetUid}`);
  }
}

export async function deleteClassroom(classroomId: string, ownerUid: string): Promise<void> {
  const path = `classrooms/${classroomId}`;
  try {
    await deleteDoc(doc(db, 'users', ownerUid, 'memberships', classroomId));
    await deleteDoc(doc(db, 'classrooms', classroomId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
