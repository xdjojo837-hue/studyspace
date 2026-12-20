import React, { useEffect, useMemo, useState } from 'react';
import { LayoutGrid, Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { TimetableSlot } from '../types';
import { SUBJECT_COLORS, THAI_DAY_NAMES } from '../types';
import {
  deleteTimetableSlot,
  listTimetableSlots,
  saveTimetableSlot,
} from '../services/firestore/academicService';
import {
  EmptyState,
  LoadingRows,
  Modal,
  PrimaryButton,
  SecondaryButton,
} from '../components/ui/Common';
import { getThaiErrorMessage } from '../services/firebase/config';

const DISPLAY_DAYS = [1, 2, 3, 4, 5, 6, 0];

function getBangkokNowParts(): { dayOfWeek: number; hhmm: string } {
  const now = new Date();
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Bangkok',
    weekday: 'short',
  }).format(now);
  const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const hhmm = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
  return { dayOfWeek: map[weekday] ?? now.getDay(), hhmm };
}

export const TimetablePage: React.FC = () => {
  const { user, subjects, pushToast } = useApp();
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TimetableSlot | null>(null);
  const [saving, setSaving] = useState(false);
  const [nowParts, setNowParts] = useState(getBangkokNowParts);

  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [startTime, setStartTime] = useState('08:30');
  const [endTime, setEndTime] = useState('09:20');
  const [subjectId, setSubjectId] = useState('');
  const [subject, setSubject] = useState('');
  const [color, setColor] = useState(SUBJECT_COLORS[0].value);
  const [room, setRoom] = useState('');
  const [teacherName, setTeacherName] = useState('');

  const subjectById = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  useEffect(() => {
    const id = window.setInterval(() => setNowParts(getBangkokNowParts()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const list = await listTimetableSlots(user.uid);
      setSlots(list);
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [user]);

  const openCreate = () => {
    setEditing(null);
    setDayOfWeek(nowParts.dayOfWeek || 1);
    setStartTime('08:30');
    setEndTime('09:20');
    setSubjectId('');
    setSubject('');
    setColor(SUBJECT_COLORS[0].value);
    setRoom('');
    setTeacherName('');
    setModalOpen(true);
  };

  const openEdit = (slot: TimetableSlot) => {
    setEditing(slot);
    setDayOfWeek(slot.dayOfWeek);
    setStartTime(slot.startTime);
    setEndTime(slot.endTime);
    setSubjectId(slot.subjectId || '');
    setSubject(slot.subject);
    setColor(slot.color || SUBJECT_COLORS[0].value);
    setRoom(slot.room || '');
    setTeacherName(slot.teacherName || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !subject.trim()) return;
    setSaving(true);
    try {
      const linked = subjectId ? subjectById.get(subjectId) : undefined;
      await saveTimetableSlot(user.uid, {
        id: editing?.id,
        dayOfWeek,
        startTime,
        endTime,
        subject: subject.trim(),
        subjectId: linked?.id ?? '',
        color: linked?.color || color,
        room,
        teacherName,
      });
      setModalOpen(false);
      await load();
      pushToast(editing ? 'อัปเดตคาบเรียนแล้ว' : 'เพิ่มคาบเรียนเรียบร้อยแล้ว', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#342A23] tracking-tight">ตารางเรียนประจำสัปดาห์</h2>
          <p className="text-sm text-[#887A6D]">
            แยกชัดเจนจากกำหนดส่งการบ้าน พร้อมไฮไลต์วันและคาบเรียนปัจจุบันตามเวลาประเทศไทย
          </p>
        </div>
        <PrimaryButton onClick={openCreate}>
          <Plus className="w-4 h-4" />
          เพิ่มคาบเรียน
        </PrimaryButton>
      </div>

      {loading ? (
        <LoadingRows count={4} />
      ) : slots.length === 0 ? (
        <EmptyState
          icon={<LayoutGrid className="w-6 h-6" />}
          title="ยังไม่มีคาบเรียนในตาราง"
          description="เพิ่มวิชาที่เรียนในแต่ละวัน พร้อมผูกสีประจำวิชาเพื่อดูตารางเรียนส่วนตัวได้สะดวก"
          action={<PrimaryButton onClick={openCreate}>เพิ่มคาบเรียนแรก</PrimaryButton>}
        />
      ) : (
        <div className="space-y-4">
          {DISPLAY_DAYS.map((day) => {
            const daySlots = slots
              .filter((s) => s.dayOfWeek === day)
              .sort((a, b) => a.startTime.localeCompare(b.startTime));
            if (daySlots.length === 0) return null;
            const isToday = day === nowParts.dayOfWeek;
            return (
              <section
                key={day}
                className={`cafe-card overflow-hidden ${
                  isToday ? 'border-[#B58B68] shadow-[0_6px_20px_-8px_rgba(121,91,69,0.18)]' : ''
                }`}
              >
                <div
                  className={`px-5 py-3 border-b flex items-center justify-between gap-2 ${
                    isToday
                      ? 'bg-[#F3EBE0] border-[#E0D2C0]'
                      : 'bg-[#FAF6F0] border-[#EEE7DD]'
                  }`}
                >
                  <h3 className="text-sm font-semibold text-[#342A23]">
                    วัน{THAI_DAY_NAMES[day]}
                  </h3>
                  {isToday && (
                    <span className="text-[11px] font-medium text-[#795B45] tabular-nums">
                      วันนี้ · {nowParts.hhmm} น.
                    </span>
                  )}
                </div>
                <div className="divide-y divide-[#F5F1EA]">
                  {daySlots.map((slot) => {
                    const linked = slot.subjectId ? subjectById.get(slot.subjectId) : undefined;
                    const dotColor = linked?.color || slot.color || '#795B45';
                    const isCurrentSlot =
                      isToday && nowParts.hhmm >= slot.startTime && nowParts.hhmm <= slot.endTime;
                    return (
                      <div
                        key={slot.id}
                        className={`px-5 py-3.5 flex items-center justify-between gap-4 transition-colors ${
                          isCurrentSlot ? 'bg-[#FBF6EE]' : 'hover:bg-[#FAF6F0]/60'
                        }`}
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <span
                            className="w-1.5 h-10 rounded-full shrink-0"
                            style={{ backgroundColor: dotColor }}
                          />
                          <div className="font-mono text-xs font-medium text-[#795B45] tabular-nums shrink-0 w-24">
                            <span>{slot.startTime} - {slot.endTime}</span>
                            {isCurrentSlot && (
                              <span className="block font-sans text-[10px] font-semibold text-[#71866C] mt-0.5">
                                กำลังเรียน
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#342A23] truncate">
                              {slot.subject}
                            </p>
                            <p className="text-xs text-[#887A6D] truncate">
                              {[slot.room && `ห้อง ${slot.room}`, slot.teacherName]
                                .filter(Boolean)
                                .join(' · ') || 'ไม่ระบุห้อง/ผู้สอน'}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEdit(slot)}
                            aria-label={`แก้ไขคาบ ${slot.subject}`}
                            className="cafe-press p-2 rounded-[8px] text-[#887A6D] hover:text-[#342A23] hover:bg-[#EEE7DD]"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!user) return;
                              try {
                                await deleteTimetableSlot(user.uid, slot.id);
                                setSlots((prev) => prev.filter((s) => s.id !== slot.id));
                                pushToast('ลบคาบเรียนเรียบร้อยแล้ว', 'success');
                              } catch (err) {
                                pushToast(getThaiErrorMessage(err), 'error');
                              }
                            }}
                            aria-label={`ลบคาบ ${slot.subject}`}
                            className="cafe-press p-2 rounded-[8px] text-[#887A6D] hover:text-[#B66D62] hover:bg-[#F9ECE9]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editing ? 'แก้ไขคาบเรียน' : 'เพิ่มคาบเรียน'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#342A23]">วัน</label>
              <select
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm focus:border-[#795B45] outline-none"
              >
                {DISPLAY_DAYS.map((d) => (
                  <option key={d} value={d}>
                    วัน{THAI_DAY_NAMES[d]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#342A23]">เวลาเริ่ม</label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3 py-2.5 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm tabular-nums focus:border-[#795B45] outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#342A23]">เวลาสิ้นสุด</label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-3 py-2.5 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm tabular-nums focus:border-[#795B45] outline-none"
              />
            </div>
          </div>

          {subjects.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#342A23]">
                เลือกจากรายวิชาของคุณ (ไม่บังคับ)
              </label>
              <select
                value={subjectId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSubjectId(id);
                  const found = subjectById.get(id);
                  if (found) {
                    setSubject(found.name);
                    setColor(found.color);
                  }
                }}
                className="w-full px-3 py-2.5 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm focus:border-[#795B45] outline-none"
              >
                <option value="">กรอกชื่อวิชาเอง</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-[#342A23]">ชื่อวิชา *</label>
            <input
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="เช่น คณิตศาสตร์เพิ่มเติม"
              className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm focus:border-[#795B45] outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#342A23]">ห้อง / อาคาร</label>
              <input
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="เช่น 421"
                className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm focus:border-[#795B45] outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#342A23]">ผู้สอน / หมายเหตุ</label>
              <input
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm focus:border-[#795B45] outline-none"
              />
            </div>
          </div>

          {!subjectId && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#342A23]">สีประจำคาบ</label>
              <div className="flex flex-wrap gap-2">
                {SUBJECT_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    title={c.name}
                    onClick={() => setColor(c.value)}
                    className={`cafe-press w-7 h-7 rounded-full border-2 ${
                      color === c.value ? 'border-[#342A23] scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c.value }}
                  />
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton onClick={() => setModalOpen(false)}>ยกเลิก</SecondaryButton>
            <PrimaryButton type="submit" loading={saving}>
              {editing ? 'บันทึกการแก้ไข' : 'บันทึกคาบเรียน'}
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
};
