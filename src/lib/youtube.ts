const VIDEO_ID = /^[a-zA-Z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com']);
const EMBED_HOSTS = new Set(['youtube-nocookie.com', 'www.youtube-nocookie.com']);

export const DEFAULT_FEATURED_VIDEO = {
  id: 'HHL75bBPtGc',
  title: 'This Will END the FREE KIT Epidemic!',
  channel: 'JFritts Games',
} as const;

export function resolveFeaturedVideoId(candidate: string | null | undefined): string | null {
  return parseYouTubeVideoId(candidate?.trim() ? candidate : DEFAULT_FEATURED_VIDEO.id);
}

/** Accept only a video ID or an official HTTPS YouTube video address. */
export function parseYouTubeVideoId(candidate: string | null | undefined): string | null {
  const value = candidate?.trim();
  if (!value || value.length > 2048 || /[\u0000-\u001f\u007f]/.test(value)) return null;
  if (VIDEO_ID.test(value)) return value;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    let id: string | undefined | null;
    if (url.hostname === 'youtu.be') {
      id = url.pathname.match(/^\/([^/]+)\/?$/)?.[1];
    } else if (YOUTUBE_HOSTS.has(url.hostname)) {
      if (url.pathname === '/watch') {
        if (url.searchParams.getAll('v').length !== 1) return null;
        id = url.searchParams.get('v');
      } else id = url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)\/?$/)?.[1];
    } else if (EMBED_HOSTS.has(url.hostname)) {
      id = url.pathname.match(/^\/embed\/([^/]+)\/?$/)?.[1];
    }
    return id && VIDEO_ID.test(id) ? id : null;
  } catch {
    return null;
  }
}
