import React, { useEffect, useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { CalendarEventType, PersonalEvent } from '../types';
import { EVENT_TYPE_LABELS_TH, THAI_SHORT_DAYS } from '../types';
import { listClassroomEvents } from '../services/firestore/academicService';
import {
  deletePersonalEvent,
  listPersonalEvents,
  listSharedTasksOnce,
  savePersonalEvent,
} from '../services/firestore/personalService';
import { buildBangkokDueTimestampDate } from '../utils/homework';
import {
  formatThaiDate,
  formatThaiDateLong,
  formatThaiMonthYear,
  formatThaiTime,
  getMonthGridDays,
  toBangkokDateKey,
  toJsDate,
} from '../utils/thaiDate';
import { ConfirmDialog, LoadingRows, Modal } from '../components/ui/Common';
import { getThaiErrorMessage } from '../services/firebase/config';

type ViewMode = 'month' | 'week' | 'day';

interface CalendarItem {
  id: string;
  source: 'personal_task' | 'personal_event' | 'group_task' | 'group_event';
  subjectId?: string;
  classroomId?: string;
  label: string;
  title: string;
  type: CalendarEventType;
  color?: string;
  date: Date;
  dateKey: string;
  personalEvent?: PersonalEvent;
}

export const CalendarPage: React.FC = () => {
  const { user, subjects, homeworkTasks, memberships, openClassroom, navigate, pushToast } = useApp();
  const [view, setView] = useState<ViewMode>('month');
  const [cursor, setCursor] = useState(() => new Date());
  const [selectedKey, setSelectedKey] = useState(() => toBangkokDateKey(new Date()));
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [groupFilter, setGroupFilter] = useState('all');

  const [personalEvents, setPersonalEvents] = useState<PersonalEvent[]>([]);
  const [groupItems, setGroupItems] = useState<CalendarItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Personal Event Modal
  const [evtModalOpen, setEvtModalOpen] = useState(false);
  const [editingEvt, setEditingEvt] = useState<PersonalEvent | null>(null);
  const [evtTitle, setEvtTitle] = useState('');
  const [evtDesc, setEvtDesc] = useState('');
  const [evtType, setEvtType] = useState<CalendarEventType>('event');
  const [evtSubjectId, setEvtSubjectId] = useState('');
  const [evtDate, setEvtDate] = useState(() => toBangkokDateKey(new Date()));
  const [evtTime, setEvtTime] = useState('09:00');
  const [evtSaving, setEvtSaving] = useState(false);
  const [deleteEvt, setDeleteEvt] = useState<PersonalEvent | null>(null);

  const loadPersonalEvents = async () => {
    if (!user) return;
    try {
      const list = await listPersonalEvents(user.uid);
      setPersonalEvents(list);
    } catch {
      setPersonalEvents([]);
    }
  };

  useEffect(() => {
    if (!user) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [pEvts, ...grpLists] = await Promise.all([
          listPersonalEvents(user.uid).catch(() => [] as PersonalEvent[]),
          ...memberships.slice(0, 15).map(async (m) => {
            const [sTasks, evts] = await Promise.all([
              listSharedTasksOnce(m.classroomId).catch(() => []),
              listClassroomEvents(m.classroomId).catch(() => []),
            ]);
            const out: CalendarItem[] = [];
            for (const st of sTasks) {
              if (!st.dueAt) continue;
              const d = toJsDate(st.dueAt);
              out.push({
                id: `gt_${st.id}`,
                source: 'group_task',
                classroomId: m.classroomId,
                label: `กลุ่ม: ${m.classroomName}`,
                title: st.title,
                type: 'deadline',
                date: d,
                dateKey: toBangkokDateKey(d),
              });
            }
            for (const ev of evts) {
              const d = toJsDate(ev.startAt);
              out.push({
                id: `ge_${ev.id}`,
                source: 'group_event',
                classroomId: m.classroomId,
                label: `กลุ่ม: ${m.classroomName}`,
                title: ev.title,
                type: ev.type,
                date: d,
                dateKey: toBangkokDateKey(d),
              });
            }
            return out;
          }),
        ]);
        if (!active) return;
        setPersonalEvents(pEvts);
        setGroupItems(grpLists.flat());
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [user, memberships]);

  const subjectById = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const allItems = useMemo(() => {
    const out: CalendarItem[] = [];
    for (const t of homeworkTasks) {
      if (!t.dueAt) continue;
      const d = toJsDate(t.dueAt);
      const subj = t.subjectId ? subjectById.get(t.subjectId) : undefined;
      out.push({
        id: `ht_${t.id}`,
        source: 'personal_task',
        subjectId: t.subjectId,
        label: subj?.name || t.subjectName || 'การบ้านส่วนตัว',
        title: t.status === 'completed' ? `✓ ${t.title}` : t.title,
        type: t.category === 'exam' ? 'exam' : 'deadline',
        color: subj?.color,
        date: d,
        dateKey: toBangkokDateKey(d),
      });
    }
    for (const ev of personalEvents) {
      const d = toJsDate(ev.startAt);
      const subj = ev.subjectId ? subjectById.get(ev.subjectId) : undefined;
      out.push({
        id: `pe_${ev.id}`,
        source: 'personal_event',
        subjectId: ev.subjectId,
        label: subj?.name || ev.subjectName || 'กิจกรรมส่วนตัว',
        title: ev.title,
        type: ev.type,
        color: subj?.color,
        date: d,
        dateKey: toBangkokDateKey(d),
        personalEvent: ev,
      });
    }
    out.push(...groupItems);
    return out.sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [homeworkTasks, personalEvents, groupItems, subjectById]);

  const filtered = useMemo(() => {
    return allItems.filter((item) => {
      if (subjectFilter !== 'all') {
        if (item.source === 'group_task' || item.source === 'group_event') return false;
        if (item.subjectId !== subjectFilter) return false;
      }
      if (groupFilter === 'personal_only') {
        if (item.source === 'group_task' || item.source === 'group_event') return false;
      } else if (groupFilter !== 'all') {
        if (item.classroomId !== groupFilter) return false;
      }
      return true;
    });
  }, [allItems, subjectFilter, groupFilter]);

  const byDateKey = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const item of filtered) {
      const list = map.get(item.dateKey) ?? [];
      list.push(item);
      map.set(item.dateKey, list);
    }
    return map;
  }, [filtered]);

  const monthDays = useMemo(() => getMonthGridDays(cursor.getFullYear(), cursor.getMonth()), [cursor]);

  const weekDays = useMemo(() => {
    const base = new Date(cursor);
    const start = new Date(base.getTime() - base.getDay() * 86400000);
    return Array.from({ length: 7 }, (_, i) => new Date(start.getTime() + i * 86400000));
  }, [cursor]);

  const shiftPeriod = (dir: -1 | 1) => {
    const next = new Date(cursor);
    if (view === 'month') next.setMonth(next.getMonth() + dir);
    else if (view === 'week') next.setDate(next.getDate() + dir * 7);
    else next.setDate(next.getDate() + dir);
    setCursor(next);
    setSelectedKey(toBangkokDateKey(next));
  };

  const openAddEvent = (dateKey?: string) => {
    setEditingEvt(null);
    setEvtTitle('');
    setEvtDesc('');
    setEvtType('event');
    setEvtSubjectId('');
    setEvtDate(dateKey || selectedKey);
    setEvtTime('09:00');
    setEvtModalOpen(true);
  };

  const openEditEvent = (ev: PersonalEvent) => {
    setEditingEvt(ev);
    setEvtTitle(ev.title);
    setEvtDesc(ev.description || '');
    setEvtType(ev.type);
    setEvtSubjectId(ev.subjectId || '');
    setEvtDate(toBangkokDateKey(ev.startAt));
    const d = toJsDate(ev.startAt);
    const rawHour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', hour12: false }).format(d);
    const hh = (rawHour === '24' ? '00' : rawHour).padStart(2, '0');
    const mm = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', minute: '2-digit' }).format(d).padStart(2, '0');
    setEvtTime(`${hh}:${mm}`);
    setEvtModalOpen(true);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !evtTitle.trim()) return;
    const startAt = buildBangkokDueTimestampDate(evtDate, evtTime);
    if (!startAt) {
      pushToast('กรุณาเลือกวันที่ให้ถูกต้อง', 'error');
      return;
    }
    setEvtSaving(true);
    try {
      const subj = subjects.find((s) => s.id === evtSubjectId);
      await savePersonalEvent(user.uid, {
        id: editingEvt?.id,
        title: evtTitle.trim(),
        description: evtDesc.trim(),
        type: evtType,
        subjectId: subj?.id ?? '',
        subjectName: subj?.name ?? '',
        startAt,
      });
      await loadPersonalEvents();
      setEvtModalOpen(false);
      pushToast(editingEvt ? 'อัปเดตกิจกรรมเรียบร้อยแล้ว' : 'เพิ่มกิจกรรมส่วนตัวแล้ว', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setEvtSaving(false);
    }
  };

  const handleDeleteEvent = async () => {
    if (!user || !deleteEvt) return;
    try {
      await deletePersonalEvent(user.uid, deleteEvt.id);
      await loadPersonalEvents();
      setDeleteEvt(null);
      pushToast('ลบกิจกรรมเรียบร้อยแล้ว', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    }
  };

  const todayKey = toBangkokDateKey(new Date());
  const selectedItems = byDateKey.get(selectedKey) ?? [];

  const toneForType = (t: CalendarEventType) => {
    if (t === 'exam') return 'bg-[#F9ECEA] text-[#9B4B44]';
    if (t === 'deadline') return 'bg-[#FBF3E7] text-[#A27136]';
    if (t === 'study') return 'bg-[#EDF3EE] text-[#4F7259]';
    return 'bg-[#EFE9DF] text-[#5B4636]';
  };

  const handleItemClick = (ev: CalendarItem) => {
    if (ev.source === 'personal_event' && ev.personalEvent) {
      openEditEvent(ev.personalEvent);
    } else if (ev.source === 'personal_task') {
      navigate('tasks');
    } else if (ev.classroomId) {
      openClassroom(ev.classroomId, ev.source === 'group_task' ? 'sharedTasks' : 'calendar');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#302820]">ปฏิทินการเรียนส่วนตัว</h2>
          <p className="text-sm text-[#87796C]">
            แสดงเวลาประเทศไทย (Asia/Bangkok) และปี พ.ศ. รวมกำหนดส่งการบ้าน กิจกรรมส่วนตัว และกลุ่มที่เข้าร่วม
          </p>
        </div>

        <button
          type="button"
          onClick={() => openAddEvent()}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F] whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          เพิ่มกิจกรรม
        </button>
      </div>

      {/* Filters + View switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label="กรองตามรายวิชา"
            className="px-3 py-2 rounded-lg border border-[#E0D7CB] bg-white text-xs font-medium text-[#302820]"
          >
            <option value="all">ทุกรายวิชา</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            aria-label="กรองแหล่งข้อมูล"
            className="px-3 py-2 rounded-lg border border-[#E0D7CB] bg-white text-xs font-medium text-[#302820]"
          >
            <option value="all">ส่วนตัว + ทุกกลุ่ม</option>
            <option value="personal_only">เฉพาะส่วนตัว</option>
            {memberships.map((m) => (
              <option key={m.classroomId} value={m.classroomId}>
                กลุ่ม: {m.classroomName}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#EBE4DA]/70">
          {([
            ['day', 'รายวัน'],
            ['week', 'รายสัปดาห์'],
            ['month', 'รายเดือน'],
          ] as [ViewMode, string][]).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                view === id ? 'bg-white text-[#302820] shadow-xs' : 'text-[#6A5D52]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Period navigation */}
      <div className="flex items-center justify-between bg-white border border-[#E0D7CB] rounded-xl px-4 py-3">
        <div className="flex items-center gap-2">
          <CalendarIcon className="w-4 h-4 text-[#8B6B52]" />
          <h3 className="text-base font-semibold text-[#302820]">
            {view === 'day' ? formatThaiDateLong(cursor) : formatThaiMonthYear(cursor)}
          </h3>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const now = new Date();
              setCursor(now);
              setSelectedKey(toBangkokDateKey(now));
            }}
            className="px-3 py-1.5 rounded-lg border border-[#E0D7CB] text-xs font-medium text-[#302820] hover:bg-[#FAF7F2]"
          >
            วันนี้
          </button>
          <button
            type="button"
            onClick={() => shiftPeriod(-1)}
            aria-label="ช่วงก่อนหน้า"
            className="w-8 h-8 rounded-lg flex items-center justify-center border border-[#E0D7CB] hover:bg-[#FAF7F2]"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => shiftPeriod(1)}
            aria-label="ช่วงถัดไป"
            className="w-8 h-8 rounded-lg flex items-center justify-center border border-[#E0D7CB] hover:bg-[#FAF7F2]"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingRows count={4} />
      ) : view === 'month' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 bg-white border border-[#E0D7CB] rounded-2xl overflow-hidden">
            <div className="grid grid-cols-7 border-b border-[#EBE4DA] bg-[#FAF7F2]">
              {THAI_SHORT_DAYS.map((d) => (
                <div key={d} className="py-2.5 text-center text-xs font-medium text-[#87796C]">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 divide-x divide-y divide-[#F0EAE0]">
              {monthDays.map((day) => {
                const key = toBangkokDateKey(day);
                const dayEvents = byDateKey.get(key) ?? [];
                const inMonth = day.getUTCMonth() === cursor.getMonth();
                const isToday = key === todayKey;
                const isSelected = key === selectedKey;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedKey(key)}
                    className={`min-h-[76px] sm:min-h-[92px] p-1.5 sm:p-2 text-left flex flex-col gap-1 transition-colors ${
                      isSelected ? 'bg-[#FBF6EE]' : 'hover:bg-[#FAF7F2]'
                    } ${!inMonth ? 'opacity-45' : ''}`}
                  >
                    <span
                      className={`text-xs font-medium w-6 h-6 rounded-full flex items-center justify-center tabular-nums ${
                        isToday ? 'bg-[#8B6B52] text-white' : 'text-[#302820]'
                      }`}
                    >
                      {day.getUTCDate()}
                    </span>
                    <div className="space-y-0.5 w-full overflow-hidden">
                      {dayEvents.slice(0, 2).map((ev) => (
                        <div
                          key={ev.id}
                          className={`px-1 py-0.5 rounded text-[10px] truncate ${toneForType(ev.type)}`}
                        >
                          {ev.title}
                        </div>
                      ))}
                      {dayEvents.length > 2 && (
                        <p className="text-[10px] text-[#87796C] px-1 tabular-nums">+{dayEvents.length - 2}</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <aside className="lg:col-span-4 bg-white border border-[#E0D7CB] rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-[#302820]">
                {formatThaiDate(new Date(`${selectedKey}T12:00:00+07:00`))}
              </h4>
              <button
                type="button"
                onClick={() => openAddEvent(selectedKey)}
                className="text-xs font-medium text-[#8B6B52] hover:underline"
              >
                + เพิ่มวันนี้
              </button>
            </div>
            {selectedItems.length === 0 ? (
              <p className="text-xs text-[#87796C] py-4">ไม่มีกำหนดส่งหรือกิจกรรมในวันนี้</p>
            ) : (
              <ul className="space-y-2.5">
                {selectedItems.map((ev) => (
                  <li key={ev.id} className="p-3 rounded-xl bg-[#FAF7F2] border border-[#EBE4DA] space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleItemClick(ev)}
                        className="text-left flex-1 min-w-0 space-y-0.5"
                      >
                        <p className="text-xs text-[#8B6B52] font-medium tabular-nums">
                          {EVENT_TYPE_LABELS_TH[ev.type]} · {formatThaiTime(ev.date)} น.
                        </p>
                        <p className="text-sm font-semibold text-[#302820]">{ev.title}</p>
                        <p className="text-xs text-[#87796C]">{ev.label}</p>
                      </button>
                      {ev.source === 'personal_event' && ev.personalEvent && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditEvent(ev.personalEvent!)}
                            aria-label="แก้ไขกิจกรรม"
                            className="p-1 text-[#87796C] hover:text-[#302820]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteEvt(ev.personalEvent!)}
                            aria-label="ลบกิจกรรม"
                            className="p-1 text-[#87796C] hover:text-[#9B4B44]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      ) : view === 'week' ? (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDays.map((day) => {
            const key = toBangkokDateKey(day);
            const list = byDateKey.get(key) ?? [];
            return (
              <div
                key={key}
                className={`bg-white border rounded-xl p-3 space-y-2 min-h-[160px] ${
                  key === todayKey ? 'border-[#8B6B52]' : 'border-[#E0D7CB]'
                }`}
              >
                <p className="text-xs font-semibold text-[#302820] tabular-nums">{formatThaiDate(day)}</p>
                {list.length === 0 ? (
                  <p className="text-[11px] text-[#87796C]">ว่าง</p>
                ) : (
                  list.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => handleItemClick(ev)}
                      className={`w-full text-left p-2 rounded-lg text-[11px] space-y-0.5 ${toneForType(ev.type)}`}
                    >
                      <p className="font-semibold line-clamp-2">{ev.title}</p>
                      <p className="opacity-80 tabular-nums">{formatThaiTime(ev.date)} น.</p>
                    </button>
                  ))
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-[#E0D7CB] rounded-2xl p-6 space-y-3">
          {(byDateKey.get(toBangkokDateKey(cursor)) ?? []).length === 0 ? (
            <p className="text-sm text-[#87796C] text-center py-8">ไม่มีรายการในวันนี้</p>
          ) : (
            (byDateKey.get(toBangkokDateKey(cursor)) ?? []).map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => handleItemClick(ev)}
                className="w-full text-left p-4 rounded-xl bg-[#FAF7F2] border border-[#EBE4DA] flex items-center justify-between gap-4 hover:border-[#B18B6A]"
              >
                <div>
                  <p className="text-xs font-medium text-[#8B6B52]">
                    {EVENT_TYPE_LABELS_TH[ev.type]} · {ev.label}
                  </p>
                  <p className="text-base font-semibold text-[#302820]">{ev.title}</p>
                </div>
                <span className="text-sm font-medium text-[#302820] tabular-nums shrink-0">
                  {formatThaiTime(ev.date)} น.
                </span>
              </button>
            ))
          )}
        </div>
      )}

      {/* Personal Event Modal */}
      <Modal
        open={evtModalOpen}
        onClose={() => !evtSaving && setEvtModalOpen(false)}
        title={editingEvt ? 'แก้ไขกิจกรรมส่วนตัว' : 'เพิ่มกิจกรรมส่วนตัว'}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveEvent} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#302820] mb-1.5">ชื่อกิจกรรม *</label>
            <input
              required
              value={evtTitle}
              onChange={(e) => setEvtTitle(e.target.value)}
              placeholder="เช่น สอบกลางภาค หรือ อ่านทบทวนบทที่ 2"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-[#302820] mb-1.5">ประเภท</label>
              <select
                value={evtType}
                onChange={(e) => setEvtType(e.target.value as CalendarEventType)}
                className="w-full px-3 py-2.5 rounded-lg border border-[#E0D7CB] bg-white text-sm"
              >
                {(Object.keys(EVENT_TYPE_LABELS_TH) as CalendarEventType[]).map((k) => (
                  <option key={k} value={k}>
                    {EVENT_TYPE_LABELS_TH[k]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#302820] mb-1.5">รายวิชา</label>
              <select
                value={evtSubjectId}
                onChange={(e) => setEvtSubjectId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[#E0D7CB] bg-white text-sm"
              >
                <option value="">ไม่ระบุ</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-[#302820] mb-1.5">วันที่</label>
              <input
                type="date"
                required
                value={evtDate}
                onChange={(e) => setEvtDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[#E0D7CB] text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#302820] mb-1.5">เวลา</label>
              <input
                type="time"
                required
                value={evtTime}
                onChange={(e) => setEvtTime(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[#E0D7CB] text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#302820] mb-1.5">รายละเอียดเพิ่มเติม</label>
            <textarea
              rows={2}
              value={evtDesc}
              onChange={(e) => setEvtDesc(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E0D7CB] text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEvtModalOpen(false)} className="px-4 py-2 rounded-lg border border-[#E0D7CB] text-sm">
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={evtSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#8B6B52] text-white text-sm font-medium"
            >
              {evtSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              บันทึก
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteEvt)}
        title="ลบกิจกรรมส่วนตัว"
        description={`ต้องการลบกิจกรรม "${deleteEvt?.title ?? ''}" ใช่หรือไม่?`}
        confirmLabel="ลบกิจกรรม"
        onConfirm={() => void handleDeleteEvent()}
        onCancel={() => setDeleteEvt(null)}
      />
    </div>
  );
};
