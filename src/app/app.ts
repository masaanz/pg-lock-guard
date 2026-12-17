import { ChangeDetectionStrategy, Component, signal, ViewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ActiveTab, NavBar } from './components/nav-bar';
import { SqlAnalyzerView } from './components/sql-analyzer-view';
import { LockSimulatorView } from './components/lock-simulator-view';
import { RuleMatrixView } from './components/rule-matrix-view';
import { PrBotView } from './components/pr-bot-view';
import { TerminalView } from './components/terminal-view';
import { RepoBlueprintView } from './components/repo-blueprint-view';

@Component({
  selector: 'app-root',
  imports: [
    MatIconModule,
    NavBar,
    SqlAnalyzerView,
    LockSimulatorView,
    RuleMatrixView,
    PrBotView,
    TerminalView,
    RepoBlueprintView,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  @ViewChild(SqlAnalyzerView) analyzerView?: SqlAnalyzerView;

  activeTab = signal<ActiveTab>('analyzer');

  setTab(tab: ActiveTab) {
    this.activeTab.set(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  runDangerousDemo() {
    this.activeTab.set('simulator');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  onSimulateSql() {
    this.activeTab.set('simulator');
  }
}
