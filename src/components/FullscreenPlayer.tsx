import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, AlertTriangle, Loader2, RefreshCw, ArrowRightLeft } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getEmbedUrl, VIDEO_SOURCES } from '../services/streaming';
import {
  extractYearFromDate,
  prepareBrowserSubtitleTracks,
  resolveMovieBoxPlayback,
} from '../services/moviebox';
import { fetchMediaDetails } from '../services/tmdb';
import { MediaItem, NormalizedSubtitle, NormalizedVideoSource, VideoSource } from '../types';
import { NoirXLogo } from './NoirXLogo';

interface FullscreenPlayerProps {
  mediaType: 'movie' | 'tv';
  id: number;
  season?: number;
  episode?: number;
  source?: VideoSource;
}

export const FullscreenPlayer: React.FC<FullscreenPlayerProps> = ({
  mediaType,
  id,
  season = 1,
  episode = 1,
  source,
}) => {
  const { exitPlayback, addToHistory, history, videoSource, setVideoSource } = useApp();

  const activeSource: VideoSource = source || videoSource;
  const fallbackSource: VideoSource = activeSource === 'vidstuck' ? 'vidy' : 'vidstuck';
  const activeSourceMeta = VIDEO_SOURCES.find((s) => s.id === activeSource) || VIDEO_SOURCES[0];
  const fallbackSourceMeta = VIDEO_SOURCES.find((s) => s.id === fallbackSource) || VIDEO_SOURCES[0];

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const retryBtnRef = useRef<HTMLButtonElement | null>(null);
  const exitBtnRef = useRef<HTMLButtonElement | null>(null);
  const disposedRef = useRef(false);
  const hintTimerRef = useRef<number | null>(null);
  const detailsRef = useRef<MediaItem | null>(null);
  const lastSavedTickRef = useRef(0);
  const revokeSubsRef = useRef<(() => void) | null>(null);

  const safeSeason = Math.max(1, Math.floor(Number(season) || 1));
  const safeEpisode = Math.max(1, Math.floor(Number(episode) || 1));
  const isValidId = Number.isFinite(id) && id > 0;

  const isFinePointer =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: fine)').matches;

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    !isValidId || (typeof navigator !== 'undefined' && navigator.onLine === false)
      ? 'error'
      : 'loading'
  );
  const [errorMsg, setErrorMsg] = useState<string>(
    !isValidId
      ? 'Invalid title identifier. Unable to initialize stream.'
      : 'No internet connection detected. Please reconnect and try again.'
  );
  const [reloadNonce, setReloadNonce] = useState(0);
  const [showExitHint, setShowExitHint] = useState(true);
  const [titleLabel, setTitleLabel] = useState<string>('');
  const [mediaDetails, setMediaDetails] = useState<MediaItem | null>(null);

  // MovieBox native playback state
  const [movieBoxSources, setMovieBoxSources] = useState<NormalizedVideoSource[]>([]);
  const [selectedQualityIndex, setSelectedQualityIndex] = useState(0);
  const [movieBoxSubtitles, setMovieBoxSubtitles] = useState<NormalizedSubtitle[]>([]);
  const [selectedSubtitleIdx, setSelectedSubtitleIdx] = useState<number>(-1);

  // Capture initial resume progress once per media/episode mount so live timeupdate saves never reload the player
  const initialProgress = useMemo(() => {
    const match = history.find((h) => h.item.id === id);
    if (!match?.currentTime || match.currentTime <= 10) return undefined;
    if (match.duration && match.currentTime >= match.duration - 15) return undefined;
    if (mediaType === 'tv' && (match.season !== safeSeason || match.episode !== safeEpisode)) {
      return undefined;
    }
    return Math.floor(match.currentTime);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, mediaType, safeSeason, safeEpisode]);

  const embedUrl =
    isValidId && activeSource !== 'moviebox'
      ? getEmbedUrl(activeSource, mediaType, id, safeSeason, safeEpisode, {
          autoplay: true,
          color: 'FFFFFF',
          progress: initialProgress,
          nextEpisode: true,
          episodeSelector: true,
          autoplayNextEpisode: true,
        })
      : 'about:blank';

  const activeMovieBoxStream = movieBoxSources[selectedQualityIndex] || movieBoxSources[0] || null;

  const disposeMediaResources = useCallback(() => {
    if (disposedRef.current) return;
    disposedRef.current = true;

    const iframe = iframeRef.current;
    if (iframe) {
      try {
        iframe.src = 'about:blank';
      } catch {
        // ignore cross-origin disposal errors
      }
    }

    const video = videoRef.current;
    if (video) {
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
      } catch {
        // ignore video disposal errors
      }
    }

    if (revokeSubsRef.current) {
      revokeSubsRef.current();
      revokeSubsRef.current = null;
    }

    if (typeof document !== 'undefined' && document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const handleExit = useCallback(() => {
    disposeMediaResources();
    exitPlayback(mediaType, id);
  }, [disposeMediaResources, exitPlayback, mediaType, id]);

  const revealExitHintTemporarily = useCallback(() => {
    setShowExitHint(true);
    if (!isFinePointer) return;
    if (hintTimerRef.current) {
      window.clearTimeout(hintTimerRef.current);
    }
    hintTimerRef.current = window.setTimeout(() => {
      setShowExitHint(false);
    }, 2500);
  }, [isFinePointer]);

  // Lock page scroll on mount and dispose playback resources cleanly on unmount or source/episode change
  useEffect(() => {
    disposedRef.current = false;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    revealExitHintTemporarily();

    return () => {
      document.body.style.overflow = prevOverflow;
      if (hintTimerRef.current) {
        window.clearTimeout(hintTimerRef.current);
      }
      disposeMediaResources();
    };
  }, [disposeMediaResources, revealExitHintTemporarily, activeSource, id, safeSeason, safeEpisode]);

  // Fetch TMDB metadata & record initial watch history entry
  useEffect(() => {
    if (!isValidId) return;
    let active = true;
    setMediaDetails(null);
    fetchMediaDetails(mediaType, id)
      .then((details) => {
        if (!active || !details) return;
        detailsRef.current = details;
        setMediaDetails(details);
        const name = details.title || details.name || '';
        setTitleLabel(
          mediaType === 'tv' && name
            ? `${name} • S${safeSeason} E${safeEpisode}`
            : name
        );
        addToHistory(
          details,
          mediaType === 'tv' ? safeSeason : undefined,
          mediaType === 'tv' ? safeEpisode : undefined
        );
      })
      .catch(() => {
        if (active && activeSource === 'moviebox') {
          setErrorMsg('Unable to fetch title metadata from TMDB for MovieBox matching.');
          setStatus('error');
        }
      });
    return () => {
      active = false;
    };
  }, [isValidId, mediaType, id, safeSeason, safeEpisode, activeSource]);

  // Resolve MovieBox stream + VTT subtitles when MovieBox is selected
  useEffect(() => {
    if (activeSource !== 'moviebox' || !isValidId) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setStatus('error');
      setErrorMsg('You appear to be offline. Reconnect to load MovieBox.');
      return;
    }

    // Clear previous MovieBox media before starting a fresh resolution
    if (revokeSubsRef.current) {
      revokeSubsRef.current();
      revokeSubsRef.current = null;
    }
    setMovieBoxSources([]);
    setMovieBoxSubtitles([]);
    setSelectedQualityIndex(0);
    setSelectedSubtitleIdx(-1);

    if (!mediaDetails) {
      setStatus('loading');
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    setStatus('loading');

    const title = mediaDetails.title || mediaDetails.name || '';
    const originalTitle = mediaDetails.original_title || mediaDetails.original_name;
    const year = extractYearFromDate(
      mediaDetails.release_date || mediaDetails.first_air_date
    );

    resolveMovieBoxPlayback(
      {
        tmdbId: id,
        mediaType,
        title,
        originalTitle,
        year,
        season: safeSeason,
        episode: safeEpisode,
      },
      { signal: controller.signal }
    ).then(async (res) => {
      if (cancelled || controller.signal.aborted) return;

      if (!res.success || res.sources.length === 0) {
        setErrorMsg(res.error || 'MovieBox is currently unavailable for this title.');
        setStatus('error');
        return;
      }

      setMovieBoxSources(res.sources);
      setSelectedQualityIndex(0);
      setStatus('ready');

      const firstSourceSubs = res.sources[0]?.subtitles || [];
      if (firstSourceSubs.length > 0) {
        const prepared = await prepareBrowserSubtitleTracks(firstSourceSubs, {
          signal: controller.signal,
        });
        if (cancelled || controller.signal.aborted) {
          prepared.revokeAll();
          return;
        }
        revokeSubsRef.current = prepared.revokeAll;
        setMovieBoxSubtitles(prepared.tracks);
        const enIndex = prepared.tracks.findIndex(
          (t) => (t.code || '').toLowerCase() === 'en'
        );
        setSelectedSubtitleIdx(enIndex >= 0 ? enIndex : -1);
      }
    });

    return () => {
      cancelled = true;
      controller.abort();
      if (revokeSubsRef.current) {
        revokeSubsRef.current();
        revokeSubsRef.current = null;
      }
    };
  }, [activeSource, isValidId, mediaDetails, id, mediaType, safeSeason, safeEpisode, reloadNonce]);

  // Listen for Vidy postMessage JSON events (timeupdate, play, pause, ended)
  useEffect(() => {
    if (activeSource !== 'vidy') return;

    const handleMessage = (event: MessageEvent) => {
      if (iframeRef.current?.contentWindow && event.source !== iframeRef.current.contentWindow) {
        return;
      }
      if (typeof event.data !== 'string') return;
      try {
        const payload = JSON.parse(event.data) as {
          event?: string;
          type?: string;
          currentTime?: number;
          duration?: number;
          season?: number;
          episode?: number;
        };

        const item = detailsRef.current;
        if (!item) return;

        if (
          (payload.event === 'timeupdate' ||
            payload.event === 'play' ||
            payload.event === 'pause' ||
            payload.event === 'ended') &&
          typeof payload.currentTime === 'number'
        ) {
          const now = Date.now();
          if (payload.event === 'timeupdate' && now - lastSavedTickRef.current < 4000) {
            return;
          }
          lastSavedTickRef.current = now;

          const duration = typeof payload.duration === 'number' ? payload.duration : 0;
          const pct =
            payload.event === 'ended'
              ? 100
              : duration > 0
              ? Math.min(99, Math.max(1, Math.round((payload.currentTime / duration) * 100)))
              : undefined;

          addToHistory(
            item,
            mediaType === 'tv' ? payload.season || safeSeason : undefined,
            mediaType === 'tv' ? payload.episode || safeEpisode : undefined,
            pct,
            payload.currentTime,
            duration || undefined
          );
        }
      } catch {
        // ignore non-JSON or unrelated postMessage payloads
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [activeSource, mediaType, safeSeason, safeEpisode, addToHistory]);

  // Ensure iframe sources become interactive quickly on mobile even if subresources delay onLoad
  useEffect(() => {
    if (!isValidId || activeSource === 'moviebox') return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setStatus('error');
      setErrorMsg('You appear to be offline. Reconnect to load the stream.');
      return;
    }

    const revealTimer = window.setTimeout(() => {
      setStatus((curr) => (curr === 'loading' ? 'ready' : curr));
    }, 2200);

    const handleOffline = () => {
      setStatus('error');
      setErrorMsg('Network connection lost while streaming.');
    };

    window.addEventListener('offline', handleOffline);
    return () => {
      window.clearTimeout(revealTimer);
      window.removeEventListener('offline', handleOffline);
    };
  }, [isValidId, activeSource, reloadNonce, embedUrl]);

  // Sync HTML5 video track mode when subtitle selection changes
  useEffect(() => {
    const video = videoRef.current;
    if (!video || activeSource !== 'moviebox') return;
    const textTracks = video.textTracks;
    for (let i = 0; i < textTracks.length; i += 1) {
      textTracks[i].mode = i === selectedSubtitleIdx ? 'showing' : 'disabled';
    }
  }, [activeSource, selectedSubtitleIdx, movieBoxSubtitles, activeMovieBoxStream?.url]);

  // Focus retry button when error appears (Android TV remote D-pad usability)
  useEffect(() => {
    if (status === 'error') {
      retryBtnRef.current?.focus();
    }
  }, [status]);

  // Android TV remote, hardware Back key, and Escape support
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const legacyCode = (e as KeyboardEvent & { keyCode?: number }).keyCode;
      const isBackKey =
        e.key === 'Escape' ||
        e.key === 'Backspace' ||
        e.key === 'GoBack' ||
        e.key === 'BrowserBack' ||
        e.key === 'Exit' ||
        legacyCode === 4 ||
        legacyCode === 27 ||
        legacyCode === 461 ||
        legacyCode === 10009;

      if (isBackKey) {
        e.preventDefault();
        e.stopPropagation();
        handleExit();
        return;
      }

      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight' ||
        e.key === 'MediaPlayPause' ||
        e.key === 'Enter'
      ) {
        revealExitHintTemporarily();
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [handleExit, revealExitHintTemporarily]);

  const handleRetry = () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setErrorMsg('Still offline. Please check your network connection.');
      setStatus('error');
      return;
    }
    setStatus('loading');
    setReloadNonce((n) => n + 1);
  };

  const handleSwitchSource = (nextSource: VideoSource = fallbackSource) => {
    disposeMediaResources();
    disposedRef.current = false;
    setVideoSource(nextSource);
    setStatus('loading');
    setReloadNonce((n) => n + 1);
  };

  const handleNativeVideoTimeUpdate = () => {
    const video = videoRef.current;
    const item = detailsRef.current;
    if (!video || !item) return;

    const now = Date.now();
    if (now - lastSavedTickRef.current < 4000) return;
    lastSavedTickRef.current = now;

    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    const pct =
      duration > 0
        ? Math.min(99, Math.max(1, Math.round((video.currentTime / duration) * 100)))
        : undefined;

    addToHistory(
      item,
      mediaType === 'tv' ? safeSeason : undefined,
      mediaType === 'tv' ? safeEpisode : undefined,
      pct,
      video.currentTime,
      duration || undefined
    );
  };

  return (
    <div
      onMouseMove={revealExitHintTemporarily}
      className="player-viewport z-50 bg-black overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={titleLabel || 'Noir X Player'}
    >
      {/* Existing Iframe Sources (VidStuck / Vidy) */}
      {isValidId && status !== 'error' && activeSource !== 'moviebox' && (
        <iframe
          ref={iframeRef}
          key={`${embedUrl}-${reloadNonce}`}
          src={embedUrl}
          width="100%"
          height="100%"
          title="Noir X Player"
          className="w-full h-full border-0 block bg-black"
          loading="eager"
          allowFullScreen
          allow="encrypted-media; autoplay *; fullscreen *"
          onLoad={() => {
            setStatus('ready');
            if (isFinePointer) {
              iframeRef.current?.focus();
            }
          }}
          onError={() => {
            setErrorMsg(`${activeSourceMeta.name} failed to load this video stream.`);
            setStatus('error');
          }}
        />
      )}

      {/* MovieBox Native HTML5 Fullscreen Player */}
      {isValidId && status !== 'error' && activeSource === 'moviebox' && activeMovieBoxStream && (
        <video
          ref={videoRef}
          key={`${activeMovieBoxStream.url}-${reloadNonce}`}
          src={activeMovieBoxStream.url}
          className="w-full h-full object-contain bg-black block"
          controls
          autoPlay
          playsInline
          onLoadedMetadata={() => {
            const video = videoRef.current;
            if (video && initialProgress && initialProgress > 10) {
              try {
                video.currentTime = initialProgress;
              } catch {
                // ignore seek error before ready
              }
            }
            if (video) {
              const tracks = video.textTracks;
              for (let i = 0; i < tracks.length; i += 1) {
                tracks[i].mode = i === selectedSubtitleIdx ? 'showing' : 'disabled';
              }
            }
          }}
          onTimeUpdate={handleNativeVideoTimeUpdate}
          onEnded={() => {
            const item = detailsRef.current;
            const video = videoRef.current;
            if (item && video) {
              addToHistory(
                item,
                mediaType === 'tv' ? safeSeason : undefined,
                mediaType === 'tv' ? safeEpisode : undefined,
                100,
                video.duration || video.currentTime,
                video.duration || undefined
              );
            }
          }}
          onError={() => {
            setErrorMsg('Browser playback failed for this MovieBox stream. Try VidStuck or Vidy.');
            setStatus('error');
          }}
        >
          {movieBoxSubtitles.map((sub, idx) => (
            <track
              key={`${sub.url}-${idx}`}
              kind="subtitles"
              label={sub.language}
              srcLang={sub.code || 'en'}
              src={sub.url}
              default={idx === selectedSubtitleIdx}
            />
          ))}
        </video>
      )}

      {/* Minimal Back Control (Always reachable on touch devices, auto-hides on desktop idle) */}
      {status !== 'error' && (
        <button
          ref={exitBtnRef}
          type="button"
          onClick={handleExit}
          aria-label="Exit fullscreen playback"
          className={`player-back-pos fixed z-30 flex items-center gap-2 px-3.5 py-2 rounded-full bg-black/75 hover:bg-white hover:text-black text-white text-xs font-medium border border-white/15 backdrop-blur-md shadow-xl transition-all duration-300 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer ${
            !isFinePointer || showExitHint || status === 'loading'
              ? 'opacity-85 pointer-events-auto'
              : 'opacity-0 pointer-events-none'
          }`}
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
      )}

      {/* MovieBox Quality & Subtitle Selector Overlay */}
      {status === 'ready' &&
        activeSource === 'moviebox' &&
        (movieBoxSources.length > 1 || movieBoxSubtitles.length > 0) && (
          <div
            className={`fixed top-3 right-3 z-30 flex items-center gap-2 transition-opacity duration-300 ${
              !isFinePointer || showExitHint
                ? 'opacity-90 pointer-events-auto'
                : 'opacity-0 pointer-events-none'
            }`}
          >
            {movieBoxSources.length > 1 && (
              <select
                aria-label="Video quality"
                value={selectedQualityIndex}
                onChange={(e) => setSelectedQualityIndex(Number(e.target.value))}
                className="rounded-full border border-white/15 bg-black/80 px-3 py-1.5 text-xs text-white backdrop-blur-md focus:outline-none cursor-pointer"
              >
                {movieBoxSources.map((src, idx) => (
                  <option key={`${src.quality}-${idx}`} value={idx} className="bg-[#141414]">
                    {src.quality}
                  </option>
                ))}
              </select>
            )}

            {movieBoxSubtitles.length > 0 && (
              <select
                aria-label="Subtitles"
                value={selectedSubtitleIdx}
                onChange={(e) => setSelectedSubtitleIdx(Number(e.target.value))}
                className="max-w-[160px] rounded-full border border-white/15 bg-black/80 px-3 py-1.5 text-xs text-white backdrop-blur-md focus:outline-none cursor-pointer"
              >
                <option value={-1} className="bg-[#141414]">
                  Subtitles: Off
                </option>
                {movieBoxSubtitles.map((sub, idx) => (
                  <option key={`${sub.url}-${idx}`} value={idx} className="bg-[#141414]">
                    {sub.language}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

      {/* Brief Non-Blocking Loading Overlay */}
      {status === 'loading' && (
        <div className="absolute inset-0 z-20 bg-[#0a0a0a] flex flex-col items-center justify-center gap-3 px-6 text-center pointer-events-none select-none">
          <NoirXLogo size="md" showText={false} />
          <Loader2 className="w-7 h-7 text-white animate-spin" />
          {titleLabel && (
            <p className="font-display font-semibold text-base sm:text-lg text-white max-w-md line-clamp-1">
              {titleLabel}
            </p>
          )}
          <p className="text-xs text-white/45">Loading {activeSourceMeta.name}...</p>
        </div>
      )}

      {/* Graceful Error State with Instant Backup Source Switch */}
      {status === 'error' && (
        <div className="absolute inset-0 z-40 bg-[#0a0a0a] flex flex-col items-center justify-center p-6 text-center select-none">
          <div className="max-w-md w-full rounded-2xl bg-[#141414] border border-white/10 p-6 space-y-5 shadow-2xl">
            <div className="w-12 h-12 rounded-full bg-white/8 border border-white/10 text-white flex items-center justify-center mx-auto">
              <AlertTriangle className="w-5 h-5" />
            </div>

            <div className="space-y-1.5">
              <h2 className="font-display font-semibold text-lg text-white">
                {activeSource === 'moviebox' ? 'MovieBox Unavailable' : 'Playback Unavailable'}
              </h2>
              <p className="text-xs sm:text-sm text-white/50 leading-relaxed">
                {errorMsg}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-2.5 pt-1">
              {isValidId && (
                <>
                  <button
                    ref={retryBtnRef}
                    type="button"
                    onClick={handleRetry}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-white hover:bg-white/90 text-black text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Retry</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSwitchSource(fallbackSource)}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/15 text-white text-xs sm:text-sm font-medium flex items-center justify-center gap-2 border border-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
                  >
                    <ArrowRightLeft className="w-4 h-4" />
                    <span>Try {fallbackSourceMeta.name}</span>
                  </button>

                  {activeSource === 'moviebox' && (
                    <button
                      type="button"
                      onClick={() => handleSwitchSource('vidy')}
                      className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/15 text-white text-xs sm:text-sm font-medium flex items-center justify-center gap-2 border border-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
                    >
                      <ArrowRightLeft className="w-4 h-4" />
                      <span>Try Vidy</span>
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={handleExit}
                className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-white/8 hover:bg-white/15 text-white/80 text-xs sm:text-sm font-medium flex items-center justify-center gap-2 border border-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Go Back</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

