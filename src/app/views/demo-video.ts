import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { UiService } from '../core/ui.service';

/**
 * "Watch demo" button that plays the YouTube video right here in the app,
 * so you can watch and tick your sets without leaving the page.
 * Only one video plays at a time.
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
            <iframe [src]="embedUrl()" [title]="title() + ' demo video'" loading="lazy"
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen
                    referrerpolicy="strict-origin-when-cross-origin"></iframe>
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
      `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0&playsinline=1${start}`,
    );
  });

  protected toggle(): void {
    this.ui.playing.set(this.isOpen() ? '' : this.url() || '');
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
