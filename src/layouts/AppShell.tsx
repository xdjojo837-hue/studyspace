import React, { useState } from 'react';
import {
  BarChart3,
  Bell,
  BellOff,
  BookOpen,
  Bookmark,
  Calendar,
  CheckCheck,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Home,
  LayoutGrid,
  Menu,
  NotebookPen,
  Plus,
  Settings,
  Timer,
  Users,
  X,
  AlertTriangle,
} from 'lucide-react';
import type { MainNavRoute } from '../types';
import { useApp } from '../contexts/AppContext';
import { resendVerificationEmail } from '../services/authentication/authService';
import { formatThaiDateTime } from '../utils/thaiDate';
import { getThaiErrorMessage } from '../services/firebase/config';

const NAV_ITEMS: { id: MainNavRoute; label: string; mobileLabel?: string; icon: React.ComponentType<{ className?: string }>; mobile?: boolean }[] = [
  { id: 'home', label: 'ภาพรวม', icon: Home, mobile: true },
  { id: 'tasks', label: 'การบ้าน', icon: CheckSquare, mobile: true },
  { id: 'calendar', label: 'ปฏิทิน', icon: Calendar, mobile: true },
  { id: 'subjects', label: 'รายวิชา', icon: Bookmark },
  { id: 'timetable', label: 'ตารางเรียน', icon: LayoutGrid },
  { id: 'notes', label: 'บันทึก', icon: NotebookPen },
  { id: 'focus', label: 'โหมดโฟกัส', mobileLabel: 'โฟกัส', icon: Timer, mobile: true },
  { id: 'groups', label: 'กลุ่มของฉัน', mobileLabel: 'กลุ่ม', icon: Users, mobile: true },
  { id: 'analytics', label: 'สถิติ', icon: BarChart3 },
  { id: 'settings', label: 'ตั้งค่า', icon: Settings },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    user,
    profile,
    route,
    navigate,
    notifications,
    unreadCount,
    markNotifRead,
    markAllRead,
    openClassroom,
    refreshProfile,
    pushToast,
    setQuickAddOpen,
    focusMuteNotifications,
  } = useApp();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const isNavActive = (id: MainNavRoute) => {
    if (route === id) return true;
    if (route === 'classroom' && id === 'groups') return true;
    if (route === 'join' && id === 'groups') return true;
    return false;
  };

  const currentLabel =
    NAV_ITEMS.find((i) => i.id === route)?.label ??
    (route === 'classroom' ? 'กลุ่มเรียนร่วมกัน' : route === 'join' ? 'เข้าร่วมกลุ่ม' : 'StudySpace');

  const handleResendVerify = async () => {
    setVerifying(true);
    try {
      await resendVerificationEmail();
      pushToast('ส่งอีเมลยืนยันเรียบร้อยแล้ว กรุณาตรวจสอบกล่องจดหมาย', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setVerifying(false);
    }
  };

  const handleCheckVerify = async () => {
    setVerifying(true);
    try {
      await refreshProfile();
      pushToast('อัปเดตสถานะบัญชีแล้ว', 'info');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F1EA] flex">
      {/* Desktop Collapsible Left Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-[#EFE9DF] border-r border-[#E0D7CB] sticky top-0 h-screen transition-[width] duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[252px]'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[#E0D7CB]">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="flex items-center gap-2.5 min-w-0 text-left"
          >
            <div className="w-8 h-8 rounded-lg bg-[#8B6B52] text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            {!collapsed && (
              <span className="font-display font-semibold text-base tracking-tight text-[#302820] truncate">
                StudySpace
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'ขยายแถบด้านข้าง' : 'ย่อแถบด้านข้าง'}
            className="w-7 h-7 rounded-md flex items-center justify-center text-[#87796C] hover:bg-[#E5DDD1] hover:text-[#302820] transition-colors shrink-0"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="เมนูหลัก">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-[#302820] shadow-xs border border-[#E0D7CB]'
                    : 'text-[#6A5D52] hover:bg-[#E5DDD1]/70 hover:text-[#302820] border border-transparent'
                } ${collapsed ? 'justify-center px-0' : ''}`}
              >
                <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-[#8B6B52]' : ''}`} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#E0D7CB]">
          <button
            type="button"
            onClick={() => navigate('settings')}
            className={`w-full flex items-center gap-2.5 p-2 rounded-lg hover:bg-[#E5DDD1]/70 transition-colors text-left ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            {profile?.photoURL ? (
              <img
                src={profile.photoURL}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-[#D9CFC2] shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-[#8B6B52] text-white flex items-center justify-center text-xs font-semibold shrink-0">
                {(profile?.displayName || user?.email || 'U').slice(0, 1).toUpperCase()}
              </div>
            )}
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#302820] truncate">
                  {profile?.displayName || user?.displayName || 'ผู้ใช้งาน'}
                </p>
                <p className="text-xs text-[#87796C] truncate">
                  สมุดวางแผนการเรียนส่วนตัว
                </p>
              </div>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[#F5F1EA]/90 backdrop-blur-md border-b border-[#E0D7CB] px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="เปิดเมนูเพิ่มเติม"
              className="lg:hidden w-9 h-9 rounded-lg flex items-center justify-center text-[#302820] hover:bg-[#EBE4DA] transition-colors shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-semibold text-[#302820] truncate">
              {currentLabel}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0 relative">
            <button
              type="button"
              onClick={() => setQuickAddOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#8B6B52] text-white text-xs font-medium hover:bg-[#74563F] transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มงาน
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="การแจ้งเตือน"
              className="relative w-9 h-9 rounded-lg flex items-center justify-center text-[#302820] hover:bg-[#EBE4DA] transition-colors"
            >
              {focusMuteNotifications ? (
                <BellOff className="w-[18px] h-[18px] text-[#87796C]" />
              ) : (
                <Bell className="w-[18px] h-[18px]" />
              )}
              {unreadCount > 0 && !focusMuteNotifications && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#9B4B44] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* Notifications Dropdown */}
            {notifOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setNotifOpen(false)}
                />
                <div className="absolute right-0 top-11 z-50 w-80 sm:w-96 bg-white border border-[#E0D7CB] rounded-2xl shadow-lg overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-[#EBE4DA]">
                    <span className="text-sm font-semibold text-[#302820]">การแจ้งเตือน</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markAllRead()}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#8B6B52] hover:underline"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        อ่านทั้งหมด
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#F5F1EA]">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#87796C]">
                        ยังไม่มีการแจ้งเตือนในขณะนี้
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={async () => {
                            if (!n.read) await markNotifRead(n.id);
                            setNotifOpen(false);
                            if (n.classroomId) {
                              openClassroom(
                                n.classroomId,
                                n.type === 'announcement' ? 'announcements' : 'sharedTasks'
                              );
                            }
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-[#FAF7F2] transition-colors ${
                            !n.read ? 'bg-[#FBF7F1]' : 'bg-white'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className={`text-sm ${!n.read ? 'font-semibold text-[#302820]' : 'font-medium text-[#6A5D52]'}`}>
                              {n.title}
                            </p>
                            {!n.read && (
                              <span className="text-[10px] font-medium text-[#8B6B52] shrink-0">ใหม่</span>
                            )}
                          </div>
                          {n.message && (
                            <p className="text-xs text-[#87796C] mt-0.5 line-clamp-2">{n.message}</p>
                          )}
                          <p className="text-[11px] text-[#87796C] mt-1 flex items-center gap-1 tabular-nums">
                            <Clock className="w-3 h-3" />
                            {formatThaiDateTime(n.createdAt)}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </header>

        {/* Email verification notice for Email/Password accounts */}
        {user && !user.emailVerified && (
          <div className="mx-4 lg:mx-8 mt-4 p-4 rounded-xl bg-[#FBF3E7] border border-[#E6D4B8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-sm text-[#735229]">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <p className="leading-snug">
                กรุณายืนยันอีเมล <span className="font-semibold">{user.email}</span> ก่อนสร้างหรือเข้าร่วมกลุ่มแชร์งานกับเพื่อน เพื่อความปลอดภัยของบัญชี
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={verifying}
                onClick={handleResendVerify}
                className="px-3 py-1.5 rounded-lg border border-[#D4BC96] bg-white text-xs font-medium text-[#735229] hover:bg-[#FAF6EF]"
              >
                ส่งอีเมลอีกครั้ง
              </button>
              <button
                type="button"
                disabled={verifying}
                onClick={handleCheckVerify}
                className="px-3 py-1.5 rounded-lg bg-[#8B6B52] text-white text-xs font-medium hover:bg-[#74563F]"
              >
                ยืนยันแล้ว รีเฟรช
              </button>
            </div>
          </div>
        )}

        {/* Main workspace viewport */}
        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 lg:px-8 py-6 lg:py-8 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Drawer Menu for secondary sections */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#302820]/35"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[82vw] bg-[#EFE9DF] h-full flex flex-col border-r border-[#E0D7CB] shadow-xl">
            <div className="h-16 px-4 flex items-center justify-between border-b border-[#E0D7CB]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#8B6B52] text-white flex items-center justify-center">
                  <BookOpen className="w-4 h-4" />
                </div>
                <span className="font-display font-semibold text-base text-[#302820]">StudySpace</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="ปิดเมนู"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[#302820]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      navigate(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? 'bg-white text-[#302820] border border-[#E0D7CB]'
                        : 'text-[#6A5D52] hover:bg-[#E5DDD1]/70'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${active ? 'text-[#8B6B52]' : ''}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Mobile Responsive Bottom Navigation (<= 64px, under 15% sticky cap) */}
      <nav
        aria-label="แถบนำทางด้านล่าง"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-white/95 backdrop-blur-md border-t border-[#E0D7CB] grid grid-cols-5"
      >
        {NAV_ITEMS.filter((i) => i.mobile).map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium min-h-[44px] ${
                active ? 'text-[#8B6B52]' : 'text-[#87796C]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="truncate max-w-[68px]">{item.mobileLabel || item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
