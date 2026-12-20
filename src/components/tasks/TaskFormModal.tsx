import React, { useEffect, useState } from 'react';
import { Timestamp } from 'firebase/firestore';
import { CheckSquare, Loader2, Plus, Share2, Square, Trash2 } from 'lucide-react';
import { DriveAttachmentEditor, Modal } from '../ui/Common';
import { useApp } from '../../contexts/AppContext';
import {
  createHomeworkTask,
  shareTaskToGroup,
  updateHomeworkTask,
} from '../../services/firestore/personalService';
import { buildBangkokDueTimestampDate, getSubtaskProgress } from '../../utils/homework';
import { toBangkokDateKey } from '../../utils/thaiDate';
import { generateSafeId } from '../../utils/invitations';
import { getThaiErrorMessage } from '../../services/firebase/config';
import {
  HOMEWORK_CATEGORY_LABELS_TH,
  HOMEWORK_STATUS_LABELS_TH,
  PRIORITY_LABELS_TH,
  type AssignmentPriority,
  type DriveAttachment,
  type HomeworkCategory,
  type HomeworkStatus,
  type HomeworkTask,
  type SubtaskItem,
} from '../../types';

interface TaskFormModalProps {
  open: boolean;
  onClose: () => void;
  editingTask?: HomeworkTask | null;
  defaultSubjectId?: string;
  onSaved?: () => void;
}

export const TaskFormModal: React.FC<TaskFormModalProps> = ({
  open,
  onClose,
  editingTask,
  defaultSubjectId = '',
  onSaved,
}) => {
  const { user, profile, subjects, memberships, refreshHomeworkTasks, pushToast } = useApp();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [category, setCategory] = useState<HomeworkCategory>('homework');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('23:59');
  const [priority, setPriority] = useState<AssignmentPriority>('medium');
  const [status, setStatus] = useState<HomeworkStatus>('not_started');
  const [estimatedMinutes, setEstimatedMinutes] = useState('');
  const [notes, setNotes] = useState('');
  const [driveLinks, setDriveLinks] = useState<DriveAttachment[]>([]);
  const [subtasks, setSubtasks] = useState<SubtaskItem[]>([]);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [shareClassroomId, setShareClassroomId] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description || '');
      setSubjectId(editingTask.subjectId || '');
      setCategory(editingTask.category || 'homework');
      setDueDate(editingTask.dueAt ? toBangkokDateKey(editingTask.dueAt) : '');
      setDueTime(editingTask.dueTime || '23:59');
      setPriority(editingTask.priority || 'medium');
      setStatus(editingTask.status || 'not_started');
      setEstimatedMinutes(editingTask.estimatedMinutes ? String(editingTask.estimatedMinutes) : '');
      setNotes(editingTask.notes || '');
      setDriveLinks(editingTask.driveLinks || []);
      setSubtasks(editingTask.subtasks || []);
      setShareClassroomId('');
    } else {
      setTitle('');
      setDescription('');
      setSubjectId(defaultSubjectId);
      setCategory('homework');
      setDueDate('');
      setDueTime('23:59');
      setPriority('medium');
      setStatus('not_started');
      setEstimatedMinutes('');
      setNotes('');
      setDriveLinks([]);
      setSubtasks([]);
      setShareClassroomId('');
    }
    setNewSubtaskTitle('');
  }, [open, editingTask, defaultSubjectId]);

  const addSubtask = () => {
    const clean = newSubtaskTitle.trim();
    if (!clean) return;
    setSubtasks((prev) => [
      ...prev,
      { id: generateSafeId('sub'), title: clean.slice(0, 160), completed: false },
    ]);
    setNewSubtaskTitle('');
  };

  const toggleSubtask = (id: string) => {
    setSubtasks((prev) =>
      prev.map((s) => (s.id === id ? { ...s, completed: !s.completed } : s))
    );
  };

  const removeSubtask = (id: string) => {
    setSubtasks((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim()) return;
    setSaving(true);
    try {
      const selectedSubject = subjects.find((s) => s.id === subjectId);
      const dueAt = dueDate ? buildBangkokDueTimestampDate(dueDate, dueTime) : null;
      const estNum = estimatedMinutes.trim() ? Number(estimatedMinutes) : null;
      const payload = {
        title: title.trim(),
        description: description.trim(),
        subjectId: selectedSubject?.id ?? '',
        subjectName: selectedSubject?.name ?? '',
        category,
        dueAt,
        dueTime: dueDate ? dueTime : '',
        priority,
        status,
        estimatedMinutes: estNum && Number.isFinite(estNum) && estNum > 0 ? estNum : null,
        notes,
        driveLinks,
        subtasks,
      };

      let savedTask: HomeworkTask | null = editingTask ?? null;
      if (editingTask) {
        await updateHomeworkTask(user.uid, editingTask.id, payload);
        const nextDueAtTs = dueAt ? Timestamp.fromDate(dueAt) : undefined;
        savedTask = { ...editingTask, ...payload, dueAt: nextDueAtTs } as HomeworkTask;
        if (shareClassroomId) {
          const fresh = {
            ...editingTask,
            title: payload.title,
            description: payload.description,
            subjectName: payload.subjectName,
            category: payload.category,
            dueAt: nextDueAtTs,
            priority: payload.priority,
            driveLinks: payload.driveLinks,
          } as HomeworkTask;
          await shareTaskToGroup(
            user.uid,
            profile?.displayName || user.displayName || 'สมาชิก',
            fresh,
            shareClassroomId
          );
          pushToast('อัปเดตและแชร์งานเข้ากลุ่มเรียบร้อยแล้ว', 'success');
        } else {
          pushToast('บันทึกการแก้ไขเรียบร้อยแล้ว', 'success');
        }
      } else {
        savedTask = await createHomeworkTask(user.uid, payload);
        if (shareClassroomId && savedTask) {
          await shareTaskToGroup(
            user.uid,
            profile?.displayName || user.displayName || 'สมาชิก',
            savedTask,
            shareClassroomId
          );
          pushToast('เพิ่มการบ้านและแชร์เข้ากลุ่มเรียบร้อยแล้ว', 'success');
        } else {
          pushToast('เพิ่มการบ้านเรียบร้อยแล้ว', 'success');
        }
      }

      await refreshHomeworkTasks();
      onSaved?.();
      onClose();
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const progress = getSubtaskProgress(subtasks);

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      title={editingTask ? 'แก้ไขการบ้าน' : 'เพิ่มการบ้านใหม่'}
      subtitle="จัดการรายละเอียด งานย่อย และไฟล์แนบไว้ในที่เดียว"
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="block text-sm font-medium text-[#302820] mb-1.5">ชื่องาน *</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="เช่น สรุปบทที่ 3 เคมีอินทรีย์"
            className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] bg-[#FAF7F2] text-sm text-[#302820] focus:bg-white focus:border-[#8B6B52] outline-none"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-[#302820] mb-1.5">รายละเอียดงาน</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="คำสั่งงาน ขอบเขต หรือสิ่งที่ต้องส่ง"
            className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] bg-[#FAF7F2] text-sm text-[#302820] focus:bg-white focus:border-[#8B6B52] outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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

          <div>
            <label className="block text-sm font-medium text-[#302820] mb-1.5">สถานะ</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as HomeworkStatus)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#E0D7CB] bg-[#FAF7F2] text-sm text-[#302820] focus:bg-white focus:border-[#8B6B52] outline-none"
            >
              {(Object.keys(HOMEWORK_STATUS_LABELS_TH) as HomeworkStatus[]).map((key) => (
                <option key={key} value={key}>
                  {HOMEWORK_STATUS_LABELS_TH[key]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
            <label className="block text-sm font-medium text-[#302820] mb-1.5">เวลากำหนดส่ง</label>
            <input
              type="time"
              value={dueTime}
              onChange={(e) => setDueTime(e.target.value)}
              disabled={!dueDate}
              className="w-full px-3 py-2.5 rounded-lg border border-[#E0D7CB] bg-[#FAF7F2] text-sm text-[#302820] focus:bg-white focus:border-[#8B6B52] outline-none disabled:opacity-50"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#302820] mb-1.5">เวลาที่คาดว่าจะใช้ (นาที)</label>
            <input
              type="number"
              min={5}
              max={1440}
              value={estimatedMinutes}
              onChange={(e) => setEstimatedMinutes(e.target.value)}
              placeholder="เช่น 45"
              className="w-full px-3 py-2.5 rounded-lg border border-[#E0D7CB] bg-[#FAF7F2] text-sm text-[#302820] focus:bg-white focus:border-[#8B6B52] outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-[#302820] mb-1.5">ระดับความสำคัญ</label>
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

        {/* Subtasks */}
        <div className="p-4 rounded-xl bg-[#FAF7F2] border border-[#E0D7CB] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-[#302820]">
              งานย่อย (Subtasks)
            </span>
            {subtasks.length > 0 && (
              <span className="text-xs font-medium text-[#8B6B52] tabular-nums">
                เสร็จ {progress.done}/{progress.total} ({progress.percent}%)
              </span>
            )}
          </div>
          {subtasks.length > 0 && (
            <div className="h-1.5 rounded-full bg-[#EBE4DA] overflow-hidden">
              <div
                className="h-full bg-[#8B6B52] transition-all duration-200"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          )}
          <div className="flex gap-2">
            <input
              type="text"
              value={newSubtaskTitle}
              onChange={(e) => setNewSubtaskTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addSubtask();
                }
              }}
              placeholder="เพิ่มขั้นตอนย่อย เช่น ค้นคว้าข้อมูล"
              className="flex-1 px-3 py-2 rounded-lg border border-[#E0D7CB] bg-white text-sm text-[#302820] focus:border-[#8B6B52] outline-none"
            />
            <button
              type="button"
              onClick={addSubtask}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#EBE4DA] text-sm font-medium text-[#302820] hover:bg-[#E0D7CB]"
            >
              <Plus className="w-4 h-4" />
              เพิ่ม
            </button>
          </div>
          {subtasks.length > 0 && (
            <ul className="space-y-1.5 max-h-40 overflow-y-auto">
              {subtasks.map((sub) => (
                <li
                  key={sub.id}
                  className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white border border-[#EBE4DA]"
                >
                  <button
                    type="button"
                    onClick={() => toggleSubtask(sub.id)}
                    className="flex items-center gap-2 text-left min-w-0 flex-1 text-sm"
                  >
                    {sub.completed ? (
                      <CheckSquare className="w-4 h-4 text-[#5B7C65] shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-[#87796C] shrink-0" />
                    )}
                    <span className={sub.completed ? 'line-through text-[#87796C] truncate' : 'text-[#302820] truncate'}>
                      {sub.title}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSubtask(sub.id)}
                    aria-label="ลบงานย่อย"
                    className="text-[#87796C] hover:text-[#9B4B44]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Private Notes */}
        <div>
          <label className="block text-sm font-medium text-[#302820] mb-1.5">
            บันทึกช่วยจำส่วนตัว (ไม่ถูกแชร์เมื่อส่งเข้ากลุ่ม)
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="โน้ตส่วนตัว สูตรที่ต้องจำ หรือจุดที่ติดปัญหา"
            className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] bg-[#FAF7F2] text-sm text-[#302820] focus:bg-white focus:border-[#8B6B52] outline-none"
          />
        </div>

        {/* Drive Attachments */}
        <DriveAttachmentEditor
          attachments={driveLinks}
          onChange={setDriveLinks}
          maxItems={6}
        />

        {/* Optional Share to Peer Group */}
        {memberships.length > 0 && (
          <div className="p-3.5 rounded-xl bg-[#FBF7F1] border border-[#E6D4B8] space-y-2">
            <label className="inline-flex items-center gap-1.5 text-sm font-medium text-[#302820]">
              <Share2 className="w-4 h-4 text-[#8B6B52]" />
              แชร์สำเนางานนี้เข้ากลุ่มเพื่อน (ไม่บังคับ)
            </label>
            <select
              value={shareClassroomId}
              onChange={(e) => setShareClassroomId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E0D7CB] bg-white text-sm text-[#302820] outline-none focus:border-[#8B6B52]"
            >
              <option value="">เก็บไว้ส่วนตัวเท่านั้น</option>
              {memberships.map((m) => (
                <option key={m.classroomId} value={m.classroomId}>
                  แชร์ไปยังกลุ่ม: {m.classroomName}
                </option>
              ))}
            </select>
            <p className="text-xs text-[#87796C]">
              ระบบจะแชร์เฉพาะชื่องาน รายละเอียด กำหนดส่ง และลิงก์แนบ โดยไม่ส่งบันทึกส่วนตัวของคุณ
            </p>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EBE4DA]">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 rounded-lg border border-[#E0D7CB] text-sm font-medium text-[#302820] hover:bg-[#F5F1EA]"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving || !title.trim()}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F] disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {editingTask ? 'บันทึกการแก้ไข' : 'สร้างการบ้าน'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
