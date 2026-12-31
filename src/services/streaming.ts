import { VideoSource } from '../types';

export const BINGEAPI_ORIGIN = 'https://bingeapi.st';
export const VIDSTUCK_ORIGIN = 'https://vidstuck.cc';

export interface VideoSourceOption {
  id: VideoSource;
  name: string;
  origin: string;
  tagline: string;
  mode: 'iframe';
}

export const VIDEO_SOURCES: VideoSourceOption[] = [
  {
    id: 'bingeapi',
    name: 'BingeAPI',
    origin: BINGEAPI_ORIGIN,
    tagline: 'Default · HD Movie & TV Stream',
    mode: 'iframe',
  },
  {
    id: 'vidstuck',
    name: 'VidStuck',
    origin: VIDSTUCK_ORIGIN,
    tagline: 'Backup · Fast Multi-Server Stream',
    mode: 'iframe',
  },
];

export function getEmbedUrl(
  source: VideoSource,
  mediaType: 'movie' | 'tv',
  tmdbId: number,
  season: number = 1,
  episode: number = 1
): string {
  const safeId = Math.max(1, Math.floor(Number(tmdbId) || 0));
  const safeSeason = Math.max(1, Math.floor(Number(season) || 1));
  const safeEpisode = Math.max(1, Math.floor(Number(episode) || 1));

  if (source === 'vidstuck') {
    return mediaType === 'tv'
      ? `${VIDSTUCK_ORIGIN}/embed/tv/${safeId}/${safeSeason}/${safeEpisode}`
      : `${VIDSTUCK_ORIGIN}/embed/movie/${safeId}`;
  }

  return mediaType === 'tv'
    ? `${BINGEAPI_ORIGIN}/embed/tv/${safeId}/${safeSeason}/${safeEpisode}`
    : `${BINGEAPI_ORIGIN}/embed/movie/${safeId}`;
}
