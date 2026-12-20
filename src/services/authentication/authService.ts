import {
  browserPopupRedirectResolver,
  createUserWithEmailAndPassword,
  deleteUser,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import {
  auth,
  createGoogleProvider,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase/config';
import type { UserProfile } from '../../types';
import { isSafeHttpUrl } from '../../utils/drive';

// In-memory cache ONLY for Google Drive OAuth access token (never localStorage/Firestore)
let cachedDriveAccessToken: string | null = null;
let driveTokenExpiresAtMs = 0;

export function getCachedDriveAccessToken(): string | null {
  if (!cachedDriveAccessToken) return null;
  if (driveTokenExpiresAtMs && Date.now() >= driveTokenExpiresAtMs) {
    cachedDriveAccessToken = null;
    driveTokenExpiresAtMs = 0;
    return null;
  }
  return cachedDriveAccessToken;
}

export function clearDriveAccessToken(): void {
  cachedDriveAccessToken = null;
  driveTokenExpiresAtMs = 0;
}

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      clearDriveAccessToken();
    }
    callback(user);
  });
}

const inFlightUserProfiles = new Map<string, Promise<UserProfile>>();

export async function ensureUserProfile(user: User, preferredName?: string): Promise<UserProfile> {
  const existingPromise = inFlightUserProfiles.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async (): Promise<UserProfile> => {
    const path = `users/${user.uid}`;
    const ref = doc(db, 'users', user.uid);
    let step: OperationType = OperationType.GET;

    try {
      const displayName = (
        preferredName?.trim() ||
        user.displayName?.trim() ||
        user.email?.split('@')[0] ||
        'ผู้ใช้งาน StudySpace'
      ).slice(0, 100);
      const safePhoto =
        user.photoURL && isSafeHttpUrl(user.photoURL) ? user.photoURL.slice(0, 500) : '';
      const email = (user.email || '').trim().slice(0, 200);

      const existingProfile = await runTransaction(db, async (tx) => {
        step = OperationType.GET;
        const snap = await tx.get(ref);
        if (snap.exists()) {
          return snap.data() as UserProfile;
        }

        step = OperationType.CREATE;
        const payload = {
          uid: user.uid,
          displayName,
          email,
          ...(safePhoto ? { photoURL: safePhoto } : {}),
          defaultRole: 'student' as const,
          browserNotifications: false,
          reminderLeadMinutes: 60,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        tx.set(ref, payload);
        return null;
      });

      if (existingProfile) {
        return existingProfile;
      }

      step = OperationType.GET;
      const created = await getDoc(ref);
      return created.data() as UserProfile;
    } catch (error) {
      handleFirestoreError(error, step, path);
    } finally {
      inFlightUserProfiles.delete(user.uid);
    }
  })();

  inFlightUserProfiles.set(user.uid, task);
  return task;
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateUserProfileData(
  uid: string,
  updates: {
    displayName?: string;
    photoURL?: string;
    defaultRole?: 'student' | 'teacher';
    browserNotifications?: boolean;
    reminderLeadMinutes?: number;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof updates.displayName === 'string' && updates.displayName.trim()) {
      payload.displayName = updates.displayName.trim().slice(0, 100);
    }
    if (typeof updates.photoURL === 'string') {
      const url = updates.photoURL.trim();
      if (url === '' || isSafeHttpUrl(url)) {
        payload.photoURL = url.slice(0, 500);
      }
    }
    if (updates.defaultRole) {
      payload.defaultRole = updates.defaultRole;
    }
    if (typeof updates.browserNotifications === 'boolean') {
      payload.browserNotifications = updates.browserNotifications;
    }
    if (typeof updates.reminderLeadMinutes === 'number') {
      payload.reminderLeadMinutes = Math.min(1440, Math.max(5, Math.round(updates.reminderLeadMinutes)));
    }

    await updateDoc(doc(db, 'users', uid), payload);
    if (auth.currentUser && typeof payload.displayName === 'string') {
      await updateProfile(auth.currentUser, {
        displayName: payload.displayName,
        ...(typeof payload.photoURL === 'string' && payload.photoURL ? { photoURL: payload.photoURL } : {}),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function signInWithGoogle(requestDriveScope = false): Promise<{ user: User; profile: UserProfile }> {
  const provider = createGoogleProvider(requestDriveScope);
  const result = await signInWithPopup(auth, provider, browserPopupRedirectResolver);
  if (requestDriveScope) {
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      cachedDriveAccessToken = credential.accessToken;
      driveTokenExpiresAtMs = Date.now() + 50 * 60 * 1000;
    }
  }
  const profile = await ensureUserProfile(result.user);
  return { user: result.user, profile };
}

export async function connectGoogleDriveAccess(): Promise<string> {
  const provider = createGoogleProvider(true);
  const result = await signInWithPopup(auth, provider, browserPopupRedirectResolver);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('ไม่ได้รับสิทธิ์เข้าถึง Google Drive กรุณาลองอนุญาตใหม่อีกครั้ง');
  }
  cachedDriveAccessToken = credential.accessToken;
  driveTokenExpiresAtMs = Date.now() + 50 * 60 * 1000;
  return cachedDriveAccessToken;
}

export async function registerWithEmail(
  name: string,
  email: string,
  password: string
): Promise<{ user: User; profile: UserProfile }> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (name.trim()) {
    await updateProfile(cred.user, { displayName: name.trim().slice(0, 100) });
  }
  try {
    await sendEmailVerification(cred.user);
  } catch (err) {
    console.warn('Email verification could not be sent:', err);
  }
  const profile = await ensureUserProfile(cred.user, name.trim());
  return { user: cred.user, profile };
}

export async function loginWithEmail(email: string, password: string): Promise<{ user: User; profile: UserProfile }> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  const profile = await ensureUserProfile(cred.user);
  return { user: cred.user, profile };
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) throw new Error('กรุณาเข้าสู่ระบบก่อน');
  await sendEmailVerification(auth.currentUser);
}

export async function reloadCurrentUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  await auth.currentUser.getIdToken(true);
  return auth.currentUser;
}

export async function logoutUser(): Promise<void> {
  clearDriveAccessToken();
  await signOut(auth);
}

export async function deleteAccountData(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('ไม่พบบัญชีผู้ใช้ที่เข้าสู่ระบบ');
  await deleteDoc(doc(db, 'users', user.uid));
  clearDriveAccessToken();
  await deleteUser(user);
}
