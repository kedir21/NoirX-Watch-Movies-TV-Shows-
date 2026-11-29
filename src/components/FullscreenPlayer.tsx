import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getCinezoEmbedUrl } from '../services/streaming';
import { fetchMediaDetails } from '../services/tmdb';

interface FullscreenPlayerProps {
  mediaType: 'movie' | 'tv';
  id: number;
  season?: number;
  episode?: number;
}

export const FullscreenPlayer: React.FC<FullscreenPlayerProps> = ({
  mediaType,
  id,
  season = 1,
  episode = 1,
}) => {
  const { exitPlayback, addToHistory } = useApp();

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const retryBtnRef = useRef<HTMLButtonElement | null>(null);
  const exitBtnRef = useRef<HTMLButtonElement | null>(null);
  const disposedRef = useRef(false);
  const hintTimerRef = useRef<number | null>(null);

  const safeSeason = Math.max(1, Math.floor(Number(season) || 1));
  const safeEpisode = Math.max(1, Math.floor(Number(episode) || 1));
  const isValidId = Number.isFinite(id) && id > 0;

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    !isValidId || (typeof navigator !== 'undefined' && !navigator.onLine) ? 'error' : 'loading'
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
    ? getCinezoEmbedUrl(mediaType, id, safeSeason, safeEpisode, true)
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
    if (hintTimerRef.current) {
      window.clearTimeout(hintTimerRef.current);
    }
    hintTimerRef.current = window.setTimeout(() => {
      setShowExitHint(false);
    }, 2500);
  }, []);

  // Lock page scroll & attempt native fullscreen on mount, dispose on unmount
  useEffect(() => {
    disposedRef.current = false;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Attempt native fullscreen where browser policy permits
    const el = containerRef.current as (HTMLDivElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    }) | null;
    if (el) {
      if (el.requestFullscreen) {
        el.requestFullscreen().catch(() => {});
      } else if (el.webkitRequestFullscreen) {
        try {
          el.webkitRequestFullscreen();
        } catch {
          // CSS fixed inset-0 fallback still fills 100vw x 100dvh
        }
      }
    }

    revealExitHintTemporarily();

    return () => {
      document.body.style.overflow = prevOverflow;
      if (hintTimerRef.current) {
        window.clearTimeout(hintTimerRef.current);
      }
      disposeIframe();
    };
  }, [disposeIframe, revealExitHintTemporarily]);

  // Quietly record watch history in the background without delaying stream load
  useEffect(() => {
    if (!isValidId) return;
    let active = true;
    fetchMediaDetails(mediaType, id)
      .then((details) => {
        if (!active || !details) return;
        const name = details.title || details.name || '';
        setTitleLabel(
          mediaType === 'tv' && name
            ? `${name} • S${safeSeason} E${safeEpisode}`
            : name
        );
        addToHistory(
          details,
          mediaType === 'tv' ? safeSeason : undefined,
          mediaType === 'tv' ? safeEpisode : undefined,
          15
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isValidId, mediaType, id, safeSeason, safeEpisode]);

  // Timeout & online/offline monitoring for graceful loading failure handling
  useEffect(() => {
    if (!isValidId) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setStatus('error');
      setErrorMsg('You appear to be offline. Reconnect to load the Cinezo stream.');
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setStatus((curr) => {
        if (curr === 'loading') {
          setErrorMsg('Cinezo player took too long to respond. Please retry.');
          return 'error';
        }
        return curr;
      });
    }, 20000);

    const handleOffline = () => {
      setStatus('error');
      setErrorMsg('Network connection lost while streaming.');
    };

    window.addEventListener('offline', handleOffline);
    return () => {
      window.clearTimeout(timeoutId);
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
        legacyCode === 4 || // Android KEYCODE_BACK
        legacyCode === 27 ||
        legacyCode === 461 || // WebOS Back
        legacyCode === 10009; // Tizen Return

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
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setErrorMsg('Still offline. Please check your network connection.');
      setStatus('error');
      return;
    }
    setStatus('loading');
    setReloadNonce((n) => n + 1);
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={revealExitHintTemporarily}
      onTouchStart={revealExitHintTemporarily}
      className="fixed inset-0 z-50 w-screen h-dvh bg-black overflow-hidden select-none"
      role="dialog"
      aria-modal="true"
      aria-label={titleLabel || 'Cinezo Fullscreen Video Player'}
    >
      {/* Fullscreen 100% x 100% Cinezo Iframe */}
      {isValidId && status !== 'error' && (
        <iframe
          ref={iframeRef}
          key={`${embedUrl}-${reloadNonce}`}
          src={embedUrl}
          title={titleLabel || 'Cinezo Video Player'}
          className="w-full h-full border-0 block"
          allowFullScreen
          allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
          onLoad={() => {
            setStatus('ready');
            iframeRef.current?.focus();
          }}
          onError={() => {
            setErrorMsg('Cinezo failed to load this video stream.');
            setStatus('error');
          }}
        />
      )}

      {/* Minimal Auto-Hiding Back Control (Desktop / Mobile / Android TV Focusable) */}
      {status !== 'error' && (
        <button
          ref={exitBtnRef}
          type="button"
          onClick={handleExit}
          aria-label="Exit fullscreen playback"
          className={`fixed top-4 left-4 z-30 flex items-center gap-2 px-3.5 py-2 rounded-full bg-black/75 hover:bg-white hover:text-black text-white text-xs font-medium border border-white/15 backdrop-blur-md shadow-xl transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer ${
            showExitHint || status === 'loading'
              ? 'opacity-90 pointer-events-auto'
              : 'opacity-0 pointer-events-none'
          }`}
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
      )}

      {/* Minimal Loading Overlay */}
      {status === 'loading' && (
        <div className="absolute inset-0 z-20 bg-[#0a0a0a] flex flex-col items-center justify-center gap-3 px-6 text-center pointer-events-none">
          <Loader2 className="w-9 h-9 text-white animate-spin" />
          {titleLabel && (
            <p className="font-display font-semibold text-base sm:text-lg text-white max-w-md line-clamp-1">
              {titleLabel}
            </p>
          )}
          <p className="text-xs text-white/45">Starting Cinezo stream...</p>
        </div>
      )}

      {/* Graceful Error State (Android TV D-pad Friendly) */}
      {status === 'error' && (
        <div className="absolute inset-0 z-40 bg-[#0a0a0a] flex flex-col items-center justify-center p-6 text-center">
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

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
              {isValidId && (
                <button
                  ref={retryBtnRef}
                  type="button"
                  onClick={handleRetry}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-white hover:bg-white/90 text-black text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Retry Stream</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleExit}
                className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/15 text-white text-xs sm:text-sm font-medium flex items-center justify-center gap-2 border border-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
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
