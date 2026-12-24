import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Exercise, SessionLog } from '../core/model';
import { StoreService } from '../core/store.service';
import { UiService } from '../core/ui.service';
import { EquipId, equipLabel, equipmentFor } from '../core/equipment';
import { DemoVideo } from './demo-video';
import { PlayInput, PlayerService } from '../core/player.service';
import { parseYouTube } from '../core/youtube';

@Component({
  selector: 'app-workout',
  imports: [DemoVideo],
  templateUrl: './workout.html',
})
export class WorkoutView {
  protected store = inject(StoreService);
  protected ui = inject(UiService);
  protected player = inject(PlayerService);
  protected confirmSkip = signal(false);
  protected confirmCatchUp = signal(false);
  /** Index of the exercise whose "Equipment not available?" list is open (-1 = none). */
  protected altOpen = signal(-1);

  protected item = computed(() => this.store.pathByKey().get(this.ui.openKey()) || null);
  protected log = computed(() => {
    const it = this.item();
    return it ? this.store.logFor(it) : null;
  });
  protected intro = computed(() => {
    const it = this.item();
    return it ? this.store.programs()[it.program]?.info.intro || null : null;
  });
  protected status = computed(() => this.store.statusOf(this.ui.openKey()));
  /** Open days before this one, for "mark all earlier days done". */
  protected openBefore = computed(() => {
    const it = this.item();
    return it ? this.store.openBefore(it).length : 0;
  });

  /** One entry per plan exercise, lined up with its log. */
  protected rows = computed(() => {
    const it = this.item();
    const log = this.log();
    if (!it || !log) return [];
    const hist = this.store.history();
    return it.day.exercises.map((ex, i) => {
      const exLog = log.exercises[i];
      const opts = [...this.store.optionsFor(ex, it.program)];
      // A swap picked from the "similar" list isn't in the sheet's options: keep it selectable.
      if (exLog.performed && !opts.some((o) => o.name === exLog.performed)) {
        opts.push({ name: exLog.performed, url: this.store.urlFor(exLog.performed) });
      }
      const chosen = opts.find((o) => o.name === exLog.performed);
      const url = chosen?.url || this.store.urlFor(exLog.performed) || (exLog.performed === ex.name ? ex.url : undefined);
      const past = (hist.get(exLog.performed) || []).filter((h) => h.key !== it.key);
      const have = this.store.equipment();
      const missing = equipmentFor(exLog.performed).filter((e) => !have.has(e));
      const alts = this.store.alternatives(ex, it.program);
      const suggestion = missing.length ? alts.find((a) => a.fits && a.name !== exLog.performed) || null : null;
      return { ex, log: exLog, opts, url, last: past[past.length - 1] || null, missing, alts, suggestion };
    });
  });

  /**
   * The warm-up as ONE video. The sheet's warm-up moves all point into the same
   * short YouTube video at different seconds, so play it whole, from the start.
   */
  protected warmupVideo = computed<PlayInput | null>(() => {
    const first = this.intro()?.generalItems.find((w) => parseYouTube(w.url));
    const yt = first && parseYouTube(first.url);
    if (!yt) return null;
    return {
      title: 'Warm-up', url: `https://www.youtube.com/watch?v=${yt.id}`, loop: true, clipPrefix: 'warmup:',
      note: 'Warm-up · whole routine',
    };
  });

  /** Today's videos, in order: the warm-up, then each exercise you're doing. */
  protected playlist = computed<PlayInput[]>(() => {
    const it = this.item();
    if (!it || it.day.rest) return [];
    const warm = this.warmupVideo();
    const exercises = this.rows()
      .map((r, i) => ({ title: r.log.performed, url: r.url, note: `Exercise ${i + 1} · ${r.ex.sets} × ${r.ex.reps}` }))
      .filter((x) => !!x.url);
    return [...(warm ? [warm] : []), ...exercises];
  });

  constructor() {
    // Keep the player's playlist in step with this workout (and with any swaps you make).
    effect(() => {
      const list = this.playlist();
      const it = this.item();
      if (!it || !list.length) return;
      untracked(() => this.player.setPlaylist(list, `${it.day.name} · week ${it.journeyWeek}`));
    });
  }

  /** Start today's playlist from the first video and open the list. */
  protected playAll(): void {
    this.player.play(0);
    this.player.listOpen.set(true);
  }

  protected totals = computed(() => {
    let total = 0;
    let ticked = 0;
    for (const e of this.log()?.exercises || []) {
      if (e.skipped) continue;
      total += e.sets.length;
      ticked += e.sets.filter((s) => s.done).length;
    }
    return { total, ticked, open: total - ticked };
  });

  protected targetReps(ex: Exercise, si: number): string {
    const parts = ex.reps.split(',').map((s) => s.trim()).filter(Boolean);
    return parts.length === ex.sets ? parts[si] : ex.reps;
  }

  protected setWord(n: string): string {
    return n === '1' ? 'set' : 'sets';
  }

  private edit(fn: (l: SessionLog) => void, delayMs = 0): void {
    const cur = this.log();
    if (!cur) return;
    const next = structuredClone(cur);
    fn(next);
    this.store.saveLog(next, delayMs);
  }

  protected setKg(ei: number, si: number, v: string): void {
    this.edit((l) => (l.exercises[ei].sets[si].kg = v.replace(',', '.').trim()), 600);
  }

  protected setReps(ei: number, si: number, v: string): void {
    this.edit((l) => (l.exercises[ei].sets[si].reps = v.trim()), 600);
  }

  protected tick(ei: number, si: number): void {
    const row = this.rows()[ei];
    let nowDone = false;
    this.edit((l) => {
      const sets = l.exercises[ei].sets;
      const s = sets[si];
      s.done = !s.done;
      nowDone = s.done;
      if (s.done && si > 0) {
        if (!s.kg) s.kg = sets[si - 1].kg;
        if (!s.reps) s.reps = sets[si - 1].reps;
      }
    });
    if (nowDone && row) {
      if (row.ex.restSeconds > 0) this.ui.startRest(row.ex.restSeconds, row.log.performed);
      else this.ui.stopRest();
    }
  }

  protected useLast(ei: number): void {
    const last = this.rows()[ei]?.last;
    if (!last) return;
    this.edit((l) => {
      l.exercises[ei].sets.forEach((s, si) => {
        if (s.done) return;
        const src = last.sets[Math.min(si, last.sets.length - 1)];
        s.kg = String(src.kg);
      });
    });
  }

  protected choose(ei: number, name: string): void {
    this.edit((l) => (l.exercises[ei].performed = name));
  }

  /** Swap to another exercise from the suggestions and close the list. */
  protected useAlt(ei: number, name: string): void {
    this.choose(ei, name);
    this.altOpen.set(-1);
  }

  protected toggleAlt(ei: number): void {
    this.altOpen.set(this.altOpen() === ei ? -1 : ei);
  }

  /** "a cable machine" style text for the missing equipment. */
  protected missingText(ids: EquipId[]): string {
    return ids.map((i) => equipLabel(i).toLowerCase()).join(' or ');
  }

  protected needsText(ids: EquipId[]): string {
    return ids.length ? ids.map((i) => equipLabel(i)).join(' + ') : 'No equipment';
  }

  protected toggleSkipEx(ei: number): void {
    this.edit((l) => (l.exercises[ei].skipped = !l.exercises[ei].skipped));
  }

  protected toggleWarmup(): void {
    this.edit((l) => (l.warmupDone = !l.warmupDone));
  }

  protected setNotes(v: string): void {
    this.edit((l) => (l.notes = v), 600);
  }

  protected finish(): void {
    const l = this.log();
    if (!l) return;
    this.store.finish(l);
    this.ui.go('today');
  }

  protected skipDay(): void {
    const it = this.item();
    if (it) this.store.skip(it);
    this.confirmSkip.set(false);
    this.ui.go('today');
  }

  /** Mark every open day before this one done, so Today continues from here. */
  protected catchUp(): void {
    const it = this.item();
    if (it) this.store.markDoneBefore(it);
    this.confirmCatchUp.set(false);
  }

  protected restDone(): void {
    const it = this.item();
    if (it) this.store.markRestDone(it);
    this.ui.go('today');
  }

  protected reopen(): void {
    this.store.reopen(this.ui.openKey());
  }

  protected back(): void {
    this.ui.go(this.ui.backTo());
  }
}
