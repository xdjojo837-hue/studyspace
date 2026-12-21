import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../../firebase-applet-config.json';

const PROVISIONED_DATABASE_ID = 'ai-studio-studyspace-0d2335c2-8fad-4613-b03b-fff884123248';
const rawConfig = firebaseConfig as typeof firebaseConfig & { firestoreDatabaseId?: string };
const configuredDatabaseId =
  typeof rawConfig.firestoreDatabaseId === 'string' && rawConfig.firestoreDatabaseId.trim().length > 0
    ? rawConfig.firestoreDatabaseId.trim()
    : PROVISIONED_DATABASE_ID;

export const FIREBASE_PROJECT_ID = rawConfig.projectId;
export const FIRESTORE_DATABASE_ID = configuredDatabaseId;
export const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const GOOGLE_SCOPES = [GOOGLE_DRIVE_SCOPE];

const app = getApps().length > 0 ? getApp() : initializeApp(rawConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, configuredDatabaseId);

export function createGoogleProvider(includeDriveScope = false): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  if (includeDriveScope) {
    for (const scope of GOOGLE_SCOPES) {
      provider.addScope(scope);
    }
  }
  return provider;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function getThaiErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();

  if (lower.includes('quota exceeded') || lower.includes('resource-exhausted')) {
    return 'โควต้าการใช้งานฟรีประจำวันเต็มแล้ว กรุณารอรีเซ็ตในวันถัดไป (ข้อมูลที่กรอกไว้ยังคงอยู่และไม่ต้องเพิ่มบัตรเครดิต)';
  }
  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
    return 'คุณไม่มีสิทธิ์ดำเนินการนี้ กรุณาตรวจสอบสิทธิ์สมาชิกห้องเรียนหรือยืนยันอีเมลของคุณ';
  }
  if (lower.includes('network') || lower.includes('offline') || lower.includes('unavailable')) {
    return 'ไม่สามารถเชื่อมต่อเครือข่ายได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง';
  }
  if (
    lower.includes('missing initial state') ||
    lower.includes('storage-partitioned') ||
    lower.includes('auth/web-storage-unsupported') ||
    lower.includes('disallowed_useragent')
  ) {
    return 'เบราว์เซอร์นี้จำกัดการจัดเก็บข้อมูลระหว่างเข้าสู่ระบบด้วย Google กรุณาเปิดลิงก์ใน Safari หรือ Chrome โดยตรง (ไม่ใช่เบราว์เซอร์ในแอป LINE/Facebook) และปิดโหมดส่วนตัว หรือเข้าสู่ระบบด้วยอีเมลและรหัสผ่านแทน';
  }
  if (lower.includes('auth/popup-closed-by-user')) {
    return 'ยกเลิกการเข้าสู่ระบบด้วย Google แล้ว';
  }
  if (lower.includes('auth/cancelled-popup-request')) {
    return 'มีหน้าต่างเข้าสู่ระบบเปิดอยู่แล้ว กรุณารอสักครู่หรือกดเข้าสู่ระบบใหม่อีกครั้ง';
  }
  if (lower.includes('auth/popup-blocked')) {
    return 'เบราว์เซอร์บล็อกหน้าต่างป๊อปอัพ กรุณาอนุญาตป๊อปอัพสำหรับเว็บไซต์นี้ หรือเปิดใน Safari/Chrome ปกติแล้วลองอีกครั้ง';
  }
  if (lower.includes('auth/unauthorized-domain')) {
    return 'โดเมนนี้ยังไม่ได้รับอนุญาตใน Firebase Authentication (Authorized domains) กรุณาเพิ่มโดเมนในโปรเจกต์ studyspace-aea8a';
  }
  if (lower.includes('auth/invalid-credential') || lower.includes('auth/wrong-password')) {
    return 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';
  }
  if (lower.includes('auth/email-already-in-use')) {
    return 'อีเมลนี้ถูกใช้งานแล้ว กรุณาเข้าสู่ระบบแทน';
  }
  if (lower.includes('auth/weak-password')) {
    return 'รหัสผ่านควรมีความยาวอย่างน้อย 6 ตัวอักษร';
  }
  if (lower.includes('auth/invalid-email')) {
    return 'รูปแบบอีเมลไม่ถูกต้อง';
  }
  if (lower.includes('auth/too-many-requests')) {
    return 'พยายามทำรายการหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่';
  }
  if (lower.includes('auth/requires-recent-login')) {
    return 'เพื่อความปลอดภัย กรุณาเข้าสู่ระบบใหม่อีกครั้งก่อนดำเนินการนี้';
  }
  if (lower.includes('auth/operation-not-allowed')) {
    return 'วิธีเข้าสู่ระบบนี้ยังไม่ได้เปิดใช้งานใน Firebase Console กรุณาเข้าสู่ระบบด้วย Google หรือเปิดใช้งาน Email/Password ในโปรเจกต์ studyspace-aea8a';
  }
  if (lower.includes('not found') || lower.includes('not-found')) {
    return 'ไม่พบข้อมูลที่ต้องการ';
  }
  return raw || 'เกิดข้อผิดพลาดที่ไม่คาดคิด กรุณาลองใหม่อีกครั้ง';
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  const friendly = new Error(getThaiErrorMessage(error));
  (friendly as Error & { rawInfo?: FirestoreErrorInfo }).rawInfo = errInfo;
  throw friendly;
}

let connectionTested = false;
export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
