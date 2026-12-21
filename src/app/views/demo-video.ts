import { Component, DestroyRef, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { UiService } from '../core/ui.service';

/**
 * "Watch demo" button that plays the YouTube video right here in the app,
 * so you can watch and tick your sets without leaving the page.
 * Only one video plays at a time.
 *
 * If YouTube refuses to play a video here (for example "Error 153" inside the
 * Android app), the player shows a big "Open in YouTube" button instead.
 */
@Component({
  selector: 'app-demo',
  host: { style: 'display: contents' },
  template: `
    @if (canEmbed()) {
      <button type="button" class="watch" [class.small-watch]="size() === 'small'" [class.playing]="isOpen()"
              (click)="toggle()" [attr.aria-expanded]="isOpen()">
        <span class="play" [class.stop]="isOpen()"></span>{{ isOpen() ? 'Close video' : label() }}
      </button>
      @if (isOpen()) {
        <div class="player">
          <div class="frame">
            <iframe #frame [src]="embedUrl()" [title]="title() + ' demo video'"
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen
                    referrerpolicy="strict-origin-when-cross-origin" (load)="listen()"></iframe>
            @if (error()) {
              <div class="player-error">
                <p>This video can't play inside the app (YouTube error {{ error() }}).</p>
                <a class="btn primary" [href]="url()" target="_blank" rel="noopener">Open in YouTube</a>
              </div>
            }
          </div>
          <div class="spread small">
            <span class="muted">{{ title() }}</span>
            <a [href]="url()" target="_blank" rel="noopener" class="muted">Open in YouTube</a>
          </div>
        </div>
      }
    } @else if (safeLink()) {
      <a class="watch" [class.small-watch]="size() === 'small'" [href]="safeLink()" target="_blank" rel="noopener">
        <span class="play"></span>{{ label() }}
      </a>
    }
  `,
})
export class DemoVideo {
  private ui = inject(UiService);
  private sanitizer = inject(DomSanitizer);
  private frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');

  /** YouTube's error code when a video refuses to play here (0 = no error). */
  protected error = signal(0);

  constructor() {
    // The YouTube player reports its state to us with window "message" events.
    const onMessage = (e: MessageEvent) => this.onPlayerMessage(e);
    window.addEventListener('message', onMessage);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('message', onMessage));
  }

  readonly url = input<string | undefined>();
  readonly title = input('Exercise');
  readonly label = input('Watch demo');
  readonly size = input<'big' | 'small'>('big');

  /** YouTube video id and start time, from youtu.be/ID or youtube.com/watch?v=ID links. */
  private video = computed(() => parseYouTube(this.url()));

  protected safeLink = computed(() => {
    const u = this.url();
    return u && u.startsWith('https://') ? u : undefined;
  });

  protected canEmbed = computed(() => !!this.video());

  protected isOpen = computed(() => !!this.url() && this.ui.playing() === this.url());

  protected embedUrl = computed<SafeResourceUrl | null>(() => {
    const v = this.video();
    if (!v) return null;
    const start = v.start ? `&start=${v.start}` : '';
    // Built only from a checked 11-character id, so it is safe to trust.
    return this.sanitizer.bypassSecurityTrustResourceUrl(
      `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0&playsinline=1&enablejsapi=1` +
        `&origin=${encodeURIComponent(location.origin)}${start}`,
    );
  });

  protected toggle(): void {
    this.error.set(0);
    this.ui.playing.set(this.isOpen() ? '' : this.url() || '');
  }

  /** Ask the player to send us its events (this is how YouTube's iframe API starts talking). */
  protected listen(): void {
    const win = this.frame()?.nativeElement.contentWindow;
    win?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), 'https://www.youtube-nocookie.com');
  }

  private onPlayerMessage(e: MessageEvent): void {
    if (!/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin)) return;
    if (e.source !== this.frame()?.nativeElement.contentWindow) return;
    try {
      const data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
      if (data?.event === 'onError') this.error.set(Number(data.info) || 1);
    } catch {
      /* not a player message */
    }
  }
}

export function parseYouTube(url?: string): { id: string; start: number } | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    let id = '';
    if (u.hostname === 'youtu.be') id = u.pathname.slice(1);
    else if (/(^|\.)youtube\.com$/.test(u.hostname)) {
      id = u.searchParams.get('v') || u.pathname.match(/\/(shorts|embed)\/([^/?]+)/)?.[2] || '';
    }
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
    const t = u.searchParams.get('t') || u.searchParams.get('start') || '';
    const m = t.match(/^(?:(\d+)m)?(\d+)s?$/);
    const start = m ? (Number(m[1] || 0) * 60 + Number(m[2])) : 0;
    return { id, start };
  } catch {
    return null;
  }
}
