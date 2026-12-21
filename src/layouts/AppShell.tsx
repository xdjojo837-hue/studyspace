import React, { useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BellOff,
  Bookmark,
  Calendar,
  CheckCheck,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Home,
  LayoutGrid,
  Menu,
  NotebookPen,
  Plus,
  Settings,
  Timer,
  Users,
  X,
} from 'lucide-react';
import type { MainNavRoute } from '../types';
import { useApp } from '../contexts/AppContext';
import { resendVerificationEmail } from '../services/authentication/authService';
import { formatThaiDateTime } from '../utils/thaiDate';
import { getThaiErrorMessage } from '../services/firebase/config';
import { LanguageSwitcher } from '../components/ui/LanguageSwitcher';

const NAV_ITEMS: {
  id: MainNavRoute;
  label: string;
  mobileLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
  mobile?: boolean;
  group: 'main' | 'secondary';
}[] = [
  { id: 'home', label: 'ภาพรวม', icon: Home, mobile: true, group: 'main' },
  { id: 'tasks', label: 'การบ้าน', icon: CheckSquare, mobile: true, group: 'main' },
  { id: 'calendar', label: 'ปฏิทิน', icon: Calendar, mobile: true, group: 'main' },
  { id: 'subjects', label: 'รายวิชา', icon: Bookmark, group: 'main' },
  { id: 'timetable', label: 'ตารางเรียน', icon: LayoutGrid, group: 'main' },
  { id: 'notes', label: 'บันทึก', icon: NotebookPen, group: 'main' },
  { id: 'focus', label: 'โหมดโฟกัส', mobileLabel: 'โฟกัส', icon: Timer, mobile: true, group: 'main' },
  { id: 'analytics', label: 'สถิติ', icon: BarChart3, group: 'secondary' },
  { id: 'groups', label: 'กลุ่มของฉัน', mobileLabel: 'กลุ่ม', icon: Users, mobile: true, group: 'secondary' },
  { id: 'settings', label: 'ตั้งค่า', icon: Settings, group: 'secondary' },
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

  const renderNavItem = (item: (typeof NAV_ITEMS)[number], isMobile = false) => {
    const Icon = item.icon;
    const active = isNavActive(item.id);
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          navigate(item.id);
          if (isMobile) setMobileMenuOpen(false);
        }}
        title={!isMobile && collapsed ? item.label : undefined}
        className={`cafe-press w-full flex items-center gap-3 ${
          isMobile ? 'px-3 py-3' : 'px-3 py-2.5'
        } rounded-[10px] text-sm font-medium whitespace-nowrap ${
          active
            ? 'bg-[#FFFEFB] text-[#342A23] border border-[#E6DED3] shadow-[0_1px_3px_rgba(69,51,38,0.06)]'
            : 'text-[#6A5C50] hover:bg-[#E4DACD]/70 hover:text-[#342A23] border border-transparent'
        } ${!isMobile && collapsed ? 'justify-center px-0' : ''}`}
      >
        <Icon
          className={`${isMobile ? 'w-5 h-5' : 'w-[18px] h-[18px]'} shrink-0 transition-colors ${
            active ? 'text-[#795B45]' : 'text-[#887A6D]'
          }`}
        />
        {(isMobile || !collapsed) && <span className="truncate">{item.label}</span>}
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-[#F5F1EA] flex text-[#342A23]">
      {/* Desktop Collapsible Warm Café Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-[#EEE7DD] border-r border-[#E6DED3] sticky top-0 h-screen transition-[width] duration-200 ${
          collapsed ? 'w-[74px]' : 'w-[254px]'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[#E6DED3]">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="cafe-press flex items-center gap-2.5 min-w-0 text-left"
          >
            <div className="w-8 h-8 rounded-[10px] bg-[#795B45] text-[#FFFEFB] flex items-center justify-center shrink-0 shadow-xs">
              <Coffee className="w-4 h-4" />
            </div>
            {!collapsed && (
              <div className="min-w-0 leading-tight">
                <span className="block font-display font-semibold text-base tracking-tight text-[#342A23] truncate">
                  StudySpace
                </span>
                <span className="block text-[10px] text-[#887A6D] truncate">
                  มุมทำงานเงียบสงบของคุณ
                </span>
              </div>
            )}
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'ขยายแถบด้านข้าง' : 'ย่อแถบด้านข้าง'}
            className="cafe-press w-7 h-7 rounded-md flex items-center justify-center text-[#887A6D] hover:bg-[#E4DACD] hover:text-[#342A23] shrink-0"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="เมนูหลัก">
          <div className="space-y-1">
            {!collapsed && (
              <p className="px-3 pb-1 text-[11px] font-medium text-[#887A6D]/90 tracking-wide">
                พื้นที่ส่วนตัว
              </p>
            )}
            {NAV_ITEMS.filter((i) => i.group === 'main').map((item) => renderNavItem(item))}
          </div>

          <div className="space-y-1 pt-2 border-t border-[#E1D8CB]">
            {!collapsed && (
              <p className="px-3 pb-1 text-[11px] font-medium text-[#887A6D]/90 tracking-wide">
                เพิ่มเติม
              </p>
            )}
            {NAV_ITEMS.filter((i) => i.group === 'secondary').map((item) => renderNavItem(item))}
          </div>
        </nav>

        <div className="p-3 border-t border-[#E6DED3]">
          <button
            type="button"
            onClick={() => navigate('settings')}
            className={`cafe-press w-full flex items-center gap-2.5 p-2 rounded-[10px] hover:bg-[#E4DACD]/70 text-left ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            {profile?.photoURL ? (
              <img
                src={profile.photoURL}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-[#D7CCC0] shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-[#795B45] text-[#FFFEFB] flex items-center justify-center text-xs font-semibold shrink-0">
                {(profile?.displayName || user?.email || 'U').slice(0, 1).toUpperCase()}
              </div>
            )}
            {!collapsed && (
              <div className="min-w-0">
                <p data-no-translate className="text-sm font-medium text-[#342A23] truncate">
                  {profile?.displayName || user?.displayName || 'ผู้ใช้งาน'}
                </p>
                <p className="text-xs text-[#887A6D] truncate">สมุดวางแผนการเรียนส่วนตัว</p>
              </div>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[#F5F1EA]/90 backdrop-blur-md border-b border-[#E6DED3] px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="เปิดเมนูเพิ่มเติม"
              className="cafe-press lg:hidden w-9 h-9 rounded-[10px] flex items-center justify-center text-[#342A23] hover:bg-[#EEE7DD] shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-semibold text-[#342A23] truncate">
              {currentLabel}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0 relative">
            <LanguageSwitcher variant="compact" align="right" />
            <button
              type="button"
              onClick={() => setQuickAddOpen(true)}
              className="cafe-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#795B45] hover:bg-[#453326] text-[#FFFEFB] text-xs font-medium shadow-xs whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มงาน
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="การแจ้งเตือน"
              className="cafe-press relative w-9 h-9 rounded-[10px] flex items-center justify-center text-[#342A23] hover:bg-[#EEE7DD]"
            >
              {focusMuteNotifications ? (
                <BellOff className="w-[18px] h-[18px] text-[#887A6D]" />
              ) : (
                <Bell className="w-[18px] h-[18px]" />
              )}
              {unreadCount > 0 && !focusMuteNotifications && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B66D62] text-[#FFFEFB] text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* Notifications Dropdown */}
            {notifOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                <div className="cafe-modal-enter absolute right-0 top-11 z-50 w-80 sm:w-96 bg-[#FFFEFB] border border-[#E6DED3] rounded-2xl shadow-[0_14px_36px_-10px_rgba(69,51,38,0.18)] overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-[#EEE7DD]">
                    <span className="text-sm font-semibold text-[#342A23]">การแจ้งเตือน</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markAllRead()}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#795B45] hover:underline"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        อ่านทั้งหมด
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#F5F1EA]">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#887A6D]">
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
                          className={`w-full text-left px-4 py-3 hover:bg-[#FAF6F0] transition-colors ${
                            !n.read ? 'bg-[#FBF6EE]' : 'bg-[#FFFEFB]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p
                              className={`text-sm ${
                                !n.read ? 'font-semibold text-[#342A23]' : 'font-medium text-[#6A5C50]'
                              }`}
                            >
                              {n.title}
                            </p>
                            {!n.read && (
                              <span className="text-[10px] font-medium text-[#795B45] shrink-0">
                                ใหม่
                              </span>
                            )}
                          </div>
                          {n.message && (
                            <p className="text-xs text-[#887A6D] mt-0.5 line-clamp-2">{n.message}</p>
                          )}
                          <p className="text-[11px] text-[#887A6D] mt-1 flex items-center gap-1 tabular-nums">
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
          <div className="mx-4 lg:mx-8 mt-4 p-4 rounded-2xl bg-[#FBF4E8] border border-[#E6D4B6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-sm text-[#765629]">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <p className="leading-snug">
                กรุณายืนยันอีเมล <span data-no-translate className="font-semibold">{user.email}</span>{' '}
                ก่อนสร้างหรือเข้าร่วมกลุ่มแชร์งานกับเพื่อน เพื่อความปลอดภัยของบัญชี
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={verifying}
                onClick={handleResendVerify}
                className="cafe-press px-3 py-1.5 rounded-[10px] border border-[#D4BC96] bg-[#FFFEFB] text-xs font-medium text-[#765629] hover:bg-[#FAF6EF]"
              >
                ส่งอีเมลอีกครั้ง
              </button>
              <button
                type="button"
                disabled={verifying}
                onClick={handleCheckVerify}
                className="cafe-press px-3 py-1.5 rounded-[10px] bg-[#795B45] text-[#FFFEFB] text-xs font-medium hover:bg-[#453326]"
              >
                ยืนยันแล้ว รีเฟรช
              </button>
            </div>
          </div>
        )}

        {/* Main workspace viewport with subtle route transition */}
        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 lg:px-8 py-6 lg:py-8 pb-24 lg:pb-12">
          <div key={route} className="cafe-page-enter">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="cafe-backdrop-enter fixed inset-0 bg-[#342A23]/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="cafe-page-enter relative w-72 max-w-[82vw] bg-[#EEE7DD] h-full flex flex-col border-r border-[#E6DED3] shadow-xl">
            <div className="h-16 px-4 flex items-center justify-between border-b border-[#E6DED3]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-[10px] bg-[#795B45] text-[#FFFEFB] flex items-center justify-center">
                  <Coffee className="w-4 h-4" />
                </div>
                <span className="font-display font-semibold text-base text-[#342A23]">StudySpace</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="ปิดเมนู"
                className="cafe-press w-9 h-9 rounded-[10px] flex items-center justify-center text-[#342A23] hover:bg-[#E4DACD]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              <div className="space-y-1">
                <p className="px-3 pb-1 text-[11px] font-medium text-[#887A6D]">พื้นที่ส่วนตัว</p>
                {NAV_ITEMS.filter((i) => i.group === 'main').map((item) => renderNavItem(item, true))}
              </div>
              <div className="space-y-1 pt-2 border-t border-[#E1D8CB]">
                <p className="px-3 pb-1 text-[11px] font-medium text-[#887A6D]">เพิ่มเติม</p>
                {NAV_ITEMS.filter((i) => i.group === 'secondary').map((item) =>
                  renderNavItem(item, true)
                )}
              </div>
            </nav>
          </aside>
        </div>
      )}

      {/* Mobile Responsive Bottom Navigation */}
      <nav
        aria-label="แถบนำทางด้านล่าง"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-[#FFFEFB]/95 backdrop-blur-md border-t border-[#E6DED3] grid grid-cols-5"
      >
        {NAV_ITEMS.filter((i) => i.mobile).map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`cafe-press relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium min-h-[44px] ${
                active ? 'text-[#795B45]' : 'text-[#887A6D]'
              }`}
            >
              {active && (
                <span
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-[#795B45]"
                  aria-hidden="true"
                />
              )}
              <Icon className="w-5 h-5" />
              <span className="truncate max-w-[68px]">{item.mobileLabel || item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
