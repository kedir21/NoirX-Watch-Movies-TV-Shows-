export const VIDY_ORIGIN = 'https://vidy.st';

export interface VidyEmbedOptions {
  autoplay?: boolean;
  progress?: number;
  color?: string;
  nextEpisode?: boolean;
  episodeSelector?: boolean;
  autoplayNextEpisode?: boolean;
}

export function getEmbedUrl(
  mediaType: 'movie' | 'tv',
  tmdbId: number,
  season: number = 1,
  episode: number = 1,
  options: VidyEmbedOptions = {}
): string {
  const safeId = Math.max(1, Math.floor(Number(tmdbId) || 0));
  const safeSeason = Math.max(1, Math.floor(Number(season) || 1));
  const safeEpisode = Math.max(1, Math.floor(Number(episode) || 1));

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
