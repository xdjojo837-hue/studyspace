import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  Plus,
  Timer,
  Users,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { listFocusSessions } from '../services/firestore/academicService';
import { toggleHomeworkComplete } from '../services/firestore/personalService';
import {
  buildThaiGreeting,
  calculatePersonalProductivity,
  filterAndSortHomework,
  getSubtaskProgress,
} from '../utils/homework';
import { formatThaiDate, getRelativeThaiDueLabel } from '../utils/thaiDate';
import { getThaiErrorMessage } from '../services/firebase/config';
import { TaskFormModal } from '../components/tasks/TaskFormModal';
import { EmptyState, LoadingRows } from '../components/ui/Common';
import type { FocusSession, HomeworkTask } from '../types';

export const HomePage: React.FC = () => {
  const {
    user,
    profile,
    subjects,
    homeworkTasks,
    homeworkLoading,
    memberships,
    navigate,
    openClassroom,
    setQuickAddOpen,
    refreshHomeworkTasks,
    pushToast,
  } = useApp();

  const [focusSessions, setFocusSessions] = useState<FocusSession[]>([]);
  const [editingTask, setEditingTask] = useState<HomeworkTask | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    let active = true;
    listFocusSessions(user.uid)
      .then((list) => {
        if (active) setFocusSessions(list);
      })
      .catch(() => {
        if (active) setFocusSessions([]);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const subjectById = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const stats = useMemo(
    () => calculatePersonalProductivity(homeworkTasks, focusSessions, 'week'),
    [homeworkTasks, focusSessions]
  );

  const overdueTasks = useMemo(
    () => filterAndSortHomework(homeworkTasks, { view: 'overdue', sortBy: 'due_asc' }).slice(0, 6),
    [homeworkTasks]
  );

  const todayTasks = useMemo(
    () => filterAndSortHomework(homeworkTasks, { view: 'today', sortBy: 'priority' }).slice(0, 8),
    [homeworkTasks]
  );

  const upcomingTasks = useMemo(
    () =>
      filterAndSortHomework(homeworkTasks, { view: 'upcoming', sortBy: 'due_asc' })
        .filter((t) => !todayTasks.some((td) => td.id === t.id))
        .slice(0, 6),
    [homeworkTasks, todayTasks]
  );

  const recentlyCompleted = useMemo(
    () =>
      filterAndSortHomework(homeworkTasks, { view: 'completed', sortBy: 'updated' }).slice(0, 4),
    [homeworkTasks]
  );

  const handleToggle = async (task: HomeworkTask) => {
    if (!user) return;
    const nextDone = task.status !== 'completed';
    try {
      await toggleHomeworkComplete(user.uid, task.id, nextDone);
      await refreshHomeworkTasks();
      pushToast(nextDone ? 'ทำเครื่องหมายเสร็จสิ้นแล้ว' : 'นำกลับมาเป็นยังไม่เสร็จแล้ว', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    }
  };

  const renderTaskRow = (task: HomeworkTask, tone: 'overdue' | 'normal' | 'done' = 'normal') => {
    const subj = task.subjectId ? subjectById.get(task.subjectId) : undefined;
    const done = task.status === 'completed';
    const subProg = getSubtaskProgress(task.subtasks);
    return (
      <div
        key={task.id}
        className="flex items-start gap-3 py-3 border-b border-[#F2ECE3] last:border-b-0 group"
      >
        <button
          type="button"
          onClick={() => void handleToggle(task)}
          aria-label={done ? 'ยกเลิกสถานะเสร็จสิ้น' : 'ทำเครื่องหมายเสร็จสิ้น'}
          className="mt-0.5 text-[#8B6B52] hover:text-[#74563F] shrink-0"
        >
          {done ? (
            <CheckCircle2 className="w-5 h-5 text-[#5B7C65]" />
          ) : (
            <Circle className="w-5 h-5 text-[#B18B6A]" />
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            setEditingTask(task);
            setFormOpen(true);
          }}
          className="flex-1 min-w-0 text-left"
        >
          <p
            className={`text-sm font-medium leading-snug ${
              done ? 'line-through text-[#87796C]' : 'text-[#302820] group-hover:text-[#8B6B52]'
            }`}
          >
            {task.title}
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-[#87796C]">
            {(subj?.name || task.subjectName) && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: subj?.color || '#B18B6A' }}
                />
                {subj?.name || task.subjectName}
              </span>
            )}
            {task.dueAt && (
              <span
                className={`inline-flex items-center gap-1 tabular-nums ${
                  tone === 'overdue' ? 'text-[#9B4B44] font-medium' : ''
                }`}
              >
                <Clock className="w-3 h-3" />
                {getRelativeThaiDueLabel(task.dueAt)}
              </span>
            )}
            {subProg.total > 0 && (
              <span className="tabular-nums">
                งานย่อย {subProg.done}/{subProg.total}
              </span>
            )}
          </div>
        </button>
        {!done && task.priority === 'high' && (
          <span className="text-[11px] font-medium text-[#9B4B44] shrink-0 mt-0.5">ด่วน</span>
        )}
      </div>
    );
  };

  const displayName = profile?.displayName || user?.displayName || 'ผู้เรียน';
  const focusHours = Math.floor(stats.focusMinutes / 60);
  const focusMinsRem = stats.focusMinutes % 60;

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#8B6B52]">{formatThaiDate(new Date())}</p>
          <h2 className="text-2xl sm:text-3xl font-semibold text-[#302820] tracking-tight mt-0.5">
            {buildThaiGreeting()}, {displayName}
          </h2>
          <p className="text-sm text-[#87796C] mt-1">
            รู้ว่าต้องทำอะไร รู้ว่าควรทำเมื่อไหร่ มีสมาธิกับสิ่งที่อยู่ตรงหน้า
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('focus')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D9CFC2] bg-white text-sm font-medium text-[#302820] hover:bg-[#FAF7F2] transition-colors"
          >
            <Timer className="w-4 h-4 text-[#8B6B52]" />
            เริ่มโฟกัส
          </button>
          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F] transition-colors"
          >
            <Plus className="w-4 h-4" />
            เพิ่มการบ้าน
          </button>
        </div>
      </div>

      {/* Compact Metrics Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-[#E0D7CB] rounded-xl p-4">
          <p className="text-xs text-[#87796C]">วันนี้</p>
          <p className="text-2xl font-semibold text-[#302820] tabular-nums mt-1">{stats.dueToday}</p>
        </div>
        <div className="bg-white border border-[#E0D7CB] rounded-xl p-4">
          <p className="text-xs text-[#87796C]">กำลังจะถึง</p>
          <p className="text-2xl font-semibold text-[#302820] tabular-nums mt-1">{stats.pending}</p>
        </div>
        <div className="bg-white border border-[#E0D7CB] rounded-xl p-4">
          <p className="text-xs text-[#87796C]">เลยกำหนด</p>
          <p className={`text-2xl font-semibold tabular-nums mt-1 ${stats.overdue > 0 ? 'text-[#9B4B44]' : 'text-[#302820]'}`}>
            {stats.overdue}
          </p>
        </div>
        <div className="bg-white border border-[#E0D7CB] rounded-xl p-4">
          <p className="text-xs text-[#87796C]">เสร็จแล้ว</p>
          <p className="text-2xl font-semibold text-[#5B7C65] tabular-nums mt-1">{stats.completed}</p>
        </div>
        <div className="bg-white border border-[#E0D7CB] rounded-xl p-4">
          <p className="text-xs text-[#87796C]">ความคืบหน้าสัปดาห์นี้</p>
          <p className="text-2xl font-semibold text-[#8B6B52] tabular-nums mt-1">
            {stats.weeklyCompletionRate}%
          </p>
        </div>
        <div className="bg-white border border-[#E0D7CB] rounded-xl p-4">
          <p className="text-xs text-[#87796C]">เวลาโฟกัส 7 วัน</p>
          <p className="text-2xl font-semibold text-[#302820] tabular-nums mt-1">
            {focusHours > 0 ? `${focusHours}ชม.` : `${focusMinsRem}น.`}
          </p>
        </div>
      </section>

      {homeworkLoading ? (
        <LoadingRows count={4} />
      ) : homeworkTasks.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="w-6 h-6" />}
          title="เริ่มต้นวางแผนการบ้านชิ้นแรกของคุณ"
          description="เพิ่มรายการการบ้านหรือกำหนดสอบ เพื่อให้ StudySpace ช่วยเรียงลำดับสิ่งที่ต้องทำในแต่ละวัน"
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => setQuickAddOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F]"
              >
                <Plus className="w-4 h-4" />
                เพิ่มการบ้านด่วน
              </button>
              <button
                type="button"
                onClick={() => navigate('subjects')}
                className="px-4 py-2 rounded-lg border border-[#D9CFC2] bg-white text-sm font-medium text-[#302820] hover:bg-[#FAF7F2]"
              >
                จัดการรายวิชา
              </button>
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left main column: Overdue + Today + Upcoming */}
          <div className="lg:col-span-8 space-y-6">
            {overdueTasks.length > 0 && (
              <section className="bg-white border border-[#E6C5C1] rounded-2xl p-5">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h3 className="inline-flex items-center gap-2 text-base font-semibold text-[#9B4B44]">
                    <AlertCircle className="w-4 h-4" />
                    งานเลยกำหนด ({overdueTasks.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => navigate('tasks')}
                    className="text-xs font-medium text-[#8B6B52] hover:underline inline-flex items-center gap-1"
                  >
                    ดูทั้งหมด <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div>{overdueTasks.map((t) => renderTaskRow(t, 'overdue'))}</div>
              </section>
            )}

            <section className="bg-white border border-[#E0D7CB] rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="text-base font-semibold text-[#302820]">
                  ต้องทำวันนี้ ({todayTasks.length})
                </h3>
                <button
                  type="button"
                  onClick={() => navigate('tasks')}
                  className="text-xs font-medium text-[#8B6B52] hover:underline inline-flex items-center gap-1"
                >
                  จัดการการบ้าน <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {todayTasks.length === 0 ? (
                <p className="py-6 text-sm text-[#87796C] text-center">
                  ไม่มีงานครบกำหนดวันนี้ ใช้เวลาทบทวนหรือจัดการงานล่วงหน้าได้เลย
                </p>
              ) : (
                <div>{todayTasks.map((t) => renderTaskRow(t))}</div>
              )}
            </section>

            <section className="bg-white border border-[#E0D7CB] rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="text-base font-semibold text-[#302820]">
                  กำลังจะถึง ({upcomingTasks.length})
                </h3>
                <button
                  type="button"
                  onClick={() => navigate('calendar')}
                  className="text-xs font-medium text-[#8B6B52] hover:underline inline-flex items-center gap-1"
                >
                  เปิดปฏิทิน <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {upcomingTasks.length === 0 ? (
                <p className="py-6 text-sm text-[#87796C] text-center">
                  ยังไม่มีกำหนดส่งล่วงหน้าในรายการนี้
                </p>
              ) : (
                <div>{upcomingTasks.map((t) => renderTaskRow(t))}</div>
              )}
            </section>
          </div>

          {/* Right secondary column: Recently completed + Optional Groups */}
          <div className="lg:col-span-4 space-y-6">
            <section className="bg-white border border-[#E0D7CB] rounded-2xl p-5">
              <h3 className="text-base font-semibold text-[#302820] mb-2">เสร็จล่าสุด</h3>
              {recentlyCompleted.length === 0 ? (
                <p className="py-4 text-xs text-[#87796C]">
                  เมื่อคุณติ๊กงานที่เสร็จแล้ว รายการจะแสดงที่นี่
                </p>
              ) : (
                <div>{recentlyCompleted.map((t) => renderTaskRow(t, 'done'))}</div>
              )}
            </section>

            <section className="bg-[#FAF7F2] border border-[#E0D7CB] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-[#302820]">
                  <Users className="w-4 h-4 text-[#8B6B52]" />
                  กลุ่มของฉัน (ไม่บังคับ)
                </h3>
                <button
                  type="button"
                  onClick={() => navigate('groups')}
                  className="text-xs font-medium text-[#8B6B52] hover:underline"
                >
                  ทั้งหมด
                </button>
              </div>
              {memberships.length === 0 ? (
                <p className="text-xs text-[#87796C] leading-relaxed">
                  StudySpace ใช้งานแบบส่วนตัวได้เต็มที่ หรือจะสร้างกลุ่มเล็ก ๆ เพื่อแชร์การบ้านกับเพื่อนก็ได้เช่นกัน
                </p>
              ) : (
                <div className="space-y-2">
                  {memberships.slice(0, 3).map((m) => (
                    <button
                      key={m.classroomId}
                      type="button"
                      onClick={() => openClassroom(m.classroomId, 'sharedTasks')}
                      className="w-full text-left px-3 py-2.5 rounded-xl bg-white border border-[#EBE4DA] hover:border-[#B18B6A] transition-colors"
                    >
                      <p className="text-sm font-medium text-[#302820] truncate">{m.classroomName}</p>
                      <p className="text-xs text-[#87796C] truncate mt-0.5">{m.subject || 'กลุ่มเรียนร่วมกัน'}</p>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      <TaskFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingTask(null);
        }}
        editingTask={editingTask}
      />
    </div>
  );
};
