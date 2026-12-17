import { Injectable } from '@angular/core';
import {
  AnalysisSummary,
  LOCK_LEVEL_DETAILS,
  LOCK_RULES,
  LockLevel,
  RuleViolation,
} from '../models/lock-rules.model';

export interface ParsedStatement {
  sql: string;
  startLine: number;
  endLine: number;
  isIgnored: boolean;
  ignoreReason?: string;
}

@Injectable({
  providedIn: 'root',
})
export class SqlAnalyzer {
  /**
   * Analyzes PostgreSQL migration SQL script and returns violations and summary
   */
  analyze(sqlText: string): AnalysisSummary {
    const lines = sqlText.split('\n');
    const statements = this.extractStatements(sqlText, lines);

    const violations: RuleViolation[] = [];
    const tablesImpacted = new Set<string>();
    let hasLockTimeout = false;
    let lockTimeoutValue: string | undefined = undefined;

    // First check for lock_timeout in script
    for (const stmt of statements) {
      const normalized = stmt.sql.trim().toLowerCase();
      const matchTimeout = normalized.match(/set\s+(?:local\s+)?lock_timeout\s*=\s*['"]?([0-9a-zA-Z_]+)['"]?/i);
      if (matchTimeout) {
        hasLockTimeout = true;
        lockTimeoutValue = matchTimeout[1];
        break;
      }
    }

    // Check if script has any DDL operations
    const hasDDL = statements.some((s) => this.isDDLStatement(s.sql));

    if (hasDDL && !hasLockTimeout) {
      const rule = LOCK_RULES.find((r) => r.id === 'PG007')!;
      violations.push({
        ruleId: rule.id,
        code: rule.code,
        line: 1,
        statement: statements[0]?.sql || 'SCRIPT_START',
        table: 'All Affected Tables',
        severity: rule.severity,
        lockLevel: rule.triggeredLock,
        title: rule.title,
        message: 'No lock_timeout configured. If a migration waits on a lock, all incoming queries will queue behind it.',
        whyDangerous: rule.whyDangerous,
        safeAlternative: rule.safeAlternative,
        suggestedSql: "SET lock_timeout = '2s';\nSET statement_timeout = '30s';",
      });
    }

    // Evaluate each statement
    for (const stmt of statements) {
      const trimmed = stmt.sql.trim();
      if (!trimmed) continue;

      const detectedTable = this.extractTableName(trimmed);
      if (detectedTable && detectedTable !== 'UNKNOWN') {
        tablesImpacted.add(detectedTable);
      }

      this.checkStatementRules(stmt, violations);
    }

    // Compute max lock level
    let maxLockLevel: LockLevel = 'ACCESS_SHARE';
    let maxLevelRank = 1;

    for (const v of violations) {
      if (v.isIgnored) continue;
      const rank = LOCK_LEVEL_DETAILS[v.lockLevel]?.levelNumber ?? 1;
      if (rank > maxLevelRank) {
        maxLevelRank = rank;
        maxLockLevel = v.lockLevel;
      }
    }

    const nonIgnoredViolations = violations.filter((v) => !v.isIgnored);
    const errorsCount = nonIgnoredViolations.filter((v) => v.severity === 'error').length;
    const warningsCount = nonIgnoredViolations.filter((v) => v.severity === 'warning').length;

    const lockInfo = LOCK_LEVEL_DETAILS[maxLockLevel];

    return {
      totalStatements: statements.length,
      violationsCount: nonIgnoredViolations.length,
      errorsCount,
      warningsCount,
      maxLockLevel,
      hasLockTimeout,
      lockTimeoutValue,
      blocksReads: lockInfo.blocksReads,
      blocksWrites: lockInfo.blocksWrites,
      tablesImpacted: Array.from(tablesImpacted),
      safeAlternativeSql: this.generateSafeAlternative(sqlText, violations),
      allViolations: violations,
    };
  }

  private isDDLStatement(sql: string): boolean {
    const clean = sql.trim().toLowerCase();
    return /^(alter\s+table|create\s+index|drop\s+index|create\s+table|drop\s+table|reindex|vacuum|truncate)/i.test(
      clean
    );
  }

  private extractStatements(fullText: string, lines: string[]): ParsedStatement[] {
    const statements: ParsedStatement[] = [];
    let currentSql = '';
    let startLine = 1;
    let inSingleQuote = false;
    let inDollarQuote: string | null = null;
    let inLineComment = false;
    let inBlockComment = false;
    let lastIgnoreComment: { reason?: string } | null = null;

    let lineNum = 1;
    let i = 0;

    while (i < fullText.length) {
      const char = fullText[i];
      const nextChar = fullText[i + 1] || '';

      if (char === '\n') {
        // Check for lock-guard bypass comments on this line
        const lineText = lines[lineNum - 1] || '';
        const ignoreMatch = lineText.match(/--\s*lock-guard:ignore(?:-next-line)?(?:\s+reason=["']([^"']+)["'])?/i);
        if (ignoreMatch) {
          lastIgnoreComment = { reason: ignoreMatch[1] || 'Manually approved bypass' };
        }

        lineNum++;
        if (inLineComment) inLineComment = false;
      }

      // Handle comments & quotes
      if (!inSingleQuote && !inDollarQuote) {
        if (!inLineComment && !inBlockComment) {
          if (char === '-' && nextChar === '-') {
            inLineComment = true;
          } else if (char === '/' && nextChar === '*') {
            inBlockComment = true;
          } else if (char === "'") {
            inSingleQuote = true;
          } else if (char === '$') {
            const dollarMatch = fullText.slice(i).match(/^\$([a-zA-Z0-9_]*)\$/);
            if (dollarMatch) {
              inDollarQuote = dollarMatch[0];
              i += dollarMatch[0].length - 1;
            }
          }
        } else if (inBlockComment && char === '*' && nextChar === '/') {
          inBlockComment = false;
          currentSql += '*/';
          i += 2;
          continue;
        }
      } else if (inSingleQuote) {
        if (char === "'" && nextChar === "'") {
          currentSql += "''";
          i += 2;
          continue;
        } else if (char === "'") {
          inSingleQuote = false;
        }
      } else if (inDollarQuote) {
        if (fullText.startsWith(inDollarQuote, i)) {
          currentSql += inDollarQuote;
          i += inDollarQuote.length;
          inDollarQuote = null;
          continue;
        }
      }

      currentSql += char;

      // End of statement
      if (char === ';' && !inSingleQuote && !inDollarQuote && !inLineComment && !inBlockComment) {
        const trimmed = currentSql.trim();
        if (trimmed && trimmed !== ';') {
          statements.push({
            sql: trimmed,
            startLine,
            endLine: lineNum,
            isIgnored: !!lastIgnoreComment,
            ignoreReason: lastIgnoreComment?.reason,
          });
        }
        currentSql = '';
        startLine = lineNum;
        lastIgnoreComment = null;
      }

      i++;
    }

    if (currentSql.trim()) {
      statements.push({
        sql: currentSql.trim(),
        startLine,
        endLine: lineNum,
        isIgnored: !!lastIgnoreComment,
        ignoreReason: lastIgnoreComment?.reason,
      });
    }

    return statements;
  }

  private extractTableName(sql: string): string {
    const clean = sql.replace(/\s+/g, ' ');

    // ALTER TABLE [ONLY] <table_name>
    const alterMatch = clean.match(/alter\s+table\s+(?:only\s+)?([a-zA-Z0-9_."]+)/i);
    if (alterMatch) return alterMatch[1].replace(/["']/g, '');

    // CREATE INDEX ... ON <table_name>
    const createIndexMatch = clean.match(/create\s+(?:unique\s+)?index\s+(?:concurrently\s+)?(?:if\s+not\s+exists\s+)?[a-zA-Z0-9_."]+\s+on\s+(?:only\s+)?([a-zA-Z0-9_."]+)/i);
    if (createIndexMatch) return createIndexMatch[1].replace(/["']/g, '');

    // REINDEX TABLE <table_name>
    const reindexMatch = clean.match(/reindex\s+(?:table\s+|index\s+)?(?:concurrently\s+)?([a-zA-Z0-9_."]+)/i);
    if (reindexMatch) return reindexMatch[1].replace(/["']/g, '');

    // VACUUM [FULL] [table_name]
    const vacuumMatch = clean.match(/vacuum\s+(?:full\s+)?([a-zA-Z0-9_."]+)/i);
    if (vacuumMatch) return vacuumMatch[1].replace(/["']/g, '');

    return 'UNKNOWN';
  }

  private checkStatementRules(stmt: ParsedStatement, violations: RuleViolation[]) {
    const rawSql = stmt.sql;
    const cleanSql = rawSql.replace(/\s+/g, ' ').trim();
    const table = this.extractTableName(cleanSql);

    // 1. PG001: CREATE INDEX without CONCURRENTLY
    if (/create\s+(?:unique\s+)?index\s+(?!concurrently)/i.test(cleanSql)) {
      const rule = LOCK_RULES.find((r) => r.id === 'PG001')!;
      const fixed = cleanSql.replace(/create\s+(unique\s+)?index/i, (m, u) => `CREATE ${u || ''}INDEX CONCURRENTLY`);
      violations.push({
        ruleId: rule.id,
        code: rule.code,
        line: stmt.startLine,
        statement: rawSql,
        table,
        severity: rule.severity,
        lockLevel: rule.triggeredLock,
        title: rule.title,
        message: 'CREATE INDEX without CONCURRENTLY takes a SHARE lock and blocks all INSERT, UPDATE, and DELETE operations.',
        whyDangerous: rule.whyDangerous,
        safeAlternative: rule.safeAlternative,
        suggestedSql: fixed + (fixed.endsWith(';') ? '' : ';'),
        isIgnored: stmt.isIgnored,
        ignoreReason: stmt.ignoreReason,
      });
    }

    // 2. PG002: DROP INDEX without CONCURRENTLY
    if (/drop\s+index\s+(?!concurrently)/i.test(cleanSql)) {
      const rule = LOCK_RULES.find((r) => r.id === 'PG002')!;
      const fixed = cleanSql.replace(/drop\s+index(?:\s+if\s+exists)?/i, 'DROP INDEX CONCURRENTLY IF EXISTS');
      violations.push({
        ruleId: rule.id,
        code: rule.code,
        line: stmt.startLine,
        statement: rawSql,
        table,
        severity: rule.severity,
        lockLevel: rule.triggeredLock,
        title: rule.title,
        message: 'DROP INDEX without CONCURRENTLY acquires ACCESS EXCLUSIVE lock on both the table and index.',
        whyDangerous: rule.whyDangerous,
        safeAlternative: rule.safeAlternative,
        suggestedSql: fixed + (fixed.endsWith(';') ? '' : ';'),
        isIgnored: stmt.isIgnored,
        ignoreReason: stmt.ignoreReason,
      });
    }

    // 3. PG003: ADD CONSTRAINT ... FOREIGN KEY without NOT VALID
    if (/alter\s+table\s+.*add\s+(?:constraint\s+[a-zA-Z0-9_"]+\s+)?foreign\s+key/i.test(cleanSql)) {
      if (!/\bnot\s+valid\b/i.test(cleanSql)) {
        const rule = LOCK_RULES.find((r) => r.id === 'PG003')!;
        const constraintNameMatch = cleanSql.match(/add\s+constraint\s+([a-zA-Z0-9_"]+)/i);
        const constraintName = constraintNameMatch ? constraintNameMatch[1] : 'fk_name';
        const fixedPart1 = cleanSql.replace(/;?$/, ' NOT VALID;');
        const fixedPart2 = `ALTER TABLE ${table} VALIDATE CONSTRAINT ${constraintName};`;

        violations.push({
          ruleId: rule.id,
          code: rule.code,
          line: stmt.startLine,
          statement: rawSql,
          table,
          severity: rule.severity,
          lockLevel: rule.triggeredLock,
          title: rule.title,
          message: 'Adding FOREIGN KEY without NOT VALID scans both referenced and referencing tables under SHARE ROW EXCLUSIVE lock.',
          whyDangerous: rule.whyDangerous,
          safeAlternative: rule.safeAlternative,
          suggestedSql: `${fixedPart1}\n${fixedPart2}`,
          isIgnored: stmt.isIgnored,
          ignoreReason: stmt.ignoreReason,
        });
      }
    }

    // 4. PG004: ADD CONSTRAINT ... CHECK without NOT VALID
    if (/alter\s+table\s+.*add\s+(?:constraint\s+[a-zA-Z0-9_"]+\s+)?check/i.test(cleanSql)) {
      if (!/\bnot\s+valid\b/i.test(cleanSql)) {
        const rule = LOCK_RULES.find((r) => r.id === 'PG004')!;
        const constraintNameMatch = cleanSql.match(/add\s+constraint\s+([a-zA-Z0-9_"]+)/i);
        const constraintName = constraintNameMatch ? constraintNameMatch[1] : `${table}_chk`;
        const fixedPart1 = cleanSql.replace(/;?$/, ' NOT VALID;');
        const fixedPart2 = `ALTER TABLE ${table} VALIDATE CONSTRAINT ${constraintName};`;

        violations.push({
          ruleId: rule.id,
          code: rule.code,
          line: stmt.startLine,
          statement: rawSql,
          table,
          severity: rule.severity,
          lockLevel: rule.triggeredLock,
          title: rule.title,
          message: 'Adding a CHECK constraint without NOT VALID locks the table with ACCESS EXCLUSIVE while validating every existing row.',
          whyDangerous: rule.whyDangerous,
          safeAlternative: rule.safeAlternative,
          suggestedSql: `${fixedPart1}\n${fixedPart2}`,
          isIgnored: stmt.isIgnored,
          ignoreReason: stmt.ignoreReason,
        });
      }
    }

    // 5. PG005: ALTER COLUMN ... SET NOT NULL
    if (/alter\s+table\s+.*alter\s+column\s+([a-zA-Z0-9_"]+)\s+set\s+not\s+null/i.test(cleanSql)) {
      const matchCol = cleanSql.match(/alter\s+column\s+([a-zA-Z0-9_"]+)\s+set\s+not\s+null/i);
      const colName = matchCol ? matchCol[1] : 'col';
      const rule = LOCK_RULES.find((r) => r.id === 'PG005')!;
      const chkName = `${table}_${colName}_not_null`;

      const safeRewrite = [
        `-- Step 1: Add non-blocking CHECK constraint`,
        `ALTER TABLE ${table} ADD CONSTRAINT ${chkName} CHECK (${colName} IS NOT NULL) NOT VALID;`,
        `-- Step 2: Validate existing rows in background`,
        `ALTER TABLE ${table} VALIDATE CONSTRAINT ${chkName};`,
        `-- Step 3: Fast SET NOT NULL (instantaneous in PG 12+ using existing validated constraint)`,
        `ALTER TABLE ${table} ALTER COLUMN ${colName} SET NOT NULL;`,
      ].join('\n');

      violations.push({
        ruleId: rule.id,
        code: rule.code,
        line: stmt.startLine,
        statement: rawSql,
        table,
        severity: rule.severity,
        lockLevel: rule.triggeredLock,
        title: rule.title,
        message: 'SET NOT NULL triggers a full table scan while holding ACCESS EXCLUSIVE lock.',
        whyDangerous: rule.whyDangerous,
        safeAlternative: rule.safeAlternative,
        suggestedSql: safeRewrite,
        isIgnored: stmt.isIgnored,
        ignoreReason: stmt.ignoreReason,
      });
    }

    // 6. PG006: ALTER COLUMN ... TYPE
    if (/alter\s+table\s+.*alter\s+column\s+([a-zA-Z0-9_"]+)\s+(?:set\s+data\s+)?type\s+([a-zA-Z0-9_()]+)/i.test(cleanSql)) {
      const matchCol = cleanSql.match(/alter\s+column\s+([a-zA-Z0-9_"]+)\s+(?:set\s+data\s+)?type\s+([a-zA-Z0-9_()]+)/i);
      const colName = matchCol ? matchCol[1] : 'col';
      const newType = matchCol ? matchCol[2] : 'new_type';
      const rule = LOCK_RULES.find((r) => r.id === 'PG006')!;

      const safeRewrite = [
        `-- Expand & Contract migration pattern for ${table}.${colName}:`,
        `-- Step 1: Add new column (instant catalog update)`,
        `ALTER TABLE ${table} ADD COLUMN ${colName}_new ${newType};`,
        `-- Step 2: Backfill existing rows asynchronously in batches`,
        `-- UPDATE ${table} SET ${colName}_new = ${colName} WHERE ...;`,
        `-- Step 3: Point application writes to ${colName}_new, then drop old column later.`,
      ].join('\n');

      violations.push({
        ruleId: rule.id,
        code: rule.code,
        line: stmt.startLine,
        statement: rawSql,
        table,
        severity: rule.severity,
        lockLevel: rule.triggeredLock,
        title: rule.title,
        message: 'Altering column data type causes a full table rewrite holding ACCESS EXCLUSIVE lock.',
        whyDangerous: rule.whyDangerous,
        safeAlternative: rule.safeAlternative,
        suggestedSql: safeRewrite,
        isIgnored: stmt.isIgnored,
        ignoreReason: stmt.ignoreReason,
      });
    }

    // 8. PG008: REINDEX without CONCURRENTLY
    if (/reindex\s+(?:table|index|schema|database)?\s*(?!concurrently)[a-zA-Z0-9_."]+/i.test(cleanSql)) {
      const rule = LOCK_RULES.find((r) => r.id === 'PG008')!;
      const fixed = cleanSql.replace(/reindex\s+(table|index)?/i, (m, kind) => `REINDEX ${kind ? kind + ' ' : ''}CONCURRENTLY`);
      violations.push({
        ruleId: rule.id,
        code: rule.code,
        line: stmt.startLine,
        statement: rawSql,
        table,
        severity: rule.severity,
        lockLevel: rule.triggeredLock,
        title: rule.title,
        message: 'REINDEX without CONCURRENTLY acquires ACCESS EXCLUSIVE lock on the table and rebuilds all indexes.',
        whyDangerous: rule.whyDangerous,
        safeAlternative: rule.safeAlternative,
        suggestedSql: fixed + (fixed.endsWith(';') ? '' : ';'),
        isIgnored: stmt.isIgnored,
        ignoreReason: stmt.ignoreReason,
      });
    }

    // 9. PG009: VACUUM FULL
    if (/vacuum\s+full/i.test(cleanSql)) {
      const rule = LOCK_RULES.find((r) => r.id === 'PG009')!;
      violations.push({
        ruleId: rule.id,
        code: rule.code,
        line: stmt.startLine,
        statement: rawSql,
        table,
        severity: rule.severity,
        lockLevel: rule.triggeredLock,
        title: rule.title,
        message: 'VACUUM FULL rewrites the entire table into a new file on disk under ACCESS EXCLUSIVE lock. Forbidden in migrations.',
        whyDangerous: rule.whyDangerous,
        safeAlternative: rule.safeAlternative,
        suggestedSql: `-- Do NOT execute VACUUM FULL in migrations!\n-- Use online defragmentation: pg_repack -d mydb -t ${table}`,
        isIgnored: stmt.isIgnored,
        ignoreReason: stmt.ignoreReason,
      });
    }

    // 10. PG010: ADD COLUMN with volatile DEFAULT
    if (/alter\s+table\s+.*add\s+column\s+([a-zA-Z0-9_"]+)\s+([a-zA-Z0-9_()]+)\s+default\s+([^;,]+)/i.test(cleanSql)) {
      const match = cleanSql.match(/add\s+column\s+([a-zA-Z0-9_"]+)\s+([a-zA-Z0-9_()]+)\s+default\s+([^;,]+)/i);
      const colName = match ? match[1] : 'col';
      const colType = match ? match[2] : 'text';
      const defValue = match ? match[3].trim() : '';

      // Check if default is volatile
      const isVolatile = /random\(|gen_random_uuid\(|uuid_generate|clock_timestamp\(|statement_timestamp\(|timeofday\(|now\(\)/i.test(
        defValue
      );

      if (isVolatile) {
        const rule = LOCK_RULES.find((r) => r.id === 'PG010')!;
        const safeRewrite = [
          `-- Step 1: Add column without default (instant catalog update)`,
          `ALTER TABLE ${table} ADD COLUMN ${colName} ${colType};`,
          `-- Step 2: Set default for future rows`,
          `ALTER TABLE ${table} ALTER COLUMN ${colName} SET DEFAULT ${defValue};`,
          `-- Step 3: Backfill existing rows in non-blocking background batches`,
          `-- UPDATE ${table} SET ${colName} = ${defValue} WHERE ${colName} IS NULL;`,
        ].join('\n');

        violations.push({
          ruleId: rule.id,
          code: rule.code,
          line: stmt.startLine,
          statement: rawSql,
          table,
          severity: rule.severity,
          lockLevel: rule.triggeredLock,
          title: rule.title,
          message: `ADD COLUMN with volatile default expression '${defValue}' forces a full table rewrite holding ACCESS EXCLUSIVE lock.`,
          whyDangerous: rule.whyDangerous,
          safeAlternative: rule.safeAlternative,
          suggestedSql: safeRewrite,
          isIgnored: stmt.isIgnored,
          ignoreReason: stmt.ignoreReason,
        });
      }
    }
  }

  /**
   * Generates production-ready, zero-downtime SQL equivalent of the analyzed script
   */
  generateSafeAlternative(originalSql: string, violations: RuleViolation[]): string {
    const lines: string[] = [];

    // Prepend safety timeouts
    lines.push(`-- ========================================================`);
    lines.push(`-- pg-lock-guard: Production Zero-Downtime Safe Migration`);
    lines.push(`-- Generated with PostgreSQL Migration Lock Guard`);
    lines.push(`-- ========================================================`);
    lines.push(``);
    lines.push(`-- 1. Fast-fail timeout protection: prevents unbounded lock queuing`);
    lines.push(`SET lock_timeout = '2s';`);
    lines.push(`SET statement_timeout = '30s';`);
    lines.push(``);

    // If there are specific statement replacements, output them
    const activeViolations = violations.filter((v) => !v.isIgnored && v.ruleId !== 'PG007');

    if (activeViolations.length === 0) {
      // Just original with timeouts
      return `${lines.join('\n')}\n${originalSql.trim()}`;
    }

    lines.push(`-- Safe DDL execution with non-blocking concurrency:`);
    for (const v of activeViolations) {
      lines.push(``);
      lines.push(`-- [${v.ruleId}] ${v.title}`);
      lines.push(v.suggestedSql);
    }

    return lines.join('\n');
  }
}
