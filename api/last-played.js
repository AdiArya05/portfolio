const { getAccessToken, invalidateAccessToken } = require('../lib/spotify-auth');
const { getPlaybackSample } = require('../lib/spotify-playback');

let pending;
let cached;

async function latestTrack(id, secret, refreshToken) {
  const token = await getAccessToken(id, secret, refreshToken);
  const [response, sample] = await Promise.all([
    fetch('https://api.spotify.com/v1/me/player/recently-played?limit=5&before=' + Date.now(), {
      headers: { Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(5000)
    }),
    // History still works if live playback is temporarily unavailable.
    getPlaybackSample(id, secret, refreshToken).catch(() => null)
  ]);
  if (response.status === 401) invalidateAccessToken();
  if (response.status === 429) {
    const seconds = Math.max(30, Number(response.headers.get('Retry-After')) || 60);
    return { status: 429, track: null, expiresAt: Date.now() + seconds * 1000 };
  }
  if (!response.ok) return { status: response.status === 403 ? 403 : 503, track: null };

  const { items } = await response.json();
  let latest = sample?.body.paused;
  for (const { track, played_at } of items ?? []) {
    const timestamp = Date.parse(played_at);
    if (!track?.name || !Number.isFinite(timestamp) || timestamp <= (latest?.timestamp ?? 0)) continue;
    const artist = track.artists?.map(entry => entry.name).filter(Boolean).join(', ');
    if (artist) latest = { name: track.name, artist, timestamp };
  }
  return {
    status: 200,
    track: latest ? { name: latest.name, artist: latest.artist } : null,
    expiresAt: Date.now() + 10000
  };
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end();
  }
  const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret, SPOTIFY_REFRESH_TOKEN: refreshToken } = process.env;
  res.setHeader('Cache-Control', 'no-store');
  if (!id || !secret || !refreshToken) return res.status(503).json({ track: null });

  try {
    if (!cached || Date.now() >= cached.expiresAt) {
      pending ??= latestTrack(id, secret, refreshToken).finally(() => { pending = undefined; });
      cached = await pending;
    }
    const { status, expiresAt, track } = cached;
    if (expiresAt) {
      const seconds = Math.max(1, Math.ceil((expiresAt - Date.now()) / 1000));
      if (status === 429) res.setHeader('Retry-After', String(seconds));
      else res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=' + seconds);
    } else {
      cached = undefined;
    }
    return res.status(status).json({ track });
  } catch (error) {
    console.warn('Last Played request failed', error.message);
    return res.status(503).json({ track: null });
  }
};
