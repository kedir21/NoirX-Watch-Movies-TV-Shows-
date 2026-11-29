import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AppRoute, HistoryEntry, MediaItem, VideoSource, WatchlistEntry } from '../types';

interface AppContextType {
  route: AppRoute;
  navigate: (newRoute: AppRoute) => void;
  exitPlayback: (fallbackMediaType?: 'movie' | 'tv', fallbackId?: number) => void;
  videoSource: VideoSource;
  setVideoSource: (source: VideoSource) => void;
  prefer4k: boolean;
  setPrefer4k: (enabled: boolean) => void;
  watchlist: WatchlistEntry[];
  addToWatchlist: (item: MediaItem) => void;
  removeFromWatchlist: (id: number) => void;
  isInWatchlist: (id: number) => boolean;
  history: HistoryEntry[];
  addToHistory: (
    item: MediaItem,
    season?: number,
    episode?: number,
    progressPct?: number,
    currentTime?: number,
    duration?: number
  ) => void;
  clearHistory: () => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  toast: { id: number; message: string; type: 'success' | 'info' | 'error' } | null;
  showToast: (message: string, type?: 'success' | 'info' | 'error') => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

function parsePathToRoute(pathname: string, search: string = ''): AppRoute {
  const parts = pathname.replace(/^\/+|\/+$/g, '').split('/');
  if (parts.length === 0 || parts[0] === '') {
    return { type: 'home' };
  }
  const main = parts[0].toLowerCase();
  if (main === 'movies') return { type: 'movies' };
  if (main === 'tv' && !parts[1]) return { type: 'tv' };
  if (main === 'discover') return { type: 'discover' };
  if (main === 'watchlist') return { type: 'watchlist' };
  if (main === 'settings') return { type: 'settings' };
  if ((main === 'movie' || main === 'tv') && parts[1]) {
    const id = parseInt(parts[1], 10) || 0;
    return { type: 'details', mediaType: main === 'tv' ? 'tv' : 'movie', id };
  }
  if (main === 'title' && parts[1] && parts[2]) {
    const mediaType = parts[1] === 'tv' ? 'tv' : 'movie';
    const id = parseInt(parts[2], 10) || 0;
    return { type: 'details', mediaType, id };
  }
  if (main === 'watch' && parts[1] && parts[2]) {
    const mediaType = parts[1] === 'tv' ? 'tv' : 'movie';
    const id = parseInt(parts[2], 10) || 0;
    const season = parts[3] ? Math.max(1, parseInt(parts[3], 10) || 1) : 1;
    const episode = parts[4] ? Math.max(1, parseInt(parts[4], 10) || 1) : 1;
    const queryParams = new URLSearchParams(search);
    const srcParam = queryParams.get('source');
    const source: VideoSource | undefined =
      srcParam === 'vidgold' || srcParam === 'vidqueen' ? srcParam : undefined;
    return { type: 'watch', mediaType, id, season, episode, source };
  }
  return { type: 'home' };
}

function routeToPath(route: AppRoute): string {
  switch (route.type) {
    case 'home':
      return '/';
    case 'movies':
      return '/movies';
    case 'tv':
      return '/tv';
    case 'discover':
      return '/discover';
    case 'watchlist':
      return '/watchlist';
    case 'settings':
      return '/settings';
    case 'details':
      return `/${route.mediaType}/${route.id}`;
    case 'watch': {
      const base =
        route.mediaType === 'tv'
          ? `/watch/tv/${route.id}/${route.season || 1}/${route.episode || 1}`
          : `/watch/movie/${route.id}`;
      return route.source ? `${base}?source=${route.source}` : base;
    }
    default:
      return '/';
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [route, setRoute] = useState<AppRoute>(() => {
    if (typeof window !== 'undefined') {
      return parsePathToRoute(window.location.pathname, window.location.search);
    }
    return { type: 'home' };
  });

  const [videoSource, setVideoSourceState] = useState<VideoSource>(() => {
    try {
      const saved = localStorage.getItem('noirx_video_source');
      if (saved === 'vidgold' || saved === 'vidqueen') return saved;
    } catch {
      // ignore storage errors
    }
    return 'vidqueen';
  });

  const [prefer4k, setPrefer4kState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('noirx_prefer_4k');
      if (saved === 'false') return false;
    } catch {
      // ignore storage errors
    }
    return true;
  });

  const inAppHistoryDepthRef = useRef(0);

  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>(() => {
    try {
      const saved = localStorage.getItem('noirx_watchlist');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [history, setHistory] = useState<HistoryEntry[]>(() => {
    try {
      const saved = localStorage.getItem('noirx_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [searchOpen, setSearchOpen] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string; type: 'success' | 'info' | 'error' } | null>(null);

  const setVideoSource = (source: VideoSource) => {
    setVideoSourceState(source);
    try {
      localStorage.setItem('noirx_video_source', source);
    } catch {
      // ignore storage errors
    }
  };

  const setPrefer4k = (enabled: boolean) => {
    setPrefer4kState(enabled);
    try {
      localStorage.setItem('noirx_prefer_4k', String(enabled));
    } catch {
      // ignore storage errors
    }
  };

  const navigate = (newRoute: AppRoute) => {
    setRoute(newRoute);
    const newPath = routeToPath(newRoute);
    if (
      typeof window !== 'undefined' &&
      `${window.location.pathname}${window.location.search}` !== newPath
    ) {
      window.history.pushState({ noirxDepth: inAppHistoryDepthRef.current + 1 }, '', newPath);
      inAppHistoryDepthRef.current += 1;
    }
    if (newRoute.type !== 'watch') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const exitPlayback = (fallbackMediaType?: 'movie' | 'tv', fallbackId?: number) => {
    if (typeof window !== 'undefined' && inAppHistoryDepthRef.current > 0) {
      inAppHistoryDepthRef.current = Math.max(0, inAppHistoryDepthRef.current - 1);
      window.history.back();
      return;
    }
    if (fallbackMediaType && fallbackId && fallbackId > 0) {
      navigate({ type: 'details', mediaType: fallbackMediaType, id: fallbackId });
    } else {
      navigate({ type: 'home' });
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      setRoute(parsePathToRoute(window.location.pathname, window.location.search));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (route.type === 'watch') return;

      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [route.type]);

  useEffect(() => {
    try {
      localStorage.setItem('noirx_watchlist', JSON.stringify(watchlist));
    } catch (e) {
      console.error(e);
    }
  }, [watchlist]);

  useEffect(() => {
    try {
      localStorage.setItem('noirx_history', JSON.stringify(history));
    } catch (e) {
      console.error(e);
    }
  }, [history]);

  const showToast = (message: string, type: 'success' | 'info' | 'error' = 'success') => {
    const id = Date.now();
    setToast({ id, message, type });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3000);
  };

  const addToWatchlist = (item: MediaItem) => {
    if (watchlist.some((w) => w.item.id === item.id)) {
      removeFromWatchlist(item.id);
      showToast(`Removed "${item.title || item.name}" from Watchlist`, 'info');
      return;
    }
    setWatchlist((prev) => [{ item, addedAt: Date.now() }, ...prev]);
    showToast(`Added "${item.title || item.name}" to Watchlist`, 'success');
  };

  const removeFromWatchlist = (id: number) => {
    setWatchlist((prev) => prev.filter((w) => w.item.id !== id));
  };

  const isInWatchlist = (id: number): boolean => {
    return watchlist.some((w) => w.item.id === id);
  };

  const addToHistory = (
    item: MediaItem,
    season?: number,
    episode?: number,
    progressPct?: number,
    currentTime?: number,
    duration?: number
  ) => {
    setHistory((prev) => {
      const existing = prev.find((h) => h.item.id === item.id);
      const filtered = prev.filter((h) => h.item.id !== item.id);
      const computedPct =
        duration && duration > 0 && currentTime !== undefined
          ? Math.min(100, Math.max(1, Math.round((currentTime / duration) * 100)))
          : progressPct ?? existing?.progressPct ?? 15;

      return [
        {
          item,
          lastWatchedAt: Date.now(),
          season: season ?? existing?.season,
          episode: episode ?? existing?.episode,
          progressPct: computedPct,
          currentTime: currentTime ?? existing?.currentTime,
          duration: duration ?? existing?.duration,
        },
        ...filtered,
      ].slice(0, 30);
    });
  };

  const clearHistory = () => {
    setHistory([]);
    try {
      localStorage.removeItem('noirx_history');
    } catch (e) {
      console.error(e);
    }
    showToast('Watch history cleared', 'info');
  };

  return (
    <AppContext.Provider
      value={{
        route,
        navigate,
        exitPlayback,
        videoSource,
        setVideoSource,
        prefer4k,
        setPrefer4k,
        watchlist,
        addToWatchlist,
        removeFromWatchlist,
        isInWatchlist,
        history,
        addToHistory,
        clearHistory,
        searchOpen,
        setSearchOpen,
        toast,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextType {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
