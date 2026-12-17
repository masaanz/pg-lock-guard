import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

export type ActiveTab = 'analyzer' | 'simulator' | 'rules' | 'pr_bot' | 'terminal' | 'blueprint';

@Component({
  selector: 'app-nav-bar',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="sticky top-0 z-50 bg-slate-900 border-b border-slate-800 text-slate-100 px-6 py-3.5 flex items-center justify-between gap-8">
      <!-- Zone 1: Single Brand Wordmark -->
      <div class="flex items-center gap-3 shrink-0">
        <div class="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
          <mat-icon class="text-xl">shield</mat-icon>
        </div>
        <div class="flex flex-col">
          <span class="text-base font-bold tracking-tight font-sans whitespace-nowrap text-white">
            pg-lock-guard
          </span>
          <span class="text-xs text-slate-400 font-mono tracking-tight -mt-0.5">PostgreSQL Migration Lock Guard</span>
        </div>
      </div>

      <!-- Zone 2: Navigation Links -->
      <nav class="hidden lg:flex items-center gap-1 bg-slate-950/60 p-1 rounded-xl border border-slate-800/80">
        <button
          type="button"
          (click)="tabChanged.emit('analyzer')"
          class="px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer"
          [class.bg-slate-800]="activeTab() === 'analyzer'"
          [class.text-white]="activeTab() === 'analyzer'"
          [class.shadow-sm]="activeTab() === 'analyzer'"
          [class.text-slate-400]="activeTab() !== 'analyzer'"
          [class.hover:text-slate-200]="activeTab() !== 'analyzer'"
        >
          <mat-icon class="text-sm">code</mat-icon>
          SQL Analyzer
        </button>

        <button
          type="button"
          (click)="tabChanged.emit('simulator')"
          class="px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer"
          [class.bg-slate-800]="activeTab() === 'simulator'"
          [class.text-white]="activeTab() === 'simulator'"
          [class.shadow-sm]="activeTab() === 'simulator'"
          [class.text-slate-400]="activeTab() !== 'simulator'"
          [class.hover:text-slate-200]="activeTab() !== 'simulator'"
        >
          <mat-icon class="text-sm">speed</mat-icon>
          Lock Simulator
        </button>

        <button
          type="button"
          (click)="tabChanged.emit('rules')"
          class="px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer"
          [class.bg-slate-800]="activeTab() === 'rules'"
          [class.text-white]="activeTab() === 'rules'"
          [class.shadow-sm]="activeTab() === 'rules'"
          [class.text-slate-400]="activeTab() !== 'rules'"
          [class.hover:text-slate-200]="activeTab() !== 'rules'"
        >
          <mat-icon class="text-sm">fact_check</mat-icon>
          Rule Matrix (PG001–PG010)
        </button>

        <button
          type="button"
          (click)="tabChanged.emit('pr_bot')"
          class="px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer"
          [class.bg-slate-800]="activeTab() === 'pr_bot'"
          [class.text-white]="activeTab() === 'pr_bot'"
          [class.shadow-sm]="activeTab() === 'pr_bot'"
          [class.text-slate-400]="activeTab() !== 'pr_bot'"
          [class.hover:text-slate-200]="activeTab() !== 'pr_bot'"
        >
          <mat-icon class="text-sm">mark_chat_unread</mat-icon>
          CI/CD & PR Bot
        </button>

        <button
          type="button"
          (click)="tabChanged.emit('terminal')"
          class="px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer"
          [class.bg-slate-800]="activeTab() === 'terminal'"
          [class.text-white]="activeTab() === 'terminal'"
          [class.shadow-sm]="activeTab() === 'terminal'"
          [class.text-slate-400]="activeTab() !== 'terminal'"
          [class.hover:text-slate-200]="activeTab() !== 'terminal'"
        >
          <mat-icon class="text-sm">terminal</mat-icon>
          CLI Simulator
        </button>

        <button
          type="button"
          (click)="tabChanged.emit('blueprint')"
          class="px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer"
          [class.bg-slate-800]="activeTab() === 'blueprint'"
          [class.text-white]="activeTab() === 'blueprint'"
          [class.shadow-sm]="activeTab() === 'blueprint'"
          [class.text-slate-400]="activeTab() !== 'blueprint'"
          [class.hover:text-slate-200]="activeTab() !== 'blueprint'"
        >
          <mat-icon class="text-sm">account_tree</mat-icon>
          Repo Blueprint
        </button>
      </nav>

      <!-- Zone 3: 1 Primary Action -->
      <div class="flex items-center gap-3 shrink-0">
        <button
          type="button"
          (click)="quickDemoTriggered.emit()"
          class="px-3.5 py-2 text-xs font-semibold text-slate-900 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-all shadow-sm flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <mat-icon class="text-sm">play_arrow</mat-icon>
          Run Dangerous Demo
        </button>
      </div>
    </header>

    <!-- Mobile Navigation Subbar -->
    <div class="lg:hidden bg-slate-950 border-b border-slate-800 px-4 py-2 flex items-center gap-2 overflow-x-auto text-xs">
      <button
        type="button"
        (click)="tabChanged.emit('analyzer')"
        class="px-2.5 py-1 rounded whitespace-nowrap font-medium"
        [class.bg-slate-800]="activeTab() === 'analyzer'"
        [class.text-white]="activeTab() === 'analyzer'"
        [class.text-slate-400]="activeTab() !== 'analyzer'"
      >
        SQL Analyzer
      </button>
      <button
        type="button"
        (click)="tabChanged.emit('simulator')"
        class="px-2.5 py-1 rounded whitespace-nowrap font-medium"
        [class.bg-slate-800]="activeTab() === 'simulator'"
        [class.text-white]="activeTab() === 'simulator'"
        [class.text-slate-400]="activeTab() !== 'simulator'"
      >
        Lock Simulator
      </button>
      <button
        type="button"
        (click)="tabChanged.emit('rules')"
        class="px-2.5 py-1 rounded whitespace-nowrap font-medium"
        [class.bg-slate-800]="activeTab() === 'rules'"
        [class.text-white]="activeTab() === 'rules'"
        [class.text-slate-400]="activeTab() !== 'rules'"
      >
        Rules
      </button>
      <button
        type="button"
        (click)="tabChanged.emit('pr_bot')"
        class="px-2.5 py-1 rounded whitespace-nowrap font-medium"
        [class.bg-slate-800]="activeTab() === 'pr_bot'"
        [class.text-white]="activeTab() === 'pr_bot'"
        [class.text-slate-400]="activeTab() !== 'pr_bot'"
      >
        PR Bot
      </button>
      <button
        type="button"
        (click)="tabChanged.emit('terminal')"
        class="px-2.5 py-1 rounded whitespace-nowrap font-medium"
        [class.bg-slate-800]="activeTab() === 'terminal'"
        [class.text-white]="activeTab() === 'terminal'"
        [class.text-slate-400]="activeTab() !== 'terminal'"
      >
        CLI
      </button>
      <button
        type="button"
        (click)="tabChanged.emit('blueprint')"
        class="px-2.5 py-1 rounded whitespace-nowrap font-medium"
        [class.bg-slate-800]="activeTab() === 'blueprint'"
        [class.text-white]="activeTab() === 'blueprint'"
        [class.text-slate-400]="activeTab() !== 'blueprint'"
      >
        Repo Tree
      </button>
    </div>
  `,
})
export class NavBar {
  activeTab = input.required<ActiveTab>();
  tabChanged = output<ActiveTab>();
  quickDemoTriggered = output<void>();
}
