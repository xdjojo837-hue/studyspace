import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  NotebookPen,
  Plus,
  Timer,
  Users,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { listFocusSessions, listNotes } from '../services/firestore/academicService';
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
import {
  EmptyState,
  LoadingRows,
  PrimaryButton,
  ProgressIndicator,
  SafeImage,
  SecondaryButton,
  SubjectBadge,
  TaskCheckButton,
} from '../components/ui/Common';
import type { FocusSession, HomeworkTask, StudyNote } from '../types';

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
  const [recentNotes, setRecentNotes] = useState<StudyNote[]>([]);
  const [editingTask, setEditingTask] = useState<HomeworkTask | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.all([
      listFocusSessions(user.uid).catch(() => [] as FocusSession[]),
      listNotes(user.uid).catch(() => [] as StudyNote[]),
    ]).then(([sessions, notes]) => {
      if (!active) return;
      setFocusSessions(sessions);
      setRecentNotes(notes.slice(0, 3));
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
    () => filterAndSortHomework(homeworkTasks, { view: 'completed', sortBy: 'updated' }).slice(0, 4),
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
        <div className="mt-0.5">
          <TaskCheckButton
            checked={done}
            onToggle={() => void handleToggle(task)}
            ariaLabel={done ? `ยกเลิกสถานะเสร็จสิ้น ${task.title}` : `ทำเครื่องหมายเสร็จสิ้น ${task.title}`}
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingTask(task);
            setFormOpen(true);
          }}
          className="flex-1 min-w-0 text-left"
        >
          <p
            className={`text-sm font-medium leading-snug transition-colors ${
              done ? 'line-through text-[#887A6D]' : 'text-[#342A23] group-hover:text-[#795B45]'
            }`}
          >
            {task.title}
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-[#887A6D]">
            {(subj?.name || task.subjectName) && (
              <SubjectBadge
                name={subj?.name || task.subjectName || ''}
                color={subj?.color || '#B58B68'}
              />
            )}
            {task.dueAt && (
              <span
                className={`inline-flex items-center gap-1 tabular-nums ${
                  tone === 'overdue' ? 'text-[#B66D62] font-medium' : ''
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
          <span className="text-[11px] font-medium text-[#B66D62] shrink-0 mt-0.5">ด่วน</span>
        )}
      </div>
    );
  };

  const displayName = profile?.displayName || user?.displayName || 'ผู้เรียน';
  const focusHours = Math.floor(stats.focusMinutes / 60);
  const focusMinsRem = stats.focusMinutes % 60;

  return (
    <div className="space-y-6">
      {/* Compact Cozy Café Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[#E6DED3] bg-[#EEE7DD] min-h-[168px] sm:min-h-[188px] flex items-end shadow-[0_10px_28px_-14px_rgba(69,51,38,0.18)]">
        <SafeImage
          src="/assets/cafe/cafe_table_hero.jpg"
          alt="โต๊ะไม้ริมหน้าต่างในคาเฟ่เงียบสงบพร้อมกาแฟลาเต้และสมุดวางแผน"
          loading="eager"
          containerClassName="!absolute inset-0 w-full h-full"
          className="w-full h-full object-cover object-center"
          overlayClassName="absolute inset-0 bg-gradient-to-r from-[#342A23]/80 via-[#342A23]/55 to-[#342A23]/25"
        />
        <div className="relative z-10 w-full p-5 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-xl">
            <p className="text-xs font-medium text-[#F5F1EA]/90 tracking-wide">
              {formatThaiDate(new Date())}
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold text-[#FFFEFB] tracking-tight">
              {buildThaiGreeting()}, {displayName}
            </h2>
            <p className="text-sm text-[#F5F1EA]/85 leading-relaxed">
              ค่อย ๆ จัดการงานทีละชิ้นในจังหวะของคุณ รู้ว่าต้องทำอะไรและมีสมาธิกับสิ่งที่อยู่ตรงหน้า
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('focus')}
              className="cafe-press inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-[10px] bg-[#FFFEFB]/95 hover:bg-[#FFFEFB] text-[#342A23] text-sm font-medium shadow-xs whitespace-nowrap"
            >
              <Timer className="w-4 h-4 text-[#795B45]" />
              เริ่มโฟกัส
            </button>
            <PrimaryButton onClick={() => setQuickAddOpen(true)} className="px-4 py-2.5">
              <Plus className="w-4 h-4" />
              เพิ่มการบ้าน
            </PrimaryButton>
          </div>
        </div>
      </section>

      {/* Compact Real KPI Metrics Strip */}
      <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="cafe-card p-4">
          <p className="text-xs text-[#887A6D]">ต้องทำวันนี้</p>
          <p className="text-2xl font-semibold text-[#342A23] tabular-nums mt-1">{stats.dueToday}</p>
        </div>
        <div className="cafe-card p-4">
          <p className="text-xs text-[#887A6D]">กำลังจะถึง</p>
          <p className="text-2xl font-semibold text-[#342A23] tabular-nums mt-1">{stats.pending}</p>
        </div>
        <div className={`cafe-card p-4 ${stats.overdue > 0 ? 'border-[#E6C5BE] bg-[#FFFDFC]' : ''}`}>
          <p className="text-xs text-[#887A6D]">เลยกำหนด</p>
          <p
            className={`text-2xl font-semibold tabular-nums mt-1 ${
              stats.overdue > 0 ? 'text-[#B66D62]' : 'text-[#342A23]'
            }`}
          >
            {stats.overdue}
          </p>
        </div>
        <div className="cafe-card p-4">
          <p className="text-xs text-[#887A6D]">เสร็จแล้ว</p>
          <p className="text-2xl font-semibold text-[#71866C] tabular-nums mt-1">{stats.completed}</p>
        </div>
        <div className="cafe-card p-4 flex flex-col justify-between gap-2">
          <div className="flex items-baseline justify-between gap-1">
            <p className="text-xs text-[#887A6D]">สัปดาห์นี้</p>
            <p className="text-lg font-semibold text-[#795B45] tabular-nums">
              {stats.weeklyCompletionRate}%
            </p>
          </div>
          <ProgressIndicator value={stats.weeklyCompletionRate} heightClass="h-1.5" />
        </div>
        <div className="cafe-card p-4">
          <p className="text-xs text-[#887A6D]">โฟกัส 7 วัน</p>
          <p className="text-2xl font-semibold text-[#342A23] tabular-nums mt-1">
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
          description="เพิ่มรายการการบ้านหรือกำหนดสอบ เพื่อให้ StudySpace ช่วยเรียงลำดับสิ่งที่ต้องทำในแต่ละวันอย่างเป็นระเบียบ"
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <PrimaryButton onClick={() => setQuickAddOpen(true)}>
                <Plus className="w-4 h-4" />
                เพิ่มการบ้านด่วน
              </PrimaryButton>
              <SecondaryButton onClick={() => navigate('subjects')}>จัดการรายวิชา</SecondaryButton>
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left main column: Overdue + Today + Upcoming */}
          <div className="lg:col-span-8 space-y-6">
            {overdueTasks.length > 0 && (
              <section className="cafe-card border-[#E6C5BE] p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h3 className="inline-flex items-center gap-2 text-base font-semibold text-[#B66D62]">
                    <AlertCircle className="w-4 h-4" />
                    งานเลยกำหนด ({overdueTasks.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => navigate('tasks')}
                    className="text-xs font-medium text-[#795B45] hover:underline inline-flex items-center gap-1"
                  >
                    ดูทั้งหมด <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div>{overdueTasks.map((t) => renderTaskRow(t, 'overdue'))}</div>
              </section>
            )}

            <section className="cafe-card p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="text-base font-semibold text-[#342A23]">
                  ต้องทำวันนี้ ({todayTasks.length})
                </h3>
                <button
                  type="button"
                  onClick={() => navigate('tasks')}
                  className="text-xs font-medium text-[#795B45] hover:underline inline-flex items-center gap-1"
                >
                  จัดการการบ้าน <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {todayTasks.length === 0 ? (
                <p className="py-6 text-sm text-[#887A6D] text-center">
                  ไม่มีงานครบกำหนดวันนี้ ใช้เวลาทบทวนหรือจัดการงานล่วงหน้าได้เลย
                </p>
              ) : (
                <div>{todayTasks.map((t) => renderTaskRow(t))}</div>
              )}
            </section>

            <section className="cafe-card p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="text-base font-semibold text-[#342A23]">
                  กำลังจะถึง ({upcomingTasks.length})
                </h3>
                <button
                  type="button"
                  onClick={() => navigate('calendar')}
                  className="text-xs font-medium text-[#795B45] hover:underline inline-flex items-center gap-1"
                >
                  เปิดปฏิทิน <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {upcomingTasks.length === 0 ? (
                <p className="py-6 text-sm text-[#887A6D] text-center">
                  ยังไม่มีกำหนดส่งล่วงหน้าในรายการนี้
                </p>
              ) : (
                <div>{upcomingTasks.map((t) => renderTaskRow(t))}</div>
              )}
            </section>
          </div>

          {/* Right secondary column: Recently Updated Notes + Completed + Optional Groups */}
          <div className="lg:col-span-4 space-y-6">
            <section className="cafe-card paper-surface p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-[#342A23]">
                  <NotebookPen className="w-4 h-4 text-[#795B45]" />
                  บันทึกล่าสุด
                </h3>
                <button
                  type="button"
                  onClick={() => navigate('notes')}
                  className="text-xs font-medium text-[#795B45] hover:underline"
                >
                  เปิดสมุดโน้ต
                </button>
              </div>
              {recentNotes.length === 0 ? (
                <p className="py-2 text-xs text-[#887A6D] leading-relaxed">
                  ยังไม่มีบันทึกส่วนตัว ลองจดสรุปบทเรียนหรือสูตรสำคัญเก็บไว้อ่านทบทวน
                </p>
              ) : (
                <div className="space-y-2">
                  {recentNotes.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => navigate('notes')}
                      className="cafe-press w-full text-left px-3 py-2.5 rounded-xl bg-[#FFFEFB] border border-[#E6DED3] hover:border-[#B58B68]"
                    >
                      <p className="text-sm font-medium text-[#342A23] truncate">{n.title}</p>
                      <p className="text-xs text-[#887A6D] truncate mt-0.5 tabular-nums">
                        {n.subject ? `${n.subject} · ` : ''}
                        {formatThaiDate(n.updatedAt)}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="cafe-card p-5">
              <h3 className="text-base font-semibold text-[#342A23] mb-2">เสร็จล่าสุด</h3>
              {recentlyCompleted.length === 0 ? (
                <p className="py-3 text-xs text-[#887A6D]">
                  เมื่อคุณติ๊กงานที่เสร็จแล้ว รายการจะแสดงที่นี่
                </p>
              ) : (
                <div>{recentlyCompleted.map((t) => renderTaskRow(t, 'done'))}</div>
              )}
            </section>

            <section className="rounded-2xl bg-[#FAF6F0] border border-[#E6DED3] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-[#342A23]">
                  <Users className="w-4 h-4 text-[#795B45]" />
                  กลุ่มของฉัน (ไม่บังคับ)
                </h3>
                <button
                  type="button"
                  onClick={() => navigate('groups')}
                  className="text-xs font-medium text-[#795B45] hover:underline"
                >
                  ทั้งหมด
                </button>
              </div>
              {memberships.length === 0 ? (
                <p className="text-xs text-[#887A6D] leading-relaxed">
                  StudySpace ใช้งานแบบส่วนตัวได้เต็มที่ หรือจะสร้างกลุ่มเล็ก ๆ เพื่อแชร์การบ้านกับเพื่อนก็ได้เช่นกัน
                </p>
              ) : (
                <div className="space-y-2">
                  {memberships.slice(0, 3).map((m) => (
                    <button
                      key={m.classroomId}
                      type="button"
                      onClick={() => openClassroom(m.classroomId, 'sharedTasks')}
                      className="cafe-press w-full text-left px-3 py-2.5 rounded-xl bg-[#FFFEFB] border border-[#EEE7DD] hover:border-[#B58B68]"
                    >
                      <p className="text-sm font-medium text-[#342A23] truncate">{m.classroomName}</p>
                      <p className="text-xs text-[#887A6D] truncate mt-0.5">
                        {m.subject || 'กลุ่มเรียนร่วมกัน'}
                      </p>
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
