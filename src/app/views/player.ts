import { Component, DestroyRef, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { PlayItem, PlayerService } from '../core/player.service';
import { ClipStore } from '../core/clip-store.service';
import { clock, copyText, shareLink, thumbnailUrl } from '../core/youtube';

const YT_ORIGIN = 'https://www.youtube-nocookie.com';

/**
 * The app's single video player, pinned to the top of the screen like YouTube.
 * - Plays YouTube demos, or your own saved clip (which also works offline).
 * - Playlist below with Previous / Next, Loop and "play next automatically".
 */
@Component({
  selector: 'app-player',
  templateUrl: './player.html',
})
export class PlayerView {
  protected player = inject(PlayerService);
  protected clips = inject(ClipStore);
  private sanitizer = inject(DomSanitizer);
  private frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');

  /** YouTube's error code when it refuses to play a video here (0 = fine). */
  protected error = signal(0);
  /** You chose to watch the YouTube demo even though you saved your own clip. */
  protected useYouTube = signal(false);
  protected online = signal(navigator.onLine);
  protected clipUrl = signal<string | null>(null);

  protected hasClip = computed(() => {
    const c = this.player.current();
    return !!c && this.clips.keys().has(c.clipKey);
  });
  protected showClip = computed(() => this.hasClip() && !this.useYouTube());

  /** Clean link to the current video (to download it and add it as your own clip). */
  protected shareUrl = computed(() => shareLink(this.player.current()?.url));
  /** Shows "Copied ✓" for a moment after Copy link. */
  protected copied = signal(false);
  private copiedTimer: ReturnType<typeof setTimeout> | null = null;

  protected embedUrl = computed<SafeResourceUrl | null>(() => {
    const c = this.player.current();
    if (!c?.yt) return null;
    const p = new URLSearchParams({
      autoplay: '1', rel: '0', playsinline: '1', enablejsapi: '1', origin: location.origin,
    });
    if (c.yt.start) p.set('start', String(c.yt.start));
    if (c.end) p.set('end', String(c.end));
    // Built only from a checked 11-character video id and numbers, so it is safe.
    return this.sanitizer.bypassSecurityTrustResourceUrl(`${YT_ORIGIN}/embed/${c.yt.id}?${p}`);
  });

  constructor() {
    const onMessage = (e: MessageEvent) => this.onPlayerMessage(e);
    const onOnline = () => this.online.set(navigator.onLine);
    window.addEventListener('message', onMessage);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOnline);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOnline);
    });

    // New video: clear the old error and go back to your own clip if you have one.
    effect(() => {
      this.player.current();
      untracked(() => {
        this.error.set(0);
        this.useYouTube.set(false);
        this.copied.set(false);
      });
    });
    // Load the saved clip for the current video.
    effect(() => {
      const c = this.player.current();
      const has = this.hasClip();
      if (!c || !has) {
        this.clipUrl.set(null);
        return;
      }
      this.clips.url(c.clipKey).then((u) => {
        if (this.player.current() === c) this.clipUrl.set(u);
      });
    });
  }

  protected thumb(it: PlayItem): string {
    return it.yt ? thumbnailUrl(it.yt.id) : '';
  }

  protected segment(it: PlayItem): string {
    if (!it.yt || (!it.yt.start && !it.end)) return '';
    return `${clock(it.yt.start)}–${it.end ? clock(it.end) : 'end'}`;
  }

  protected toggleList(): void {
    this.player.listOpen.update((v) => !v);
  }

  /** Copy the video's link, e.g. to download it and add it back as your own clip. */
  protected async copyLink(): Promise<void> {
    const url = this.shareUrl();
    if (!url) return;
    if (!(await copyText(url))) return;
    this.copied.set(true);
    if (this.copiedTimer) clearTimeout(this.copiedTimer);
    this.copiedTimer = setTimeout(() => this.copied.set(false), 2000);
  }

  // ---------- Your own clips ----------
  protected async addClip(ev: Event): Promise<void> {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const c = this.player.current();
    if (!file || !c) return;
    if (file.size > 200 * 1024 * 1024) {
      this.clips.error.set('That video is over 200 MB. Record a shorter clip (10–20 seconds is plenty).');
      return;
    }
    if (await this.clips.save(c.clipKey, file)) this.useYouTube.set(false);
  }

  protected removeClip(): void {
    const c = this.player.current();
    if (c) this.clips.remove(c.clipKey);
  }

  // ---------- End of a video: loop or go to the next ----------
  protected ended(): void {
    if (this.player.loop()) {
      const c = this.player.current();
      this.command('seekTo', [c?.yt?.start || 0, true]);
      this.command('playVideo', []);
    } else if (this.player.autoNext()) {
      this.player.next();
    }
  }

  /** Ask the YouTube player to report its events to us (start of YouTube's iframe API handshake). */
  protected listen(): void {
    const win = this.frame()?.nativeElement.contentWindow;
    win?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), YT_ORIGIN);
  }

  private command(func: string, args: unknown[]): void {
    const win = this.frame()?.nativeElement.contentWindow;
    win?.postMessage(JSON.stringify({ event: 'command', func, args, id: 1, channel: 'widget' }), YT_ORIGIN);
  }

  private onPlayerMessage(e: MessageEvent): void {
    if (!/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin)) return;
    if (e.source !== this.frame()?.nativeElement.contentWindow) return;
    let data: any;
    try {
      data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
    } catch {
      return;
    }
    if (data?.event === 'onError') this.error.set(Number(data.info) || 1);
    const state = data?.event === 'onStateChange' ? data.info : data?.event === 'infoDelivery' ? data.info?.playerState : undefined;
    if (state === 0) this.ended(); // 0 = the video (or its clip section) finished
  }
}
