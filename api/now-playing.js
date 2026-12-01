const { getAccessToken, invalidateAccessToken } = require('../lib/spotify-auth');

const sampleLifetime = 10000;
let cachedSample;
let pendingSample;

async function readPlayback(id, secret, refreshToken) {
  const token = await getAccessToken(id, secret, refreshToken);
  const response = await fetch('https://api.spotify.com/v1/me/player/currently-playing', {
    headers: { Authorization: 'Bearer ' + token },
    signal: AbortSignal.timeout(5000)
  });
  if (response.status === 204) return { track: null };
  if (response.status === 429) {
    const retryAfter = Number(response.headers.get('Retry-After'));
    const seconds = Math.max(30, Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 60);
    console.warn('Spotify live playback rate-limited for', seconds, 'seconds');
    return { track: null, retryAt: Date.now() + seconds * 1000 };
  }
  if (response.status === 401) invalidateAccessToken();
  if (!response.ok) throw new Error('Spotify playback unavailable (' + response.status + ')');

  const { is_playing, item, device, progress_ms } = await response.json();
  const url = item?.external_urls?.spotify;
  if (is_playing !== true || device?.is_private_session || item?.type !== 'track' ||
      !item.name || !/^https:\/\/open\.spotify\.com\/track\/[a-zA-Z0-9]+$/.test(url)) {
    return { track: null };
  }
  const artist = (item.artists || []).map(entry => entry.name).filter(Boolean).join(', ');
  const artwork = item.album?.images?.find(image => image.width >= 120)?.url;
  return { track: {
    name: item.name, artist, url,
    artwork: /^https:\/\/i\.scdn\.co\/image\/[a-zA-Z0-9]+$/.test(artwork) ? artwork : null,
    isPlaying: true,
    progressMs: progress_ms,
    durationMs: item.duration_ms,
    observedAt: Date.now()
  } };
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end();
  }
  const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret, SPOTIFY_REFRESH_TOKEN: refreshToken } = process.env;
  if (!id || !secret || !refreshToken) {
    console.warn('Spotify production credentials are incomplete');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ track: null });
  }

  try {
    if (!cachedSample || Date.now() >= cachedSample.expiresAt) {
      pendingSample ??= readPlayback(id, secret, refreshToken).then(body => {
        cachedSample = { body, expiresAt: body.retryAt ?? Date.now() + sampleLifetime };
      }).finally(() => { pendingSample = undefined; });
      await pendingSample;
    }
    const { body, expiresAt } = cachedSample;
    // Cache fresh samples and rate-limit cooldowns at the CDN as well.
    const seconds = Math.max(1, Math.ceil((expiresAt - Date.now()) / 1000));
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=' + seconds);
    return res.status(200).json(body);
  } catch (error) {
    console.warn('Now Playing request failed', error.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({ track: null });
  }
};
