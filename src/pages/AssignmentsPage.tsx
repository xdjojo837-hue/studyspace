import React, { useEffect, useMemo, useState } from 'react';
import { ClipboardList, Search } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { Assignment, Submission, SubmissionStatus } from '../types';
import { PRIORITY_LABELS_TH } from '../types';
import { getOwnSubmission, listAssignments } from '../services/firestore/academicService';
import { formatThaiDateTime, getRelativeThaiDueLabel } from '../utils/thaiDate';
import { computeEffectiveStatus } from '../utils/analytics';
import { EmptyState, LoadingRows, StatusText } from '../components/ui/Common';

type FilterStatus = 'all' | SubmissionStatus;

export const AssignmentsPage: React.FC = () => {
  const { user, memberships, openClassroom } = useApp();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<(Assignment & { classroomName: string; role: string })[]>([]);
  const [subs, setSubs] = useState<Record<string, Submission | null>>({});
  const [filter, setFilter] = useState<FilterStatus>('all');
  const [queryText, setQueryText] = useState('');

  useEffect(() => {
    if (!user) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const results = await Promise.all(
          memberships.slice(0, 20).map(async (m) => {
            const list = await listAssignments(m.classroomId).catch(() => [] as Assignment[]);
            const subList = await Promise.all(
              list.map((a) => getOwnSubmission(m.classroomId, a.id, user.uid).catch(() => null))
            );
            return { m, list, subList };
          })
        );
        if (!active) return;
        const merged: (Assignment & { classroomName: string; role: string })[] = [];
        const map: Record<string, Submission | null> = {};
        for (const r of results) {
          r.list.forEach((a, i) => {
            if (a.status === 'active') {
              merged.push({ ...a, classroomName: r.m.classroomName, role: r.m.role });
              map[a.id] = r.subList[i];
            }
          });
        }
        merged.sort((a, b) => a.dueAt.toMillis() - b.dueAt.toMillis());
        setItems(merged);
        setSubs(map);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [user, memberships]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return items.filter((a) => {
      const eff = computeEffectiveStatus(a.dueAt, subs[a.id]);
      if (filter !== 'all' && eff !== filter) return false;
      if (q && !`${a.title} ${a.subject} ${a.classroomName}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, subs, filter, queryText]);

  const filters: { id: FilterStatus; label: string }[] = [
    { id: 'all', label: 'ทั้งหมด' },
    { id: 'not_started', label: 'ยังไม่เริ่ม' },
    { id: 'in_progress', label: 'กำลังทำ' },
    { id: 'submitted', label: 'ส่งแล้ว' },
    { id: 'reviewed', label: 'ตรวจแล้ว' },
    { id: 'late', label: 'เลยกำหนด' },
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-semibold text-[#302820]">การบ้านทั้งหมด</h2>
        <p className="text-sm text-[#87796C]">
          รวบรวมงานที่ได้รับมอบหมายจากทุกห้องเรียนที่คุณเข้าร่วม พร้อมสถานะแยกรายบุคคล
        </p>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#EBE4DA]/70 overflow-x-auto">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                filter === f.id
                  ? 'bg-white text-[#302820] shadow-xs'
                  : 'text-[#6A5D52] hover:text-[#302820]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-[#87796C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="ค้นหาชื่องาน วิชา ห้องเรียน..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E0D7CB] bg-white text-sm focus:border-[#8B6B52] outline-none"
          />
        </div>
      </div>

      {loading ? (
        <LoadingRows count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="w-6 h-6" />}
          title="ไม่พบการบ้านในตัวกรองนี้"
          description="เมื่อมีการมอบหมายงานจากห้องเรียนของคุณ รายการและกำหนดส่งจะปรากฏที่นี่"
        />
      ) : (
        <div className="bg-white border border-[#E0D7CB] rounded-2xl divide-y divide-[#EBE4DA]">
          {filtered.map((a) => {
            const st = computeEffectiveStatus(a.dueAt, subs[a.id]);
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => openClassroom(a.classroomId, 'assignments')}
                className="w-full text-left px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF7F2] transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs text-[#87796C] truncate tabular-nums">
                    {a.classroomName} · {a.subject} · {PRIORITY_LABELS_TH[a.priority]}
                  </p>
                  <p className="text-sm font-semibold text-[#302820] truncate">{a.title}</p>
                  <p className="text-xs text-[#87796C] tabular-nums">
                    ครบกำหนด {formatThaiDateTime(a.dueAt)} ({getRelativeThaiDueLabel(a.dueAt)})
                  </p>
                </div>
                <div className="shrink-0 flex items-center gap-4">
                  <StatusText status={st} />
                  <span className="text-xs font-medium text-[#8B6B52]">เปิดงาน →</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
