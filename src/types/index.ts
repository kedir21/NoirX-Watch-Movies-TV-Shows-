export interface Genre {
  id: number;
  name: string;
}

export interface MediaImageLogo {
  file_path: string;
  iso_639_1: string | null;
  width: number;
  height: number;
}

export interface MediaItem {
  id: number;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date?: string;
  first_air_date?: string;
  vote_average: number;
  vote_count: number;
  popularity?: number;
  media_type?: 'movie' | 'tv';
  genre_ids?: number[];
  genres?: Genre[];
  runtime?: number;
  episode_run_time?: number[];
  number_of_seasons?: number;
  number_of_episodes?: number;
  tagline?: string;
  status?: string;
  original_language?: string;
  origin_country?: string[];
  budget?: number;
  revenue?: number;
  production_companies?: { id: number; name: string; logo_path: string | null }[];
  images?: {
    logos?: MediaImageLogo[];
  };
  release_dates?: {
    results?: {
      iso_3166_1: string;
      release_dates?: { certification?: string }[];
    }[];
  };
  content_ratings?: {
    results?: {
      iso_3166_1: string;
      rating?: string;
    }[];
  };
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profile_path: string | null;
  order: number;
}

export interface Episode {
  id: number;
  name: string;
  overview: string;
  episode_number: number;
  season_number: number;
  still_path: string | null;
  air_date: string;
  runtime?: number;
  vote_average: number;
}

export interface Season {
  id: number;
  name: string;
  overview: string;
  season_number: number;
  episode_count: number;
  poster_path: string | null;
  episodes?: Episode[];
}

export interface Review {
  id: string;
  author: string;
  avatar?: string;
  content: string;
  rating: number;
  created_at: string;
  likes: number;
  isUserReview?: boolean;
}

export interface WatchProviderInfo {
  provider_id: number;
  provider_name: string;
  logo_path: string;
}

export type VideoSource = 'vidstuck' | 'vidy' | 'moviebox';

export interface NormalizedSubtitle {
  language: string;
  code?: string;
  format: 'vtt' | 'srt';
  url: string;
  isBlob?: boolean;
}

export interface NormalizedVideoSource {
  quality: string;
  format: 'mp4';
  url: string;
  subtitles: NormalizedSubtitle[];
}

export interface NormalizedProviderResponse {
  provider: 'MovieBox';
  success: boolean;
  unavailable?: boolean;
  error?: string;
  matched?: {
    subject_id: string;
    title: string;
    release_date?: string | null;
    type?: string;
  };
  sources: NormalizedVideoSource[];
}

export interface WatchlistEntry {
  item: MediaItem;
  addedAt: number;
}

export interface HistoryEntry {
  item: MediaItem;
  lastWatchedAt: number;
  season?: number;
  episode?: number;
  progressPct?: number;
  currentTime?: number;
  duration?: number;
}

export type AppRoute =
  | { type: 'home' }
  | { type: 'movies'; genreId?: number; sortBy?: string }
  | { type: 'tv'; genreId?: number; network?: string }
  | { type: 'discover'; genreId?: number; mediaType?: 'movie' | 'tv'; year?: string }
  | { type: 'watchlist' }
  | { type: 'settings' }
  | { type: 'details'; mediaType: 'movie' | 'tv'; id: number }
  | {
      type: 'watch';
      mediaType: 'movie' | 'tv';
      id: number;
      season?: number;
      episode?: number;
      source?: VideoSource;
    };
