import { Injectable, computed, signal } from '@angular/core';

export type View = 'today' | 'workout' | 'plan' | 'progress' | 'guide' | 'setup';

/** Which screen shows, the open session, the rest timer and the playing video. */
@Injectable({ providedIn: 'root' })
export class UiService {
  readonly view = signal<View>('today');
  /** Session key open in the Workout screen. */
  readonly openKey = signal('');
  /** Screen to return to from Workout. */
  readonly backTo = signal<View>('today');
  /** URL of the demo video playing now ('' = none). */
  readonly playing = signal('');

  // ---- Rest timer ----
  readonly restTotal = signal(0);
  readonly restLabel = signal('');
  private readonly restEnd = signal(0);
  private readonly now = signal(Date.now());
  readonly restFinished = signal(false);
  readonly restActive = computed(() => this.restEnd() > 0 || this.restFinished());
  readonly restLeft = computed(() => Math.max(0, Math.ceil((this.restEnd() - this.now()) / 1000)));
  readonly restFraction = computed(() => {
    const t = this.restTotal();
    return t ? Math.min(1, this.restLeft() / t) : 0;
  });

  private tick: ReturnType<typeof setInterval> | null = null;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;
  private audio: AudioContext | null = null;

  go(view: View): void {
    if (view !== this.view()) this.playing.set('');
    this.view.set(view);
    window.scrollTo({ top: 0 });
  }

  openWorkout(key: string): void {
    const from = this.view();
    if (from !== 'workout') this.backTo.set(from);
    if (key !== this.openKey()) this.playing.set('');
    this.openKey.set(key);
    this.go('workout');
  }

  startRest(seconds: number, label = ''): void {
    if (seconds <= 0) return;
    this.unlockAudio();
    this.clearHide();
    this.restFinished.set(false);
    this.restLabel.set(label);
    this.restTotal.set(seconds);
    this.now.set(Date.now());
    this.restEnd.set(Date.now() + seconds * 1000);
    if (!this.tick) this.tick = setInterval(() => this.onTick(), 250);
  }

  addRest(seconds: number): void {
    if (this.restFinished()) {
      this.startRest(seconds, this.restLabel());
      return;
    }
    if (!this.restEnd()) return;
    this.restEnd.update((e) => e + seconds * 1000);
    this.restTotal.update((t) => t + seconds);
  }

  stopRest(): void {
    if (this.tick) clearInterval(this.tick);
    this.tick = null;
    this.clearHide();
    this.restEnd.set(0);
    this.restFinished.set(false);
  }

  private onTick(): void {
    this.now.set(Date.now());
    if (this.restEnd() && this.restLeft() === 0) {
      if (this.tick) clearInterval(this.tick);
      this.tick = null;
      this.restEnd.set(0);
      this.restFinished.set(true);
      this.alarm();
      this.hideTimer = setTimeout(() => this.restFinished.set(false), 5000);
    }
  }

  private clearHide(): void {
    if (this.hideTimer) clearTimeout(this.hideTimer);
    this.hideTimer = null;
  }

  /** Create the audio context during a tap so browsers allow it to beep later. */
  private unlockAudio(): void {
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!this.audio && Ctx) this.audio = new Ctx();
      if (this.audio?.state === 'suspended') void this.audio.resume();
    } catch {
      this.audio = null;
    }
  }

  private alarm(): void {
    try {
      const ctx = this.audio;
      if (ctx) {
        const t0 = ctx.currentTime + 0.05;
        for (let i = 0; i < 3; i++) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = 880;
          const t = t0 + i * 0.35;
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.exponentialRampToValueAtTime(0.4, t + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
          osc.connect(gain).connect(ctx.destination);
          osc.start(t);
          osc.stop(t + 0.22);
        }
      }
    } catch {
      /* no sound available */
    }
    try {
      navigator.vibrate?.([200, 100, 200, 100, 200]);
    } catch {
      /* no vibration available */
    }
  }
}
