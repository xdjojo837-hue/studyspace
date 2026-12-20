import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  ExternalLink,
  FolderOpen,
  Loader2,
  Plus,
  Trash2,
  UserMinus,
  Users,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type {
  Announcement,
  CalendarEvent,
  CalendarEventType,
  Classroom,
  ClassroomMember,
  ClassroomRole,
  ClassroomTab,
  Material,
  MaterialCategory,
} from '../types';
import {
  EVENT_TYPE_LABELS_TH,
  MATERIAL_CATEGORY_LABELS_TH,
  ROLE_LABELS_TH,
} from '../types';
import {
  DEFAULT_COVER_IMAGES,
  getClassroomById,
  listClassroomMembers,
  removeMemberFromClassroom,
  syncUserMembershipRole,
  updateMemberRole,
} from '../services/firestore/classroomService';
import {
  createClassroomEvent,
  createMaterial,
  deleteClassroomEvent,
  deleteMaterial,
  listAnnouncements,
  listClassroomEvents,
  listMaterials,
} from '../services/firestore/academicService';
import { listSharedTasksOnce } from '../services/firestore/personalService';
import type { SharedGroupTask } from '../types';
import { buildAttachmentFromManualUrl } from '../services/google-drive/driveService';
import { formatThaiDate, formatThaiDateTime, getBangkokDateInputValue, parseBangkokDateTimeLocal } from '../utils/thaiDate';
import { getThaiErrorMessage } from '../services/firebase/config';
import { EmptyState, LoadingRows, Modal, SafeImage } from '../components/ui/Common';
import { GroupSharedTasksTab } from '../components/classroom/GroupSharedTasksTab';
import { ClassroomAnnouncementsTab } from '../components/classroom/ClassroomAnnouncementsTab';
import { ClassroomInvitesAndSettingsTab } from '../components/classroom/ClassroomInvitesAndSettingsTab';

const TABS: { id: ClassroomTab; label: string }[] = [
  { id: 'sharedTasks', label: 'งานแชร์' },
  { id: 'overview', label: 'ภาพรวม' },
  { id: 'announcements', label: 'กระดานคุย' },
  { id: 'members', label: 'สมาชิก' },
  { id: 'materials', label: 'ไฟล์แชร์' },
  { id: 'calendar', label: 'ปฏิทินกลุ่ม' },
  { id: 'settings', label: 'คำเชิญและตั้งค่า' },
];

export const ClassroomWorkspacePage: React.FC = () => {
  const { user, profile, memberships, refreshMemberships, activeClassroomId, activeClassroomTab, navigate, pushToast } = useApp();
  const initialTab: ClassroomTab = activeClassroomTab === 'assignments' ? 'sharedTasks' : activeClassroomTab;
  const [tab, setTab] = useState<ClassroomTab>(initialTab);
  const [classroom, setClassroom] = useState<Classroom | null>(null);
  const [members, setMembers] = useState<ClassroomMember[]>([]);
  const [sharedTasks, setSharedTasks] = useState<SharedGroupTask[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add material modal
  const [matOpen, setMatOpen] = useState(false);
  const [matTitle, setMatTitle] = useState('');
  const [matDesc, setMatDesc] = useState('');
  const [matCategory, setMatCategory] = useState<MaterialCategory>('document');
  const [matUrl, setMatUrl] = useState('');
  const [matSaving, setMatSaving] = useState(false);

  // Add event modal
  const [evtOpen, setEvtOpen] = useState(false);
  const [evtTitle, setEvtTitle] = useState('');
  const [evtType, setEvtType] = useState<CalendarEventType>('exam');
  const [evtStart, setEvtStart] = useState(() => getBangkokDateInputValue(new Date(Date.now() + 86400000)));
  const [evtDesc, setEvtDesc] = useState('');
  const [evtSaving, setEvtSaving] = useState(false);

  useEffect(() => {
    setTab(activeClassroomTab === 'assignments' ? 'sharedTasks' : activeClassroomTab);
  }, [activeClassroomTab, activeClassroomId]);

  const loadAll = useCallback(async () => {
    if (!activeClassroomId) return;
    setLoading(true);
    setError(null);
    try {
      const [cls, mems, shws, anns, mats, evts] = await Promise.all([
        getClassroomById(activeClassroomId),
        listClassroomMembers(activeClassroomId),
        listSharedTasksOnce(activeClassroomId),
        listAnnouncements(activeClassroomId),
        listMaterials(activeClassroomId),
        listClassroomEvents(activeClassroomId),
      ]);
      if (!cls) {
        setError('ไม่พบข้อมูลกลุ่ม หรือคุณไม่มีสิทธิ์เข้าถึงกลุ่มนี้');
        setClassroom(null);
      } else {
        setClassroom(cls);
        setMembers(mems);
        setSharedTasks(shws);
        setAnnouncements(anns);
        setMaterials(mats);
        setEvents(evts);
      }
    } catch (err) {
      setError(getThaiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [activeClassroomId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const myMember = members.find((m) => m.uid === user?.uid);
  const role: ClassroomRole = myMember?.role ?? (classroom?.ownerId === user?.uid ? 'owner' : 'member');
  const isOwner = role === 'owner';
  const isStaff = role === 'owner' || role === 'admin' || role === 'teacher';

  const syncedRoleRef = useRef<string | null>(null);
  useEffect(() => {
    if (!user || !classroom || !myMember) return;
    const cached = memberships.find((m) => m.classroomId === classroom.id);
    const key = `${classroom.id}:${myMember.role}`;
    if (cached && cached.role !== myMember.role && syncedRoleRef.current !== key) {
      syncedRoleRef.current = key;
      void syncUserMembershipRole(user.uid, classroom.id, myMember.role).then((ok) => {
        if (ok) void refreshMemberships();
      });
    }
  }, [user, classroom, myMember, memberships, refreshMemberships]);

  const handleAddMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !classroom) return;
    setMatSaving(true);
    try {
      const parsed = buildAttachmentFromManualUrl(matUrl, matTitle);
      await createMaterial(
        classroom.id,
        { uid: user.uid, displayName: profile?.displayName || user.displayName || 'สมาชิก' },
        {
          title: matTitle,
          description: matDesc,
          category: matCategory,
          webViewLink: parsed.url,
          driveFileId: parsed.driveFileId,
          fileName: parsed.name,
          mimeType: parsed.mimeType,
        }
      );
      setMatOpen(false);
      setMatTitle('');
      setMatDesc('');
      setMatUrl('');
      await loadAll();
      pushToast('เพิ่มไฟล์แชร์เรียบร้อยแล้ว', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setMatSaving(false);
    }
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !classroom) return;
    setEvtSaving(true);
    try {
      await createClassroomEvent(classroom.id, user.uid, {
        title: evtTitle,
        description: evtDesc,
        type: evtType,
        subject: classroom.subject,
        startAt: parseBangkokDateTimeLocal(evtStart),
      });
      setEvtOpen(false);
      setEvtTitle('');
      setEvtDesc('');
      await loadAll();
      pushToast('เพิ่มกิจกรรมลงปฏิทินกลุ่มแล้ว', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setEvtSaving(false);
    }
  };

  if (loading) return <LoadingRows count={4} />;
  if (error || !classroom) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => navigate('groups')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#795B45] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          กลับไปหน้ากลุ่มของฉัน
        </button>
        <div className="bg-white border border-[#E6C5C1] rounded-2xl p-8 text-center text-sm text-[#B66D62]">
          {error || 'ไม่พบกลุ่มเรียน'}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => navigate('groups')}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#887A6D] hover:text-[#342A23]"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        กลับไปกลุ่มของฉัน
      </button>

      {/* Group Header */}
      <header className="cafe-card overflow-hidden">
        <div className="h-32 sm:h-40 bg-[#EEE7DD] overflow-hidden relative">
          <SafeImage
            src={classroom.coverImage || DEFAULT_COVER_IMAGES[0]}
            alt={classroom.name}
            containerClassName="!absolute inset-0 w-full h-full"
            className="w-full h-full object-cover"
            overlayClassName="absolute inset-0 bg-gradient-to-t from-[#342A23]/75 via-[#342A23]/28 to-transparent"
          />
          <div className="relative z-10 h-full flex flex-col justify-end px-5 pb-4 text-[#FFFEFB]">
            <p className="text-xs opacity-90">
              {classroom.subject}
              {classroom.gradeLevel ? ` · ${classroom.gradeLevel}` : ''}
              {classroom.roomNumber ? ` · ${classroom.roomNumber}` : ''}
            </p>
            <h2 className="text-xl sm:text-2xl font-semibold mt-0.5 truncate">{classroom.name}</h2>
          </div>
        </div>
        <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-[#887A6D] space-y-0.5">
            <p>
              เจ้าของกลุ่ม: <span className="font-medium text-[#342A23]">{classroom.teacherName}</span> · สมาชิก{' '}
              <span className="font-medium text-[#342A23] tabular-nums">
                {classroom.memberCount} / {classroom.capacity}
              </span>{' '}
              คน · บทบาทของคุณ: <span className="font-medium text-[#795B45]">{ROLE_LABELS_TH[role]}</span>
            </p>
            {classroom.description && <p className="line-clamp-1">{classroom.description}</p>}
          </div>
          {isStaff && (
            <button
              type="button"
              onClick={() => setTab('settings')}
              className="px-3.5 py-2 rounded-lg border border-[#D9CFC2] text-xs font-medium text-[#342A23] hover:bg-[#FAF6F0] shrink-0 whitespace-nowrap"
            >
              เชิญเพื่อน / QR Code
            </button>
          )}
        </div>

        {/* Group Navigation Tabs */}
        <nav
          className="px-3 border-t border-[#EEE7DD] flex items-center gap-1 overflow-x-auto"
          aria-label="เมนูกลุ่ม"
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? 'border-[#795B45] text-[#342A23]'
                  : 'border-transparent text-[#887A6D] hover:text-[#342A23]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Overview */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-5">
            <section className="bg-white border border-[#E6DED3] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#342A23]">งานแชร์ล่าสุด</h3>
                <button
                  type="button"
                  onClick={() => setTab('sharedTasks')}
                  className="text-xs font-medium text-[#795B45] hover:underline"
                >
                  ดูทั้งหมด ({sharedTasks.length})
                </button>
              </div>
              {sharedTasks.length === 0 ? (
                <p className="text-xs text-[#887A6D] py-2">ยังไม่มีงานแชร์ในกลุ่ม</p>
              ) : (
                <ul className="divide-y divide-[#F5F1EA]">
                  {sharedTasks.slice(0, 4).map((t) => (
                    <li key={t.id} className="py-2.5">
                      <p className="text-sm font-medium text-[#342A23]">{t.title}</p>
                      <p className="text-xs text-[#887A6D] tabular-nums">
                        {t.dueAt ? `ครบกำหนด ${formatThaiDateTime(t.dueAt)} · ` : ''}
                        เพื่อนทำเสร็จ {t.completedByIds?.length ?? 0}/{Math.max(members.length, 1)} คน
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="bg-white border border-[#E6DED3] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#342A23]">โพสต์ล่าสุดในกระดานคุย</h3>
                <button
                  type="button"
                  onClick={() => setTab('announcements')}
                  className="text-xs font-medium text-[#795B45] hover:underline"
                >
                  ดูทั้งหมด ({announcements.length})
                </button>
              </div>
              {announcements.length === 0 ? (
                <p className="text-xs text-[#887A6D] py-2">ยังไม่มีข้อความในกระดานคุย</p>
              ) : (
                <ul className="divide-y divide-[#F5F1EA]">
                  {announcements.slice(0, 3).map((an) => (
                    <li key={an.id} className="py-2.5">
                      <p className="text-sm font-medium text-[#342A23]">{an.title}</p>
                      <p className="text-xs text-[#887A6D] tabular-nums">
                        {an.authorName} · {formatThaiDate(an.createdAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="lg:col-span-5 space-y-5">
            <section className="bg-white border border-[#E6DED3] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#342A23]">เอกสารล่าสุด</h3>
                <button
                  type="button"
                  onClick={() => setTab('materials')}
                  className="text-xs font-medium text-[#795B45] hover:underline"
                >
                  ดูทั้งหมด ({materials.length})
                </button>
              </div>
              {materials.length === 0 ? (
                <p className="text-xs text-[#887A6D] py-2">ยังไม่มีเอกสารประกอบการเรียน</p>
              ) : (
                <ul className="space-y-2">
                  {materials.slice(0, 4).map((m) => (
                    <li key={m.id}>
                      <a
                        href={m.webViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#FAF6F0] border border-[#EEE7DD] text-xs hover:border-[#B58B68]"
                      >
                        <span className="truncate font-medium text-[#342A23]">{m.title}</span>
                        <ExternalLink className="w-3.5 h-3.5 text-[#795B45] shrink-0" />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="bg-white border border-[#E6DED3] rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-[#342A23]">กำหนดการสอบและกิจกรรม</h3>
              {events.length === 0 ? (
                <p className="text-xs text-[#887A6D] py-2">ยังไม่มีกิจกรรมที่กำลังจะมาถึง</p>
              ) : (
                <ul className="divide-y divide-[#F5F1EA]">
                  {events.slice(0, 4).map((ev) => (
                    <li key={ev.id} className="py-2">
                      <p className="text-sm font-medium text-[#342A23]">{ev.title}</p>
                      <p className="text-xs text-[#887A6D] tabular-nums">
                        {EVENT_TYPE_LABELS_TH[ev.type]} · {formatThaiDateTime(ev.startAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {(tab === 'sharedTasks' || tab === 'assignments') && (
        <GroupSharedTasksTab classroom={classroom} role={role} members={members} />
      )}

      {tab === 'announcements' && (
        <ClassroomAnnouncementsTab
          classroom={classroom}
          role={role}
          announcements={announcements}
          onRefresh={loadAll}
        />
      )}

      {/* Members Tab (No private emails exposed!) */}
      {tab === 'members' && (
        <section className="bg-white border border-[#E6DED3] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-[#342A23]">สมาชิกกลุ่ม</h3>
              <p className="text-xs text-[#887A6D] tabular-nums">
                ทั้งหมด {members.length} / {classroom.capacity} คน (ซ่อนอีเมลส่วนตัวเพื่อความเป็นส่วนตัวของสมาชิก)
              </p>
            </div>
            <Users className="w-5 h-5 text-[#795B45]" />
          </div>
          <div className="divide-y divide-[#EEE7DD]">
            {members.map((m) => (
              <div key={m.uid} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {m.photoURL ? (
                    <img
                      src={m.photoURL}
                      alt={m.displayName}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-full object-cover border border-[#D9CFC2] shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-[#EEE7DD] text-[#342A23] flex items-center justify-center text-xs font-semibold shrink-0">
                      {m.displayName.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#342A23] truncate">
                      {m.displayName} {m.uid === user?.uid ? '(คุณ)' : ''}
                    </p>
                    <p className="text-xs text-[#887A6D] tabular-nums">
                      {ROLE_LABELS_TH[m.role]} · เข้าร่วม {formatThaiDate(m.joinedAt)}
                    </p>
                  </div>
                </div>
                {isOwner && m.role !== 'owner' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={m.role === 'teacher' ? 'admin' : m.role === 'student' ? 'member' : m.role}
                      aria-label={`เปลี่ยนบทบาทของ ${m.displayName}`}
                      onChange={async (e) => {
                        const next = e.target.value as ClassroomRole;
                        try {
                          await updateMemberRole(classroom.id, m.uid, next);
                          await loadAll();
                          pushToast(`ปรับบทบาทเป็น ${ROLE_LABELS_TH[next]} แล้ว`, 'success');
                        } catch (err) {
                          pushToast(getThaiErrorMessage(err), 'error');
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-[#E6DED3] bg-white text-xs"
                    >
                      <option value="member">สมาชิก</option>
                      <option value="admin">ผู้ดูแลกลุ่ม</option>
                    </select>
                    <button
                      type="button"
                      aria-label={`นำ ${m.displayName} ออกจากกลุ่ม`}
                      onClick={async () => {
                        try {
                          await removeMemberFromClassroom(classroom.id, m.uid);
                          await loadAll();
                          pushToast('นำสมาชิกออกจากกลุ่มแล้ว', 'success');
                        } catch (err) {
                          pushToast(getThaiErrorMessage(err), 'error');
                        }
                      }}
                      className="p-2 rounded-lg border border-[#E6C5C1] text-[#B66D62] hover:bg-[#F9ECEA]"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Learning Materials Tab */}
      {tab === 'materials' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-[#342A23]">เอกสารและสื่อการเรียน</h3>
              <p className="text-xs text-[#887A6D]">เก็บเฉพาะข้อมูลเมตาและลิงก์ Google Drive เพื่อประหยัดพื้นที่และค่าใช้จ่าย</p>
            </div>
            {isStaff && (
              <button
                type="button"
                onClick={() => setMatOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#795B45] text-white text-sm font-medium hover:bg-[#453326]"
              >
                <Plus className="w-4 h-4" />
                เพิ่มเอกสาร
              </button>
            )}
          </div>
          {materials.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="w-6 h-6" />}
              title="ยังไม่มีเอกสารการเรียน"
              description="แนบลิงก์ Google Drive, Google Docs, Slides, ใบงาน หรือวิดีโอประกอบการเรียน"
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {materials.map((m) => (
                <div key={m.id} className="bg-white border border-[#E6DED3] rounded-xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <FolderOpen className="w-5 h-5 text-[#795B45] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs text-[#795B45] font-medium">
                          {MATERIAL_CATEGORY_LABELS_TH[m.category]}
                        </p>
                        <h4 className="text-sm font-semibold text-[#342A23] truncate">{m.title}</h4>
                      </div>
                    </div>
                    {isStaff && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await deleteMaterial(classroom.id, m.id);
                            await loadAll();
                            pushToast('ลบเอกสารแล้ว', 'success');
                          } catch (err) {
                            pushToast(getThaiErrorMessage(err), 'error');
                          }
                        }}
                        aria-label={`ลบเอกสาร ${m.title}`}
                        className="text-[#887A6D] hover:text-[#B66D62]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {m.description && <p className="text-xs text-[#887A6D] leading-relaxed">{m.description}</p>}
                  <div className="flex items-center justify-between pt-2 border-t border-[#F5F1EA] text-xs">
                    <span className="text-[#887A6D] tabular-nums">โดย {m.addedByName}</span>
                    <a
                      href={m.webViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#795B45] hover:underline"
                    >
                      เปิดใน Drive / ลิงก์
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Shared Group Calendar Tab */}
      {tab === 'calendar' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-lg font-semibold text-[#342A23]">ปฏิทินและนัดหมายกลุ่ม</h3>
            {isStaff && (
              <button
                type="button"
                onClick={() => setEvtOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#795B45] text-white text-sm font-medium hover:bg-[#453326]"
              >
                <Plus className="w-4 h-4" />
                เพิ่มกิจกรรม
              </button>
            )}
          </div>
          {events.length === 0 ? (
            <EmptyState
              icon={<Calendar className="w-6 h-6" />}
              title="ยังไม่มีกิจกรรมหรือนัดหมายกลุ่ม"
              description="เพิ่มวันสอบ นัดติว หรือกำหนดส่งงานสำคัญร่วมกับเพื่อนในกลุ่ม"
            />
          ) : (
            <div className="bg-white border border-[#E6DED3] rounded-2xl divide-y divide-[#EEE7DD]">
              {events.map((ev) => (
                <div key={ev.id} className="p-4 flex items-start justify-between gap-4">
                  <div className="space-y-0.5">
                    <p className="text-xs font-medium text-[#795B45] tabular-nums">
                      {EVENT_TYPE_LABELS_TH[ev.type]} · {formatThaiDateTime(ev.startAt)}
                    </p>
                    <h4 className="text-sm font-semibold text-[#342A23]">{ev.title}</h4>
                    {ev.description && <p className="text-xs text-[#887A6D]">{ev.description}</p>}
                  </div>
                  {isStaff && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await deleteClassroomEvent(classroom.id, ev.id);
                          await loadAll();
                          pushToast('ลบกิจกรรมแล้ว', 'success');
                        } catch (err) {
                          pushToast(getThaiErrorMessage(err), 'error');
                        }
                      }}
                      aria-label={`ลบกิจกรรม ${ev.title}`}
                      className="text-[#887A6D] hover:text-[#B66D62]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'settings' && (
        <ClassroomInvitesAndSettingsTab
          classroom={classroom}
          role={role}
          members={members}
          onRefresh={loadAll}
        />
      )}

      {/* Add Material Modal */}
      <Modal open={matOpen} onClose={() => setMatOpen(false)} title="เพิ่มเอกสารการเรียน">
        <form onSubmit={handleAddMaterial} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-[#342A23]">ชื่อเอกสาร *</label>
            <input
              required
              value={matTitle}
              onChange={(e) => setMatTitle(e.target.value)}
              placeholder="เช่น สไลด์บทที่ 1 การเคลื่อนที่"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-[#342A23]">หมวดหมู่</label>
            <select
              value={matCategory}
              onChange={(e) => setMatCategory(e.target.value as MaterialCategory)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] bg-white text-sm"
            >
              {Object.entries(MATERIAL_CATEGORY_LABELS_TH).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-[#342A23]">ลิงก์ Google Drive หรือ URL *</label>
            <input
              type="url"
              required
              value={matUrl}
              onChange={(e) => setMatUrl(e.target.value)}
              placeholder="https://drive.google.com/..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm"
            />
            <p className="text-xs text-[#887A6D]">
              กรุณาตรวจสอบสิทธิ์การแชร์ไฟล์ใน Google Drive ให้เพื่อนในกลุ่มสามารถเปิดดูได้
            </p>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-[#342A23]">คำอธิบายเพิ่มเติม</label>
            <textarea
              rows={2}
              value={matDesc}
              onChange={(e) => setMatDesc(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm resize-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setMatOpen(false)} className="px-4 py-2 rounded-lg border border-[#E6DED3] text-sm">
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={matSaving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#795B45] text-white text-sm font-medium"
            >
              {matSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              บันทึกเอกสาร
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Classroom Event Modal */}
      <Modal open={evtOpen} onClose={() => setEvtOpen(false)} title="เพิ่มกิจกรรมหรือวันสอบ">
        <form onSubmit={handleAddEvent} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-[#342A23]">ชื่อกิจกรรม *</label>
            <input
              required
              value={evtTitle}
              onChange={(e) => setEvtTitle(e.target.value)}
              placeholder="เช่น สอบกลางภาค วิชาฟิสิกส์"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#342A23]">ประเภท</label>
              <select
                value={evtType}
                onChange={(e) => setEvtType(e.target.value as CalendarEventType)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] bg-white text-sm"
              >
                <option value="exam">สอบ</option>
                <option value="event">กิจกรรมกลุ่ม</option>
                <option value="deadline">กำหนดส่งงาน</option>
                <option value="study">นัดติว / ทบทวน</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#342A23]">วันและเวลา (ไทย)</label>
              <input
                type="datetime-local"
                required
                value={evtStart}
                onChange={(e) => setEvtStart(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-[#342A23]">รายละเอียด</label>
            <textarea
              rows={2}
              value={evtDesc}
              onChange={(e) => setEvtDesc(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm resize-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEvtOpen(false)} className="px-4 py-2 rounded-lg border border-[#E6DED3] text-sm">
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={evtSaving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#795B45] text-white text-sm font-medium"
            >
              {evtSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              เพิ่มกิจกรรม
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
