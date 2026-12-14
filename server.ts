import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  fetchAndConvertSubtitle,
  getHealthStatus,
  getMovieBoxEpisodes,
  resolveMovieBoxForTmdb,
  searchMovieBox,
} from './server/movieboxService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.get('/api/moviebox/health', (_req, res) => {
    res.json(getHealthStatus());
  });

  app.get('/api/moviebox/resolve', async (req, res) => {
    const mediaType = req.query.mediaType === 'tv' ? 'tv' : 'movie';
    const title = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    const originalTitle =
      typeof req.query.originalTitle === 'string' ? req.query.originalTitle.trim() : undefined;
    const yearRaw = typeof req.query.year === 'string' ? parseInt(req.query.year, 10) : NaN;
    const year = Number.isFinite(yearRaw) ? yearRaw : undefined;
    const seasonRaw = typeof req.query.season === 'string' ? parseInt(req.query.season, 10) : 1;
    const episodeRaw = typeof req.query.episode === 'string' ? parseInt(req.query.episode, 10) : 1;

    if (!title) {
      res.status(400).json({
        provider: 'MovieBox',
        success: false,
        unavailable: false,
        error: 'Missing required title parameter.',
        sources: [],
      });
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
    res.json(result);
  });

  app.get('/api/moviebox/subtitle', async (req, res) => {
    const url = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!url) {
      res.status(400).send('Missing subtitle URL');
      return;
    }
    try {
      const vtt = await fetchAndConvertSubtitle(url);
      if (!vtt) {
        res.status(404).send('Subtitle unavailable');
        return;
      }
      res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(vtt);
    } catch (err) {
      const msg = (err as Error)?.message || 'Invalid subtitle request';
      res.status(msg === 'Unsupported subtitle host' ? 400 : 502).send(msg);
    }
  });

  app.get('/api/moviebox/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q) {
      res.status(400).json({ error: 'Missing query parameter q' });
      return;
    }
    try {
      const results = await searchMovieBox(q);
      res.json({ query: q, results });
    } catch (err) {
      res.status(502).json({ error: (err as Error)?.message || 'MovieBox search failed' });
    }
  });

  app.get('/api/moviebox/episodes/:subjectId', async (req, res) => {
    try {
      const seasons = await getMovieBoxEpisodes(req.params.subjectId);
      res.json({ subject_id: req.params.subjectId, seasons });
    } catch (err) {
      res.status(502).json({ error: (err as Error)?.message || 'MovieBox episodes failed' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
