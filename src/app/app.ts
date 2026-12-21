import { Component, inject } from '@angular/core';
import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { StorageService } from './core/storage.service';
import { UiService, View } from './core/ui.service';
import { PlayerService } from './core/player.service';
import { PlayerView } from './views/player';
import { TodayView } from './views/today';
import { PlanView } from './views/plan';
import { WorkoutView } from './views/workout';
import { ProgressView } from './views/progress';
import { GuideView } from './views/guide';
import { SetupView } from './views/setup';

interface NavItem { view: View; label: string; icon: string }

@Component({
  selector: 'app-root',
  imports: [PlayerView, TodayView, PlanView, WorkoutView, ProgressView, GuideView, SetupView],
  templateUrl: './app.html',
})
export class App {
  protected storage = inject(StorageService);
  protected ui = inject(UiService);
  private player = inject(PlayerService);

  protected readonly nav: NavItem[] = [
    { view: 'today', label: 'Today', icon: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z' },
    { view: 'plan', label: '30 weeks', icon: 'M4 5h16v15H4zM4 9h16M9 3v4M15 3v4' },
    { view: 'progress', label: 'Progress', icon: 'M4 19h16M6 16l4-5 3 3 5-7' },
    { view: 'guide', label: 'Guide', icon: 'M5 4h10l4 4v12H5zM14 4v5h5M8 13h8M8 17h6' },
    { view: 'setup', label: 'Setup', icon: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1' },
  ];

  constructor() {
    // Write any debounced typing before the tab goes away.
    window.addEventListener('pagehide', () => this.storage.flushAll());

    // Android app only: the phone's Back button closes a video or goes back a screen.
    if (Capacitor.isNativePlatform()) {
      NativeApp.addListener('backButton', () => this.onBack());
      NativeApp.addListener('pause', () => this.storage.flushAll()); // app sent to background
    }
  }

  private onBack(): void {
    if (this.player.open()) this.player.close();
    else if (this.ui.view() === 'workout') this.ui.go(this.ui.backTo());
    else if (this.ui.view() !== 'today') this.ui.go('today');
    else NativeApp.exitApp();
  }

  protected isActive(v: View): boolean {
    const cur = this.ui.view();
    return cur === v || (cur === 'workout' && this.ui.backTo() === v);
  }

  protected fmt(s: number): string {
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
}
