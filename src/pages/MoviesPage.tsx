import React, { useState, useEffect } from 'react';
import { HeroBanner } from '../components/HeroBanner';
import { TopTenRow } from '../components/TopTenRow';
import { ProvidersRow } from '../components/ProvidersRow';
import { MediaRow } from '../components/MediaRow';
import { MediaCard } from '../components/MediaCard';
import { MediaItem } from '../types';
import {
  fetchTrending,
  fetchTopRatedMovies,
  fetchNowPlayingMovies,
  fetchUpcomingMovies,
  fetchPopularMovies,
  MOVIE_GENRES,
} from '../services/tmdb';
import { useApp } from '../context/AppContext';

export const MoviesPage: React.FC = () => {
  const { route } = useApp();
  const initialGenre = route.type === 'movies' ? route.genreId ?? null : null;

  const [trending, setTrending] = useState<MediaItem[]>([]);
  const [topRated, setTopRated] = useState<MediaItem[]>([]);
  const [nowPlaying, setNowPlaying] = useState<MediaItem[]>([]);
  const [upcoming, setUpcoming] = useState<MediaItem[]>([]);
  const [genreRows, setGenreRows] = useState<{ name: string; items: MediaItem[] }[]>([]);
  const [selectedGenre, setSelectedGenre] = useState<number | null>(initialGenre);
  const [filteredItems, setFilteredItems] = useState<MediaItem[]>([]);

  useEffect(() => {
    fetchTrending('day', 'movie').then(setTrending);
    fetchTopRatedMovies(1).then(setTopRated);
    fetchNowPlayingMovies(1).then(setNowPlaying);
    fetchUpcomingMovies(1).then(setUpcoming);

    Promise.all(
      MOVIE_GENRES.slice(0, 6).map(async (g) => {
        const data = await fetchPopularMovies(1, g.id, 'popularity.desc');
        return { name: g.name, items: data.results };
      })
    ).then(setGenreRows);
  }, []);

  useEffect(() => {
    if (!selectedGenre) {
      setFilteredItems([]);
      return;
    }
    fetchPopularMovies(1, selectedGenre, 'popularity.desc').then((d) =>
      setFilteredItems(d.results)
    );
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
            All Movies
          </button>
          {MOVIE_GENRES.map((g) => (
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
              {MOVIE_GENRES.find((g) => g.id === selectedGenre)?.name || 'Movies'}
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
            <ProvidersRow mediaType="movie" />
            <MediaRow title="Top Rated" items={topRated} />
            <MediaRow title="Now Playing" items={nowPlaying} />
            <MediaRow title="Coming Soon" items={upcoming} />
            {genreRows.map((row) => (
              <MediaRow key={row.name} title={row.name} items={row.items} />
            ))}
          </>
        )}
      </div>
    </div>
  );
};
