import { Injectable, signal } from '@angular/core';

/**
 * Key/value store kept in this browser's localStorage.
 * All documents live together under one localStorage key. The signal updates at once;
 * the write to localStorage can be debounced (used while typing kg and reps).
 */
const CACHE_KEY = 'pure-fit-cache-v1';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Docs = Record<string, any>;

@Injectable({ providedIn: 'root' })
export class StorageService {
  readonly docs = signal<Docs>(this.read());
  readonly error = signal('');

  private timer: ReturnType<typeof setTimeout> | null = null;
  private dirty = false;

  get<T>(key: string): T | undefined {
    return this.docs()[key] as T | undefined;
  }

  /** Update one key now; write to localStorage after `delayMs` (0 = right away). */
  set(key: string, value: unknown, delayMs = 0): void {
    this.docs.update((d) => ({ ...d, [key]: value }));
    this.schedule(delayMs);
  }

  setMany(entries: [string, unknown][]): void {
    this.docs.update((d) => {
      const next = { ...d };
      for (const [k, v] of entries) next[k] = v;
      return next;
    });
    this.schedule(0);
  }

  remove(keys: string[]): void {
    this.docs.update((d) => {
      const next = { ...d };
      for (const k of keys) delete next[k];
      return next;
    });
    this.schedule(0);
  }

  /** Write anything still waiting for its debounce. */
  flushAll(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (!this.dirty) return;
    this.dirty = false;
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(this.docs()));
      this.error.set('');
    } catch {
      this.error.set('Could not save to this browser (storage full or blocked).');
    }
  }

  private schedule(delayMs: number): void {
    this.dirty = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (delayMs <= 0) this.flushAll();
    else this.timer = setTimeout(() => this.flushAll(), delayMs);
  }

  private read(): Docs {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      const v = raw ? JSON.parse(raw) : {};
      return v && typeof v === 'object' ? v : {};
    } catch {
      return {};
    }
  }
}
