export interface MigrationSample {
  id: string;
  name: string;
  category: 'dangerous' | 'mixed' | 'safe';
  description: string;
  sql: string;
}

export const MIGRATION_SAMPLES: MigrationSample[] = [
  {
    id: 'ecommerce_danger',
    name: 'High-Risk E-Commerce Migration (Critical Outage Risk)',
    category: 'dangerous',
    description: 'Contains non-concurrent index creation, foreign key constraint without NOT VALID, and SET NOT NULL on a 5M row orders table.',
    sql: `-- Migration: 20261216_add_orders_indexes.sql
-- Missing SET lock_timeout!

-- 1. Create index on high-volume table
CREATE INDEX idx_orders_customer_id ON orders (customer_id);

-- 2. Add foreign key without NOT VALID (scans both orders and users)
ALTER TABLE orders ADD CONSTRAINT fk_orders_customer
  FOREIGN KEY (customer_id) REFERENCES users (id);

-- 3. Set not null on large table
ALTER TABLE orders ALTER COLUMN payment_status SET NOT NULL;
`,
  },
  {
    id: 'auth_danger',
    name: 'User Authentication Schema Migration',
    category: 'dangerous',
    description: 'Contains non-concurrent DROP INDEX, volatile DEFAULT column rewrite, and column data type alteration.',
    sql: `-- Migration: 20261216_update_auth_tokens.sql
-- Missing SET lock_timeout!

-- 1. Drop old session index
DROP INDEX idx_user_sessions_token;

-- 2. Add column with volatile default (evaluates for every row on disk)
ALTER TABLE users ADD COLUMN security_token text DEFAULT md5(random()::text);

-- 3. Alter column type (forces full table rewrite on 10M rows)
ALTER TABLE users ALTER COLUMN phone_number TYPE varchar(64);

-- 4. Check constraint without NOT VALID
ALTER TABLE users ADD CONSTRAINT chk_user_email CHECK (char_length(email) > 5);
`,
  },
  {
    id: 'maintenance_danger',
    name: 'Table Defrag & Reindexing',
    category: 'dangerous',
    description: 'Contains VACUUM FULL and non-concurrent REINDEX TABLE inside automated migration.',
    sql: `-- Migration: 20261216_nightly_defrag.sql

-- 1. Exclusive table rewrite (forbidden in production migrations)
VACUUM FULL payment_events;

-- 2. Non-concurrent table reindex (locks reads and writes)
REINDEX TABLE transactions;
`,
  },
  {
    id: 'safe_migration',
    name: 'Safe Zero-Downtime Migration (Approved)',
    category: 'safe',
    description: 'Implements lock_timeout, CREATE INDEX CONCURRENTLY, and two-step constraint validation.',
    sql: `-- Migration: 20261216_safe_order_expansion.sql

-- 1. Fail-fast lock timeout (prevents queue buildup)
SET lock_timeout = '2s';
SET statement_timeout = '30s';

-- 2. Safe concurrent index build (writes & reads continue normally)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_orders_created_at
  ON orders (created_at);

-- 3. Step 1: Add foreign key without scanning existing rows
ALTER TABLE orders ADD CONSTRAINT fk_orders_store
  FOREIGN KEY (store_id) REFERENCES stores (id) NOT VALID;

-- 4. Step 2: Validate constraint in background
ALTER TABLE orders VALIDATE CONSTRAINT fk_orders_store;
`,
  },
  {
    id: 'inline_ignore',
    name: 'Migration with Inline Audit Bypass',
    category: 'mixed',
    description: 'Demonstrates manual bypass comments: -- lock-guard:ignore-next-line reason="..."',
    sql: `SET lock_timeout = '2s';

-- Normal concurrent index
CREATE INDEX CONCURRENTLY idx_users_active ON users (is_active);

-- lock-guard:ignore-next-line reason="Approved in RFC-402 maintenance window"
ALTER TABLE users ALTER COLUMN role SET NOT NULL;
`,
  },
];
