#!/usr/bin/env node
/**
 * Agent／開發者環境健檢。優先輸出可行動的下一步。
 *
 * Usage:
 *   npm run doctor
 *   npm run doctor -- --json
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const JSON_OUT = process.argv.includes('--json');

function run(cmd, args) {
  const res = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8' });
  return {
    ok: res.status === 0,
    status: res.status ?? 1,
    stdout: (res.stdout || '').trim(),
    stderr: (res.stderr || '').trim(),
  };
}

const csvPath = path.join(ROOT, 'data', 'AndroMoney.csv');
const checks = [];

checks.push({
  id: 'node',
  ok: true,
  detail: `node ${process.version}`,
});

const typecheck = run('npx', ['tsc', '--noEmit']);
checks.push({
  id: 'typecheck',
  ok: typecheck.ok,
  detail: typecheck.ok ? 'tsc --noEmit passed' : (typecheck.stdout || typecheck.stderr).split('\n').slice(0, 8).join('\n'),
  next: typecheck.ok ? undefined : 'Fix TypeScript errors, then re-run npm run doctor',
});

const invariants = run('node', ['scripts/check-invariants.mjs', '--json']);
let invPayload = { ok: false, violations: [] };
try {
  invPayload = JSON.parse(invariants.stdout || '{}');
} catch {
  invPayload = { ok: false, violations: [], parseError: true };
}
checks.push({
  id: 'invariants',
  ok: !!invPayload.ok,
  detail: invPayload.ok
    ? 'all invariants passed'
    : `${(invPayload.violations || []).length} violation(s)`,
  violations: invPayload.violations,
  next: invPayload.ok ? undefined : 'See scripts/check-invariants.mjs rules; fix or whitelist with justification',
});

const hasCsv = fs.existsSync(csvPath);
checks.push({
  id: 'fixture-csv',
  ok: true,
  optional: true,
  detail: hasCsv
    ? 'data/AndroMoney.csv present — fixture／analyze／audit available'
    : 'data/AndroMoney.csv missing — fixture suites will skip; unit tests still run',
  next: hasCsv ? undefined : 'Place AndroMoney export at data/AndroMoney.csv for full fixture checks',
});

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
checks.push({
  id: 'scripts',
  ok: !!(pkg.scripts?.typecheck && pkg.scripts?.check && pkg.scripts?.verify && pkg.scripts?.smoke),
  detail: 'typecheck / check / verify / smoke scripts registered',
});

const ok = checks.every((c) => c.ok);
const report = {
  ok,
  repo: 'finance-app-native',
  checks,
  commands: {
    smoke: 'npm run smoke',
    verify: 'npm run verify',
    unit: 'npm run test:unit',
    fixtures: hasCsv ? 'npm run test:csv' : null,
    featureMap: 'docs/feature-map/README.md',
    maestro: 'maestro/README.md',
  },
};

if (JSON_OUT) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`doctor: ${ok ? 'ok' : 'FAILED'}\n`);
  for (const c of checks) {
    const mark = c.ok ? '✓' : '✗';
    console.log(`${mark} [${c.id}] ${c.detail}`);
    if (c.next) console.log(`    → ${c.next}`);
  }
  console.log('\nNext: npm run smoke');
  if (!hasCsv) console.log('Optional: add data/AndroMoney.csv for fixture audits');
}

process.exitCode = ok ? 0 : 1;
