import { Injectable, computed, signal } from '@angular/core';
import { YouTubeRef, parseYouTube } from './youtube';
import { exerciseKey } from './equipment';

/** One video in the playlist. */
export interface PlayItem {
  /** Unique within the playlist. */
  id: string;
  title: string;
  /** Small text under the title, e.g. "Warm-up · 0:10–0:19". */
  note: string;
  url?: string;
  yt: YouTubeRef | null;
  /** Second to stop at (only for warm-up clips that share one long video). */
  end?: number;
  /** Key for your own recorded clip of this exercise. */
  clipKey: string;
  /** Warm-up clips are short, so they loop by default. */
  loop: boolean;
}

export interface PlayInput {
  title: string;
  note?: string;
  url?: string;
  end?: number;
  loop?: boolean;
  clipPrefix?: string;
}

/**
 * The one video player of the app, YouTube-playlist style.
 * Screens hand it a playlist (the workout gives warm-up + exercises);
 * any "Watch" button plays its video here.
 */
@Injectable({ providedIn: 'root' })
export class PlayerService {
  readonly items = signal<PlayItem[]>([]);
  readonly listTitle = signal('');
  readonly index = signal(-1);
  readonly listOpen = signal(false);
  /** Repeat the current video. */
  readonly loop = signal(false);
  /** Start the next video when one ends. */
  readonly autoNext = signal(this.readPref('autoNext', true));

  readonly current = computed(() => this.items()[this.index()] || null);
  readonly open = computed(() => !!this.current());
  readonly hasPrev = computed(() => this.index() > 0);
  readonly hasNext = computed(() => this.index() >= 0 && this.index() < this.items().length - 1);

  /** Make an item from a title and link. */
  static item(p: PlayInput, i = 0): PlayItem {
    const yt = parseYouTube(p.url);
    return {
      id: `${i}:${p.title}:${yt?.id || p.url || ''}:${yt?.start || 0}`,
      title: p.title,
      note: p.note || '',
      url: p.url,
      yt,
      end: p.end,
      clipKey: (p.clipPrefix || '') + exerciseKey(p.title),
      loop: !!p.loop,
    };
  }

  /** Replace the playlist, keeping the current video if it is still in it. */
  setPlaylist(list: PlayInput[], title: string): void {
    const items = list.map((p, i) => PlayerService.item(p, i));
    const cur = this.current();
    this.items.set(items);
    this.listTitle.set(title);
    if (cur) {
      const at = items.findIndex((x) => x.title === cur.title && x.yt?.id === cur.yt?.id && x.yt?.start === cur.yt?.start);
      if (at >= 0) {
        this.index.set(at);
      } else {
        // Keep playing what's on screen: add it to the end of the new list.
        this.items.set([...items, cur]);
        this.index.set(items.length);
      }
    }
  }

  play(i: number): void {
    const it = this.items()[i];
    if (!it) return;
    this.index.set(i);
    this.loop.set(it.loop);
  }

  /** Play the video for a Watch button: find it in the playlist, or play it on its own. */
  playLink(p: PlayInput): void {
    // A Watch button on the page: keep the pinned player small so the page stays usable.
    this.listOpen.set(false);
    const yt = parseYouTube(p.url);
    const at = this.items().findIndex((x) =>
      x.title === p.title && (x.url === p.url || (!!yt && x.yt?.id === yt.id && x.yt?.start === yt.start)));
    if (at >= 0) return this.play(at);
    // Not in the list (e.g. a swap option): add it after the current video.
    const item = PlayerService.item(p, this.items().length);
    const pos = this.index() >= 0 ? this.index() + 1 : this.items().length;
    this.items.update((xs) => [...xs.slice(0, pos), item, ...xs.slice(pos)]);
    this.play(pos);
  }

  isCurrent(p: { title: string; url?: string }): boolean {
    const c = this.current();
    return !!c && c.title === p.title && c.url === p.url;
  }

  next(): void {
    if (this.hasNext()) this.play(this.index() + 1);
  }

  prev(): void {
    if (this.hasPrev()) this.play(this.index() - 1);
  }

  close(): void {
    this.index.set(-1);
    this.listOpen.set(false);
  }

  setAutoNext(on: boolean): void {
    this.autoNext.set(on);
    try { localStorage.setItem('pf-player-autoNext', on ? '1' : '0'); } catch { /* ignore */ }
  }

  private readPref(name: string, fallback: boolean): boolean {
    try {
      const v = localStorage.getItem('pf-player-' + name);
      return v === null ? fallback : v === '1';
    } catch {
      return fallback;
    }
  }
}

/**
 * Warm-up moves in the spreadsheets all point into ONE 50-second video at different
 * seconds. Give each move an end time (where the next move starts) so it plays only its part.
 */
export function withSegmentEnds<T extends { url?: string }>(list: T[]): (T & { end?: number })[] {
  const refs = list.map((x) => parseYouTube(x.url));
  return list.map((x, i) => {
    const r = refs[i];
    if (!r) return x;
    const later = refs.filter((o) => o && o.id === r.id && o.start > r.start).map((o) => o!.start);
    return later.length ? { ...x, end: Math.min(...later) } : x;
  });
}
