export const CINEZO_PLAYER_ORIGIN = 'https://player.cinezo.live';

export function getCinezoEmbedUrl(
  mediaType: 'movie' | 'tv',
  tmdbId: number,
  season: number = 1,
  episode: number = 1,
  autoplay: boolean = true
): string {
  const safeId = Math.max(1, Math.floor(Number(tmdbId) || 0));
  const safeSeason = Math.max(1, Math.floor(Number(season) || 1));
  const safeEpisode = Math.max(1, Math.floor(Number(episode) || 1));

  const baseUrl =
    mediaType === 'tv'
      ? `${CINEZO_PLAYER_ORIGIN}/embed/tv/${safeId}/${safeSeason}/${safeEpisode}`
      : `${CINEZO_PLAYER_ORIGIN}/embed/movie/${safeId}`;

  return autoplay ? `${baseUrl}?autoplay=1` : baseUrl;
}
