import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { SearchModal } from './components/SearchModal';
import { ToastNotification } from './components/ToastNotification';
import { FullscreenPlayer } from './components/FullscreenPlayer';

// Pages
import { HomePage } from './pages/HomePage';
import { MoviesPage } from './pages/MoviesPage';
import { TVShowsPage } from './pages/TVShowsPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { WatchlistPage } from './pages/WatchlistPage';
import { SettingsPage } from './pages/SettingsPage';
import { MediaDetailPage } from './pages/MediaDetailPage';

const AppContent: React.FC = () => {
  const { route, videoSource } = useApp();

  // Dedicated Fullscreen Playback Mode: no navbar, header, sidebar, footer, or UI chrome
  if (route.type === 'watch') {
    const activeSource = route.source || videoSource;
    return (
      <FullscreenPlayer
        key={`player-${activeSource}-${route.mediaType}-${route.id}-${route.season || 1}-${route.episode || 1}`}
        mediaType={route.mediaType}
        id={route.id}
        season={route.season}
        episode={route.episode}
        source={activeSource}
      />
    );
  }

  const renderActiveRoute = () => {
    switch (route.type) {
      case 'home':
        return <HomePage />;
      case 'movies':
        return <MoviesPage />;
      case 'tv':
        return <TVShowsPage />;
      case 'discover':
        return <DiscoverPage />;
      case 'watchlist':
        return <WatchlistPage />;
      case 'settings':
        return <SettingsPage />;
      case 'details':
        return (
          <MediaDetailPage
            key={`details-${route.mediaType}-${route.id}`}
            mediaType={route.mediaType}
            id={route.id}
          />
        );
      default:
        return <HomePage />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0a0a0a] text-white">
      <Navbar />
      <main className="flex-1 w-full">
        {renderActiveRoute()}
      </main>
      <Footer />

      {/* Global Search & Notifications */}
      <SearchModal />
      <ToastNotification />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
