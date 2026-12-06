import type { CustomAccountMappings, RawRecord } from '../../../types';
import { initializeAccountData, updateAccountBalancesAndSnapshots } from '../../ledger/aggregationService';
import type { AssistantAccountItem, AssistantContext } from '../aiContextTypes';
import { round, round1 } from '../aiContextBuilders';

export function buildAssistantAccounts(input: {
  recordsUpToToday: RawRecord[];
  excludedAccounts?: string[];
  customMappings?: CustomAccountMappings;
}): AssistantContext['accounts'] {
  const { accountRunningBalances, finalAccountsSummary } = initializeAccountData(
    input.recordsUpToToday,
    null,
    input.excludedAccounts ?? [],
    input.customMappings ?? {},
  );
  updateAccountBalancesAndSnapshots(
    input.recordsUpToToday.filter((record) => (
      String(record['分類'] ?? '') !== 'SYSTEM'
      && String(record['主類別'] ?? '') !== 'SYSTEM'
    )),
    accountRunningBalances,
  );

  const categoryBalances: Record<string, number> = {};
  const accountItems: AssistantAccountItem[] = [];
  let assets = 0;
  let liabilities = 0;
  const uncategorizedAccounts: string[] = [];

  for (const [name, runningBalance] of Object.entries(accountRunningBalances)) {
    const balance = round(runningBalance);
    if (balance === 0) continue;
    const category = finalAccountsSummary[name]?.category || '未分類';
    categoryBalances[category] = (categoryBalances[category] ?? 0) + balance;
    if (balance > 0) assets += balance;
    else liabilities += -balance;
    if (category === '未分類') uncategorizedAccounts.push(name);
    accountItems.push({ name, category, balance });
  }
  accountItems.sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));

  return {
    assets: round(assets),
    liabilities: round(liabilities),
    netWorth: round(assets - liabilities),
    byCategory: Object.entries(categoryBalances)
      .sort(([, a], [, b]) => Math.abs(b) - Math.abs(a))
      .map(([name, balance]) => ({
        name,
        amount: round(balance),
        share: assets + liabilities > 0
          ? round1((Math.abs(balance) / (assets + liabilities)) * 100)
          : 0,
      })),
    top: accountItems.slice(0, 8),
    uncategorizedAccounts,
  };
}
