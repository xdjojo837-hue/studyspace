import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import type { Classroom, Invitation, InviteCodeLookup } from '../../types';
import {
  generateInvitationToken,
  generateInviteCode,
  getInvitationState,
  MAX_CLASSROOM_CAPACITY,
} from '../../utils/invitations';
import { toJsDate } from '../../utils/thaiDate';

export interface InvitationPreview {
  classroomId: string;
  invitationToken: string;
  code: string;
  classroomName: string;
  subject?: string;
  teacherName?: string;
  gradeLevel?: string;
  roomNumber?: string;
  expiresAt: Date;
  state: 'active' | 'revoked' | 'expired';
}

export async function createClassroomInvitation(
  classroom: Classroom,
  creatorUid: string,
  expiresInDays: 1 | 7 | 30 = 7
): Promise<Invitation> {
  const token = generateInvitationToken(32);
  const code = generateInviteCode(8);
  const expiresAtDate = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);
  const expiresAt = Timestamp.fromDate(expiresAtDate);

  const inviteData = {
    token,
    code,
    classroomId: classroom.id,
    classroomName: classroom.name.slice(0, 120),
    ...(classroom.subject ? { subject: classroom.subject.slice(0, 100) } : {}),
    ...(classroom.teacherName ? { teacherName: classroom.teacherName.slice(0, 100) } : {}),
    ...(classroom.gradeLevel ? { gradeLevel: classroom.gradeLevel.slice(0, 40) } : {}),
    ...(classroom.roomNumber ? { roomNumber: classroom.roomNumber.slice(0, 40) } : {}),
    createdBy: creatorUid,
    roleToGrant: 'member' as const,
    status: 'active' as const,
    expiresAt,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const codeData = {
    code,
    classroomId: classroom.id,
    invitationToken: token,
    classroomName: classroom.name.slice(0, 120),
    ...(classroom.subject ? { subject: classroom.subject.slice(0, 100) } : {}),
    ...(classroom.teacherName ? { teacherName: classroom.teacherName.slice(0, 100) } : {}),
    ...(classroom.gradeLevel ? { gradeLevel: classroom.gradeLevel.slice(0, 40) } : {}),
    ...(classroom.roomNumber ? { roomNumber: classroom.roomNumber.slice(0, 40) } : {}),
    roleToGrant: 'member' as const,
    status: 'active' as const,
    createdBy: creatorUid,
    expiresAt,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const path = `classrooms/${classroom.id}/invitations/${token}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'classrooms', classroom.id, 'invitations', token), inviteData);
    batch.set(doc(db, 'inviteCodes', code), codeData);
    await batch.commit();

    return {
      ...inviteData,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    } as Invitation;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listClassroomInvitations(classroomId: string): Promise<Invitation[]> {
  const path = `classrooms/${classroomId}/invitations`;
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Invitation);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function revokeClassroomInvitation(
  classroomId: string,
  invitation: Invitation
): Promise<void> {
  const path = `classrooms/${classroomId}/invitations/${invitation.token}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'classrooms', classroomId, 'invitations', invitation.token), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'inviteCodes', invitation.code), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function lookupInvitationByToken(
  classroomId: string,
  invitationToken: string
): Promise<InvitationPreview | null> {
  const path = `classrooms/${classroomId}/invitations/${invitationToken}`;
  try {
    const snap = await getDoc(doc(db, 'classrooms', classroomId, 'invitations', invitationToken));
    if (!snap.exists()) return null;
    const data = snap.data() as Invitation;
    const expiresAt = toJsDate(data.expiresAt);
    return {
      classroomId: data.classroomId,
      invitationToken: data.token,
      code: data.code,
      classroomName: data.classroomName,
      subject: data.subject,
      teacherName: data.teacherName,
      gradeLevel: data.gradeLevel,
      roomNumber: data.roomNumber,
      expiresAt,
      state: getInvitationState(data.status, expiresAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function lookupInvitationByCode(rawCode: string): Promise<InvitationPreview | null> {
  const code = rawCode.toUpperCase().replace(/[\s-]/g, '');
  if (!/^[A-Z0-9]{6,16}$/.test(code)) return null;
  const path = `inviteCodes/${code}`;
  try {
    const snap = await getDoc(doc(db, 'inviteCodes', code));
    if (!snap.exists()) return null;
    const data = snap.data() as InviteCodeLookup;
    const expiresAt = toJsDate(data.expiresAt);
    return {
      classroomId: data.classroomId,
      invitationToken: data.invitationToken,
      code: data.code,
      classroomName: data.classroomName,
      subject: data.subject,
      teacherName: data.teacherName,
      gradeLevel: data.gradeLevel,
      roomNumber: data.roomNumber,
      expiresAt,
      state: getInvitationState(data.status, expiresAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Joins a classroom atomically using a Firestore transaction.
 * Enforces active invite, non-expired invite, no duplicate membership,
 * student-only role, and capacity <= 50 strictly.
 */
export async function joinClassroomWithInvitation(params: {
  classroomId: string;
  invitationToken: string;
  user: { uid: string; displayName: string; photoURL?: string };
}): Promise<{ classroomId: string; classroomName: string }> {
  const { classroomId, invitationToken, user } = params;
  const classRef = doc(db, 'classrooms', classroomId);
  const memberRef = doc(db, 'classrooms', classroomId, 'members', user.uid);
  const inviteRef = doc(db, 'classrooms', classroomId, 'invitations', invitationToken);
  const userMembershipRef = doc(db, 'users', user.uid, 'memberships', classroomId);

  try {
    return await runTransaction(db, async (tx) => {
      const [inviteSnap, memberSnap, classSnap] = await Promise.all([
        tx.get(inviteRef),
        tx.get(memberRef),
        tx.get(classRef),
      ]);

      if (!inviteSnap.exists()) {
        throw new Error('ไม่พบคำเชิญนี้หรือลิงก์เชิญไม่ถูกต้อง');
      }
      const invite = inviteSnap.data() as Invitation;
      const inviteState = getInvitationState(invite.status, toJsDate(invite.expiresAt));
      if (inviteState === 'revoked') {
        throw new Error('ลิงก์คำเชิญนี้ถูกยกเลิกโดยเจ้าของกลุ่มแล้ว');
      }
      if (inviteState === 'expired') {
        throw new Error('ลิงก์คำเชิญนี้หมดอายุแล้ว กรุณาขอลิงก์ใหม่จากเจ้าของกลุ่ม');
      }

      if (memberSnap.exists()) {
        throw new Error('คุณเป็นสมาชิกของกลุ่มนี้อยู่แล้ว');
      }

      if (!classSnap.exists()) {
        throw new Error('ไม่พบกลุ่มนี้');
      }
      const classroom = classSnap.data() as Classroom;
      if (classroom.status !== 'active') {
        throw new Error('กลุ่มนี้ถูกปิดหรือเก็บถาวรแล้ว');
      }
      const maxCap = Math.min(classroom.capacity || MAX_CLASSROOM_CAPACITY, MAX_CLASSROOM_CAPACITY);
      if (classroom.memberCount >= maxCap) {
        throw new Error(`กลุ่มเต็มแล้ว (ครบ ${maxCap} คน) ไม่สามารถเข้าร่วมได้`);
      }

      tx.update(classRef, {
        memberCount: classroom.memberCount + 1,
        updatedAt: serverTimestamp(),
      });

      tx.set(memberRef, {
        uid: user.uid,
        displayName: user.displayName.slice(0, 100),
        ...(user.photoURL ? { photoURL: user.photoURL.slice(0, 500) } : {}),
        role: 'member',
        membershipStatus: 'active',
        invitationToken,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(userMembershipRef, {
        classroomId,
        classroomName: classroom.name.slice(0, 120),
        ...(classroom.subject ? { subject: classroom.subject.slice(0, 100) } : {}),
        ...(classroom.teacherName ? { teacherName: classroom.teacherName.slice(0, 100) } : {}),
        ...(classroom.gradeLevel ? { gradeLevel: classroom.gradeLevel.slice(0, 40) } : {}),
        ...(classroom.roomNumber ? { roomNumber: classroom.roomNumber.slice(0, 40) } : {}),
        ...(classroom.coverImage ? { coverImage: classroom.coverImage.slice(0, 300) } : {}),
        role: 'member',
        joinedAt: serverTimestamp(),
      });

      return { classroomId, classroomName: classroom.name };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `classrooms/${classroomId}/members/${user.uid}`);
  }
}

export async function extendInvitationExpiry(
  classroomId: string,
  invitation: Invitation,
  expiresInDays: 1 | 7 | 30
): Promise<void> {
  const newExpires = Timestamp.fromDate(new Date(Date.now() + expiresInDays * 86400000));
  const path = `classrooms/${classroomId}/invitations/${invitation.token}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'classrooms', classroomId, 'invitations', invitation.token), {
      expiresAt: newExpires,
      status: 'active',
      updatedAt: serverTimestamp(),
    });
    if (invitation.code) {
      batch.update(doc(db, 'inviteCodes', invitation.code.toUpperCase()), {
        expiresAt: newExpires,
        status: 'active',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Keep unused import check happy if needed
export { where };
