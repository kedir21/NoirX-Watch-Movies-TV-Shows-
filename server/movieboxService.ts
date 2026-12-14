import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';

export interface MovieBoxCandidate {
  subject_id: string;
  title: string;
  type: 'Movie' | 'Series';
  subject_type: number;
  release_date: string | null;
  imdb_rating: string | null;
  detail_path: string | null;
}

export interface MovieBoxSeasonInfo {
  season: number;
  episode_count: number;
}

export interface MovieBoxSubtitle {
  language: string;
  code: string;
  format: 'srt' | 'vtt';
  url: string;
}

export interface MovieBoxSource {
  quality: string;
  format: 'mp4';
  url: string;
  subtitles: MovieBoxSubtitle[];
}

export interface MovieBoxResolveResult {
  provider: 'MovieBox';
  success: boolean;
  unavailable?: boolean;
  error?: string;
  matched?: {
    subject_id: string;
    title: string;
    release_date?: string | null;
    type?: string;
  };
  sources: MovieBoxSource[];
}

const SECRET_KEY_DEFAULT_B64 = 'NzZpUmwwN3MweFNOOWpxbUVXQXQ3OUVCSlp1bElRSXNWNjRGWnIyTw==';
const SECRET_KEY_ALT_B64 = 'WHFuMm5uTzQxL0w5Mm8xaXVYaFNMSFRiWHZZNFo1Wlo2Mm04bVNMQQ==';
const MODERN_USER_AGENT =
  'com.community.mbox.in/50020130 (Linux; U; Android 14; en_IN; Pixel 8; Build/UD1A.230803.041; Cronet/145.0.7582.0)';
const NATIVE_API_BASE = 'https://api3.aoneroom.com';
const BOOTSTRAP_HOST = 'https://apig.inmoviebox.com';
const BOOTSTRAP_URL = `${BOOTSTRAP_HOST}/wefeed-mobile-bff/tab/ranking-list?tabId=0&categoryType=4516404531735022304&page=1&perPage=1`;

const ALLOWED_SUBTITLE_SUFFIXES = ['.hakunaymatata.com', '.aoneroom.com'];
const UPSTREAM_TIMEOUT_MS = 10_000;
const PROBE_TIMEOUT_MS = 5_000;
const CACHE_TTL_MS = 10 * 60 * 1000;
const CIRCUIT_COOLDOWN_MS = 60 * 1000;

let cachedDeviceId = crypto.randomBytes(16).toString('hex');
let cachedBearerToken: string | null = null;
let circuitOpenUntil = 0;
let circuitReason: string | null = null;

const metadataCache = new Map<string, { expiresAt: number; value: unknown }>();

function cacheGet<T>(key: string): T | null {
  const entry = metadataCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    metadataCache.delete(key);
    return null;
  }
  return entry.value as T;
}

function cacheSet(key: string, value: unknown, ttlMs = CACHE_TTL_MS) {
  if (metadataCache.size > 400) {
    const now = Date.now();
    for (const [k, v] of metadataCache.entries()) {
      if (now > v.expiresAt) metadataCache.delete(k);
    }
    if (metadataCache.size > 400) metadataCache.clear();
  }
  metadataCache.set(key, { expiresAt: Date.now() + ttlMs, value });
}

function openCircuit(reason: string) {
  circuitOpenUntil = Date.now() + CIRCUIT_COOLDOWN_MS;
  circuitReason = reason;
}

export function getHealthStatus() {
  const isOpen = Date.now() < circuitOpenUntil;
  return {
    status: isOpen ? 'degraded' : 'ok',
    provider: 'MovieBox',
    available: !isOpen,
    reason: isOpen ? circuitReason : 'Connected',
  };
}

function decodeBase64Flexible(input: string): Buffer {
  let b64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = (4 - (b64.length % 4)) % 4;
  if (pad) b64 += '='.repeat(pad);
  return Buffer.from(b64, 'base64');
}

function getSecretBytes(useAltKey = false): Buffer {
  const outer = useAltKey ? SECRET_KEY_ALT_B64 : SECRET_KEY_DEFAULT_B64;
  const inner = decodeBase64Flexible(outer).toString('utf8');
  return decodeBase64Flexible(inner);
}

function md5Hex(data: Buffer | string): string {
  return crypto.createHash('md5').update(data).digest('hex');
}

function generateClientInfo(deviceId: string): string {
  return JSON.stringify({
    package_name: 'com.community.mbox.in',
    version_name: '4.0.03.0920.03',
    version_code: 50020130,
    os: 'android',
    os_version: '14',
    device_id: deviceId,
    install_store: 'official',
    gaid: '1b2212c1-dadf-43c3-a0c8-bd6ce48ae22d',
    brand: 'Google',
    model: 'Pixel 8',
    system_language: 'en',
    net: 'NETWORK_WIFI',
    region: 'IN',
    timezone: 'Asia/Calcutta',
    sp_code: '',
  });
}

function buildCanonicalString(
  method: string,
  accept: string,
  contentType: string,
  url: string,
  body: string | null,
  timestamp: number
): string {
  const parsed = new URL(url);
  const path = parsed.pathname || '/';
  let canonicalUrl = path;
  if (parsed.search) {
    const pairs = [...parsed.searchParams.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    if (pairs.length > 0) {
      canonicalUrl = `${path}?${pairs.map(([k, v]) => `${k}=${v}`).join('&')}`;
    }
  }
  const bodyBuf = body !== null ? Buffer.from(body, 'utf8') : null;
  const bodyLength = bodyBuf && bodyBuf.length > 0 ? String(bodyBuf.length) : '';
  const bodyHash = bodyBuf && bodyBuf.length > 0 ? md5Hex(bodyBuf.subarray(0, 102400)) : '';

  return [
    method.toUpperCase(),
    accept,
    contentType,
    bodyLength,
    String(timestamp),
    bodyHash,
    canonicalUrl,
  ].join('\n');
}

function buildAuthHeaders(
  method: string,
  url: string,
  body: string | null = null,
  token: string | null = null,
  useAltKey = false
): Record<string, string> {
  const ts = Date.now();
  const reversedTs = String(ts).split('').reverse().join('');
  const xClientToken = `${ts},${md5Hex(reversedTs)}`;
  const accept = 'application/json';
  const contentType = 'application/json';
  const canonical = buildCanonicalString(method, accept, contentType, url, body, ts);
  const digest = crypto
    .createHmac('md5', getSecretBytes(useAltKey))
    .update(canonical, 'utf8')
    .digest('base64');

  const headers: Record<string, string> = {
    'user-agent': MODERN_USER_AGENT,
    accept,
    'content-type': contentType,
    'x-client-token': xClientToken,
    'x-tr-signature': `${ts}|2|${digest}`,
    'x-client-info': generateClientInfo(cachedDeviceId),
    'x-client-status': '0',
  };
  if (token) {
    headers.authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = UPSTREAM_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function bootstrapToken(force = false): Promise<string> {
  if (cachedBearerToken && !force) return cachedBearerToken;
  if (force) {
    cachedDeviceId = crypto.randomBytes(16).toString('hex');
  }
  const resp = await fetchWithTimeout(BOOTSTRAP_URL, {
    method: 'GET',
    headers: buildAuthHeaders('GET', BOOTSTRAP_URL),
  });
  const xUser = resp.headers.get('x-user');
  if (!resp.ok || !xUser) {
    const reason = `MovieBox bootstrap unavailable (HTTP ${resp.status})`;
    openCircuit(reason);
    throw new Error(reason);
  }
  const parsed = JSON.parse(xUser) as { token?: string };
  if (!parsed.token) {
    const reason = 'MovieBox bootstrap returned an empty token';
    openCircuit(reason);
    throw new Error(reason);
  }
  cachedBearerToken = parsed.token;
  return cachedBearerToken;
}

async function apiRequest<T>(
  method: 'GET' | 'POST',
  path: string,
  bodyDict?: Record<string, unknown>,
  retryAuth = true
): Promise<T> {
  const fullUrl = `${NATIVE_API_BASE}${path}`;
  if (!cachedBearerToken) {
    await bootstrapToken();
  }
  const bodyStr = bodyDict ? JSON.stringify(bodyDict) : null;
  const resp = await fetchWithTimeout(fullUrl, {
    method,
    headers: buildAuthHeaders(method, fullUrl, bodyStr, cachedBearerToken),
    body: bodyStr ?? undefined,
  });

  if ((resp.status === 401 || resp.status === 441) && retryAuth) {
    await bootstrapToken(true);
    return apiRequest<T>(method, path, bodyDict, false);
  }

  if (!resp.ok) {
    const reason = `MovieBox upstream returned HTTP ${resp.status}`;
    if ([403, 407, 429, 502, 503].includes(resp.status)) {
      openCircuit(reason);
    }
    throw new Error(reason);
  }

  return (await resp.json()) as T;
}

function normalizeTitle(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractYear(dateStr?: string | null): number | null {
  if (!dateStr) return null;
  const m = String(dateStr).trim().match(/^(\d{4})/);
  return m ? parseInt(m[1], 10) : null;
}

function scoreCandidate(
  item: MovieBoxCandidate,
  mediaType: 'movie' | 'tv',
  title: string,
  originalTitle?: string,
  year?: number | null
): number {
  const expectedSubjectType = mediaType === 'tv' ? 2 : 1;
  if (item.subject_type !== expectedSubjectType) return -1000;

  const candNorm = normalizeTitle(item.title || '');
  if (!candNorm) return -1000;

  const targets = [normalizeTitle(title), normalizeTitle(originalTitle || '')].filter(Boolean);
  if (targets.length === 0) return -1000;

  let bestTitleScore = 0;
  for (const target of targets) {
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

  if (bestTitleScore < 55) return -500;

  const candYear = extractYear(item.release_date);
  let yearScore = 0;
  if (year && candYear) {
    const diff = Math.abs(year - candYear);
    if (diff === 0) yearScore = 40;
    else if (diff === 1) yearScore = 20;
    else if (diff <= 2) yearScore = -15;
    else return -500;
  }

  return bestTitleScore + yearScore;
}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    return (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80')
    );
  }
  return true;
}

export async function isSafePublicHttpsUrl(
  rawUrl: string,
  allowedSuffixes?: string[]
): Promise<boolean> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host === '127.0.0.1' || host === '::1') return false;

  if (
    allowedSuffixes &&
    !allowedSuffixes.some((suffix) => host.endsWith(suffix) || host === suffix.replace(/^\./, ''))
  ) {
    return false;
  }

  if (net.isIP(host)) {
    return !isPrivateIp(host);
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records || records.length === 0) return false;
    return records.every((rec) => !isPrivateIp(rec.address));
  } catch {
    return false;
  }
}

async function isStreamDirectlyPlayable(url: string): Promise<boolean> {
  if (!(await isSafePublicHttpsUrl(url))) return false;
  if (url.includes('.mpd') || url.includes('bcdnxw.hakunaymatata.com')) return false;
  try {
    const resp = await fetchWithTimeout(
      url,
      {
        method: 'GET',
        headers: { 'user-agent': 'Mozilla/5.0', range: 'bytes=0-1' },
        redirect: 'follow',
      },
      PROBE_TIMEOUT_MS
    );
    if (resp.status === 200 || resp.status === 206) {
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      return ct.includes('video/') || ct.includes('octet-stream') || ct === '';
    }
    return false;
  } catch {
    return false;
  }
}

export function convertSrtToVtt(srtText: string): string {
  const cleaned = srtText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/^\uFEFF/, '').trim();
  if (cleaned.startsWith('WEBVTT')) return `${cleaned}\n`;
  const converted = cleaned.replace(
    /(\d{2}:\d{2}:\d{2}),(\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}),(\d{3})/g,
    '$1.$2 --> $3.$4'
  );
  return `WEBVTT\n\n${converted}\n`;
}

export async function fetchAndConvertSubtitle(rawUrl: string): Promise<string | null> {
  if (!(await isSafePublicHttpsUrl(rawUrl, ALLOWED_SUBTITLE_SUFFIXES))) {
    throw new Error('Unsupported subtitle host');
  }
  const resp = await fetchWithTimeout(
    rawUrl,
    {
      method: 'GET',
      headers: { 'user-agent': 'Mozilla/5.0' },
      redirect: 'error',
    },
    UPSTREAM_TIMEOUT_MS
  );
  if (!resp.ok) return null;
  const text = await resp.text();
  if (!text.trim()) return null;
  return convertSrtToVtt(text);
}

export async function searchMovieBox(query: string, page = 1, perPage = 20): Promise<MovieBoxCandidate[]> {
  const key = `search:${query.toLowerCase()}:${page}:${perPage}`;
  const cached = cacheGet<MovieBoxCandidate[]>(key);
  if (cached) return cached;

  const res = await apiRequest<{
    data?: {
      items?: Array<Record<string, unknown>>;
      list?: Array<Record<string, unknown>>;
    };
  }>('POST', '/wefeed-mobile-bff/subject-api/search', {
    keyword: query,
    page,
    perPage,
  });

  const rawItems = res.data?.items || res.data?.list || [];
  const results: MovieBoxCandidate[] = rawItems.map((entry) => {
    const sub = (entry.subject as Record<string, unknown>) || entry;
    const subjectType = Number(sub.subjectType || 1);
    return {
      subject_id: String(sub.subjectId || ''),
      title: String(sub.title || ''),
      type: subjectType === 2 ? 'Series' : 'Movie',
      subject_type: subjectType,
      release_date: sub.releaseDate ? String(sub.releaseDate) : null,
      imdb_rating: sub.imdbRatingValue ? String(sub.imdbRatingValue) : null,
      detail_path: sub.detailPath ? String(sub.detailPath) : null,
    };
  });

  cacheSet(key, results);
  return results;
}

export async function getMovieBoxEpisodes(subjectId: string): Promise<MovieBoxSeasonInfo[]> {
  const key = `episodes:${subjectId}`;
  const cached = cacheGet<MovieBoxSeasonInfo[]>(key);
  if (cached) return cached;

  const res = await apiRequest<{
    data?: { seasons?: Array<{ se?: number; maxEp?: number }> };
  }>('GET', `/wefeed-mobile-bff/subject-api/season-info?subjectId=${encodeURIComponent(subjectId)}`);

  const seasons: MovieBoxSeasonInfo[] = (res.data?.seasons || []).map((s) => ({
    season: Number(s.se || 1),
    episode_count: Number(s.maxEp || 1),
  }));

  cacheSet(key, seasons);
  return seasons;
}

function parseBestQualityLabel(rawRes: unknown): string {
  const resStr = String(rawRes || '');
  for (const q of [2160, 1440, 1080, 720, 480, 360, 240]) {
    if (resStr.includes(String(q))) return `${q}p`;
  }
  return resStr || '1080p';
}

export async function resolveMovieBoxForTmdb(params: {
  mediaType: 'movie' | 'tv';
  title: string;
  originalTitle?: string;
  year?: number | null;
  season?: number;
  episode?: number;
}): Promise<MovieBoxResolveResult> {
  const health = getHealthStatus();
  if (!health.available) {
    return {
      provider: 'MovieBox',
      success: false,
      unavailable: true,
      error: health.reason || 'MovieBox is temporarily unavailable.',
      sources: [],
    };
  }

  const se = params.mediaType === 'tv' ? Math.max(1, params.season || 1) : 0;
  const ep = params.mediaType === 'tv' ? Math.max(1, params.episode || 1) : 0;
  const resolveCacheKey = `resolve:${params.mediaType}:${params.title.toLowerCase()}:${params.year || ''}:${se}:${ep}`;
  const cachedResolve = cacheGet<MovieBoxResolveResult>(resolveCacheKey);
  if (cachedResolve) return cachedResolve;

  try {
    const candidates = await searchMovieBox(params.title, 1, 20);
    let bestCandidate: MovieBoxCandidate | null = null;
    let bestScore = -1;

    for (const candidate of candidates) {
      if (!candidate.subject_id) continue;
      const score = scoreCandidate(
        candidate,
        params.mediaType,
        params.title,
        params.originalTitle,
        params.year
      );
      if (score > bestScore) {
        bestScore = score;
        bestCandidate = candidate;
      }
    }

    if (!bestCandidate || bestScore < 60) {
      return {
        provider: 'MovieBox',
        success: false,
        unavailable: false,
        error: `No matching MovieBox title found for "${params.title}".`,
        sources: [],
      };
    }

    if (params.mediaType === 'tv') {
      const seasons = await getMovieBoxEpisodes(bestCandidate.subject_id);
      const seasonInfo = seasons.find((s) => s.season === se);
      if (!seasonInfo || ep > seasonInfo.episode_count) {
        return {
          provider: 'MovieBox',
          success: false,
          unavailable: false,
          error: `Season ${se} Episode ${ep} is not available on MovieBox.`,
          sources: [],
        };
      }
    }

    const playRes = await apiRequest<{
      data?: {
        streams?: Array<{
          id?: string;
          url?: string;
          resolutions?: string;
          format?: string;
          size?: string | number;
          duration?: number;
        }>;
      };
    }>(
      'GET',
      `/wefeed-mobile-bff/subject-api/play-info?subjectId=${encodeURIComponent(
        bestCandidate.subject_id
      )}&se=${se}&ep=${ep}`
    );

    const rawStreams = playRes.data?.streams || [];
    const primaryStreamId = rawStreams[0]?.id ? String(rawStreams[0].id) : null;

    const PLACEHOLDER_HASHES = [
      'b164fbfb4347792950bdfbfb563d39d9',
      '80da52722ee7de7a4303290af6783424',
    ];

    const playableUrls: Array<{ quality: string; url: string }> = [];
    const seenUrls = new Set<string>();
    let sawBlockedPlaceholder = false;

    for (const st of rawStreams) {
      const url = st.url ? String(st.url) : '';
      if (!url || seenUrls.has(url)) continue;
      seenUrls.add(url);

      const durationSec = Number(st.duration || 0);
      const sizeBytes = Number(st.size || 0);
      const isPlaceholderClip =
        PLACEHOLDER_HASHES.some((hash) => url.includes(hash)) ||
        (durationSec > 0 && durationSec <= 60) ||
        (sizeBytes > 0 && sizeBytes < 2 * 1024 * 1024);

      if (isPlaceholderClip) {
        sawBlockedPlaceholder = true;
        continue;
      }

      if (await isStreamDirectlyPlayable(url)) {
        playableUrls.push({
          quality: parseBestQualityLabel(st.resolutions),
          url,
        });
      }
    }

    if (playableUrls.length === 0) {
      const reason = sawBlockedPlaceholder
        ? 'MovieBox upstream is blocking third-party playback (returned placeholder clip). Please switch to VidStuck or Vidy.'
        : 'MovieBox returned no browser-playable authorized streams for this title.';
      openCircuit(reason);
      return {
        provider: 'MovieBox',
        success: false,
        unavailable: true,
        error: reason,
        sources: [],
      };
    }

    const subtitles: MovieBoxSubtitle[] = [];
    const seenSubs = new Set<string>();
    const addSubList = async (items: Array<Record<string, unknown>>) => {
      for (const item of items) {
        const subUrl = item.url ? String(item.url) : '';
        if (!subUrl || seenSubs.has(subUrl)) continue;
        if (!(await isSafePublicHttpsUrl(subUrl, ALLOWED_SUBTITLE_SUFFIXES))) continue;
        seenSubs.add(subUrl);
        subtitles.push({
          language: String(item.lanName || item.language || 'English'),
          code: String(item.lan || 'en'),
          format: 'srt',
          url: subUrl,
        });
      }
    };

    try {
      if (primaryStreamId) {
        const cap1 = await apiRequest<{ data?: unknown }>(
          'GET',
          `/wefeed-mobile-bff/subject-api/get-stream-captions?subjectId=${encodeURIComponent(
            bestCandidate.subject_id
          )}&streamId=${encodeURIComponent(primaryStreamId)}`
        );
        const list1 = Array.isArray(cap1.data)
          ? cap1.data
          : ((cap1.data as Record<string, unknown>)?.extCaptions as Array<Record<string, unknown>>) ||
            ((cap1.data as Record<string, unknown>)?.captions as Array<Record<string, unknown>>) ||
            [];
        await addSubList(list1);
      }
      const cap2 = await apiRequest<{ data?: unknown }>(
        'GET',
        `/wefeed-mobile-bff/subject-api/get-ext-captions?subjectId=${encodeURIComponent(
          bestCandidate.subject_id
        )}&resourceId=${encodeURIComponent(primaryStreamId || '0')}&episode=${ep}`
      );
      const list2 = Array.isArray(cap2.data)
        ? cap2.data
        : ((cap2.data as Record<string, unknown>)?.extCaptions as Array<Record<string, unknown>>) ||
          ((cap2.data as Record<string, unknown>)?.captions as Array<Record<string, unknown>>) ||
          [];
      await addSubList(list2);
    } catch {
      // Subtitles are optional; video playback proceeds even if captions lookup fails
    }

    const result: MovieBoxResolveResult = {
      provider: 'MovieBox',
      success: true,
      unavailable: false,
      matched: {
        subject_id: bestCandidate.subject_id,
        title: bestCandidate.title,
        release_date: bestCandidate.release_date,
        type: bestCandidate.type,
      },
      sources: playableUrls.map((s) => ({
        quality: s.quality,
        format: 'mp4',
        url: s.url,
        subtitles: subtitles.slice(0, 25),
      })),
    };

    cacheSet(resolveCacheKey, result);
    return result;
  } catch (err) {
    return {
      provider: 'MovieBox',
      success: false,
      unavailable: true,
      error: (err as Error)?.message || 'MovieBox upstream unavailable.',
      sources: [],
    };
  }
}
