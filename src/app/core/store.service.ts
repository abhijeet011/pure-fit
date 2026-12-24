import { Injectable, computed, inject } from '@angular/core';
import {
  Day, Exercise, ExerciseLog, Link, PHASES, Phase, Program, ProgramId, SessionLog, Settings,
  WeakPoint, Week, sessionId, todayLocal,
} from './model';
import { StorageService } from './storage.service';
import { ALL_EQUIPMENT, Alternative, EquipId, alternativesFor, buildSimilarMap, exerciseKey } from './equipment';

/** One day on the 30-week path (rest days included). */
export interface PathItem {
  key: string;            // sessionId
  index: number;          // position on the whole path
  phase: Phase;
  phaseIndex: number;
  program: ProgramId;
  week: number;           // week inside the program (1-10)
  journeyWeek: number;    // 1-30
  dayIndex: number;
  day: Day;
  weekInfo: Week;
}

export interface HistorySession {
  date: string;
  key: string;
  label: string;
  sets: { kg: number; reps: string }[];
  top: number;
}

const DEFAULT_SETTINGS: Settings = { weakPoint: '', weakPointUl: '', weakPointPpl: '', bodyweight: [] };
const pad = (n: number) => String(n).padStart(2, '0');
const metaKey = (p: ProgramId) => `prog-${p}-meta`;
const weekKey = (p: ProgramId, i: number) => `prog-${p}-w${pad(i)}`;
const logKey = (key: string) => `log-${key}`;

@Injectable({ providedIn: 'root' })
export class StoreService {
  private storage = inject(StorageService);

  /** Programs whose meta and every week are saved. */
  readonly programs = computed(() => {
    const d = this.storage.docs();
    const out: Partial<Record<ProgramId, Program>> = {};
    for (const ph of PHASES) {
      const meta = d[metaKey(ph.program)];
      if (!meta?.info || !meta.weekCount) continue;
      const weeks: Week[] = [];
      for (let i = 1; i <= meta.weekCount; i++) {
        const w = d[weekKey(ph.program, i)];
        if (!w) break;
        weeks.push(w);
      }
      if (weeks.length === meta.weekCount) out[ph.program] = { id: ph.program, info: meta.info, weeks };
    }
    return out;
  });

  readonly hasPrograms = computed(() => Object.keys(this.programs()).length > 0);

  /** Every day across the three phases, in order. */
  readonly path = computed<PathItem[]>(() => {
    const progs = this.programs();
    const out: PathItem[] = [];
    PHASES.forEach((phase, phaseIndex) => {
      const p = progs[phase.program];
      if (!p) return;
      p.weeks.forEach((w, wi) => {
        w.days.forEach((day, dayIndex) => {
          out.push({
            key: sessionId(phase.program, w.week, dayIndex),
            index: out.length,
            phase, phaseIndex,
            program: phase.program,
            week: w.week,
            journeyWeek: phase.firstWeek + wi,
            dayIndex, day, weekInfo: w,
          });
        });
      });
    });
    return out;
  });

  readonly pathByKey = computed(() => new Map(this.path().map((i) => [i.key, i])));

  readonly logs = computed(() => {
    const d = this.storage.docs();
    const out: Record<string, SessionLog> = {};
    for (const k of Object.keys(d)) if (k.startsWith('log-')) out[k.slice(4)] = d[k];
    return out;
  });

  readonly settings = computed<Settings>(() => ({ ...DEFAULT_SETTINGS, ...(this.storage.docs()['settings'] || {}) }));

  /** Weak point table (the same across programs; taken from the first one loaded). */
  readonly weakPoints = computed<WeakPoint[]>(() => {
    const seen = new Map<string, WeakPoint>();
    for (const p of Object.values(this.programs())) for (const w of p!.info.weakPoints) if (!seen.has(w.name)) seen.set(w.name, w);
    return [...seen.values()];
  });

  readonly chosenWeakPoint = computed(() => this.weakPoints().find((w) => w.name === this.settings().weakPoint) || null);

  /** First day on the path not done or skipped. */
  readonly next = computed(() => {
    const logs = this.logs();
    return this.path().find((i) => {
      const s = logs[i.key]?.status;
      return s !== 'done' && s !== 'skipped';
    }) || null;
  });

  /** Workouts done per phase (rest days not counted). */
  readonly phaseProgress = computed(() => {
    const logs = this.logs();
    const progs = this.programs();
    return PHASES.map((phase) => {
      const items = this.path().filter((i) => i.phase === phase && !i.day.rest);
      const done = items.filter((i) => logs[i.key]?.status === 'done').length;
      return { phase, loaded: !!progs[phase.program], done, total: items.length };
    });
  });

  statusOf(key: string): '' | 'done' | 'skipped' | 'in-progress' {
    return this.logs()[key]?.status || '';
  }

  /** Exercise actually performed -> sessions with ticked, weighted sets (oldest first). */
  readonly history = computed(() => {
    const map = new Map<string, HistorySession[]>();
    const byKey = this.pathByKey();
    for (const log of Object.values(this.logs())) {
      if (!log?.exercises) continue;
      const item = byKey.get(log.id);
      const label = item ? `Week ${item.journeyWeek} · ${item.day.name}` : log.id;
      for (const ex of log.exercises) {
        if (ex.skipped) continue;
        const sets = ex.sets
          .filter((s) => s.done && s.kg !== '' && !isNaN(Number(s.kg)))
          .map((s) => ({ kg: Number(s.kg), reps: s.reps }));
        if (!sets.length) continue;
        const name = ex.performed || ex.name;
        const list = map.get(name) || [];
        list.push({ date: log.date, key: log.id, label, sets, top: Math.max(...sets.map((s) => s.kg)) });
        map.set(name, list);
      }
    }
    for (const list of map.values()) list.sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
    return map;
  });

  readonly doneToday = computed(() => {
    const t = todayLocal();
    return Object.values(this.logs())
      .filter((l) => l.status === 'done' && l.date === t && !l.catchUp)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  });

  // ---------- Equipment ----------
  /** Equipment you have. Until you change it in Setup, it's a full gym. */
  readonly equipment = computed(() => new Set<EquipId>((this.settings().equipment as EquipId[] | undefined) ?? ALL_EQUIPMENT));

  /** Which exercises can replace which, built from the swap columns of all loaded programs. */
  readonly similarMap = computed(() => buildSimilarMap(Object.values(this.programs()).filter((p): p is Program => !!p)));

  /** Exercises that can replace this one, the ones you can do first. */
  alternatives(ex: Exercise, program: ProgramId): Alternative[] {
    return alternativesFor(ex, this.optionsFor(ex, program), this.similarMap(), this.equipment());
  }

  /** Demo link for any exercise name found in the programs. */
  urlFor(name: string): string | undefined {
    return this.similarMap().info.get(exerciseKey(name))?.url;
  }

  setEquipment(list: EquipId[]): void {
    this.updateSettings({ equipment: list });
  }

  /** Weak point chosen for a program (falls back to the general choice). */
  weakPointFor(program: ProgramId): WeakPoint | null {
    const s = this.settings();
    const name = (program === 'ul' && s.weakPointUl) || (program === 'ppl' && s.weakPointPpl) || s.weakPoint;
    const fromProgram = this.programs()[program]?.info.weakPoints.find((w) => w.name === name);
    return fromProgram || this.weakPoints().find((w) => w.name === name) || null;
  }

  /** Plan exercise plus its substitutes; weak point rows use the chosen weak point's options. */
  optionsFor(ex: Exercise, program: ProgramId): Link[] {
    if (ex.weakPoint) {
      const wp = this.weakPointFor(program);
      if (!wp) return [{ name: ex.name }];
      const list = /2/.test(ex.name) ? wp.options2 : wp.options1;
      return list.length ? list : [{ name: ex.name }];
    }
    return [{ name: ex.name, url: ex.url }, ...ex.subs];
  }

  /** Saved log lined up with the plan, or a fresh unsaved one. */
  logFor(item: PathItem): SessionLog {
    const saved = this.logs()[item.key];
    const exercises: ExerciseLog[] = item.day.exercises.map((ex, i) => {
      const opts = this.optionsFor(ex, item.program);
      const old = saved?.exercises?.[i];
      const fresh = (): ExerciseLog => ({
        name: ex.name,
        performed: opts[0].name,
        sets: Array.from({ length: ex.sets }, () => ({ kg: '', reps: '', done: false })),
        skipped: false,
      });
      if (!old || old.name !== ex.name) return fresh();
      const sets = old.sets.slice();
      while (sets.length < ex.sets) sets.push({ kg: '', reps: '', done: false });
      return { ...old, performed: old.performed || opts[0].name, sets };
    });
    return {
      id: item.key,
      program: item.program,
      week: item.week,
      day: item.dayIndex,
      status: saved?.status || 'in-progress',
      date: saved?.date || todayLocal(),
      updatedAt: saved?.updatedAt || 0,
      warmupDone: saved?.warmupDone || false,
      exercises,
      notes: saved?.notes || '',
    };
  }

  isSaved(key: string): boolean {
    return !!this.logs()[key];
  }

  // ---------- Actions ----------

  saveLog(log: SessionLog, delayMs = 0): void {
    const clean = { ...log };
    if (clean.status !== 'done') {
      clean.status = 'in-progress';
      clean.date = todayLocal();
    }
    clean.updatedAt = Date.now();
    this.storage.set(logKey(clean.id), clean, delayMs);
  }

  finish(log: SessionLog): void {
    const clean = { ...log };
    this.storage.set(logKey(log.id), {
      ...clean,
      status: 'done',
      date: this.logs()[log.id]?.status === 'done' ? clean.date : todayLocal(),
      updatedAt: Date.now(),
    });
  }

  skip(item: PathItem): void {
    const log = this.logFor(item);
    this.storage.set(logKey(item.key), { ...log, status: 'skipped', date: todayLocal(), updatedAt: Date.now() });
  }

  markRestDone(item: PathItem): void {
    const log: SessionLog = {
      id: item.key, program: item.program, week: item.week, day: item.dayIndex,
      status: 'done', date: todayLocal(), updatedAt: Date.now(), warmupDone: false, exercises: [], notes: '',
    };
    this.storage.set(logKey(item.key), log);
  }

  /** Mark a day done without logging sets. Anything already logged for it is kept. */
  markDone(item: PathItem): void {
    const saved = this.logs()[item.key];
    if (saved?.exercises?.length) { this.finish(saved); return; }
    this.markRestDone(item); // an empty "done" record; works for workout days too
  }

  /** Days before this one that are still open (not done or skipped). */
  openBefore(item: PathItem): PathItem[] {
    const logs = this.logs();
    return this.path().filter((i) => {
      const s = logs[i.key]?.status;
      return i.index < item.index && s !== 'done' && s !== 'skipped';
    });
  }

  /** Catch up: mark every open day before this one done, so the path continues from here. */
  markDoneBefore(item: PathItem): void {
    const logs = this.logs();
    const now = Date.now();
    const entries: [string, unknown][] = this.openBefore(item).map((i) => {
      const saved = logs[i.key];
      const log: SessionLog = saved
        ? { ...saved, status: 'done', updatedAt: now, catchUp: true }
        : {
            id: i.key, program: i.program, week: i.week, day: i.dayIndex, status: 'done', date: todayLocal(),
            updatedAt: now, warmupDone: false, exercises: [], notes: '', catchUp: true,
          };
      return [logKey(i.key), log];
    });
    if (entries.length) this.storage.setMany(entries);
  }

  /** Undo a done/skipped mark so the day counts as open again. */
  reopen(key: string): void {
    const log = this.logs()[key];
    if (!log) return;
    if (!log.exercises.length) this.storage.remove([logKey(key)]);
    else this.storage.set(logKey(key), { ...log, status: 'in-progress', updatedAt: Date.now(), catchUp: false });
  }

  updateSettings(patch: Partial<Settings>): void {
    this.storage.set('settings', { ...this.settings(), ...patch });
  }

  addBodyweight(kg: number, date = todayLocal()): void {
    const list = this.settings().bodyweight.filter((b) => b.date !== date);
    list.push({ date, kg });
    list.sort((a, b) => a.date.localeCompare(b.date));
    this.updateSettings({ bodyweight: list });
  }

  removeBodyweight(date: string): void {
    this.updateSettings({ bodyweight: this.settings().bodyweight.filter((b) => b.date !== date) });
  }

  importPrograms(programs: Program[]): void {
    const docs = this.storage.docs();
    const entries: [string, unknown][] = [];
    const stale: string[] = [];
    for (const p of programs) {
      entries.push([metaKey(p.id), { info: p.info, weekCount: p.weeks.length }]);
      p.weeks.forEach((w, i) => entries.push([weekKey(p.id, i + 1), w]));
      for (const k of Object.keys(docs)) {
        const m = k.match(new RegExp(`^prog-${p.id}-w(\\d+)$`));
        if (m && Number(m[1]) > p.weeks.length) stale.push(k);
      }
    }
    if (stale.length) this.storage.remove(stale);
    this.storage.setMany(entries);
  }

  resetProgress(): void {
    const keys = Object.keys(this.storage.docs()).filter((k) => k.startsWith('log-'));
    this.storage.remove(keys);
    this.updateSettings({ bodyweight: [] });
  }

  removeAll(): void {
    this.storage.remove(Object.keys(this.storage.docs()));
  }

  exportJson(): string {
    return JSON.stringify({ settings: this.settings(), logs: this.logs() }, null, 2);
  }

  /** Plain-text summary of every saved session, in path order. */
  logsText(): string {
    const lines: string[] = [];
    const logs = this.logs();
    for (const item of this.path()) {
      const log = logs[item.key];
      if (!log) continue;
      lines.push(`Week ${item.journeyWeek} · ${item.day.name} · ${log.status} · ${log.date}`);
      if (log.warmupDone) lines.push('  Warm-up done');
      for (const ex of log.exercises) {
        const name = ex.performed && ex.performed !== ex.name ? `${ex.performed} (for ${ex.name})` : ex.name;
        if (ex.skipped) { lines.push(`  ${name}: skipped`); continue; }
        const sets = ex.sets.filter((s) => s.done).map((s) => `${s.kg || '?'} kg × ${s.reps || '?'}`);
        if (sets.length) lines.push(`  ${name}: ${sets.join(' · ')}`);
      }
      if (log.notes) lines.push(`  Notes: ${log.notes}`);
      lines.push('');
    }
    const bw = this.settings().bodyweight;
    if (bw.length) {
      lines.push('Bodyweight');
      for (const b of bw) lines.push(`  ${b.date}: ${b.kg} kg`);
    }
    return lines.join('\n').trim() || 'Nothing logged yet.';
  }
}
