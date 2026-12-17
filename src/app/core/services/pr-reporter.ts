import { Injectable } from '@angular/core';
import { AnalysisSummary } from '../models/lock-rules.model';

@Injectable({
  providedIn: 'root',
})
export class PrReporter {
  /**
   * Generates formatted GitHub Pull Request Comment markdown
   */
  generateMarkdownComment(summary: AnalysisSummary, fileName = 'db/migrations/20261216_ecommerce_schema.sql'): string {
    const hasIssues = summary.violationsCount > 0;
    const statusIcon = summary.errorsCount > 0 ? '❌' : summary.warningsCount > 0 ? '⚠️' : '✅';
    const statusText =
      summary.errorsCount > 0
        ? '**High Risk DDL Locks Detected** — Action Required before merge'
        : summary.warningsCount > 0
        ? '**DDL Warnings Detected** — Review recommended'
        : '**All Checks Passed** — Migration is production zero-downtime safe';

    let md = `## ${statusIcon} PostgreSQL Migration Lock Guard Report\n\n`;
    md += `> **File:** \`${fileName}\`\n`;
    md += `> **Status:** ${statusText}\n`;
    md += `> **Highest Lock Triggered:** \`${summary.maxLockLevel}\`\n`;
    md += `> **Tables Impacted:** ${summary.tablesImpacted.map((t) => `\`${t}\``).join(', ') || 'None'}\n\n`;

    if (!summary.hasLockTimeout) {
      md += `> 🚨 **CRITICAL NOTICE:** No \`lock_timeout\` configured in this migration script. Blocked DDL can freeze the entire connection pool.\n\n`;
    }

    if (!hasIssues) {
      md += `### ✨ Clean Migration\n`;
      md += `No blocking lock patterns or missing timeouts found. Safe to execute on live production database.\n`;
      return md;
    }

    md += `### 🔍 Detected Violations (${summary.violationsCount})\n\n`;
    md += `| Rule | Line | Severity | Lock Level | Table | Operation |\n`;
    md += `| :--- | :--- | :--- | :--- | :--- | :--- |\n`;

    for (const v of summary.allViolations) {
      const sevBadge = v.severity === 'error' ? '🔴 Error' : '🟡 Warning';
      md += `| **[${v.ruleId}]** | L${v.line} | ${sevBadge} | \`${v.lockLevel}\` | \`${v.table}\` | ${v.title} |\n`;
    }

    md += `\n---\n\n`;
    md += `### 🛠️ Remediation & Safe Rewrite\n\n`;

    for (const v of summary.allViolations.filter((v) => !v.isIgnored)) {
      md += `<details>\n<summary><b>[${v.ruleId}] ${v.title} (Line ${v.line})</b></summary>\n\n`;
      md += `**Why Dangerous:**\n${v.whyDangerous}\n\n`;
      md += `**Problematic Statement:**\n\`\`\`sql\n${v.statement}\n\`\`\`\n\n`;
      md += `**Recommended Zero-Downtime Alternative:**\n\`\`\`sql\n${v.suggestedSql}\n\`\`\`\n\n`;
      md += `</details>\n\n`;
    }

    md += `### 📋 Complete Safe Alternative Script\n\n`;
    md += `\`\`\`sql\n${summary.safeAlternativeSql}\n\`\`\`\n\n`;
    md += `*Generated automatically by [pg-lock-guard](https://github.com/pg-lock-guard/pg-migration-lock-guard)*`;

    return md;
  }

  /**
   * Generates standard SARIF v2.1.0 output for GitHub Code Scanning
   */
  generateSarif(summary: AnalysisSummary, fileName = 'db/migrations/schema.sql'): string {
    const sarif = {
      $schema: 'https://raw.githubusercontent.com/oasis-tcs/sarif-spec/master/Schemata/sarif-schema-2.1.0.json',
      version: '2.1.0',
      runs: [
        {
          tool: {
            driver: {
              name: 'pg-lock-guard',
              version: '1.0.0',
              informationUri: 'https://github.com/pg-lock-guard/pg-migration-lock-guard',
              rules: summary.allViolations.map((v) => ({
                id: v.ruleId,
                name: v.code,
                shortDescription: { text: v.title },
                fullDescription: { text: v.whyDangerous },
                help: { text: v.safeAlternative },
                defaultConfiguration: {
                  level: v.severity === 'error' ? 'error' : 'warning',
                },
              })),
            },
          },
          results: summary.allViolations.map((v) => ({
            ruleId: v.ruleId,
            level: v.severity === 'error' ? 'error' : 'warning',
            message: {
              text: `${v.title} on table '${v.table}'. Triggers '${v.lockLevel}' lock. ${v.message}`,
            },
            locations: [
              {
                physicalLocation: {
                  artifactLocation: {
                    uri: fileName,
                  },
                  region: {
                    startLine: v.line,
                    startColumn: 1,
                  },
                },
              },
            ],
            fixes: [
              {
                description: { text: 'Apply zero-downtime safe DDL rewrite' },
                replacement: v.suggestedSql,
              },
            ],
          })),
        },
      ],
    };

    return JSON.stringify(sarif, null, 2);
  }

  /**
   * Generates standard JSON summary
   */
  generateJson(summary: AnalysisSummary, fileName = 'db/migrations/schema.sql'): string {
    return JSON.stringify(
      {
        fileName,
        summary: {
          totalStatements: summary.totalStatements,
          violationsCount: summary.violationsCount,
          errorsCount: summary.errorsCount,
          warningsCount: summary.warningsCount,
          maxLockLevel: summary.maxLockLevel,
          hasLockTimeout: summary.hasLockTimeout,
          lockTimeoutValue: summary.lockTimeoutValue,
          tablesImpacted: summary.tablesImpacted,
        },
        violations: summary.allViolations,
      },
      null,
      2
    );
  }

  /**
   * Generates terminal output with ANSI colors
   */
  generateTerminalOutput(summary: AnalysisSummary, fileName = 'db/migrations/schema.sql'): string {
    const lines: string[] = [];
    const red = '\u001b[31m';
    const green = '\u001b[32m';
    const yellow = '\u001b[33m';
    const cyan = '\u001b[36m';
    const bold = '\u001b[1m';
    const dim = '\u001b[2m';
    const reset = '\u001b[0m';

    lines.push(`${bold}${cyan}PostgreSQL Migration Lock Guard v1.0.0${reset}`);
    lines.push(`${dim}Scanning ${fileName}...${reset}\n`);

    if (summary.violationsCount === 0) {
      lines.push(`${green}✓ PASS${reset} No dangerous DDL locks detected. Zero-downtime migration ready.`);
      return lines.join('\n');
    }

    lines.push(
      `${bold}${red}FAILED:${reset} Found ${summary.violationsCount} lock issues (${summary.errorsCount} errors, ${summary.warningsCount} warnings)\n`
    );

    for (const v of summary.allViolations) {
      const color = v.severity === 'error' ? red : yellow;
      const tag = v.severity === 'error' ? 'ERROR' : 'WARN ';
      lines.push(`${color}${bold}[${tag}] ${v.ruleId}${reset} at ${cyan}${fileName}:${v.line}${reset}`);
      lines.push(`  ${bold}Table:${reset} ${v.table}  ${bold}Lock:${reset} ${color}${v.lockLevel}${reset}`);
      lines.push(`  ${dim}Detail:${reset} ${v.title}`);
      lines.push(`  ${bold}Problem:${reset} ${v.message}`);
      lines.push(`  ${green}Fix:${reset} ${v.safeAlternative.split('\n')[0]}`);
      lines.push('');
    }

    if (!summary.hasLockTimeout) {
      lines.push(`${red}CRITICAL: Missing 'SET lock_timeout = ...' at start of file.${reset}`);
    }

    return lines.join('\n');
  }
}
