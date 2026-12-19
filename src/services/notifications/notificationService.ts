import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import type { NotificationItem, NotificationType } from '../../types';
import { generateSafeId } from '../../utils/invitations';

export function isBrowserNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  return window.Notification.requestPermission();
}

export function showBrowserNotification(title: string, body?: string): void {
  if (!isBrowserNotificationSupported()) return;
  if (window.Notification.permission !== 'granted') return;
  try {
    new window.Notification(title, {
      body: body || undefined,
      lang: 'th',
    });
  } catch {
    // Ignore in environments that block Notification constructor
  }
}

export async function listNotifications(uid: string): Promise<NotificationItem[]> {
  const path = `users/${uid}/notifications`;
  try {
    const q = query(
      collection(db, path),
      where('uid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as NotificationItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSelfNotification(
  uid: string,
  input: {
    type: NotificationType;
    title: string;
    message?: string;
    classroomId?: string;
    itemId?: string;
  }
): Promise<void> {
  const id = generateSafeId('ntf');
  const path = `users/${uid}/notifications/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'notifications', id), {
      id,
      uid,
      type: input.type,
      title: input.title.slice(0, 200),
      ...(input.message ? { message: input.message.slice(0, 500) } : {}),
      ...(input.classroomId ? { classroomId: input.classroomId } : {}),
      ...(input.itemId ? { itemId: input.itemId } : {}),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(uid: string, notificationId: string): Promise<void> {
  const path = `users/${uid}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(uid: string, items: NotificationItem[]): Promise<void> {
  const unread = items.filter((i) => !i.read);
  if (unread.length === 0) return;
  const path = `users/${uid}/notifications`;
  try {
    const batch = writeBatch(db);
    for (const item of unread) {
      batch.update(doc(db, 'users', uid, 'notifications', item.id), { read: true });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
