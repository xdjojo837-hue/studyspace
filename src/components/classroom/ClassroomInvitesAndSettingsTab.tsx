import React, { useEffect, useState } from 'react';
import {
  Ban,
  Copy,
  Loader2,
  LogOut,
  Plus,
  QrCode,
  Share2,
  Trash2,
} from 'lucide-react';
import type { Classroom, ClassroomMember, ClassroomRole, Invitation } from '../../types';
import {
  createClassroomInvitation,
  listClassroomInvitations,
  revokeClassroomInvitation,
} from '../../services/invitations/invitationService';
import {
  deleteClassroom,
  leaveClassroom,
  transferClassroomOwnership,
  updateClassroomSettings,
} from '../../services/firestore/classroomService';
import { buildInvitationLink, getInvitationState } from '../../utils/invitations';
import { formatThaiDateTime, toJsDate } from '../../utils/thaiDate';
import { ConfirmDialog, Modal, QrCodePanel } from '../ui/Common';
import { useApp } from '../../contexts/AppContext';
import { getThaiErrorMessage } from '../../services/firebase/config';

export const ClassroomInvitesAndSettingsTab: React.FC<{
  classroom: Classroom;
  role: ClassroomRole;
  members: ClassroomMember[];
  onRefresh: () => Promise<void>;
}> = ({ classroom, role, members, onRefresh }) => {
  const { user, navigate, refreshMemberships, pushToast } = useApp();
  const isOwner = role === 'owner';
  const isStaff = role === 'owner' || role === 'teacher' || role === 'admin';

  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [inviteDays, setInviteDays] = useState<1 | 7 | 30>(7);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [qrInvite, setQrInvite] = useState<Invitation | null>(null);

  // Settings form (Owner only)
  const [name, setName] = useState(classroom.name);
  const [subject, setSubject] = useState(classroom.subject);
  const [gradeLevel, setGradeLevel] = useState(classroom.gradeLevel || '');
  const [roomNumber, setRoomNumber] = useState(classroom.roomNumber || '');
  const [description, setDescription] = useState(classroom.description || '');
  const [allowComments, setAllowComments] = useState(classroom.allowStudentComments !== false);
  const [allowLate, setAllowLate] = useState(classroom.allowLateSubmission !== false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [transferTarget, setTransferTarget] = useState('');

  const [leaveConfirm, setLeaveConfirm] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);

  const loadInvites = async () => {
    if (!isStaff) return;
    try {
      const list = await listClassroomInvitations(classroom.id);
      setInvitations(list);
    } catch {
      // Ignore if unauthorized
    }
  };

  useEffect(() => {
    void loadInvites();
  }, [classroom.id, isStaff]);

  const handleGenerateInvite = async () => {
    if (!user) return;
    setCreatingInvite(true);
    try {
      const created = await createClassroomInvitation(classroom, user.uid, inviteDays);
      setInvitations((prev) => [created, ...prev]);
      pushToast(`สร้างคำเชิญใหม่ (หมดอายุ ${inviteDays} วัน) เรียบร้อยแล้ว`, 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleRevoke = async (inv: Invitation) => {
    try {
      await revokeClassroomInvitation(classroom.id, inv);
      setInvitations((prev) =>
        prev.map((i) => (i.token === inv.token ? { ...i, status: 'revoked' } : i))
      );
      pushToast('ยกเลิกลิงก์คำเชิญแล้ว ไม่สามารถใช้เข้าร่วมได้อีก', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    }
  };

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      pushToast(`คัดลอก${label}แล้ว`, 'success');
    } catch {
      pushToast('ไม่สามารถคัดลอกได้ กรุณาคัดลอกด้วยตนเอง', 'error');
    }
  };

  const nativeShare = async (inv: Invitation) => {
    const link = buildInvitationLink(window.location.origin, classroom.id, inv.token);
    if (navigator.share) {
      try {
        await navigator.share({
          title: `เชิญเข้ากลุ่ม ${classroom.name}`,
          text: `รหัสเข้าร่วม: ${inv.code} — กลุ่ม ${classroom.name} บน StudySpace`,
          url: link,
        });
      } catch {
        // cancelled
      }
    } else {
      await copy(link, 'ลิงก์คำเชิญ');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isOwner) return;
    setSavingSettings(true);
    try {
      await updateClassroomSettings(classroom.id, user.uid, {
        name,
        subject,
        gradeLevel,
        roomNumber,
        description,
        allowStudentComments: allowComments,
        allowLateSubmission: allowLate,
      });
      await onRefresh();
      await refreshMemberships();
      pushToast('บันทึกการตั้งค่ากลุ่มเรียบร้อยแล้ว', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTransferOwnership = async () => {
    if (!user || !transferTarget) return;
    try {
      await transferClassroomOwnership(classroom.id, user.uid, transferTarget);
      setTransferTarget('');
      await onRefresh();
      await refreshMemberships();
      pushToast('โอนสิทธิ์เจ้าของกลุ่มเรียบร้อยแล้ว', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    }
  };

  const handleLeave = async () => {
    if (!user) return;
    try {
      await leaveClassroom(classroom.id, user.uid);
      await refreshMemberships();
      pushToast(`ออกจากกลุ่ม "${classroom.name}" แล้ว`, 'success');
      navigate('groups');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setLeaveConfirm(false);
    }
  };

  const handleDelete = async () => {
    if (!user) return;
    try {
      await deleteClassroom(classroom.id, user.uid);
      await refreshMemberships();
      pushToast('ลบกลุ่มเรียบร้อยแล้ว', 'success');
      navigate('groups');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setDeleteConfirm(false);
    }
  };

  const otherMembers = members.filter((m) => m.uid !== user?.uid);

  return (
    <div className="space-y-6">
      {/* Invitation Sharing Panel (Staff) */}
      {isStaff && (
        <section className="bg-white border border-[#E6DED3] rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-semibold text-[#342A23]">เชิญเพื่อนเข้ากลุ่ม</h3>
              <p className="text-xs text-[#887A6D] mt-0.5 tabular-nums">
                สมาชิกปัจจุบัน {classroom.memberCount} / {classroom.capacity} คน (เหลือที่ว่าง {Math.max(0, classroom.capacity - classroom.memberCount)} ที่)
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <select
                value={inviteDays}
                onChange={(e) => setInviteDays(Number(e.target.value) as 1 | 7 | 30)}
                aria-label="อายุลิงก์คำเชิญ"
                className="px-3 py-2 rounded-lg border border-[#E6DED3] bg-white text-xs font-medium text-[#342A23]"
              >
                <option value={1}>หมดอายุใน 1 วัน</option>
                <option value={7}>หมดอายุใน 7 วัน</option>
                <option value={30}>หมดอายุใน 30 วัน</option>
              </select>
              <button
                type="button"
                disabled={creatingInvite}
                onClick={() => void handleGenerateInvite()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#795B45] text-white text-xs font-medium hover:bg-[#453326] disabled:opacity-60 whitespace-nowrap"
              >
                {creatingInvite ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                สร้างคำเชิญใหม่
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#EEE7DD] border border-[#E6DED3] rounded-xl overflow-hidden">
            {invitations.length === 0 ? (
              <p className="p-6 text-center text-sm text-[#887A6D]">
                ยังไม่มีลิงก์คำเชิญ กด "สร้างคำเชิญใหม่" เพื่อสร้างลิงก์ รหัส และ QR Code
              </p>
            ) : (
              invitations.map((inv) => {
                const state = getInvitationState(inv.status, toJsDate(inv.expiresAt));
                const link = buildInvitationLink(window.location.origin, classroom.id, inv.token);
                return (
                  <div
                    key={inv.token}
                    className="p-4 bg-white flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-sm text-[#342A23]">{inv.code}</span>
                        <span>·</span>
                        <span
                          className={
                            state === 'active'
                              ? 'text-[#71866C] font-medium'
                              : 'text-[#B66D62] font-medium'
                          }
                        >
                          {state === 'active' ? 'ใช้งานได้' : state === 'revoked' ? 'ถูกยกเลิก' : 'หมดอายุ'}
                        </span>
                        <span className="text-[#887A6D] tabular-nums">
                          · หมดอายุ {formatThaiDateTime(inv.expiresAt)}
                        </span>
                      </div>
                      <p className="text-xs text-[#887A6D] truncate">{link}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void copy(inv.code, 'รหัสเชิญ')}
                        className="px-2.5 py-1.5 rounded-lg border border-[#D9CFC2] text-xs font-medium text-[#342A23] hover:bg-[#FAF6F0]"
                      >
                        คัดลอกรหัส
                      </button>
                      <button
                        type="button"
                        onClick={() => void copy(link, 'ลิงก์คำเชิญ')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D9CFC2] text-xs font-medium text-[#342A23] hover:bg-[#FAF6F0]"
                      >
                        <Copy className="w-3 h-3" />
                        ลิงก์
                      </button>
                      <button
                        type="button"
                        onClick={() => setQrInvite(inv)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D9CFC2] text-xs font-medium text-[#342A23] hover:bg-[#FAF6F0]"
                      >
                        <QrCode className="w-3.5 h-3.5 text-[#795B45]" />
                        QR
                      </button>
                      <button
                        type="button"
                        onClick={() => void nativeShare(inv)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D9CFC2] text-xs font-medium text-[#342A23] hover:bg-[#FAF6F0]"
                        aria-label="แชร์ลิงก์คำเชิญ"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                      {state === 'active' && (
                        <button
                          type="button"
                          onClick={() => void handleRevoke(inv)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6C5C1] text-xs font-medium text-[#B66D62] hover:bg-[#F9ECEA]"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          ยกเลิก
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* Owner Settings */}
      {isOwner && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white border border-[#E6DED3] rounded-2xl p-6 space-y-4"
        >
          <h3 className="text-lg font-semibold text-[#342A23]">ตั้งค่ากลุ่ม</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#342A23]">ชื่อกลุ่ม</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#342A23]">รายวิชา / หัวข้อ</label>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#342A23]">ระดับชั้น</label>
              <input
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#342A23]">แท็ก / สถานที่นัดพบ</label>
              <input
                value={roomNumber}
                onChange={(e) => setRoomNumber(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-sm font-medium text-[#342A23]">คำอธิบาย</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm resize-none"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 pt-1">
            <label className="inline-flex items-center gap-2 text-sm text-[#342A23]">
              <input
                type="checkbox"
                checked={allowComments}
                onChange={(e) => setAllowComments(e.target.checked)}
                className="accent-[#795B45]"
              />
              อนุญาตให้สมาชิกแสดงความคิดเห็นในกระดานคุย
            </label>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#795B45] text-white text-sm font-medium hover:bg-[#453326] disabled:opacity-60"
            >
              {savingSettings && <Loader2 className="w-4 h-4 animate-spin" />}
              บันทึกการตั้งค่า
            </button>
          </div>
        </form>
      )}

      {/* Ownership Transfer & Danger Zone */}
      <section className="bg-white border border-[#E6DED3] rounded-2xl p-6 space-y-5">
        <h3 className="text-base font-semibold text-[#342A23]">การจัดการสิทธิ์และการออกจากกลุ่ม</h3>
        {isOwner && otherMembers.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <select
              value={transferTarget}
              onChange={(e) => setTransferTarget(e.target.value)}
              aria-label="เลือกสมาชิกที่ต้องการโอนสิทธิ์"
              className="flex-1 px-3 py-2 rounded-lg border border-[#E6DED3] bg-white text-sm"
            >
              <option value="">เลือกสมาชิกเพื่อโอนสิทธิ์เจ้าของกลุ่ม...</option>
              {otherMembers.map((m) => (
                <option key={m.uid} value={m.uid}>
                  {m.displayName}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!transferTarget}
              onClick={() => void handleTransferOwnership()}
              className="px-4 py-2 rounded-lg border border-[#D9CFC2] text-sm font-medium text-[#342A23] hover:bg-[#FAF6F0] disabled:opacity-50"
            >
              โอนสิทธิ์เจ้าของ
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#F5F1EA]">
          {!isOwner ? (
            <button
              type="button"
              onClick={() => setLeaveConfirm(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#E6C5C1] text-sm font-medium text-[#B66D62] hover:bg-[#F9ECEA]"
            >
              <LogOut className="w-4 h-4" />
              ออกจากกลุ่ม
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setDeleteConfirm(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#B66D62] text-white text-sm font-medium hover:bg-[#823D37]"
            >
              <Trash2 className="w-4 h-4" />
              ลบกลุ่มถาวร
            </button>
          )}
        </div>
      </section>

      <Modal
        open={Boolean(qrInvite)}
        onClose={() => setQrInvite(null)}
        title="QR Code เข้าร่วมกลุ่ม"
        subtitle={classroom.name}
        maxWidth="max-w-sm"
      >
        {qrInvite && (
          <QrCodePanel
            value={buildInvitationLink(window.location.origin, classroom.id, qrInvite.token)}
            label={classroom.name}
            code={qrInvite.code}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={leaveConfirm}
        title="ยืนยันออกจากกลุ่ม"
        description={`ต้องการออกจากกลุ่ม "${classroom.name}" ใช่หรือไม่ คุณจะต้องใช้คำเชิญใหม่หากต้องการเข้าร่วมอีกครั้ง`}
        confirmLabel="ออกจากกลุ่ม"
        onConfirm={() => void handleLeave()}
        onCancel={() => setLeaveConfirm(false)}
      />

      <ConfirmDialog
        open={deleteConfirm}
        title="ยืนยันการลบกลุ่ม"
        description={`ต้องการลบกลุ่ม "${classroom.name}" ใช่หรือไม่ ข้อมูลกลุ่มหลักจะถูกลบออก`}
        confirmLabel="ลบกลุ่ม"
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteConfirm(false)}
      />
    </div>
  );
};
