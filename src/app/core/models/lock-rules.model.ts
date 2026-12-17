export type LockLevel =
  | 'ACCESS_SHARE'
  | 'ROW_SHARE'
  | 'ROW_EXCLUSIVE'
  | 'SHARE_UPDATE_EXCLUSIVE'
  | 'SHARE'
  | 'SHARE_ROW_EXCLUSIVE'
  | 'EXCLUSIVE'
  | 'ACCESS_EXCLUSIVE';

export interface LockLevelInfo {
  name: LockLevel;
  displayName: string;
  levelNumber: number; // 1 to 8
  description: string;
  typicalCommands: string[];
  blocksReads: boolean;
  blocksWrites: boolean;
  blocksConcurrentDDL: boolean;
  colorClass: string;
  badgeClass: string;
}

export const LOCK_LEVEL_DETAILS: Record<LockLevel, LockLevelInfo> = {
  ACCESS_SHARE: {
    name: 'ACCESS_SHARE',
    displayName: 'Access Share',
    levelNumber: 1,
    description: 'Acquired by regular read queries. Only conflicts with ACCESS EXCLUSIVE.',
    typicalCommands: ['SELECT'],
    blocksReads: false,
    blocksWrites: false,
    blocksConcurrentDDL: false,
    colorClass: 'text-emerald-600 dark:text-emerald-400',
    badgeClass: 'border-emerald-500/30 text-emerald-700 dark:text-emerald-400 bg-emerald-500/10',
  },
  ROW_SHARE: {
    name: 'ROW_SHARE',
    displayName: 'Row Share',
    levelNumber: 2,
    description: 'Acquired when selecting rows for update or share locks.',
    typicalCommands: ['SELECT FOR UPDATE', 'SELECT FOR SHARE'],
    blocksReads: false,
    blocksWrites: false,
    blocksConcurrentDDL: false,
    colorClass: 'text-emerald-600 dark:text-emerald-400',
    badgeClass: 'border-emerald-500/30 text-emerald-700 dark:text-emerald-400 bg-emerald-500/10',
  },
  ROW_EXCLUSIVE: {
    name: 'ROW_EXCLUSIVE',
    displayName: 'Row Exclusive',
    levelNumber: 3,
    description: 'Acquired by all data modification statements modifying rows.',
    typicalCommands: ['UPDATE', 'DELETE', 'INSERT'],
    blocksReads: false,
    blocksWrites: false,
    blocksConcurrentDDL: false,
    colorClass: 'text-sky-600 dark:text-sky-400',
    badgeClass: 'border-sky-500/30 text-sky-700 dark:text-sky-400 bg-sky-500/10',
  },
  SHARE_UPDATE_EXCLUSIVE: {
    name: 'SHARE_UPDATE_EXCLUSIVE',
    displayName: 'Share Update Exclusive',
    levelNumber: 4,
    description: 'Protects table against concurrent schema changes and VACUUM runs, but allows concurrent reads and writes.',
    typicalCommands: ['VACUUM (without FULL)', 'ANALYZE', 'CREATE INDEX CONCURRENTLY', 'REINDEX CONCURRENTLY'],
    blocksReads: false,
    blocksWrites: false,
    blocksConcurrentDDL: true,
    colorClass: 'text-teal-600 dark:text-teal-400',
    badgeClass: 'border-teal-500/30 text-teal-700 dark:text-teal-400 bg-teal-500/10',
  },
  SHARE: {
    name: 'SHARE',
    displayName: 'Share',
    levelNumber: 5,
    description: 'Protects against concurrent data modifications (blocks INSERT, UPDATE, DELETE). Allows concurrent reads.',
    typicalCommands: ['CREATE INDEX (non-concurrent)'],
    blocksReads: false,
    blocksWrites: true,
    blocksConcurrentDDL: true,
    colorClass: 'text-amber-600 dark:text-amber-400',
    badgeClass: 'border-amber-500/30 text-amber-700 dark:text-amber-400 bg-amber-500/10',
  },
  SHARE_ROW_EXCLUSIVE: {
    name: 'SHARE_ROW_EXCLUSIVE',
    displayName: 'Share Row Exclusive',
    levelNumber: 6,
    description: 'Protects against concurrent data modifications and is exclusive, so only one session can hold it.',
    typicalCommands: ['CREATE TRIGGER', 'ALTER TABLE ... ADD FOREIGN KEY (without NOT VALID)'],
    blocksReads: false,
    blocksWrites: true,
    blocksConcurrentDDL: true,
    colorClass: 'text-orange-600 dark:text-orange-400',
    badgeClass: 'border-orange-500/30 text-orange-700 dark:text-orange-400 bg-orange-500/10',
  },
  EXCLUSIVE: {
    name: 'EXCLUSIVE',
    displayName: 'Exclusive',
    levelNumber: 7,
    description: 'Blocks concurrent writes and concurrent reads with SHARE locks.',
    typicalCommands: ['REFRESH MATERIALIZED VIEW CONCURRENTLY'],
    blocksReads: false,
    blocksWrites: true,
    blocksConcurrentDDL: true,
    colorClass: 'text-rose-600 dark:text-rose-400',
    badgeClass: 'border-rose-500/30 text-rose-700 dark:text-rose-400 bg-rose-500/10',
  },
  ACCESS_EXCLUSIVE: {
    name: 'ACCESS_EXCLUSIVE',
    displayName: 'Access Exclusive',
    levelNumber: 8,
    description: 'The strictest lock mode. Blocks ALL concurrent transactions, including basic SELECT queries and writes.',
    typicalCommands: [
      'ALTER TABLE',
      'DROP TABLE',
      'TRUNCATE',
      'VACUUM FULL',
      'DROP INDEX (non-concurrent)',
      'REINDEX TABLE (non-concurrent)'
    ],
    blocksReads: true,
    blocksWrites: true,
    blocksConcurrentDDL: true,
    colorClass: 'text-red-600 dark:text-red-400',
    badgeClass: 'border-red-500/30 text-red-700 dark:text-red-400 bg-red-500/10',
  },
};

/**
 * PostgreSQL Lock Conflict Matrix (true = CONFLICT / blocks, false = compatible)
 * Rows: Requested Lock
 * Columns: Currently Held Lock
 */
export const LOCK_CONFLICT_MATRIX: Record<LockLevel, Record<LockLevel, boolean>> = {
  ACCESS_SHARE: {
    ACCESS_SHARE: false,
    ROW_SHARE: false,
    ROW_EXCLUSIVE: false,
    SHARE_UPDATE_EXCLUSIVE: false,
    SHARE: false,
    SHARE_ROW_EXCLUSIVE: false,
    EXCLUSIVE: false,
    ACCESS_EXCLUSIVE: true,
  },
  ROW_SHARE: {
    ACCESS_SHARE: false,
    ROW_SHARE: false,
    ROW_EXCLUSIVE: false,
    SHARE_UPDATE_EXCLUSIVE: false,
    SHARE: false,
    SHARE_ROW_EXCLUSIVE: false,
    EXCLUSIVE: true,
    ACCESS_EXCLUSIVE: true,
  },
  ROW_EXCLUSIVE: {
    ACCESS_SHARE: false,
    ROW_SHARE: false,
    ROW_EXCLUSIVE: false,
    SHARE_UPDATE_EXCLUSIVE: false,
    SHARE: true,
    SHARE_ROW_EXCLUSIVE: true,
    EXCLUSIVE: true,
    ACCESS_EXCLUSIVE: true,
  },
  SHARE_UPDATE_EXCLUSIVE: {
    ACCESS_SHARE: false,
    ROW_SHARE: false,
    ROW_EXCLUSIVE: false,
    SHARE_UPDATE_EXCLUSIVE: true,
    SHARE: true,
    SHARE_ROW_EXCLUSIVE: true,
    EXCLUSIVE: true,
    ACCESS_EXCLUSIVE: true,
  },
  SHARE: {
    ACCESS_SHARE: false,
    ROW_SHARE: false,
    ROW_EXCLUSIVE: true,
    SHARE_UPDATE_EXCLUSIVE: true,
    SHARE: false,
    SHARE_ROW_EXCLUSIVE: true,
    EXCLUSIVE: true,
    ACCESS_EXCLUSIVE: true,
  },
  SHARE_ROW_EXCLUSIVE: {
    ACCESS_SHARE: false,
    ROW_SHARE: false,
    ROW_EXCLUSIVE: true,
    SHARE_UPDATE_EXCLUSIVE: true,
    SHARE: true,
    SHARE_ROW_EXCLUSIVE: true,
    EXCLUSIVE: true,
    ACCESS_EXCLUSIVE: true,
  },
  EXCLUSIVE: {
    ACCESS_SHARE: false,
    ROW_SHARE: true,
    ROW_EXCLUSIVE: true,
    SHARE_UPDATE_EXCLUSIVE: true,
    SHARE: true,
    SHARE_ROW_EXCLUSIVE: true,
    EXCLUSIVE: true,
    ACCESS_EXCLUSIVE: true,
  },
  ACCESS_EXCLUSIVE: {
    ACCESS_SHARE: true,
    ROW_SHARE: true,
    ROW_EXCLUSIVE: true,
    SHARE_UPDATE_EXCLUSIVE: true,
    SHARE: true,
    SHARE_ROW_EXCLUSIVE: true,
    EXCLUSIVE: true,
    ACCESS_EXCLUSIVE: true,
  },
};

export type Severity = 'error' | 'warning' | 'info';

export interface RuleDefinition {
  id: string; // e.g. "PG001"
  code: string; // e.g. "concurrent_index"
  title: string;
  severity: Severity;
  triggeredLock: LockLevel;
  summary: string;
  whyDangerous: string;
  safeAlternative: string;
  badSnippet: string;
  safeSnippet: string;
  postgresVersions: string;
  toolQuirks?: {
    prisma?: string;
    flyway?: string;
    goose?: string;
    golangMigrate?: string;
  };
}

export interface RuleViolation {
  ruleId: string;
  code: string;
  line: number;
  statement: string;
  table: string;
  severity: Severity;
  lockLevel: LockLevel;
  title: string;
  message: string;
  whyDangerous: string;
  safeAlternative: string;
  suggestedSql: string;
  isIgnored?: boolean;
  ignoreReason?: string;
}

export interface AnalysisSummary {
  totalStatements: number;
  violationsCount: number;
  errorsCount: number;
  warningsCount: number;
  maxLockLevel: LockLevel;
  hasLockTimeout: boolean;
  lockTimeoutValue?: string;
  blocksReads: boolean;
  blocksWrites: boolean;
  tablesImpacted: string[];
  safeAlternativeSql: string;
  allViolations: RuleViolation[];
}

export const LOCK_RULES: RuleDefinition[] = [
  {
    id: 'PG001',
    code: 'concurrent_index_create',
    title: 'CREATE INDEX without CONCURRENTLY',
    severity: 'error',
    triggeredLock: 'SHARE',
    summary: 'Blocks all INSERT, UPDATE, and DELETE operations while scanning and building the index.',
    whyDangerous: 'Non-concurrent index creation acquires a SHARE lock on the target table. While SELECTs can still proceed, every write operation is blocked until the entire index build finishes. On million-row tables, this takes minutes to hours, building an enormous connection backlog.',
    safeAlternative: 'Use CREATE INDEX CONCURRENTLY. This runs in multiple passes using SHARE UPDATE EXCLUSIVE lock, allowing normal writes and reads to continue uninterrupted.',
    badSnippet: 'CREATE INDEX idx_users_email ON users (email);',
    safeSnippet: 'CREATE INDEX CONCURRENTLY idx_users_email ON users (email);',
    postgresVersions: 'All versions (PG 8.2+)',
    toolQuirks: {
      prisma: 'Prisma Migrate runs inside a single transaction by default. CONCURRENTLY cannot run inside a multi-statement transaction, requiring individual migration steps or Prisma preview flags.',
      golangMigrate: 'Requires disabling transaction wrapping via `-- migrate:up transaction=false` or split migration files.',
      goose: 'Requires `-- +goose NO TRANSACTION` header directive.'
    }
  },
  {
    id: 'PG002',
    code: 'concurrent_index_drop',
    title: 'DROP INDEX without CONCURRENTLY',
    severity: 'error',
    triggeredLock: 'ACCESS_EXCLUSIVE',
    summary: 'Acquires ACCESS EXCLUSIVE lock on both the index and target table, blocking all reads and writes.',
    whyDangerous: 'Dropping an index without CONCURRENTLY locks the underlying table with an ACCESS EXCLUSIVE lock until all existing queries using the index have terminated. Any incoming query will wait behind it in the lock queue.',
    safeAlternative: 'Use DROP INDEX CONCURRENTLY IF EXISTS. It marks the index invalid, waits for active transactions to finish, and drops it safely without blocking application traffic.',
    badSnippet: 'DROP INDEX idx_orders_status;',
    safeSnippet: 'DROP INDEX CONCURRENTLY IF EXISTS idx_orders_status;',
    postgresVersions: 'PG 9.2+',
    toolQuirks: {
      goose: 'Needs `-- +goose NO TRANSACTION`',
      prisma: 'Use raw SQL migration with non-transactional execution.'
    }
  },
  {
    id: 'PG003',
    code: 'not_valid_foreign_key',
    title: 'ADD FOREIGN KEY without NOT VALID',
    severity: 'warning',
    triggeredLock: 'SHARE_ROW_EXCLUSIVE',
    summary: 'Acquires SHARE ROW EXCLUSIVE lock on BOTH referenced and referencing tables to validate all rows.',
    whyDangerous: 'Adding a foreign key constraint normally scans both tables to ensure data integrity. During this scan, both tables are locked against concurrent modifications. On busy tables, this creates a severe dual-table lock freeze.',
    safeAlternative: 'Split into two steps: 1) ADD CONSTRAINT ... NOT VALID (instant lock acquisition without scanning existing rows), then 2) VALIDATE CONSTRAINT in a separate transaction (reads existing rows with SHARE UPDATE EXCLUSIVE lock).',
    badSnippet: 'ALTER TABLE orders ADD CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users (id);',
    safeSnippet: `-- Step 1: Add constraint without row-by-row validation (instant)\nALTER TABLE orders ADD CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users (id) NOT VALID;\n\n-- Step 2: Validate existing rows in background (does not block writes)\nALTER TABLE orders VALIDATE CONSTRAINT fk_orders_user;`,
    postgresVersions: 'PG 9.1+'
  },
  {
    id: 'PG004',
    code: 'not_valid_check_constraint',
    title: 'ADD CHECK CONSTRAINT without NOT VALID',
    severity: 'warning',
    triggeredLock: 'ACCESS_EXCLUSIVE',
    summary: 'Holds ACCESS EXCLUSIVE lock while sequentially checking every row in the table.',
    whyDangerous: 'PostgreSQL validates the boolean condition across every existing row while holding ACCESS EXCLUSIVE lock. All SELECT, INSERT, UPDATE, and DELETE queries are blocked for the entire duration of the table scan.',
    safeAlternative: 'Create the CHECK constraint with NOT VALID first (instant), then call VALIDATE CONSTRAINT in a separate statement.',
    badSnippet: 'ALTER TABLE products ADD CONSTRAINT chk_price_positive CHECK (price > 0);',
    safeSnippet: `-- Step 1: Add without table scan\nALTER TABLE products ADD CONSTRAINT chk_price_positive CHECK (price > 0) NOT VALID;\n\n-- Step 2: Validate concurrently without blocking reads/writes\nALTER TABLE products VALIDATE CONSTRAINT chk_price_positive;`,
    postgresVersions: 'PG 9.2+'
  },
  {
    id: 'PG005',
    code: 'alter_column_set_not_null',
    title: 'ALTER COLUMN SET NOT NULL',
    severity: 'error',
    triggeredLock: 'ACCESS_EXCLUSIVE',
    summary: 'Scans the entire table under ACCESS EXCLUSIVE lock to verify no NULLs exist.',
    whyDangerous: 'Prior to PG 12, SET NOT NULL always scans the whole table under ACCESS EXCLUSIVE. Even on PG 12+, if an equivalent valid CHECK constraint does not already exist, it will hold ACCESS EXCLUSIVE for the full sequential table scan.',
    safeAlternative: 'Add a CHECK (column IS NOT NULL) NOT VALID constraint first, validate it, and only then apply SET NOT NULL (which PostgreSQL 12+ optimizes to an instant catalog update using the verified constraint).',
    badSnippet: 'ALTER TABLE users ALTER COLUMN email SET NOT NULL;',
    safeSnippet: `-- Step 1: Add non-blocking check constraint\nALTER TABLE users ADD CONSTRAINT users_email_not_null CHECK (email IS NOT NULL) NOT VALID;\n\n-- Step 2: Validate without blocking writes\nALTER TABLE users VALIDATE CONSTRAINT users_email_not_null;\n\n-- Step 3: Fast SET NOT NULL (instant in PG 12+ due to existing validated constraint)\nALTER TABLE users ALTER COLUMN email SET NOT NULL;`,
    postgresVersions: 'All versions'
  },
  {
    id: 'PG006',
    code: 'alter_column_type',
    title: 'ALTER COLUMN TYPE (Table Rewrite)',
    severity: 'error',
    triggeredLock: 'ACCESS_EXCLUSIVE',
    summary: 'Rewrites the entire physical table on disk under ACCESS EXCLUSIVE lock.',
    whyDangerous: 'Changing data types (e.g. integer to bigint, or changing varchar lengths to incompatible types) causes PostgreSQL to rewrite every single tuple on disk. The table is completely inaccessible for minutes or hours, consuming heavy disk I/O.',
    safeAlternative: 'Use the Expand & Contract (Blue/Green Column) migration pattern: 1) Add new column, 2) Dual-write via trigger or app layer, 3) Backfill in small batches, 4) Swap column names or switch application read/writes.',
    badSnippet: 'ALTER TABLE payments ALTER COLUMN amount TYPE numeric(18,4);',
    safeSnippet: `-- Expand & Contract Pattern:\n-- 1. Add new column (instant, nullable)\nALTER TABLE payments ADD COLUMN amount_v2 numeric(18,4);\n\n-- 2. Backfill asynchronously in batches (e.g. 5000 rows at a time)\n-- UPDATE payments SET amount_v2 = amount WHERE id BETWEEN ... AND ...;\n\n-- 3. Point application queries to amount_v2, then drop old column safely later.`,
    postgresVersions: 'All versions'
  },
  {
    id: 'PG007',
    code: 'require_lock_timeout',
    title: 'Missing SET lock_timeout',
    severity: 'error',
    triggeredLock: 'ACCESS_EXCLUSIVE',
    summary: 'Script lacks lock_timeout. A blocked DDL will wait indefinitely and block all subsequent queries.',
    whyDangerous: 'PostgreSQL uses a FIFO lock queue. When a migration requests an ACCESS EXCLUSIVE lock on a busy table, it must wait for running queries to complete. But while it waits, ALL subsequent queries (even simple SELECTs) are queued behind the migration. Connection pools fill up within seconds, causing a total cascading site outage.',
    safeAlternative: 'Always prepend SET lock_timeout = \'2s\'; and SET statement_timeout = \'30s\'; at the beginning of the migration file. If a lock cannot be acquired within 2 seconds, the migration fails fast and can be retried without freezing traffic.',
    badSnippet: `-- No lock_timeout defined\nALTER TABLE accounts ADD COLUMN status text;`,
    safeSnippet: `SET lock_timeout = '2s';\nSET statement_timeout = '30s';\n\nALTER TABLE accounts ADD COLUMN status text;`,
    postgresVersions: 'PG 9.3+'
  },
  {
    id: 'PG008',
    code: 'concurrent_reindex',
    title: 'REINDEX TABLE without CONCURRENTLY',
    severity: 'error',
    triggeredLock: 'ACCESS_EXCLUSIVE',
    summary: 'Rebuilds all indexes on the table while holding ACCESS EXCLUSIVE lock.',
    whyDangerous: 'Standard REINDEX TABLE locks both reads and writes for the duration of rebuilding every index on that table.',
    safeAlternative: 'Use REINDEX TABLE CONCURRENTLY (or REINDEX INDEX CONCURRENTLY). It builds the new index copies concurrently and swaps them without locking out users.',
    badSnippet: 'REINDEX TABLE transactions;',
    safeSnippet: 'REINDEX TABLE CONCURRENTLY transactions;',
    postgresVersions: 'PG 12+'
  },
  {
    id: 'PG009',
    code: 'disallow_vacuum_full',
    title: 'VACUUM FULL inside migration',
    severity: 'error',
    triggeredLock: 'ACCESS_EXCLUSIVE',
    summary: 'Completely rewrites the table into a new disk file holding ACCESS EXCLUSIVE.',
    whyDangerous: 'VACUUM FULL locks the table exclusively against all reads and writes while reading every row and recreating the file on disk. Never use it in migration scripts or automated CI/CD pipelines.',
    safeAlternative: 'Use online repacking utilities like pg_repack or pg_squeeze, or schedule standard autovacuum tuning during quiet hours.',
    badSnippet: 'VACUUM FULL orders;',
    safeSnippet: `-- Avoid VACUUM FULL in migrations!\n-- For zero-downtime online table defragmentation, use pg_repack:\n-- $ pg_repack -d mydb -t orders`,
    postgresVersions: 'All versions'
  },
  {
    id: 'PG010',
    code: 'volatile_default_value',
    title: 'ADD COLUMN with volatile DEFAULT',
    severity: 'error',
    triggeredLock: 'ACCESS_EXCLUSIVE',
    summary: 'Functions like random(), uuid_generate_v4(), or now() force a full table rewrite.',
    whyDangerous: 'Since PostgreSQL 11, ADD COLUMN with a constant or immutable default value is instantaneous (metadata-only update). However, if the DEFAULT expression is volatile (like random(), gen_random_uuid(), clock_timestamp()), Postgres is forced to evaluate it for every row on disk, rewriting the table under ACCESS EXCLUSIVE lock.',
    safeAlternative: 'Add the column as nullable without a default first, then set the default for future inserts, and finally backfill existing records in batches.',
    badSnippet: 'ALTER TABLE audit_logs ADD COLUMN token text DEFAULT md5(random()::text);',
    safeSnippet: `-- Step 1: Add column nullable (instant catalog update)\nALTER TABLE audit_logs ADD COLUMN token text;\n\n-- Step 2: Set default for future rows\nALTER TABLE audit_logs ALTER COLUMN token SET DEFAULT md5(random()::text);\n\n-- Step 3: Backfill existing rows in non-blocking batches\n-- UPDATE audit_logs SET token = md5(random()::text) WHERE id BETWEEN 1 AND 5000;`,
    postgresVersions: 'PG 11+'
  }
];
