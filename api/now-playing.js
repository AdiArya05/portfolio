const { getPlaybackSample } = require('../lib/spotify-playback');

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
    const { body, expiresAt } = await getPlaybackSample(id, secret, refreshToken);
    // Cache fresh samples and rate-limit cooldowns at the CDN as well.
    const seconds = Math.max(1, Math.ceil((expiresAt - Date.now()) / 1000));
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=' + seconds);
    return res.status(200).json({ track: body.track, ...(body.retryAt && { retryAt: body.retryAt }) });
  } catch (error) {
    console.warn('Now Playing request failed', error.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({ track: null });
  }
};
