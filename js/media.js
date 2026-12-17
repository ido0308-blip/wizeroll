// Pure helpers for the product page brand video.

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com']);

// Returns the 11-character video id from a YouTube link, or null.
export function youTubeId(link) {
  let url;
  try {
    url = new URL(String(link ?? '').trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  let id = null;
  if (url.hostname === 'youtu.be') {
    id = url.pathname.slice(1).split('/')[0];
  } else if (YOUTUBE_HOSTS.has(url.hostname)) {
    const [first, second] = url.pathname.split('/').filter(Boolean);
    if (first === 'watch') id = url.searchParams.get('v');
    else if (['embed', 'shorts', 'live'].includes(first)) id = second;
  }
  return YOUTUBE_ID.test(id ?? '') ? id : null;
}

// The privacy-enhanced embed address, or null when the link is not a YouTube video.
// No autoplay: when a browser blocks autoplay with sound, YouTube starts muted.
// The visitor presses play inside the player, so the sound is always on.
export function videoEmbedUrl(link) {
  const id = youTubeId(link);
  if (!id) return null;
  return `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1`;
}
