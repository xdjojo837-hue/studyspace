import React, { useState } from 'react';
import { BookOpen, Calendar, CheckCircle2, FolderKanban, Loader2, ShieldCheck } from 'lucide-react';
import {
  loginWithEmail,
  registerWithEmail,
  sendPasswordReset,
  signInWithGoogle,
} from '../../services/authentication/authService';
import { getThaiErrorMessage } from '../../services/firebase/config';
import { useApp } from '../../contexts/AppContext';

type AuthMode = 'login' | 'register' | 'forgot';

const HERO_IMAGE = '/src/assets/images/studyspace_auth_hero_1797682267544.jpg';

function isMobileInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Line\/|FBAN|FBAV|FB_IAB|Instagram|Messenger|BytedanceWebview|TikTok|MicroMessenger|Twitter|; wv\)/i.test(ua);
}

const GoogleMark: React.FC = () => (
  <svg
    className="gsi-material-button-icon"
    viewBox="0 0 48 48"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
  </svg>
);

export const AuthScreen: React.FC = () => {
  const { pendingJoin, pushToast } = useApp();
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const inAppBrowser = isMobileInAppBrowser();

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await signInWithGoogle(false);
      pushToast('เข้าสู่ระบบด้วย Google สำเร็จ', 'success');
    } catch (err) {
      setError(getThaiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!email.trim()) {
      setError('กรุณากรอกอีเมล');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'forgot') {
        await sendPasswordReset(email);
        setNotice('ส่งลิงก์รีเซ็ตรหัสผ่านไปยังอีเมลของคุณแล้ว กรุณาตรวจสอบกล่องจดหมาย');
      } else if (mode === 'register') {
        if (!name.trim()) {
          setError('กรุณากรอกชื่อที่ต้องการแสดง');
          setLoading(false);
          return;
        }
        if (password.length < 6) {
          setError('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
          setLoading(false);
          return;
        }
        if (password !== confirmPassword) {
          setError('รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน');
          setLoading(false);
          return;
        }
        await registerWithEmail(name, email, password);
        pushToast('สมัครสมาชิกสำเร็จ เริ่มจัดตารางการบ้านส่วนตัวได้เลย', 'success');
      } else {
        if (!password) {
          setError('กรุณากรอกรหัสผ่าน');
          setLoading(false);
          return;
        }
        await loginWithEmail(email, password);
        pushToast('เข้าสู่ระบบเรียบร้อยแล้ว', 'success');
      }
    } catch (err) {
      setError(getThaiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F1EA] flex flex-col">
      {/* Minimal single-row header */}
      <header className="w-full max-w-[1200px] mx-auto px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#8B6B52] text-white flex items-center justify-center">
            <BookOpen className="w-4 h-4" />
          </div>
          <span className="font-display font-semibold text-lg tracking-tight text-[#302820] whitespace-nowrap">
            StudySpace
          </span>
        </div>
        <div className="flex items-center gap-6 text-sm text-[#87796C]">
          <span className="hidden sm:inline">สมุดวางแผนการบ้านและเวลาเรียนส่วนตัว</span>
          <button
            type="button"
            onClick={() => setMode(mode === 'register' ? 'login' : 'register')}
            className="font-medium text-[#8B6B52] hover:text-[#74563F] transition-colors whitespace-nowrap"
          >
            {mode === 'register' ? 'เข้าสู่ระบบ' : 'สร้างบัญชีใหม่'}
          </button>
        </div>
      </header>

      {/* Main split workspace */}
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-6 py-4 lg:py-6 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left: Calm Editorial Overview */}
        <section className="order-2 lg:order-1 lg:col-span-7 space-y-5 lg:space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-medium tracking-wide text-[#8B6B52]">
              รู้ว่าต้องทำอะไร · รู้ว่าควรทำเมื่อไหร่ · มีสมาธิกับสิ่งที่อยู่ตรงหน้า
            </p>
            <h1 className="text-2xl sm:text-3xl lg:text-[40px] font-semibold text-[#302820] leading-[1.28] tracking-tight">
              พื้นที่จัดการการบ้าน รายวิชา และเวลาอ่านหนังสือส่วนตัวของคุณ
            </h1>
            <p className="text-sm sm:text-base text-[#87796C] max-w-xl leading-relaxed">
              รวมงานที่ต้องส่ง ตารางเรียน บันทึกสรุป โหมดโฟกัส และสถิติการเรียนไว้ในที่เดียว พร้อมตัวเลือกแชร์การบ้านในกลุ่มเพื่อนส่วนตัวเมื่อต้องการ
            </p>
          </div>

          {/* Focal editorial visual */}
          <div className="overflow-hidden rounded-2xl border border-[#E0D7CB] bg-[#EBE4DA] aspect-[16/9] max-h-[300px] w-full">
            <img
              src={HERO_IMAGE}
              alt="โต๊ะอ่านหนังสือสไตล์มินิมอลโทนสีน้ำตาลกาแฟและครีม"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          {/* Clean unboxed feature highlights */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#302820]">
                <FolderKanban className="w-4 h-4 text-[#8B6B52]" />
                <span>การบ้านและรายวิชา</span>
              </div>
              <p className="text-xs text-[#87796C] leading-relaxed">
                แยกงานย่อย ตั้งความสำคัญ จัดหมวดตามวิชา และแนบลิงก์ Google Drive ของคุณได้สะดวก
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#302820]">
                <Calendar className="w-4 h-4 text-[#8B6B52]" />
                <span>ปฏิทินไทยและโหมดโฟกัส</span>
              </div>
              <p className="text-xs text-[#87796C] leading-relaxed">
                ดูเดดไลน์เวลาประเทศไทย (พ.ศ.) จับเวลา Pomodoro พร้อมโหมดล็อกสมาธิและเสียงบรรยากาศ
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#302820]">
                <ShieldCheck className="w-4 h-4 text-[#8B6B52]" />
                <span>ส่วนตัวและฟรี 100%</span>
              </div>
              <p className="text-xs text-[#87796C] leading-relaxed">
                ข้อมูลการบ้านแยกเฉพาะบัญชีคุณ เลือกแชร์เฉพาะงานที่ต้องการเข้ากลุ่มเพื่อนผ่านลิงก์หรือ QR ได้
              </p>
            </div>
          </div>
        </section>

        {/* Right: Single clean authentication card */}
        <section className="order-1 lg:order-2 lg:col-span-5">
          <div className="bg-white border border-[#E0D7CB] rounded-2xl p-6 sm:p-7 space-y-5">
            {pendingJoin && (
              <div className="p-3.5 rounded-xl bg-[#FBF3E7] border border-[#E6D4B8] text-xs text-[#735229] leading-relaxed">
                คุณกำลังจะเข้าร่วมกลุ่มแชร์งานผ่านคำเชิญ กรุณาเข้าสู่ระบบหรือสมัครสมาชิก ระบบจะนำคุณกลับไปยืนยันอัตโนมัติ
              </div>
            )}

            <div className="space-y-1">
              <h2 className="text-xl font-semibold text-[#302820]">
                {mode === 'login' && 'เข้าสู่ระบบ StudySpace'}
                {mode === 'register' && 'สมัครสมาชิกใหม่'}
                {mode === 'forgot' && 'กู้คืนรหัสผ่าน'}
              </h2>
              <p className="text-sm text-[#87796C]">
                {mode === 'login' && 'ลงชื่อเข้าใช้เพื่อดูการบ้าน ตารางเรียน และบันทึกส่วนตัวของคุณ'}
                {mode === 'register' && 'ใช้เพียงชื่อที่แสดงและอีเมล ไม่ต้องใช้รหัสนักเรียนหรือเบอร์โทร'}
                {mode === 'forgot' && 'ระบุอีเมลที่ใช้สมัครเพื่อรับลิงก์ตั้งรหัสผ่านใหม่'}
              </p>
            </div>

            {mode !== 'forgot' && (
              <div className="space-y-3">
                {inAppBrowser && (
                  <div className="p-3 rounded-xl bg-[#FBF3E7] border border-[#E6D4B8] text-xs text-[#735229] leading-relaxed">
                    คุณกำลังเปิดผ่านเบราว์เซอร์ในแอป (เช่น LINE/Facebook) ซึ่งอาจบล็อกหน้าต่างเข้าสู่ระบบ Google แนะนำให้เปิดลิงก์ใน Safari หรือ Chrome โดยตรง หรือใช้อีเมลและรหัสผ่านด้านล่างแทน
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="gsi-material-button"
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin text-[#8B6B52]" /> : <GoogleMark />}
                  <span>เข้าสู่ระบบด้วย Google</span>
                </button>
                <div className="flex items-center gap-3 text-xs text-[#87796C]">
                  <span className="flex-1 h-px bg-[#EBE4DA]" />
                  <span>หรือใช้อีเมล</span>
                  <span className="flex-1 h-px bg-[#EBE4DA]" />
                </div>
              </div>
            )}

            {/* Mode segmented control */}
            {mode !== 'forgot' && (
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F5F1EA]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                    setNotice(null);
                  }}
                  className={`py-2 text-xs font-medium rounded-md transition-colors ${
                    mode === 'login'
                      ? 'bg-white text-[#302820] shadow-xs'
                      : 'text-[#87796C] hover:text-[#302820]'
                  }`}
                >
                  เข้าสู่ระบบ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                    setNotice(null);
                  }}
                  className={`py-2 text-xs font-medium rounded-md transition-colors ${
                    mode === 'register'
                      ? 'bg-white text-[#302820] shadow-xs'
                      : 'text-[#87796C] hover:text-[#302820]'
                  }`}
                >
                  สมัครสมาชิก
                </button>
              </div>
            )}

            <form onSubmit={handleEmailSubmit} className="space-y-4">
              {mode === 'register' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-name" className="block text-sm font-medium text-[#302820]">
                    ชื่อที่ต้องการแสดง
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="เช่น ต้นข้าว หรือ กิตติพงศ์"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] bg-white text-sm text-[#302820] focus:border-[#8B6B52] outline-none"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="block text-sm font-medium text-[#302820]">
                  อีเมล
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@school.ac.th"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] bg-white text-sm text-[#302820] focus:border-[#8B6B52] outline-none"
                />
              </div>

              {mode !== 'forgot' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-password" className="block text-sm font-medium text-[#302820]">
                    รหัสผ่าน
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="อย่างน้อย 6 ตัวอักษร"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] bg-white text-sm text-[#302820] focus:border-[#8B6B52] outline-none"
                  />
                </div>
              )}

              {mode === 'register' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-confirm" className="block text-sm font-medium text-[#302820]">
                    ยืนยันรหัสผ่าน
                  </label>
                  <input
                    id="auth-confirm"
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="กรอกรหัสผ่านอีกครั้ง"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] bg-white text-sm text-[#302820] focus:border-[#8B6B52] outline-none"
                  />
                </div>
              )}

              {error && (
                <div className="p-3 rounded-lg bg-[#F9ECEA] border border-[#E6C5C1] text-xs text-[#9B4B44] leading-relaxed">
                  {error}
                </div>
              )}

              {notice && (
                <div className="p-3 rounded-lg bg-[#EDF3EE] border border-[#C7DBC9] text-xs text-[#4F7259] flex items-start gap-2 leading-relaxed">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{notice}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F] transition-colors disabled:opacity-60"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {mode === 'login' && 'เข้าสู่ระบบ'}
                {mode === 'register' && 'สมัครสมาชิก'}
                {mode === 'forgot' && 'ส่งลิงก์รีเซ็ตรหัสผ่าน'}
              </button>
            </form>

            <div className="flex items-center justify-between text-xs text-[#87796C] pt-1">
              {mode === 'login' ? (
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setError(null);
                    setNotice(null);
                  }}
                  className="hover:text-[#302820] underline underline-offset-2"
                >
                  ลืมรหัสผ่าน?
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                    setNotice(null);
                  }}
                  className="hover:text-[#302820] underline underline-offset-2"
                >
                  กลับไปเข้าสู่ระบบ
                </button>
              )}
              <span>ใช้งานฟรีบนโครงสร้าง Starter Tier</span>
            </div>
          </div>
        </section>
      </main>

      <footer className="w-full max-w-[1200px] mx-auto px-6 py-4 text-xs text-[#87796C] flex flex-wrap items-center justify-between gap-2">
        <span>StudySpace — สมุดวางแผนการบ้านและการเรียนส่วนตัว</span>
        <span>เชื่อมต่อ Firebase Authentication, Cloud Firestore และ Google Drive แบบไม่มีค่าใช้จ่าย</span>
      </footer>
    </div>
  );
};
