import React from 'react';
import { Search, Home, Film, Tv, Compass, Bookmark, Settings } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AppRoute } from '../types';

export const Navbar: React.FC = () => {
  const { route, navigate, watchlist, setSearchOpen } = useApp();

  if (route.type === 'watch') return null;

  const leftItems: { label: string; icon: React.ReactNode; route?: AppRoute; action?: 'search' }[] = [
    { label: 'Search', icon: <Search size={16} strokeWidth={1.75} />, action: 'search' },
    { label: 'Home', icon: <Home size={16} strokeWidth={1.75} />, route: { type: 'home' } },
    { label: 'Movies', icon: <Film size={16} strokeWidth={1.75} />, route: { type: 'movies' } },
    { label: 'TV Shows', icon: <Tv size={16} strokeWidth={1.75} />, route: { type: 'tv' } },
  ];

  const rightItems: { label: string; icon: React.ReactNode; route: AppRoute; hasBadge?: boolean }[] = [
    { label: 'Discover', icon: <Compass size={16} strokeWidth={1.75} />, route: { type: 'discover' } },
    {
      label: 'Watchlist',
      icon: <Bookmark size={16} strokeWidth={1.75} />,
      route: { type: 'watchlist' },
      hasBadge: watchlist.length > 0,
    },
    { label: 'Settings', icon: <Settings size={16} strokeWidth={1.75} />, route: { type: 'settings' } },
  ];

  const isActive = (target?: AppRoute) => {
    if (!target) return false;
    return route.type === target.type;
  };

  return (
    <header className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-3">
      <nav
        aria-label="Primary navigation"
        className="glass-nav pointer-events-auto flex items-center gap-0.5 rounded-full px-2 py-1.5"
      >
        {leftItems.map((item) => {
          const active = isActive(item.route);
          return (
            <button
              key={item.label}
              type="button"
              aria-label={item.label}
              title={item.label}
              onClick={() => {
                if (item.action === 'search') {
                  setSearchOpen(true);
                } else if (item.route) {
                  navigate(item.route);
                }
              }}
              className={`flex h-9 w-9 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer ${
                active
                  ? 'bg-white text-black'
                  : 'text-white/70 hover:bg-white/10 hover:text-white'
              }`}
            >
              {item.icon}
            </button>
          );
        })}

        {/* Center NoirX Emblem */}
        <button
          type="button"
          onClick={() => navigate({ type: 'home' })}
          aria-label="NoirX Home"
          title="NoirX"
          className="mx-1.5 flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
        >
          <span className="font-display text-lg font-extrabold tracking-tighter text-white leading-none">
            N<span className="text-white/50">X</span>
          </span>
        </button>

        {rightItems.map((item) => {
          const active = isActive(item.route);
          return (
            <button
              key={item.label}
              type="button"
              aria-label={item.label}
              title={item.label}
              onClick={() => navigate(item.route)}
              className={`relative flex h-9 w-9 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer ${
                active
                  ? 'bg-white text-black'
                  : 'text-white/70 hover:bg-white/10 hover:text-white'
              }`}
            >
              {item.icon}
              {item.hasBadge && !active && (
                <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-white" />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
