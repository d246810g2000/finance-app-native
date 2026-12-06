import type { RawRecord } from '../../../types';
import { buildCurrentHoldings, buildPortfolio } from '../../investment/portfolioService';
import { deriveStockData } from '../../investment/stockTradeService';
import type { AssistantContext } from '../aiContextTypes';
import { round, round1 } from '../aiContextBuilders';

export function buildAssistantPortfolio(recordsUpToToday: RawRecord[]): AssistantContext['portfolio'] {
  const empty: AssistantContext['portfolio'] = {
    holdingCount: 0,
    totalCost: 0,
    top1Share: 0,
    top3Share: 0,
    holdings: [],
    dividendsTotal: 0,
    hasMarketQuotes: false,
  };

  try {
    const parsed = deriveStockData(recordsUpToToday);
    const result = buildPortfolio(parsed.trades);
    const accountByHolding = new Map<string, Set<string>>();
    for (const position of result.positions) {
      const key = position.symbol || `name:${position.name}`;
      const accounts = accountByHolding.get(key) ?? new Set<string>();
      accounts.add(position.account);
      accountByHolding.set(key, accounts);
    }
    const holdings = buildCurrentHoldings(result.positions)
      .filter((position) => position.shares > 0 && position.totalCost > 0)
      .sort((a, b) => b.totalCost - a.totalCost);
    const totalCost = holdings.reduce((sum, position) => sum + position.totalCost, 0);
    const share = (value: number) => (totalCost > 0 ? round1((value / totalCost) * 100) : 0);
    return {
      holdingCount: holdings.length,
      totalCost: round(totalCost),
      top1Share: holdings[0] ? share(holdings[0].totalCost) : 0,
      top3Share: share(holdings.slice(0, 3).reduce((sum, position) => sum + position.totalCost, 0)),
      holdings: holdings.slice(0, 8).map((position) => {
        const accounts = Array.from(accountByHolding.get(position.id) ?? []);
        return {
          name: position.name,
          symbol: position.symbol,
          account: accounts.length === 1 ? accounts[0] : '多個帳戶',
          shares: position.shares,
          cost: round(position.totalCost),
          share: share(position.totalCost),
        };
      }),
      dividendsTotal: round(parsed.dividends.reduce((sum, dividend) => sum + dividend.amount, 0)),
      hasMarketQuotes: false,
    };
  } catch {
    return empty;
  }
}
