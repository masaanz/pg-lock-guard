# pg-lock-guard — PostgreSQL Migration Lock Guard

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-12--16+-336791.svg?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Go Version](https://img.shields.io/badge/Go-1.22+-00ADD8.svg?logo=go&logoColor=white)](https://golang.org/)

> **Prevent production downtime caused by dangerous PostgreSQL DDL locks automatically in CI/CD.**

---

## 📌 Problem Overview

In high-traffic production environments, seemingly innocent schema migrations (such as `CREATE INDEX`, `ALTER TABLE ... ADD CONSTRAINT`, or `ALTER COLUMN TYPE`) acquire an **`ACCESS EXCLUSIVE`** lock.

This lock blocks all incoming `SELECT`, `INSERT`, `UPDATE`, and `DELETE` queries. More critically, incoming requests queue behind the blocked DDL in PostgreSQL's FIFO lock queue, causing a catastrophic cascading connection pool exhaustion and total application downtime.

### The Solution

`pg-lock-guard` provides:
1. **Static SQL Analyzer (AST Linter)**: Powered by `libpg_query` (PostgreSQL's native C parser) to detect lock escalation and table rewrites without needing a running database.
2. **Dynamic Lock Simulator (Pre-flight Dry-Run)**: Executes migrations in rolled-back transactions or ephemeral testcontainers while monitoring `pg_locks` real-time.
3. **Safe Execution Wrapper**: Retry mechanism with strict `lock_timeout` to protect connection pools.
4. **CI/CD & GitHub PR Bot**: Automates Pull Request comments, blocks unsafe merges, and outputs standard SARIF reports for GitHub Code Scanning.

---

## 🛡️ Rule Matrix (PG001–PG010)

| Rule | Dangerous DDL | Lock Triggered | Safe Alternative |
| :--- | :--- | :--- | :--- |
| **PG001** | `CREATE INDEX ...` | `SHARE` (blocks writes) | `CREATE INDEX CONCURRENTLY ...` |
| **PG002** | `DROP INDEX ...` | `ACCESS EXCLUSIVE` | `DROP INDEX CONCURRENTLY IF EXISTS ...` |
| **PG003** | `ADD CONSTRAINT ... FOREIGN KEY` | `SHARE ROW EXCLUSIVE` | Add `NOT VALID`, then `VALIDATE CONSTRAINT` |
| **PG004** | `ADD CONSTRAINT ... CHECK` | `ACCESS EXCLUSIVE` | Add `NOT VALID`, then `VALIDATE CONSTRAINT` |
| **PG005** | `ALTER COLUMN ... SET NOT NULL` | `ACCESS EXCLUSIVE` (scan) | Add validated CHECK first, then set NOT NULL |
| **PG006** | `ALTER COLUMN ... TYPE ...` | `ACCESS EXCLUSIVE` (rewrite) | Expand & Contract pattern (dual-column) |
| **PG007** | Missing `lock_timeout` | Unbounded queue disaster | Prepend `SET lock_timeout = '2s';` |
| **PG008** | `REINDEX TABLE ...` | `ACCESS EXCLUSIVE` | `REINDEX TABLE CONCURRENTLY ...` |
| **PG009** | `VACUUM FULL` | `ACCESS EXCLUSIVE` (rewrite) | Use `pg_repack` or autovacuum tuning |
| **PG010** | `ADD COLUMN ... DEFAULT volatile()` | `ACCESS EXCLUSIVE` (rewrite) | Add nullable, set default, batch backfill |

---

## ⚖️ Why Not X?

| Capability | `pg-lock-guard` | `strong_migrations` | `squawk` | Manual Review |
| :--- | :--- | :--- | :--- | :--- |
| **Language & Distribution** | **Single Go Binary** | Ruby (Rails-only) | Node.js (npm) | Human |
| **Parser Engine** | **100% Native `libpg_query`** | Ruby AST | JS regex / parser | Eyes |
| **Execution Speed** | **< 80ms startup** | Slow (Ruby VM) | Moderate (Node VM) | Days |
| **Dynamic Simulation** | **✅ Real `pg_locks` dry-run** | ❌ Runtime only | ❌ Static only | ❌ High risk |
| **Migration Tool Support** | **✅ Goose, Flyway, Prisma, Drizzle** | ❌ Rails only | ⚠️ Limited | ✅ All |
| **GitHub Action & SARIF** | **✅ Native PR Bot & SARIF** | ❌ No | ⚠️ Wrapper | ❌ Manual |

---

## 🚀 Quick Start

### 1. Run Static Linter
\`\`\`bash
# Scan a directory of migration files
pglockguard check ./db/migrations

# Scan only files modified against main branch (ideal for CI)
pglockguard check --git-diff origin/main

# Output structured markdown for PR comments
pglockguard check ./db/migrations --format markdown
\`\`\`

### 2. Run Dynamic Lock Simulator
\`\`\`bash
# Simulate migration in rolled-back transaction
pglockguard simulate ./db/migrations/0042_add_idx.sql --dsn "$STAGING_DB_URL"
\`\`\`

### 3. Learn Rules & Remedies
\`\`\`bash
pglockguard explain PG001
\`\`\`

---

## ⚙️ Configuration (`.pglockguard.yml`)

\`\`\`yaml
version: 1
postgres_version: "16"
migration_tool: "auto" # auto | golang-migrate | goose | flyway | prisma | raw

rules:
  require_lock_timeout:
    enabled: true
    max_timeout: "2s"
    severity: "error"

  concurrent_index:
    enabled: true
    severity: "error"

  not_valid_constraint:
    enabled: true
    severity: "warning"

  alter_column_type:
    enabled: true
    severity: "error"

ignore_paths:
  - "migrations/000001_init_schema.sql"

simulator:
  enabled: false
  large_table_threshold_rows: 100000
\`\`\`

### Inline Audit Bypass

You can bypass specific lines when explicitly approved with an audit reason:
\`\`\`sql
-- lock-guard:ignore-next-line reason="Approved in RFC-402 maintenance window"
ALTER TABLE users ALTER COLUMN role SET NOT NULL;
\`\`\`

---

## 🤖 GitHub Action Workflow

\`\`\`yaml
name: DDL Security Check

on:
  pull_request:
    paths:
      - "db/migrations/**"

jobs:
  pg-lock-guard:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pg-lock-guard/pg-migration-lock-guard@v1
        with:
          migrations_dir: "db/migrations"
          github_token: \${{ secrets.GITHUB_TOKEN }}
          sarif_upload: "true"
\`\`\`

---

## 📄 License

MIT License. See [LICENSE](LICENSE) for details.
