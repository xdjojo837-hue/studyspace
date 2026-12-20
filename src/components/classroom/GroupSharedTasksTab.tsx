import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Circle,
  MessageSquare,
  Pencil,
  Plus,
  Reply,
  Send,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  AssignmentPriority,
  Classroom,
  ClassroomMember,
  ClassroomRole,
  DriveAttachment,
  HomeworkCategory,
  SharedGroupTask,
  SharedTaskComment,
} from '../../types';
import { HOMEWORK_CATEGORY_LABELS_TH, PRIORITY_LABELS_TH } from '../../types';
import {
  addSharedTaskComment,
  createSharedGroupTask,
  deleteSharedGroupTask,
  deleteSharedTaskComment,
  subscribeSharedTaskComments,
  subscribeSharedTasks,
  toggleSharedTaskCompletedByMe,
  updateSharedGroupTask,
  updateSharedTaskComment,
} from '../../services/firestore/personalService';
import {
  formatThaiDateTime,
  getBangkokDateInputValue,
  isOverdue,
  parseBangkokDateTimeLocal,
  toJsDate,
} from '../../utils/thaiDate';
import {
  AttachmentList,
  ConfirmDialog,
  DriveAttachmentEditor,
  EmptyState,
  LoadingRows,
  Modal,
} from '../ui/Common';
import { useApp } from '../../contexts/AppContext';
import { getThaiErrorMessage } from '../../services/firebase/config';

const PRIORITY_COLOR: Record<AssignmentPriority, string> = {
  high: 'text-[#B66D62]',
  medium: 'text-[#B68B50]',
  low: 'text-[#71866C]',
};

const SharedTaskCommentsPanel: React.FC<{
  classroomId: string;
  taskId: string;
  isGroupAdmin: boolean;
}> = ({ classroomId, taskId, isGroupAdmin }) => {
  const { user, profile, pushToast } = useApp();
  const [comments, setComments] = useState<SharedTaskComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<SharedTaskComment | null>(null);
  const [sending, setSending] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    setLoading(true);
    const unsubscribe = subscribeSharedTaskComments(
      classroomId,
      taskId,
      (list) => {
        setComments(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        pushToast(getThaiErrorMessage(err), 'error');
      }
    );
    return () => unsubscribe();
  }, [classroomId, taskId, pushToast]);

  const orderedComments = useMemo(() => {
    const roots = comments.filter((c) => !c.replyToId);
    const repliesByParent = new Map<string, SharedTaskComment[]>();
    for (const c of comments) {
      if (!c.replyToId) continue;
      const arr = repliesByParent.get(c.replyToId) ?? [];
      arr.push(c);
      repliesByParent.set(c.replyToId, arr);
    }
    const result: { comment: SharedTaskComment; isReply: boolean; parentAuthor?: string }[] = [];
    for (const root of roots) {
      result.push({ comment: root, isReply: false });
      const children = repliesByParent.get(root.id) ?? [];
      for (const child of children) {
        result.push({ comment: child, isReply: true, parentAuthor: root.authorName });
      }
    }
    // Include orphan replies whose parent was deleted
    const included = new Set(result.map((r) => r.comment.id));
    for (const c of comments) {
      if (!included.has(c.id)) {
        result.push({ comment: c, isReply: false });
      }
    }
    return result;
  }, [comments]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !text.trim()) return;
    setSending(true);
    try {
      await addSharedTaskComment(
        classroomId,
        taskId,
        { uid: user.uid, displayName: profile?.displayName || user.displayName || 'สมาชิก' },
        text.trim(),
        replyTo?.id
      );
      setText('');
      setReplyTo(null);
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setSending(false);
    }
  };

  const handleSaveEdit = async (commentId: string) => {
    if (!editText.trim()) return;
    setSavingEdit(true);
    try {
      await updateSharedTaskComment(classroomId, taskId, commentId, editText.trim());
      setEditingId(null);
      setEditText('');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    try {
      await deleteSharedTaskComment(classroomId, taskId, commentId);
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    }
  };

  return (
    <div className="pt-3 mt-3 border-t border-[#F5F1EA] space-y-3">
      {loading ? (
        <p className="text-xs text-[#887A6D]">กำลังโหลดความคิดเห็น...</p>
      ) : orderedComments.length === 0 ? (
        <p className="text-xs text-[#887A6D]">ยังไม่มีความคิดเห็น เริ่มพูดคุยกับเพื่อนในกลุ่มได้เลย</p>
      ) : (
        <ul className="space-y-2">
          {orderedComments.map(({ comment, isReply, parentAuthor }) => {
            const isOwn = comment.authorId === user?.uid;
            const canDelete = isOwn || isGroupAdmin;
            const isEditing = editingId === comment.id;
            return (
              <li
                key={comment.id}
                className={`p-3 rounded-xl bg-[#FAF6F0] border border-[#EEE7DD] text-sm space-y-1.5 ${
                  isReply ? 'ml-5 sm:ml-7' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#887A6D]">
                  <span className="font-medium text-[#342A23]">
                    {comment.authorName}
                    {isOwn ? ' (คุณ)' : ''}
                    {isReply && parentAuthor && (
                      <span className="font-normal text-[#887A6D]"> · ตอบกลับ {parentAuthor}</span>
                    )}
                    <span className="font-normal text-[#887A6D] tabular-nums">
                      {' '}
                      · {formatThaiDateTime(comment.createdAt)}
                    </span>
                  </span>
                  <div className="flex items-center gap-2">
                    {!isReply && !isEditing && (
                      <button
                        type="button"
                        onClick={() => setReplyTo(comment)}
                        className="inline-flex items-center gap-1 text-[#795B45] hover:underline"
                      >
                        <Reply className="w-3 h-3" />
                        ตอบกลับ
                      </button>
                    )}
                    {isOwn && !isEditing && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(comment.id);
                          setEditText(comment.content);
                        }}
                        aria-label="แก้ไขความคิดเห็น"
                        className="hover:text-[#342A23]"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    )}
                    {canDelete && !isEditing && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(comment.id)}
                        aria-label="ลบความคิดเห็น"
                        className="hover:text-[#B66D62]"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {isEditing ? (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      maxLength={2000}
                      className="flex-1 px-3 py-1.5 rounded-lg border border-[#D9CFC2] bg-white text-sm text-[#342A23] focus:border-[#795B45] outline-none"
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={savingEdit || !editText.trim()}
                        onClick={() => void handleSaveEdit(comment.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#795B45] text-white text-xs font-medium hover:bg-[#453326] disabled:opacity-50"
                      >
                        บันทึก
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setEditText('');
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-[#E6DED3] text-xs text-[#887A6D] hover:bg-white"
                      >
                        ยกเลิก
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-[#342A23] whitespace-pre-wrap leading-relaxed">{comment.content}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <form onSubmit={handleAdd} className="space-y-1.5">
        {replyTo && (
          <div className="flex items-center justify-between text-xs text-[#795B45]">
            <span>กำลังตอบกลับ {replyTo.authorName}</span>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              className="inline-flex items-center gap-0.5 hover:underline"
            >
              <X className="w-3 h-3" />
              ยกเลิก
            </button>
          </div>
        )}
        <div className="flex gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={2000}
            placeholder="เขียนข้อความหรือคำถามเกี่ยวกับงานนี้..."
            className="flex-1 px-3 py-2 rounded-lg border border-[#E6DED3] bg-white text-sm text-[#342A23] focus:border-[#795B45] outline-none"
          />
          <button
            type="submit"
            disabled={sending || !text.trim()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#795B45] text-white text-xs font-medium hover:bg-[#453326] disabled:opacity-50 shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            ส่ง
          </button>
        </div>
      </form>
    </div>
  );
};

export const GroupSharedTasksTab: React.FC<{
  classroom: Classroom;
  role: ClassroomRole;
  members: ClassroomMember[];
}> = ({ classroom, role, members }) => {
  const { user, profile, pushToast } = useApp();
  const isGroupAdmin = role === 'owner' || role === 'admin' || role === 'teacher';

  const [tasks, setTasks] = useState<SharedGroupTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedCommentsId, setExpandedCommentsId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'pending' | 'done'>('all');

  // Form modal (create or edit)
  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<SharedGroupTask | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subjectName, setSubjectName] = useState(classroom.subject || '');
  const [category, setCategory] = useState<HomeworkCategory>('homework');
  const [priority, setPriority] = useState<AssignmentPriority>('medium');
  const [dueDateStr, setDueDateStr] = useState('');
  const [driveLinks, setDriveLinks] = useState<DriveAttachment[]>([]);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<SharedGroupTask | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    const unsubscribe = subscribeSharedTasks(
      classroom.id,
      (list) => {
        setTasks(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        pushToast(getThaiErrorMessage(err), 'error');
      }
    );
    return () => unsubscribe();
  }, [classroom.id, pushToast]);

  const memberNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) map.set(m.uid, m.displayName);
    return map;
  }, [members]);

  const filteredTasks = useMemo(() => {
    const uid = user?.uid;
    return tasks.filter((t) => {
      const doneByMe = uid ? (t.completedByIds ?? []).includes(uid) : false;
      if (filterMode === 'pending') return !doneByMe;
      if (filterMode === 'done') return doneByMe;
      return true;
    });
  }, [tasks, filterMode, user?.uid]);

  const openCreateModal = () => {
    setEditingTask(null);
    setTitle('');
    setDescription('');
    setSubjectName(classroom.subject || '');
    setCategory('homework');
    setPriority('medium');
    setDueDateStr('');
    setDriveLinks([]);
    setFormOpen(true);
  };

  const openEditModal = (task: SharedGroupTask) => {
    setEditingTask(task);
    setTitle(task.title);
    setDescription(task.description || '');
    setSubjectName(task.subjectName || '');
    setCategory(task.category || 'homework');
    setPriority(task.priority || 'medium');
    const dueJs = task.dueAt ? toJsDate(task.dueAt) : null;
    setDueDateStr(dueJs ? getBangkokDateInputValue(dueJs) : '');
    setDriveLinks(task.driveLinks ?? []);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim()) return;
    setSaving(true);
    try {
      const dueAt = dueDateStr ? parseBangkokDateTimeLocal(dueDateStr) : null;
      if (editingTask) {
        await updateSharedGroupTask(classroom.id, editingTask.id, {
          title: title.trim(),
          description,
          subjectName,
          category,
          priority,
          dueAt,
          driveLinks,
        });
        pushToast('อัปเดตงานแชร์ในกลุ่มเรียบร้อยแล้ว', 'success');
      } else {
        await createSharedGroupTask(
          classroom.id,
          { uid: user.uid, displayName: profile?.displayName || user.displayName || 'สมาชิก' },
          {
            title: title.trim(),
            description,
            subjectName,
            category,
            priority,
            dueAt,
            driveLinks,
          }
        );
        pushToast('แชร์งานเข้ากลุ่มเรียบร้อยแล้ว', 'success');
      }
      setFormOpen(false);
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleMe = async (task: SharedGroupTask) => {
    if (!user) return;
    const isDone = (task.completedByIds ?? []).includes(user.uid);
    setTogglingId(task.id);
    try {
      await toggleSharedTaskCompletedByMe(classroom.id, task.id, user.uid, !isDone);
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteSharedGroupTask(classroom.id, deleteTarget.id);
      setDeleteTarget(null);
      pushToast('ลบงานแชร์เรียบร้อยแล้ว', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-[#342A23]">งานแชร์ในกลุ่ม</h3>
          <p className="text-xs text-[#887A6D]">
            ช่วยกันติดตามการบ้านและโปรเจกต์ของกลุ่ม ติ๊ก &quot;ฉันทำเสร็จแล้ว&quot; และพูดคุยแบบเรียลไทม์
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#795B45] text-white text-sm font-medium hover:bg-[#453326] whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          เพิ่มงานแชร์
        </button>
      </div>

      {/* Filter Tabs */}
      {tasks.length > 0 && (
        <div className="flex items-center gap-1 border-b border-[#EEE7DD]">
          {(
            [
              { id: 'all', label: `ทั้งหมด (${tasks.length})` },
              {
                id: 'pending',
                label: `ยังไม่เสร็จ (${
                  tasks.filter((t) => !(t.completedByIds ?? []).includes(user?.uid || '')).length
                })`,
              },
              {
                id: 'done',
                label: `ฉันทำเสร็จแล้ว (${
                  tasks.filter((t) => (t.completedByIds ?? []).includes(user?.uid || '')).length
                })`,
              },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterMode(f.id)}
              className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                filterMode === f.id
                  ? 'border-[#795B45] text-[#342A23]'
                  : 'border-transparent text-[#887A6D] hover:text-[#342A23]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <LoadingRows count={3} />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={<Share2 className="w-6 h-6" />}
          title="ยังไม่มีงานที่แชร์ในกลุ่มนี้"
          description="สมาชิกทุกคนสามารถเพิ่มงานแชร์ แนบลิงก์ Google Drive หรือแชร์การบ้านจากหน้าการบ้านส่วนตัวเข้ามาช่วยกันเตือนความจำได้"
          action={
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#795B45] text-white text-sm font-medium hover:bg-[#453326]"
            >
              <Plus className="w-4 h-4" />
              เพิ่มงานแชร์แรก
            </button>
          }
        />
      ) : filteredTasks.length === 0 ? (
        <div className="bg-white border border-[#E6DED3] rounded-2xl p-8 text-center text-sm text-[#887A6D]">
          ไม่มีรายการในตัวกรองนี้
        </div>
      ) : (
        <div className="space-y-4">
          {filteredTasks.map((task) => {
            const doneByIds = task.completedByIds ?? [];
            const doneByMe = user ? doneByIds.includes(user.uid) : false;
            const totalMembers = Math.max(members.length, doneByIds.length, 1);
            const progressPct = Math.min(100, Math.round((doneByIds.length / totalMembers) * 100));
            const overdue = !doneByMe && task.dueAt ? isOverdue(task.dueAt) : false;
            const canManage = task.createdBy === user?.uid || isGroupAdmin;
            const commentsOpen = expandedCommentsId === task.id;
            const doneNames = doneByIds
              .map((id) => (id === user?.uid ? 'คุณ' : memberNameMap.get(id) || 'สมาชิก'))
              .slice(0, 6);

            return (
              <article
                key={task.id}
                className={`bg-white border rounded-2xl p-5 space-y-3 transition-colors ${
                  doneByMe ? 'border-[#C7DBC9]' : 'border-[#E6DED3]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      disabled={togglingId === task.id}
                      onClick={() => void handleToggleMe(task)}
                      aria-label={doneByMe ? 'ยกเลิกสถานะทำเสร็จแล้ว' : 'ทำเครื่องหมายว่าฉันทำเสร็จแล้ว'}
                      className={`mt-0.5 shrink-0 transition-colors disabled:opacity-50 ${
                        doneByMe ? 'text-[#71866C]' : 'text-[#887A6D] hover:text-[#795B45]'
                      }`}
                    >
                      {doneByMe ? (
                        <CheckCircle2 className="w-5 h-5" />
                      ) : (
                        <Circle className="w-5 h-5" />
                      )}
                    </button>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#887A6D]">
                        {task.subjectName && (
                          <span className="font-medium text-[#795B45]">{task.subjectName}</span>
                        )}
                        <span>{HOMEWORK_CATEGORY_LABELS_TH[task.category || 'homework']}</span>
                        <span>·</span>
                        <span className={`font-medium ${PRIORITY_COLOR[task.priority || 'medium']}`}>
                          สำคัญ{PRIORITY_LABELS_TH[task.priority || 'medium']}
                        </span>
                        <span>·</span>
                        <span>แชร์โดย {task.createdByName}</span>
                      </div>
                      <h4
                        className={`text-base font-semibold leading-snug ${
                          doneByMe ? 'text-[#887A6D] line-through' : 'text-[#342A23]'
                        }`}
                      >
                        {task.title}
                      </h4>
                    </div>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(task)}
                        aria-label={`แก้ไขงานแชร์ ${task.title}`}
                        className="p-2 rounded-lg text-[#887A6D] hover:bg-[#F5F1EA] hover:text-[#342A23]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(task)}
                        aria-label={`ลบงานแชร์ ${task.title}`}
                        className="p-2 rounded-lg text-[#887A6D] hover:bg-[#F9ECEA] hover:text-[#B66D62]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {task.description && (
                  <p className="text-sm text-[#6A5D52] whitespace-pre-wrap leading-relaxed pl-8">
                    {task.description}
                  </p>
                )}

                {task.driveLinks && task.driveLinks.length > 0 && (
                  <div className="pl-8">
                    <AttachmentList items={task.driveLinks} />
                  </div>
                )}

                {/* Progress & Due meta */}
                <div className="pl-8 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-3">
                      {task.dueAt && (
                        <span
                          className={`inline-flex items-center gap-1 tabular-nums font-medium ${
                            overdue ? 'text-[#B66D62]' : 'text-[#887A6D]'
                          }`}
                        >
                          <CalendarClock className="w-3.5 h-3.5" />
                          {overdue ? 'เลยกำหนด · ' : 'ครบกำหนด '}
                          {formatThaiDateTime(task.dueAt)}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-[#887A6D] tabular-nums">
                        <Users className="w-3.5 h-3.5 text-[#795B45]" />
                        เพื่อนทำเสร็จแล้ว {doneByIds.length} / {totalMembers} คน
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={togglingId === task.id}
                      onClick={() => void handleToggleMe(task)}
                      className={`px-3 py-1 rounded-lg border text-xs font-medium transition-colors ${
                        doneByMe
                          ? 'border-[#C7DBC9] bg-[#F2F7F3] text-[#3B5A43] hover:bg-[#E7F0E9]'
                          : 'border-[#D9CFC2] bg-white text-[#342A23] hover:bg-[#FAF6F0]'
                      }`}
                    >
                      {doneByMe ? 'ฉันทำเสร็จแล้ว ✓' : 'ทำเสร็จแล้ว'}
                    </button>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-[#EEE7DD] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#71866C] transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  {doneNames.length > 0 && (
                    <p className="text-[11px] text-[#887A6D]">
                      เสร็จแล้ว: {doneNames.join(', ')}
                      {doneByIds.length > doneNames.length ? ` และอีก ${doneByIds.length - doneNames.length} คน` : ''}
                    </p>
                  )}
                </div>

                {/* Expand comments toggle */}
                <div className="pl-8 pt-2 border-t border-[#F5F1EA] flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setExpandedCommentsId(commentsOpen ? null : task.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#795B45] hover:underline"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    {commentsOpen ? 'ซ่อนความคิดเห็น' : 'พูดคุยและแสดงความคิดเห็น (เรียลไทม์)'}
                  </button>
                </div>

                {commentsOpen && (
                  <div className="pl-0 sm:pl-8">
                    <SharedTaskCommentsPanel
                      classroomId={classroom.id}
                      taskId={task.id}
                      isGroupAdmin={isGroupAdmin}
                    />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingTask ? 'แก้ไขงานแชร์ในกลุ่ม' : 'เพิ่มงานแชร์ในกลุ่ม'}
        subtitle="งานนี้จะแสดงให้สมาชิกทุกคนในกลุ่มเห็นเพื่อช่วยกันเตือนความจำและพูดคุย"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="shw-title" className="block text-sm font-medium text-[#342A23]">
              ชื่องาน *
            </label>
            <input
              id="shw-title"
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="เช่น สรุปเนื้อหาบทที่ 4 สำหรับนำเสนองานกลุ่ม"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm text-[#342A23] focus:border-[#795B45] outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="shw-subject" className="block text-sm font-medium text-[#342A23]">
                รายวิชา / หัวข้อ
              </label>
              <input
                id="shw-subject"
                maxLength={100}
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                placeholder="เช่น วิทยาศาสตร์"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm text-[#342A23] focus:border-[#795B45] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="shw-category" className="block text-sm font-medium text-[#342A23]">
                ประเภทงาน
              </label>
              <select
                id="shw-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as HomeworkCategory)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] bg-white text-sm text-[#342A23]"
              >
                {Object.entries(HOMEWORK_CATEGORY_LABELS_TH).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="shw-due" className="block text-sm font-medium text-[#342A23]">
                กำหนดส่ง (เวลาไทย)
              </label>
              <input
                id="shw-due"
                type="datetime-local"
                value={dueDateStr}
                onChange={(e) => setDueDateStr(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm text-[#342A23]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="shw-priority" className="block text-sm font-medium text-[#342A23]">
                ความสำคัญ
              </label>
              <select
                id="shw-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as AssignmentPriority)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] bg-white text-sm text-[#342A23]"
              >
                {Object.entries(PRIORITY_LABELS_TH).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="shw-desc" className="block text-sm font-medium text-[#342A23]">
              รายละเอียดเพิ่มเติม
            </label>
            <textarea
              id="shw-desc"
              rows={3}
              maxLength={5000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="อธิบายขอบเขตงาน แบ่งหน้าที่เพื่อนในกลุ่ม หรือข้อควรระวัง"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm text-[#342A23] focus:border-[#795B45] outline-none resize-none"
            />
          </div>

          <DriveAttachmentEditor attachments={driveLinks} onChange={setDriveLinks} maxItems={6} />

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#EEE7DD]">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#E6DED3] text-sm font-medium text-[#342A23] hover:bg-[#F5F1EA]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="px-5 py-2 rounded-lg bg-[#795B45] text-white text-sm font-medium hover:bg-[#453326] disabled:opacity-60"
            >
              {saving ? 'กำลังบันทึก...' : editingTask ? 'บันทึกการแก้ไข' : 'เพิ่มงานแชร์'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="ยืนยันการลบงานแชร์"
        description={`ต้องการลบงาน "${deleteTarget?.title}" ออกจากกลุ่มนี้ใช่หรือไม่`}
        confirmLabel="ลบงานแชร์"
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
