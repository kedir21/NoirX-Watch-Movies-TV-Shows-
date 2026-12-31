import React, { useState, useEffect } from 'react';
import { Play, Plus, Check, Info } from 'lucide-react';
import { MediaItem } from '../types';
import {
  fetchMediaDetails,
  getBackdropUrl,
  getCertification,
  getTitleLogoUrl,
} from '../services/tmdb';
import { VIDEO_SOURCES } from '../services/streaming';
import { useApp } from '../context/AppContext';

interface HeroBannerProps {
  items: MediaItem[];
}

export const HeroBanner: React.FC<HeroBannerProps> = ({ items }) => {
  const { navigate, addToWatchlist, isInWatchlist, history, videoSource, setVideoSource } = useApp();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [details, setDetails] = useState<MediaItem | null>(null);
  const [isPaused, setIsPaused] = useState(false);

  const featuredList = items.filter((i) => i.backdrop_path).slice(0, 6);
  const currentItem = featuredList[currentIndex];

  useEffect(() => {
    if (featuredList.length === 0 || isPaused) return;
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % featuredList.length);
    }, 8000);
    return () => clearInterval(interval);
  }, [featuredList.length, isPaused]);

  useEffect(() => {
    if (!currentItem) return;
    const controller = new AbortController();
    const type = currentItem.media_type === 'tv' ? 'tv' : 'movie';
    fetchMediaDetails(type, currentItem.id, { signal: controller.signal }).then((d) => {
      if (!controller.signal.aborted && d) setDetails(d);
    });
    return () => {
      controller.abort();
    };
  }, [currentItem?.id]);

  if (!currentItem) {
    return <div className="h-[88vh] bg-[#0a0a0a]" />;
  }

  const active = details && details.id === currentItem.id ? details : currentItem;
  const mediaType = active.media_type === 'tv' || (!active.title && active.name) ? 'tv' : 'movie';
  const title = active.title || active.name || 'Featured';
  const logoUrl = getTitleLogoUrl(active);
  const releaseDate = active.release_date || active.first_air_date || '';
  const year = releaseDate ? releaseDate.slice(0, 4) : '';
  const runtime = active.runtime || active.episode_run_time?.[0];
  const cert = getCertification(active) || (mediaType === 'tv' ? 'SERIES' : 'FILM');
  const genres = active.genres?.slice(0, 3) || [];
  const isBookmarked = isInWatchlist(active.id);
  const historyMatch = history.find((h) => h.item.id === active.id);

  const handleWatchNow = () => {
    navigate({
      type: 'watch',
      mediaType,
      id: active.id,
      season: mediaType === 'tv' ? historyMatch?.season || 1 : undefined,
      episode: mediaType === 'tv' ? historyMatch?.episode || 1 : undefined,
      source: videoSource,
    });
  };

  const handleOpenDetails = () => {
    navigate({
      type: 'details',
      mediaType,
      id: active.id,
    });
  };

  return (
    <section
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative h-[92vh] min-h-[640px] w-full overflow-hidden select-none bg-[#0a0a0a]"
    >
      {/* Fullscreen Backdrop */}
      <img
        key={active.id}
        src={getBackdropUrl(active.backdrop_path, 'original')}
        alt={title}
        className="absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-700"
      />
      <div className="hero-fade absolute inset-0" />
      <div className="hero-bottom absolute inset-x-0 bottom-0 h-56" />

      {/* Content */}
      <div className="relative z-10 flex h-full flex-col justify-end px-6 pb-24 md:px-12 md:pb-16">
        <div className="flex items-center gap-4">
          <span className="text-[10px] tracking-[0.35em] text-white/40 [writing-mode:vertical-rl] rotate-180">
            0{currentIndex + 1}
          </span>

          <div className="max-w-xl">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={title}
                className="mb-5 max-h-28 w-auto max-w-md object-contain drop-shadow-2xl"
              />
            ) : (
              <h1 className="mb-4 font-script text-6xl sm:text-7xl leading-none text-white drop-shadow-2xl">
                {title}
              </h1>
            )}

            {/* Metadata chips */}
            <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-white/70">
              {active.vote_average > 0 && (
                <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-1.5 py-0.5 text-xs text-white">
                  ★ {active.vote_average.toFixed(1)}
                </span>
              )}
              {year && <span>{year}</span>}
              {runtime ? <span>{runtime}m</span> : null}
              <span className="rounded-md border border-white/20 px-1.5 py-0.5 text-[10px] uppercase tracking-wider">
                {cert}
              </span>
              {genres.map((g) => (
                <span key={g.id} className="rounded-full bg-white/8 px-2 py-0.5 text-xs">
                  {g.name}
                </span>
              ))}
            </div>

            <p className="mb-5 line-clamp-3 text-sm leading-relaxed text-white/75">
              {active.overview}
            </p>

            {/* Video Source Selection Before Play */}
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="text-[10px] uppercase tracking-[0.2em] text-white/45">
                Source
              </span>
              <div className="inline-flex items-center rounded-full border border-white/15 bg-black/50 p-0.5 backdrop-blur-md">
                {VIDEO_SOURCES.map((src) => (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => setVideoSource(src.id)}
                    className={`rounded-full px-3 py-1 text-xs transition cursor-pointer ${
                      videoSource === src.id
                        ? 'bg-white text-black font-medium'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    {src.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Buttons */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleWatchNow}
                className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-black hover:bg-white/90 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
              >
                <Play size={16} className="fill-black" />
                <span>Watch now</span>
              </button>

              <button
                type="button"
                onClick={handleOpenDetails}
                className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-5 py-2.5 text-sm font-medium text-white backdrop-blur-md hover:bg-white/15 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
              >
                <Info size={16} />
                <span>More info</span>
              </button>

              <button
                type="button"
                onClick={() => addToWatchlist(active)}
                aria-label={isBookmarked ? 'Remove from Watchlist' : 'Add to Watchlist'}
                title={isBookmarked ? 'In Watchlist' : 'Add to Watchlist'}
                className={`flex h-10 w-10 items-center justify-center rounded-full border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer ${
                  isBookmarked
                    ? 'border-white bg-white text-black'
                    : 'border-white/15 bg-white/10 text-white hover:bg-white/15'
                }`}
              >
                {isBookmarked ? <Check size={16} /> : <Plus size={16} />}
              </button>
            </div>
          </div>
        </div>

        {/* Minimal Horizontal Indicators */}
        <div className="mt-8 flex gap-1.5 pl-8">
          {featuredList.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Slide ${idx + 1}`}
              onClick={() => setCurrentIndex(idx)}
              className={`h-[3px] rounded-full transition-all cursor-pointer ${
                idx === currentIndex ? 'w-10 bg-white' : 'w-6 bg-white/25 hover:bg-white/50'
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
};
