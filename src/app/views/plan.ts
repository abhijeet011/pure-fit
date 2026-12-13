import { Component, computed, inject } from '@angular/core';
import { PathItem, StoreService } from '../core/store.service';
import { UiService } from '../core/ui.service';

interface WeekRow { journeyWeek: number; label: 'build' | 'lighter' | 'novelty'; items: PathItem[] }

@Component({
  selector: 'app-plan',
  templateUrl: './plan.html',
})
export class PlanView {
  protected store = inject(StoreService);
  protected ui = inject(UiService);

  protected phases = computed(() => {
    const path = this.store.path();
    return this.store.phaseProgress().map((p) => {
      const weeks = new Map<number, WeekRow>();
      for (const item of path) {
        if (item.phase !== p.phase) continue;
        let row = weeks.get(item.journeyWeek);
        if (!row) {
          const w = item.weekInfo;
          const label = w.deload ? 'lighter' : /novelty/i.test(w.block) ? 'novelty' : 'build';
          row = { journeyWeek: item.journeyWeek, label, items: [] };
          weeks.set(item.journeyWeek, row);
        }
        row.items.push(item);
      }
      return { ...p, weeks: [...weeks.values()] };
    });
  });

  protected nextKey = computed(() => this.store.next()?.key || '');

  protected short(item: PathItem): string {
    if (item.day.rest) return item.day.optionalRest ? 'Opt. rest' : 'Rest';
    return item.day.name.replace(/\s*\(.*?\)\s*/g, ' ').replace('Arms & Weak Points', 'Arms & WP').trim();
  }
}
