import React, { useEffect, useMemo, useState } from 'react';
import {
  Atom,
  Book,
  Calculator,
  Code,
  FlaskConical,
  Globe,
  Loader2,
  Music,
  PenTool,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { listFocusSessions } from '../services/firestore/academicService';
import { deleteSubjectSafely, saveSubject } from '../services/firestore/personalService';
import { isHomeworkOverdue } from '../utils/homework';
import { getThaiErrorMessage } from '../services/firebase/config';
import { EmptyState, LoadingRows, Modal } from '../components/ui/Common';
import { SUBJECT_COLORS, SUBJECT_ICONS, type FocusSession, type Subject } from '../types';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  book: Book,
  calculator: Calculator,
  flask: FlaskConical,
  globe: Globe,
  code: Code,
  pen: PenTool,
  atom: Atom,
  music: Music,
};

export const SubjectsPage: React.FC = () => {
  const { user, subjects, subjectsLoading, homeworkTasks, refreshPersonalData, pushToast } = useApp();
  const [focusSessions, setFocusSessions] = useState<FocusSession[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Subject | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState(SUBJECT_COLORS[0].value);
  const [icon, setIcon] = useState<string>('book');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Subject | null>(null);
  const [reassignId, setReassignId] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!user) return;
    listFocusSessions(user.uid)
      .then(setFocusSessions)
      .catch(() => setFocusSessions([]));
  }, [user]);

  const statsBySubject = useMemo(() => {
    const map = new Map<
      string,
      { total: number; pending: number; completed: number; upcoming: number; focusMinutes: number }
    >();
    for (const s of subjects) {
      map.set(s.id, { total: 0, pending: 0, completed: 0, upcoming: 0, focusMinutes: 0 });
    }
    for (const t of homeworkTasks) {
      if (!t.subjectId || !map.has(t.subjectId)) continue;
      const entry = map.get(t.subjectId)!;
      entry.total++;
      if (t.status === 'completed') entry.completed++;
      else {
        entry.pending++;
        if (t.dueAt && !isHomeworkOverdue(t)) entry.upcoming++;
      }
    }
    for (const fs of focusSessions) {
      if (fs.subjectId && map.has(fs.subjectId)) {
        map.get(fs.subjectId)!.focusMinutes += fs.durationMinutes || 0;
      }
    }
    return map;
  }, [subjects, homeworkTasks, focusSessions]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setColor(SUBJECT_COLORS[0].value);
    setIcon('book');
    setDescription('');
    setModalOpen(true);
  };

  const openEdit = (subj: Subject) => {
    setEditing(subj);
    setName(subj.name);
    setColor(subj.color || SUBJECT_COLORS[0].value);
    setIcon(subj.icon || 'book');
    setDescription(subj.description || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim()) return;
    setSaving(true);
    try {
      await saveSubject(user.uid, {
        id: editing?.id,
        name: name.trim(),
        color,
        icon,
        description: description.trim(),
      });
      await refreshPersonalData();
      pushToast(editing ? 'อัปเดตรายวิชาแล้ว' : 'เพิ่มรายวิชาเรียบร้อยแล้ว', 'success');
      setModalOpen(false);
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const affectedCount = useMemo(() => {
    if (!deleteTarget) return 0;
    return homeworkTasks.filter((t) => t.subjectId === deleteTarget.id).length;
  }, [deleteTarget, homeworkTasks]);

  const handleDelete = async () => {
    if (!user || !deleteTarget) return;
    setDeleting(true);
    try {
      const targetSubj = reassignId ? subjects.find((s) => s.id === reassignId) : null;
      await deleteSubjectSafely(
        user.uid,
        deleteTarget.id,
        homeworkTasks,
        targetSubj ? { id: targetSubj.id, name: targetSubj.name } : null
      );
      await refreshPersonalData();
      pushToast('ลบรายวิชาเรียบร้อยแล้ว โดยไม่ลบรายการการบ้าน', 'success');
      setDeleteTarget(null);
      setReassignId('');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#302820]">รายวิชาของฉัน</h2>
          <p className="text-sm text-[#87796C] mt-0.5">
            กำหนดสีและไอคอนเพื่อจัดหมวดการบ้าน ตารางเรียน บันทึก และสถิติเวลาเรียน
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F]"
        >
          <Plus className="w-4 h-4" />
          เพิ่มรายวิชา
        </button>
      </div>

      {subjectsLoading ? (
        <LoadingRows count={3} />
      ) : subjects.length === 0 ? (
        <EmptyState
          icon={<Book className="w-6 h-6" />}
          title="ยังไม่มีรายวิชาส่วนตัว"
          description="เพิ่มรายวิชาที่คุณกำลังเรียน เช่น คณิตศาสตร์ ภาษาอังกฤษ หรือฟิสิกส์ เพื่อแยกสีงานและติดตามสถิติได้ชัดเจน"
          action={
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F]"
            >
              <Plus className="w-4 h-4" />
              เพิ่มรายวิชาแรก
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {subjects.map((subj) => {
            const Icon = ICON_MAP[subj.icon] || Book;
            const st = statsBySubject.get(subj.id) ?? {
              total: 0,
              pending: 0,
              completed: 0,
              upcoming: 0,
              focusMinutes: 0,
            };
            return (
              <article
                key={subj.id}
                className="bg-white border border-[#E0D7CB] rounded-2xl p-5 flex flex-col gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0"
                      style={{ backgroundColor: subj.color || '#8B6B52' }}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-[#302820] truncate">
                        {subj.name}
                      </h3>
                      {subj.description && (
                        <p className="text-xs text-[#87796C] line-clamp-1 mt-0.5">
                          {subj.description}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(subj)}
                      aria-label={`แก้ไข ${subj.name}`}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[#87796C] hover:bg-[#F5F1EA] hover:text-[#302820]"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteTarget(subj);
                        setReassignId('');
                      }}
                      aria-label={`ลบ ${subj.name}`}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[#87796C] hover:bg-[#F9ECEA] hover:text-[#9B4B44]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-3 border-t border-[#F2ECE3] text-xs">
                  <div>
                    <p className="text-[#87796C]">งานทั้งหมด</p>
                    <p className="text-base font-semibold text-[#302820] tabular-nums">{st.total}</p>
                  </div>
                  <div>
                    <p className="text-[#87796C]">ค้างทำ</p>
                    <p className="text-base font-semibold text-[#A27136] tabular-nums">{st.pending}</p>
                  </div>
                  <div>
                    <p className="text-[#87796C]">เสร็จแล้ว</p>
                    <p className="text-base font-semibold text-[#5B7C65] tabular-nums">{st.completed}</p>
                  </div>
                  <div>
                    <p className="text-[#87796C]">เวลาโฟกัส</p>
                    <p className="text-base font-semibold text-[#302820] tabular-nums">
                      {Math.round(st.focusMinutes)} นาที
                    </p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editing ? 'แก้ไขรายวิชา' : 'เพิ่มรายวิชาใหม่'}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#302820] mb-1.5">ชื่อรายวิชา *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="เช่น คณิตศาสตร์พื้นฐาน"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] bg-[#FAF7F2] text-sm text-[#302820] focus:bg-white focus:border-[#8B6B52] outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#302820] mb-1.5">คำอธิบาย (ไม่บังคับ)</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="เช่น ห้อง 402 · เน้นเตรียมสอบปลายภาค"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] bg-[#FAF7F2] text-sm text-[#302820] focus:bg-white focus:border-[#8B6B52] outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#302820] mb-1.5">สีประจำวิชา</label>
            <div className="flex flex-wrap gap-2">
              {SUBJECT_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.name}
                  onClick={() => setColor(c.value)}
                  className={`w-8 h-8 rounded-full border-2 transition-transform ${
                    color === c.value ? 'border-[#302820] scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#302820] mb-1.5">ไอคอน</label>
            <div className="grid grid-cols-4 gap-2">
              {SUBJECT_ICONS.map((ic) => {
                const IconComp = ICON_MAP[ic] || Book;
                return (
                  <button
                    key={ic}
                    type="button"
                    onClick={() => setIcon(ic)}
                    className={`h-10 rounded-lg border flex items-center justify-center transition-colors ${
                      icon === ic
                        ? 'border-[#8B6B52] bg-[#FBF7F1] text-[#8B6B52]'
                        : 'border-[#E0D7CB] text-[#87796C] hover:bg-[#FAF7F2]'
                    }`}
                  >
                    <IconComp className="w-4 h-4" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#E0D7CB] text-sm font-medium text-[#302820]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F] disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              บันทึก
            </button>
          </div>
        </form>
      </Modal>

      {/* Safe Delete Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="ลบรายวิชาอย่างปลอดภัย"
        subtitle={`ต้องการลบรายวิชา "${deleteTarget?.name ?? ''}"`}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#6A5D52] leading-relaxed">
            ระบบจะ<strong>ไม่ลบการบ้าน</strong>ของคุณหากลบรายวิชานี้
            {affectedCount > 0
              ? ` พบการบ้าน ${affectedCount} รายการที่เชื่อมอยู่ กรุณาเลือกจัดการ:`
              : ' ขณะนี้ไม่มีการบ้านที่เชื่อมกับรายวิชานี้'}
          </p>
          {affectedCount > 0 && (
            <div>
              <label className="block text-sm font-medium text-[#302820] mb-1.5">
                ย้ายการบ้านไปยัง
              </label>
              <select
                value={reassignId}
                onChange={(e) => setReassignId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[#E0D7CB] bg-white text-sm text-[#302820]"
              >
                <option value="">ไม่ระบุรายวิชา (เก็บงานไว้ตามเดิม)</option>
                {subjects
                  .filter((s) => s.id !== deleteTarget?.id)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      ย้ายไป: {s.name}
                    </option>
                  ))}
              </select>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 rounded-lg border border-[#E0D7CB] text-sm font-medium text-[#302820]"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleDelete()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#9B4B44] text-white text-sm font-medium hover:bg-[#823D37] disabled:opacity-60"
            >
              {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
              ยืนยันลบรายวิชา
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
