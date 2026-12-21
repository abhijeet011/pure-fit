import { Component, computed, inject, input } from '@angular/core';
import { PlayerService } from '../core/player.service';

/**
 * "Watch" button. It plays the video in the app's one player at the top of the
 * screen (YouTube-playlist style) instead of opening a separate player here.
 */
@Component({
  selector: 'app-demo',
  host: { style: 'display: contents' },
  template: `
    @if (url()) {
      <button type="button" class="watch" [class.small-watch]="size() === 'small'" [class.playing]="isOn()"
              (click)="play()" [attr.aria-pressed]="isOn()">
        <span class="play" aria-hidden="true"></span>{{ isOn() ? 'Playing' : label() }}
      </button>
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

  protected play(): void {
    if (this.isOn()) return;
    this.player.playLink({ title: this.title(), url: this.url() });
  }
}
