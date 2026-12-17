import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MIGRATION_SAMPLES, MigrationSample } from '../core/models/migration-samples';
import { LOCK_LEVEL_DETAILS, RuleViolation } from '../core/models/lock-rules.model';
import { SqlAnalyzer } from '../core/services/sql-analyzer';

@Component({
  selector: 'app-sql-analyzer-view',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Section Header -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div class="flex items-center gap-2 text-xs font-mono text-emerald-400 mb-1">
            <span>AST PARSER & RULES ENGINE</span>
            <span aria-hidden="true">·</span>
            <span>libpg_query 100% SPEC COMPATIBLE</span>
          </div>
          <h2 class="text-xl font-bold text-white tracking-tight">Interactive Migration Lock Linter</h2>
          <p class="text-sm text-slate-400 mt-1 max-w-3xl">
            Detect dangerous DDL statements before production release. Analyze lock escalation levels, table scans, and lock queue hazards in real-time.
          </p>
        </div>

        <div class="flex items-center gap-2">
          @if (summary().violationsCount > 0) {
            <button
              type="button"
              (click)="applyAllFixes()"
              class="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap"
            >
              <mat-icon class="text-sm">auto_fix_high</mat-icon>
              Auto-Apply Safe Fixes
            </button>
          }
          <button
            type="button"
            (click)="copySafeSql()"
            class="px-3.5 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <mat-icon class="text-sm">{{ copied() ? 'check' : 'content_copy' }}</mat-icon>
            {{ copied() ? 'Copied Safe SQL!' : 'Copy Safe Alternative' }}
          </button>
        </div>
      </div>

      <!-- Presets Selector Strip -->
      <div class="flex flex-col sm:flex-row sm:items-center gap-3 bg-slate-900/90 p-3 rounded-xl border border-slate-800">
        <span class="text-xs font-medium text-slate-400 shrink-0 flex items-center gap-1">
          <mat-icon class="text-xs text-slate-500">collections_bookmark</mat-icon>
          Load Preset:
        </span>
        <div class="flex items-center gap-2 overflow-x-auto flex-1 pb-1 sm:pb-0">
          @for (sample of samples; track sample.id) {
            <button
              type="button"
              (click)="loadSample(sample)"
              class="px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 border cursor-pointer"
              [class.bg-slate-800]="selectedSampleId() === sample.id"
              [class.border-emerald-500/50]="selectedSampleId() === sample.id && sample.category === 'dangerous'"
              [class.text-white]="selectedSampleId() === sample.id"
              [class.border-slate-800]="selectedSampleId() !== sample.id"
              [class.text-slate-400]="selectedSampleId() !== sample.id"
              [class.hover:text-slate-200]="selectedSampleId() !== sample.id"
              [class.hover:bg-slate-800/60]="selectedSampleId() !== sample.id"
            >
              {{ sample.name }}
            </button>
          }
        </div>
      </div>

      <!-- Two-Column Workspace Grid -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <!-- Left Column: SQL Editor (5/12 or 6/12) -->
        <div class="lg:col-span-6 space-y-4">
          <div class="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden shadow-sm">
            <!-- Editor Header -->
            <div class="px-4 py-2.5 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between text-xs">
              <div class="flex items-center gap-2 text-slate-300 font-mono">
                <mat-icon class="text-xs text-slate-500">terminal</mat-icon>
                <span>migration.sql</span>
                <span class="text-slate-600">·</span>
                <span class="text-slate-500">{{ lineCount() }} lines</span>
              </div>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  (click)="resetEditor()"
                  class="text-slate-400 hover:text-slate-200 transition-colors flex items-center gap-1 cursor-pointer"
                  title="Clear editor"
                >
                  <mat-icon class="text-xs">clear</mat-icon>
                  Clear
                </button>
              </div>
            </div>

            <!-- SQL Textarea with line numbers simulated -->
            <div class="relative flex min-h-[380px] bg-slate-950 font-mono text-xs">
              <!-- Line numbers gutter -->
              <div class="w-10 select-none py-3 text-right pr-3 text-slate-600 bg-slate-950/90 border-r border-slate-800/80">
                @for (num of lineNumbers(); track num) {
                  <div class="leading-5">{{ num }}</div>
                }
              </div>

              <!-- Textarea -->
              <textarea
                #sqlTextarea
                [value]="sqlContent()"
                (input)="onInput($event)"
                spellcheck="false"
                class="flex-1 p-3 bg-transparent text-slate-200 resize-y focus:outline-none leading-5 font-mono selection:bg-emerald-500/20 whitespace-pre"
                placeholder="-- Paste or write your PostgreSQL migration SQL here..."
                rows="18"
              ></textarea>
            </div>
          </div>

          <!-- Lock Timeout Warning Banner (if missing) -->
          @if (!summary().hasLockTimeout) {
            <div class="p-3.5 rounded-xl bg-red-950/40 border border-red-500/30 flex items-start justify-between gap-3 text-xs">
              <div class="flex items-start gap-2.5">
                <mat-icon class="text-red-400 shrink-0 text-base mt-0.5">warning</mat-icon>
                <div>
                  <div class="font-semibold text-red-200">Missing SET lock_timeout</div>
                  <div class="text-red-300/80 mt-0.5">
                    If this migration is queued behind active queries, all subsequent reads and writes will freeze until connection exhaustion.
                  </div>
                </div>
              </div>
              <button
                type="button"
                (click)="addLockTimeout()"
                class="px-2.5 py-1 font-semibold text-red-950 bg-red-300 hover:bg-white rounded transition-colors shrink-0 cursor-pointer"
              >
                + Add Timeout (2s)
              </button>
            </div>
          } @else {
            <div class="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/20 flex items-center gap-2 text-xs text-emerald-300">
              <mat-icon class="text-emerald-400 text-sm">verified</mat-icon>
              <span>Lock timeout configured: <strong class="font-mono text-white">{{ summary().lockTimeoutValue || '2s' }}</strong></span>
            </div>
          }
        </div>

        <!-- Right Column: Analysis Results & Violations (6/12) -->
        <div class="lg:col-span-6 space-y-4">
          <!-- KPI Summary Strip -->
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div class="p-3 rounded-xl bg-slate-900 border border-slate-800">
              <div class="text-[11px] text-slate-400 uppercase tracking-wider font-mono">Max Lock</div>
              <div class="text-sm font-bold font-mono mt-0.5 truncate" [class]="maxLockInfo().colorClass">
                {{ summary().maxLockLevel }}
              </div>
            </div>

            <div class="p-3 rounded-xl bg-slate-900 border border-slate-800">
              <div class="text-[11px] text-slate-400 uppercase tracking-wider font-mono">Violations</div>
              <div class="text-sm font-bold font-mono mt-0.5" [class.text-red-400]="summary().violationsCount > 0" [class.text-emerald-400]="summary().violationsCount === 0">
                {{ summary().violationsCount }} issues
              </div>
            </div>

            <div class="p-3 rounded-xl bg-slate-900 border border-slate-800">
              <div class="text-[11px] text-slate-400 uppercase tracking-wider font-mono">Blocks Writes</div>
              <div class="text-sm font-bold font-mono mt-0.5" [class.text-red-400]="summary().blocksWrites" [class.text-emerald-400]="!summary().blocksWrites">
                {{ summary().blocksWrites ? 'YES (Critical)' : 'NO' }}
              </div>
            </div>

            <div class="p-3 rounded-xl bg-slate-900 border border-slate-800">
              <div class="text-[11px] text-slate-400 uppercase tracking-wider font-mono">Blocks Reads</div>
              <div class="text-sm font-bold font-mono mt-0.5" [class.text-red-400]="summary().blocksReads" [class.text-emerald-400]="!summary().blocksReads">
                {{ summary().blocksReads ? 'YES (Severe)' : 'NO' }}
              </div>
            </div>
          </div>

          <!-- Violations List -->
          <div class="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden shadow-sm">
            <div class="px-4 py-3 bg-slate-950/70 border-b border-slate-800 flex items-center justify-between text-xs font-medium">
              <span class="text-slate-200 flex items-center gap-1.5">
                <mat-icon class="text-sm text-slate-400">rule</mat-icon>
                Inspection Findings ({{ summary().violationsCount }})
              </span>
              <span class="text-slate-400 font-mono text-[11px]">
                {{ summary().errorsCount }} Errors · {{ summary().warningsCount }} Warnings
              </span>
            </div>

            <div class="divide-y divide-slate-800/80 max-h-[460px] overflow-y-auto">
              @if (summary().violationsCount === 0) {
                <div class="p-8 text-center space-y-2">
                  <div class="w-10 h-10 rounded-full bg-emerald-500/10 text-emerald-400 flex items-center justify-center mx-auto">
                    <mat-icon>check_circle</mat-icon>
                  </div>
                  <div class="text-sm font-semibold text-white">Migration is Zero-Downtime Safe!</div>
                  <p class="text-xs text-slate-400 max-w-sm mx-auto">
                    No dangerous non-concurrent indexes, table rewrites, unvalidated constraints, or missing lock timeouts detected.
                  </p>
                </div>
              } @else {
                @for (v of summary().allViolations; track v.ruleId + v.line) {
                  <div class="p-4 space-y-2.5 transition-colors hover:bg-slate-800/30">
                    <div class="flex items-start justify-between gap-2">
                      <div class="flex items-center gap-2">
                        <span
                          class="px-2 py-0.5 text-[11px] font-mono font-bold rounded border"
                          [class.bg-red-500/10]="v.severity === 'error'"
                          [class.text-red-400]="v.severity === 'error'"
                          [class.border-red-500/30]="v.severity === 'error'"
                          [class.bg-amber-500/10]="v.severity === 'warning'"
                          [class.text-amber-400]="v.severity === 'warning'"
                          [class.border-amber-500/30]="v.severity === 'warning'"
                        >
                          {{ v.ruleId }}
                        </span>
                        <span class="text-xs font-mono text-slate-400">Line {{ v.line }}</span>
                        <span class="text-slate-600">·</span>
                        <span class="text-xs font-mono text-slate-300">Table: <strong class="text-white">{{ v.table }}</strong></span>
                      </div>

                      <span class="text-[11px] font-mono font-semibold" [class]="getLockColor(v.lockLevel)">
                        {{ v.lockLevel }}
                      </span>
                    </div>

                    <div class="text-xs font-semibold text-slate-100">
                      {{ v.title }}
                    </div>

                    <div class="text-xs text-slate-300 leading-relaxed">
                      {{ v.whyDangerous }}
                    </div>

                    <!-- Problematic Statement -->
                    <div class="p-2 rounded bg-slate-950/80 border border-slate-800/80 font-mono text-[11px] text-red-300 overflow-x-auto">
                      {{ v.statement }}
                    </div>

                    <!-- Safe Suggestion Box -->
                    <div class="space-y-1.5 pt-1">
                      <div class="text-[11px] font-semibold text-emerald-400 flex items-center justify-between">
                        <span>Safe Alternative:</span>
                        <button
                          type="button"
                          (click)="applySingleFix(v)"
                          class="text-[11px] font-medium text-emerald-300 hover:text-white underline cursor-pointer"
                        >
                          Replace in editor
                        </button>
                      </div>
                      <div class="p-2.5 rounded bg-emerald-950/20 border border-emerald-500/30 font-mono text-[11px] text-emerald-200 whitespace-pre overflow-x-auto">
                        {{ v.suggestedSql }}
                      </div>
                    </div>
                  </div>
                }
              }
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class SqlAnalyzerView {
  private analyzer = inject(SqlAnalyzer);

  samples = MIGRATION_SAMPLES;
  selectedSampleId = signal<string>('ecommerce_danger');
  sqlContent = signal<string>(MIGRATION_SAMPLES[0].sql);
  copied = signal<boolean>(false);

  // Emits when user wants to simulate current SQL in dynamic simulator tab
  simulateRequested = output<string>();

  summary = computed(() => this.analyzer.analyze(this.sqlContent()));

  lineCount = computed(() => this.sqlContent().split('\n').length);

  lineNumbers = computed(() => {
    const count = Math.max(1, this.lineCount());
    return Array.from({ length: count }, (_, i) => i + 1);
  });

  maxLockInfo = computed(() => LOCK_LEVEL_DETAILS[this.summary().maxLockLevel]);

  onInput(event: Event) {
    const val = (event.target as HTMLTextAreaElement).value;
    this.sqlContent.set(val);
  }

  loadSample(sample: MigrationSample) {
    this.selectedSampleId.set(sample.id);
    this.sqlContent.set(sample.sql);
  }

  resetEditor() {
    this.sqlContent.set('');
  }

  addLockTimeout() {
    const current = this.sqlContent();
    const timeoutHeader = `SET lock_timeout = '2s';\nSET statement_timeout = '30s';\n\n`;
    this.sqlContent.set(timeoutHeader + current);
  }

  applyAllFixes() {
    const safeSql = this.summary().safeAlternativeSql;
    this.sqlContent.set(safeSql);
  }

  applySingleFix(violation: RuleViolation) {
    const current = this.sqlContent();
    // If PG007, prepend timeout
    if (violation.ruleId === 'PG007') {
      this.addLockTimeout();
      return;
    }
    // Replace problematic statement with suggestedSql
    if (violation.statement && current.includes(violation.statement)) {
      this.sqlContent.set(current.replace(violation.statement, violation.suggestedSql));
    } else {
      // Fallback
      this.applyAllFixes();
    }
  }

  async copySafeSql() {
    const safe = this.summary().safeAlternativeSql;
    try {
      await navigator.clipboard.writeText(safe);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2200);
    } catch {
      // fallback
    }
  }

  getLockColor(level: string): string {
    return LOCK_LEVEL_DETAILS[level as keyof typeof LOCK_LEVEL_DETAILS]?.colorClass || 'text-slate-400';
  }
}
