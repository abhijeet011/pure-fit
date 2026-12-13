import { Component, computed, inject, signal } from '@angular/core';
import { PHASES, Program } from '../core/model';
import { parseSheet } from '../core/parser';
import { StoreService } from '../core/store.service';
import { UiService } from '../core/ui.service';
import { EQUIPMENT, EQUIPMENT_PRESETS, EquipId } from '../core/equipment';

type Confirm = '' | 'reset' | 'remove';

@Component({
  selector: 'app-setup',
  templateUrl: './setup.html',
})
export class SetupView {
  protected store = inject(StoreService);
  protected ui = inject(UiService);

  protected busy = signal(false);
  protected messages = signal<{ ok: boolean; text: string }[]>([]);
  protected dragging = signal(false);
  protected showText = signal(false);
  protected copied = signal(false);
  protected confirm = signal<Confirm>('');

  protected equipmentList = EQUIPMENT;
  protected presets = EQUIPMENT_PRESETS;

  protected hasEquip(id: EquipId): boolean {
    return this.store.equipment().has(id);
  }

  protected toggleEquip(id: EquipId): void {
    const set = new Set(this.store.equipment());
    if (set.has(id)) set.delete(id);
    else set.add(id);
    this.store.setEquipment(EQUIPMENT.map((e) => e.id).filter((e) => set.has(e)));
  }

  protected isPreset(items: EquipId[]): boolean {
    const cur = this.store.equipment();
    return cur.size === items.length && items.every((i) => cur.has(i));
  }

  protected chips = computed(() => PHASES.map((p) => ({ phase: p, program: this.store.programs()[p.program] || null })));
  protected text = computed(() => (this.showText() ? this.store.logsText() : ''));

  protected onPick(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    if (input.files?.length) void this.load([...input.files]);
    input.value = '';
  }

  protected onDrop(ev: DragEvent): void {
    ev.preventDefault();
    this.dragging.set(false);
    const files = [...(ev.dataTransfer?.files || [])].filter((f) => /\.xlsx$/i.test(f.name));
    if (files.length) void this.load(files);
    else this.messages.set([{ ok: false, text: 'Drop .xlsx files.' }]);
  }

  protected onDragOver(ev: DragEvent): void {
    ev.preventDefault();
    this.dragging.set(true);
  }

  private async load(files: File[]): Promise<void> {
    this.busy.set(true);
    const msgs: { ok: boolean; text: string }[] = [];
    const progs: Program[] = [];
    try {
      const XLSX = await import('xlsx');
      for (const f of files) {
        try {
          const wb = XLSX.read(new Uint8Array(await f.arrayBuffer()), { type: 'array' });
          const p = parseSheet(wb.Sheets[wb.SheetNames[0]] as never, XLSX.utils);
          if (!p.weeks.length) throw new Error('No weeks found in this sheet.');
          progs.push(p);
          const title = PHASES.find((x) => x.program === p.id)?.title || p.info.title;
          const workouts = p.weeks.reduce((s, w) => s + w.days.filter((d) => !d.rest).length, 0);
          msgs.push({ ok: true, text: `${title}: ${p.weeks.length} weeks, ${workouts} workouts ready.` });
        } catch (e) {
          msgs.push({ ok: false, text: `${f.name}: ${(e as Error).message || 'could not read this file.'}` });
        }
      }
      if (progs.length) this.store.importPrograms(progs);
    } catch {
      msgs.push({ ok: false, text: 'Could not load the spreadsheet reader. Check your connection and try again.' });
    }
    this.messages.set(msgs);
    this.busy.set(false);
  }

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.store.logsText());
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      this.copied.set(false);
    }
  }

  protected download(): void {
    const blob = new Blob([this.store.exportJson()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'pure-fit-backup.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  protected doConfirm(): void {
    if (this.confirm() === 'reset') this.store.resetProgress();
    if (this.confirm() === 'remove') this.store.removeAll();
    this.confirm.set('');
    this.messages.set([]);
  }
}
