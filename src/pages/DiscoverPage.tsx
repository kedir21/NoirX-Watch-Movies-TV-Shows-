import React, { useState, useEffect } from 'react';
import { Loader2, SlidersHorizontal } from 'lucide-react';
import { MediaItem } from '../types';
import { MOVIE_GENRES, TV_GENRES, getTmdbApiKey } from '../services/tmdb';
import { MediaCard } from '../components/MediaCard';
import { useApp } from '../context/AppContext';

export const DiscoverPage: React.FC = () => {
  const { route } = useApp();
  const initialType = route.type === 'discover' && route.mediaType ? route.mediaType : 'movie';
  const initialGenre = route.type === 'discover' ? route.genreId : undefined;
  const initialYear = route.type === 'discover' && route.year ? route.year : 'all';

  const [mediaType, setMediaType] = useState<'movie' | 'tv'>(initialType);
  const [selectedGenre, setSelectedGenre] = useState<number | undefined>(initialGenre);
  const [minRating, setMinRating] = useState<number>(6.0);
  const [yearFilter, setYearFilter] = useState<string>(initialYear);
  const [sortBy, setSortBy] = useState<string>('popularity.desc');
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);

  const genres = mediaType === 'movie' ? MOVIE_GENRES : TV_GENRES;

  const fetchDiscover = async (pageNum: number) => {
    try {
      const apiKey = getTmdbApiKey();
      const params: Record<string, string> = {
        api_key: apiKey,
        page: String(pageNum),
        sort_by: sortBy,
        'vote_average.gte': String(minRating),
        'vote_count.gte': '50',
        include_adult: 'false',
      };

      if (selectedGenre) params.with_genres = String(selectedGenre);

      if (yearFilter !== 'all') {
        if (mediaType === 'movie') {
          params.primary_release_year = yearFilter;
        } else {
          params.first_air_date_year = yearFilter;
        }
      }

      const url = `https://api.themoviedb.org/3/discover/${mediaType}?${new URLSearchParams(params).toString()}`;
      const res = await fetch(url);
      const data = await res.json();
      return {
        results: (data.results || []).map((i: MediaItem) => ({ ...i, media_type: mediaType })),
        totalPages: Math.min(data.total_pages || 1, 100),
      };
    } catch (err) {
      console.error(err);
      return { results: [], totalPages: 1 };
    }
  };

  useEffect(() => {
    let isMounted = true;
    async function load() {
      setLoading(true);
      setPage(1);
      const data = await fetchDiscover(1);
      if (isMounted) {
        setItems(data.results);
        setTotalPages(data.totalPages);
        setLoading(false);
      }
    }
    load();
    return () => {
      isMounted = false;
    };
  }, [mediaType, selectedGenre, minRating, yearFilter, sortBy]);

  const handleLoadMore = async () => {
    if (page >= totalPages || loadingMore) return;
    setLoadingMore(true);
    const nextPage = page + 1;
    const data = await fetchDiscover(nextPage);
    setItems((prev) => [...prev, ...data.results]);
    setPage(nextPage);
    setLoadingMore(false);
  };

  return (
    <div className="min-h-screen pt-28 pb-16 px-5 md:px-10 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <p className="mb-1 flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.22em] text-white/40">
          <span className="inline-block h-3 w-px bg-white/70" />
          <span>Explore</span>
        </p>
        <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-white">
          Discover
        </h1>
        <p className="text-sm text-white/45 mt-1">
          Filter movies and series by genre, rating, release year, and popularity.
        </p>
      </div>

      {/* Control Board */}
      <div className="rounded-2xl border border-white/8 bg-[#141414] p-5 mb-8 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          {/* Format Toggle */}
          <div>
            <span className="block text-[11px] uppercase tracking-[0.18em] text-white/40 mb-2">
              Format
            </span>
            <div className="flex rounded-full bg-[#0a0a0a] p-1 border border-white/8">
              <button
                type="button"
                onClick={() => {
                  setMediaType('movie');
                  setSelectedGenre(undefined);
                }}
                className={`flex-1 rounded-full py-1.5 text-xs transition cursor-pointer ${
                  mediaType === 'movie'
                    ? 'bg-white text-black font-medium'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                Movies
              </button>
              <button
                type="button"
                onClick={() => {
                  setMediaType('tv');
                  setSelectedGenre(undefined);
                }}
                className={`flex-1 rounded-full py-1.5 text-xs transition cursor-pointer ${
                  mediaType === 'tv'
                    ? 'bg-white text-black font-medium'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                TV Shows
              </button>
            </div>
          </div>

          {/* Sort */}
          <div>
            <label className="block text-[11px] uppercase tracking-[0.18em] text-white/40 mb-2">
              Sort by
            </label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full rounded-full border border-white/10 bg-[#0a0a0a] px-4 py-2 text-xs text-white focus:outline-none focus:border-white/30 cursor-pointer"
            >
              <option value="popularity.desc">Most Popular</option>
              <option value="vote_average.desc">Highest Rated</option>
              <option value="vote_count.desc">Most Voted</option>
              <option value="primary_release_date.desc">Latest Release</option>
            </select>
          </div>

          {/* Year */}
          <div>
            <label className="block text-[11px] uppercase tracking-[0.18em] text-white/40 mb-2">
              Release Year
            </label>
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="w-full rounded-full border border-white/10 bg-[#0a0a0a] px-4 py-2 text-xs text-white focus:outline-none focus:border-white/30 cursor-pointer"
            >
              <option value="all">All Years</option>
              <option value="2026">2026</option>
              <option value="2025">2025</option>
              <option value="2024">2024</option>
              <option value="2023">2023</option>
              <option value="2022">2022</option>
              <option value="2021">2021</option>
              <option value="2020">2020</option>
            </select>
          </div>

          {/* Minimum Rating */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[11px] uppercase tracking-[0.18em] text-white/40">
                Min Rating
              </label>
              <span className="text-xs font-medium text-white">★ {minRating.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min="0"
              max="9"
              step="0.5"
              value={minRating}
              onChange={(e) => setMinRating(parseFloat(e.target.value))}
              className="w-full accent-white cursor-pointer"
            />
          </div>
        </div>

        {/* Genre Pills */}
        <div>
          <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] text-white/40 mb-2.5">
            <SlidersHorizontal size={12} />
            <span>Genre</span>
          </div>
          <div className="row-scroll flex gap-2 pb-1">
            <button
              type="button"
              onClick={() => setSelectedGenre(undefined)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs transition cursor-pointer ${
                selectedGenre === undefined
                  ? 'bg-white text-black font-medium'
                  : 'bg-white/8 text-white/75 hover:bg-white/12'
              }`}
            >
              All Genres
            </button>
            {genres.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedGenre(selectedGenre === g.id ? undefined : g.id)}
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
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 18 }).map((_, idx) => (
            <div
              key={idx}
              className="aspect-[2/3] rounded-xl bg-white/5 animate-pulse"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-white/8 bg-[#141414] px-8 py-16 text-center space-y-3">
          <p className="text-base font-medium text-white">No matching titles found</p>
          <p className="text-xs text-white/45">Try lowering the minimum rating or clearing genre filters.</p>
          <button
            type="button"
            onClick={() => {
              setSelectedGenre(undefined);
              setMinRating(5);
              setYearFilter('all');
            }}
            className="mt-2 rounded-full bg-white px-5 py-2 text-xs font-medium text-black hover:bg-white/90 transition cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {items.map((item) => (
              <MediaCard key={`${item.id}-${mediaType}`} item={item} fluid />
            ))}
          </div>

          {page < totalPages && (
            <div className="mt-12 text-center">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-2.5 text-sm font-medium text-black hover:bg-white/90 transition cursor-pointer disabled:opacity-50"
              >
                {loadingMore ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Loading...</span>
                  </>
                ) : (
                  <span>Load More</span>
                )}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
