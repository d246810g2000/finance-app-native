#!/usr/bin/env node
/**
 * 煙霧驗證：機械閘 + Feature Map 索引存在性。
 * 不做 UI 自動化；裝置流見 maestro/README.md。
 *
 * Usage:
 *   npm run smoke
 *   npm run smoke -- --json
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const JSON_OUT = process.argv.includes('--json');

function run(cmd, args) {
  const res = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8' });
  return { ok: res.status === 0, status: res.status ?? 1, out: `${res.stdout || ''}${res.stderr || ''}`.trim() };
}

const featureMapFiles = [
  'docs/architecture.md',
  'docs/feature-map/README.md',
  'docs/feature-map/services.md',
  'docs/feature-map/dashboard.md',
  'docs/feature-map/upload.md',
  'docs/feature-map/health.md',
  'docs/feature-map/records.md',
  'docs/feature-map/search.md',
  'docs/feature-map/settings.md',
  'docs/feature-map/account.md',
  'docs/feature-map/detail.md',
  'docs/feature-map/budget.md',
  'docs/feature-map/investment.md',
  'docs/feature-map/project.md',
  'docs/feature-map/reconciliation.md',
  'docs/feature-map/travel.md',
  'docs/feature-map/assistant.md',
  'docs/feature-map/merchant.md',
  'docs/feature-map/shell.md',
  'docs/feature-map/launch-checklist.md',
  'app/README.md',
  'features/README.md',
  'services/README.md',
  'docs/README.md',
  'config/README.md',
  '__tests__/README.md',
];

const featureRoots = [
  'features/upload/index.ts',
  'features/upload/UploadScreen.tsx',
  'features/health/index.ts',
  'features/health/HealthScreen.tsx',
  'features/investment/index.ts',
  'features/investment/InvestmentScreen.tsx',
  'features/investment/investmentViewModel.ts',
  'features/investment/investmentPnlViewModel.ts',
  'services/core/rawRecord.ts',
  'features/project/index.ts',
  'features/project/ProjectScreen.tsx',
  'features/reconciliation/index.ts',
  'features/reconciliation/components/ReconciliationModal.tsx',
  'features/reconciliation/ReconciliationRoute.tsx',
  'features/reconciliation/reconciliationRoutes.ts',
  'features/search/index.ts',
  'features/search/SearchModal.tsx',
  'features/travel/index.ts',
  'features/travel/TravelScreen.tsx',
  'features/dashboard/index.ts',
  'features/dashboard/DashboardScreen.tsx',
  'features/records/index.ts',
  'features/records/RecordsScreen.tsx',
  'features/budget/index.ts',
  'features/budget/BudgetScreen.tsx',
  'features/assistant/index.ts',
  'features/assistant/AssistantScreen.tsx',
  'features/merchant/index.ts',
  'features/merchant/MerchantScreen.tsx',
  'features/detail/index.ts',
  'features/detail/DetailModal.tsx',
  'features/account/index.ts',
  'features/account/AccountDetailModal.tsx',
  'features/account/AccountDetailRoute.tsx',
  'features/account/accountRoutes.ts',
  'features/settings/index.ts',
  'features/settings/SettingsModal.tsx',
  'features/shell/index.ts',
  'features/shell/TabLayout.tsx',
  'features/shell/components/HamburgerMenu.tsx',
  'features/travel/TravelDetailRoute.tsx',
  'services/travel/index.ts',
  'services/travel/travelAggregate.ts',
  'services/health/index.ts',
  'services/health/financialHealthService.ts',
  'services/ledger/index.ts',
  'services/ledger/aggregationService.ts',
  'services/investment/index.ts',
  'services/investment/stockTradeService.ts',
  'services/project/index.ts',
  'services/project/projectLifecycle.ts',
  'services/records/index.ts',
  'services/records/csvImportService.ts',
  'services/merchant/index.ts',
  'services/budget/index.ts',
  'services/reconciliation/index.ts',
  'services/platform/index.ts',
  'services/account/index.ts',
];

const checks = [];

const verify = run('npm', ['run', 'verify', '--silent']);
checks.push({
  id: 'verify',
  ok: verify.ok,
  detail: verify.ok ? 'npm run verify passed' : verify.out.split('\n').slice(-12).join('\n'),
  next: verify.ok ? undefined : 'Fix typecheck / invariants / unit tests',
});

const missingMaps = featureMapFiles.filter((f) => !fs.existsSync(path.join(ROOT, f)));
checks.push({
  id: 'feature-map',
  ok: missingMaps.length === 0,
  detail: missingMaps.length === 0
    ? `${featureMapFiles.length} architecture + feature-map docs present`
    : `missing: ${missingMaps.join(', ')}`,
});

const missingFeatures = featureRoots.filter((f) => !fs.existsSync(path.join(ROOT, f)));
checks.push({
  id: 'feature-colocation',
  ok: missingFeatures.length === 0,
  detail: missingFeatures.length === 0
    ? 'core feature packages present'
    : `missing: ${missingFeatures.join(', ')}`,
});

const thinRoutes = [
  'app/(tabs)/upload.tsx',
  'app/(tabs)/health.tsx',
  'app/(tabs)/investment.tsx',
  'app/(tabs)/project.tsx',
  'app/(tabs)/travel.tsx',
  'app/(tabs)/index.tsx',
  'app/(tabs)/records.tsx',
  'app/(tabs)/budget.tsx',
  'app/(tabs)/assistant.tsx',
  'app/(tabs)/merchant.tsx',
];
const thick = [];
for (const f of thinRoutes) {
  const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
  if (!/export\s+\{\s*\w+Screen\s+as\s+default/.test(text) && text.split('\n').length > 8) {
    thick.push(f);
  }
}
checks.push({
  id: 'thin-routes',
  ok: thick.length === 0,
  detail: thick.length === 0
    ? 'main tab routes are thin re-exports'
    : `thick routes: ${thick.join(', ')}`,
});

const servicesDir = path.join(ROOT, 'services');
const flatServiceTs = fs.existsSync(servicesDir)
  ? fs.readdirSync(servicesDir).filter((name) => name.endsWith('.ts') || name.endsWith('.tsx'))
  : [];
checks.push({
  id: 'services-domains',
  ok: flatServiceTs.length === 0,
  detail: flatServiceTs.length === 0
    ? 'services/ root has no flat modules (domain folders only)'
    : `flat services files: ${flatServiceTs.join(', ')}`,
  next: 'Move modules into services/<domain>/ — see docs/architecture.md',
});

const rootConstants = fs.existsSync(path.join(ROOT, 'constants.ts'));
const rootTypesFile = fs.existsSync(path.join(ROOT, 'types.ts'));
checks.push({
  id: 'root-domain-files',
  ok: !rootConstants && !rootTypesFile,
  detail: !rootConstants && !rootTypesFile
    ? 'domain constants/types live under config/ and types/'
    : `legacy root files still present: ${[rootConstants && 'constants.ts', rootTypesFile && 'types.ts'].filter(Boolean).join(', ')}`,
  next: 'Use config/constants.ts and types/index.ts',
});

const testsRootTs = fs.existsSync(path.join(ROOT, '__tests__'))
  ? fs.readdirSync(path.join(ROOT, '__tests__')).filter((name) => name.endsWith('.test.ts'))
  : [];
const allowedRootTests = new Set(['performanceBenchmark.test.ts']);
const strayRootTests = testsRootTs.filter((name) => !allowedRootTests.has(name));
checks.push({
  id: 'tests-colocated',
  ok: strayRootTests.length === 0,
  detail: strayRootTests.length === 0
    ? '__tests__ root only keeps optional benchmarks; unit tests colocated'
    : `stray __tests__ root files: ${strayRootTests.join(', ')}`,
  next: 'Colocate *.test.ts next to modules; fixtures under __tests__/fixtures/',
});

const docsDump = ['docs/monthly-health-scope-report.html', 'docs/financial-health-report.md'].filter((f) =>
  fs.existsSync(path.join(ROOT, f)),
);
checks.push({
  id: 'docs-no-generated-dumps',
  ok: docsDump.length === 0,
  detail: docsDump.length === 0
    ? 'docs/ has no generated analysis dumps'
    : `move/delete dumps: ${docsDump.join(', ')}`,
  next: 'Write analysis outputs to data/ (gitignored)',
});

const constantsText = fs.existsSync(path.join(ROOT, 'config/constants.ts'))
  ? fs.readFileSync(path.join(ROOT, 'config/constants.ts'), 'utf8')
  : '';
checks.push({
  id: 'config-no-theme-reexport',
  ok: !/from\s+['"]\.\.\/theme['"]/.test(constantsText),
  detail: !/from\s+['"]\.\.\/theme['"]/.test(constantsText)
    ? 'config/constants does not re-export theme colors'
    : 'config/constants.ts still imports ../theme — keep visual tokens in theme.ts',
  next: 'Import getAssetClassColors from theme / useAppTheme instead',
});


function isThinStackRoute(filePath, routeToken) {
  if (!fs.existsSync(filePath)) return false;
  const text = fs.readFileSync(filePath, 'utf8');
  return new RegExp(`export\\s+\\{\\s*default\\s*\\}\\s+from\\s+['"].*${routeToken}['"]`).test(text)
    || text.split('\n').filter(Boolean).length <= 3;
}

const travelDetail = path.join(ROOT, 'app/travel/[name].tsx');
const accountDetail = path.join(ROOT, 'app/account/[name].tsx');
const reconciliationDetail = path.join(ROOT, 'app/reconciliation/[card].tsx');
const stackRoutesOk =
  isThinStackRoute(travelDetail, 'TravelDetailRoute')
  && isThinStackRoute(accountDetail, 'AccountDetailRoute')
  && isThinStackRoute(reconciliationDetail, 'ReconciliationRoute');
checks.push({
  id: 'travel-stack-route',
  ok: stackRoutesOk,
  detail: stackRoutesOk
    ? 'app travel/account/reconciliation Stack shells are thin re-exports'
    : 'Stack detail routes missing or thick — must re-export *Route',
  next: 'Keep Stack detail as one-line re-export; see app/README.md',
});

const ok = checks.every((c) => c.ok);
const report = {
  ok,
  checks,
  next: ok
    ? [
      'Read docs/architecture.md then docs/feature-map/README.md',
      'Optional device smoke: see maestro/README.md',
    ]
    : checks.filter((c) => !c.ok).map((c) => c.next || c.detail),
};

if (JSON_OUT) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`smoke: ${ok ? 'ok' : 'FAILED'}\n`);
  for (const c of checks) {
    console.log(`${c.ok ? '✓' : '✗'} [${c.id}] ${c.detail}`);
  }
  if (report.next?.length) {
    console.log('\nNext:');
    for (const n of report.next) console.log(`  - ${n}`);
  }
}

process.exitCode = ok ? 0 : 1;
