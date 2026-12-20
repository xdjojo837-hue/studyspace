import React from 'react';
import { MediaLabProvider, useMediaLab } from './context/MediaLabContext';
import { SidebarLayout } from './components/SidebarLayout';
import { OverviewPage } from './pages/OverviewPage';
import { StudyVideosPage } from './pages/StudyVideosPage';
import { YouTubeFocusPage } from './pages/YouTubeFocusPage';
import { LocalMp3Page } from './pages/LocalMp3Page';
import { FocusTimerPage } from './pages/FocusTimerPage';
import { FeasibilityDashboardPage } from './pages/FeasibilityDashboardPage';
import { SettingsPage } from './pages/SettingsPage';

const ActivePageRouter: React.FC = () => {
  const { page } = useMediaLab();

  switch (page) {
    case 'study':
      return <StudyVideosPage />;
    case 'focus':
      return <YouTubeFocusPage />;
    case 'mp3':
      return <LocalMp3Page />;
    case 'timer':
      return <FocusTimerPage />;
    case 'tests':
      return <FeasibilityDashboardPage />;
    case 'settings':
      return <SettingsPage />;
    case 'overview':
    default:
      return <OverviewPage />;
  }
};

export const App: React.FC = () => {
  return (
    <MediaLabProvider>
      <SidebarLayout>
        <ActivePageRouter />
      </SidebarLayout>
    </MediaLabProvider>
  );
};

export default App;
