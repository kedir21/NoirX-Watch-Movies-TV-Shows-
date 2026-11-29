import React from 'react';
import { MediaItem } from '../types';
import { getPosterUrl } from '../services/tmdb';
import { useApp } from '../context/AppContext';

interface TopTenRowProps {
  kicker?: string;
  title: string;
  items: MediaItem[];
}

export const TopTenRow: React.FC<TopTenRowProps> = ({
  kicker = 'Trending today',
  title,
  items,
}) => {
  const { navigate } = useApp();

  if (!items || items.length === 0) return null;

  return (
    <section className="px-5 md:px-10">
      <p className="mb-1 flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.22em] text-white/40">
        <span className="inline-block h-3 w-px bg-white/70" />
        <span>{kicker}</span>
      </p>
      <h2 className="mb-5 font-display text-2xl font-semibold text-white">{title}</h2>

      <div className="row-scroll flex items-end gap-6 pb-4">
        {items.slice(0, 10).map((item, idx) => {
          const mediaType =
            item.media_type === 'tv' || (!item.title && item.name) ? 'tv' : 'movie';
          const itemTitle = item.title || item.name || '';
          const releaseDate = item.release_date || item.first_air_date || '';
          const year = releaseDate ? releaseDate.slice(0, 4) : '';

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate({ type: 'details', mediaType, id: item.id })}
              className="group relative flex shrink-0 items-end text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-xl cursor-pointer"
            >
              <span className="rank-num absolute -left-2 bottom-8 z-0">{idx + 1}</span>
              <div className="relative z-10 ml-10 w-[148px] overflow-hidden rounded-xl poster-shadow md:ml-14 md:w-[168px] bg-white/5">
                <img
                  src={getPosterUrl(item.poster_path, 'w342')}
                  alt={itemTitle}
                  loading="lazy"
                  className="aspect-[2/3] w-full object-cover transition duration-500 group-hover:scale-105"
                />
                {item.vote_average > 0 && (
                  <span className="absolute right-2 top-2 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur">
                    {item.vote_average.toFixed(1)}
                  </span>
                )}
              </div>
              <div className="absolute -bottom-1 left-14 hidden w-[168px] pt-2 md:block">
                <p className="truncate text-xs font-medium text-white">{itemTitle}</p>
                {year && <p className="text-[11px] text-white/40">{year}</p>}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
