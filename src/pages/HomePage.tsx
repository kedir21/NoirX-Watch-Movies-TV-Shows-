import React, { useState, useEffect } from 'react';
import { HeroBanner } from '../components/HeroBanner';
import { MediaRow } from '../components/MediaRow';
import { TopTenRow } from '../components/TopTenRow';
import { ProvidersRow } from '../components/ProvidersRow';
import { MediaItem } from '../types';
import {
  fetchTrending,
  fetchPopularMovies,
  fetchNowPlayingMovies,
  fetchTopRatedMovies,
  MOVIE_GENRES,
  getBackdropUrl,
} from '../services/tmdb';
import { useApp } from '../context/AppContext';
import { Play } from 'lucide-react';

export const HomePage: React.FC = () => {
  const { navigate, history, videoSource } = useApp();
  const [trendingMovies, setTrendingMovies] = useState<MediaItem[]>([]);
  const [trendingTV, setTrendingTV] = useState<MediaItem[]>([]);
  const [popularMovies, setPopularMovies] = useState<MediaItem[]>([]);
  const [nowPlaying, setNowPlaying] = useState<MediaItem[]>([]);
  const [topRated, setTopRated] = useState<MediaItem[]>([]);
  const [genreRows, setGenreRows] = useState<{ name: string; items: MediaItem[] }[]>([]);

  useEffect(() => {
    fetchTrending('day', 'movie').then(setTrendingMovies);
    fetchTrending('day', 'tv').then(setTrendingTV);
    fetchPopularMovies(1).then((d) => setPopularMovies(d.results));
    fetchNowPlayingMovies(1).then(setNowPlaying);
    fetchTopRatedMovies(1).then(setTopRated);

    Promise.all(
      [27, 53, 80, 99].map(async (gid) => {
        const g = MOVIE_GENRES.find((item) => item.id === gid);
        const data = await fetchPopularMovies(1, gid, 'popularity.desc');
        return { name: g?.name || 'Featured', items: data.results };
      })
    ).then(setGenreRows);
  }, []);

  return (
    <div>
      {/* Fullscreen Hero */}
      <HeroBanner items={trendingMovies.length > 0 ? trendingMovies : popularMovies} />

      <div className="relative z-10 -mt-8 flex flex-col gap-12 pb-8">
        {/* Continue Watching */}
        {history.length > 0 && (
          <section className="px-5 md:px-10">
            <p className="mb-1 flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.22em] text-white/40">
              <span className="inline-block h-3 w-px bg-white/70" />
              <span>Pick up where you left off</span>
            </p>
            <h2 className="mb-1 font-display text-2xl font-semibold text-white">
              Continue Watching
            </h2>
            <p className="mb-4 text-xs text-white/40">{history.length} in progress</p>

            <div className="row-scroll flex gap-4 pb-2">
              {history.map((entry) => {
                const isTv = entry.item.media_type === 'tv';
                const title = entry.item.title || entry.item.name || '';
                return (
                  <button
                    key={entry.item.id}
                    type="button"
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
                    className="group relative w-[230px] shrink-0 overflow-hidden rounded-xl bg-white/5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
                  >
                    <div className="relative aspect-video w-full overflow-hidden">
                      <img
                        src={getBackdropUrl(entry.item.backdrop_path || entry.item.poster_path, 'w780')}
                        alt={title}
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition group-hover:opacity-100">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black shadow-lg">
                          <Play size={15} className="fill-black ml-0.5" />
                        </div>
                      </div>
                      <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/20">
                        <div
                          className="h-full bg-white"
                          style={{ width: `${entry.progressPct || 25}%` }}
                        />
                      </div>
                    </div>
                    <div className="p-2.5">
                      <p className="truncate text-xs font-medium text-white">{title}</p>
                      <p className="text-[11px] text-white/45">
                        {isTv ? `S${entry.season || 1} · E${entry.episode || 1}` : 'Movie'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Top 10 Movies & Shows */}
        <TopTenRow title="Top 10 movies" items={trendingMovies} />
        <TopTenRow title="Top 10 shows" items={trendingTV} />

        {/* Streaming Providers */}
        <ProvidersRow mediaType="movie" />

        {/* Editorial Rows */}
        <MediaRow title="Popular Movies" items={popularMovies} />
        <MediaRow title="New Releases" items={nowPlaying} />
        <MediaRow title="Top Rated" items={topRated} />

        {/* Browse by Genre Section */}
        <section className="px-5 md:px-10">
          <p className="mb-1 flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.22em] text-white/40">
            <span className="inline-block h-3 w-px bg-white/70" />
            <span>Explore</span>
          </p>
          <h2 className="font-display text-2xl font-semibold text-white">Browse by genre</h2>
        </section>

        {genreRows.map((row) => (
          <MediaRow key={row.name} title={row.name} items={row.items} />
        ))}
      </div>
    </div>
  );
};
