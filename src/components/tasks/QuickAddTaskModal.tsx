import React, { useState } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { Modal } from '../ui/Common';
import { useApp } from '../../contexts/AppContext';
import { createHomeworkTask } from '../../services/firestore/personalService';
import { buildBangkokDueTimestampDate } from '../../utils/homework';
import { getThaiErrorMessage } from '../../services/firebase/config';
import {
  HOMEWORK_CATEGORY_LABELS_TH,
  PRIORITY_LABELS_TH,
  type AssignmentPriority,
  type HomeworkCategory,
} from '../../types';

export const QuickAddTaskModal: React.FC = () => {
  const { user, subjects, quickAddOpen, setQuickAddOpen, refreshHomeworkTasks, pushToast } = useApp();
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('23:59');
  const [priority, setPriority] = useState<AssignmentPriority>('medium');
  const [category, setCategory] = useState<HomeworkCategory>('homework');
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setTitle('');
    setSubjectId('');
    setDueDate('');
    setDueTime('23:59');
    setPriority('medium');
    setCategory('homework');
  };

  const handleClose = () => {
    if (saving) return;
    setQuickAddOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim()) return;
    setSaving(true);
    try {
      const selectedSubject = subjects.find((s) => s.id === subjectId);
      const dueAt = dueDate ? buildBangkokDueTimestampDate(dueDate, dueTime) : null;
      await createHomeworkTask(user.uid, {
        title: title.trim(),
        subjectId: selectedSubject?.id ?? '',
        subjectName: selectedSubject?.name ?? '',
        dueAt,
        dueTime: dueDate ? dueTime : '',
        priority,
        category,
        status: 'not_started',
      });
      await refreshHomeworkTasks();
      pushToast('เพิ่มการบ้านเรียบร้อยแล้ว', 'success');
      reset();
      setQuickAddOpen(false);
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={quickAddOpen}
      onClose={handleClose}
      title="เพิ่มการบ้านด่วน"
      subtitle="จดงานที่ต้องทำได้ในไม่กี่วินาที"
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-[#302820] mb-1.5">
            ชื่องาน / การบ้าน *
          </label>
          <input
            type="text"
            required
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="เช่น ทำแบบฝึกหัดบทที่ 4 หน้า 82"
            className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] bg-[#FAF7F2] text-sm text-[#302820] focus:bg-white focus:border-[#8B6B52] outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-[#302820] mb-1.5">รายวิชา</label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#E0D7CB] bg-[#FAF7F2] text-sm text-[#302820] focus:bg-white focus:border-[#8B6B52] outline-none"
            >
              <option value="">ไม่ระบุรายวิชา</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#302820] mb-1.5">ประเภท</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as HomeworkCategory)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#E0D7CB] bg-[#FAF7F2] text-sm text-[#302820] focus:bg-white focus:border-[#8B6B52] outline-none"
            >
              {(Object.keys(HOMEWORK_CATEGORY_LABELS_TH) as HomeworkCategory[]).map((key) => (
                <option key={key} value={key}>
                  {HOMEWORK_CATEGORY_LABELS_TH[key]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-[#302820] mb-1.5">วันกำหนดส่ง</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#E0D7CB] bg-[#FAF7F2] text-sm text-[#302820] focus:bg-white focus:border-[#8B6B52] outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#302820] mb-1.5">เวลา</label>
            <input
              type="time"
              value={dueTime}
              onChange={(e) => setDueTime(e.target.value)}
              disabled={!dueDate}
              className="w-full px-3 py-2.5 rounded-lg border border-[#E0D7CB] bg-[#FAF7F2] text-sm text-[#302820] focus:bg-white focus:border-[#8B6B52] outline-none disabled:opacity-50"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-[#302820] mb-1.5">ความสำคัญ</label>
          <div className="grid grid-cols-3 gap-2">
            {(['low', 'medium', 'high'] as AssignmentPriority[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriority(p)}
                className={`py-2 rounded-lg text-sm font-medium border transition-colors ${
                  priority === p
                    ? 'bg-[#8B6B52] text-white border-[#8B6B52]'
                    : 'bg-white text-[#6A5D52] border-[#E0D7CB] hover:bg-[#FAF7F2]'
                }`}
              >
                {PRIORITY_LABELS_TH[p]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 rounded-lg border border-[#E0D7CB] text-sm font-medium text-[#302820] hover:bg-[#F5F1EA]"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving || !title.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F] disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            บันทึกงาน
          </button>
        </div>
      </form>
    </Modal>
  );
};
