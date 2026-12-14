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
let historyRequests = 0;
let historyLimited = false;
const paused = (timestamp, progress_ms, is_private_session = false) => Response.json({
  is_playing: false, timestamp, progress_ms, device: { is_private_session },
  item: { name: 'Paused song', type: 'track', artists: [{ name: 'Another artist' }] }
});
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
  if (url === 'https://api.spotify.com/v1/me/player/recently-played?limit=5&before=' + now) {
    historyRequests++;
    if (historyLimited) return new Response(null, { status: 429, headers: { 'Retry-After': '90' } });
    return Response.json({ items: [{
      played_at: new Date(now - 50000).toISOString(),
      track: { name: 'Older song', artists: [{ name: 'Other artist' }] }
    }, { played_at: new Date(now - 5000).toISOString(), track: {
      name: 'Most recent song',
      artists: [{ name: 'Test artist' }],
      duration_ms: 180000,
      album: { images: [{ width: 300, url: 'https://i.scdn.co/image/album' }] }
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


  const [recent, duplicate] = await Promise.all([request(lastPlayedHandler), request(lastPlayedHandler)]);
  assert.equal(historyRequests, 1);
  assert.deepEqual(duplicate.body, recent.body);
  assert.equal(samples, 3, 'Reuse current playback sample when checking history');
  assert.equal(recent.code, 200);
  assert.deepEqual(recent.body, { track: { name: 'Most recent song', artist: 'Test artist' } },
    'History returns the most recent track and text details only');

  now += 10000;
  upstream.push(paused(now - 1000, 45000));
  assert.deepEqual((await request(lastPlayedHandler)).body.track, { name: 'Paused song', artist: 'Another artist' });
  assert.deepEqual((await request()).body, { track: null }, 'Paused metadata stays out of live playback');
  for (const value of [paused(now, 35000), paused(now + 20000, 0), paused(now + 30000, 9000, true)]) {
    now += 10000;
    upstream.push(value);
    assert.deepEqual((await request(lastPlayedHandler)).body, recent.body, 'Ignore older, unstarted or private tracks');
  }

  now += 10000;
  historyLimited = true;
  upstream.push(new Response(null, { status: 204 }));
  const retry = await request(lastPlayedHandler);
  assert.equal(retry.code, 429);
  assert.equal(retry.headers['Retry-After'], '90');
  historyLimited = false;
  now += 89000;
  assert.equal((await request(lastPlayedHandler)).code, 429);
  now += 1000;
  upstream.push(new Response(null, { status: 204 }));
  assert.deepEqual((await request(lastPlayedHandler)).body, recent.body);
} finally {
  Date.now = originalNow;
  globalThis.fetch = originalFetch;
}

console.log('PASS: shared Spotify samples, history order, paused and private playback, and cooldown recovery.');
