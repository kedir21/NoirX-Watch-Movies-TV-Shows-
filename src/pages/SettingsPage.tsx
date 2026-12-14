import React, { useEffect, useState } from 'react';
import { User, Palette, Play, History, Key, Trash2, RefreshCw, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEFAULT_TMDB_KEY, getTmdbApiKey, setTmdbApiKey, getPosterUrl } from '../services/tmdb';
import { VIDEO_SOURCES } from '../services/streaming';
import { checkMovieBoxAvailability } from '../services/moviebox';
import { NoirXLogo } from '../components/NoirXLogo';

type SettingsTab = 'account' | 'appearance' | 'player' | 'history';

export const SettingsPage: React.FC = () => {
  const { history, clearHistory, watchlist, navigate, showToast, videoSource, setVideoSource } = useApp();
  const [tab, setTab] = useState<SettingsTab>('account');
  const [movieBoxStatus, setMovieBoxStatus] = useState<{
    available: boolean;
    configured: boolean;
    reason: string;
  } | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState(() => {
    const current = getTmdbApiKey();
    return current === DEFAULT_TMDB_KEY ? '' : current;
  });

  useEffect(() => {
    if (tab !== 'player') return;
    let active = true;
    checkMovieBoxAvailability().then((status) => {
      if (active) setMovieBoxStatus(status);
    });
    return () => {
      active = false;
    };
  }, [tab]);

  const navTabs: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { id: 'account', label: 'Account', icon: <User size={16} /> },
    { id: 'appearance', label: 'Appearance', icon: <Palette size={16} /> },
    { id: 'player', label: 'Player', icon: <Play size={16} /> },
    { id: 'history', label: 'Watch History', icon: <History size={16} /> },
  ];

  const handleSaveApiKey = () => {
    setTmdbApiKey(apiKeyInput);
    showToast('TMDB API Key updated', 'success');
  };

  const handleResetApiKey = () => {
    setApiKeyInput('');
    setTmdbApiKey('');
    showToast('Reset to default TMDB key', 'info');
  };

  return (
    <div className="min-h-screen pt-28 pb-16">
      <div className="mx-auto grid max-w-5xl gap-10 px-6 md:grid-cols-[220px_1fr]">
        {/* Sidebar */}
        <aside>
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white">
              <User size={18} />
            </div>
            <div>
              <p className="font-medium text-white">Guest</p>
              <p className="text-xs text-white/40">Local Account</p>
            </div>
          </div>

          <nav className="space-y-1">
            {navTabs.map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-sm transition cursor-pointer ${
                  tab === item.id ? 'bg-white/10 text-white font-medium' : 'text-white/60 hover:bg-white/5 hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </aside>

        {/* Main Panel */}
        <section>
          {tab === 'account' && (
            <div>
              <h2 className="font-display text-2xl font-semibold">Account Settings</h2>
              <p className="mt-1 text-sm text-white/45">Manage your profile, TMDB key, and local preferences.</p>

              <div className="mt-6 rounded-2xl border border-white/8 bg-[#141414] px-8 py-12 text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-white/8 text-white">
                  <User size={22} />
                </div>
                <h3 className="text-lg font-medium">Local Browser Sync</h3>
                <p className="mx-auto mt-2 max-w-md text-sm text-white/45">
                  Watch history ({history.length}), continue watching, and your watchlist ({watchlist.length}) are saved locally in this browser.
                </p>
                <button
                  onClick={() => navigate({ type: 'watchlist' })}
                  className="mt-6 rounded-full bg-white px-5 py-2 text-sm font-medium text-black hover:bg-white/90 transition cursor-pointer"
                >
                  Open Watchlist
                </button>
              </div>

              {/* TMDB API Key Box */}
              <div className="mt-6 rounded-2xl border border-white/8 bg-[#141414] p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-medium text-white">
                    <Key size={15} className="text-white/70" />
                    <span>TMDB API Key</span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs text-white/60">
                    <ShieldCheck size={14} />
                    <span>Connected</span>
                  </span>
                </div>
                <p className="text-xs text-white/45">
                  A live TMDB API key is active by default. Optionally enter a personal TMDB v3 key below.
                </p>
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder="Using built-in TMDB key (or enter custom key)"
                    className="flex-1 rounded-full border border-white/10 bg-[#0a0a0a] px-4 py-2 text-xs text-white placeholder-white/35 focus:outline-none focus:border-white/30 font-mono"
                  />
                  <button
                    onClick={handleSaveApiKey}
                    className="rounded-full bg-white px-4 py-2 text-xs font-medium text-black hover:bg-white/90 transition cursor-pointer"
                  >
                    Apply
                  </button>
                  {apiKeyInput && (
                    <button
                      onClick={handleResetApiKey}
                      className="rounded-full border border-white/10 px-3 py-2 text-xs text-white/70 hover:bg-white/10 transition cursor-pointer"
                      title="Reset to default"
                    >
                      <RefreshCw size={14} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'appearance' && (
            <div>
              <h2 className="font-display text-2xl font-semibold">Appearance</h2>
              <p className="mt-1 text-sm text-white/45">Dark cinema theme is always on.</p>

              <div className="mt-6 flex flex-wrap gap-3">
                <div className="rounded-xl border border-white bg-[#141414] px-5 py-3 text-sm font-medium text-white">
                  Noir white
                </div>
              </div>

              <div className="mt-6 rounded-2xl border border-white/8 bg-[#141414] p-6 space-y-2">
                <h3 className="text-sm font-medium text-white">Card Display</h3>
                <p className="text-xs text-white/45">Posters use TMDB artwork with clean rating badges.</p>
              </div>
            </div>
          )}

          {tab === 'player' && (
            <div>
              <h2 className="font-display text-2xl font-semibold">Player</h2>
              <p className="mt-1 text-sm text-white/45">
                Choose your default video source before launching playback.
              </p>

              <div className="mt-6 grid gap-3 sm:grid-cols-3 max-w-2xl">
                {VIDEO_SOURCES.map((src) => {
                  const isSelected = videoSource === src.id;
                  const badgeLabel = isSelected
                    ? 'Selected'
                    : src.id === 'vidstuck'
                    ? 'Default'
                    : src.id === 'moviebox'
                    ? movieBoxStatus?.available
                      ? 'Ready'
                      : 'Optional'
                    : 'Backup';
                  return (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => {
                        setVideoSource(src.id);
                        showToast(`Default source set to ${src.name}`, 'success');
                      }}
                      className={`text-left rounded-2xl border p-5 transition cursor-pointer ${
                        isSelected
                          ? 'border-white bg-white/8'
                          : 'border-white/8 bg-[#141414] hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-base font-semibold text-white">{src.name}</span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                            isSelected
                              ? 'bg-white text-black'
                              : 'bg-white/10 text-white/60'
                          }`}
                        >
                          {badgeLabel}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-white/50">{src.tagline}</p>
                    </button>
                  );
                })}
              </div>

              <div className="mt-6 max-w-2xl rounded-2xl border border-white/8 bg-[#141414] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <NoirXLogo size="sm" showText />
                    <h3 className="text-base font-semibold text-white">Noir X Player</h3>
                  </div>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-black">
                    Fullscreen
                  </span>
                </div>
                <p className="text-xs text-white/50 leading-relaxed">
                  VidStuck is selected by default for fast multi-server streaming. Switch to Vidy for autoplay and episode selection, or MovieBox when a MovieBox backend URL is configured for direct MP4 playback and VTT subtitles.
                </p>
                {movieBoxStatus && (
                  <p className="border-t border-white/8 pt-3 text-xs text-white/50">
                    MovieBox status:{' '}
                    <span className="text-white/85">
                      {movieBoxStatus.available ? 'Available' : movieBoxStatus.reason}
                    </span>
                  </p>
                )}
              </div>
            </div>
          )}

          {tab === 'history' && (
            <div>
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-2xl font-semibold">Watch History</h2>
                  <p className="mt-1 text-sm text-white/45">Titles you recently started watching.</p>
                </div>
                {history.length > 0 && (
                  <button
                    onClick={clearHistory}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-4 py-1.5 text-xs text-white/75 hover:bg-white/10 transition cursor-pointer"
                  >
                    <Trash2 size={13} />
                    <span>Clear</span>
                  </button>
                )}
              </div>

              {history.length === 0 ? (
                <div className="mt-6 rounded-2xl border border-white/8 bg-[#141414] px-8 py-14 text-center text-sm text-white/45">
                  Nothing watched yet.
                </div>
              ) : (
                <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {history.map((entry) => {
                    const isTv = entry.item.media_type === 'tv';
                    return (
                      <button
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
                        className="group text-left rounded-xl overflow-hidden bg-white/5 border border-white/8 hover:border-white/25 transition cursor-pointer"
                      >
                        <div className="aspect-[2/3] w-full overflow-hidden bg-[#141414]">
                          <img
                            src={getPosterUrl(entry.item.poster_path, 'w342')}
                            alt={entry.item.title || entry.item.name || ''}
                            className="w-full h-full object-cover transition duration-500 group-hover:scale-105"
                          />
                        </div>
                        <div className="p-2.5">
                          <p className="truncate text-xs font-medium text-white">
                            {entry.item.title || entry.item.name}
                          </p>
                          <p className="text-[11px] text-white/45 mt-0.5">
                            {isTv ? `S${entry.season || 1} E${entry.episode || 1}` : 'Movie'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
