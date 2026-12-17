import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MIGRATION_SAMPLES } from '../core/models/migration-samples';
import { SqlAnalyzer } from '../core/services/sql-analyzer';
import { PrReporter } from '../core/services/pr-reporter';

type OutputFormat = 'markdown' | 'sarif' | 'json' | 'terminal';

@Component({
  selector: 'app-pr-bot-view',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Section Header -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div class="flex items-center gap-2 text-xs font-mono text-emerald-400 mb-1">
            <span>CI/CD WORKFLOWS & PR AUTOMATION</span>
            <span aria-hidden="true">·</span>
            <span>GITHUB ACTION & CODE SCANNING</span>
          </div>
          <h2 class="text-xl font-bold text-white tracking-tight">GitHub PR Bot & Multi-Format Exporter</h2>
          <p class="text-sm text-slate-400 mt-1 max-w-3xl">
            Simulate how pg-lock-guard comments directly on Pull Requests to review schema changes, block unsafe merges, and publish SARIF reports to GitHub Security Code Scanning.
          </p>
        </div>

        <!-- Format Switcher -->
        <div class="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
          <button
            type="button"
            (click)="activeFormat.set('markdown')"
            class="px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer"
            [class.bg-slate-800]="activeFormat() === 'markdown'"
            [class.text-white]="activeFormat() === 'markdown'"
            [class.text-slate-400]="activeFormat() !== 'markdown'"
          >
            PR Comment
          </button>
          <button
            type="button"
            (click)="activeFormat.set('sarif')"
            class="px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer"
            [class.bg-slate-800]="activeFormat() === 'sarif'"
            [class.text-white]="activeFormat() === 'sarif'"
            [class.text-slate-400]="activeFormat() !== 'sarif'"
          >
            SARIF v2.1.0
          </button>
          <button
            type="button"
            (click)="activeFormat.set('json')"
            class="px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer"
            [class.bg-slate-800]="activeFormat() === 'json'"
            [class.text-white]="activeFormat() === 'json'"
            [class.text-slate-400]="activeFormat() !== 'json'"
          >
            JSON
          </button>
          <button
            type="button"
            (click)="activeFormat.set('terminal')"
            class="px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer"
            [class.bg-slate-800]="activeFormat() === 'terminal'"
            [class.text-white]="activeFormat() === 'terminal'"
            [class.text-slate-400]="activeFormat() !== 'terminal'"
          >
            Terminal ANSI
          </button>
        </div>
      </div>

      <!-- GitHub Mock PR Shell -->
      @if (activeFormat() === 'markdown') {
        <div class="space-y-4">
          <!-- Mock PR Header Bar -->
          <div class="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="space-y-1">
              <div class="flex items-center gap-2">
                <span class="px-2 py-0.5 text-xs font-semibold rounded-md bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  Open
                </span>
                <h3 class="text-base font-bold text-white tracking-tight">
                  Add high-volume customer indexes and user foreign key #142
                </h3>
              </div>
              <div class="text-xs text-slate-400 flex items-center gap-2">
                <span>backend-eng wants to merge 1 commit into <code class="text-slate-300 font-mono">main</code> from <code class="text-slate-300 font-mono">feature/orders-idx</code></span>
              </div>
            </div>

            <button
              type="button"
              (click)="copyCurrentOutput()"
              class="px-3.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              <mat-icon class="text-sm">{{ copied() ? 'check' : 'content_copy' }}</mat-icon>
              {{ copied() ? 'Copied Markdown!' : 'Copy PR Markdown' }}
            </button>
          </div>

          <!-- Mock GitHub Check Run Card -->
          <div class="p-3.5 rounded-xl border flex items-center justify-between text-xs"
            [class.bg-red-950/30]="summary().errorsCount > 0"
            [class.border-red-500/30]="summary().errorsCount > 0"
            [class.bg-emerald-950/30]="summary().errorsCount === 0"
            [class.border-emerald-500/30]="summary().errorsCount === 0"
          >
            <div class="flex items-center gap-3">
              <div
                class="w-7 h-7 rounded-full flex items-center justify-center font-bold"
                [class.bg-red-500/20]="summary().errorsCount > 0"
                [class.text-red-400]="summary().errorsCount > 0"
                [class.bg-emerald-500/20]="summary().errorsCount === 0"
                [class.text-emerald-400]="summary().errorsCount === 0"
              >
                <mat-icon class="text-base">{{ summary().errorsCount > 0 ? 'close' : 'check' }}</mat-icon>
              </div>
              <div>
                <div class="font-bold text-white font-mono">
                  pg-lock-guard / ddl-security (pull_request)
                </div>
                <div class="text-slate-400 mt-0.5">
                  @if (summary().errorsCount > 0) {
                    Failing — {{ summary().violationsCount }} lock issues found ({{ summary().errorsCount }} blocking errors).
                  } @else {
                    Passing — Zero high-risk DDL locks detected.
                  }
                </div>
              </div>
            </div>

            <span class="text-slate-400 font-mono text-[11px]">82ms duration</span>
          </div>

          <!-- Mock Bot Comment Box -->
          <div class="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden shadow-sm">
            <!-- Comment Header -->
            <div class="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-xs">
              <div class="flex items-center gap-2.5">
                <div class="w-6 h-6 rounded-md bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold border border-emerald-500/30">
                  <mat-icon class="text-xs">shield</mat-icon>
                </div>
                <span class="font-bold text-white font-mono">pg-lock-guard[bot]</span>
                <span class="text-slate-500">commented 2 minutes ago</span>
                <span class="px-1.5 py-0.2 rounded text-[10px] bg-slate-800 text-slate-300 font-mono border border-slate-700">BOT</span>
              </div>
              <span class="text-slate-500 text-[11px] font-mono">GitHub Action v1.0.0</span>
            </div>

            <!-- Comment Body Rendered -->
            <div class="p-6 space-y-5 text-xs text-slate-200 leading-relaxed font-sans">
              <!-- Status Heading -->
              <div class="flex items-center gap-2 pb-3 border-b border-slate-800">
                <mat-icon class="text-lg" [class.text-red-400]="summary().errorsCount > 0" [class.text-emerald-400]="summary().errorsCount === 0">
                  {{ summary().errorsCount > 0 ? 'error' : 'check_circle' }}
                </mat-icon>
                <span class="text-sm font-bold text-white">
                  {{ summary().errorsCount > 0 ? 'High Risk DDL Locks Detected' : 'All DDL Checks Passed' }}
                </span>
                <span class="text-slate-500 font-mono">· db/migrations/20261216_orders_indexes.sql</span>
              </div>

              <!-- Context Quote -->
              <div class="p-3 rounded-lg bg-slate-950/80 border-l-4 border-amber-500 text-slate-300 space-y-1 font-mono text-[11px]">
                <div>File: <strong class="text-white">db/migrations/20261216_orders_indexes.sql</strong></div>
                <div>Highest Lock Triggered: <strong class="text-red-400">{{ summary().maxLockLevel }}</strong></div>
                <div>Tables Impacted: <strong class="text-white">{{ summary().tablesImpacted.join(', ') || 'orders' }}</strong></div>
                @if (!summary().hasLockTimeout) {
                  <div class="text-red-300 font-bold mt-1">
                    🚨 CRITICAL: Missing SET lock_timeout! Lock queue will stall production during peak traffic.
                  </div>
                }
              </div>

              <!-- Findings Table -->
              <div class="space-y-2">
                <div class="font-bold text-white text-xs uppercase tracking-wider font-mono">
                  Detected Violations ({{ summary().violationsCount }})
                </div>
                <div class="overflow-x-auto border border-slate-800 rounded-lg">
                  <table class="w-full text-left font-mono text-[11px]">
                    <thead class="bg-slate-950 text-slate-400 border-b border-slate-800">
                      <tr>
                        <th class="py-2 px-3">Rule</th>
                        <th class="py-2 px-3">Line</th>
                        <th class="py-2 px-3">Severity</th>
                        <th class="py-2 px-3">Lock Level</th>
                        <th class="py-2 px-3">Table</th>
                        <th class="py-2 px-3">Operation</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-800/80">
                      @for (v of summary().allViolations; track v.ruleId + v.line) {
                        <tr class="hover:bg-slate-800/30">
                          <td class="py-2 px-3 font-bold text-emerald-400">{{ v.ruleId }}</td>
                          <td class="py-2 px-3 text-slate-400">L{{ v.line }}</td>
                          <td class="py-2 px-3">
                            <span class="px-1.5 py-0.5 rounded text-[10px]" [class.bg-red-500/20]="v.severity === 'error'" [class.text-red-300]="v.severity === 'error'" [class.bg-amber-500/20]="v.severity === 'warning'" [class.text-amber-300]="v.severity === 'warning'">
                              {{ v.severity }}
                            </span>
                          </td>
                          <td class="py-2 px-3 text-red-400 font-bold">{{ v.lockLevel }}</td>
                          <td class="py-2 px-3 text-white">{{ v.table }}</td>
                          <td class="py-2 px-3 text-slate-300 font-sans">{{ v.title }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </div>

              <!-- Collapsible Remediation Details -->
              <div class="space-y-3 pt-2">
                <div class="font-bold text-white text-xs uppercase tracking-wider font-mono">
                  Remediation & Zero-Downtime Alternative
                </div>
                @for (v of summary().allViolations; track v.ruleId) {
                  <details class="group bg-slate-950 rounded-lg border border-slate-800 overflow-hidden" open>
                    <summary class="px-4 py-2.5 font-semibold text-slate-200 cursor-pointer hover:bg-slate-800/50 flex items-center justify-between text-xs">
                      <span>[{{ v.ruleId }}] {{ v.title }} (Line {{ v.line }})</span>
                      <mat-icon class="text-xs text-slate-400 group-open:rotate-180 transition-transform">expand_more</mat-icon>
                    </summary>
                    <div class="p-4 border-t border-slate-800/80 space-y-2.5 text-xs">
                      <div class="text-slate-400">{{ v.whyDangerous }}</div>
                      <div class="p-2.5 bg-slate-900 rounded font-mono text-[11px] text-emerald-300 whitespace-pre overflow-x-auto border border-emerald-500/20">
                        {{ v.suggestedSql }}
                      </div>
                    </div>
                  </details>
                }
              </div>
            </div>
          </div>
        </div>
      } @else {
        <!-- Raw Output View (SARIF / JSON / Terminal) -->
        <div class="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden shadow-sm">
          <div class="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-xs">
            <span class="font-mono text-slate-300 flex items-center gap-2">
              <mat-icon class="text-sm text-emerald-400">code</mat-icon>
              {{ activeFormat() === 'sarif' ? 'report.sarif' : activeFormat() === 'json' ? 'report.json' : 'terminal_stdout.txt' }}
            </span>
            <button
              type="button"
              (click)="copyCurrentOutput()"
              class="px-3 py-1 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <mat-icon class="text-xs">{{ copied() ? 'check' : 'content_copy' }}</mat-icon>
              {{ copied() ? 'Copied!' : 'Copy Code' }}
            </button>
          </div>

          <pre class="p-4 bg-slate-950 text-slate-300 font-mono text-xs overflow-x-auto max-h-[550px] leading-relaxed selection:bg-emerald-500/20">{{ currentOutputText() }}</pre>
        </div>
      }
    </div>
  `,
})
export class PrBotView {
  private analyzer = inject(SqlAnalyzer);
  private reporter = inject(PrReporter);

  activeFormat = signal<OutputFormat>('markdown');
  copied = signal<boolean>(false);

  sampleSql = signal<string>(MIGRATION_SAMPLES[0].sql);

  summary = computed(() => this.analyzer.analyze(this.sampleSql()));

  currentOutputText = computed(() => {
    const s = this.summary();
    const fmt = this.activeFormat();
    if (fmt === 'markdown') return this.reporter.generateMarkdownComment(s);
    if (fmt === 'sarif') return this.reporter.generateSarif(s);
    if (fmt === 'json') return this.reporter.generateJson(s);
    return this.reporter.generateTerminalOutput(s);
  });

  async copyCurrentOutput() {
    try {
      await navigator.clipboard.writeText(this.currentOutputText());
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      // fallback
    }
  }
}
