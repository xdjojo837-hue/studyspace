import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Loader2,
  Plus,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  Assignment,
  AssignmentPriority,
  Classroom,
  ClassroomMember,
  ClassroomRole,
  DriveAttachment,
  Submission,
} from '../../types';
import { PRIORITY_LABELS_TH } from '../../types';
import {
  createAssignment,
  deleteAssignment,
  getOwnSubmission,
  listSubmissionsForAssignment,
  reviewStudentSubmission,
  submitStudentWork,
} from '../../services/firestore/academicService';
import {
  formatThaiDateTime,
  getBangkokDateInputValue,
  getRelativeThaiDueLabel,
  parseBangkokDateTimeLocal,
} from '../../utils/thaiDate';
import { computeEffectiveStatus } from '../../utils/analytics';
import {
  AttachmentList,
  ConfirmDialog,
  DriveAttachmentEditor,
  EmptyState,
  Modal,
  StatusText,
} from '../ui/Common';
import { useApp } from '../../contexts/AppContext';
import { getThaiErrorMessage } from '../../services/firebase/config';

export const ClassroomAssignmentsTab: React.FC<{
  classroom: Classroom;
  role: ClassroomRole;
  members: ClassroomMember[];
  assignments: Assignment[];
  onRefresh: () => Promise<void>;
}> = ({ classroom, role, members, assignments, onRefresh }) => {
  const { user, profile, pushToast, notifyUser } = useApp();
  const isTeacher = role === 'owner' || role === 'teacher';

  const [ownSubs, setOwnSubs] = useState<Record<string, Submission | null>>({});
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState(classroom.subject);
  const [dueLocal, setDueLocal] = useState(() =>
    getBangkokDateInputValue(new Date(Date.now() + 3 * 86400000))
  );
  const [priority, setPriority] = useState<AssignmentPriority>('medium');
  const [maxScore, setMaxScore] = useState('10');
  const [attachments, setAttachments] = useState<DriveAttachment[]>([]);

  // Student submit modal state
  const [activeSubmitAsg, setActiveSubmitAsg] = useState<Assignment | null>(null);
  const [subNote, setSubNote] = useState('');
  const [subAttachments, setSubAttachments] = useState<DriveAttachment[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Teacher review modal state
  const [reviewAsg, setReviewAsg] = useState<Assignment | null>(null);
  const [reviewSubs, setReviewSubs] = useState<Submission[]>([]);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<ClassroomMember | null>(null);
  const [feedback, setFeedback] = useState('');
  const [scoreInput, setScoreInput] = useState('');
  const [reviewing, setReviewing] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Assignment | null>(null);

  useEffect(() => {
    if (!user || isTeacher) return;
    let active = true;
    const load = async () => {
      const map: Record<string, Submission | null> = {};
      await Promise.all(
        assignments.map(async (a) => {
          try {
            map[a.id] = await getOwnSubmission(classroom.id, a.id, user.uid);
          } catch {
            map[a.id] = null;
          }
        })
      );
      if (active) setOwnSubs(map);
    };
    void load();
    return () => {
      active = false;
    };
  }, [assignments, classroom.id, user, isTeacher]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim()) return;
    setSaving(true);
    try {
      const dueDate = parseBangkokDateTimeLocal(dueLocal);
      const parsedScore = maxScore ? Number(maxScore) : undefined;
      await createAssignment(
        classroom.id,
        { uid: user.uid, displayName: profile?.displayName || user.displayName || 'ครูผู้สอน' },
        {
          title,
          description,
          subject: subject || classroom.subject,
          dueAt: dueDate,
          priority,
          maxScore: Number.isFinite(parsedScore) ? parsedScore : undefined,
          attachments,
        }
      );
      setCreateOpen(false);
      setTitle('');
      setDescription('');
      setAttachments([]);
      await onRefresh();
      await notifyUser(
        `มอบหมายงานใหม่: ${title.trim()}`,
        `ห้องเรียน ${classroom.name}`,
        'assignment',
        classroom.id
      );
      pushToast('สร้างการบ้านใหม่เรียบร้อยแล้ว', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const openSubmitModal = (asg: Assignment) => {
    const existing = ownSubs[asg.id];
    setActiveSubmitAsg(asg);
    setSubNote(existing?.note || '');
    setSubAttachments(existing?.attachments || []);
  };

  const handleStudentSubmit = async (targetStatus: 'in_progress' | 'submitted') => {
    if (!user || !activeSubmitAsg) return;
    setSubmitting(true);
    try {
      await submitStudentWork(
        activeSubmitAsg,
        { uid: user.uid, displayName: profile?.displayName || user.displayName || 'นักเรียน' },
        { status: targetStatus, note: subNote, attachments: subAttachments }
      );
      const refreshed = await getOwnSubmission(classroom.id, activeSubmitAsg.id, user.uid);
      setOwnSubs((prev) => ({ ...prev, [activeSubmitAsg.id]: refreshed }));
      setActiveSubmitAsg(null);
      pushToast(
        targetStatus === 'submitted' ? 'ส่งการบ้านเรียบร้อยแล้ว' : 'บันทึกความคืบหน้าแล้ว',
        'success'
      );
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openReviewModal = async (asg: Assignment) => {
    setReviewAsg(asg);
    setSelectedStudent(null);
    setReviewLoading(true);
    try {
      const subs = await listSubmissionsForAssignment(classroom.id, asg.id);
      setReviewSubs(subs);
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setReviewLoading(false);
    }
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !reviewAsg || !selectedStudent) return;
    setReviewing(true);
    try {
      const score = scoreInput.trim() === '' ? undefined : Number(scoreInput);
      await reviewStudentSubmission(
        reviewAsg,
        { uid: selectedStudent.uid, displayName: selectedStudent.displayName },
        user.uid,
        { feedback, score }
      );
      const refreshed = await listSubmissionsForAssignment(classroom.id, reviewAsg.id);
      setReviewSubs(refreshed);
      setSelectedStudent(null);
      setFeedback('');
      setScoreInput('');
      pushToast('บันทึกผลการตรวจและข้อเสนอแนะแล้ว', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setReviewing(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAssignment(classroom.id, deleteTarget.id);
      setDeleteTarget(null);
      await onRefresh();
      pushToast('ลบการบ้านเรียบร้อยแล้ว', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    }
  };

  const studentMembers = members.filter((m) => m.role === 'student');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-[#342A23]">งานที่มอบหมายและการบ้าน</h3>
          <p className="text-xs text-[#887A6D]">
            {isTeacher
              ? 'มอบหมายงาน แนบไฟล์ Google Drive และตรวจงานนักเรียนแยกรายบุคคล'
              : 'ดูรายละเอียดการบ้าน ส่งลิงก์เอกสาร Google Drive และตรวจสอบข้อเสนอแนะจากครู'}
          </p>
        </div>
        {isTeacher && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#795B45] text-white text-sm font-medium hover:bg-[#453326] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            มอบหมายงานใหม่
          </button>
        )}
      </div>

      {assignments.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="w-6 h-6" />}
          title="ยังไม่มีการบ้านในห้องเรียนนี้"
          description={
            isTeacher
              ? 'เริ่มมอบหมายการบ้านชิ้นแรกให้นักเรียนพร้อมกำหนดส่งและแนบเอกสารประกอบ'
              : 'เมื่อครูมอบหมายงาน รายการจะแสดงที่นี่โดยอัตโนมัติ'
          }
          action={
            isTeacher && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="px-4 py-2 rounded-lg bg-[#795B45] text-white text-sm font-medium hover:bg-[#453326]"
              >
                มอบหมายงานแรก
              </button>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          {assignments.map((asg) => {
            const sub = ownSubs[asg.id];
            const status = computeEffectiveStatus(asg.dueAt, sub);
            return (
              <article
                key={asg.id}
                className="bg-white border border-[#E6DED3] rounded-2xl p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs text-[#887A6D] tabular-nums">
                      {asg.subject} · ความสำคัญ: {PRIORITY_LABELS_TH[asg.priority]} · ครบกำหนด{' '}
                      {formatThaiDateTime(asg.dueAt)} ({getRelativeThaiDueLabel(asg.dueAt)})
                    </p>
                    <h4 className="text-base font-semibold text-[#342A23]">{asg.title}</h4>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {!isTeacher && <StatusText status={status} />}
                    {typeof asg.maxScore === 'number' && (
                      <span className="text-xs text-[#887A6D] tabular-nums">
                        {sub?.score !== undefined ? `${sub.score} / ` : ''}
                        {asg.maxScore} คะแนน
                      </span>
                    )}
                  </div>
                </div>

                {asg.description && (
                  <p className="text-sm text-[#6A5D52] whitespace-pre-wrap leading-relaxed">
                    {asg.description}
                  </p>
                )}

                {asg.attachments && asg.attachments.length > 0 && (
                  <AttachmentList items={asg.attachments} />
                )}

                {!isTeacher && sub?.feedback && (
                  <div className="p-3.5 rounded-xl bg-[#EDF3EE] border border-[#C7DBC9] text-sm text-[#3B5A43] space-y-1">
                    <p className="text-xs font-semibold">ข้อเสนอแนะจากครูผู้สอน</p>
                    <p className="whitespace-pre-wrap">{sub.feedback}</p>
                  </div>
                )}

                <div className="pt-3 border-t border-[#F5F1EA] flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-[#887A6D]">ผู้มอบหมาย: {asg.teacherName}</span>
                  <div className="flex items-center gap-2">
                    {isTeacher ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void openReviewModal(asg)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#795B45] text-white text-xs font-medium hover:bg-[#453326]"
                        >
                          <Users className="w-3.5 h-3.5" />
                          ตรวจงานนักเรียน
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(asg)}
                          aria-label={`ลบงาน ${asg.title}`}
                          className="p-2 rounded-lg border border-[#E6DED3] text-[#887A6D] hover:text-[#B66D62] hover:border-[#E6C5C1]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={sub?.status === 'reviewed'}
                        onClick={() => openSubmitModal(asg)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#795B45] text-white text-xs font-medium hover:bg-[#453326] disabled:opacity-50"
                      >
                        {sub?.status === 'reviewed' ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            ตรวจเรียบร้อยแล้ว
                          </>
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5" />
                            {sub?.status === 'submitted' || sub?.status === 'late'
                              ? 'แก้ไขการส่งงาน'
                              : 'ส่งการบ้าน'}
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Teacher Create Assignment Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="มอบหมายงานใหม่"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="asg-title" className="block text-sm font-medium text-[#342A23]">
              หัวข้องาน *
            </label>
            <input
              id="asg-title"
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="เช่น แบบฝึกหัดเรื่องกฎของนิวตัน ชุดที่ 1"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm focus:border-[#795B45] outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="asg-subject" className="block text-sm font-medium text-[#342A23]">
                รายวิชา
              </label>
              <input
                id="asg-subject"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm focus:border-[#795B45] outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="asg-due" className="block text-sm font-medium text-[#342A23]">
                กำหนดส่ง (เวลาไทย) *
              </label>
              <input
                id="asg-due"
                type="datetime-local"
                required
                value={dueLocal}
                onChange={(e) => setDueLocal(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm focus:border-[#795B45] outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="asg-prio" className="block text-sm font-medium text-[#342A23]">
                ระดับความสำคัญ
              </label>
              <select
                id="asg-prio"
                value={priority}
                onChange={(e) => setPriority(e.target.value as AssignmentPriority)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] bg-white text-sm focus:border-[#795B45] outline-none"
              >
                <option value="low">ปกติ</option>
                <option value="medium">ปานกลาง</option>
                <option value="high">สำคัญมาก</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="asg-score" className="block text-sm font-medium text-[#342A23]">
                คะแนนเต็ม
              </label>
              <input
                id="asg-score"
                type="number"
                min={0}
                max={1000}
                value={maxScore}
                onChange={(e) => setMaxScore(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm focus:border-[#795B45] outline-none tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="asg-desc" className="block text-sm font-medium text-[#342A23]">
              คำชี้แจงรายละเอียด
            </label>
            <textarea
              id="asg-desc"
              rows={4}
              maxLength={5000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="อธิบายขั้นตอนการทำ วิธีส่งงาน หรือเกณฑ์การให้คะแนน"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm focus:border-[#795B45] outline-none resize-none"
            />
          </div>

          <DriveAttachmentEditor attachments={attachments} onChange={setAttachments} />

          <div className="flex justify-end gap-3 pt-3 border-t border-[#EEE7DD]">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#E6DED3] text-sm font-medium text-[#342A23]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#795B45] text-white text-sm font-medium hover:bg-[#453326] disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              เผยแพร่งาน
            </button>
          </div>
        </form>
      </Modal>

      {/* Student Submission Modal */}
      <Modal
        open={Boolean(activeSubmitAsg)}
        onClose={() => setActiveSubmitAsg(null)}
        title={`ส่งงาน: ${activeSubmitAsg?.title || ''}`}
        subtitle={activeSubmitAsg ? `กำหนดส่ง ${formatThaiDateTime(activeSubmitAsg.dueAt)}` : undefined}
        maxWidth="max-w-xl"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="sub-note" className="block text-sm font-medium text-[#342A23]">
              บันทึกข้อความถึงครู
            </label>
            <textarea
              id="sub-note"
              rows={3}
              maxLength={3000}
              value={subNote}
              onChange={(e) => setSubNote(e.target.value)}
              placeholder="เขียนหมายเหตุหรือสรุปงานที่แนบมา"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm focus:border-[#795B45] outline-none resize-none"
            />
          </div>
          <DriveAttachmentEditor attachments={subAttachments} onChange={setSubAttachments} />
          <div className="flex flex-wrap justify-end gap-2.5 pt-3 border-t border-[#EEE7DD]">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleStudentSubmit('in_progress')}
              className="px-4 py-2 rounded-lg border border-[#E6DED3] text-sm font-medium text-[#342A23] hover:bg-[#F5F1EA]"
            >
              บันทึกเป็นกำลังทำ
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleStudentSubmit('submitted')}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#795B45] text-white text-sm font-medium hover:bg-[#453326] disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              ยืนยันส่งงาน
            </button>
          </div>
        </div>
      </Modal>

      {/* Teacher Review Submissions Modal */}
      <Modal
        open={Boolean(reviewAsg)}
        onClose={() => {
          setReviewAsg(null);
          setSelectedStudent(null);
        }}
        title={`ตรวจงาน: ${reviewAsg?.title || ''}`}
        subtitle={`นักเรียนในห้องทั้งหมด ${studentMembers.length} คน`}
        maxWidth="max-w-2xl"
      >
        {reviewLoading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-sm text-[#887A6D]">
            <Loader2 className="w-5 h-5 animate-spin text-[#795B45]" />
            กำลังโหลดรายการส่งงาน...
          </div>
        ) : studentMembers.length === 0 ? (
          <p className="text-sm text-[#887A6D] py-6 text-center">
            ยังไม่มีนักเรียนในห้องเรียนนี้ กรุณาแชร์ลิงก์คำเชิญให้นักเรียนเข้าร่วมก่อน
          </p>
        ) : (
          <div className="space-y-4">
            <div className="divide-y divide-[#EEE7DD] border border-[#E6DED3] rounded-xl overflow-hidden">
              {studentMembers.map((student) => {
                const s = reviewSubs.find((r) => r.uid === student.uid);
                const eff = reviewAsg ? computeEffectiveStatus(reviewAsg.dueAt, s) : 'not_started';
                return (
                  <div
                    key={student.uid}
                    className="p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold text-[#342A23]">{student.displayName}</p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#887A6D]">
                        <StatusText status={eff} />
                        {s?.submittedAt && (
                          <span className="tabular-nums">· ส่งเมื่อ {formatThaiDateTime(s.submittedAt)}</span>
                        )}
                        {s?.score !== undefined && (
                          <span className="tabular-nums">· {s.score} คะแนน</span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedStudent(student);
                        setFeedback(s?.feedback || '');
                        setScoreInput(s?.score !== undefined ? String(s.score) : '');
                      }}
                      className="px-3.5 py-1.5 rounded-lg border border-[#D9CFC2] text-xs font-medium text-[#342A23] hover:bg-[#FAF6F0] shrink-0"
                    >
                      {s?.status === 'reviewed' ? 'แก้ไขการตรวจ' : 'ดูงานและให้คะแนน'}
                    </button>
                  </div>
                );
              })}
            </div>

            {selectedStudent && (
              <form
                onSubmit={handleSaveReview}
                className="p-5 rounded-xl bg-[#FAF6F0] border border-[#E6DED3] space-y-4"
              >
                <h4 className="text-sm font-semibold text-[#342A23]">
                  ตรวจงานของ: {selectedStudent.displayName}
                </h4>
                {(() => {
                  const sub = reviewSubs.find((r) => r.uid === selectedStudent.uid);
                  if (!sub) {
                    return <p className="text-xs text-[#887A6D]">นักเรียนยังไม่ได้ส่งงาน</p>;
                  }
                  return (
                    <div className="space-y-2">
                      {sub.note && <p className="text-sm text-[#342A23] whitespace-pre-wrap">{sub.note}</p>}
                      <AttachmentList items={sub.attachments} />
                    </div>
                  );
                })()}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#342A23]">
                      คะแนน {reviewAsg?.maxScore ? `(เต็ม ${reviewAsg.maxScore})` : ''}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={reviewAsg?.maxScore ?? 1000}
                      value={scoreInput}
                      onChange={(e) => setScoreInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E6DED3] bg-white text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-medium text-[#342A23]">ข้อเสนอแนะถึงนักเรียน</label>
                    <input
                      type="text"
                      value={feedback}
                      onChange={(e) => setFeedback(e.target.value)}
                      placeholder="เช่น ทำได้ดีมาก ลองทบทวนข้อ 3 เพิ่มเติม"
                      className="w-full px-3 py-2 rounded-lg border border-[#E6DED3] bg-white text-sm"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedStudent(null)}
                    className="px-3.5 py-2 rounded-lg border border-[#E6DED3] bg-white text-xs font-medium text-[#342A23]"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={reviewing}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#71866C] text-white text-xs font-medium hover:bg-[#3F5C47] disabled:opacity-60"
                  >
                    {reviewing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    ทำเครื่องหมายว่าตรวจแล้ว
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="ยืนยันการลบการบ้าน"
        description={`ต้องการลบ "${deleteTarget?.title}" ออกจากห้องเรียนใช่หรือไม่ การดำเนินการนี้ไม่สามารถย้อนกลับได้`}
        confirmLabel="ลบการบ้าน"
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
