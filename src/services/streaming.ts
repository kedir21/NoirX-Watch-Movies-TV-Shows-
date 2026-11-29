export const FRAMEXTV_ORIGIN = 'https://framextv.cc';

export function getEmbedUrl(
  tmdbId: number,
  season?: number,
  episode?: number
): string {
  const safeId = Math.max(1, Math.floor(Number(tmdbId) || 0));
  if (season && episode) {
    const safeSeason = Math.max(1, Math.floor(Number(season) || 1));
    const safeEpisode = Math.max(1, Math.floor(Number(episode) || 1));
    return `${FRAMEXTV_ORIGIN}/embed/${safeId}/${safeSeason}/${safeEpisode}`;
  }
  return `${FRAMEXTV_ORIGIN}/embed/${safeId}`;
}
