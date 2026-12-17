import {
  ChangeDetectionStrategy,
  Component,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { LOCK_RULES } from '../core/models/lock-rules.model';

interface TerminalEntry {
  command: string;
  outputLines: string[];
  exitCode: number;
}

@Component({
  selector: 'app-terminal-view',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Section Header -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div class="flex items-center gap-2 text-xs font-mono text-emerald-400 mb-1">
            <span>CLI INTERFACE & VHS DEMO PLAYGROUND</span>
            <span aria-hidden="true">·</span>
            <span>COBRA & VIPER SINGLE GO BINARY</span>
          </div>
          <h2 class="text-xl font-bold text-white tracking-tight">Interactive CLI Terminal Simulator</h2>
          <p class="text-sm text-slate-400 mt-1 max-w-3xl">
            Experience the high-speed <code class="text-emerald-400 font-mono">pglockguard</code> binary locally or in CI container pipelines. Test commands, rule explanations, and dry-run outputs.
          </p>
        </div>

        <!-- Quick Action Buttons -->
        <div class="flex items-center gap-2">
          <button
            type="button"
            (click)="clearTerminal()"
            class="px-3 py-1.5 text-xs font-medium text-slate-400 hover:text-white bg-slate-800 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <mat-icon class="text-xs">delete_sweep</mat-icon>
            Clear Screen
          </button>
        </div>
      </div>

      <!-- Quick Command Buttons Bar -->
      <div class="flex flex-wrap items-center gap-2 bg-slate-900 p-3 rounded-xl border border-slate-800 text-xs">
        <span class="text-slate-400 font-mono text-[11px] flex items-center gap-1">
          <mat-icon class="text-xs text-slate-500">flash_on</mat-icon>
          Run Command:
        </span>
        <button
          type="button"
          (click)="runCommand('pglockguard check ./db/migrations')"
          class="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 font-mono text-slate-200 border border-slate-700 transition-colors cursor-pointer"
        >
          $ pglockguard check ./db/migrations
        </button>
        <button
          type="button"
          (click)="runCommand('pglockguard check --git-diff origin/main')"
          class="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 font-mono text-slate-200 border border-slate-700 transition-colors cursor-pointer"
        >
          $ pglockguard check --git-diff origin/main
        </button>
        <button
          type="button"
          (click)="runSimulatePreset()"
          class="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 font-mono text-slate-200 border border-slate-700 transition-colors cursor-pointer"
        >
          $ pglockguard simulate ... --dsn
        </button>
        <button
          type="button"
          (click)="runCommand('pglockguard explain PG001')"
          class="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 font-mono text-slate-200 border border-slate-700 transition-colors cursor-pointer"
        >
          $ pglockguard explain PG001
        </button>
        <button
          type="button"
          (click)="runCommand('pglockguard --help')"
          class="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 font-mono text-slate-200 border border-slate-700 transition-colors cursor-pointer"
        >
          $ pglockguard --help
        </button>
      </div>

      <!-- Realistic Terminal Shell -->
      <div class="bg-slate-950 rounded-xl border border-slate-800 overflow-hidden shadow-2xl font-mono text-xs">
        <!-- Terminal Titlebar -->
        <div class="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between select-none">
          <div class="flex items-center gap-2">
            <span class="w-3 h-3 rounded-full bg-red-500/80 inline-block"></span>
            <span class="w-3 h-3 rounded-full bg-amber-500/80 inline-block"></span>
            <span class="w-3 h-3 rounded-full bg-emerald-500/80 inline-block"></span>
          </div>
          <span class="text-slate-400 text-[11px] font-mono tracking-tight">
            pglockguard@runner-ubuntu-24: ~/repo (zsh)
          </span>
          <span class="text-slate-600 text-[11px]">80x24</span>
        </div>

        <!-- Terminal Output Screen -->
        <div class="p-5 space-y-4 min-h-[440px] max-h-[600px] overflow-y-auto leading-relaxed text-slate-300">
          @for (entry of history(); track $index) {
            <div class="space-y-1.5">
              <!-- Command Prompt Line -->
              <div class="flex items-center gap-2 text-slate-400">
                <span class="text-emerald-400 font-bold">➜</span>
                <span class="text-cyan-400 font-semibold">pg-migration-lock-guard</span>
                <span class="text-slate-500 font-mono font-bold">$</span>
                <span class="text-white font-semibold">{{ entry.command }}</span>
              </div>

              <!-- Output Body -->
              <div class="space-y-0.5 pl-4 border-l border-slate-800/80">
                @for (line of entry.outputLines; track $index) {
                  <div [class]="getLineClass(line)">{{ line }}</div>
                }
              </div>

              <!-- Exit status badge if error -->
              @if (entry.exitCode !== 0) {
                <div class="pl-4 text-[10px] text-red-400 font-mono">
                  [Process exited with non-zero status code: {{ entry.exitCode }}]
                </div>
              }
            </div>
          }

          <!-- Active Prompt Line -->
          <div class="flex items-center gap-2 text-slate-400 pt-2">
            <span class="text-emerald-400 font-bold">➜</span>
            <span class="text-cyan-400 font-semibold">pg-migration-lock-guard</span>
            <span class="text-slate-500 font-bold">$</span>
            <input
              #cmdInput
              type="text"
              placeholder="Type a command (e.g. check, explain PG003, simulate)..."
              class="flex-1 bg-transparent text-white focus:outline-none font-mono selection:bg-emerald-500/30"
              (keydown.enter)="handleCustomCommand($event)"
            />
          </div>
        </div>
      </div>
    </div>
  `,
})
export class TerminalView {
  history = signal<TerminalEntry[]>([
    {
      command: 'pglockguard check ./db/migrations',
      outputLines: [
        'PostgreSQL Migration Lock Guard v1.0.0 (linux/amd64)',
        'Scanning directory: ./db/migrations/ ...',
        '',
        'FAILED: Found 3 lock issues (2 errors, 1 warning) across 1 file',
        '',
        '[ERROR] PG007 at db/migrations/20261216_ecommerce.sql:1',
        '  Table: All Affected Tables  Lock: ACCESS_EXCLUSIVE',
        '  Detail: Missing SET lock_timeout',
        '  Problem: No lock_timeout configured. Blocked DDL will queue all incoming traffic.',
        '  Fix: Prepend SET lock_timeout = \'2s\';',
        '',
        '[ERROR] PG001 at db/migrations/20261216_ecommerce.sql:4',
        '  Table: orders  Lock: SHARE',
        '  Detail: CREATE INDEX without CONCURRENTLY',
        '  Problem: Takes SHARE lock; blocks INSERT, UPDATE, DELETE until complete.',
        '  Fix: CREATE INDEX CONCURRENTLY idx_orders_customer ON orders (customer_id);',
        '',
        '[WARN ] PG003 at db/migrations/20261216_ecommerce.sql:7',
        '  Table: orders  Lock: SHARE_ROW_EXCLUSIVE',
        '  Detail: ADD FOREIGN KEY without NOT VALID',
        '  Problem: Scans both tables holding SHARE ROW EXCLUSIVE lock.',
        '  Fix: ADD CONSTRAINT ... NOT VALID; followed by VALIDATE CONSTRAINT;',
        '',
        'Summary: 1 file scanned in 41ms. Found 2 blocking errors.',
      ],
      exitCode: 1,
    },
  ]);

  runSimulatePreset() {
    this.runCommand("pglockguard simulate ./0042_add_idx.sql --dsn '$STAGING_DB'");
  }

  runCommand(cmd: string) {
    let outputLines: string[] = [];
    let exitCode = 0;

    if (cmd.includes('explain')) {
      const parts = cmd.split(' ');
      const ruleId = parts[2] ? parts[2].toUpperCase() : 'PG001';
      const rule = LOCK_RULES.find((r) => r.id === ruleId) || LOCK_RULES[0];

      outputLines = [
        `=============================================================`,
        `[${rule.id}] ${rule.title}`,
        `=============================================================`,
        `Severity:        ${rule.severity.toUpperCase()}`,
        `Triggered Lock:  ${rule.triggeredLock}`,
        `Postgres Spec:   ${rule.postgresVersions}`,
        ``,
        `DESCRIPTION:`,
        `  ${rule.summary}`,
        ``,
        `WHY IT CAUSES OUTAGES IN PRODUCTION:`,
        `  ${rule.whyDangerous}`,
        ``,
        `SAFE ZERO-DOWNTIME REWRITE:`,
        `  ${rule.safeAlternative}`,
        ``,
        `DANGEROUS SQL:`,
        `  ${rule.badSnippet}`,
        ``,
        `SAFE SQL:`,
        `  ${rule.safeSnippet}`,
      ];
    } else if (cmd.includes('simulate')) {
      outputLines = [
        `Connecting to ephemeral PostgreSQL testcontainer (pg_locks monitor)...`,
        `Running pre-flight dry-run for 0042_add_idx.sql in rolled-back transaction...`,
        `  Target table: orders (5,200,000 rows · 1.4 GB on disk)`,
        `  Requested lock: AccessExclusiveLock on relation 'orders'`,
        `  Active PID 30412 holding AccessShareLock on 'orders'`,
        `  WARNING: Migration lock request queued behind active query.`,
        `  Incoming queries queued: 412 queries (SELECT & UPDATE blocked)`,
        `  Simulated hold time without timeout: 7.2s`,
        `  [CRITICAL RISK] Table size exceeds threshold (>100k rows) with ACCESS EXCLUSIVE.`,
        `Simulation completed. Transaction rolled back safely. Exit status 1.`,
      ];
      exitCode = 1;
    } else if (cmd.includes('--git-diff')) {
      outputLines = [
        `Fetching git diff against origin/main...`,
        `Modified migration files: [db/migrations/20261216_ecommerce.sql]`,
        `Scanning 1 changed file...`,
        `Found 2 errors in changed lines.`,
        `[ERROR] PG001: CREATE INDEX without CONCURRENTLY`,
        `[ERROR] PG007: Missing SET lock_timeout`,
      ];
      exitCode = 1;
    } else if (cmd.includes('--help')) {
      outputLines = [
        `pglockguard - PostgreSQL Migration Lock Guard CLI (v1.0.0)`,
        ``,
        `USAGE:`,
        `  pglockguard [command] [flags]`,
        ``,
        `AVAILABLE COMMANDS:`,
        `  check       Run static AST analysis on SQL migration files`,
        `  simulate    Perform dry-run simulation against staging/ephemeral DB`,
        `  explain     Show in-depth documentation and remedies for a rule`,
        `  version     Display pglockguard binary version`,
        ``,
        `FLAGS:`,
        `  -c, --config string     Config file path (default ".pglockguard.yml")`,
        `  -f, --format string     Output format (terminal, json, markdown, sarif)`,
        `      --git-diff string   Scan only files changed against git branch`,
        `      --dsn string        Staging/ephemeral PostgreSQL connection string`,
      ];
    } else {
      // General check
      outputLines = [
        `pglockguard check completed in 32ms.`,
        `Scanning ./db/migrations/...`,
        `✓ All rules verified.`,
      ];
    }

    this.history.update((h) => [...h, { command: cmd, outputLines, exitCode }]);
  }

  handleCustomCommand(event: Event) {
    const input = event.target as HTMLInputElement;
    const val = input.value.trim();
    if (!val) return;
    input.value = '';

    if (val === 'clear') {
      this.clearTerminal();
      return;
    }

    this.runCommand(val);
  }

  clearTerminal() {
    this.history.set([]);
  }

  getLineClass(line: string): string {
    if (line.startsWith('[ERROR]') || line.includes('FAILED') || line.includes('CRITICAL')) {
      return 'text-red-400 font-semibold';
    }
    if (line.startsWith('[WARN ]') || line.includes('WARNING')) {
      return 'text-amber-400 font-semibold';
    }
    if (line.startsWith('✓') || line.includes('Safe') || line.includes('PASS')) {
      return 'text-emerald-400 font-semibold';
    }
    if (line.startsWith('==') || line.startsWith('USAGE') || line.startsWith('COMMANDS')) {
      return 'text-slate-100 font-bold';
    }
    return 'text-slate-300';
  }
}
