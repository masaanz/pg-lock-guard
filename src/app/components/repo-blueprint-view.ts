import {
  ChangeDetectionStrategy,
  Component,
  computed,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { REPOSITORY_FILES, RepoFile } from '../core/models/repo-blueprint';

@Component({
  selector: 'app-repo-blueprint-view',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Section Header -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div class="flex items-center gap-2 text-xs font-mono text-emerald-400 mb-1">
            <span>REPOSITORY BLUEPRINT & ARCHITECTURE SPEC</span>
            <span aria-hidden="true">·</span>
            <span>GO & GITHUB ACTION TREE</span>
          </div>
          <h2 class="text-xl font-bold text-white tracking-tight">GitHub Repository Structure & Config Generator</h2>
          <p class="text-sm text-slate-400 mt-1 max-w-3xl">
            Explore the complete production-grade Go codebase blueprint, GitHub Action setup, and generate a customized <code class="text-emerald-400 font-mono">.pglockguard.yml</code>.
          </p>
        </div>

        <!-- Mode Switcher -->
        <div class="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
          <button
            type="button"
            (click)="activeView.set('tree')"
            class="px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer"
            [class.bg-slate-800]="activeView() === 'tree'"
            [class.text-white]="activeView() === 'tree'"
            [class.text-slate-400]="activeView() !== 'tree'"
          >
            Repo File Tree
          </button>
          <button
            type="button"
            (click)="activeView.set('config_gen')"
            class="px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer"
            [class.bg-slate-800]="activeView() === 'config_gen'"
            [class.text-white]="activeView() === 'config_gen'"
            [class.text-slate-400]="activeView() !== 'config_gen'"
          >
            Config Generator (.yml)
          </button>
          <button
            type="button"
            (click)="activeView.set('roadmap')"
            class="px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer"
            [class.bg-slate-800]="activeView() === 'roadmap'"
            [class.text-white]="activeView() === 'roadmap'"
            [class.text-slate-400]="activeView() !== 'roadmap'"
          >
            Roadmap (Phases 1–4)
          </button>
        </div>
      </div>

      <!-- VIEW 1: REPOSITORY FILE TREE & VIEWER -->
      @if (activeView() === 'tree') {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <!-- Left: File Tree Browser (4/12) -->
          <div class="lg:col-span-4 bg-slate-900 rounded-xl border border-slate-800 overflow-hidden shadow-sm">
            <div class="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-xs font-mono text-slate-300">
              <span class="flex items-center gap-2">
                <mat-icon class="text-sm text-emerald-400">folder_open</mat-icon>
                pg-migration-lock-guard/
              </span>
              <span class="text-slate-500">{{ files.length }} files</span>
            </div>

            <div class="p-2 space-y-1 max-h-[560px] overflow-y-auto font-mono text-xs">
              @for (file of files; track file.path) {
                <button
                  type="button"
                  (click)="selectFile(file)"
                  class="w-full text-left px-3 py-2 rounded-lg flex items-center justify-between transition-colors cursor-pointer"
                  [class.bg-slate-800]="selectedFile().path === file.path"
                  [class.text-white]="selectedFile().path === file.path"
                  [class.text-slate-400]="selectedFile().path !== file.path"
                  [class.hover:bg-slate-800/60]="selectedFile().path !== file.path"
                  [class.hover:text-slate-200]="selectedFile().path !== file.path"
                >
                  <div class="flex items-center gap-2 truncate">
                    <mat-icon class="text-xs" [class.text-sky-400]="file.language === 'go'" [class.text-amber-400]="file.language === 'yaml'" [class.text-emerald-400]="file.language === 'markdown'">
                      {{ getFileIcon(file.language) }}
                    </mat-icon>
                    <span class="truncate">{{ file.path }}</span>
                  </div>

                  <span class="text-[10px] text-slate-500 uppercase shrink-0 ml-2">{{ file.language }}</span>
                </button>
              }
            </div>
          </div>

          <!-- Right: Code Viewer (8/12) -->
          <div class="lg:col-span-8 bg-slate-900 rounded-xl border border-slate-800 overflow-hidden shadow-sm">
            <div class="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-xs">
              <div class="space-y-0.5">
                <div class="flex items-center gap-2 font-mono text-slate-200">
                  <mat-icon class="text-sm text-emerald-400">description</mat-icon>
                  <span class="font-bold">{{ selectedFile().path }}</span>
                </div>
                <div class="text-[11px] text-slate-400 font-sans">
                  {{ selectedFile().description }}
                </div>
              </div>

              <button
                type="button"
                (click)="copyCode()"
                class="px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <mat-icon class="text-sm">{{ copied() ? 'check' : 'content_copy' }}</mat-icon>
                {{ copied() ? 'Copied File!' : 'Copy File' }}
              </button>
            </div>

            <pre class="p-4 bg-slate-950 text-slate-300 font-mono text-xs overflow-x-auto max-h-[550px] leading-relaxed selection:bg-emerald-500/20 whitespace-pre">{{ selectedFile().content }}</pre>
          </div>
        </div>
      }

      <!-- VIEW 2: INTERACTIVE CONFIG GENERATOR (.pglockguard.yml) -->
      @if (activeView() === 'config_gen') {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <!-- Left: Config Controls (5/12) -->
          <div class="lg:col-span-5 bg-slate-900 rounded-xl border border-slate-800 p-5 space-y-5 shadow-sm">
            <div class="border-b border-slate-800 pb-3">
              <h3 class="text-sm font-bold text-white tracking-tight">Configuration Parameters</h3>
              <p class="text-xs text-slate-400 mt-0.5">Customize rule severity, thresholds, and target framework.</p>
            </div>

            <!-- Target Postgres Version -->
            <div>
              <label for="cfg-pg-version-select" class="block text-xs font-mono text-slate-400 mb-1.5">PostgreSQL Version</label>
              <select
                id="cfg-pg-version-select"
                [value]="cfgPgVersion()"
                (change)="cfgPgVersion.set($any($event.target).value)"
                class="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
              >
                <option value="16">PostgreSQL 16 (Current LTS)</option>
                <option value="15">PostgreSQL 15</option>
                <option value="14">PostgreSQL 14</option>
                <option value="13">PostgreSQL 13</option>
                <option value="12">PostgreSQL 12</option>
              </select>
            </div>

            <!-- Migration Tool Preset -->
            <div>
              <label for="cfg-tool-select" class="block text-xs font-mono text-slate-400 mb-1.5">Migration Framework</label>
              <select
                id="cfg-tool-select"
                [value]="cfgTool()"
                (change)="cfgTool.set($any($event.target).value)"
                class="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
              >
                <option value="auto">auto (Detect Goose / Flyway / Prisma / Migrate)</option>
                <option value="goose">Goose (pressly/goose)</option>
                <option value="golang-migrate">Golang-Migrate</option>
                <option value="prisma">Prisma Migrate</option>
                <option value="flyway">Flyway</option>
                <option value="raw">Raw SQL files</option>
              </select>
            </div>

            <!-- Rules Toggles -->
            <div class="space-y-3 pt-2 border-t border-slate-800">
              <div class="text-xs font-bold text-white font-mono uppercase tracking-wider">Active Rules</div>

              <!-- PG007: require_lock_timeout -->
              <div class="flex items-center justify-between p-2.5 rounded bg-slate-950 border border-slate-800">
                <div>
                  <div class="text-xs font-semibold text-white">require_lock_timeout (PG007)</div>
                  <div class="text-[11px] text-slate-400">Enforce max 2s lock timeout</div>
                </div>
                <input
                  type="checkbox"
                  [checked]="cfgRequireLockTimeout()"
                  (change)="cfgRequireLockTimeout.set($any($event.target).checked)"
                  class="accent-emerald-500 w-4 h-4 cursor-pointer"
                />
              </div>

              <!-- PG001: concurrent_index -->
              <div class="flex items-center justify-between p-2.5 rounded bg-slate-950 border border-slate-800">
                <div>
                  <div class="text-xs font-semibold text-white">concurrent_index (PG001)</div>
                  <div class="text-[11px] text-slate-400">Block CREATE INDEX without CONCURRENTLY</div>
                </div>
                <input
                  type="checkbox"
                  [checked]="cfgConcurrentIndex()"
                  (change)="cfgConcurrentIndex.set($any($event.target).checked)"
                  class="accent-emerald-500 w-4 h-4 cursor-pointer"
                />
              </div>

              <!-- PG003 & PG004: not_valid_constraint -->
              <div class="flex items-center justify-between p-2.5 rounded bg-slate-950 border border-slate-800">
                <div>
                  <div class="text-xs font-semibold text-white">not_valid_constraint (PG003/004)</div>
                  <div class="text-[11px] text-slate-400">Require NOT VALID on FK and CHECK</div>
                </div>
                <input
                  type="checkbox"
                  [checked]="cfgNotValidConstraint()"
                  (change)="cfgNotValidConstraint.set($any($event.target).checked)"
                  class="accent-emerald-500 w-4 h-4 cursor-pointer"
                />
              </div>

              <!-- PG006: alter_column_type -->
              <div class="flex items-center justify-between p-2.5 rounded bg-slate-950 border border-slate-800">
                <div>
                  <div class="text-xs font-semibold text-white">alter_column_type (PG006)</div>
                  <div class="text-[11px] text-slate-400">Disallow column type rewrites</div>
                </div>
                <input
                  type="checkbox"
                  [checked]="cfgAlterColumnType()"
                  (change)="cfgAlterColumnType.set($any($event.target).checked)"
                  class="accent-emerald-500 w-4 h-4 cursor-pointer"
                />
              </div>
            </div>

            <!-- Dynamic Simulator Settings -->
            <div class="space-y-3 pt-2 border-t border-slate-800">
              <div class="text-xs font-bold text-white font-mono uppercase tracking-wider">Dynamic Simulator</div>
              <div class="flex items-center justify-between">
                <span class="text-xs text-slate-300">Enable Pre-flight Dry Run in CI</span>
                <input
                  type="checkbox"
                  [checked]="cfgSimulatorEnabled()"
                  (change)="cfgSimulatorEnabled.set($any($event.target).checked)"
                  class="accent-emerald-500 w-4 h-4 cursor-pointer"
                />
              </div>
            </div>
          </div>

          <!-- Right: Generated YAML (7/12) -->
          <div class="lg:col-span-7 bg-slate-900 rounded-xl border border-slate-800 overflow-hidden shadow-sm">
            <div class="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-xs">
              <span class="font-mono text-slate-300 flex items-center gap-2">
                <mat-icon class="text-sm text-emerald-400">settings</mat-icon>
                .pglockguard.yml
              </span>
              <button
                type="button"
                (click)="copyYaml()"
                class="px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <mat-icon class="text-sm">{{ yamlCopied() ? 'check' : 'content_copy' }}</mat-icon>
                {{ yamlCopied() ? 'Copied YAML!' : 'Copy Config' }}
              </button>
            </div>

            <pre class="p-4 bg-slate-950 text-emerald-300 font-mono text-xs overflow-x-auto max-h-[550px] leading-relaxed selection:bg-emerald-500/20 whitespace-pre">{{ generatedYaml() }}</pre>
          </div>
        </div>
      }

      <!-- VIEW 3: ROADMAP & PHASED DELIVERY (PHASES 1–4) -->
      @if (activeView() === 'roadmap') {
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <!-- Phase 1 -->
          <div class="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-3 shadow-sm">
            <div class="flex items-center justify-between">
              <span class="text-xs font-mono font-bold text-emerald-400">PHASE 1 · WEEKS 1–2</span>
              <span class="px-2 py-0.5 text-[11px] font-mono rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">MVP RELEASED</span>
            </div>
            <h4 class="text-base font-bold text-white tracking-tight">Static AST Analyzer & CLI</h4>
            <ul class="text-xs text-slate-300 space-y-2 leading-relaxed">
              <li class="flex items-start gap-2">
                <mat-icon class="text-xs text-emerald-400 mt-0.5">check_circle</mat-icon>
                <span>Initialize Go 1.22 project & <code class="text-slate-200 font-mono">pganalyze/pg_query_go</code> AST bindings.</span>
              </li>
              <li class="flex items-start gap-2">
                <mat-icon class="text-xs text-emerald-400 mt-0.5">check_circle</mat-icon>
                <span>Implement 5 core priority rules: PG001, PG002, PG003, PG004, and PG007.</span>
              </li>
              <li class="flex items-start gap-2">
                <mat-icon class="text-xs text-emerald-400 mt-0.5">check_circle</mat-icon>
                <span>Terminal colored output showing line numbers, lock severity, and exact remediation SQL.</span>
              </li>
            </ul>
          </div>

          <!-- Phase 2 -->
          <div class="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-3 shadow-sm">
            <div class="flex items-center justify-between">
              <span class="text-xs font-mono font-bold text-sky-400">PHASE 2 · WEEK 3</span>
              <span class="px-2 py-0.5 text-[11px] font-mono rounded bg-sky-500/10 text-sky-400 border border-sky-500/30">CI/CD & SARIF</span>
            </div>
            <h4 class="text-base font-bold text-white tracking-tight">GitHub Action & PR Bot</h4>
            <ul class="text-xs text-slate-300 space-y-2 leading-relaxed">
              <li class="flex items-start gap-2">
                <mat-icon class="text-xs text-sky-400 mt-0.5">check_circle</mat-icon>
                <span>Official <code class="text-slate-200 font-mono">action.yml</code> with automated PR commenting bot.</span>
              </li>
              <li class="flex items-start gap-2">
                <mat-icon class="text-xs text-sky-400 mt-0.5">check_circle</mat-icon>
                <span><code class="text-slate-200 font-mono">--git-diff</code> flag to only scan migration files modified in PR.</span>
              </li>
              <li class="flex items-start gap-2">
                <mat-icon class="text-xs text-sky-400 mt-0.5">check_circle</mat-icon>
                <span>Native SARIF v2.1.0 output for GitHub Security Code Scanning tab.</span>
              </li>
            </ul>
          </div>

          <!-- Phase 3 -->
          <div class="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-3 shadow-sm">
            <div class="flex items-center justify-between">
              <span class="text-xs font-mono font-bold text-purple-400">PHASE 3 · WEEKS 4–5</span>
              <span class="px-2 py-0.5 text-[11px] font-mono rounded bg-purple-500/10 text-purple-400 border border-purple-500/30">DRY-RUN SIMULATOR</span>
            </div>
            <h4 class="text-base font-bold text-white tracking-tight">Dynamic Lock Simulator</h4>
            <ul class="text-xs text-slate-300 space-y-2 leading-relaxed">
              <li class="flex items-start gap-2">
                <mat-icon class="text-xs text-purple-400 mt-0.5">check_circle</mat-icon>
                <span>Integrate <code class="text-slate-200 font-mono">testcontainers-go</code> and <code class="text-slate-200 font-mono">jackc/pgx/v5</code>.</span>
              </li>
              <li class="flex items-start gap-2">
                <mat-icon class="text-xs text-purple-400 mt-0.5">check_circle</mat-icon>
                <span>Execute migrations in isolated rolled-back transactions with real-time <code class="text-slate-200 font-mono">pg_locks</code> inspection.</span>
              </li>
              <li class="flex items-start gap-2">
                <mat-icon class="text-xs text-purple-400 mt-0.5">check_circle</mat-icon>
                <span>Calculate blast-radius impact and warn when tables exceed 100k rows.</span>
              </li>
            </ul>
          </div>

          <!-- Phase 4 -->
          <div class="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-3 shadow-sm">
            <div class="flex items-center justify-between">
              <span class="text-xs font-mono font-bold text-amber-400">PHASE 4 · WEEKS 6+</span>
              <span class="px-2 py-0.5 text-[11px] font-mono rounded bg-amber-500/10 text-amber-400 border border-amber-500/30">ECOSYSTEM</span>
            </div>
            <h4 class="text-base font-bold text-white tracking-tight">Tooling Ecosystem & Polish</h4>
            <ul class="text-xs text-slate-300 space-y-2 leading-relaxed">
              <li class="flex items-start gap-2">
                <mat-icon class="text-xs text-amber-400 mt-0.5">check_circle</mat-icon>
                <span>Auto-detection of Goose, Flyway, Prisma, Golang-Migrate, Liquibase, and Atlas.</span>
              </li>
              <li class="flex items-start gap-2">
                <mat-icon class="text-xs text-amber-400 mt-0.5">check_circle</mat-icon>
                <span><code class="text-slate-200 font-mono">pglockguard explain &lt;RULE_ID&gt;</code> for in-depth CLI learning.</span>
              </li>
              <li class="flex items-start gap-2">
                <mat-icon class="text-xs text-amber-400 mt-0.5">check_circle</mat-icon>
                <span>Pre-packaged Homebrew tap, Docker images, and GoReleaser artifacts.</span>
              </li>
            </ul>
          </div>
        </div>
      }
    </div>
  `,
})
export class RepoBlueprintView {
  files = REPOSITORY_FILES;
  selectedFile = signal<RepoFile>(REPOSITORY_FILES[0]);
  activeView = signal<'tree' | 'config_gen' | 'roadmap'>('tree');
  copied = signal<boolean>(false);
  yamlCopied = signal<boolean>(false);

  // Configurator signals
  cfgPgVersion = signal<string>('16');
  cfgTool = signal<string>('auto');
  cfgRequireLockTimeout = signal<boolean>(true);
  cfgConcurrentIndex = signal<boolean>(true);
  cfgNotValidConstraint = signal<boolean>(true);
  cfgAlterColumnType = signal<boolean>(true);
  cfgSimulatorEnabled = signal<boolean>(false);

  generatedYaml = computed(() => {
    return `version: 1
postgres_version: "${this.cfgPgVersion()}"
migration_tool: "${this.cfgTool()}" # auto | golang-migrate | goose | flyway | prisma | raw

rules:
  require_lock_timeout:
    enabled: ${this.cfgRequireLockTimeout()}
    max_timeout: "2s"
    severity: "error"

  concurrent_index:
    enabled: ${this.cfgConcurrentIndex()}
    severity: "error"

  not_valid_constraint:
    enabled: ${this.cfgNotValidConstraint()}
    severity: "warning"

  alter_column_type:
    enabled: ${this.cfgAlterColumnType()}
    severity: "error"

  alter_column_not_null:
    enabled: true
    severity: "error"

  disallow_vacuum_full:
    enabled: true
    severity: "error"

  volatile_default:
    enabled: true
    severity: "error"

ignore_paths:
  - "migrations/000001_init_schema.sql"
  - "seeds/**"

simulator:
  enabled: ${this.cfgSimulatorEnabled()}
  large_table_threshold_rows: 100000
  staging_dsn_env: "PG_LOCK_GUARD_STAGING_DSN"
`;
  });

  selectFile(file: RepoFile) {
    this.selectedFile.set(file);
  }

  async copyCode() {
    try {
      await navigator.clipboard.writeText(this.selectedFile().content);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      // fallback
    }
  }

  async copyYaml() {
    try {
      await navigator.clipboard.writeText(this.generatedYaml());
      this.yamlCopied.set(true);
      setTimeout(() => this.yamlCopied.set(false), 2000);
    } catch {
      // fallback
    }
  }

  getFileIcon(lang: string): string {
    if (lang === 'go') return 'terminal';
    if (lang === 'yaml') return 'tune';
    if (lang === 'markdown') return 'article';
    return 'code';
  }
}
