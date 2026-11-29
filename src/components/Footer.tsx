import React from 'react';
import { useApp } from '../context/AppContext';
import { NoirXLogo } from './NoirXLogo';

export const Footer: React.FC = () => {
  const { navigate } = useApp();

  return (
    <footer className="mt-20 border-t border-white/6 px-6 py-10 text-sm text-white/40 md:px-12">
      <div className="mb-5">
        <NoirXLogo size="md" showText />
      </div>

      <div className="mb-6 flex flex-wrap gap-5">
        <button
          type="button"
          onClick={() => navigate({ type: 'movies' })}
          className="hover:text-white transition cursor-pointer"
        >
          Movies
        </button>
        <button
          type="button"
          onClick={() => navigate({ type: 'tv' })}
          className="hover:text-white transition cursor-pointer"
        >
          TV Shows
        </button>
        <button
          type="button"
          onClick={() => navigate({ type: 'discover' })}
          className="hover:text-white transition cursor-pointer"
        >
          Discover
        </button>
        <button
          type="button"
          onClick={() => navigate({ type: 'watchlist' })}
          className="hover:text-white transition cursor-pointer"
        >
          Watchlist
        </button>
        <button
          type="button"
          onClick={() => navigate({ type: 'settings' })}
          className="hover:text-white transition cursor-pointer"
        >
          Settings
        </button>
      </div>

      <p className="max-w-2xl text-xs leading-relaxed">
        NoirX does not host or store any media files. Titles, posters, and metadata come from TMDB.
      </p>
      <p className="mt-4 text-xs">© {new Date().getFullYear()} NoirX · Film data by TMDB</p>
    </footer>
  );
};
