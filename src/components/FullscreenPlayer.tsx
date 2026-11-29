import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, AlertTriangle, Loader2, RefreshCw, ArrowRightLeft } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getEmbedUrl, VIDQUEEN_ORIGIN, VIDEO_SOURCES } from '../services/streaming';
import { fetchMediaDetails } from '../services/tmdb';
import { MediaItem, VideoSource } from '../types';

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
  const { exitPlayback, addToHistory, history, videoSource, setVideoSource, prefer4k } = useApp();

  const activeSource: VideoSource = source || videoSource;
  const fallbackSource: VideoSource = activeSource === 'vidqueen' ? 'vidgold' : 'vidqueen';
  const activeSourceMeta = VIDEO_SOURCES.find((s) => s.id === activeSource) || VIDEO_SOURCES[0];
  const fallbackSourceMeta = VIDEO_SOURCES.find((s) => s.id === fallbackSource) || VIDEO_SOURCES[1];

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const retryBtnRef = useRef<HTMLButtonElement | null>(null);
  const exitBtnRef = useRef<HTMLButtonElement | null>(null);
  const disposedRef = useRef(false);
  const hintTimerRef = useRef<number | null>(null);
  const detailsRef = useRef<MediaItem | null>(null);
  const restoredPositionRef = useRef(false);
  const lastSavedTickRef = useRef(0);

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

  const embedUrl = isValidId
    ? getEmbedUrl(activeSource, mediaType, id, safeSeason, safeEpisode, {
        autoplay: true,
        autonext: true,
        prefer4k,
      })
    : 'about:blank';

  const disposeIframe = useCallback(() => {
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

    if (typeof document !== 'undefined' && document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const handleExit = useCallback(() => {
    disposeIframe();
    exitPlayback(mediaType, id);
  }, [disposeIframe, exitPlayback, mediaType, id]);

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

  // Lock page scroll on mount and dispose iframe cleanly on unmount
  useEffect(() => {
    disposedRef.current = false;
    restoredPositionRef.current = false;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    revealExitHintTemporarily();

    return () => {
      document.body.style.overflow = prevOverflow;
      if (hintTimerRef.current) {
        window.clearTimeout(hintTimerRef.current);
      }
      disposeIframe();
    };
  }, [disposeIframe, revealExitHintTemporarily, activeSource, id, safeSeason, safeEpisode]);

  // Quietly fetch metadata & record watch history without blocking stream load
  useEffect(() => {
    if (!isValidId) return;
    let active = true;
    fetchMediaDetails(mediaType, id)
      .then((details) => {
        if (!active || !details) return;
        detailsRef.current = details;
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
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isValidId, mediaType, id, safeSeason, safeEpisode]);

  // VidQueen PLAYER_EVENT listener for continue watching progress, resume SET_TIME, and TV completion
  useEffect(() => {
    if (activeSource !== 'vidqueen') return;

    const handleMessage = (e: MessageEvent) => {
      if (e.origin !== VIDQUEEN_ORIGIN) return;
      const msg = e.data;
      if (!msg || msg.type !== 'PLAYER_EVENT' || !msg.data) return;

      const {
        event,
        currentTime,
        duration,
        season: eventSeason,
        episode: eventEpisode,
      } = msg.data as {
        event?: string;
        currentTime?: number;
        duration?: number;
        tmdbId?: number;
        mediaType?: 'movie' | 'tv';
        season?: number;
        episode?: number;
      };

      const item = detailsRef.current;
      const effectiveSeason = eventSeason || safeSeason;
      const effectiveEpisode = eventEpisode || safeEpisode;

      // Resume from saved position once when playback starts
      if (event === 'play' && !restoredPositionRef.current) {
        restoredPositionRef.current = true;
        const match = history.find((h) => h.item.id === id);
        const sameEpisode =
          mediaType !== 'tv' ||
          (match?.season === effectiveSeason && match?.episode === effectiveEpisode);

        if (
          sameEpisode &&
          match?.currentTime &&
          match.currentTime > 10 &&
          (!match.duration || match.currentTime < match.duration - 15)
        ) {
          iframeRef.current?.contentWindow?.postMessage(
            { type: 'SET_TIME', time: Math.floor(match.currentTime) },
            VIDQUEEN_ORIGIN
          );
        }
      }

      // Persist progress on timeupdate (throttled every 5s), pause, seeked, or ended
      if (
        item &&
        typeof currentTime === 'number' &&
        typeof duration === 'number' &&
        duration > 0
      ) {
        const now = Date.now();
        if (
          event === 'pause' ||
          event === 'seeked' ||
          event === 'ended' ||
          (event === 'timeupdate' && now - lastSavedTickRef.current > 5000)
        ) {
          lastSavedTickRef.current = now;
          const pct =
            event === 'ended'
              ? 100
              : Math.min(99, Math.max(1, Math.round((currentTime / duration) * 100)));
          addToHistory(
            item,
            mediaType === 'tv' ? effectiveSeason : undefined,
            mediaType === 'tv' ? effectiveEpisode : undefined,
            pct,
            currentTime,
            duration
          );
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [activeSource, id, mediaType, safeSeason, safeEpisode, history, addToHistory]);

  // Ensure iframe becomes interactive quickly on mobile even if subresources delay onLoad
  useEffect(() => {
    if (!isValidId) return;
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
  }, [isValidId, reloadNonce, embedUrl]);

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

  const handleSwitchSource = () => {
    setVideoSource(fallbackSource);
    setStatus('loading');
    setReloadNonce((n) => n + 1);
  };

  return (
    <div
      onMouseMove={revealExitHintTemporarily}
      className="player-viewport z-50 bg-black overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={titleLabel || `${activeSourceMeta.name} Fullscreen Video Player`}
    >
      {/* Fullscreen 100% x 100% Unsandboxed Iframe */}
      {isValidId && status !== 'error' && (
        <iframe
          ref={iframeRef}
          key={`${embedUrl}-${reloadNonce}`}
          src={embedUrl}
          title={titleLabel || `${activeSourceMeta.name} Video Player`}
          className="w-full h-full border-0 block bg-black"
          loading="eager"
          allowFullScreen
          allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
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

      {/* Brief Non-Blocking Loading Overlay */}
      {status === 'loading' && (
        <div className="absolute inset-0 z-20 bg-[#0a0a0a] flex flex-col items-center justify-center gap-3 px-6 text-center pointer-events-none select-none">
          <Loader2 className="w-9 h-9 text-white animate-spin" />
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
                Playback Unavailable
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
                    onClick={handleSwitchSource}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/15 text-white text-xs sm:text-sm font-medium flex items-center justify-center gap-2 border border-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
                  >
                    <ArrowRightLeft className="w-4 h-4" />
                    <span>Try {fallbackSourceMeta.name}</span>
                  </button>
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
