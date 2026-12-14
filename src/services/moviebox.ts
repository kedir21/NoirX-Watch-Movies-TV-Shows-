import {
  NormalizedProviderResponse,
  NormalizedSubtitle,
  NormalizedVideoSource,
} from '../types';
import { getMovieBoxApiUrl } from './streaming';

export interface MovieBoxSearchCandidate {
  subject_id: string;
  title?: string | null;
  type?: string | null;
  subject_type?: number | null;
  release_date?: string | null;
  imdb_rating?: string | null;
  detail_path?: string | null;
}

export interface MovieBoxSeasonInfo {
  season: number;
  episode_count: number;
}

export interface MovieBoxRawStream {
  source?: string;
  format?: string;
  quality?: string;
  quality_value?: number;
  url?: string;
  headers?: Record<string, string>;
}

export interface MovieBoxRawCaption {
  id?: string;
  language?: string;
  code?: string;
  url?: string;
}

export interface MovieBoxMatchQuery {
  mediaType: 'movie' | 'tv';
  title: string;
  originalTitle?: string;
  year?: number | null;
}

export interface ResolveMovieBoxParams extends MovieBoxMatchQuery {
  tmdbId: number;
  season?: number;
  episode?: number;
}

export interface MovieBoxClientDeps {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  timeoutMs?: number;
  skipCache?: boolean;
  skipCircuitBreaker?: boolean;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const METADATA_CACHE_TTL_MS = 10 * 60 * 1000;
const CIRCUIT_COOLDOWN_MS = 60 * 1000;

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const resolutionCache = new Map<string, CacheEntry<NormalizedProviderResponse>>();
let circuitOpenUntil = 0;
let circuitReason: string | null = null;

export function resetMovieBoxStateForTests() {
  resolutionCache.clear();
  circuitOpenUntil = 0;
  circuitReason = null;
}

export function getMovieBoxCircuitStatus(): { available: boolean; reason: string | null } {
  if (Date.now() < circuitOpenUntil) {
    return { available: false, reason: circuitReason };
  }
  return { available: true, reason: null };
}

function openCircuit(reason: string) {
  circuitOpenUntil = Date.now() + CIRCUIT_COOLDOWN_MS;
  circuitReason = reason;
}

export function normalizeTitleForMatch(input: string | null | undefined): string {
  if (!input) return '';
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractYearFromDate(dateStr?: string | null): number | null {
  if (!dateStr) return null;
  const match = String(dateStr).trim().match(/^(\d{4})/);
  return match ? parseInt(match[1], 10) : null;
}

export function scoreMovieBoxCandidate(
  candidate: MovieBoxSearchCandidate,
  query: MovieBoxMatchQuery
): number {
  const isTv = query.mediaType === 'tv';
  const typeText = (candidate.type || '').toLowerCase();
  const typeMatches =
    candidate.subject_type != null
      ? candidate.subject_type === (isTv ? 2 : 1)
      : isTv
      ? typeText === 'series' || typeText === 'tv'
      : typeText === 'movie';

  if (!typeMatches) {
    return -1000;
  }

  const candNorm = normalizeTitleForMatch(candidate.title);
  if (!candNorm) return -1000;

  const targetVariants = [
    normalizeTitleForMatch(query.title),
    normalizeTitleForMatch(query.originalTitle),
  ].filter(Boolean);

  if (targetVariants.length === 0) return -1000;

  let bestTitleScore = 0;
  for (const target of targetVariants) {
    if (candNorm === target) {
      bestTitleScore = Math.max(bestTitleScore, 100);
      continue;
    }
    const candBase = candNorm.split(':')[0].trim();
    const targetBase = target.split(':')[0].trim();
    if (candBase && targetBase && candBase === targetBase) {
      bestTitleScore = Math.max(bestTitleScore, 75);
      continue;
    }
    if (candNorm.startsWith(`${target} `) || target.startsWith(`${candNorm} `)) {
      bestTitleScore = Math.max(bestTitleScore, 55);
      continue;
    }

    const tWords = new Set(target.split(' '));
    const cWords = new Set(candNorm.split(' '));
    const intersection = [...tWords].filter((w) => cWords.has(w)).length;
    const union = new Set([...tWords, ...cWords]).size;
    if (union > 0) {
      bestTitleScore = Math.max(bestTitleScore, (intersection / union) * 70);
    }
  }

  if (bestTitleScore < 55) {
    return -500;
  }

  const candYear = extractYearFromDate(candidate.release_date);
  let yearScore = 0;
  if (query.year && candYear) {
    const diff = Math.abs(query.year - candYear);
    if (diff === 0) yearScore = 40;
    else if (diff === 1) yearScore = 20;
    else if (diff <= 2) yearScore = -15;
    else return -500;
  }

  return bestTitleScore + yearScore;
}

export function matchMovieBoxTitle(
  candidates: MovieBoxSearchCandidate[],
  query: MovieBoxMatchQuery
): MovieBoxSearchCandidate | null {
  let bestCandidate: MovieBoxSearchCandidate | null = null;
  let bestScore = -1;

  for (const candidate of candidates) {
    if (!candidate.subject_id) continue;
    const score = scoreMovieBoxCandidate(candidate, query);
    if (score > bestScore) {
      bestScore = score;
      bestCandidate = candidate;
    }
  }

  return bestScore >= 60 ? bestCandidate : null;
}

export function isSafeMediaUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isBrowserPlayableMovieBoxStream(stream: MovieBoxRawStream): boolean {
  if (!isSafeMediaUrl(stream.url)) return false;
  const url = String(stream.url);
  const format = (stream.format || '').toLowerCase();
  const source = (stream.source || '').toLowerCase();

  // DASH manifests & signed-cookie URLs fail native browser <video> playback
  if (format === 'dash' || url.includes('.mpd')) return false;

  // Reject known MovieBox anti-bypass dummy placeholder clips
  if (
    url.includes('b164fbfb4347792950bdfbfb563d39d9') ||
    url.includes('80da52722ee7de7a4303290af6783424')
  ) {
    return false;
  }

  // Web CDN URLs on hakunaymatata.com enforce Referer matching third-party domains (HTTP 429 in browser)
  if (source.includes('web cdn') || url.includes('bcdnxw.hakunaymatata.com')) {
    return false;
  }

  // Reject streams explicitly requiring custom Referer/Origin headers unless handled safely
  if (stream.headers && (stream.headers.Referer || stream.headers.Origin)) {
    if (!source.includes('mobile native')) {
      return false;
    }
  }

  return true;
}

export function convertSrtToVtt(srtText: string): string {
  const normalized = srtText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/^\uFEFF/, '').trim();
  if (normalized.startsWith('WEBVTT')) {
    return `${normalized}\n`;
  }
  const converted = normalized.replace(
    /(\d{2}:\d{2}:\d{2}),(\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}),(\d{3})/g,
    '$1.$2 --> $3.$4'
  );
  return `WEBVTT\n\n${converted}\n`;
}

export function normalizeMovieBoxResponse(input: {
  matched?: MovieBoxSearchCandidate | null;
  streams?: MovieBoxRawStream[];
  captions?: MovieBoxRawCaption[];
  error?: string;
  unavailable?: boolean;
}): NormalizedProviderResponse {
  if (input.error && (!input.streams || input.streams.length === 0)) {
    return {
      provider: 'MovieBox',
      success: false,
      unavailable: input.unavailable,
      error: input.error,
      sources: [],
    };
  }

  const playable = (input.streams || []).filter(isBrowserPlayableMovieBoxStream);
  if (playable.length === 0) {
    return {
      provider: 'MovieBox',
      success: false,
      unavailable: true,
      error:
        input.error ||
        'MovieBox returned no browser-playable authorized MP4 streams for this title.',
      sources: [],
    };
  }

  const subtitles: NormalizedSubtitle[] = [];
  const seenSubUrls = new Set<string>();
  for (const cap of input.captions || []) {
    if (!cap.url || !isSafeMediaUrl(cap.url) || seenSubUrls.has(cap.url)) continue;
    seenSubUrls.add(cap.url);
    const lowerUrl = cap.url.toLowerCase();
    subtitles.push({
      language: cap.language || 'English',
      code: cap.code || 'en',
      format: lowerUrl.includes('.vtt') || lowerUrl.includes('/api/moviebox/subtitle') ? 'vtt' : 'srt',
      url: cap.url,
    });
  }

  const sources: NormalizedVideoSource[] = playable.map((st) => ({
    quality: st.quality || (st.quality_value ? `${st.quality_value}p` : '1080p'),
    format: 'mp4',
    url: String(st.url),
    subtitles,
  }));

  return {
    provider: 'MovieBox',
    success: true,
    unavailable: false,
    matched: input.matched
      ? {
          subject_id: String(input.matched.subject_id),
          title: input.matched.title || '',
          release_date: input.matched.release_date,
          type: input.matched.type || undefined,
        }
      : undefined,
    sources,
  };
}

async function fetchJsonWithTimeout<T>(
  url: string,
  fetchImpl: typeof fetch,
  timeoutMs: number,
  externalSignal?: AbortSignal
): Promise<{ status: number; data: T | null }> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeoutId);
      throw new DOMException('Aborted', 'AbortError');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const resp = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!resp.ok) {
      return { status: resp.status, data: null };
    }
    const json = (await resp.json()) as T;
    return { status: resp.status, data: json };
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function checkMovieBoxAvailability(
  deps: MovieBoxClientDeps = {}
): Promise<{ available: boolean; configured: boolean; reason: string }> {
  const baseUrl = (deps.baseUrl ?? getMovieBoxApiUrl()).replace(/\/+$/, '');

  if (!deps.skipCircuitBreaker) {
    const circuit = getMovieBoxCircuitStatus();
    if (!circuit.available) {
      return {
        available: false,
        configured: true,
        reason: circuit.reason || 'MovieBox temporarily unavailable.',
      };
    }
  }

  const fetchImpl = deps.fetchImpl || fetch;
  try {
    const healthEndpoint = baseUrl ? `${baseUrl}/health` : '/api/moviebox/health';
    let health = await fetchJsonWithTimeout<{ available?: boolean; reason?: string }>(
      healthEndpoint,
      fetchImpl,
      deps.timeoutMs ?? 5000,
      deps.signal
    );
    if (health.status === 404 && baseUrl) {
      health = await fetchJsonWithTimeout<{ available?: boolean; reason?: string }>(
        `${baseUrl}/api/moviebox/health`,
        fetchImpl,
        deps.timeoutMs ?? 5000,
        deps.signal
      );
    }
    if (health.status === 200 && health.data) {
      if (health.data.available === false) {
        return {
          available: false,
          configured: true,
          reason: health.data.reason || 'MovieBox upstream is blocked or unavailable.',
        };
      }
      return { available: true, configured: true, reason: 'Connected' };
    }
    if (health.status === 404 && baseUrl) {
      // Raw walterwhite-69/Moviebox-API does not have /health; probe /search lightly
      const searchProbe = await fetchJsonWithTimeout<{ results?: unknown[] }>(
        `${baseUrl}/search?q=avatar&per_page=1`,
        fetchImpl,
        deps.timeoutMs ?? 5000,
        deps.signal
      );
      if (searchProbe.status === 200) {
        return { available: true, configured: true, reason: 'Connected' };
      }
    }
    return {
      available: false,
      configured: true,
      reason: `MovieBox backend returned HTTP ${health.status}.`,
    };
  } catch {
    return {
      available: false,
      configured: true,
      reason: 'MovieBox backend unreachable.',
    };
  }
}

export async function resolveMovieBoxPlayback(
  params: ResolveMovieBoxParams,
  deps: MovieBoxClientDeps = {}
): Promise<NormalizedProviderResponse> {
  const baseUrl = (deps.baseUrl ?? getMovieBoxApiUrl()).replace(/\/+$/, '');

  if (!deps.skipCircuitBreaker) {
    const circuit = getMovieBoxCircuitStatus();
    if (!circuit.available) {
      return {
        provider: 'MovieBox',
        success: false,
        unavailable: true,
        error: circuit.reason || 'MovieBox is temporarily unavailable. Please use VidStuck or Vidy.',
        sources: [],
      };
    }
  }

  const safeSeason = params.mediaType === 'tv' ? Math.max(1, params.season || 1) : 0;
  const safeEpisode = params.mediaType === 'tv' ? Math.max(1, params.episode || 1) : 0;
  const cacheKey = `${baseUrl}:${params.mediaType}:${params.tmdbId}:${safeSeason}:${safeEpisode}`;

  if (!deps.skipCache) {
    const cached = resolutionCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.value;
    }
  }

  const fetchImpl = deps.fetchImpl || fetch;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  try {
    // 1. Prefer hardened adapter endpoint /api/moviebox/resolve when deployed
    const adapterParams = new URLSearchParams({
      mediaType: params.mediaType,
      title: params.title,
      season: String(safeSeason || 1),
      episode: String(safeEpisode || 1),
    });
    if (params.originalTitle) adapterParams.set('originalTitle', params.originalTitle);
    if (params.year) adapterParams.set('year', String(params.year));

    const adapterResp = await fetchJsonWithTimeout<NormalizedProviderResponse>(
      `${baseUrl}/api/moviebox/resolve?${adapterParams.toString()}`,
      fetchImpl,
      timeoutMs,
      deps.signal
    );

    if (adapterResp.status === 200 && adapterResp.data && adapterResp.data.provider === 'MovieBox') {
      const normalized = validateStandardizedResponse(adapterResp.data);
      if (normalized.success && !deps.skipCache) {
        resolutionCache.set(cacheKey, {
          expiresAt: Date.now() + METADATA_CACHE_TTL_MS,
          value: normalized,
        });
      } else if (normalized.unavailable && !deps.skipCircuitBreaker) {
        openCircuit(normalized.error || 'MovieBox unavailable');
      }
      return normalized;
    }

    if ([401, 403, 407, 429, 502, 503].includes(adapterResp.status)) {
      const reason = `MovieBox backend unavailable (HTTP ${adapterResp.status}).`;
      if (!deps.skipCircuitBreaker) openCircuit(reason);
      return {
        provider: 'MovieBox',
        success: false,
        unavailable: true,
        error: reason,
        sources: [],
      };
    }

    // If same-origin /api/moviebox/resolve is unavailable (404), do not fall back to raw SPA HTML routes
    if (!baseUrl && adapterResp.status === 404) {
      return {
        provider: 'MovieBox',
        success: false,
        unavailable: true,
        error: 'MovieBox API endpoint is not active on this server. Try VidStuck or Vidy.',
        sources: [],
      };
    }

    // 2. Fallback compatibility with unmodified walterwhite-69/Moviebox-API endpoints
    const searchUrl = `${baseUrl}/search?q=${encodeURIComponent(params.title)}&page=1&per_page=20`;
    const searchResp = await fetchJsonWithTimeout<{ results?: MovieBoxSearchCandidate[] }>(
      searchUrl,
      fetchImpl,
      timeoutMs,
      deps.signal
    );

    if (searchResp.status !== 200 || !searchResp.data) {
      const blocked = [401, 403, 407, 429, 502, 503].includes(searchResp.status);
      const reason = blocked
        ? `MovieBox upstream blocked or unavailable (HTTP ${searchResp.status}).`
        : `MovieBox search failed (HTTP ${searchResp.status}).`;
      if (blocked && !deps.skipCircuitBreaker) openCircuit(reason);
      return {
        provider: 'MovieBox',
        success: false,
        unavailable: true,
        error: reason,
        sources: [],
      };
    }

    const matched = matchMovieBoxTitle(searchResp.data.results || [], {
      mediaType: params.mediaType,
      title: params.title,
      originalTitle: params.originalTitle,
      year: params.year,
    });

    if (!matched) {
      return {
        provider: 'MovieBox',
        success: false,
        unavailable: false,
        error: `No matching MovieBox title found for "${params.title}".`,
        sources: [],
      };
    }

    if (params.mediaType === 'tv') {
      const epResp = await fetchJsonWithTimeout<{ seasons?: MovieBoxSeasonInfo[] }>(
        `${baseUrl}/episodes/${encodeURIComponent(matched.subject_id)}`,
        fetchImpl,
        timeoutMs,
        deps.signal
      );
      if (epResp.status !== 200 || !epResp.data) {
        return {
          provider: 'MovieBox',
          success: false,
          unavailable: true,
          error: 'Failed to load TV episode metadata from MovieBox.',
          sources: [],
        };
      }
      const seasonInfo = (epResp.data.seasons || []).find(
        (s) => Number(s.season) === safeSeason
      );
      if (!seasonInfo || safeEpisode > Number(seasonInfo.episode_count || 0)) {
        return {
          provider: 'MovieBox',
          success: false,
          unavailable: false,
          error: `Season ${safeSeason} Episode ${safeEpisode} is not available on MovieBox.`,
          sources: [],
        };
      }
    }

    const streamQuery = new URLSearchParams();
    if (params.mediaType === 'tv') {
      streamQuery.set('se', String(safeSeason));
      streamQuery.set('ep', String(safeEpisode));
    }
    if (matched.detail_path) {
      streamQuery.set('detail_path', matched.detail_path);
    }

    const streamQs = streamQuery.toString();
    const streamUrl = `${baseUrl}/api/stream/${encodeURIComponent(matched.subject_id)}${
      streamQs ? `?${streamQs}` : ''
    }`;
    const captionUrl = `${baseUrl}/api/stream/${encodeURIComponent(matched.subject_id)}/captions${
      params.mediaType === 'tv' ? `?se=${safeSeason}&ep=${safeEpisode}` : ''
    }`;

    const [streamResp, captionResp] = await Promise.all([
      fetchJsonWithTimeout<{ streams?: MovieBoxRawStream[] }>(
        streamUrl,
        fetchImpl,
        timeoutMs,
        deps.signal
      ),
      fetchJsonWithTimeout<{ captions?: MovieBoxRawCaption[] }>(
        captionUrl,
        fetchImpl,
        timeoutMs,
        deps.signal
      ).catch(() => ({ status: 500, data: null })),
    ]);

    if (streamResp.status !== 200 || !streamResp.data) {
      const blocked = [401, 403, 407, 429, 502, 503].includes(streamResp.status);
      const reason = `MovieBox stream endpoint unavailable (HTTP ${streamResp.status}).`;
      if (blocked && !deps.skipCircuitBreaker) openCircuit(reason);
      return {
        provider: 'MovieBox',
        success: false,
        unavailable: true,
        error: reason,
        sources: [],
      };
    }

    const normalized = normalizeMovieBoxResponse({
      matched,
      streams: streamResp.data.streams || [],
      captions: captionResp.data?.captions || [],
    });

    if (normalized.success && !deps.skipCache) {
      resolutionCache.set(cacheKey, {
        expiresAt: Date.now() + METADATA_CACHE_TTL_MS,
        value: normalized,
      });
    } else if (normalized.unavailable && !deps.skipCircuitBreaker) {
      openCircuit(normalized.error || 'No playable MovieBox streams available');
    }

    return normalized;
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      return {
        provider: 'MovieBox',
        success: false,
        unavailable: true,
        error: 'MovieBox request timed out.',
        sources: [],
      };
    }
    const reason = 'Unable to reach MovieBox backend service.';
    if (!deps.skipCircuitBreaker) openCircuit(reason);
    return {
      provider: 'MovieBox',
      success: false,
      unavailable: true,
      error: reason,
      sources: [],
    };
  }
}

export function validateStandardizedResponse(
  raw: NormalizedProviderResponse
): NormalizedProviderResponse {
  const validSources: NormalizedVideoSource[] = [];
  for (const src of raw.sources || []) {
    if (!isSafeMediaUrl(src.url)) continue;
    const validSubs = (src.subtitles || []).filter((sub) => isSafeMediaUrl(sub.url));
    validSources.push({
      quality: src.quality || '1080p',
      format: 'mp4',
      url: src.url,
      subtitles: validSubs,
    });
  }
  if (!raw.success || validSources.length === 0) {
    return {
      provider: 'MovieBox',
      success: false,
      unavailable: raw.unavailable ?? true,
      error: raw.error || 'MovieBox returned no valid playable sources.',
      matched: raw.matched,
      sources: [],
    };
  }
  return {
    provider: 'MovieBox',
    success: true,
    unavailable: false,
    matched: raw.matched,
    sources: validSources,
  };
}

export async function prepareBrowserSubtitleTracks(
  subtitles: NormalizedSubtitle[],
  options: {
    baseUrl?: string;
    fetchImpl?: typeof fetch;
    signal?: AbortSignal;
    maxTracks?: number;
  } = {}
): Promise<{ tracks: NormalizedSubtitle[]; revokeAll: () => void }> {
  const fetchImpl = options.fetchImpl || fetch;
  const baseUrl = (options.baseUrl ?? getMovieBoxApiUrl()).replace(/\/+$/, '');
  const createdBlobUrls: string[] = [];
  const tracks: NormalizedSubtitle[] = [];

  const prioritized = [...subtitles].sort((a, b) => {
    const aEn = (a.code || '').toLowerCase() === 'en' ? 0 : 1;
    const bEn = (b.code || '').toLowerCase() === 'en' ? 0 : 1;
    return aEn - bEn;
  });

  for (const sub of prioritized.slice(0, options.maxTracks ?? 12)) {
    if (!isSafeMediaUrl(sub.url)) continue;

    if (sub.format === 'vtt') {
      tracks.push(sub);
      continue;
    }

    // Fetch .srt via backend /api/moviebox/subtitle (or directly) and convert to same-origin blob: VTT
    // so HTML5 <video> does not require crossOrigin="anonymous" on the MP4 CDN.
    const targetUrl = sub.url.startsWith('https://')
      ? `${baseUrl}/api/moviebox/subtitle?url=${encodeURIComponent(sub.url)}`
      : sub.url;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const onAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onAbort, { once: true });

    try {
      let resp = await fetchImpl(targetUrl, { signal: controller.signal });
      if (!resp.ok && targetUrl !== sub.url) {
        resp = await fetchImpl(sub.url, { signal: controller.signal });
      }
      if (!resp.ok) continue;

      const text = await resp.text();
      if (!text.trim()) continue;
      const vttText = convertSrtToVtt(text);

      if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && typeof Blob !== 'undefined') {
        const blobUrl = URL.createObjectURL(new Blob([vttText], { type: 'text/vtt' }));
        createdBlobUrls.push(blobUrl);
        tracks.push({
          language: sub.language,
          code: sub.code || 'en',
          format: 'vtt',
          url: blobUrl,
          isBlob: true,
        });
      } else {
        tracks.push({
          language: sub.language,
          code: sub.code || 'en',
          format: 'vtt',
          url: targetUrl,
        });
      }
    } catch {
      // Skip unavailable/404 subtitle tracks cleanly
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onAbort);
    }
  }

  return {
    tracks,
    revokeAll: () => {
      if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        for (const blobUrl of createdBlobUrls) {
          try {
            URL.revokeObjectURL(blobUrl);
          } catch {
            // ignore
          }
        }
      }
    },
  };
}
