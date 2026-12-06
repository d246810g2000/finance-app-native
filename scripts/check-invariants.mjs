#!/usr/bin/env node
/**
 * 機械不變式檢查（Lauren Tan／Dune：捷徑必須編譯失敗）。
 * 不依賴 ESLint；純文字掃描，CI／本地皆可跑。
 *
 * Usage:
 *   node scripts/check-invariants.mjs
 *   node scripts/check-invariants.mjs --json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const JSON_OUT = process.argv.includes('--json');

const SOURCE_ROOTS = ['app', 'components', 'config', 'context', 'features', 'hooks', 'services', 'types', 'utils'];
const EXT = new Set(['.ts', '.tsx']);

/** @type {{ id: string, file: string, line: number, message: string }[]} */
const violations = [];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (EXT.has(path.extname(name))) out.push(full);
  }
  return out;
}

function rel(file) {
  return path.relative(ROOT, file).split(path.sep).join('/');
}

function add(id, file, line, message) {
  violations.push({ id, file: rel(file), line, message });
}

function linesOf(file) {
  return fs.readFileSync(file, 'utf8').split(/\r?\n/);
}

const files = SOURCE_ROOTS.flatMap((d) => walk(path.join(ROOT, d)));

for (const file of files) {
  const r = rel(file);
  const lines = linesOf(file);

  lines.forEach((line, idx) => {
    const n = idx + 1;
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;

    // 1) Hermes-unsafe date string parsing in production code
    if (/new\s+Date\s*\(\s*['"`]\d{4}/.test(line)) {
      add(
        'no-date-string-ctor',
        file,
        n,
        "禁止 new Date('YYYY…')；改用 parseFormattedDate／normalizeDate／本地 Date(y,m,d)",
      );
    }

    // 2) UI 不得直接碰 persistence / sqlite
    if (r.startsWith('app/') || r.startsWith('components/') || r.startsWith('features/')) {
      if (/from\s+['"][^'"]*services\/persistence/.test(line) || /from\s+['"]expo-sqlite['"]/.test(line)) {
        add(
          'no-ui-persistence',
          file,
          n,
          'app／components／features 不得直接 import persistence 或 expo-sqlite；經 FinanceContext',
        );
      }
    }

    // 3) 商業邏輯層不得直接寫 AsyncStorage／FileSystem 紀錄（除 persistence 與白名單服務）
    if (
      r.startsWith('services/') &&
      !r.startsWith('services/persistence/') &&
      !r.endsWith('jsonFileStore.ts')
    ) {
      if (/from\s+['"]expo-sqlite['"]/.test(line)) {
        add('no-service-sqlite', file, n, '除 persistence 外，services 不得直接 import expo-sqlite');
      }
    }
  });
}

/** 禁止依賴已移除的 financeService facade（含測試）。 */
const facadeScan = [...files, ...walk(path.join(ROOT, '__tests__'))];
for (const file of facadeScan) {
  const text = fs.readFileSync(file, 'utf8');
  if (!/from\s+['"][^'"]*financeService['"]/.test(text)) continue;
  add(
    'no-finance-service-import',
    file,
    1,
    '禁止 import financeService；改用 records/*／project/*／aggregationService／merchantAggregate／…',
  );
}

// 5) 產品唯讀：UI 不得出現「改金額／改專案」類 mutation API 命名（粗篩）
for (const file of files) {
  const r = rel(file);
  if (!r.startsWith('app/') && !r.startsWith('components/') && !r.startsWith('features/')) continue;
  const lines = linesOf(file);
  lines.forEach((line, idx) => {
    if (/\b(updateRecordAmount|setRecordProject|batchEditRecords|editRecordAmount)\b/.test(line)) {
      add(
        'readonly-product',
        file,
        idx + 1,
        '產品定位唯讀審視：禁止在 App 內改金額／專案；修正回 AndroMoney 再匯出',
      );
    }
  });
}

// 6) 匯率常數只允許 parsing／config；UI／其他 domain 經 financialPolicy
const EXCHANGE_ALLOW = new Set([
  'config/constants.ts',
  'services/core/parsing.ts',
  'services/core/financialPolicy.ts',
]);
for (const file of files) {
  const r = rel(file);
  if (EXCHANGE_ALLOW.has(r)) continue;
  const lines = linesOf(file);
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
    if (/EXCHANGE_RATES/.test(line)) {
      add(
        'no-direct-exchange-rates',
        file,
        idx + 1,
        '禁止直接讀 EXCHANGE_RATES；改由 services/core/financialPolicy（convertAmountToTwd／getExchangeRate）',
      );
    }
  });
}

if (JSON_OUT) {
  console.log(JSON.stringify({ ok: violations.length === 0, violations }, null, 2));
} else if (violations.length === 0) {
  console.log('check-invariants: ok');
} else {
  console.error(`check-invariants: ${violations.length} violation(s)\n`);
  for (const v of violations) {
    console.error(`  [${v.id}] ${v.file}:${v.line}`);
    console.error(`    ${v.message}`);
  }
  process.exitCode = 1;
}
