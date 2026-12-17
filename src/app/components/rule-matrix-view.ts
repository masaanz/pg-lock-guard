import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { LOCK_RULES } from '../core/models/lock-rules.model';

@Component({
  selector: 'app-rule-matrix-view',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Section Header -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div class="flex items-center gap-2 text-xs font-mono text-emerald-400 mb-1">
            <span>BUILT-IN RULES ENGINE MATRIX</span>
            <span aria-hidden="true">·</span>
            <span>PG001 TO PG010 SPECIFICATION</span>
          </div>
          <h2 class="text-xl font-bold text-white tracking-tight">PostgreSQL DDL Lock Rules & Knowledge Base</h2>
          <p class="text-sm text-slate-400 mt-1 max-w-3xl">
            Detailed breakdown of dangerous migration patterns, lock escalation levels, underlying storage engine behavior, and zero-downtime safe alternatives.
          </p>
        </div>

        <!-- Search & Filter Controls -->
        <div class="flex items-center gap-2">
          <div class="relative">
            <mat-icon class="text-slate-500 text-sm absolute left-2.5 top-2.5">search</mat-icon>
            <input
              type="text"
              placeholder="Filter rules (e.g. index, type, PG001)..."
              [value]="searchQuery()"
              (input)="onSearch($event)"
              class="bg-slate-900 border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 w-56"
            />
          </div>
        </div>
      </div>

      <!-- Severity & Lock Level Filter Tabs -->
      <div class="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
        <button
          type="button"
          (click)="filterSeverity.set('all')"
          class="px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer border"
          [class.bg-slate-800]="filterSeverity() === 'all'"
          [class.text-white]="filterSeverity() === 'all'"
          [class.border-slate-700]="filterSeverity() === 'all'"
          [class.bg-slate-900]="filterSeverity() !== 'all'"
          [class.text-slate-400]="filterSeverity() !== 'all'"
          [class.border-slate-800]="filterSeverity() !== 'all'"
        >
          All Rules ({{ rules.length }})
        </button>
        <button
          type="button"
          (click)="filterSeverity.set('error')"
          class="px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer border"
          [class.bg-slate-800]="filterSeverity() === 'error'"
          [class.text-red-400]="filterSeverity() === 'error'"
          [class.border-red-500/40]="filterSeverity() === 'error'"
          [class.bg-slate-900]="filterSeverity() !== 'error'"
          [class.text-slate-400]="filterSeverity() !== 'error'"
          [class.border-slate-800]="filterSeverity() !== 'error'"
        >
          Errors (Critical Locks)
        </button>
        <button
          type="button"
          (click)="filterSeverity.set('warning')"
          class="px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer border"
          [class.bg-slate-800]="filterSeverity() === 'warning'"
          [class.text-amber-400]="filterSeverity() === 'warning'"
          [class.border-amber-500/40]="filterSeverity() === 'warning'"
          [class.bg-slate-900]="filterSeverity() !== 'warning'"
          [class.text-slate-400]="filterSeverity() !== 'warning'"
          [class.border-slate-800]="filterSeverity() !== 'warning'"
        >
          Warnings (Table Scans)
        </button>
      </div>

      <!-- Rules Cards Grid -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        @for (rule of filteredRules(); track rule.id) {
          <div class="bg-slate-900 rounded-xl border border-slate-800 p-5 space-y-4 hover:border-slate-700 transition-colors shadow-sm flex flex-col justify-between">
            <div class="space-y-3">
              <!-- Card Top Header -->
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center gap-2">
                  <span
                    class="px-2 py-0.5 text-xs font-mono font-bold rounded border"
                    [class.bg-red-500/10]="rule.severity === 'error'"
                    [class.text-red-400]="rule.severity === 'error'"
                    [class.border-red-500/30]="rule.severity === 'error'"
                    [class.bg-amber-500/10]="rule.severity === 'warning'"
                    [class.text-amber-400]="rule.severity === 'warning'"
                    [class.border-amber-500/30]="rule.severity === 'warning'"
                  >
                    {{ rule.id }}
                  </span>
                  <span class="text-xs font-mono text-slate-400">{{ rule.code }}</span>
                </div>

                <span
                  class="px-2 py-0.5 text-[11px] font-mono font-semibold rounded border"
                  [class.bg-red-500/10]="rule.triggeredLock === 'ACCESS_EXCLUSIVE'"
                  [class.text-red-400]="rule.triggeredLock === 'ACCESS_EXCLUSIVE'"
                  [class.border-red-500/30]="rule.triggeredLock === 'ACCESS_EXCLUSIVE'"
                  [class.bg-amber-500/10]="rule.triggeredLock !== 'ACCESS_EXCLUSIVE'"
                  [class.text-amber-400]="rule.triggeredLock !== 'ACCESS_EXCLUSIVE'"
                  [class.border-amber-500/30]="rule.triggeredLock !== 'ACCESS_EXCLUSIVE'"
                >
                  {{ rule.triggeredLock }}
                </span>
              </div>

              <!-- Title & Summary -->
              <div>
                <h3 class="text-sm font-bold text-white tracking-tight">{{ rule.title }}</h3>
                <p class="text-xs text-slate-300 mt-1 leading-relaxed">{{ rule.summary }}</p>
              </div>

              <!-- Why Dangerous -->
              <div class="p-3 rounded-lg bg-slate-950/70 border border-slate-800/80 text-xs space-y-1">
                <div class="font-semibold text-slate-200 flex items-center gap-1.5">
                  <mat-icon class="text-red-400 text-xs">error_outline</mat-icon>
                  Why this freezes production:
                </div>
                <p class="text-slate-400 leading-relaxed">{{ rule.whyDangerous }}</p>
              </div>

              <!-- Code Comparison Snippets -->
              <div class="space-y-2">
                <!-- Bad -->
                <div class="p-2.5 rounded bg-red-950/20 border border-red-500/30 font-mono text-[11px] text-red-300 overflow-x-auto whitespace-pre">
                  <span class="text-red-400 font-bold block mb-0.5">-- ❌ Dangerous Pattern</span>{{ rule.badSnippet }}
                </div>
                <!-- Safe -->
                <div class="p-2.5 rounded bg-emerald-950/20 border border-emerald-500/30 font-mono text-[11px] text-emerald-200 overflow-x-auto whitespace-pre">
                  <span class="text-emerald-400 font-bold block mb-0.5">-- ✅ Safe Zero-Downtime Alternative</span>{{ rule.safeSnippet }}
                </div>
              </div>
            </div>

            <!-- Footer: Tool Quirks & PG Version -->
            <div class="pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400 font-mono">
              <span>Versions: <strong class="text-slate-300">{{ rule.postgresVersions }}</strong></span>
              @if (rule.toolQuirks?.prisma || rule.toolQuirks?.goose) {
                <span class="text-emerald-400 flex items-center gap-1">
                  <mat-icon class="text-xs">info</mat-icon>
                  Has Migration Tool Quirks
                </span>
              }
            </div>
          </div>
        }
      </div>

      <!-- Why Not X Comparison Matrix -->
      <div class="mt-10 bg-slate-900 rounded-xl border border-slate-800 p-6 space-y-4">
        <div>
          <div class="flex items-center gap-2 text-xs font-mono text-emerald-400 mb-1">
            <span>TOOLING COMPARISON</span>
            <span aria-hidden="true">·</span>
            <span>OBJECTIVE BENCHMARK</span>
          </div>
          <h3 class="text-lg font-bold text-white tracking-tight">Why Not X? (Comparison with Other Solutions)</h3>
          <p class="text-xs text-slate-400 mt-1 max-w-3xl">
            How pg-lock-guard compares against strong_migrations (Ruby/Rails only), squawk (Node.js linter), and manual human DBA review.
          </p>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs font-mono">
            <thead class="bg-slate-950 text-slate-400 border-b border-slate-800 text-[11px]">
              <tr>
                <th class="py-3 px-4">Evaluation Metric</th>
                <th class="py-3 px-4 text-emerald-400">pg-lock-guard</th>
                <th class="py-3 px-4">strong_migrations</th>
                <th class="py-3 px-4">squawk</th>
                <th class="py-3 px-4">Manual DBA Review</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/60 text-slate-300">
              <tr class="hover:bg-slate-800/30">
                <td class="py-3 px-4 font-semibold text-white">Runtime Architecture</td>
                <td class="py-3 px-4 text-emerald-400 font-bold">Single Go Binary (Static)</td>
                <td class="py-3 px-4">Ruby Gem (Rails only)</td>
                <td class="py-3 px-4">Node.js (npm package)</td>
                <td class="py-3 px-4">Human eyes</td>
              </tr>
              <tr class="hover:bg-slate-800/30">
                <td class="py-3 px-4 font-semibold text-white">Parser Accuracy</td>
                <td class="py-3 px-4 text-emerald-400 font-bold">100% (libpg_query C AST)</td>
                <td class="py-3 px-4">Ruby ActiveSupport AST</td>
                <td class="py-3 px-4">JS PG-Parser / RegEx</td>
                <td class="py-3 px-4">Vulnerable to oversight</td>
              </tr>
              <tr class="hover:bg-slate-800/30">
                <td class="py-3 px-4 font-semibold text-white">CI/CD Execution Time</td>
                <td class="py-3 px-4 text-emerald-400 font-bold">&lt; 80 milliseconds</td>
                <td class="py-3 px-4">Requires Ruby VM startup</td>
                <td class="py-3 px-4">Requires Node runtime</td>
                <td class="py-3 px-4">Hours to Days delay</td>
              </tr>
              <tr class="hover:bg-slate-800/30">
                <td class="py-3 px-4 font-semibold text-white">Dynamic Lock Simulator</td>
                <td class="py-3 px-4 text-emerald-400 font-bold">✅ Yes (pg_locks + Dry-Run)</td>
                <td class="py-3 px-4">❌ No (Rails runtime only)</td>
                <td class="py-3 px-4">❌ No (Static only)</td>
                <td class="py-3 px-4">❌ High blast risk</td>
              </tr>
              <tr class="hover:bg-slate-800/30">
                <td class="py-3 px-4 font-semibold text-white">Migration Tool Support</td>
                <td class="py-3 px-4 text-emerald-400 font-bold">✅ Goose, Flyway, Prisma, Drizzle, Raw</td>
                <td class="py-3 px-4">❌ Ruby on Rails only</td>
                <td class="py-3 px-4">⚠️ Partial</td>
                <td class="py-3 px-4">✅ Any</td>
              </tr>
              <tr class="hover:bg-slate-800/30">
                <td class="py-3 px-4 font-semibold text-white">GitHub SARIF & PR Bot</td>
                <td class="py-3 px-4 text-emerald-400 font-bold">✅ Built-in SARIF & PR Action</td>
                <td class="py-3 px-4">❌ No</td>
                <td class="py-3 px-4">⚠️ Third-party wrapper</td>
                <td class="py-3 px-4">Manual PR comments</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
})
export class RuleMatrixView {
  rules = LOCK_RULES;
  searchQuery = signal<string>('');
  filterSeverity = signal<'all' | 'error' | 'warning'>('all');

  filteredRules = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const sev = this.filterSeverity();

    return this.rules.filter((r) => {
      if (sev !== 'all' && r.severity !== sev) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q) ||
        r.triggeredLock.toLowerCase().includes(q)
      );
    });
  });

  onSearch(event: Event) {
    const val = (event.target as HTMLInputElement).value;
    this.searchQuery.set(val);
  }
}
