import { VideoSource } from '../types';

export const VIDSTUCK_ORIGIN = 'https://vidstuck.cc';
export const VIDY_ORIGIN = 'https://vidy.st';

export interface VideoSourceOption {
  id: VideoSource;
  name: string;
  origin: string;
  tagline: string;
  mode: 'iframe' | 'native';
}

export function getMovieBoxApiUrl(): string {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const raw = (metaEnv?.VITE_API_URL || '').trim().replace(/\/+$/, '');
    if (!raw) return '';
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export const VIDEO_SOURCES: VideoSourceOption[] = [
  {
    id: 'vidstuck',
    name: 'VidStuck',
    origin: VIDSTUCK_ORIGIN,
    tagline: 'Default · Fast Multi-Server Stream',
    mode: 'iframe',
  },
  {
    id: 'vidy',
    name: 'Vidy',
    origin: VIDY_ORIGIN,
    tagline: 'Autoplay · Episode Selector · Resume',
    mode: 'iframe',
  },
  {
    id: 'moviebox',
    name: 'MovieBox',
    origin: getMovieBoxApiUrl(),
    tagline: 'Direct MP4 · Multi-Language Subtitles',
    mode: 'native',
  },
];

export interface EmbedOptions {
  autoplay?: boolean;
  progress?: number;
  color?: string;
  nextEpisode?: boolean;
  episodeSelector?: boolean;
  autoplayNextEpisode?: boolean;
}

export function getEmbedUrl(
  source: VideoSource,
  mediaType: 'movie' | 'tv',
  tmdbId: number,
  season: number = 1,
  episode: number = 1,
  options: EmbedOptions = {}
): string {
  const safeId = Math.max(1, Math.floor(Number(tmdbId) || 0));
  const safeSeason = Math.max(1, Math.floor(Number(season) || 1));
  const safeEpisode = Math.max(1, Math.floor(Number(episode) || 1));

  if (source === 'moviebox') {
    return '';
  }

  if (source === 'vidstuck') {
    return mediaType === 'tv'
      ? `${VIDSTUCK_ORIGIN}/embed/tv/${safeId}/${safeSeason}/${safeEpisode}`
      : `${VIDSTUCK_ORIGIN}/embed/movie/${safeId}`;
  }

  const baseUrl =
    mediaType === 'tv'
      ? `${VIDY_ORIGIN}/tv/${safeId}/${safeSeason}/${safeEpisode}`
      : `${VIDY_ORIGIN}/movie/${safeId}`;

  const params = new URLSearchParams();
  params.set('color', options.color || 'FFFFFF');

  if (options.autoplay !== false) {
    params.set('autoplay', 'true');
  }

  if (typeof options.progress === 'number' && options.progress > 0) {
    params.set('progress', String(Math.floor(options.progress)));
  }

  if (mediaType === 'tv') {
    if (options.nextEpisode !== false) {
      params.set('nextEpisode', 'true');
    }
    if (options.episodeSelector !== false) {
      params.set('episodeSelector', 'true');
    }
    if (options.autoplayNextEpisode !== false) {
      params.set('autoplayNextEpisode', 'true');
    }
  }

  return `${baseUrl}?${params.toString()}`;
}
