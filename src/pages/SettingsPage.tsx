import React, { useEffect, useState } from 'react';
import { Bell, HardDrive, Loader2, LogOut, ShieldCheck, Trash2, Unlink } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  connectGoogleDriveAccess,
  deleteAccountData,
  updateUserProfileData,
} from '../services/authentication/authService';
import { disconnectGoogleDrive } from '../services/google-drive/driveService';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
} from '../services/notifications/notificationService';
import { formatThaiDate } from '../utils/thaiDate';
import { ConfirmDialog } from '../components/ui/Common';
import { getThaiErrorMessage } from '../services/firebase/config';

export const SettingsPage: React.FC = () => {
  const { user, profile, memberships, driveConnected, refreshProfile, refreshDriveStatus, signOut, pushToast } = useApp();
  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || '');
  const [saving, setSaving] = useState(false);
  const [driveBusy, setDriveBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notifPerm, setNotifPerm] = useState(() => getBrowserNotificationPermission());

  useEffect(() => {
    const nextName = profile?.displayName || user?.displayName || '';
    if (nextName) {
      setDisplayName((prev) => (prev ? prev : nextName));
    }
  }, [profile?.displayName, user?.displayName]);

  const ownedGroupsCount = memberships.filter((m) => m.role === 'owner').length;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !displayName.trim()) return;
    setSaving(true);
    try {
      await updateUserProfileData(user.uid, { displayName });
      await refreshProfile();
      pushToast('อัปเดตชื่อที่แสดงเรียบร้อยแล้ว', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleBrowserNotif = async () => {
    if (!user) return;
    try {
      if (notifPerm === 'granted') {
        const nextEnabled = !profile?.browserNotifications;
        await updateUserProfileData(user.uid, { browserNotifications: nextEnabled });
        await refreshProfile();
        pushToast(
          nextEnabled
            ? 'เปิดการแจ้งเตือนผ่านเบราว์เซอร์ขณะเปิดแอปแล้ว'
            : 'ปิดการแจ้งเตือนผ่านเบราว์เซอร์แล้ว',
          nextEnabled ? 'success' : 'info'
        );
        return;
      }
      const perm = await requestBrowserNotificationPermission();
      setNotifPerm(perm);
      if (perm === 'granted') {
        await updateUserProfileData(user.uid, { browserNotifications: true });
        await refreshProfile();
        pushToast('เปิดการแจ้งเตือนผ่านเบราว์เซอร์ขณะเปิดแอปแล้ว', 'success');
      } else if (perm === 'denied') {
        pushToast('เบราว์เซอร์ไม่อนุญาตการแจ้งเตือน กรุณาอนุญาตในการตั้งค่าเว็บไซต์', 'error');
      }
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    }
  };

  const handleConnectDrive = async () => {
    setDriveBusy(true);
    try {
      await connectGoogleDriveAccess();
      refreshDriveStatus();
      pushToast('เชื่อมต่อ Google Drive (สิทธิ์ drive.file) สำเร็จ', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDisconnectDrive = async () => {
    setDriveBusy(true);
    try {
      await disconnectGoogleDrive();
      refreshDriveStatus();
      pushToast('ยกเลิกการเชื่อมต่อ Google Drive ในเซสชันนี้แล้ว', 'info');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (ownedGroupsCount > 0) {
      pushToast(`กรุณาโอนสิทธิ์หรือลบกลุ่มที่คุณเป็นเจ้าของ (${ownedGroupsCount} กลุ่ม) ก่อนลบบัญชี`, 'error');
      setDeleteOpen(false);
      return;
    }
    setDeleting(true);
    try {
      await deleteAccountData();
      pushToast('ลบบัญชีผู้ใช้เรียบร้อยแล้ว', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-semibold text-[#302820]">ตั้งค่าบัญชีและความเป็นส่วนตัว</h2>
        <p className="text-sm text-[#87796C]">จัดการข้อมูลส่วนตัว การเชื่อมต่อ Google Drive และการแจ้งเตือน</p>
      </div>

      {/* Profile Settings */}
      <form onSubmit={handleSaveProfile} className="bg-white border border-[#E0D7CB] rounded-2xl p-6 space-y-4">
        <h3 className="text-base font-semibold text-[#302820]">ข้อมูลโปรไฟล์</h3>
        <div className="space-y-1.5 max-w-md">
          <label className="text-sm font-medium text-[#302820]">ชื่อที่แสดง</label>
          <input
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] text-sm"
          />
        </div>
        <div className="text-xs text-[#87796C] space-y-1 pt-1">
          <p>อีเมล (มองเห็นเฉพาะคุณ): <span className="text-[#302820]">{user?.email}</span></p>
          {profile?.createdAt && <p className="tabular-nums">วันที่เริ่มใช้งาน: {formatThaiDate(profile.createdAt)}</p>}
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F] disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            บันทึกโปรไฟล์
          </button>
        </div>
      </form>

      {/* Google Drive Connection */}
      <section className="bg-white border border-[#E0D7CB] rounded-2xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-[#8B6B52]" />
              <h3 className="text-base font-semibold text-[#302820]">การเชื่อมต่อ Google Drive</h3>
            </div>
            <p className="text-xs text-[#87796C] leading-relaxed">
              คุณสามารถวางลิงก์ Google Drive / Docs / Sheets / Slides ได้ทันทีโดยไม่ต้องเชื่อมต่อ OAuth หากต้องการอัปโหลดหรือเลือกไฟล์จากแอป StudySpace จะใช้สิทธิ์แคบที่สุด (drive.file) และเก็บโทเค็นไว้ในหน่วยความจำเท่านั้น
            </p>
            <p className="text-xs text-[#A27136]">
              หมายเหตุ: การแชร์ลิงก์ไฟล์ในแอปไม่เปลี่ยนสิทธิ์การเข้าถึงบน Google Drive อัตโนมัติ กรุณาตั้งสิทธิ์แชร์ใน Drive ก่อนส่งให้เพื่อน
            </p>
          </div>
          <span
            className={`text-xs font-medium whitespace-nowrap ${
              driveConnected ? 'text-[#4F7259]' : 'text-[#87796C]'
            }`}
          >
            {driveConnected ? 'เชื่อมต่อแล้ว' : 'ยังไม่เชื่อมต่อ'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {!driveConnected ? (
            <button
              type="button"
              disabled={driveBusy}
              onClick={() => void handleConnectDrive()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F]"
            >
              {driveBusy && <Loader2 className="w-4 h-4 animate-spin" />}
              เชื่อมต่อ Google Drive (ไม่บังคับ)
            </button>
          ) : (
            <button
              type="button"
              disabled={driveBusy}
              onClick={() => void handleDisconnectDrive()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#D9CFC2] text-sm font-medium text-[#302820] hover:bg-[#FAF7F2]"
            >
              <Unlink className="w-4 h-4" />
              ยกเลิกการเชื่อมต่อ
            </button>
          )}
        </div>
      </section>

      {/* Notification Preferences */}
      <section className="bg-white border border-[#E0D7CB] rounded-2xl p-6 space-y-3">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#8B6B52]" />
          <h3 className="text-base font-semibold text-[#302820]">การแจ้งเตือน</h3>
        </div>
        <p className="text-xs text-[#87796C] leading-relaxed">
          รองรับการแจ้งเตือนในแอปและการแจ้งเตือนเบราว์เซอร์ขณะเปิด StudySpace (ปิดชั่วคราวอัตโนมัติระหว่างอยู่ในโหมดล็อกสมาธิ และไม่สามารถบล็อกการแจ้งเตือนจากระบบปฏิบัติการได้)
        </p>
        <div className="flex items-center justify-between gap-3 pt-1">
          <span className="text-sm text-[#302820]">
            สถานะเบราว์เซอร์:{' '}
            <span className="font-medium">
              {notifPerm === 'granted'
                ? 'อนุญาตแล้ว'
                : notifPerm === 'denied'
                ? 'ถูกบล็อก'
                : notifPerm === 'unsupported'
                ? 'ไม่รองรับ'
                : 'ยังไม่ได้ตั้งค่า'}
            </span>
          </span>
          {notifPerm !== 'unsupported' && (
            <button
              type="button"
              onClick={() => void handleToggleBrowserNotif()}
              className="px-4 py-2 rounded-lg border border-[#D9CFC2] text-xs font-medium text-[#302820] hover:bg-[#FAF7F2] whitespace-nowrap"
            >
              {notifPerm === 'granted'
                ? profile?.browserNotifications
                  ? 'ปิดการแจ้งเตือน'
                  : 'เปิดการแจ้งเตือน'
                : 'เปิดการแจ้งเตือนเบราว์เซอร์'}
            </button>
          )}
        </div>
      </section>

      {/* Privacy & Zero-Cost Summary */}
      <section className="bg-white border border-[#E0D7CB] rounded-2xl p-6 space-y-2.5 text-xs text-[#87796C] leading-relaxed">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#302820]">
          <ShieldCheck className="w-4 h-4 text-[#4F7259]" />
          <span>ความเป็นส่วนตัวและการใช้งานฟรี 100%</span>
        </div>
        <p>• การบ้าน รายวิชา บันทึก และประวัติโฟกัสทั้งหมดเป็นข้อมูลส่วนตัวที่เข้าถึงได้เฉพาะบัญชีของคุณ</p>
        <p>• อีเมลส่วนตัวของคุณจะไม่ถูกแสดงให้สมาชิกคนอื่นในกลุ่มเพื่อนเห็น</p>
        <p>• ใช้งานเฉพาะ Firebase Authentication, Cloud Firestore (Starter Tier) และ Google Drive ของผู้ใช้ ไม่มีบัตรเครดิต ไม่มี Firebase Storage ไม่มี Cloud Functions และไม่มี AI API</p>
      </section>

      {/* Account Actions */}
      <section className="bg-white border border-[#E0D7CB] rounded-2xl p-6 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#D9CFC2] text-sm font-medium text-[#302820] hover:bg-[#FAF7F2]"
        >
          <LogOut className="w-4 h-4" />
          ออกจากระบบ
        </button>
        <button
          type="button"
          onClick={() => setDeleteOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E6C5C1] text-sm font-medium text-[#9B4B44] hover:bg-[#F9ECEA]"
        >
          <Trash2 className="w-4 h-4" />
          ลบบัญชีผู้ใช้
        </button>
      </section>

      <ConfirmDialog
        open={deleteOpen}
        title="ยืนยันการลบบัญชีผู้ใช้"
        description="ข้อมูลโปรไฟล์และบัญชีเข้าสู่ระบบของคุณจะถูกลบถาวร หากคุณยังเป็นเจ้าของกลุ่มแชร์งาน กรุณาโอนสิทธิ์หรือลบกลุ่มก่อนดำเนินการ"
        confirmLabel="ลบบัญชีถาวร"
        loading={deleting}
        onConfirm={() => void handleDeleteAccount()}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
};
