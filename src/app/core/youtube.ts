/** A YouTube video id plus the second it should start at. */
export interface YouTubeRef {
  id: string;
  start: number;
}

/** Reads youtu.be/ID or youtube.com/watch?v=ID links (with an optional t= start time). */
export function parseYouTube(url?: string): YouTubeRef | null {
  if (!url) return null;
  try {
    // The spreadsheets store "&" in links as "&amp;", which hides the t= start time.
    const u = new URL(url.replace(/&amp;/g, '&'));
    let id = '';
    if (u.hostname === 'youtu.be') id = u.pathname.slice(1);
    else if (/(^|\.)youtube\.com$/.test(u.hostname)) {
      id = u.searchParams.get('v') || u.pathname.match(/\/(shorts|embed)\/([^/?]+)/)?.[2] || '';
    }
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
    const t = u.searchParams.get('t') || u.searchParams.get('start') || '';
    const m = t.match(/^(?:(\d+)m)?(\d+)s?$/);
    const start = m ? Number(m[1] || 0) * 60 + Number(m[2]) : 0;
    return { id, start };
  } catch {
    return null;
  }
}

/** Small preview picture YouTube serves for every video. */
export function thumbnailUrl(id: string): string {
  return `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
}

/** "0:19" style time. */
export function clock(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
}

/** A clean link to share or download: youtu.be/ID?t=… for YouTube, else the link as given. */
export function shareLink(url?: string): string {
  if (!url) return '';
  const yt = parseYouTube(url);
  if (yt) return `https://youtu.be/${yt.id}${yt.start ? `?t=${yt.start}` : ''}`;
  return url.replace(/&amp;/g, '&');
}

/** Copy text to the clipboard. If the clipboard is blocked, show it so it can be copied by hand. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    window.prompt('Copy this link:', text);
    return false;
  }
}
