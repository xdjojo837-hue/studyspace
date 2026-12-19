import React, { useState } from 'react';
import { Copy, FolderKanban, Loader2, Plus, QrCode, UserPlus, Users } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { ROLE_LABELS_TH } from '../types';
import {
  createClassroomWithInvite,
  DEFAULT_COVER_IMAGES,
} from '../services/firestore/classroomService';
import { buildInvitationLink } from '../utils/invitations';
import { getThaiErrorMessage } from '../services/firebase/config';
import { EmptyState, LoadingRows, Modal, QrCodePanel } from '../components/ui/Common';

export const ClassroomsPage: React.FC = () => {
  const { user, profile, memberships, membershipsLoading, navigate, openClassroom, refreshMemberships, pushToast } = useApp();
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [coverImage, setCoverImage] = useState(DEFAULT_COVER_IMAGES[0]);
  const [createdShare, setCreatedShare] = useState<{
    classroomId: string;
    name: string;
    link: string;
    code: string;
  } | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim() || !subject.trim()) return;
    setCreating(true);
    try {
      const result = await createClassroomWithInvite(
        {
          uid: user.uid,
          displayName: profile?.displayName || user.displayName || 'เจ้าของกลุ่ม',
          photoURL: profile?.photoURL || user.photoURL || undefined,
        },
        {
          name,
          subject,
          description,
          gradeLevel,
          roomNumber,
          coverImage,
          capacity: 50,
        }
      );
      await refreshMemberships();
      const link = buildInvitationLink(window.location.origin, result.classroom.id, result.invitationToken);
      setCreateOpen(false);
      setName('');
      setSubject('');
      setDescription('');
      setGradeLevel('');
      setRoomNumber('');
      setCreatedShare({
        classroomId: result.classroom.id,
        name: result.classroom.name,
        link,
        code: result.inviteCode,
      });
      pushToast(`สร้างกลุ่ม "${result.classroom.name}" เรียบร้อยแล้ว`, 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setCreating(false);
    }
  };

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      pushToast(`คัดลอก${label}แล้ว`, 'success');
    } catch {
      pushToast('ไม่สามารถคัดลอกได้อัตโนมัติ กรุณาคัดลอกด้วยตนเอง', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#302820]">กลุ่มของฉัน</h2>
          <p className="text-sm text-[#87796C] mt-0.5">
            พื้นที่เสริมสำหรับแชร์การบ้านและนัดหมายกับเพื่อนในกลุ่มส่วนตัว (ไม่บังคับใช้) รองรับสูงสุด 50 คนต่อกลุ่ม
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('join')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#D9CFC2] bg-white text-sm font-medium text-[#302820] hover:bg-[#FAF7F2] transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4 text-[#8B6B52]" />
            เข้าร่วมกลุ่ม
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F] transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            สร้างกลุ่ม
          </button>
        </div>
      </div>

      {membershipsLoading ? (
        <LoadingRows count={3} />
      ) : memberships.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="w-6 h-6" />}
          title="คุณยังไม่ได้เข้าร่วมกลุ่มเรียนใด"
          description="ใช้งาน StudySpace แบบส่วนตัวได้เต็มรูปแบบ หรือสร้างกลุ่มส่วนตัวเพื่อแชร์การบ้านกับเพื่อนและใช้รหัสเชิญเข้าร่วม"
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F]"
              >
                <Plus className="w-4 h-4" />
                สร้างกลุ่ม
              </button>
              <button
                type="button"
                onClick={() => navigate('join')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#D9CFC2] bg-white text-sm font-medium text-[#302820] hover:bg-[#FAF7F2]"
              >
                <UserPlus className="w-4 h-4" />
                เข้าร่วมกลุ่ม
              </button>
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {memberships.map((m) => (
            <button
              key={m.classroomId}
              type="button"
              onClick={() => openClassroom(m.classroomId, 'sharedTasks')}
              className="group text-left bg-white border border-[#E0D7CB] rounded-2xl overflow-hidden hover:border-[#B18B6A] transition-colors flex flex-col"
            >
              <div className="aspect-[16/9] bg-[#EBE4DA] overflow-hidden">
                <img
                  src={m.coverImage || DEFAULT_COVER_IMAGES[0]}
                  alt={m.classroomName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs text-[#8B6B52] font-medium truncate">
                    {m.subject || 'ทั่วไป'}
                    {m.gradeLevel ? ` · ${m.gradeLevel}` : ''}
                  </p>
                  <h3 className="text-lg font-semibold text-[#302820] truncate">
                    {m.classroomName}
                  </h3>
                  <p className="text-xs text-[#87796C] truncate">
                    เจ้าของกลุ่ม: {m.teacherName || 'เจ้าของกลุ่ม'}
                    {m.roomNumber ? ` · ${m.roomNumber}` : ''}
                  </p>
                </div>
                <div className="pt-3 border-t border-[#F5F1EA] flex items-center justify-between text-xs text-[#87796C]">
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    {ROLE_LABELS_TH[m.role]}
                  </span>
                  <span className="font-medium text-[#8B6B52]">เปิดกลุ่ม →</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Create Group Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="สร้างกลุ่มเรียนใหม่"
        subtitle="ระบบจะสร้างลิงก์เชิญ รหัสกลุ่ม และ QR Code ให้ทันทีหลังสร้าง"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="cls-name" className="block text-sm font-medium text-[#302820]">
                ชื่อกลุ่ม *
              </label>
              <input
                id="cls-name"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="เช่น กลุ่มติวฟิสิกส์ก่อนสอบ หรือ แก๊งทำการบ้าน ม.4/4"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] text-sm focus:border-[#8B6B52] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cls-subject" className="block text-sm font-medium text-[#302820]">
                รายวิชา *
              </label>
              <input
                id="cls-subject"
                required
                maxLength={100}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="เช่น ฟิสิกส์เพิ่มเติม"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] text-sm focus:border-[#8B6B52] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cls-grade" className="block text-sm font-medium text-[#302820]">
                ระดับชั้น
              </label>
              <input
                id="cls-grade"
                maxLength={40}
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                placeholder="เช่น ม.4"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] text-sm focus:border-[#8B6B52] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cls-room" className="block text-sm font-medium text-[#302820]">
                แท็ก / สถานที่นัดพบ
              </label>
              <input
                id="cls-room"
                maxLength={40}
                value={roomNumber}
                onChange={(e) => setRoomNumber(e.target.value)}
                placeholder="เช่น ห้องสมุด หรือ ออนไลน์"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] text-sm focus:border-[#8B6B52] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-[#302820]">ความจุสูงสุด</label>
              <div className="px-3.5 py-2.5 rounded-lg border border-[#EBE4DA] bg-[#FAF7F2] text-sm text-[#87796C] tabular-nums">
                50 คน (รวมเจ้าของกลุ่มและสมาชิก)
              </div>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="cls-desc" className="block text-sm font-medium text-[#302820]">
                คำอธิบายกลุ่ม
              </label>
              <textarea
                id="cls-desc"
                rows={3}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="รายละเอียดวิชา เป้าหมายการอ่านหนังสือ หรือข้อตกลงในกลุ่ม"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] text-sm focus:border-[#8B6B52] outline-none resize-none"
              />
            </div>

            <div className="space-y-2 sm:col-span-2">
              <span className="block text-sm font-medium text-[#302820]">ภาพหน้าปกกลุ่ม</span>
              <div className="grid grid-cols-3 gap-2.5">
                {DEFAULT_COVER_IMAGES.map((img, i) => (
                  <button
                    key={img}
                    type="button"
                    onClick={() => setCoverImage(img)}
                    className={`rounded-lg overflow-hidden border-2 aspect-[16/9] transition-all ${
                      coverImage === img ? 'border-[#8B6B52]' : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={img}
                      alt={`ภาพปก ${i + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#EBE4DA]">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#E0D7CB] text-sm font-medium text-[#302820] hover:bg-[#F5F1EA]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F] disabled:opacity-60"
            >
              {creating && <Loader2 className="w-4 h-4 animate-spin" />}
              สร้างกลุ่ม
            </button>
          </div>
        </form>
      </Modal>

      {/* Immediate Share Modal After Creation */}
      <Modal
        open={Boolean(createdShare)}
        onClose={() => setCreatedShare(null)}
        title="สร้างกลุ่มสำเร็จ พร้อมเชิญเพื่อน"
        subtitle={createdShare?.name}
        maxWidth="max-w-lg"
      >
        {createdShare && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-[#FAF7F2] border border-[#EBE4DA]">
                <p className="text-xs text-[#87796C] mb-1">รหัสเข้าร่วมกลุ่ม</p>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-lg font-semibold tracking-wider text-[#302820]">
                    {createdShare.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText(createdShare.code, 'รหัสเชิญ')}
                    className="p-1.5 rounded-md hover:bg-[#EBE4DA] text-[#8B6B52]"
                    aria-label="คัดลอกรหัสเชิญ"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAF7F2] border border-[#EBE4DA] flex items-center justify-between">
                <div>
                  <p className="text-xs text-[#87796C] mb-1">สมาชิกปัจจุบัน</p>
                  <p className="text-lg font-semibold text-[#302820] tabular-nums">1 / 50 คน</p>
                </div>
                <QrCode className="w-6 h-6 text-[#8B6B52]" />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#87796C]">ลิงก์คำเชิญ (หมดอายุใน 7 วัน)</label>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={createdShare.link}
                  className="flex-1 px-3 py-2 rounded-lg border border-[#E0D7CB] bg-[#FAF7F2] text-xs text-[#302820]"
                />
                <button
                  type="button"
                  onClick={() => void copyText(createdShare.link, 'ลิงก์คำเชิญ')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#8B6B52] text-white text-xs font-medium hover:bg-[#74563F] shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  คัดลอก
                </button>
              </div>
            </div>

            <QrCodePanel value={createdShare.link} label={createdShare.name} code={createdShare.code} />

            <button
              type="button"
              onClick={() => {
                const cid = createdShare.classroomId;
                setCreatedShare(null);
                openClassroom(cid, 'sharedTasks');
              }}
              className="w-full py-2.5 rounded-lg bg-[#302820] text-white text-sm font-medium hover:bg-[#44392F] transition-colors"
            >
              เข้าสู่กลุ่มทันที
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
};
