import test from 'node:test';
import assert from 'node:assert/strict';
import { getEmbedUrl, VIDEO_SOURCES } from '../src/services/streaming';

test('BingeAPI is the default source and VidStuck is the backup source', () => {
  assert.deepEqual(
    VIDEO_SOURCES.map((s) => s.id),
    ['bingeapi', 'vidstuck']
  );

  assert.equal(
    getEmbedUrl('bingeapi', 'movie', 19995),
    'https://bingeapi.st/embed/movie/19995'
  );
  assert.equal(
    getEmbedUrl('bingeapi', 'tv', 1396, 2, 5),
    'https://bingeapi.st/embed/tv/1396/2/5'
  );

  assert.equal(
    getEmbedUrl('vidstuck', 'movie', 19995),
    'https://vidstuck.cc/embed/movie/19995'
  );
  assert.equal(
    getEmbedUrl('vidstuck', 'tv', 1396, 2, 5),
    'https://vidstuck.cc/embed/tv/1396/2/5'
  );
});

test('season and episode values default safely to 1', () => {
  assert.equal(
    getEmbedUrl('bingeapi', 'tv', 1396, 0, -2),
    'https://bingeapi.st/embed/tv/1396/1/1'
  );
  assert.equal(
    getEmbedUrl('vidstuck', 'tv', 1396, undefined, undefined),
    'https://vidstuck.cc/embed/tv/1396/1/1'
  );
});
