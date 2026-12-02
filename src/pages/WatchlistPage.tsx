import React, { useState } from 'react';
import { Bookmark, History, Trash2, Download, Upload, Play } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MediaCard } from '../components/MediaCard';
import { getBackdropUrl } from '../services/tmdb';

export const WatchlistPage: React.FC = () => {
  const { watchlist, removeFromWatchlist, history, clearHistory, navigate, showToast, videoSource } = useApp();
  const [activeTab, setActiveTab] = useState<'watchlist' | 'history'>('watchlist');
  const [filterType, setFilterType] = useState<'all' | 'movie' | 'tv'>('all');

  const filteredWatchlist = watchlist.filter((entry) => {
    if (filterType === 'all') return true;
    const type = entry.item.media_type === 'tv' || (!entry.item.title && entry.item.name) ? 'tv' : 'movie';
    return type === filterType;
  });

  const filteredHistory = history.filter((entry) => {
    if (filterType === 'all') return true;
    const type = entry.item.media_type === 'tv' || (!entry.item.title && entry.item.name) ? 'tv' : 'movie';
    return type === filterType;
  });

  const handleExportJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(watchlist, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', 'noirx_watchlist_backup.json');
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showToast('Watchlist exported', 'success');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const imported = JSON.parse(event.target?.result as string);
        if (Array.isArray(imported)) {
          localStorage.setItem('noirx_watchlist', JSON.stringify(imported));
          window.location.reload();
        }
      } catch {
        showToast('Invalid JSON backup file', 'error');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="min-h-screen pt-28 pb-16 px-5 md:px-10 max-w-7xl mx-auto">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="mb-1 flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.22em] text-white/40">
            <span className="inline-block h-3 w-px bg-white/70" />
            <span>Library</span>
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-white">
            Watchlist & History
          </h1>
          <p className="text-sm text-white/45 mt-1">
            Saved titles and recently played movies or episodes.
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="inline-flex items-center gap-1 rounded-full bg-[#141414] border border-white/8 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('watchlist')}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs transition cursor-pointer ${
              activeTab === 'watchlist'
                ? 'bg-white text-black font-medium'
                : 'text-white/60 hover:text-white'
            }`}
          >
            <Bookmark size={14} />
            <span>Watchlist ({watchlist.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs transition cursor-pointer ${
              activeTab === 'history'
                ? 'bg-white text-black font-medium'
                : 'text-white/60 hover:text-white'
            }`}
          >
            <History size={14} />
            <span>History ({history.length})</span>
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-white/8 bg-[#141414] px-4 py-3 mb-8">
        <div className="flex items-center gap-2">
          {(['all', 'movie', 'tv'] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setFilterType(type)}
              className={`rounded-full px-3.5 py-1.5 text-xs transition cursor-pointer ${
                filterType === type
                  ? 'bg-white text-black font-medium'
                  : 'bg-white/8 text-white/75 hover:bg-white/12'
              }`}
            >
              {type === 'all' ? 'All' : type === 'movie' ? 'Movies' : 'TV Shows'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          {activeTab === 'watchlist' && watchlist.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3.5 py-1.5 text-white/75 hover:bg-white/10 hover:text-white transition cursor-pointer"
              >
                <Download size={13} />
                <span>Export</span>
              </button>

              <label className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3.5 py-1.5 text-white/75 hover:bg-white/10 hover:text-white transition cursor-pointer">
                <Upload size={13} />
                <span>Import</span>
                <input
                  type="file"
                  accept=".json"
                  onChange={handleImportJson}
                  className="hidden"
                />
              </label>
            </>
          )}

          {activeTab === 'history' && history.length > 0 && (
            <button
              type="button"
              onClick={clearHistory}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3.5 py-1.5 text-white/75 hover:bg-white/10 hover:text-white transition cursor-pointer"
            >
              <Trash2 size={13} />
              <span>Clear History</span>
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      {activeTab === 'watchlist' ? (
        filteredWatchlist.length === 0 ? (
          <div className="rounded-2xl border border-white/8 bg-[#141414] px-8 py-16 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/8 text-white/70">
              <Bookmark size={22} />
            </div>
            <div>
              <h3 className="font-display text-xl font-semibold text-white">Your watchlist is empty</h3>
              <p className="text-xs text-white/45 mt-1 max-w-sm mx-auto">
                Save movies and TV shows here for quick fullscreen playback.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate({ type: 'home' })}
              className="rounded-full bg-white px-5 py-2 text-xs font-medium text-black hover:bg-white/90 transition cursor-pointer"
            >
              Browse titles
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {filteredWatchlist.map((entry) => (
              <div key={entry.item.id} className="relative group">
                <MediaCard item={entry.item} fluid />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeFromWatchlist(entry.item.id);
                  }}
                  aria-label="Remove from watchlist"
                  title="Remove from watchlist"
                  className="absolute bottom-12 right-2 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-black/80 text-white opacity-0 transition group-hover:opacity-100 hover:bg-white hover:text-black cursor-pointer"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        )
      ) : filteredHistory.length === 0 ? (
        <div className="rounded-2xl border border-white/8 bg-[#141414] px-8 py-16 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/8 text-white/70">
            <History size={22} />
          </div>
          <div>
            <h3 className="font-display text-xl font-semibold text-white">No watch history yet</h3>
            <p className="text-xs text-white/45 mt-1 max-w-sm mx-auto">
              Titles you stream on NoirX appear here so you can jump right back in.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate({ type: 'home' })}
            className="rounded-full bg-white px-5 py-2 text-xs font-medium text-black hover:bg-white/90 transition cursor-pointer"
          >
            Start watching
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredHistory.map((entry) => {
            const title = entry.item.title || entry.item.name || 'Untitled';
            const isTv = entry.item.media_type === 'tv' || (!entry.item.title && !!entry.item.name);

            return (
              <button
                type="button"
                key={entry.item.id}
                onClick={() =>
                  navigate({
                    type: 'watch',
                    mediaType: isTv ? 'tv' : 'movie',
                    id: entry.item.id,
                    season: entry.season || 1,
                    episode: entry.episode || 1,
                    source: videoSource,
                  })
                }
                className="group text-left rounded-2xl overflow-hidden border border-white/8 bg-[#141414] hover:border-white/25 transition cursor-pointer"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-black">
                  <img
                    src={getBackdropUrl(entry.item.backdrop_path || entry.item.poster_path, 'w780')}
                    alt={title}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition group-hover:opacity-100">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-black shadow-lg">
                      <Play size={16} className="fill-black ml-0.5" />
                    </div>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/20">
                    <div
                      className="h-full bg-white"
                      style={{ width: `${entry.progressPct || 25}%` }}
                    />
                  </div>
                </div>
                <div className="p-3">
                  <h4 className="truncate text-sm font-medium text-white">{title}</h4>
                  <div className="mt-1 flex items-center justify-between text-xs text-white/45">
                    <span>
                      {isTv ? `S${entry.season || 1} · E${entry.episode || 1}` : 'Movie'}
                    </span>
                    <span className="text-white/80 group-hover:text-white">Resume →</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
