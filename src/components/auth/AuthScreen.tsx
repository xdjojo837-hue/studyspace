import React, { useState } from 'react';
import { Calendar, CheckCircle2, Coffee, FolderKanban, Loader2, ShieldCheck } from 'lucide-react';
import {
  loginWithEmail,
  registerWithEmail,
  sendPasswordReset,
  signInWithGoogle,
} from '../../services/authentication/authService';
import { getThaiErrorMessage } from '../../services/firebase/config';
import { useApp } from '../../contexts/AppContext';
import { SafeImage } from '../ui/Common';
import { LanguageSwitcher } from '../ui/LanguageSwitcher';

type AuthMode = 'login' | 'register' | 'forgot';

const HERO_IMAGE = '/assets/cafe/cafe_table_hero.jpg';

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
      <header className="w-full max-w-[1200px] mx-auto px-5 sm:px-6 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[10px] bg-[#795B45] text-[#FFFEFB] flex items-center justify-center shadow-xs">
            <Coffee className="w-4 h-4" />
          </div>
          <span className="font-display font-semibold text-lg tracking-tight text-[#342A23] whitespace-nowrap">
            StudySpace
          </span>
        </div>
        <div className="flex items-center gap-3 sm:gap-4 text-sm text-[#887A6D]">
          <span className="hidden md:inline">มุมวางแผนการบ้านและเวลาเรียนส่วนตัว</span>
          <LanguageSwitcher variant="compact" align="right" />
          <button
            type="button"
            onClick={() => setMode(mode === 'register' ? 'login' : 'register')}
            className="cafe-press font-medium text-[#795B45] hover:text-[#453326] whitespace-nowrap"
          >
            {mode === 'register' ? 'เข้าสู่ระบบ' : 'สร้างบัญชีใหม่'}
          </button>
        </div>
      </header>

      {/* Main split workspace */}
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-5 sm:px-6 py-4 lg:py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left: Calm Café Editorial Overview */}
        <section className="order-2 lg:order-1 lg:col-span-7 space-y-6 cafe-page-enter">
          <div className="space-y-3">
            <p className="text-xs font-medium tracking-wide text-[#795B45]">
              คาเฟ่ส่วนตัวที่คุณวางทุกงานให้เข้าที่
            </p>
            <h1 className="text-2xl sm:text-3xl lg:text-[40px] font-semibold text-[#342A23] leading-[1.28] tracking-tight">
              พื้นที่จัดการการบ้าน รายวิชา และเวลาอ่านหนังสืออย่างสงบ
            </h1>
            <p className="text-sm sm:text-base text-[#887A6D] max-w-xl leading-relaxed">
              รวมงานที่ต้องส่ง ตารางเรียน บันทึกสรุป โหมดโฟกัส และสถิติการเรียนไว้ในบรรยากาศอบอุ่น พร้อมตัวเลือกแชร์งานกับเพื่อนผ่านกลุ่มส่วนตัวเมื่อต้องการ
            </p>
          </div>

          {/* Focal café table photograph */}
          <SafeImage
            src={HERO_IMAGE}
            alt="โต๊ะไม้ริมหน้าต่างในคาเฟ่เงียบสงบพร้อมกาแฟลาเต้ สมุดจด และแสงแดดอ่อนยามเช้า"
            loading="eager"
            containerClassName="rounded-2xl border border-[#E6DED3] aspect-[16/9] max-h-[320px] w-full shadow-[0_12px_32px_-14px_rgba(69,51,38,0.18)]"
            className="w-full h-full object-cover object-center"
            overlayClassName="absolute inset-0 bg-gradient-to-t from-[#342A23]/18 via-transparent to-transparent"
          />

          {/* Clean unboxed feature highlights */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-1">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#342A23]">
                <FolderKanban className="w-4 h-4 text-[#795B45]" />
                <span>การบ้านและรายวิชา</span>
              </div>
              <p className="text-xs text-[#887A6D] leading-relaxed">
                แยกงานย่อย จัดความสำคัญ จัดหมวดตามวิชา และแนบลิงก์ Google Drive ของคุณได้สะดวก
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#342A23]">
                <Calendar className="w-4 h-4 text-[#795B45]" />
                <span>ปฏิทินไทยและโหมดโฟกัส</span>
              </div>
              <p className="text-xs text-[#887A6D] leading-relaxed">
                ดูเดดไลน์เวลาประเทศไทย (พ.ศ.) จับเวลา Pomodoro พร้อมเสียงบรรยากาศและเพลง MP3 ส่วนตัว
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#342A23]">
                <ShieldCheck className="w-4 h-4 text-[#795B45]" />
                <span>ส่วนตัวและฟรี 100%</span>
              </div>
              <p className="text-xs text-[#887A6D] leading-relaxed">
                ข้อมูลแยกเฉพาะบัญชีคุณ เลือกแชร์เฉพาะงานที่ต้องการเข้ากลุ่มเพื่อนผ่านลิงก์หรือ QR ได้
              </p>
            </div>
          </div>
        </section>

        {/* Right: Single clean café authentication card */}
        <section className="order-1 lg:order-2 lg:col-span-5">
          <div className="cafe-card p-6 sm:p-7 space-y-5 shadow-[0_14px_38px_-14px_rgba(69,51,38,0.12)]">
            {pendingJoin && (
              <div className="p-3.5 rounded-xl bg-[#FBF4E8] border border-[#E6D4B6] text-xs text-[#765629] leading-relaxed">
                คุณกำลังจะเข้าร่วมกลุ่มแชร์งานผ่านคำเชิญ กรุณาเข้าสู่ระบบหรือสมัครสมาชิก ระบบจะนำคุณกลับไปยืนยันอัตโนมัติ
              </div>
            )}

            <div className="space-y-1">
              <h2 className="text-xl font-semibold text-[#342A23]">
                {mode === 'login' && 'เข้าสู่ระบบ StudySpace'}
                {mode === 'register' && 'สมัครสมาชิกใหม่'}
                {mode === 'forgot' && 'กู้คืนรหัสผ่าน'}
              </h2>
              <p className="text-sm text-[#887A6D]">
                {mode === 'login' && 'ลงชื่อเข้าใช้เพื่อดูการบ้าน ตารางเรียน และบันทึกส่วนตัวของคุณ'}
                {mode === 'register' && 'ใช้เพียงชื่อที่แสดงและอีเมล ไม่ต้องใช้รหัสนักเรียนหรือเบอร์โทร'}
                {mode === 'forgot' && 'ระบุอีเมลที่ใช้สมัครเพื่อรับลิงก์ตั้งรหัสผ่านใหม่'}
              </p>
            </div>

            {mode !== 'forgot' && (
              <div className="space-y-3">
                {inAppBrowser && (
                  <div className="p-3 rounded-xl bg-[#FBF4E8] border border-[#E6D4B6] text-xs text-[#765629] leading-relaxed">
                    คุณกำลังเปิดผ่านเบราว์เซอร์ในแอป (เช่น LINE/Facebook) ซึ่งอาจบล็อกหน้าต่างเข้าสู่ระบบ Google แนะนำให้เปิดลิงก์ใน Safari หรือ Chrome โดยตรง หรือใช้อีเมลและรหัสผ่านด้านล่างแทน
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="gsi-material-button"
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin text-[#795B45]" /> : <GoogleMark />}
                  <span>เข้าสู่ระบบด้วย Google</span>
                </button>
                <div className="flex items-center gap-3 text-xs text-[#887A6D]">
                  <span className="flex-1 h-px bg-[#EEE7DD]" />
                  <span>หรือใช้อีเมล</span>
                  <span className="flex-1 h-px bg-[#EEE7DD]" />
                </div>
              </div>
            )}

            {/* Mode segmented control */}
            {mode !== 'forgot' && (
              <div className="grid grid-cols-2 gap-1 p-1 rounded-[10px] bg-[#F5F1EA]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                    setNotice(null);
                  }}
                  className={`cafe-press py-2 text-xs font-medium rounded-[8px] ${
                    mode === 'login'
                      ? 'bg-[#FFFEFB] text-[#342A23] shadow-xs'
                      : 'text-[#887A6D] hover:text-[#342A23]'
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
                  className={`cafe-press py-2 text-xs font-medium rounded-[8px] ${
                    mode === 'register'
                      ? 'bg-[#FFFEFB] text-[#342A23] shadow-xs'
                      : 'text-[#887A6D] hover:text-[#342A23]'
                  }`}
                >
                  สมัครสมาชิก
                </button>
              </div>
            )}

            <form onSubmit={handleEmailSubmit} className="space-y-4">
              {mode === 'register' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-name" className="block text-sm font-medium text-[#342A23]">
                    ชื่อที่ต้องการแสดง
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="เช่น ต้นข้าว หรือ กิตติพงศ์"
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm text-[#342A23] placeholder:text-[#887A6D]/60 focus:border-[#795B45] transition-colors outline-none"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="block text-sm font-medium text-[#342A23]">
                  อีเมล
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@school.ac.th"
                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm text-[#342A23] placeholder:text-[#887A6D]/60 focus:border-[#795B45] transition-colors outline-none"
                />
              </div>

              {mode !== 'forgot' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-password" className="block text-sm font-medium text-[#342A23]">
                    รหัสผ่าน
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="อย่างน้อย 6 ตัวอักษร"
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm text-[#342A23] placeholder:text-[#887A6D]/60 focus:border-[#795B45] transition-colors outline-none"
                  />
                </div>
              )}

              {mode === 'register' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-confirm" className="block text-sm font-medium text-[#342A23]">
                    ยืนยันรหัสผ่าน
                  </label>
                  <input
                    id="auth-confirm"
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="กรอกรหัสผ่านอีกครั้ง"
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm text-[#342A23] placeholder:text-[#887A6D]/60 focus:border-[#795B45] transition-colors outline-none"
                  />
                </div>
              )}

              {error && (
                <div className="p-3 rounded-[10px] bg-[#F9ECE9] border border-[#E6C5BE] text-xs text-[#95544B] leading-relaxed">
                  {error}
                </div>
              )}

              {notice && (
                <div className="p-3 rounded-[10px] bg-[#EEF3EC] border border-[#C8D7C4] text-xs text-[#4E6449] flex items-start gap-2 leading-relaxed">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{notice}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="cafe-press w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[10px] bg-[#795B45] hover:bg-[#453326] text-[#FFFEFB] text-sm font-medium shadow-xs disabled:opacity-60"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {mode === 'login' && 'เข้าสู่ระบบ'}
                {mode === 'register' && 'สมัครสมาชิก'}
                {mode === 'forgot' && 'ส่งลิงก์รีเซ็ตรหัสผ่าน'}
              </button>
            </form>

            <div className="flex items-center justify-between gap-2 text-xs text-[#887A6D] pt-1">
              {mode === 'login' ? (
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setError(null);
                    setNotice(null);
                  }}
                  className="hover:text-[#342A23] underline underline-offset-2"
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
                  className="hover:text-[#342A23] underline underline-offset-2"
                >
                  กลับไปเข้าสู่ระบบ
                </button>
              )}
              <span>ใช้งานฟรีบน Starter Tier</span>
            </div>
          </div>
        </section>
      </main>

      <footer className="w-full max-w-[1200px] mx-auto px-5 sm:px-6 py-4 text-xs text-[#887A6D] flex flex-wrap items-center justify-between gap-2">
        <span>StudySpace — สมุดวางแผนการบ้านและการเรียนส่วนตัว</span>
        <span>เชื่อมต่อ Firebase Authentication, Cloud Firestore และ Google Drive แบบไม่มีค่าใช้จ่าย</span>
      </footer>
    </div>
  );
};
