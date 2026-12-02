import React from 'react';
import { Play } from 'lucide-react';
import { MediaItem } from '../types';
import { getPosterUrl, getBackdropUrl } from '../services/tmdb';
import { useApp } from '../context/AppContext';

interface MediaCardProps {
  item: MediaItem;
  kind?: 'poster' | 'backdrop';
  fluid?: boolean;
}

export const MediaCard: React.FC<MediaCardProps> = ({
  item,
  kind = 'poster',
  fluid = false,
}) => {
  const { navigate, history, videoSource } = useApp();

  const title = item.title || item.name || 'Untitled';
  const releaseDate = item.release_date || item.first_air_date || '';
  const year = releaseDate ? releaseDate.slice(0, 4) : '';
  const mediaType = item.media_type === 'tv' || (!item.title && item.name) ? 'tv' : 'movie';
  const isBackdrop = kind === 'backdrop';
  const imgSrc = isBackdrop
    ? getBackdropUrl(item.backdrop_path || item.poster_path, 'w780')
    : item.poster_path
    ? getPosterUrl(item.poster_path, 'w342')
    : null;
  const historyMatch = history.find((h) => h.item.id === item.id);

  const handleOpenDetails = () => {
    navigate({
      type: 'details',
      mediaType,
      id: item.id,
    });
  };

  const handleWatchNow = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigate({
      type: 'watch',
      mediaType,
      id: item.id,
      season: mediaType === 'tv' ? historyMatch?.season || 1 : undefined,
      episode: mediaType === 'tv' ? historyMatch?.episode || 1 : undefined,
      source: videoSource,
    });
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleOpenDetails}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleOpenDetails();
        }
      }}
      className={`group relative overflow-hidden rounded-xl bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer select-none ${
        fluid ? 'block w-full' : `shrink-0 ${isBackdrop ? 'w-[230px]' : 'w-[148px] md:w-[168px]'}`
      } ${isBackdrop ? 'aspect-video' : 'aspect-[2/3]'}`}
    >
      {imgSrc ? (
        <img
          src={imgSrc}
          alt={title}
          loading="lazy"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
      ) : (
        <div className="flex h-full items-center justify-center p-3 text-center text-xs text-white/40">
          {title}
        </div>
      )}

      {/* Rating Badge */}
      {item.vote_average > 0 && (
        <span className="absolute right-2 top-2 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur">
          {item.vote_average.toFixed(1)}
        </span>
      )}

      {/* Subtle Hover Play Trigger */}
      <button
        type="button"
        onClick={handleWatchNow}
        aria-label={`Watch ${title}`}
        title="Watch now"
        className="pointer-events-none group-hover:pointer-events-auto group-focus-within:pointer-events-auto absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-white text-black opacity-0 shadow-lg transition duration-200 group-hover:opacity-100 group-focus-within:opacity-100 hover:scale-110 cursor-pointer"
      >
        <Play size={12} className="fill-black ml-0.5" />
      </button>

      {/* Bottom Hover Metadata */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-2.5 pt-8 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
        <p className="truncate text-[12px] font-medium text-white">{title}</p>
        {year && <p className="text-[10px] text-white/55">{year}</p>}
      </div>
    </div>
  );
};
