import { InvestmentPnlRow } from '../investmentPnlViewModel';
import { currentHoldingValuation } from '../../../services/investment/portfolioService';
import type { SortDirection } from './investmentTablePrimitives';

export type InvestmentPnlSortKey =
  | 'symbol'
  | 'dayChange'
  | 'latestPrice'
  | 'unrealizedPnl'
  | 'shares'
  | 'averageCost'
  | 'marketValue'
  | 'return5d'
  | 'return20d'
  | 'returnYtd'
  | 'dividendIncome';

export function investmentPnlSortValue(row: InvestmentPnlRow, key: InvestmentPnlSortKey): number | string {
  if (key === 'symbol') {
    if (!row.symbol) return `\uffff${row.name}`;
    const numericSymbol = Number(row.symbol);
    return Number.isFinite(numericSymbol) ? numericSymbol : row.symbol;
  }
  if (key === 'dayChange') return row.dayChange ?? Number.NEGATIVE_INFINITY;
  if (key === 'latestPrice') return row.latestPrice ?? Number.NEGATIVE_INFINITY;
  if (key === 'unrealizedPnl') return row.unrealizedPnl ?? Number.NEGATIVE_INFINITY;
  if (key === 'shares') return row.shares;
  if (key === 'averageCost') return row.averageCost;
  if (key === 'marketValue') return currentHoldingValuation(row);
  return row[key] ?? Number.NEGATIVE_INFINITY;
}

export function sortInvestmentPnlRows(
  rows: InvestmentPnlRow[],
  sortKey: InvestmentPnlSortKey | null,
  sortDirection: SortDirection,
): InvestmentPnlRow[] {
  if (!sortKey) return rows;
  return [...rows].sort((left, right) => {
    const leftValue = investmentPnlSortValue(left, sortKey);
    const rightValue = investmentPnlSortValue(right, sortKey);
    const comparison = typeof leftValue === 'string' && typeof rightValue === 'string'
      ? leftValue.localeCompare(rightValue)
      : Number(leftValue) - Number(rightValue);
    return sortDirection === 'asc' ? comparison : -comparison;
  });
}