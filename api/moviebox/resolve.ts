import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolveMovieBoxForTmdb } from '../../server/movieboxService.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const reqUrl = new URL(req.url || '/', 'http://localhost');
  const mediaType = reqUrl.searchParams.get('mediaType') === 'tv' ? 'tv' : 'movie';
  const title = (reqUrl.searchParams.get('title') || '').trim();
  const originalTitle = (reqUrl.searchParams.get('originalTitle') || '').trim() || undefined;
  const yearRaw = parseInt(reqUrl.searchParams.get('year') || '', 10);
  const year = Number.isFinite(yearRaw) ? yearRaw : undefined;
  const seasonRaw = parseInt(reqUrl.searchParams.get('season') || '1', 10);
  const episodeRaw = parseInt(reqUrl.searchParams.get('episode') || '1', 10);

  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (!title) {
    res.statusCode = 400;
    res.end(
      JSON.stringify({
        provider: 'MovieBox',
        success: false,
        unavailable: false,
        error: 'Missing required title parameter.',
        sources: [],
      })
    );
    return;
  }

  const result = await resolveMovieBoxForTmdb({
    mediaType,
    title,
    originalTitle,
    year,
    season: Number.isFinite(seasonRaw) ? seasonRaw : 1,
    episode: Number.isFinite(episodeRaw) ? episodeRaw : 1,
  });

  res.statusCode = 200;
  res.end(JSON.stringify(result));
}
