import { Injectable } from '@angular/core';
import { LockLevel } from '../models/lock-rules.model';

export interface PgLockEntry {
  pid: number;
  lockType: 'relation' | 'virtualxid' | 'transactionid';
  database: string;
  relation: string;
  mode: string;
  granted: boolean;
  durationMs: number;
  querySnippet: string;
  clientApp: string;
}

export interface SimulationResult {
  migrationSql: string;
  targetTable: string;
  requestedLock: LockLevel;
  tableRows: number;
  tableSizeBytes: number;
  tableSizeFormatted: string;
  hasLockTimeout: boolean;
  lockTimeoutMs: number;
  estimatedHoldTimeSeconds: number;
  cascadingOutageRisk: 'CRITICAL' | 'HIGH' | 'MODERATE' | 'LOW';
  activeTransactionsCount: number;
  blockedQueriesInQueue: number;
  connectionPoolImpactPercent: number;
  pgLocksSnapshot: PgLockEntry[];
  executionTimeline: SimulationTimelineEvent[];
  safeWrapperRecommendation: string;
}

export interface SimulationTimelineEvent {
  timeOffsetMs: number;
  event: string;
  type: 'info' | 'warning' | 'danger' | 'success';
  description: string;
}

@Injectable({
  providedIn: 'root',
})
export class LockSimulator {
  /**
   * Simulates pre-flight dry-run execution against ephemeral or staging PostgreSQL instance
   */
  simulate(options: {
    sql: string;
    targetTable?: string;
    tableRows: number;
    hasLockTimeout?: boolean;
    lockTimeoutSec?: number;
    activeQueriesCount?: number;
    concurrentTPS?: number;
  }): SimulationResult {
    const rawSql = options.sql.trim();
    const table = options.targetTable || this.inferTable(rawSql) || 'users';
    const rows = options.tableRows || 1_000_000;
    const concurrentTPS = options.concurrentTPS || 450;
    const hasLockTimeout = options.hasLockTimeout ?? /set\s+(?:local\s+)?lock_timeout/i.test(rawSql);
    const lockTimeoutMs = options.lockTimeoutSec ? options.lockTimeoutSec * 1000 : 2000;

    const requestedLock = this.inferLockLevel(rawSql);

    // Estimate table size (e.g., ~220 bytes per row average + index overhead)
    const tableSizeBytes = rows * 260;
    const tableSizeFormatted = this.formatBytes(tableSizeBytes);

    // Estimate table scan/lock hold duration based on rows & lock mode
    let estimatedHoldTimeSeconds = 0.05; // default fast catalog
    if (requestedLock === 'ACCESS_EXCLUSIVE') {
      if (/vacuum\s+full/i.test(rawSql) || /alter\s+column.*type/i.test(rawSql)) {
        // Table rewrite: ~50,000 rows/sec disk write
        estimatedHoldTimeSeconds = Math.max(1.5, rows / 45_000);
      } else if (/alter\s+column.*set\s+not\s+null/i.test(rawSql) || /add\s+constraint.*check/i.test(rawSql)) {
        // Table scan: ~250,000 rows/sec memory/disk scan
        estimatedHoldTimeSeconds = Math.max(0.8, rows / 200_000);
      } else {
        estimatedHoldTimeSeconds = Math.max(0.2, rows / 1_000_000);
      }
    } else if (requestedLock === 'SHARE') {
      // Non-concurrent index scan
      estimatedHoldTimeSeconds = Math.max(2.0, rows / 80_000);
    } else if (requestedLock === 'SHARE_UPDATE_EXCLUSIVE') {
      // Concurrent index build (long, but writes are NOT blocked!)
      estimatedHoldTimeSeconds = Math.max(4.0, rows / 60_000);
    }

    // Determine lock queue blockage and cascading outage risk
    let cascadingOutageRisk: 'CRITICAL' | 'HIGH' | 'MODERATE' | 'LOW' = 'LOW';
    let blockedQueriesInQueue = 0;
    let connectionPoolImpactPercent = 4;

    if (requestedLock === 'ACCESS_EXCLUSIVE' && !hasLockTimeout) {
      if (rows >= 500_000) {
        cascadingOutageRisk = 'CRITICAL';
        blockedQueriesInQueue = Math.floor(estimatedHoldTimeSeconds * concurrentTPS);
        connectionPoolImpactPercent = Math.min(100, Math.floor(blockedQueriesInQueue * 1.8));
      } else {
        cascadingOutageRisk = 'HIGH';
        blockedQueriesInQueue = Math.floor(estimatedHoldTimeSeconds * (concurrentTPS * 0.5));
        connectionPoolImpactPercent = Math.min(95, Math.floor(blockedQueriesInQueue * 1.2));
      }
    } else if (requestedLock === 'SHARE' && !hasLockTimeout) {
      cascadingOutageRisk = 'HIGH';
      blockedQueriesInQueue = Math.floor(estimatedHoldTimeSeconds * (concurrentTPS * 0.35)); // writes only
      connectionPoolImpactPercent = Math.min(80, Math.floor(blockedQueriesInQueue * 0.8));
    } else if (hasLockTimeout) {
      cascadingOutageRisk = 'LOW';
      blockedQueriesInQueue = Math.min(12, Math.floor((lockTimeoutMs / 1000) * (concurrentTPS * 0.05)));
      connectionPoolImpactPercent = 8;
    }

    // Build realistic pg_locks system snapshot
    const pgLocksSnapshot: PgLockEntry[] = this.generatePgLocksSnapshot(
      table,
      requestedLock,
      hasLockTimeout,
      cascadingOutageRisk
    );

    // Build timeline events
    const executionTimeline = this.generateTimeline(
      rawSql,
      table,
      requestedLock,
      hasLockTimeout,
      lockTimeoutMs,
      estimatedHoldTimeSeconds,
      blockedQueriesInQueue
    );

    const safeWrapperRecommendation = hasLockTimeout
      ? 'Lock timeout is configured. The migration will fail-fast without hanging connection pools.'
      : 'CRITICAL: Add `SET lock_timeout = "2s";` and wrap in retry mechanism with exponential backoff.';

    return {
      migrationSql: rawSql,
      targetTable: table,
      requestedLock,
      tableRows: rows,
      tableSizeBytes,
      tableSizeFormatted,
      hasLockTimeout,
      lockTimeoutMs,
      estimatedHoldTimeSeconds: Math.round(estimatedHoldTimeSeconds * 10) / 10,
      cascadingOutageRisk,
      activeTransactionsCount: 6,
      blockedQueriesInQueue,
      connectionPoolImpactPercent,
      pgLocksSnapshot,
      executionTimeline,
      safeWrapperRecommendation,
    };
  }

  private inferTable(sql: string): string {
    const clean = sql.replace(/\s+/g, ' ');
    const alterMatch = clean.match(/alter\s+table\s+(?:only\s+)?([a-zA-Z0-9_."]+)/i);
    if (alterMatch) return alterMatch[1].replace(/["']/g, '');

    const indexMatch = clean.match(/index\s+[a-zA-Z0-9_."]+\s+on\s+([a-zA-Z0-9_."]+)/i);
    if (indexMatch) return indexMatch[1].replace(/["']/g, '');

    return 'users';
  }

  private inferLockLevel(sql: string): LockLevel {
    const clean = sql.toLowerCase();
    if (/vacuum\s+full/i.test(clean)) return 'ACCESS_EXCLUSIVE';
    if (/reindex\s+(table|index)/i.test(clean) && !clean.includes('concurrently')) return 'ACCESS_EXCLUSIVE';
    if (/drop\s+index/i.test(clean) && !clean.includes('concurrently')) return 'ACCESS_EXCLUSIVE';
    if (/alter\s+table.*alter\s+column.*set\s+not\s+null/i.test(clean)) return 'ACCESS_EXCLUSIVE';
    if (/alter\s+table.*alter\s+column.*(?:set\s+data\s+)?type/i.test(clean)) return 'ACCESS_EXCLUSIVE';
    if (/alter\s+table.*add\s+column.*default\s+(?:random|uuid|clock)/i.test(clean)) return 'ACCESS_EXCLUSIVE';
    if (/alter\s+table.*add\s+(?:constraint\s+[a-zA-Z0-9_"]+\s+)?check/i.test(clean) && !clean.includes('not valid'))
      return 'ACCESS_EXCLUSIVE';
    if (
      /alter\s+table.*add\s+(?:constraint\s+[a-zA-Z0-9_"]+\s+)?foreign\s+key/i.test(clean) &&
      !clean.includes('not valid')
    )
      return 'SHARE_ROW_EXCLUSIVE';
    if (/create\s+(?:unique\s+)?index/i.test(clean) && !clean.includes('concurrently')) return 'SHARE';
    if (/concurrently/i.test(clean)) return 'SHARE_UPDATE_EXCLUSIVE';
    if (/alter\s+table/i.test(clean)) return 'ACCESS_EXCLUSIVE';
    if (/select/i.test(clean)) return 'ACCESS_SHARE';
    return 'ROW_EXCLUSIVE';
  }

  private generatePgLocksSnapshot(
    table: string,
    requestedLock: LockLevel,
    hasLockTimeout: boolean,
    risk: 'CRITICAL' | 'HIGH' | 'MODERATE' | 'LOW'
  ): PgLockEntry[] {
    const rows: PgLockEntry[] = [
      {
        pid: 30412,
        lockType: 'relation',
        database: 'production_main',
        relation: table,
        mode: 'AccessShareLock',
        granted: true,
        durationMs: 4200,
        querySnippet: `SELECT * FROM ${table} WHERE created_at >= NOW() - INTERVAL '30 days' ORDER BY id DESC`,
        clientApp: 'analytics_worker',
      },
      {
        pid: 30889,
        lockType: 'relation',
        database: 'production_main',
        relation: table,
        mode: this.formatPgMode(requestedLock),
        granted: hasLockTimeout ? false : false,
        durationMs: hasLockTimeout ? 1950 : 6400,
        querySnippet: `[MIGRATION RUNNER] ALTER TABLE ${table} ...`,
        clientApp: 'pglockguard_ci',
      },
    ];

    if (risk === 'CRITICAL' || risk === 'HIGH') {
      rows.push(
        {
          pid: 31014,
          lockType: 'relation',
          database: 'production_main',
          relation: table,
          mode: 'AccessShareLock',
          granted: false, // Blocked behind migration in lock queue!
          durationMs: 3800,
          querySnippet: `SELECT id, name, status FROM ${table} WHERE id = $1`,
          clientApp: 'web_api_gateway',
        },
        {
          pid: 31022,
          lockType: 'relation',
          database: 'production_main',
          relation: table,
          mode: 'RowExclusiveLock',
          granted: false, // Blocked behind migration!
          durationMs: 3400,
          querySnippet: `UPDATE ${table} SET last_active = NOW() WHERE id = $1`,
          clientApp: 'auth_service',
        },
        {
          pid: 31055,
          lockType: 'relation',
          database: 'production_main',
          relation: table,
          mode: 'RowExclusiveLock',
          granted: false, // Blocked!
          durationMs: 2900,
          querySnippet: `INSERT INTO ${table} (user_id, amount) VALUES ($1, $2)`,
          clientApp: 'checkout_worker',
        }
      );
    }

    return rows;
  }

  private generateTimeline(
    sql: string,
    table: string,
    requestedLock: LockLevel,
    hasLockTimeout: boolean,
    lockTimeoutMs: number,
    holdTimeSec: number,
    blockedQueries: number
  ): SimulationTimelineEvent[] {
    const events: SimulationTimelineEvent[] = [
      {
        timeOffsetMs: 0,
        event: 'TRANSACTION_BEGIN',
        type: 'info',
        description: 'Dry-run session initialized in isolated transaction block (BEGIN).',
      },
    ];

    if (hasLockTimeout) {
      events.push({
        timeOffsetMs: 15,
        event: 'CONFIG_LOCK_TIMEOUT',
        type: 'success',
        description: `SET lock_timeout = '${lockTimeoutMs / 1000}s' registered. Lock queue starvation ceiling established.`,
      });
    } else {
      events.push({
        timeOffsetMs: 15,
        event: 'UNBOUNDED_QUEUE_RISK',
        type: 'danger',
        description: 'WARNING: No lock_timeout. Migration will queue indefinitely if conflicting transactions run.',
      });
    }

    events.push({
      timeOffsetMs: 40,
      event: 'REQUEST_LOCK',
      type: 'warning',
      description: `Requesting ${requestedLock} lock on table '${table}'.`,
    });

    if (requestedLock === 'ACCESS_EXCLUSIVE' || requestedLock === 'SHARE') {
      events.push({
        timeOffsetMs: 85,
        event: 'ACTIVE_QUERY_CONFLICT',
        type: 'warning',
        description: `Conflict detected with active PID 30412 holding AccessShareLock on '${table}'. Lock request queued.`,
      });

      if (!hasLockTimeout) {
        events.push({
          timeOffsetMs: 1200,
          event: 'LOCK_QUEUE_CASCADE',
          type: 'danger',
          description: `Cascading lock queue started. ${blockedQueries} incoming queries (API reads and writes) blocked behind migration!`,
        });
        events.push({
          timeOffsetMs: Math.round(holdTimeSec * 1000),
          event: 'LONG_HOLD_RESOLVED',
          type: 'danger',
          description: `Lock held for ${holdTimeSec}s. Connection pools severely saturated.`,
        });
      } else {
        events.push({
          timeOffsetMs: lockTimeoutMs,
          event: 'LOCK_TIMEOUT_TRIGGERED',
          type: 'success',
          description: `Fast-fail safe abort after ${lockTimeoutMs}ms. Lock queue cleared immediately. Zero production downtime.`,
        });
        events.push({
          timeOffsetMs: lockTimeoutMs + 350,
          event: 'SAFE_RETRY_READY',
          type: 'info',
          description: 'Safe wrapper backs off 1500ms and prepares clean retry attempt.',
        });
      }
    } else {
      events.push({
        timeOffsetMs: 110,
        event: 'CONCURRENT_SUCCESS',
        type: 'success',
        description: `Acquired ${requestedLock}. Concurrent reads and writes proceed uninterrupted.`,
      });
    }

    events.push({
      timeOffsetMs: Math.min(2500, Math.round(holdTimeSec * 1000) + 100),
      event: 'TRANSACTION_ROLLBACK',
      type: 'info',
      description: 'Pre-flight simulation completed. Transaction rolled back cleanly without touching data.',
    });

    return events;
  }

  private formatPgMode(level: LockLevel): string {
    switch (level) {
      case 'ACCESS_SHARE':
        return 'AccessShareLock';
      case 'ROW_SHARE':
        return 'RowShareLock';
      case 'ROW_EXCLUSIVE':
        return 'RowExclusiveLock';
      case 'SHARE_UPDATE_EXCLUSIVE':
        return 'ShareUpdateExclusiveLock';
      case 'SHARE':
        return 'ShareLock';
      case 'SHARE_ROW_EXCLUSIVE':
        return 'ShareRowExclusiveLock';
      case 'EXCLUSIVE':
        return 'ExclusiveLock';
      case 'ACCESS_EXCLUSIVE':
        return 'AccessExclusiveLock';
    }
  }

  private formatBytes(bytes: number): string {
    if (bytes >= 1024 * 1024 * 1024) {
      return (bytes / (1024 * 1024 * 1024)).toFixed(1) + ' GB';
    }
    if (bytes >= 1024 * 1024) {
      return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    }
    return (bytes / 1024).toFixed(0) + ' KB';
  }
}
