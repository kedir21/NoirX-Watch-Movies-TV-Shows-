import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MediaItem } from '../types';
import { MediaCard } from './MediaCard';

interface MediaRowProps {
  kicker?: string;
  title: string;
  items: MediaItem[];
  kind?: 'poster' | 'backdrop';
}

export const MediaRow: React.FC<MediaRowProps> = ({
  kicker,
  title,
  items,
  kind = 'poster',
}) => {
  const rowRef = useRef<HTMLDivElement>(null);

  if (!items || items.length === 0) return null;

  const scrollRow = (dir: number) => {
    rowRef.current?.scrollBy({ left: dir * 640, behavior: 'smooth' });
  };

  return (
    <section className="relative px-5 md:px-10">
      {kicker && (
        <p className="mb-1 flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.22em] text-white/40">
          <span className="inline-block h-3 w-px bg-white/70" />
          <span>{kicker}</span>
        </p>
      )}
      <h2 className="mb-4 font-display text-2xl font-semibold tracking-tight text-white">
        {title}
      </h2>

      <div className="group/row relative">
        <button
          type="button"
          onClick={() => scrollRow(-1)}
          aria-label={`Scroll ${title} left`}
          className="absolute left-0 top-1/2 z-10 hidden h-10 w-10 -translate-x-3 -translate-y-1/2 items-center justify-center rounded-full bg-black/70 text-white opacity-0 backdrop-blur transition hover:bg-black/90 group-hover/row:opacity-100 md:flex cursor-pointer"
        >
          <ChevronLeft size={18} />
        </button>

        <div ref={rowRef} className="row-scroll flex gap-3 pb-2">
          {items.map((item) => (
            <MediaCard
              key={`${item.id}-${item.media_type || 'm'}`}
              item={item}
              kind={kind}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => scrollRow(1)}
          aria-label={`Scroll ${title} right`}
          className="absolute right-0 top-1/2 z-10 hidden h-10 w-10 translate-x-3 -translate-y-1/2 items-center justify-center rounded-full bg-black/70 text-white opacity-0 backdrop-blur transition hover:bg-black/90 group-hover/row:opacity-100 md:flex cursor-pointer"
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </section>
  );
};
