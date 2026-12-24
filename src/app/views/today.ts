import { Component, computed, inject, signal } from '@angular/core';
import { StoreService, PathItem } from '../core/store.service';
import { UiService } from '../core/ui.service';

@Component({
  selector: 'app-today',
  templateUrl: './today.html',
})
export class TodayView {
  protected store = inject(StoreService);
  protected ui = inject(UiService);
  protected confirmSkip = signal(false);
  protected confirmDone = signal(false);

  protected next = this.store.next;

  /** Exercises of the next day, with the exercise you will actually do. */
  protected exercises = computed(() => {
    const n = this.next();
    if (!n) return [];
    const log = this.store.logFor(n);
    return n.day.exercises.map((ex, i) => ({ ex, performed: log.exercises[i]?.performed || ex.name }));
  });

  protected setCount = computed(() => (this.next()?.day.exercises || []).reduce((s, e) => s + e.sets, 0));

  /** Rough minutes: warm-up, ~45 s per set plus the rest after it. */
  protected minutes = computed(() => {
    const n = this.next();
    if (!n) return 0;
    let sec = 8 * 60;
    for (const e of n.day.exercises) {
      const warm = Math.max(0, ...(e.warmupSets.match(/\d+/g) || ['0']).map(Number));
      sec += warm * 60 + e.sets * (45 + e.restSeconds);
    }
    return Math.max(5, Math.round(sec / 60 / 5) * 5);
  });

  protected started = computed(() => {
    const n = this.next();
    return !!n && this.store.statusOf(n.key) === 'in-progress';
  });

  protected week = computed(() => {
    const n = this.next();
    if (!n) return [];
    return this.store.path().filter((i) => i.journeyWeek === n.journeyWeek);
  });

  protected doneToday = computed(() => {
    const byKey = this.store.pathByKey();
    return this.store.doneToday()
      .map((log) => ({ log, item: byKey.get(log.id) }))
      .filter((x): x is { log: typeof x.log; item: PathItem } => !!x.item)
      .map(({ log, item }) => ({
        item,
        sets: log.exercises.reduce((s, e) => s + (e.skipped ? 0 : e.sets.filter((x) => x.done).length), 0),
      }));
  });

  protected shortName(item: PathItem): string {
    if (item.day.rest) return item.day.optionalRest ? 'Optional rest' : 'Rest';
    return item.day.name.replace(/\s*\(.*?\)\s*/g, ' ').trim();
  }

  protected start(): void {
    const n = this.next();
    if (n) this.ui.openWorkout(n.key);
  }

  protected skip(): void {
    const n = this.next();
    if (n) this.store.skip(n);
    this.confirmSkip.set(false);
  }

  /** Mark the next workout done without logging sets. */
  protected markDone(): void {
    const n = this.next();
    if (n) this.store.markDone(n);
    this.confirmDone.set(false);
  }

  protected restDone(): void {
    const n = this.next();
    if (n) this.store.markRestDone(n);
  }
}
