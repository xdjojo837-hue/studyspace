import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type {
  ClassroomTab,
  HomeworkTask,
  JoinIntent,
  MainNavRoute,
  NotificationItem,
  Subject,
  UserMembership,
  UserProfile,
} from '../types';
import {
  clearDriveAccessToken,
  ensureUserProfile,
  getCachedDriveAccessToken,
  logoutUser,
  reloadCurrentUser,
  subscribeAuth,
} from '../services/authentication/authService';
import { listUserMemberships } from '../services/firestore/classroomService';
import { listHomeworkTasks, listSubjects } from '../services/firestore/personalService';
import {
  createSelfNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  showBrowserNotification,
} from '../services/notifications/notificationService';
import { testConnection, getThaiErrorMessage } from '../services/firebase/config';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

const JOIN_INTENT_KEY = 'studyspace_pending_join';

function readInitialJoinIntent(): JoinIntent | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const classId = params.get('class')?.trim();
    const invite = params.get('invite')?.trim();
    const code = params.get('code')?.trim().toUpperCase();
    if (classId && invite) {
      const intent: JoinIntent = { classroomId: classId, invitationToken: invite };
      sessionStorage.setItem(JOIN_INTENT_KEY, JSON.stringify(intent));
      return intent;
    }
    if (code) {
      const intent: JoinIntent = { inviteCode: code };
      sessionStorage.setItem(JOIN_INTENT_KEY, JSON.stringify(intent));
      return intent;
    }
    const stored = sessionStorage.getItem(JOIN_INTENT_KEY);
    if (stored) {
      return JSON.parse(stored) as JoinIntent;
    }
  } catch {
    // Ignore storage parse issues
  }
  return null;
}

interface AppContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  subjects: Subject[];
  subjectsLoading: boolean;
  homeworkTasks: HomeworkTask[];
  homeworkLoading: boolean;
  memberships: UserMembership[];
  membershipsLoading: boolean;
  notifications: NotificationItem[];
  unreadCount: number;
  route: MainNavRoute;
  activeClassroomId: string | null;
  activeClassroomTab: ClassroomTab;
  pendingJoin: JoinIntent | null;
  driveConnected: boolean;
  quickAddOpen: boolean;
  focusMuteNotifications: boolean;
  toasts: ToastMessage[];
  navigate: (route: MainNavRoute, options?: { classroomId?: string; tab?: ClassroomTab }) => void;
  openClassroom: (classroomId: string, tab?: ClassroomTab) => void;
  setPendingJoin: (intent: JoinIntent | null) => void;
  setQuickAddOpen: (open: boolean) => void;
  setFocusMuteNotifications: (muted: boolean) => void;
  refreshProfile: () => Promise<void>;
  refreshSubjects: () => Promise<void>;
  refreshHomeworkTasks: () => Promise<void>;
  refreshPersonalData: () => Promise<void>;
  refreshMemberships: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markNotifRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  pushToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
  refreshDriveStatus: () => void;
  signOut: () => Promise<void>;
  notifyUser: (title: string, message?: string, type?: NotificationItem['type'], classroomId?: string) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectsLoading, setSubjectsLoading] = useState(false);
  const [homeworkTasks, setHomeworkTasks] = useState<HomeworkTask[]>([]);
  const [homeworkLoading, setHomeworkLoading] = useState(false);
  const [memberships, setMemberships] = useState<UserMembership[]>([]);
  const [membershipsLoading, setMembershipsLoading] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [pendingJoin, setPendingJoinState] = useState<JoinIntent | null>(() => readInitialJoinIntent());
  const [route, setRoute] = useState<MainNavRoute>(() => (readInitialJoinIntent() ? 'join' : 'home'));
  const [activeClassroomId, setActiveClassroomId] = useState<string | null>(null);
  const [activeClassroomTab, setActiveClassroomTab] = useState<ClassroomTab>('sharedTasks');
  const [driveConnected, setDriveConnected] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [focusMuteNotifications, setFocusMuteNotifications] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastSeq = useRef(0);
  const muteRef = useRef(false);
  muteRef.current = focusMuteNotifications;

  const pushToast = useCallback((message: string, type: ToastMessage['type'] = 'info') => {
    if (muteRef.current && type === 'info') return;
    const id = `t_${Date.now()}_${++toastSeq.current}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const setPendingJoin = useCallback((intent: JoinIntent | null) => {
    setPendingJoinState(intent);
    try {
      if (intent) {
        sessionStorage.setItem(JOIN_INTENT_KEY, JSON.stringify(intent));
      } else {
        sessionStorage.removeItem(JOIN_INTENT_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const refreshDriveStatus = useCallback(() => {
    setDriveConnected(Boolean(getCachedDriveAccessToken()));
  }, []);

  const refreshSubjects = useCallback(async () => {
    if (!user) {
      setSubjects([]);
      return;
    }
    setSubjectsLoading(true);
    try {
      const list = await listSubjects(user.uid);
      setSubjects(list);
    } catch (error) {
      pushToast(getThaiErrorMessage(error), 'error');
    } finally {
      setSubjectsLoading(false);
    }
  }, [user, pushToast]);

  const refreshHomeworkTasks = useCallback(async () => {
    if (!user) {
      setHomeworkTasks([]);
      return;
    }
    setHomeworkLoading(true);
    try {
      const list = await listHomeworkTasks(user.uid);
      setHomeworkTasks(list);
    } catch (error) {
      pushToast(getThaiErrorMessage(error), 'error');
    } finally {
      setHomeworkLoading(false);
    }
  }, [user, pushToast]);

  const refreshPersonalData = useCallback(async () => {
    await Promise.all([refreshSubjects(), refreshHomeworkTasks()]);
  }, [refreshSubjects, refreshHomeworkTasks]);

  const refreshMemberships = useCallback(async () => {
    if (!user) {
      setMemberships([]);
      return;
    }
    setMembershipsLoading(true);
    try {
      const list = await listUserMemberships(user.uid);
      setMemberships(list);
    } catch (error) {
      pushToast(getThaiErrorMessage(error), 'error');
    } finally {
      setMembershipsLoading(false);
    }
  }, [user, pushToast]);

  const refreshNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      return;
    }
    try {
      const list = await listNotifications(user.uid);
      setNotifications(list);
    } catch {
      // Silent on initial load if index missing or empty
    }
  }, [user]);

  const refreshProfile = useCallback(async () => {
    const current = await reloadCurrentUser();
    if (current) {
      setUser(current);
      try {
        const p = await ensureUserProfile(current);
        setProfile(p);
      } catch (error) {
        pushToast(getThaiErrorMessage(error), 'error');
      }
    }
  }, [pushToast]);

  useEffect(() => {
    void testConnection();
    const unsub = subscribeAuth(async (firebaseUser) => {
      setUser(firebaseUser);
      setDriveConnected(Boolean(getCachedDriveAccessToken()));
      if (firebaseUser) {
        try {
          const p = await ensureUserProfile(firebaseUser);
          setProfile(p);
        } catch (err) {
          pushToast(getThaiErrorMessage(err), 'error');
        }
        setSubjectsLoading(true);
        setHomeworkLoading(true);
        const [sbjRes, hwRes, memRes, notifRes] = await Promise.allSettled([
          listSubjects(firebaseUser.uid),
          listHomeworkTasks(firebaseUser.uid),
          listUserMemberships(firebaseUser.uid),
          listNotifications(firebaseUser.uid),
        ]);
        setSubjects(sbjRes.status === 'fulfilled' ? sbjRes.value : []);
        setHomeworkTasks(hwRes.status === 'fulfilled' ? hwRes.value : []);
        setMemberships(memRes.status === 'fulfilled' ? memRes.value : []);
        setNotifications(notifRes.status === 'fulfilled' ? notifRes.value : []);
        setSubjectsLoading(false);
        setHomeworkLoading(false);
      } else {
        setProfile(null);
        setSubjects([]);
        setHomeworkTasks([]);
        setMemberships([]);
        setNotifications([]);
        clearDriveAccessToken();
      }
      setAuthReady(true);
    });
    return unsub;
  }, [pushToast]);

  useEffect(() => {
    if (user && pendingJoin && route !== 'join') {
      setRoute('join');
    }
  }, [user, pendingJoin, route]);

  const navigate = useCallback(
    (next: MainNavRoute, options?: { classroomId?: string; tab?: ClassroomTab }) => {
      setRoute(next);
      if (options?.classroomId) setActiveClassroomId(options.classroomId);
      if (options?.tab) setActiveClassroomTab(options.tab);
      if (next !== 'join') {
        const params = new URLSearchParams(window.location.search);
        if (window.location.pathname === '/join' || params.has('class') || params.has('invite') || params.has('code')) {
          window.history.replaceState({}, '', '/');
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const openClassroom = useCallback((classroomId: string, tab: ClassroomTab = 'sharedTasks') => {
    setActiveClassroomId(classroomId);
    setActiveClassroomTab(tab);
    setRoute('classroom');
    const params = new URLSearchParams(window.location.search);
    if (window.location.pathname === '/join' || params.has('class') || params.has('invite') || params.has('code')) {
      window.history.replaceState({}, '', '/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const markNotifRead = useCallback(
    async (id: string) => {
      if (!user) return;
      try {
        await markNotificationRead(user.uid, id);
        setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
      } catch (error) {
        pushToast(getThaiErrorMessage(error), 'error');
      }
    },
    [user, pushToast]
  );

  const markAllRead = useCallback(async () => {
    if (!user) return;
    try {
      await markAllNotificationsRead(user.uid, notifications);
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch (error) {
      pushToast(getThaiErrorMessage(error), 'error');
    }
  }, [user, notifications, pushToast]);

  const notifyUser = useCallback(
    async (
      title: string,
      message?: string,
      type: NotificationItem['type'] = 'assignment',
      classroomId?: string
    ) => {
      if (!user) return;
      try {
        await createSelfNotification(user.uid, { title, message, type, classroomId });
        if (profile?.browserNotifications && !muteRef.current) {
          showBrowserNotification(title, message);
        }
        await refreshNotifications();
      } catch {
        // Non-critical notification failure
      }
    },
    [user, profile?.browserNotifications, refreshNotifications]
  );

  const signOut = useCallback(async () => {
    await logoutUser();
    setDriveConnected(false);
    setActiveClassroomId(null);
    setFocusMuteNotifications(false);
    setRoute('home');
    pushToast('ออกจากระบบเรียบร้อยแล้ว', 'success');
  }, [pushToast]);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

  const value = useMemo<AppContextValue>(
    () => ({
      authReady,
      user,
      profile,
      subjects,
      subjectsLoading,
      homeworkTasks,
      homeworkLoading,
      memberships,
      membershipsLoading,
      notifications,
      unreadCount,
      route,
      activeClassroomId,
      activeClassroomTab,
      pendingJoin,
      driveConnected,
      quickAddOpen,
      focusMuteNotifications,
      toasts,
      navigate,
      openClassroom,
      setPendingJoin,
      setQuickAddOpen,
      setFocusMuteNotifications,
      refreshProfile,
      refreshSubjects,
      refreshHomeworkTasks,
      refreshPersonalData,
      refreshMemberships,
      refreshNotifications,
      markNotifRead,
      markAllRead,
      pushToast,
      dismissToast,
      refreshDriveStatus,
      signOut,
      notifyUser,
    }),
    [
      authReady,
      user,
      profile,
      subjects,
      subjectsLoading,
      homeworkTasks,
      homeworkLoading,
      memberships,
      membershipsLoading,
      notifications,
      unreadCount,
      route,
      activeClassroomId,
      activeClassroomTab,
      pendingJoin,
      driveConnected,
      quickAddOpen,
      focusMuteNotifications,
      toasts,
      navigate,
      openClassroom,
      setPendingJoin,
      refreshProfile,
      refreshSubjects,
      refreshHomeworkTasks,
      refreshPersonalData,
      refreshMemberships,
      refreshNotifications,
      markNotifRead,
      markAllRead,
      pushToast,
      dismissToast,
      refreshDriveStatus,
      signOut,
      notifyUser,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
