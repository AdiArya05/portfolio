function spotifyTrackDetails(item) {
  const artist = (item?.artists ?? []).map(entry => entry.name).filter(Boolean).join(', ');
  const cover = item?.album?.images?.findLast(image =>
    image.width >= 120 && /^https:\/\/i\.scdn\.co\/image\/[a-zA-Z0-9]+$/.test(image.url)
  );
  return { name: item?.name, artist, artwork: cover?.url ?? null };
}

module.exports = { spotifyTrackDetails };
