import { CastMember, Genre, MediaItem, Season, WatchProviderInfo } from '../types';

export const DEFAULT_TMDB_KEY = 'a07e22bc18f5cb106bfe4cc1f83ad8ed';
const BASE_URL = 'https://api.themoviedb.org/3';

export function getTmdbApiKey(): string {
  try {
    const custom = localStorage.getItem('noirx_tmdb_key');
    if (custom && custom.trim().length > 10) return custom.trim();
  } catch {
    // ignore storage errors
  }
  return DEFAULT_TMDB_KEY;
}

export function setTmdbApiKey(key: string) {
  try {
    if (!key.trim()) {
      localStorage.removeItem('noirx_tmdb_key');
    } else {
      localStorage.setItem('noirx_tmdb_key', key.trim());
    }
  } catch (e) {
    console.error('Failed to save TMDB key', e);
  }
}

export function getPosterUrl(
  path: string | null,
  size: 'w300' | 'w342' | 'w500' | 'original' = 'w342'
): string {
  if (!path) {
    return 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=600&q=80';
  }
  return `https://image.tmdb.org/t/p/${size}${path}`;
}

export function getBackdropUrl(
  path: string | null,
  size: 'w780' | 'w1280' | 'original' = 'original'
): string {
  if (!path) {
    return 'https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?auto=format&fit=crop&w=1920&q=80';
  }
  return `https://image.tmdb.org/t/p/${size}${path}`;
}

export function getActorAvatar(path: string | null): string {
  if (!path) {
    return 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80';
  }
  return `https://image.tmdb.org/t/p/w185${path}`;
}

export function getTitleLogoUrl(item: MediaItem | null): string | null {
  if (!item?.images?.logos?.length) return null;
  const logos = item.images.logos;
  const enLogo = logos.find((l) => l.iso_639_1 === 'en') || logos[0];
  return enLogo ? `https://image.tmdb.org/t/p/w500${enLogo.file_path}` : null;
}

export function getCertification(item: MediaItem | null): string {
  if (!item) return '';
  const usMovie = item.release_dates?.results
    ?.find((r) => r.iso_3166_1 === 'US')
    ?.release_dates?.find((d) => d.certification)?.certification;
  if (usMovie) return usMovie;
  const usTv = item.content_ratings?.results?.find((r) => r.iso_3166_1 === 'US')?.rating;
  return usTv || '';
}

async function fetchFromTmdb<T>(
  endpoint: string,
  params: Record<string, string | number> = {}
): Promise<T> {
  const apiKey = getTmdbApiKey();
  const searchParams = new URLSearchParams({
    api_key: apiKey,
    ...Object.entries(params).reduce((acc, [k, v]) => {
      acc[k] = String(v);
      return acc;
    }, {} as Record<string, string>),
  });

  const url = `${BASE_URL}${endpoint}?${searchParams.toString()}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`TMDB API error: ${response.status} ${response.statusText}`);
  }
  return response.json();
}

export async function fetchTrending(
  timeWindow: 'day' | 'week' = 'day',
  mediaType: 'all' | 'movie' | 'tv' = 'all'
): Promise<MediaItem[]> {
  try {
    const data = await fetchFromTmdb<{ results: MediaItem[] }>(
      `/trending/${mediaType}/${timeWindow}`
    );
    return (data.results || []).map((item) => ({
      ...item,
      media_type: item.media_type || (item.title ? 'movie' : 'tv'),
    }));
  } catch (err) {
    console.error('Failed to fetch trending', err);
    return [];
  }
}

export async function fetchPopularMovies(
  page = 1,
  genreId?: number,
  sortBy = 'popularity.desc'
): Promise<{ results: MediaItem[]; totalPages: number }> {
  try {
    const params: Record<string, string | number> = {
      page,
      sort_by: sortBy,
      include_adult: 'false',
    };
    if (genreId) params.with_genres = genreId;

    const data = await fetchFromTmdb<{ results: MediaItem[]; total_pages: number }>(
      '/discover/movie',
      params
    );
    return {
      results: (data.results || []).map((m) => ({ ...m, media_type: 'movie' })),
      totalPages: Math.min(data.total_pages || 1, 500),
    };
  } catch (err) {
    console.error('Failed to fetch popular movies', err);
    return { results: [], totalPages: 1 };
  }
}

export async function fetchNowPlayingMovies(page = 1): Promise<MediaItem[]> {
  try {
    const data = await fetchFromTmdb<{ results: MediaItem[] }>('/movie/now_playing', { page });
    return (data.results || []).map((m) => ({ ...m, media_type: 'movie' }));
  } catch (err) {
    console.error('Failed to fetch now playing movies', err);
    return [];
  }
}

export async function fetchTopRatedMovies(page = 1): Promise<MediaItem[]> {
  try {
    const data = await fetchFromTmdb<{ results: MediaItem[] }>('/movie/top_rated', { page });
    return (data.results || []).map((m) => ({ ...m, media_type: 'movie' }));
  } catch (err) {
    console.error('Failed to fetch top rated', err);
    return [];
  }
}

export async function fetchUpcomingMovies(page = 1): Promise<MediaItem[]> {
  try {
    const data = await fetchFromTmdb<{ results: MediaItem[] }>('/movie/upcoming', { page });
    return (data.results || []).map((m) => ({ ...m, media_type: 'movie' }));
  } catch (err) {
    console.error('Failed to fetch upcoming', err);
    return [];
  }
}

export async function fetchPopularTV(
  page = 1,
  genreId?: number,
  network?: string
): Promise<{ results: MediaItem[]; totalPages: number }> {
  try {
    const params: Record<string, string | number> = {
      page,
      sort_by: 'popularity.desc',
      include_adult: 'false',
    };
    if (genreId) params.with_genres = genreId;
    if (network) params.with_networks = network;

    const data = await fetchFromTmdb<{ results: MediaItem[]; total_pages: number }>(
      '/discover/tv',
      params
    );
    return {
      results: (data.results || []).map((t) => ({ ...t, media_type: 'tv' })),
      totalPages: Math.min(data.total_pages || 1, 500),
    };
  } catch (err) {
    console.error('Failed to fetch popular TV', err);
    return { results: [], totalPages: 1 };
  }
}

export async function fetchTopRatedTV(page = 1): Promise<MediaItem[]> {
  try {
    const data = await fetchFromTmdb<{ results: MediaItem[] }>('/tv/top_rated', { page });
    return (data.results || []).map((t) => ({ ...t, media_type: 'tv' }));
  } catch (err) {
    console.error('Failed to fetch top rated TV', err);
    return [];
  }
}

export async function fetchOnTheAirTV(page = 1): Promise<MediaItem[]> {
  try {
    const data = await fetchFromTmdb<{ results: MediaItem[] }>('/tv/on_the_air', { page });
    return (data.results || []).map((t) => ({ ...t, media_type: 'tv' }));
  } catch (err) {
    console.error('Failed to fetch on the air TV', err);
    return [];
  }
}

export async function fetchAiringTodayTV(page = 1): Promise<MediaItem[]> {
  try {
    const data = await fetchFromTmdb<{ results: MediaItem[] }>('/tv/airing_today', { page });
    return (data.results || []).map((t) => ({ ...t, media_type: 'tv' }));
  } catch (err) {
    console.error('Failed to fetch airing today TV', err);
    return [];
  }
}

export async function fetchWatchProviders(
  mediaType: 'movie' | 'tv'
): Promise<Record<number, string>> {
  try {
    const data = await fetchFromTmdb<{ results: WatchProviderInfo[] }>(
      `/watch/providers/${mediaType}`,
      { watch_region: 'US' }
    );
    const map: Record<number, string> = {};
    (data.results || []).forEach((p) => {
      if (p.logo_path) {
        map[p.provider_id] = `https://image.tmdb.org/t/p/w92${p.logo_path}`;
      }
    });
    return map;
  } catch (err) {
    console.error('Failed to fetch watch providers', err);
    return {};
  }
}

export async function fetchProviderItems(
  mediaType: 'movie' | 'tv',
  providerId: number
): Promise<MediaItem[]> {
  try {
    const data = await fetchFromTmdb<{ results: MediaItem[] }>(`/discover/${mediaType}`, {
      with_watch_providers: providerId,
      watch_region: 'US',
      sort_by: 'popularity.desc',
      include_adult: 'false',
    });
    return (data.results || []).map((item) => ({ ...item, media_type: mediaType }));
  } catch (err) {
    console.error('Failed to fetch provider items', err);
    return [];
  }
}

export async function fetchMediaDetails(
  type: 'movie' | 'tv',
  id: number
): Promise<MediaItem | null> {
  try {
    const data = await fetchFromTmdb<MediaItem>(`/${type}/${id}`, {
      append_to_response: 'images,credits,similar,recommendations,content_ratings,release_dates',
      include_image_language: 'en,null',
    });
    return {
      ...data,
      media_type: type,
    };
  } catch (err) {
    console.error(`Failed to fetch ${type} ${id} details`, err);
    return null;
  }
}

export async function fetchMediaCredits(type: 'movie' | 'tv', id: number): Promise<CastMember[]> {
  try {
    const data = await fetchFromTmdb<{ cast: CastMember[] }>(`/${type}/${id}/credits`);
    return data.cast || [];
  } catch (err) {
    console.error(`Failed to fetch credits for ${type} ${id}`, err);
    return [];
  }
}

export async function fetchSimilarMedia(type: 'movie' | 'tv', id: number): Promise<MediaItem[]> {
  try {
    const data = await fetchFromTmdb<{ results: MediaItem[] }>(`/${type}/${id}/similar`);
    return (data.results || []).map((item) => ({ ...item, media_type: type }));
  } catch (err) {
    console.error(`Failed to fetch similar for ${type} ${id}`, err);
    return [];
  }
}

export async function fetchSeasonEpisodes(tvId: number, seasonNumber: number): Promise<Season | null> {
  try {
    const data = await fetchFromTmdb<Season>(`/tv/${tvId}/season/${seasonNumber}`);
    return data;
  } catch (err) {
    console.error(`Failed to fetch season ${seasonNumber} for TV ${tvId}`, err);
    return null;
  }
}

export async function searchMulti(
  query: string,
  page = 1
): Promise<{ results: MediaItem[]; totalPages: number }> {
  if (!query.trim()) return { results: [], totalPages: 1 };
  try {
    const data = await fetchFromTmdb<{ results: MediaItem[]; total_pages: number }>(
      '/search/multi',
      {
        query: query.trim(),
        page,
        include_adult: 'false',
      }
    );
    const filtered = (data.results || []).filter(
      (item) => item.media_type === 'movie' || item.media_type === 'tv'
    );
    return {
      results: filtered,
      totalPages: Math.min(data.total_pages || 1, 100),
    };
  } catch (err) {
    console.error('Failed to search multi', err);
    return { results: [], totalPages: 1 };
  }
}

export const STREAMING_PROVIDERS = [
  { id: 8, name: 'Netflix' },
  { id: 9, name: 'Prime Video' },
  { id: 350, name: 'Apple TV+' },
  { id: 337, name: 'Disney+' },
  { id: 1899, name: 'Max' },
  { id: 15, name: 'Hulu' },
  { id: 531, name: 'Paramount+' },
  { id: 386, name: 'Peacock' },
  { id: 43, name: 'Starz' },
  { id: 526, name: 'AMC+' },
  { id: 11, name: 'MUBI' },
  { id: 99, name: 'Shudder' },
];

export const MOVIE_GENRES: Genre[] = [
  { id: 28, name: 'Action' },
  { id: 35, name: 'Comedy' },
  { id: 18, name: 'Drama' },
  { id: 27, name: 'Horror' },
  { id: 878, name: 'Sci-Fi' },
  { id: 53, name: 'Thriller' },
  { id: 16, name: 'Animation' },
  { id: 80, name: 'Crime' },
  { id: 14, name: 'Fantasy' },
  { id: 10749, name: 'Romance' },
  { id: 9648, name: 'Mystery' },
  { id: 99, name: 'Documentary' },
  { id: 12, name: 'Adventure' },
  { id: 10752, name: 'War' },
  { id: 37, name: 'Western' },
];

export const TV_GENRES: Genre[] = [
  { id: 10759, name: 'Action & Adventure' },
  { id: 10765, name: 'Sci-Fi & Fantasy' },
  { id: 35, name: 'Comedy' },
  { id: 18, name: 'Drama' },
  { id: 80, name: 'Crime' },
  { id: 9648, name: 'Mystery' },
  { id: 16, name: 'Animation' },
  { id: 10764, name: 'Reality' },
  { id: 99, name: 'Documentary' },
  { id: 10751, name: 'Family' },
  { id: 10762, name: 'Kids' },
];
