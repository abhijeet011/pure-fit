import { Component, computed, inject, signal } from '@angular/core';
import { todayLocal } from '../core/model';
import { StoreService } from '../core/store.service';
import { UiService } from '../core/ui.service';

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

@Component({
  selector: 'app-progress',
  templateUrl: './progress.html',
})
export class ProgressView {
  protected store = inject(StoreService);
  protected ui = inject(UiService);
  protected bwInput = signal('');
  protected openEx = signal('');

  protected stats = computed(() => {
    const logs = Object.values(this.store.logs());
    const path = this.store.path();
    const byKey = this.store.pathByKey();
    const isWorkout = (id: string) => !!byKey.get(id) && !byKey.get(id)!.day.rest;
    const done = logs.filter((l) => l.status === 'done' && isWorkout(l.id));
    const weekAgo = daysAgo(6);
    return {
      week: this.store.next()?.journeyWeek ?? (path.length ? 30 : 1),
      done: done.length,
      total: path.filter((i) => !i.day.rest).length,
      last7: done.filter((l) => l.date >= weekAgo).length,
      sets: logs.reduce((s, l) => s + l.exercises.reduce((a, e) => a + (e.skipped ? 0 : e.sets.filter((x) => x.done).length), 0), 0),
    };
  });

  protected bw = computed(() => {
    const list = this.store.settings().bodyweight;
    const weekAgo = daysAgo(6);
    const recent = list.filter((b) => b.date >= weekAgo);
    const avg = recent.length ? recent.reduce((s, b) => s + b.kg, 0) / recent.length : null;
    return {
      avg,
      latest: list[list.length - 1] || null,
      chart: this.line(list.slice(-30).map((b) => b.kg)),
      entries: list.slice(-7).reverse(),
    };
  });

  protected exercises = computed(() => {
    const out = [...this.store.history().entries()].map(([name, sessions]) => {
      const last = sessions[sessions.length - 1];
      const best = Math.max(...sessions.map((s) => s.top));
      return { name, sessions, last, best, chart: this.line(sessions.map((s) => s.top)) };
    });
    return out.sort((a, b) => b.last.date.localeCompare(a.last.date) || a.name.localeCompare(b.name));
  });

  protected saveBw(): void {
    const kg = Number(this.bwInput().replace(',', '.'));
    if (!kg || kg < 20 || kg > 400) return;
    this.store.addBodyweight(Math.round(kg * 10) / 10, todayLocal());
    this.bwInput.set('');
  }

  protected toggle(name: string): void {
    this.openEx.update((v) => (v === name ? '' : name));
  }

  /** Points for a small SVG line (300 × 90 view box). */
  private line(values: number[]): { points: string; dots: { x: number; y: number }[]; min: number; max: number } | null {
    if (values.length < 1) return null;
    const w = 300, h = 90, pad = 8;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const dots = values.map((v, i) => ({
      x: values.length === 1 ? w / 2 : pad + (i * (w - pad * 2)) / (values.length - 1),
      y: max === min ? h / 2 : h - pad - ((v - min) * (h - pad * 2)) / span,
    }));
    return { points: dots.map((d) => `${d.x.toFixed(1)},${d.y.toFixed(1)}`).join(' '), dots, min, max };
  }
}
