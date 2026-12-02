#!/usr/bin/env node
import path from 'node:path';
import process from 'node:process';
import { lintDirectory } from '../src/index.js';

const targetDir = path.resolve(process.cwd(), process.argv[2] || '.');
const issues = lintDirectory(targetDir);

if (issues.length === 0) {
  console.log('✓ agent-lint: All agent configuration files passed.');
  process.exit(0);
}

let errorCount = 0;
for (const issue of issues) {
  const tag = issue.severity === 'error' ? 'ERROR' : 'WARN ';
  if (issue.severity === 'error') errorCount++;
  console.log(`[${tag}] ${issue.file} (${issue.rule}): ${issue.message}`);
}

console.log(`\nFound ${issues.length} issue(s) (${errorCount} error(s)).`);
process.exit(errorCount > 0 ? 1 : 0);
