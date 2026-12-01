const { getAccessToken, hasSpotifyScope, invalidateAccessToken } = require('../lib/spotify-auth');
const { spotifyTrackDetails } = require('../lib/spotify-track');

const sampleLifetime = 10000;
let cachedSample;
let pendingSample;

let playbackStateDenied = false;
let lastReportedState;

function notePlaybackState(endpoint, state) {
  const message = endpoint + ' ' + state;
  if (message === lastReportedState) return;
  lastReportedState = message;
  console.info('Spotify playback state:', message);
}

function playbackRequest(endpoint, token) {
  return fetch('https://api.spotify.com/v1/me/player' + endpoint, {
    headers: { Authorization: 'Bearer ' + token },
    signal: AbortSignal.timeout(5000)
  });
}

async function readPlayback(id, secret, refreshToken) {
  const token = await getAccessToken(id, secret, refreshToken);
  let endpoint = hasSpotifyScope('user-read-playback-state') && !playbackStateDenied ? '' : '/currently-playing';
  let response = await playbackRequest(endpoint, token);
  if (endpoint === '' && response.status === 403) {
    playbackStateDenied = true;
    endpoint = '/currently-playing';
    response = await playbackRequest(endpoint, token);
  }
  if (response.status === 204) {
    notePlaybackState(endpoint || '/player', 'no active playback (204)');
    return { track: null };
  }
  if (response.status === 429) {
    const retryAfter = Number(response.headers.get('Retry-After'));
    const seconds = Math.max(30, Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 60);
    console.warn('Spotify live playback rate-limited for', seconds, 'seconds');
    return { track: null, retryAt: Date.now() + seconds * 1000 };
  }
  if (response.status === 401) invalidateAccessToken();
  if (!response.ok) throw new Error('Spotify playback unavailable (' + response.status + ')');

  const { is_playing, item, device, progress_ms, currently_playing_type } = await response.json();
  const label = endpoint || '/player';
  if (device?.is_private_session) {
    notePlaybackState(label, 'private session');
    return { track: null };
  }
  if (is_playing !== true || !item?.name || (item.type ?? currently_playing_type) !== 'track') {
    notePlaybackState(label, is_playing !== true ? 'paused or inactive'
      : !item?.name ? 'active with no track metadata' : 'active non-track media');
    return { track: null };
  }
  const spotifyUrl = item.external_urls?.spotify;
  const url = /^https:\/\/open\.spotify\.com\/track\/[a-zA-Z0-9]+$/.test(spotifyUrl)
    ? spotifyUrl : /^[a-zA-Z0-9]+$/.test(item.id ?? '') ? 'https://open.spotify.com/track/' + item.id : null;
  notePlaybackState(label, 'active track');
  return { track: {
    ...spotifyTrackDetails(item),
    url,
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
