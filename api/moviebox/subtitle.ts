import type { IncomingMessage, ServerResponse } from 'node:http';
import { fetchAndConvertSubtitle } from '../../server/movieboxService.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const reqUrl = new URL(req.url || '/', 'http://localhost');
  const subUrl = (reqUrl.searchParams.get('url') || '').trim();

  if (!subUrl) {
    res.statusCode = 400;
    res.end('Missing subtitle URL');
    return;
  }

  try {
    const vtt = await fetchAndConvertSubtitle(subUrl);
    if (!vtt) {
      res.statusCode = 404;
      res.end('Subtitle unavailable');
      return;
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.end(vtt);
  } catch (err) {
    const msg = (err as Error)?.message || 'Invalid subtitle request';
    res.statusCode = msg === 'Unsupported subtitle host' ? 400 : 502;
    res.end(msg);
  }
}
