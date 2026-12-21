import { Injectable, signal } from '@angular/core';

/**
 * Your own exercise clips, saved on this phone or computer (IndexedDB).
 * They play in the app's own player and work without internet.
 * Each clip is stored under a key made from the exercise name.
 */
@Injectable({ providedIn: 'root' })
export class ClipStore {
  /** Keys of all saved clips. */
  readonly keys = signal<Set<string>>(new Set());
  readonly error = signal('');

  private db: Promise<IDBDatabase | null>;
  private urls = new Map<string, string>();

  constructor() {
    this.db = new Promise((resolve) => {
      try {
        const req = indexedDB.open('pure-fit-clips', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('clips');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    this.loadKeys();
  }

  has(key: string): boolean {
    return this.keys().has(key);
  }

  /** A playable address for a saved clip (created once, then reused). */
  async url(key: string): Promise<string | null> {
    if (this.urls.has(key)) return this.urls.get(key)!;
    const blob = await this.run<Blob | undefined>('readonly', (s) => s.get(key));
    if (!blob) return null;
    const u = URL.createObjectURL(blob);
    this.urls.set(key, u);
    return u;
  }

  async save(key: string, file: Blob): Promise<boolean> {
    this.error.set('');
    try {
      await this.run('readwrite', (s) => s.put(file, key));
      this.forget(key);
      this.keys.update((k) => new Set(k).add(key));
      return true;
    } catch {
      this.error.set('Could not save the clip. Your phone may be low on space.');
      return false;
    }
  }

  async remove(key: string): Promise<void> {
    await this.run('readwrite', (s) => s.delete(key));
    this.forget(key);
    this.keys.update((k) => {
      const n = new Set(k);
      n.delete(key);
      return n;
    });
  }

  private forget(key: string): void {
    const u = this.urls.get(key);
    if (u) URL.revokeObjectURL(u);
    this.urls.delete(key);
  }

  private async loadKeys(): Promise<void> {
    const keys = await this.run<IDBValidKey[]>('readonly', (s) => s.getAllKeys()).catch(() => []);
    this.keys.set(new Set((keys || []).map(String)));
  }

  private async run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
    const db = await this.db;
    if (!db) throw new Error('No storage');
    return new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction('clips', mode).objectStore('clips'));
      req.onsuccess = () => resolve(req.result as T);
      req.onerror = () => reject(req.error);
    });
  }
}
