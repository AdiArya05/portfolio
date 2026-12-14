const { getAccessToken, hasSpotifyScope, invalidateAccessToken } = require('./spotify-auth');
const { spotifyTrackDetails } = require('./spotify-track');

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

  const { is_playing, item, device, progress_ms, timestamp, currently_playing_type } = await response.json();
  const label = endpoint || '/player';
  if (device?.is_private_session) {
    notePlaybackState(label, 'private session');
    return { track: null };
  }
  // A paused song may not have reached listening history yet. Keep it
  // separate from live playback and ignore queued songs that never started.
  if (is_playing === false && progress_ms > 0 && Number.isFinite(timestamp) &&
      (item?.type ?? currently_playing_type) === 'track' && item?.name && !item.is_local) {
    const { name, artist } = spotifyTrackDetails(item);
    if (artist) return { track: null, paused: { name, artist, timestamp } };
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

async function getPlaybackSample(id, secret, refreshToken) {
  if (!cachedSample || Date.now() >= cachedSample.expiresAt) {
    pendingSample ??= readPlayback(id, secret, refreshToken).then(body => {
      cachedSample = { body, expiresAt: body.retryAt ?? Date.now() + sampleLifetime };
    }).finally(() => { pendingSample = undefined; });
    await pendingSample;
  }
  return cachedSample;
}

module.exports = { getPlaybackSample };
