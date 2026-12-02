import React, { useState, useEffect, useRef } from 'react';
import { Search, X, Play, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MediaItem } from '../types';
import { searchMulti, getPosterUrl } from '../services/tmdb';
import { VIDEO_SOURCES } from '../services/streaming';

export const SearchModal: React.FC = () => {
  const { searchOpen, setSearchOpen, navigate, videoSource, setVideoSource } = useApp();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterType, setFilterType] = useState<'all' | 'movie' | 'tv'>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => inputRef.current?.focus(), 60);
    } else {
      setQuery('');
      setResults([]);
      setFilterType('all');
    }
  }, [searchOpen]);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const handler = setTimeout(async () => {
      const data = await searchMulti(query);
      setResults(data.results || []);
      setLoading(false);
    }, 280);

    return () => clearTimeout(handler);
  }, [query]);

  if (!searchOpen) return null;

  const filteredResults = results.filter((item) => {
    if (filterType === 'all') return true;
    return item.media_type === filterType;
  });

  const handleOpenDetails = (item: MediaItem) => {
    setSearchOpen(false);
    navigate({
      type: 'details',
      mediaType: item.media_type === 'tv' ? 'tv' : 'movie',
      id: item.id,
    });
  };

  const handleWatchNow = (e: React.MouseEvent, item: MediaItem) => {
    e.stopPropagation();
    setSearchOpen(false);
    navigate({
      type: 'watch',
      mediaType: item.media_type === 'tv' ? 'tv' : 'movie',
      id: item.id,
      season: 1,
      episode: 1,
      source: videoSource,
    });
  };

  return (
    <div
      onClick={() => setSearchOpen(false)}
      className="fixed inset-0 z-[80] flex items-start justify-center bg-black/75 px-4 pt-20 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-3xl border border-white/10 bg-[#161616]/95 shadow-2xl"
      >
        {/* Input */}
        <div className="flex items-center gap-3 border-b border-white/8 px-4 py-3">
          <Search size={16} className="text-white/40 shrink-0" />
          <input
            ref={inputRef}
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search movies & TV shows..."
            className="w-full bg-transparent text-sm text-white placeholder:text-white/35 focus:outline-none"
          />
          {loading && <Loader2 size={15} className="animate-spin text-white/40 shrink-0" />}
          {query && !loading && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="rounded-full p-1 text-white/40 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-mono text-white/50 hover:text-white cursor-pointer"
          >
            ESC
          </button>
        </div>

        {/* Filter & Pre-play Source Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 px-4 py-2">
          <div className="flex items-center gap-1.5">
            {query.trim() !== '' &&
              (['all', 'movie', 'tv'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setFilterType(type)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
                    filterType === type
                      ? 'bg-white text-black'
                      : 'text-white/60 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {type === 'all' ? 'All' : type === 'movie' ? 'Movies' : 'TV Shows'}
                </button>
              ))}
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <span className="text-[10px] uppercase tracking-wider text-white/40 mr-0.5">
              Source
            </span>
            {VIDEO_SOURCES.map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => setVideoSource(src.id)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition cursor-pointer ${
                  videoSource === src.id
                    ? 'bg-white text-black'
                    : 'bg-white/6 text-white/65 hover:bg-white/12 hover:text-white'
                }`}
              >
                {src.name}
              </button>
            ))}
          </div>
        </div>

        {/* Results */}
        <div className="max-h-[420px] overflow-y-auto p-3">
          {query.trim() === '' ? (
            <div className="py-12 text-center text-xs text-white/40">
              Start typing to search
            </div>
          ) : filteredResults.length === 0 && !loading ? (
            <div className="py-12 text-center text-xs text-white/40">
              No results
            </div>
          ) : (
            <div className="space-y-1">
              {filteredResults.map((item) => {
                const title = item.title || item.name || 'Untitled';
                const releaseDate = item.release_date || item.first_air_date || '';
                const year = releaseDate ? releaseDate.slice(0, 4) : '';
                const mediaType = item.media_type === 'tv' ? 'tv' : 'movie';

                return (
                  <div
                    key={`${item.id}-${mediaType}`}
                    onClick={() => handleOpenDetails(item)}
                    className="group flex items-center gap-3 rounded-2xl p-2 hover:bg-white/6 transition cursor-pointer"
                  >
                    <img
                      src={getPosterUrl(item.poster_path, 'w300')}
                      alt={title}
                      className="h-14 w-10 rounded-lg object-cover bg-white/5 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-white">{title}</p>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-white/45">
                        <span className="uppercase text-[10px] tracking-wider">
                          {mediaType === 'tv' ? 'TV' : 'Movie'}
                        </span>
                        {year && <span>· {year}</span>}
                        {item.vote_average > 0 && <span>· ★ {item.vote_average.toFixed(1)}</span>}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleWatchNow(e, item)}
                      title="Watch now"
                      className="mr-1 flex h-8 w-8 items-center justify-center rounded-full bg-white text-black opacity-80 group-hover:opacity-100 transition hover:scale-105 shrink-0 cursor-pointer"
                    >
                      <Play size={13} className="fill-black ml-0.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer hint */}
        <div className="flex items-center justify-between border-t border-white/8 px-4 py-2 text-[11px] text-white/35">
          <span>Click title for details or play for fullscreen</span>
          <span>esc close</span>
        </div>
      </div>
    </div>
  );
};
