import React, { useState, useEffect } from 'react';
import { HeroBanner } from '../components/HeroBanner';
import { TopTenRow } from '../components/TopTenRow';
import { ProvidersRow } from '../components/ProvidersRow';
import { MediaRow } from '../components/MediaRow';
import { MediaCard } from '../components/MediaCard';
import { MediaItem } from '../types';
import {
  fetchTrending,
  fetchTopRatedTV,
  fetchOnTheAirTV,
  fetchAiringTodayTV,
  fetchPopularTV,
  TV_GENRES,
} from '../services/tmdb';

export const TVShowsPage: React.FC = () => {
  const [trending, setTrending] = useState<MediaItem[]>([]);
  const [topRated, setTopRated] = useState<MediaItem[]>([]);
  const [onTheAir, setOnTheAir] = useState<MediaItem[]>([]);
  const [airingToday, setAiringToday] = useState<MediaItem[]>([]);
  const [genreRows, setGenreRows] = useState<{ name: string; items: MediaItem[] }[]>([]);
  const [selectedGenre, setSelectedGenre] = useState<number | null>(null);
  const [filteredItems, setFilteredItems] = useState<MediaItem[]>([]);

  useEffect(() => {
    fetchTrending('day', 'tv').then(setTrending);
    fetchTopRatedTV(1).then(setTopRated);
    fetchOnTheAirTV(1).then(setOnTheAir);
    fetchAiringTodayTV(1).then(setAiringToday);

    Promise.all(
      TV_GENRES.slice(0, 6).map(async (g) => {
        const data = await fetchPopularTV(1, g.id);
        return { name: g.name, items: data.results };
      })
    ).then(setGenreRows);
  }, []);

  useEffect(() => {
    if (!selectedGenre) {
      setFilteredItems([]);
      return;
    }
    fetchPopularTV(1, selectedGenre).then((d) => setFilteredItems(d.results));
  }, [selectedGenre]);

  return (
    <div>
      <HeroBanner items={trending} />

      <div className="relative z-10 -mt-8 flex flex-col gap-12 pb-8">
        {/* Genre Pills */}
        <div className="row-scroll flex gap-2 px-5 md:px-10">
          <button
            type="button"
            onClick={() => setSelectedGenre(null)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs transition cursor-pointer ${
              selectedGenre === null
                ? 'bg-white text-black font-medium'
                : 'bg-white/8 text-white/75 hover:bg-white/12'
            }`}
          >
            All TV Shows
          </button>
          {TV_GENRES.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setSelectedGenre(selectedGenre === g.id ? null : g.id)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs transition cursor-pointer ${
                selectedGenre === g.id
                  ? 'bg-white text-black font-medium'
                  : 'bg-white/8 text-white/75 hover:bg-white/12'
              }`}
            >
              {g.name}
            </button>
          ))}
        </div>

        {selectedGenre ? (
          <section className="px-5 md:px-10">
            <h2 className="mb-5 font-display text-2xl font-semibold text-white">
              {TV_GENRES.find((g) => g.id === selectedGenre)?.name || 'TV Shows'}
            </h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {filteredItems.map((item) => (
                <MediaCard key={item.id} item={item} fluid />
              ))}
            </div>
          </section>
        ) : (
          <>
            <TopTenRow title="Top 10 today" items={trending} />
            <ProvidersRow mediaType="tv" />
            <MediaRow title="Top Rated" items={topRated} />
            <MediaRow title="On The Air" items={onTheAir} />
            <MediaRow title="Airing Today" items={airingToday} />
            {genreRows.map((row) => (
              <MediaRow key={row.name} title={row.name} items={row.items} />
            ))}
          </>
        )}
      </div>
    </div>
  );
};
