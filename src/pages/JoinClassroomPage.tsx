import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Link2, Loader2, ShieldAlert, UserPlus } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { parseJoinInput } from '../utils/invitations';
import {
  joinClassroomWithInvitation,
  lookupInvitationByCode,
  lookupInvitationByToken,
  type InvitationPreview,
} from '../services/invitations/invitationService';
import { formatThaiDateTime } from '../utils/thaiDate';
import { getThaiErrorMessage } from '../services/firebase/config';

export const JoinClassroomPage: React.FC = () => {
  const {
    user,
    profile,
    pendingJoin,
    setPendingJoin,
    memberships,
    refreshMemberships,
    openClassroom,
    pushToast,
    notifyUser,
  } = useApp();

  const [input, setInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [joining, setJoining] = useState(false);
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const validateIntent = async (classId?: string, token?: string, code?: string) => {
    setError(null);
    setPreview(null);
    setChecking(true);
    try {
      let found: InvitationPreview | null = null;
      if (classId && token) {
        found = await lookupInvitationByToken(classId, token);
      } else if (code) {
        found = await lookupInvitationByCode(code);
      }
      if (!found) {
        setError('ไม่พบคำเชิญนี้ กรุณาตรวจสอบลิงก์หรือรหัสกลุ่มอีกครั้ง');
        return;
      }
      setPreview(found);
      if (found.state === 'revoked') {
        setError('ลิงก์คำเชิญนี้ถูกยกเลิกโดยเจ้าของกลุ่มแล้ว');
      } else if (found.state === 'expired') {
        setError('ลิงก์คำเชิญนี้หมดอายุแล้ว กรุณาขอลิงก์ใหม่จากเจ้าของกลุ่ม');
      }
    } catch (err) {
      setError(getThaiErrorMessage(err));
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    if (pendingJoin) {
      void validateIntent(
        pendingJoin.classroomId,
        pendingJoin.invitationToken,
        pendingJoin.inviteCode
      );
    }
  }, [pendingJoin]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseJoinInput(input);
    if (!parsed) {
      setError('รูปแบบรหัสหรือลิงก์ไม่ถูกต้อง กรุณากรอกรหัส 6-16 ตัวอักษร หรือวางลิงก์คำเชิญของ StudySpace');
      return;
    }
    await validateIntent(parsed.classroomId, parsed.invitationToken, parsed.inviteCode);
  };

  const alreadyMember = preview
    ? memberships.some((m) => m.classroomId === preview.classroomId)
    : false;

  const handleConfirmJoin = async () => {
    if (!user || !preview || preview.state !== 'active') return;
    setJoining(true);
    setError(null);
    try {
      const joined = await joinClassroomWithInvitation({
        classroomId: preview.classroomId,
        invitationToken: preview.invitationToken,
        user: {
          uid: user.uid,
          displayName: profile?.displayName || user.displayName || 'สมาชิก',
          photoURL: profile?.photoURL || user.photoURL || undefined,
        },
      });
      setPendingJoin(null);
      await refreshMemberships();
      await notifyUser(
        `เข้าร่วมกลุ่ม ${joined.classroomName} สำเร็จ`,
        'คุณสามารถดูงานแชร์ กระดานคุย และไฟล์แชร์ในกลุ่มได้ทันที',
        'invitation',
        joined.classroomId
      );
      pushToast(`เข้าร่วมกลุ่ม "${joined.classroomName}" สำเร็จแล้ว`, 'success');
      openClassroom(joined.classroomId, 'sharedTasks');
    } catch (err) {
      setError(getThaiErrorMessage(err));
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-semibold text-[#302820]">เข้าร่วมกลุ่มเรียน</h2>
        <p className="text-sm text-[#87796C]">
          กรอกรหัสเชิญ 8 หลักหรือวางลิงก์คำเชิญจากเพื่อนหรือเจ้าของกลุ่ม ผู้ที่เข้าร่วมผ่านคำเชิญจะได้รับสิทธิ์เป็นสมาชิกกลุ่มโดยอัตโนมัติ
        </p>
      </div>

      <form onSubmit={handleLookup} className="bg-white border border-[#E0D7CB] rounded-2xl p-6 space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="join-input" className="block text-sm font-medium text-[#302820]">
            รหัสกลุ่ม หรือ ลิงก์คำเชิญ
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              id="join-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="เช่น K7P9M2XQ หรือวาง https://.../join?class=...&invite=..."
              className="flex-1 px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] text-sm text-[#302820] focus:border-[#8B6B52] outline-none"
            />
            <button
              type="submit"
              disabled={checking || !input.trim()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F] disabled:opacity-50 shrink-0"
            >
              {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
              ตรวจสอบ
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-[#87796C]">
          <span className="inline-flex items-center gap-1.5">
            <Link2 className="w-3.5 h-3.5 text-[#8B6B52]" />
            รองรับลิงก์คำเชิญและรหัสสั้น
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-[#8B6B52]" />
            จำกัดไม่เกิน 50 คนต่อกลุ่ม
          </span>
        </div>
      </form>

      {checking && (
        <div className="bg-white border border-[#E0D7CB] rounded-2xl p-6 flex items-center justify-center gap-3 text-sm text-[#87796C]">
          <Loader2 className="w-5 h-5 animate-spin text-[#8B6B52]" />
          กำลังตรวจสอบคำเชิญ...
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-[#F9ECEA] border border-[#E6C5C1] text-sm text-[#9B4B44] leading-relaxed">
          {error}
        </div>
      )}

      {preview && (
        <div className="bg-white border border-[#E0D7CB] rounded-2xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#8B6B52]">
                {preview.subject || 'กลุ่มเรียน StudySpace'}
                {preview.gradeLevel ? ` · ${preview.gradeLevel}` : ''}
              </p>
              <h3 className="text-xl font-semibold text-[#302820]">{preview.classroomName}</h3>
              <p className="text-sm text-[#87796C]">
                เจ้าของกลุ่ม: {preview.teacherName || 'เจ้าของกลุ่ม'}
                {preview.roomNumber ? ` · ${preview.roomNumber}` : ''}
              </p>
            </div>
            <span
              className={`text-xs font-medium whitespace-nowrap ${
                preview.state === 'active' ? 'text-[#4F7259]' : 'text-[#9B4B44]'
              }`}
            >
              {preview.state === 'active'
                ? 'ใช้งานได้'
                : preview.state === 'revoked'
                ? 'ถูกยกเลิก'
                : 'หมดอายุ'}
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-[#FAF7F2] border border-[#EBE4DA] text-xs text-[#87796C] space-y-1">
            <p className="tabular-nums">รหัสเชิญ: <span className="font-mono font-semibold text-[#302820]">{preview.code}</span></p>
            <p className="tabular-nums">หมดอายุ: {formatThaiDateTime(preview.expiresAt)}</p>
            <p>บทบาทเมื่อเข้าร่วม: สมาชิกกลุ่ม</p>
          </div>

          {alreadyMember ? (
            <button
              type="button"
              onClick={() => {
                setPendingJoin(null);
                openClassroom(preview.classroomId, 'sharedTasks');
              }}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#4F7259] text-white text-sm font-medium hover:bg-[#3F5C47]"
            >
              <CheckCircle2 className="w-4 h-4" />
              คุณเป็นสมาชิกอยู่แล้ว — เปิดกลุ่ม
            </button>
          ) : (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setPendingJoin(null);
                  setPreview(null);
                  setError(null);
                }}
                className="flex-1 py-2.5 rounded-lg border border-[#E0D7CB] text-sm font-medium text-[#302820] hover:bg-[#F5F1EA]"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={joining || preview.state !== 'active'}
                onClick={handleConfirmJoin}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F] disabled:opacity-50"
              >
                {joining ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                ยืนยันเข้าร่วมกลุ่ม
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
