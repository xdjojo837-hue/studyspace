import React, { useEffect, useMemo, useState } from 'react';
import { LayoutGrid, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { TimetableSlot } from '../types';
import { SUBJECT_COLORS, THAI_DAY_NAMES } from '../types';
import {
  deleteTimetableSlot,
  listTimetableSlots,
  saveTimetableSlot,
} from '../services/firestore/academicService';
import { EmptyState, LoadingRows, Modal } from '../components/ui/Common';
import { getThaiErrorMessage } from '../services/firebase/config';

const DISPLAY_DAYS = [1, 2, 3, 4, 5, 6, 0];

export const TimetablePage: React.FC = () => {
  const { user, subjects, pushToast } = useApp();
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TimetableSlot | null>(null);
  const [saving, setSaving] = useState(false);

  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [startTime, setStartTime] = useState('08:30');
  const [endTime, setEndTime] = useState('09:20');
  const [subjectId, setSubjectId] = useState('');
  const [subject, setSubject] = useState('');
  const [color, setColor] = useState(SUBJECT_COLORS[0].value);
  const [room, setRoom] = useState('');
  const [teacherName, setTeacherName] = useState('');

  const subjectById = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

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
    setDayOfWeek(1);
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
          <h2 className="text-2xl font-semibold text-[#302820]">ตารางเรียนประจำสัปดาห์</h2>
          <p className="text-sm text-[#87796C]">
            แยกชัดเจนจากกำหนดส่งการบ้าน เพื่อให้เห็นตารางเวลาเรียนแต่ละวันได้ง่าย
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F] whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          เพิ่มคาบเรียน
        </button>
      </div>

      {loading ? (
        <LoadingRows count={4} />
      ) : slots.length === 0 ? (
        <EmptyState
          icon={<LayoutGrid className="w-6 h-6" />}
          title="ยังไม่มีคาบเรียนในตาราง"
          description="เพิ่มวิชาที่เรียนในแต่ละวัน พร้อมผูกสีประจำวิชาเพื่อดูตารางเรียนส่วนตัวได้สะดวก"
          action={
            <button
              type="button"
              onClick={openCreate}
              className="px-4 py-2 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F]"
            >
              เพิ่มคาบเรียนแรก
            </button>
          }
        />
      ) : (
        <div className="space-y-4">
          {DISPLAY_DAYS.map((day) => {
            const daySlots = slots.filter((s) => s.dayOfWeek === day);
            if (daySlots.length === 0) return null;
            return (
              <section key={day} className="bg-white border border-[#E0D7CB] rounded-2xl overflow-hidden">
                <div className="px-5 py-3 bg-[#FAF7F2] border-b border-[#EBE4DA]">
                  <h3 className="text-sm font-semibold text-[#302820]">วัน{THAI_DAY_NAMES[day]}</h3>
                </div>
                <div className="divide-y divide-[#F5F1EA]">
                  {daySlots.map((slot) => {
                    const linked = slot.subjectId ? subjectById.get(slot.subjectId) : undefined;
                    const dotColor = linked?.color || slot.color || '#8B6B52';
                    return (
                      <div key={slot.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-4 min-w-0">
                          <span
                            className="w-1.5 h-9 rounded-full shrink-0"
                            style={{ backgroundColor: dotColor }}
                          />
                          <span className="font-mono text-xs font-medium text-[#8B6B52] tabular-nums shrink-0 w-24">
                            {slot.startTime} - {slot.endTime}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#302820] truncate">{slot.subject}</p>
                            <p className="text-xs text-[#87796C] truncate">
                              {[slot.room && `ห้อง ${slot.room}`, slot.teacherName].filter(Boolean).join(' · ') || 'ไม่ระบุห้อง/ผู้สอน'}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEdit(slot)}
                            aria-label={`แก้ไขคาบ ${slot.subject}`}
                            className="p-1.5 text-[#87796C] hover:text-[#302820]"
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
                            className="p-1.5 text-[#87796C] hover:text-[#9B4B44]"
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

      <Modal open={modalOpen} onClose={() => !saving && setModalOpen(false)} title={editing ? 'แก้ไขคาบเรียน' : 'เพิ่มคาบเรียน'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#302820]">วัน</label>
              <select
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-lg border border-[#E0D7CB] bg-white text-sm"
              >
                {DISPLAY_DAYS.map((d) => (
                  <option key={d} value={d}>
                    วัน{THAI_DAY_NAMES[d]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#302820]">เวลาเริ่ม</label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[#E0D7CB] text-sm tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#302820]">เวลาสิ้นสุด</label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[#E0D7CB] text-sm tabular-nums"
              />
            </div>
          </div>

          {subjects.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#302820]">เลือกจากรายวิชาของคุณ (ไม่บังคับ)</label>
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
                className="w-full px-3 py-2.5 rounded-lg border border-[#E0D7CB] bg-white text-sm"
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
            <label className="text-sm font-medium text-[#302820]">ชื่อวิชา *</label>
            <input
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="เช่น คณิตศาสตร์เพิ่มเติม"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#302820]">ห้อง / อาคาร</label>
              <input
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="เช่น 421"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#302820]">ผู้สอน / หมายเหตุ</label>
              <input
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] text-sm"
              />
            </div>
          </div>

          {!subjectId && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#302820]">สีประจำคาบ</label>
              <div className="flex flex-wrap gap-2">
                {SUBJECT_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    title={c.name}
                    onClick={() => setColor(c.value)}
                    className={`w-7 h-7 rounded-full border-2 ${
                      color === c.value ? 'border-[#302820]' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c.value }}
                  />
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-[#E0D7CB] text-sm">
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#8B6B52] text-white text-sm font-medium"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editing ? 'บันทึกการแก้ไข' : 'บันทึกคาบเรียน'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
