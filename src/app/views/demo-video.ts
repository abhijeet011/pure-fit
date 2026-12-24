import { Component, computed, inject, input, signal } from '@angular/core';
import { PlayerService } from '../core/player.service';
import { copyText, shareLink } from '../core/youtube';

/**
 * "Watch" button. It plays the video in the app's one player at the top of the
 * screen (YouTube-playlist style) instead of opening a separate player here.
 * Next to it, "Copy link" copies the video's link (e.g. to download it and add it as your own clip).
 */
@Component({
  selector: 'app-demo',
  host: { style: 'display: contents' },
  template: `
    @if (url()) {
      <span class="demo-row">
        <button type="button" class="watch" [class.small-watch]="size() === 'small'" [class.playing]="isOn()"
                (click)="play()" [attr.aria-pressed]="isOn()">
          <span class="play" aria-hidden="true"></span>{{ isOn() ? 'Playing' : label() }}
        </button>
        <button type="button" class="copy-link" [class.done]="copied()" (click)="copy()"
                [attr.aria-label]="'Copy link to the ' + title() + ' video'">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            @if (copied()) { <path d="M5 12l5 5 9-10" /> }
            @else { <path d="M9 9h10v10H9zM5 15V5h10" /> }
          </svg>
          {{ copied() ? 'Copied' : 'Copy link' }}
        </button>
      </span>
    }
  `,
})
export class DemoVideo {
  private player = inject(PlayerService);

  readonly url = input<string | undefined>();
  readonly title = input('Exercise');
  readonly label = input('Watch demo');
  readonly size = input<'big' | 'small'>('big');

  protected isOn = computed(() => this.player.isCurrent({ title: this.title(), url: this.url() }));
  protected copied = signal(false);
  private timer: ReturnType<typeof setTimeout> | null = null;

  protected play(): void {
    if (this.isOn()) return;
    this.player.playLink({ title: this.title(), url: this.url() });
  }

  protected async copy(): Promise<void> {
    const link = shareLink(this.url());
    if (!link || !(await copyText(link))) return;
    this.copied.set(true);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.copied.set(false), 2000);
  }
}
