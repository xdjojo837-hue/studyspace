import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Users } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { FocusSession } from '../types';
import { listFocusSessions } from '../services/firestore/academicService';
import { listSharedTasksOnce } from '../services/firestore/personalService';
import { calculatePersonalProductivity, groupFocusBySubject } from '../utils/homework';
import { groupFocusMinutesByLast7Days } from '../utils/analytics';
import { LoadingRows, ProgressIndicator } from '../components/ui/Common';

type StatsRange = 'day' | 'week' | 'month';

export const AnalyticsPage: React.FC = () => {
  const { user, subjects, homeworkTasks, memberships } = useApp();
  const [range, setRange] = useState<StatsRange>('week');
  const [loading, setLoading] = useState(true);
  const [focusSessions, setFocusSessions] = useState<FocusSession[]>([]);
  const [groupStats, setGroupStats] = useState<
    { classroomId: string; name: string; total: number; doneByMe: number }[]
  >([]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [sessions, ...groupLists] = await Promise.all([
          listFocusSessions(user.uid).catch(() => [] as FocusSession[]),
          ...memberships.slice(0, 10).map(async (m) => {
            const tasks = await listSharedTasksOnce(m.classroomId).catch(() => []);
            const doneByMe = tasks.filter((t) => (t.completedByIds || []).includes(user.uid)).length;
            return {
              classroomId: m.classroomId,
              name: m.classroomName,
              total: tasks.length,
              doneByMe,
            };
          }),
        ]);
        if (!active) return;
        setFocusSessions(sessions);
        setGroupStats(groupLists);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [user, memberships]);

  const stats = useMemo(
    () => calculatePersonalProductivity(homeworkTasks, focusSessions, range),
    [homeworkTasks, focusSessions, range]
  );

  const focusChart = useMemo(
    () => groupFocusMinutesByLast7Days(focusSessions),
    [focusSessions]
  );

  const subjectDist = useMemo(
    () => groupFocusBySubject(focusSessions, subjects),
    [focusSessions, subjects]
  );

  if (loading) return <LoadingRows count={4} />;

  const hours = Math.floor(stats.focusMinutes / 60);
  const minsRem = stats.focusMinutes % 60;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold text-[#342A23] tracking-tight">สถิติการเรียนส่วนตัว</h2>
          <p className="text-sm text-[#887A6D]">
            คำนวณจากรายการการบ้านและรอบโฟกัสจริงของคุณใน Firestore เท่านั้น ไม่มีการจำลองตัวเลข
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-[10px] bg-[#EEE7DD] self-start">
          {([
            ['day', 'วันนี้'],
            ['week', '7 วัน'],
            ['month', '30 วัน'],
          ] as [StatsRange, string][]).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setRange(id)}
              className={`cafe-press px-3.5 py-1.5 rounded-[8px] text-xs font-medium ${
                range === id ? 'bg-[#FFFEFB] text-[#342A23] shadow-xs' : 'text-[#6A5C50]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="cafe-card p-5 space-y-1">
          <p className="text-xs font-medium text-[#887A6D]">การบ้านที่เสร็จแล้ว</p>
          <p className="text-2xl font-semibold text-[#71866C] tabular-nums">
            {stats.completed}{' '}
            <span className="text-xs font-normal text-[#887A6D]">/ {stats.total} งาน</span>
          </p>
        </div>
        <div className="cafe-card p-5 space-y-1">
          <p className="text-xs font-medium text-[#887A6D]">ค้างทำ / เลยกำหนด</p>
          <p className="text-2xl font-semibold text-[#342A23] tabular-nums">
            {stats.pending}{' '}
            <span className={`text-xs font-medium ${stats.overdue > 0 ? 'text-[#B66D62]' : 'text-[#887A6D]'}`}>
              / เลย {stats.overdue}
            </span>
          </p>
        </div>
        <div className="cafe-card p-5 space-y-1">
          <p className="text-xs font-medium text-[#887A6D]">อัตราเสร็จตรงเวลา</p>
          <p className="text-2xl font-semibold text-[#795B45] tabular-nums">{stats.onTimeRate}%</p>
        </div>
        <div className="cafe-card p-5 space-y-1">
          <p className="text-xs font-medium text-[#887A6D]">
            เวลาโฟกัส ({range === 'day' ? 'วันนี้' : range === 'week' ? '7 วัน' : '30 วัน'})
          </p>
          <p className="text-2xl font-semibold text-[#342A23] tabular-nums">
            {hours > 0 ? `${hours} ชม. ${minsRem} น.` : `${minsRem} นาที`}
          </p>
          <p className="text-[11px] text-[#887A6D] tabular-nums">{stats.focusSessionsCount} รอบ</p>
        </div>
      </section>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 cafe-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#795B45]" />
            <h3 className="text-base font-semibold text-[#342A23]">เวลาโฟกัสรายวัน (7 วันล่าสุด)</h3>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={focusChart} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEE7DD" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#887A6D', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#887A6D', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: '#F5F1EA' }}
                  contentStyle={{
                    backgroundColor: '#FFFEFB',
                    border: '1px solid #E6DED3',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                  formatter={(val) => [`${val} นาที`, 'เวลาโฟกัส']}
                />
                <Bar dataKey="minutes" fill="#795B45" radius={[6, 6, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 cafe-card p-6 space-y-4">
          <h3 className="text-base font-semibold text-[#342A23]">การกระจายเวลาตามรายวิชา</h3>
          {subjectDist.length === 0 ? (
            <p className="text-xs text-[#887A6D] py-12 text-center leading-relaxed">
              ยังไม่มีรอบโฟกัสที่ผูกกับรายวิชา ลองเลือกวิชาก่อนเริ่มจับเวลาในโหมดโฟกัส
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={subjectDist} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
                  <XAxis type="number" tick={{ fill: '#887A6D', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={92}
                    tick={{ fill: '#342A23', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val) => [`${val} นาที`, 'เวลารวม']}
                    contentStyle={{
                      backgroundColor: '#FFFEFB',
                      border: '1px solid #E6DED3',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="minutes" radius={[0, 6, 6, 0]} barSize={20}>
                    {subjectDist.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Optional Peer Group Progress */}
      {groupStats.length > 0 && (
        <section className="space-y-3">
          <h3 className="inline-flex items-center gap-2 text-base font-semibold text-[#342A23]">
            <Users className="w-4 h-4 text-[#795B45]" />
            ความคืบหน้างานแชร์ในกลุ่ม (ไม่บังคับ)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {groupStats.map((g) => {
              const pct = g.total > 0 ? Math.round((g.doneByMe / g.total) * 100) : 0;
              return (
                <div key={g.classroomId} className="cafe-card p-5 space-y-2.5">
                  <ProgressIndicator
                    value={pct}
                    label={g.name}
                    showPercent
                  />
                  <p className="text-xs text-[#71866C] tabular-nums">
                    ฉันทำเสร็จ {g.doneByMe}/{g.total} รายการ
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
