import React from 'react';
import { BookOpen, Loader2 } from 'lucide-react';
import { AppProvider, useApp } from './contexts/AppContext';
import { LanguageProvider } from './i18n/LanguageContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/auth/AuthScreen';
import { AppShell } from './layouts/AppShell';
import { ToastContainer } from './components/ui/Common';
import { QuickAddTaskModal } from './components/tasks/QuickAddTaskModal';
import { HomePage } from './pages/HomePage';
import { HomeworkPage } from './pages/HomeworkPage';
import { SubjectsPage } from './pages/SubjectsPage';
import { ClassroomsPage } from './pages/ClassroomsPage';
import { JoinClassroomPage } from './pages/JoinClassroomPage';
import { ClassroomWorkspacePage } from './pages/ClassroomWorkspacePage';
import { CalendarPage } from './pages/CalendarPage';
import { TimetablePage } from './pages/TimetablePage';
import { MaterialsAndNotesPage } from './pages/MaterialsAndNotesPage';
import { FocusModePage } from './pages/FocusModePage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { SettingsPage } from './pages/SettingsPage';

const StudySpaceRouter: React.FC = () => {
  const { authReady, user, route } = useApp();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F5F1EA] flex flex-col items-center justify-center gap-3 text-[#887A6D]">
        <div className="w-11 h-11 rounded-xl bg-[#795B45] text-white flex items-center justify-center">
          <BookOpen className="w-5 h-5" />
        </div>
        <div className="inline-flex items-center gap-2 text-sm">
          <Loader2 className="w-4 h-4 animate-spin text-[#795B45]" />
          <span>กำลังโหลด StudySpace...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const renderPage = () => {
    switch (route) {
      case 'home':
        return <HomePage />;
      case 'tasks':
        return <HomeworkPage />;
      case 'calendar':
        return <CalendarPage />;
      case 'subjects':
        return <SubjectsPage />;
      case 'timetable':
        return <TimetablePage />;
      case 'notes':
        return <MaterialsAndNotesPage />;
      case 'focus':
        return <FocusModePage />;
      case 'groups':
        return <ClassroomsPage />;
      case 'join':
        return <JoinClassroomPage />;
      case 'classroom':
        return <ClassroomWorkspacePage />;
      case 'analytics':
        return <AnalyticsPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <HomePage />;
    }
  };

  return (
    <AppShell>
      {renderPage()}
      <QuickAddTaskModal />
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AppProvider>
          <StudySpaceRouter />
          <ToastContainer />
        </AppProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
