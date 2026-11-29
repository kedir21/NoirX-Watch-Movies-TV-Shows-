import { VideoSource } from '../types';

export const VIDQUEEN_ORIGIN = 'https://vidqueen.st';
export const VIDGOLD_ORIGIN = 'https://player.vidgold.net';

export interface VideoSourceOption {
  id: VideoSource;
  name: string;
  origin: string;
  tagline: string;
}

export const VIDEO_SOURCES: VideoSourceOption[] = [
  {
    id: 'vidqueen',
    name: 'VidQueen',
    origin: VIDQUEEN_ORIGIN,
    tagline: 'Up to 4K · Subtitles · Auto Resume',
  },
  {
    id: 'vidgold',
    name: 'VidGold',
    origin: VIDGOLD_ORIGIN,
    tagline: 'Fast HD Stream · Backup Server',
  },
];

export interface EmbedOptions {
  autoplay?: boolean;
  autonext?: boolean;
  prefer4k?: boolean;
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

  if (source === 'vidgold') {
    return mediaType === 'tv'
      ? `${VIDGOLD_ORIGIN}/embed/tv/${safeId}/${safeSeason}/${safeEpisode}`
      : `${VIDGOLD_ORIGIN}/embed/movie/${safeId}`;
  }

  const baseUrl =
    mediaType === 'tv'
      ? `${VIDQUEEN_ORIGIN}/embed/tv/${safeId}/${safeSeason}/${safeEpisode}`
      : `${VIDQUEEN_ORIGIN}/embed/movie/${safeId}`;

  const params = new URLSearchParams();
  if (options.autoplay !== false) {
    params.set('autoplay', 'true');
  }
  params.set('primarycolor', 'ffffff');
  params.set('secondarycolor', '262626');
  params.set('iconcolor', 'ffffff');

  if (mediaType === 'tv' && options.autonext !== false) {
    params.set('autonext', 'true');
  }
  if (options.prefer4k) {
    params.set('q', '2160');
  }

  const qs = params.toString();
  return qs ? `${baseUrl}?${qs}` : baseUrl;
}
