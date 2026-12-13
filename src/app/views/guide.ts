import { Component, computed, inject, signal } from '@angular/core';
import { PHASES, ProgramId } from '../core/model';
import { StoreService } from '../core/store.service';
import { DemoVideo } from './demo-video';

@Component({
  selector: 'app-guide',
  imports: [DemoVideo],
  templateUrl: './guide.html',
})
export class GuideView {
  protected store = inject(StoreService);
  private picked = signal<ProgramId | ''>('');

  protected loaded = computed(() => PHASES.filter((p) => this.store.programs()[p.program]));
  protected tab = computed(() => {
    const p = this.picked();
    return p && this.store.programs()[p] ? p : this.loaded()[0]?.program || '';
  });
  protected program = computed(() => {
    const t = this.tab();
    return t ? this.store.programs()[t] || null : null;
  });

  protected pick(p: ProgramId): void {
    this.picked.set(p);
  }

  protected chooseWeakPoint(name: string): void {
    this.store.updateSettings({ weakPoint: name, weakPointUl: '', weakPointPpl: '' });
  }
}
