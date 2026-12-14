import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkMovieBoxAvailability,
  convertSrtToVtt,
  isBrowserPlayableMovieBoxStream,
  matchMovieBoxTitle,
  normalizeMovieBoxResponse,
  prepareBrowserSubtitleTracks,
  resetMovieBoxStateForTests,
  resolveMovieBoxPlayback,
} from '../src/services/moviebox';
import { getEmbedUrl } from '../src/services/streaming';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('existing providers (VidStuck and Vidy) generate expected embed URLs', () => {
  assert.equal(
    getEmbedUrl('vidstuck', 'movie', 19995),
    'https://vidstuck.cc/embed/movie/19995'
  );
  assert.equal(
    getEmbedUrl('vidstuck', 'tv', 1396, 2, 5),
    'https://vidstuck.cc/embed/tv/1396/2/5'
  );

  const vidyMovie = getEmbedUrl('vidy', 'movie', 19995, 1, 1, { progress: 120 });
  assert.ok(vidyMovie.startsWith('https://vidy.st/movie/19995?'));
  assert.ok(vidyMovie.includes('autoplay=true'));
  assert.ok(vidyMovie.includes('progress=120'));

  const vidyTv = getEmbedUrl('vidy', 'tv', 1396, 2, 5);
  assert.ok(vidyTv.startsWith('https://vidy.st/tv/1396/2/5?'));
  assert.ok(vidyTv.includes('nextEpisode=true'));
  assert.ok(vidyTv.includes('episodeSelector=true'));

  assert.equal(getEmbedUrl('moviebox', 'movie', 19995), '');
});

test('MovieBox title matching avoids wrong media type, sequel, and year mismatches', () => {
  const candidates = [
    {
      subject_id: '111',
      title: 'Avatar: The Last Airbender',
      type: 'Series',
      subject_type: 2,
      release_date: '2024-02-22',
    },
    {
      subject_id: '222',
      title: 'Avatar',
      type: 'Movie',
      subject_type: 1,
      release_date: '2009-12-18',
    },
    {
      subject_id: '333',
      title: 'Avatar: The Way of Water',
      type: 'Movie',
      subject_type: 1,
      release_date: '2022-12-16',
    },
  ];

  const matchedMovie = matchMovieBoxTitle(candidates, {
    mediaType: 'movie',
    title: 'Avatar',
    year: 2009,
  });
  assert.equal(matchedMovie?.subject_id, '222');

  const matchedSeries = matchMovieBoxTitle(candidates, {
    mediaType: 'tv',
    title: 'Avatar: The Last Airbender',
    year: 2024,
  });
  assert.equal(matchedSeries?.subject_id, '111');

  const mismatchedYear = matchMovieBoxTitle(
    [
      {
        subject_id: '444',
        title: 'Dune',
        type: 'Movie',
        subject_type: 1,
        release_date: '1984-12-14',
      },
    ],
    { mediaType: 'movie', title: 'Dune', year: 2021 }
  );
  assert.equal(mismatchedYear, null);
});

test('MovieBox normalization filters non-browser-playable DASH/429 streams and normalizes MP4 + subtitles', () => {
  assert.equal(
    isBrowserPlayableMovieBoxStream({
      source: 'Web CDN (https://123moviesfree.club)',
      format: 'MP4',
      quality: '1080p',
      url: 'https://bcdnxw.hakunaymatata.com/resource/abc.mp4',
    }),
    false
  );
  assert.equal(
    isBrowserPlayableMovieBoxStream({
      source: 'Web DASH (https://123moviesfree.club)',
      format: 'DASH',
      quality: '1080p (Adaptive)',
      url: 'https://sbcdnw.hakunaymatata.com/dash/index.mpd',
    }),
    false
  );
  assert.equal(
    isBrowserPlayableMovieBoxStream({
      source: 'Mobile Native CDN',
      format: 'MP4',
      quality: '1080p',
      url: 'https://macdn.aoneroom.com/other/2026/10/10/80da52722ee7de7a4303290af6783424.mp4',
    }),
    false
  );
  assert.equal(
    isBrowserPlayableMovieBoxStream({
      source: 'Mobile Native CDN',
      format: 'MP4',
      quality: '1080p',
      url: 'https://macdn.aoneroom.com/other/stream.mp4',
    }),
    true
  );

  const normalized = normalizeMovieBoxResponse({
    matched: { subject_id: '8906', title: 'Avatar', type: 'Movie' },
    streams: [
      {
        source: 'Web CDN (https://123moviesfree.club)',
        format: 'MP4',
        quality: '1080p',
        url: 'https://bcdnxw.hakunaymatata.com/resource/abc.mp4',
      },
      {
        source: 'Mobile Native CDN',
        format: 'MP4',
        quality: '1080p',
        url: 'https://macdn.aoneroom.com/other/stream.mp4',
      },
    ],
    captions: [
      {
        language: 'English',
        code: 'en',
        url: 'https://cacdn.hakunaymatata.com/subtitle/en.srt',
      },
    ],
  });

  assert.equal(normalized.provider, 'MovieBox');
  assert.equal(normalized.success, true);
  assert.equal(normalized.sources.length, 1);
  assert.equal(normalized.sources[0].format, 'mp4');
  assert.equal(normalized.sources[0].quality, '1080p');
  assert.equal(normalized.sources[0].subtitles[0].language, 'English');
});

test('SRT to VTT conversion and blob track preparation + cleanup work cleanly', async () => {
  const vtt = convertSrtToVtt('1\r\n00:00:01,000 --> 00:00:03,500\r\nHello world\r\n');
  assert.ok(vtt.startsWith('WEBVTT\n\n'));
  assert.ok(vtt.includes('00:00:01.000 --> 00:00:03.500'));

  const mockFetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('missing.srt')) {
      return new Response('Not Found', { status: 404 });
    }
    return new Response('1\n00:00:01,000 --> 00:00:02,000\nLine 1\n', { status: 200 });
  }) as typeof fetch;

  const { tracks, revokeAll } = await prepareBrowserSubtitleTracks(
    [
      {
        language: 'Arabic',
        code: 'ar',
        format: 'srt',
        url: 'https://cacdn.hakunaymatata.com/subtitle/missing.srt',
      },
      {
        language: 'English',
        code: 'en',
        format: 'srt',
        url: 'https://cacdn.hakunaymatata.com/subtitle/en.srt',
      },
    ],
    { baseUrl: '', fetchImpl: mockFetch }
  );

  assert.equal(tracks.length, 1);
  assert.equal(tracks[0].format, 'vtt');
  assert.equal(tracks[0].language, 'English');
  assert.ok(tracks[0].url.startsWith('blob:'));
  revokeAll();
});

test('MovieBox TV episode resolution queries search, episodes, stream, and captions with mocked API', async () => {
  resetMovieBoxStateForTests();
  const seenUrls: string[] = [];

  const mockFetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    seenUrls.push(url);

    if (url.includes('/api/moviebox/resolve')) {
      return new Response('Not Found', { status: 404 });
    }
    if (url.includes('/search?q=Breaking%20Bad')) {
      return jsonResponse({
        results: [
          {
            subject_id: '620798',
            title: 'Breaking Bad',
            type: 'Series',
            subject_type: 2,
            release_date: '2008-01-20',
          },
        ],
      });
    }
    if (url.endsWith('/episodes/620798')) {
      return jsonResponse({
        subject_id: '620798',
        seasons: [
          { season: 1, episode_count: 7 },
          { season: 2, episode_count: 13 },
        ],
      });
    }
    if (url.includes('/api/stream/620798/captions?se=2&ep=5')) {
      return jsonResponse({
        captions: [
          {
            language: 'English',
            code: 'en',
            url: 'https://cacdn.hakunaymatata.com/subtitle/bb_s2e5.srt',
          },
        ],
      });
    }
    if (url.includes('/api/stream/620798?se=2&ep=5')) {
      return jsonResponse({
        streams: [
          {
            source: 'Mobile Native CDN',
            format: 'MP4',
            quality: '1080p',
            url: 'https://macdn.aoneroom.com/bb_s2e5.mp4',
          },
        ],
      });
    }
    return new Response('Not Found', { status: 404 });
  }) as typeof fetch;

  const res = await resolveMovieBoxPlayback(
    {
      tmdbId: 1396,
      mediaType: 'tv',
      title: 'Breaking Bad',
      year: 2008,
      season: 2,
      episode: 5,
    },
    { baseUrl: 'https://mock-moviebox.example', fetchImpl: mockFetch, skipCache: true }
  );

  assert.equal(res.success, true);
  assert.equal(res.sources[0].url, 'https://macdn.aoneroom.com/bb_s2e5.mp4');
  assert.equal(res.sources[0].subtitles[0].code, 'en');
  assert.ok(seenUrls.some((u) => u.includes('/episodes/620798')));
  assert.ok(seenUrls.some((u) => u.includes('/api/stream/620798?se=2&ep=5')));

  // Out-of-range episode check
  const missingEp = await resolveMovieBoxPlayback(
    {
      tmdbId: 1396,
      mediaType: 'tv',
      title: 'Breaking Bad',
      year: 2008,
      season: 2,
      episode: 99,
    },
    { baseUrl: 'https://mock-moviebox.example', fetchImpl: mockFetch, skipCache: true }
  );
  assert.equal(missingEp.success, false);
  assert.ok(missingEp.error?.includes('Season 2 Episode 99'));
});

test('MovieBox resolves via same-origin /api/moviebox/resolve by default and handles unavailability (404/407)', async () => {
  resetMovieBoxStateForTests();

  const sameOriginMock = (async (input: RequestInfo | URL) => {
    const url = String(input);
    assert.ok(url.startsWith('/api/moviebox/resolve?'));
    return jsonResponse({
      provider: 'MovieBox',
      success: true,
      sources: [
        {
          quality: '1080p',
          format: 'mp4',
          url: 'https://macdn.aoneroom.com/other/avatar.mp4',
          subtitles: [],
        },
      ],
    });
  }) as typeof fetch;

  const sameOriginRes = await resolveMovieBoxPlayback(
    { tmdbId: 19995, mediaType: 'movie', title: 'Avatar', year: 2009 },
    { baseUrl: '', fetchImpl: sameOriginMock, skipCache: true }
  );
  assert.equal(sameOriginRes.success, true);
  assert.equal(sameOriginRes.sources[0].url, 'https://macdn.aoneroom.com/other/avatar.mp4');

  const missingBackendFetch = (async () => new Response('Not Found', { status: 404 })) as typeof fetch;
  const missingBackend = await resolveMovieBoxPlayback(
    { tmdbId: 19995, mediaType: 'movie', title: 'Avatar', year: 2009 },
    { baseUrl: '', fetchImpl: missingBackendFetch, skipCache: true }
  );
  assert.equal(missingBackend.success, false);
  assert.equal(missingBackend.unavailable, true);

  const blockedFetch = (async () => jsonResponse({ error: 'Signature invalid' }, 407)) as typeof fetch;
  const blocked = await resolveMovieBoxPlayback(
    { tmdbId: 19995, mediaType: 'movie', title: 'Avatar', year: 2009 },
    { baseUrl: 'https://mock-moviebox.example', fetchImpl: blockedFetch }
  );
  assert.equal(blocked.success, false);
  assert.equal(blocked.unavailable, true);

  // Circuit breaker stays open immediately after upstream block without spamming backend
  const health = await checkMovieBoxAvailability({
    baseUrl: 'https://mock-moviebox.example',
    fetchImpl: blockedFetch,
  });
  assert.equal(health.available, false);
});
