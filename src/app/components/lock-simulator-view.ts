import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { LOCK_CONFLICT_MATRIX, LockLevel } from '../core/models/lock-rules.model';
import { LockSimulator, SimulationResult } from '../core/services/lock-simulator';

@Component({
  selector: 'app-lock-simulator-view',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Section Header -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div class="flex items-center gap-2 text-xs font-mono text-emerald-400 mb-1">
            <span>PRE-FLIGHT DRY-RUN & SYSTEM CATALOG INSPECTOR</span>
            <span aria-hidden="true">·</span>
            <span>pg_locks REAL-TIME RECONSTRUCTION</span>
          </div>
          <h2 class="text-xl font-bold text-white tracking-tight">Dynamic PostgreSQL Lock Queue Simulator</h2>
          <p class="text-sm text-slate-400 mt-1 max-w-3xl">
            Simulate migration DDL against an ephemeral staging container or replica metadata. Watch how an <code class="text-red-300 font-mono">ACCESS EXCLUSIVE</code> lock causes cascading connection pool exhaustion when lock queues stall.
          </p>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            (click)="toggleLockTimeout()"
            class="px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap border"
            [class.bg-emerald-600]="hasLockTimeout()"
            [class.text-white]="hasLockTimeout()"
            [class.border-emerald-500]="hasLockTimeout()"
            [class.bg-slate-800]="!hasLockTimeout()"
            [class.text-slate-300]="!hasLockTimeout()"
            [class.border-slate-700]="!hasLockTimeout()"
          >
            <mat-icon class="text-sm">{{ hasLockTimeout() ? 'lock_clock' : 'timer_off' }}</mat-icon>
            {{ hasLockTimeout() ? 'lock_timeout: ENABLED (2s)' : 'lock_timeout: DISABLED (Danger)' }}
          </button>

          <button
            type="button"
            (click)="runSimulation()"
            class="px-4 py-2 text-xs font-semibold text-slate-900 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap"
          >
            <mat-icon class="text-sm">play_arrow</mat-icon>
            Run Dry-Run Simulation
          </button>
        </div>
      </div>

      <!-- Simulation Parameter Controls Bar -->
      <div class="bg-slate-900 p-4 rounded-xl border border-slate-800 grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
        <!-- Target Table Preset -->
        <div>
          <label for="target-table-select" class="block text-xs font-mono text-slate-400 mb-1.5">Target Table</label>
          <select
            id="target-table-select"
            [value]="selectedTable()"
            (change)="onTableChange($event)"
            class="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
          >
            <option value="orders">orders (5,200,000 rows · High Writes)</option>
            <option value="users">users (12,400,000 rows · Auth Critical)</option>
            <option value="audit_logs">audit_logs (45,000,000 rows · Huge Volume)</option>
            <option value="products">products (350,000 rows · Read Heavy)</option>
          </select>
        </div>

        <!-- DDL Statement Type -->
        <div class="md:col-span-2">
          <label for="ddl-operation-select" class="block text-xs font-mono text-slate-400 mb-1.5">DDL Operation Under Test</label>
          <select
            id="ddl-operation-select"
            [value]="selectedDdlType()"
            (change)="onDdlChange($event)"
            class="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
          >
            <option value="alter_not_null">ALTER TABLE orders ALTER COLUMN status SET NOT NULL (ACCESS EXCLUSIVE)</option>
            <option value="create_index_non_concurrent">CREATE INDEX idx_orders_customer ON orders (customer_id) (SHARE Lock)</option>
            <option value="create_index_concurrent">CREATE INDEX CONCURRENTLY idx_orders_customer ON orders (...) (Safe)</option>
            <option value="foreign_key_no_not_valid">ALTER TABLE orders ADD CONSTRAINT fk_user FOREIGN KEY (...) (SHARE ROW EXCLUSIVE)</option>
            <option value="vacuum_full">VACUUM FULL orders (Total Rewrite · ACCESS EXCLUSIVE)</option>
          </select>
        </div>

        <!-- Simulated Active Traffic Rate -->
        <div>
          <label for="traffic-rate-slider" class="block text-xs font-mono text-slate-400 mb-1.5 flex justify-between">
            <span>Concurrent Traffic</span>
            <span class="text-emerald-400">{{ simulatedTps() }} req/s</span>
          </label>
          <input
            id="traffic-rate-slider"
            type="range"
            min="100"
            max="2500"
            step="100"
            [value]="simulatedTps()"
            (input)="onTpsChange($event)"
            class="w-full accent-emerald-500 cursor-pointer"
          />
        </div>
      </div>

      <!-- Outage Risk & Impact Hero Metrics -->
      <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
        <!-- Outage Risk Status -->
        <div
          class="p-4 rounded-xl border flex flex-col justify-between"
          [class.bg-red-950/30]="simulation().cascadingOutageRisk === 'CRITICAL'"
          [class.border-red-500/40]="simulation().cascadingOutageRisk === 'CRITICAL'"
          [class.bg-amber-950/30]="simulation().cascadingOutageRisk === 'HIGH'"
          [class.border-amber-500/40]="simulation().cascadingOutageRisk === 'HIGH'"
          [class.bg-emerald-950/30]="simulation().cascadingOutageRisk === 'LOW'"
          [class.border-emerald-500/40]="simulation().cascadingOutageRisk === 'LOW'"
        >
          <div>
            <div class="text-[11px] font-mono text-slate-400 uppercase tracking-wider">Cascading Outage Risk</div>
            <div
              class="text-xl font-bold font-mono mt-1"
              [class.text-red-400]="simulation().cascadingOutageRisk === 'CRITICAL'"
              [class.text-amber-400]="simulation().cascadingOutageRisk === 'HIGH'"
              [class.text-emerald-400]="simulation().cascadingOutageRisk === 'LOW'"
            >
              {{ simulation().cascadingOutageRisk }}
            </div>
          </div>
          <div class="text-xs text-slate-300 mt-2">
            @if (simulation().cascadingOutageRisk === 'CRITICAL') {
              Lock queue blocks all read/write queries. Severe risk of app-wide outage.
            } @else if (simulation().cascadingOutageRisk === 'HIGH') {
              Blocks write queries or holds long scan.
            } @else {
              Lock timeout protects against unbounded lock queues.
            }
          </div>
        </div>

        <!-- Connection Pool Saturation -->
        <div class="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col justify-between">
          <div>
            <div class="text-[11px] font-mono text-slate-400 uppercase tracking-wider">Pool Saturation Risk</div>
            <div class="text-xl font-bold font-mono mt-1 text-white">
              {{ simulation().connectionPoolImpactPercent }}%
            </div>
          </div>
          <div class="w-full bg-slate-800 h-2 rounded-full overflow-hidden mt-2">
            <div
              class="h-full rounded-full transition-all duration-500"
              [style.width.%]="simulation().connectionPoolImpactPercent"
              [class.bg-red-500]="simulation().connectionPoolImpactPercent > 70"
              [class.bg-amber-500]="simulation().connectionPoolImpactPercent <= 70 && simulation().connectionPoolImpactPercent > 30"
              [class.bg-emerald-500]="simulation().connectionPoolImpactPercent <= 30"
            ></div>
          </div>
        </div>

        <!-- Blocked Queries in Lock Queue -->
        <div class="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col justify-between">
          <div>
            <div class="text-[11px] font-mono text-slate-400 uppercase tracking-wider">Blocked Queries in Queue</div>
            <div class="text-xl font-bold font-mono mt-1" [class.text-red-400]="simulation().blockedQueriesInQueue > 0" [class.text-emerald-400]="simulation().blockedQueriesInQueue === 0">
              {{ simulation().blockedQueriesInQueue }} queries
            </div>
          </div>
          <div class="text-xs text-slate-400 mt-2 font-mono">
            At {{ simulatedTps() }} queries/sec arrival rate
          </div>
        </div>

        <!-- Table Metrics -->
        <div class="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col justify-between">
          <div>
            <div class="text-[11px] font-mono text-slate-400 uppercase tracking-wider">Table Row Count & Size</div>
            <div class="text-xl font-bold font-mono mt-1 text-white">
              {{ simulation().tableRows.toLocaleString() }} rows
            </div>
          </div>
          <div class="text-xs text-slate-400 mt-2 font-mono">
            ~{{ simulation().tableSizeFormatted }} on disk (pg_class)
          </div>
        </div>
      </div>

      <!-- Main Dual Grid: pg_locks system snapshot & Lock Queue Timeline -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- Left: pg_locks Snapshot Table (7/12) -->
        <div class="lg:col-span-7 space-y-4">
          <div class="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden shadow-sm">
            <div class="px-4 py-3 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between text-xs">
              <div class="flex items-center gap-2 font-mono text-slate-200">
                <mat-icon class="text-sm text-emerald-400">table_rows</mat-icon>
                <span>pg_locks System Catalog Snapshot</span>
              </div>
              <span class="text-slate-400 font-mono text-[11px]">SELECT * FROM pg_locks</span>
            </div>

            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs font-mono">
                <thead class="bg-slate-950 text-slate-400 border-b border-slate-800 text-[11px]">
                  <tr>
                    <th class="py-2.5 px-3">PID</th>
                    <th class="py-2.5 px-3">Relation</th>
                    <th class="py-2.5 px-3">Lock Mode</th>
                    <th class="py-2.5 px-3">Granted</th>
                    <th class="py-2.5 px-3">Client</th>
                    <th class="py-2.5 px-3">Wait</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/60">
                  @for (row of simulation().pgLocksSnapshot; track row.pid + row.mode) {
                    <tr class="hover:bg-slate-800/40 transition-colors" [class.bg-red-950/20]="!row.granted">
                      <td class="py-2.5 px-3 text-slate-300 font-semibold">{{ row.pid }}</td>
                      <td class="py-2.5 px-3 text-white font-medium">{{ row.relation }}</td>
                      <td class="py-2.5 px-3">
                        <span class="px-1.5 py-0.5 rounded text-[10px]" [class]="getModeBadgeClass(row.mode)">
                          {{ row.mode }}
                        </span>
                      </td>
                      <td class="py-2.5 px-3">
                        @if (row.granted) {
                          <span class="text-emerald-400 flex items-center gap-1 font-semibold">
                            <mat-icon class="text-xs">check</mat-icon> TRUE
                          </span>
                        } @else {
                          <span class="text-red-400 flex items-center gap-1 font-semibold">
                            <mat-icon class="text-xs">hourglass_empty</mat-icon> WAITING
                          </span>
                        }
                      </td>
                      <td class="py-2.5 px-3 text-slate-400">{{ row.clientApp }}</td>
                      <td class="py-2.5 px-3 text-slate-300">{{ row.durationMs }}ms</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            <!-- Explanation of the pg_locks phenomenon -->
            <div class="p-3.5 bg-slate-950/50 border-t border-slate-800 text-xs text-slate-300 space-y-1">
              <div class="font-semibold text-white flex items-center gap-1.5">
                <mat-icon class="text-amber-400 text-sm">lightbulb</mat-icon>
                How PostgreSQL Lock Queuing Causes Outages:
              </div>
              <p class="text-slate-400 leading-relaxed">
                When a migration requests <code class="text-red-300">ACCESS EXCLUSIVE</code>, it must wait for PID 30412 (running SELECT) to complete.
                <strong>While the migration waits with <code class="text-amber-300">granted: false</code>, all incoming queries (like PID 31014 and 31022) must wait BEHIND the migration in the queue!</strong>
                Without <code class="text-emerald-300">lock_timeout</code>, hundreds of web requests pile up and freeze the database.
              </p>
            </div>
          </div>

          <!-- Conflict Matrix Reference Card -->
          <div class="bg-slate-900 rounded-xl border border-slate-800 p-4 space-y-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-slate-200 font-mono">
                PostgreSQL 8-Level Lock Conflict Matrix
              </span>
              <span class="text-[11px] text-slate-400">Conflict with {{ simulation().requestedLock }}</span>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
              @for (level of lockLevels; track level) {
                <div
                  class="p-2 rounded border"
                  [class.bg-red-950/30]="doesConflict(simulation().requestedLock, level)"
                  [class.border-red-500/40]="doesConflict(simulation().requestedLock, level)"
                  [class.text-red-300]="doesConflict(simulation().requestedLock, level)"
                  [class.bg-slate-950]="!doesConflict(simulation().requestedLock, level)"
                  [class.border-slate-800]="!doesConflict(simulation().requestedLock, level)"
                  [class.text-slate-400]="!doesConflict(simulation().requestedLock, level)"
                >
                  <div class="text-[10px] uppercase font-bold">{{ level }}</div>
                  <div class="text-[11px] mt-1 font-semibold">
                    {{ doesConflict(simulation().requestedLock, level) ? '🚫 BLOCKS' : '✓ Compatible' }}
                  </div>
                </div>
              }
            </div>
          </div>
        </div>

        <!-- Right: Execution Timeline Events (5/12) -->
        <div class="lg:col-span-5 space-y-4">
          <div class="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden shadow-sm">
            <div class="px-4 py-3 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between text-xs">
              <div class="flex items-center gap-2 font-mono text-slate-200">
                <mat-icon class="text-sm text-sky-400">timeline</mat-icon>
                <span>Transaction Dry-Run Timeline</span>
              </div>
              <span class="text-slate-500 font-mono text-[11px]">ROLLBACK Guaranteed</span>
            </div>

            <div class="p-4 space-y-3 max-h-[520px] overflow-y-auto">
              @for (evt of simulation().executionTimeline; track evt.timeOffsetMs + evt.event) {
                <div class="flex items-start gap-3 relative">
                  <!-- Timeline point -->
                  <div
                    class="w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-xs font-mono font-bold mt-0.5"
                    [class.bg-red-500/20]="evt.type === 'danger'"
                    [class.text-red-400]="evt.type === 'danger'"
                    [class.bg-amber-500/20]="evt.type === 'warning'"
                    [class.text-amber-400]="evt.type === 'warning'"
                    [class.bg-emerald-500/20]="evt.type === 'success'"
                    [class.text-emerald-400]="evt.type === 'success'"
                    [class.bg-slate-800]="evt.type === 'info'"
                    [class.text-slate-300]="evt.type === 'info'"
                  >
                    <mat-icon class="text-xs">
                      {{ evt.type === 'danger' ? 'error' : evt.type === 'warning' ? 'warning' : evt.type === 'success' ? 'check' : 'circle' }}
                    </mat-icon>
                  </div>

                  <div class="flex-1 pb-3 border-b border-slate-800/80">
                    <div class="flex items-center justify-between text-xs">
                      <span class="font-mono font-bold text-slate-200">{{ evt.event }}</span>
                      <span class="text-[11px] font-mono text-slate-500">+{{ evt.timeOffsetMs }}ms</span>
                    </div>
                    <div class="text-xs text-slate-300 mt-1 leading-relaxed">
                      {{ evt.description }}
                    </div>
                  </div>
                </div>
              }
            </div>

            <!-- Safe Execution Wrapper Recommendation -->
            <div class="p-4 bg-slate-950 border-t border-slate-800">
              <div class="text-xs font-semibold text-white flex items-center gap-1.5 mb-1">
                <mat-icon class="text-emerald-400 text-sm">health_and_safety</mat-icon>
                Safe Execution Wrapper
              </div>
              <p class="text-xs text-slate-400 leading-relaxed font-mono">
                {{ simulation().safeWrapperRecommendation }}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class LockSimulatorView {
  private simulator = inject(LockSimulator);

  selectedTable = signal<string>('orders');
  selectedDdlType = signal<string>('alter_not_null');
  simulatedTps = signal<number>(650);
  hasLockTimeout = signal<boolean>(false);

  tableRowsMap: Record<string, number> = {
    orders: 5_200_000,
    users: 12_400_000,
    audit_logs: 45_000_000,
    products: 350_000,
  };

  ddlSqlMap: Record<string, string> = {
    alter_not_null: 'ALTER TABLE orders ALTER COLUMN status SET NOT NULL;',
    create_index_non_concurrent: 'CREATE INDEX idx_orders_customer ON orders (customer_id);',
    create_index_concurrent: 'CREATE INDEX CONCURRENTLY idx_orders_customer ON orders (customer_id);',
    foreign_key_no_not_valid: 'ALTER TABLE orders ADD CONSTRAINT fk_user FOREIGN KEY (user_id) REFERENCES users (id);',
    vacuum_full: 'VACUUM FULL orders;',
  };

  lockLevels: LockLevel[] = [
    'ACCESS_SHARE',
    'ROW_SHARE',
    'ROW_EXCLUSIVE',
    'SHARE_UPDATE_EXCLUSIVE',
    'SHARE',
    'SHARE_ROW_EXCLUSIVE',
    'EXCLUSIVE',
    'ACCESS_EXCLUSIVE',
  ];

  simulation = computed<SimulationResult>(() => {
    const table = this.selectedTable();
    const rows = this.tableRowsMap[table] || 1_000_000;
    const sql = this.ddlSqlMap[this.selectedDdlType()] || 'ALTER TABLE orders ...';

    return this.simulator.simulate({
      sql,
      targetTable: table,
      tableRows: rows,
      hasLockTimeout: this.hasLockTimeout(),
      concurrentTPS: this.simulatedTps(),
    });
  });

  onTableChange(event: Event) {
    const table = (event.target as HTMLSelectElement).value;
    this.selectedTable.set(table);
  }

  onDdlChange(event: Event) {
    const ddl = (event.target as HTMLSelectElement).value;
    this.selectedDdlType.set(ddl);
  }

  onTpsChange(event: Event) {
    const tps = Number((event.target as HTMLInputElement).value);
    this.simulatedTps.set(tps);
  }

  toggleLockTimeout() {
    this.hasLockTimeout.update((v) => !v);
  }

  runSimulation() {
    // Re-evaluates simulation computed signal
    this.simulatedTps.update((v) => v);
  }

  doesConflict(requested: LockLevel, held: LockLevel): boolean {
    return LOCK_CONFLICT_MATRIX[requested]?.[held] ?? true;
  }

  getModeBadgeClass(mode: string): string {
    if (mode.includes('Exclusive') || mode === 'AccessExclusiveLock') {
      return 'bg-red-500/10 text-red-400 border border-red-500/30';
    }
    if (mode.includes('Share') && mode.includes('Row')) {
      return 'bg-amber-500/10 text-amber-400 border border-amber-500/30';
    }
    return 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30';
  }
}
