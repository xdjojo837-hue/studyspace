import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Pencil,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  deleteHomeworkTask,
  duplicateHomeworkTask,
  shareTaskToGroup,
  toggleHomeworkComplete,
} from '../services/firestore/personalService';
import {
  filterAndSortHomework,
  getSubtaskProgress,
  isHomeworkOverdue,
  type HomeworkSortBy,
  type HomeworkViewFilter,
} from '../utils/homework';
import { formatThaiDateTime } from '../utils/thaiDate';
import { isSafeHttpUrl } from '../utils/drive';
import { getThaiErrorMessage } from '../services/firebase/config';
import {
  ConfirmDialog,
  EmptyState,
  LoadingRows,
  Modal,
  PrimaryButton,
  ProgressIndicator,
  SearchField,
  SecondaryButton,
  SubjectBadge,
  TaskCheckButton,
} from '../components/ui/Common';
import { TaskFormModal } from '../components/tasks/TaskFormModal';
import {
  HOMEWORK_CATEGORY_LABELS_TH,
  HOMEWORK_STATUS_LABELS_TH,
  PRIORITY_LABELS_TH,
  type AssignmentPriority,
  type HomeworkStatus,
  type HomeworkTask,
} from '../types';

const VIEW_TABS: { id: HomeworkViewFilter; label: string }[] = [
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'today', label: 'วันนี้' },
  { id: 'upcoming', label: 'กำลังจะถึง' },
  { id: 'overdue', label: 'เลยกำหนด' },
  { id: 'completed', label: 'เสร็จแล้ว' },
  { id: 'by_subject', label: 'ตามรายวิชา' },
  { id: 'by_priority', label: 'ตามความสำคัญ' },
];

export const HomeworkPage: React.FC = () => {
  const {
    user,
    profile,
    subjects,
    homeworkTasks,
    homeworkLoading,
    memberships,
    refreshHomeworkTasks,
    pushToast,
  } = useApp();

  const [view, setView] = useState<HomeworkViewFilter>('all');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<HomeworkStatus | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<AssignmentPriority | 'all'>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<HomeworkSortBy>('due_asc');

  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<HomeworkTask | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HomeworkTask | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [shareTarget, setShareTarget] = useState<HomeworkTask | null>(null);
  const [shareClassroomId, setShareClassroomId] = useState('');
  const [sharing, setSharing] = useState(false);

  const subjectById = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const filteredTasks = useMemo(
    () =>
      filterAndSortHomework(homeworkTasks, {
        view,
        subjectId: subjectFilter,
        status: statusFilter,
        priority: priorityFilter,
        search,
        sortBy,
      }),
    [homeworkTasks, view, subjectFilter, statusFilter, priorityFilter, search, sortBy]
  );

  const groupedTasks = useMemo(() => {
    if (view === 'by_subject') {
      const groups = new Map<string, { label: string; color: string; items: HomeworkTask[] }>();
      for (const t of filteredTasks) {
        const s = t.subjectId ? subjectById.get(t.subjectId) : undefined;
        const key = s?.id || 'unassigned';
        const existing = groups.get(key);
        if (existing) {
          existing.items.push(t);
        } else {
          groups.set(key, {
            label: s?.name || t.subjectName || 'ไม่ระบุรายวิชา',
            color: s?.color || '#887A6D',
            items: [t],
          });
        }
      }
      return Array.from(groups.values());
    }
    if (view === 'by_priority') {
      const order: AssignmentPriority[] = ['high', 'medium', 'low'];
      const colorMap: Record<AssignmentPriority, string> = {
        high: '#B66D62',
        medium: '#B68B50',
        low: '#71866C',
      };
      return order
        .map((p) => ({
          label: `ความสำคัญ${PRIORITY_LABELS_TH[p]}`,
          color: colorMap[p],
          items: filteredTasks.filter((t) => t.priority === p),
        }))
        .filter((g) => g.items.length > 0);
    }
    return null;
  }, [filteredTasks, view, subjectById]);

  const handleToggle = async (task: HomeworkTask) => {
    if (!user) return;
    const nextDone = task.status !== 'completed';
    try {
      await toggleHomeworkComplete(user.uid, task.id, nextDone);
      await refreshHomeworkTasks();
      pushToast(nextDone ? 'ทำเครื่องหมายเสร็จสิ้นแล้ว' : 'เปิดงานกลับมาอีกครั้งแล้ว', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    }
  };

  const handleDuplicate = async (task: HomeworkTask) => {
    if (!user) return;
    try {
      await duplicateHomeworkTask(user.uid, task);
      await refreshHomeworkTasks();
      pushToast('ทำสำเนาการบ้านเรียบร้อยแล้ว', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    }
  };

  const handleDelete = async () => {
    if (!user || !deleteTarget) return;
    setDeleting(true);
    try {
      await deleteHomeworkTask(user.uid, deleteTarget.id);
      await refreshHomeworkTasks();
      pushToast('ลบการบ้านเรียบร้อยแล้ว', 'success');
      setDeleteTarget(null);
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleShare = async () => {
    if (!user || !shareTarget || !shareClassroomId) return;
    setSharing(true);
    try {
      await shareTaskToGroup(
        user.uid,
        profile?.displayName || user.displayName || 'สมาชิก',
        shareTarget,
        shareClassroomId
      );
      await refreshHomeworkTasks();
      pushToast('แชร์การบ้านเข้ากลุ่มเรียบร้อยแล้ว', 'success');
      setShareTarget(null);
      setShareClassroomId('');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setSharing(false);
    }
  };

  const renderCard = (task: HomeworkTask) => {
    const subj = task.subjectId ? subjectById.get(task.subjectId) : undefined;
    const done = task.status === 'completed';
    const overdue = isHomeworkOverdue(task);
    const subProg = getSubtaskProgress(task.subtasks);

    return (
      <article
        key={task.id}
        className={`cafe-card cafe-card-interactive p-4 sm:p-5 flex flex-col gap-3 ${
          overdue ? 'border-[#E6C5BE] bg-[#FFFDFC]' : ''
        }`}
      >
        <div className="flex items-start gap-3">
          <div className="mt-0.5">
            <TaskCheckButton
              checked={done}
              onToggle={() => void handleToggle(task)}
              ariaLabel={done ? `ยกเลิกสถานะเสร็จสิ้น ${task.title}` : `ทำเครื่องหมายเสร็จสิ้น ${task.title}`}
            />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingTask(task);
                  setFormOpen(true);
                }}
                className={`text-left text-base font-semibold leading-snug transition-colors hover:text-[#795B45] ${
                  done ? 'line-through text-[#887A6D]' : 'text-[#342A23]'
                }`}
              >
                {task.title}
              </button>
              <span
                className={`text-xs font-medium whitespace-nowrap ${
                  task.priority === 'high'
                    ? 'text-[#B66D62]'
                    : task.priority === 'medium'
                    ? 'text-[#B68B50]'
                    : 'text-[#71866C]'
                }`}
              >
                สำคัญ{PRIORITY_LABELS_TH[task.priority]}
              </span>
            </div>

            {task.description && (
              <p className="text-sm text-[#887A6D] mt-1 line-clamp-2">{task.description}</p>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2.5 text-xs text-[#887A6D]">
              {(subj?.name || task.subjectName) && (
                <SubjectBadge
                  name={subj?.name || task.subjectName || ''}
                  color={subj?.color || '#B58B68'}
                />
              )}
              <span>{HOMEWORK_CATEGORY_LABELS_TH[task.category]}</span>
              <span>{HOMEWORK_STATUS_LABELS_TH[task.status]}</span>
              {task.dueAt && (
                <span
                  className={`inline-flex items-center gap-1 tabular-nums ${
                    overdue ? 'text-[#B66D62] font-semibold' : ''
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  {formatThaiDateTime(task.dueAt)}
                  {overdue && ' (เลยกำหนด)'}
                </span>
              )}
              {task.estimatedMinutes ? (
                <span className="tabular-nums">ประมาณ {task.estimatedMinutes} นาที</span>
              ) : null}
            </div>

            {subProg.total > 0 && (
              <div className="mt-3">
                <ProgressIndicator
                  value={subProg.percent}
                  label={`ความคืบหน้างานย่อย (${subProg.done}/${subProg.total})`}
                  showPercent
                  heightClass="h-1.5"
                />
              </div>
            )}

            {task.driveLinks && task.driveLinks.length > 0 && (
              <div className="flex flex-wrap gap-3 mt-3">
                {task.driveLinks
                  .filter((l) => isSafeHttpUrl(l.url))
                  .map((link, idx) => (
                    <a
                      key={`${link.url}-${idx}`}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#795B45] hover:text-[#453326] hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" />
                      {link.name}
                    </a>
                  ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2.5 border-t border-[#F5F1EA]">
          {memberships.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setShareTarget(task);
                setShareClassroomId(memberships[0]?.classroomId || '');
              }}
              className="cafe-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-xs font-medium text-[#6A5C50] hover:bg-[#FAF6F0] hover:text-[#795B45]"
            >
              <Share2 className="w-3.5 h-3.5" />
              แชร์เข้ากลุ่ม
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleDuplicate(task)}
            className="cafe-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-xs font-medium text-[#6A5C50] hover:bg-[#FAF6F0]"
          >
            <Copy className="w-3.5 h-3.5" />
            ทำสำเนา
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingTask(task);
              setFormOpen(true);
            }}
            className="cafe-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-xs font-medium text-[#6A5C50] hover:bg-[#FAF6F0]"
          >
            <Pencil className="w-3.5 h-3.5" />
            แก้ไข
          </button>
          <button
            type="button"
            onClick={() => setDeleteTarget(task)}
            className="cafe-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-xs font-medium text-[#B66D62] hover:bg-[#F9ECE9]"
          >
            <Trash2 className="w-3.5 h-3.5" />
            ลบ
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#342A23] tracking-tight">สมุดการบ้านของฉัน</h2>
          <p className="text-sm text-[#887A6D] mt-0.5">
            จัดการรายการงาน แยกงานย่อย และติดตามกำหนดส่งส่วนตัวทั้งหมดอย่างเป็นระเบียบ
          </p>
        </div>
        <PrimaryButton
          onClick={() => {
            setEditingTask(null);
            setFormOpen(true);
          }}
        >
          <Plus className="w-4 h-4" />
          เพิ่มการบ้านใหม่
        </PrimaryButton>
      </div>

      {/* View tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[#E6DED3]">
        {VIEW_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setView(tab.id)}
            className={`cafe-press px-3 py-2 text-sm font-medium whitespace-nowrap border-b-2 ${
              view === tab.id
                ? 'border-[#795B45] text-[#342A23]'
                : 'border-transparent text-[#887A6D] hover:text-[#342A23]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search & Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="ค้นหาชื่องาน รายวิชา หรือรายละเอียด..."
          className="lg:col-span-2"
        />
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          aria-label="กรองตามรายวิชา"
          className="px-3 py-2 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm text-[#342A23] focus:border-[#795B45] outline-none"
        >
          <option value="all">ทุกรายวิชา</option>
          <option value="unassigned">ไม่ระบุรายวิชา</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as AssignmentPriority | 'all')}
          aria-label="กรองตามความสำคัญ"
          className="px-3 py-2 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm text-[#342A23] focus:border-[#795B45] outline-none"
        >
          <option value="all">ทุกระดับความสำคัญ</option>
          <option value="high">สูง</option>
          <option value="medium">ปานกลาง</option>
          <option value="low">ต่ำ</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as HomeworkSortBy)}
          aria-label="เรียงลำดับ"
          className="px-3 py-2 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm text-[#342A23] focus:border-[#795B45] outline-none"
        >
          <option value="due_asc">กำหนดส่งใกล้สุด</option>
          <option value="due_desc">กำหนดส่งไกลสุด</option>
          <option value="priority">ความสำคัญสูงสุด</option>
          <option value="updated">แก้ไขล่าสุด</option>
        </select>
      </div>

      {/* Status filter strip */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-[#887A6D]">
        <span className="mr-1">สถานะ:</span>
        {(['all', 'not_started', 'in_progress', 'completed'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`cafe-press px-3 py-1.5 rounded-[8px] border ${
              statusFilter === st
                ? 'bg-[#795B45] text-[#FFFEFB] border-[#795B45]'
                : 'bg-[#FFFEFB] border-[#E6DED3] text-[#6A5C50] hover:bg-[#FAF6F0]'
            }`}
          >
            {st === 'all' ? 'ทั้งหมด' : HOMEWORK_STATUS_LABELS_TH[st]}
          </button>
        ))}
        <span className="ml-auto tabular-nums">พบ {filteredTasks.length} รายการ</span>
      </div>

      {/* Task List */}
      {homeworkLoading ? (
        <LoadingRows count={4} />
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="w-6 h-6" />}
          title="ไม่พบการบ้านในมุมมองนี้"
          description="ลองปรับตัวกรอง หรือกดเพิ่มการบ้านใหม่เพื่อเริ่มจัดการงานของคุณ"
          action={
            <PrimaryButton
              onClick={() => {
                setEditingTask(null);
                setFormOpen(true);
              }}
            >
              <Plus className="w-4 h-4" />
              เพิ่มการบ้านใหม่
            </PrimaryButton>
          }
        />
      ) : groupedTasks ? (
        <div className="space-y-6">
          {groupedTasks.map((group) => (
            <section key={group.label} className="space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[#342A23]">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: group.color }}
                />
                {group.label} ({group.items.length})
              </h3>
              <div className="space-y-3">{group.items.map(renderCard)}</div>
            </section>
          ))}
        </div>
      ) : (
        <div className="space-y-3">{filteredTasks.map(renderCard)}</div>
      )}

      <TaskFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingTask(null);
        }}
        editingTask={editingTask}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="ลบการบ้าน"
        description={`ต้องการลบ "${deleteTarget?.title ?? ''}" ใช่หรือไม่? การลบนี้ไม่สามารถย้อนกลับได้`}
        confirmLabel="ลบการบ้าน"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <Modal
        open={Boolean(shareTarget)}
        onClose={() => !sharing && setShareTarget(null)}
        title="แชร์การบ้านเข้ากลุ่มเพื่อน"
        subtitle="ระบบจะแชร์เฉพาะชื่องาน รายละเอียด กำหนดส่ง และลิงก์แนบ ไม่ส่งบันทึกส่วนตัว"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="p-3 rounded-[10px] bg-[#FAF6F0] border border-[#EEE7DD] text-sm font-medium text-[#342A23]">
            {shareTarget?.title}
          </div>
          <div>
            <label className="block text-sm font-medium text-[#342A23] mb-1.5">
              เลือกกลุ่มที่ต้องการแชร์
            </label>
            <select
              value={shareClassroomId}
              onChange={(e) => setShareClassroomId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm text-[#342A23] focus:border-[#795B45] outline-none"
            >
              {memberships.map((m) => (
                <option key={m.classroomId} value={m.classroomId}>
                  {m.classroomName}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setShareTarget(null)}>ยกเลิก</SecondaryButton>
            <PrimaryButton
              loading={sharing}
              disabled={!shareClassroomId}
              onClick={() => void handleShare()}
            >
              ยืนยันแชร์งาน
            </PrimaryButton>
          </div>
        </div>
      </Modal>
    </div>
  );
};
