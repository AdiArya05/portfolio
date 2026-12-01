import assert from 'node:assert/strict';
import handler from '../api/now-playing.js';
import lastPlayedHandler from '../api/last-played.js';

process.env.SPOTIFY_CLIENT_ID = 'test-client';
process.env.SPOTIFY_CLIENT_SECRET = 'test-secret';
process.env.SPOTIFY_REFRESH_TOKEN = 'test-refresh';

let now = 1800000000000;
const originalNow = Date.now;
const originalFetch = globalThis.fetch;
Date.now = () => now;
let samples = 0;
let playbackStateAttempts = 0;
const upstream = [
  Response.json({
    is_playing: true,
    progress_ms: 12345,
    currently_playing_type: 'track',
    item: {
      id: 'abc',
      name: 'Test song',
      artists: [{ name: 'Test artist' }],
      album: { images: [{ width: 300, url: 'https://i.scdn.co/image/abc' }] },
      duration_ms: 180000
    }
  }),
  new Response(null, { status: 429, headers: { 'Retry-After': '120' } }),
  new Response(null, { status: 204 })
];

globalThis.fetch = async url => {
  if (url === 'https://accounts.spotify.com/api/token') {
    return Response.json({ access_token: 'test-access', expires_in: 3600, scope: 'user-read-playback-state' });
  }
  if (url === 'https://api.spotify.com/v1/me/player') {
    playbackStateAttempts++;
    return new Response(null, { status: 403 });
  }
  if (url === 'https://api.spotify.com/v1/me/player/recently-played?limit=1') {
    return Response.json({ items: [{ track: {
      name: 'Previous song',
      artists: [{ name: 'Previous artist' }],
      duration_ms: 180000,
      album: { images: [
        { width: 640, url: 'https://i.scdn.co/image/large' },
        { width: 300, url: 'https://i.scdn.co/image/album' },
        { width: 128, url: 'https://example.com/album.jpg' },
        { width: 64, url: 'https://i.scdn.co/image/small' }
      ] }
    } }] });
  }
  assert.equal(url, 'https://api.spotify.com/v1/me/player/currently-playing');
  return upstream[samples++];
};

async function request(endpoint = handler) {
  const response = {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; }
  };
  return endpoint({ method: 'GET' }, response);
}

try {
  const [first, second] = await Promise.all([request(), request()]);
  assert.equal(samples, 1, 'Concurrent visitors share a Spotify request');
  assert.equal(first.code, 200);
  assert.equal(first.body.track.observedAt, now);
  assert.equal(first.body.track.progressMs, 12345);
  assert.equal(first.body.track.isPlaying, true);
  assert.equal(first.body.track.url, 'https://open.spotify.com/track/abc');
  assert.deepEqual(first.body, second.body);
  assert.match(first.headers['Cache-Control'], /s-maxage=10$/);

  now += 10000;
  const limited = await request();
  assert.equal(limited.code, 200, 'A rate-limit status can be cached by the site and trigger the recent-track fallback');
  assert.deepEqual(limited.body, { track: null, retryAt: now + 120000 });
  assert.match(limited.headers['Cache-Control'], /s-maxage=120$/);
  now += 119000;
  assert.deepEqual((await request()).body, limited.body);
  assert.equal(samples, 2, 'Honor the full Spotify Retry-After window');

  now += 1000;
  const recovered = await request();
  assert.equal(recovered.code, 200);
  assert.deepEqual(recovered.body, { track: null }, 'Recover automatically when Spotify reports no active track');
  assert.equal(samples, 3);
  assert.equal(playbackStateAttempts, 1, 'An unavailable optional playback endpoint is tried only once');

  const recent = await request(lastPlayedHandler);
  assert.equal(recent.code, 200);
  assert.deepEqual(recent.body, { track: {
    name: 'Previous song', artist: 'Previous artist', artwork: 'https://i.scdn.co/image/album'
  } }, 'Listening history includes safe artwork and display metadata only');
  assert.match(recent.headers['Cache-Control'], /s-maxage=30$/);
} finally {
  Date.now = originalNow;
  globalThis.fetch = originalFetch;
}

console.log('PASS: shared Spotify playback samples, Retry-After cooldown, automatic recovery, and Last Played artwork.');
