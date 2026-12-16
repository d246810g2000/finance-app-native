/**
 * 投資資料完整性中心：把散落在備註稽核、FIFO 配對、未配對費用、資本損失與
 * 報價狀態的問題統一成正規化清單，每一項都帶原始帳務 record id 以便追溯。
 */
import type { PortfolioQualityIssue, PortfolioQualityIssueKind, StockPosition } from './portfolioService';
import type {
  StockCapitalLoss,
  StockFee,
  StockNoteIssue,
  StockNoteIssueReason,
  StockTrade,
} from './stockTradeService';

export type InvestmentIntegritySeverity = 'error' | 'warning' | 'info';

export type InvestmentIntegrityKind =
  | PortfolioQualityIssueKind
  | StockNoteIssueReason
  | 'unmatched_fee'
  | 'missing_price'
  | 'stale_price'
  | 'capital_loss';

export interface InvestmentIntegrityItem {
  id: string;
  kind: InvestmentIntegrityKind;
  severity: InvestmentIntegritySeverity;
  title: string;
  detail: string;
  date?: string;
  account?: string;
  symbol?: string;
  amount?: number;
  note?: string;
  /** Plain-language action the user can take in AndroMoney or the sync button. */
  nextStep: string;
  /** Original ledger record ids for traceability (shown under 技術資訊). */
  sourceIds: string[];
}

export interface InvestmentIntegrityInput {
  trades: StockTrade[];
  fees: StockFee[];
  capitalLosses?: StockCapitalLoss[];
  issues: StockNoteIssue[];
  qualityIssues: PortfolioQualityIssue[];
  positions?: StockPosition[];
  staleSymbols?: readonly string[];
}

export interface InvestmentIntegrityResult {
  items: InvestmentIntegrityItem[];
  countsByKind: Partial<Record<InvestmentIntegrityKind, number>>;
  errorCount: number;
  warningCount: number;
  infoCount: number;
}

const TITLES: Record<InvestmentIntegrityKind, string> = {
  unmatched_sell: '超額賣出／缺買進批次',
  cost_price_mismatch: '成本價與 FIFO 不符',
  sale_proceeds_mismatch: '賣出入帳與備註不符',
  dividend_amount_mismatch: '股息入帳與備註不符',
  missing_buy_price: '缺買入價',
  missing_sell_price: '缺賣出價',
  missing_sell_prices: '缺成本價／賣出價',
  missing_note: '缺整段備註',
  missing_name: '缺股票名稱',
  missing_shares: '缺股數',
  missing_dividend_per_share: '缺每股股利',
  unparsed_line: '備註格式無法解析',
  amount_mismatch: '價格×股數與金額不一致',
  unknown_currency: '幣別無匯率，未計入',
  unsupported_corporate_action: '分割／減資／增資需手動確認',
  corporate_action: '公司配股待確認',
  unmatched_fee: '未配對手續費／證交稅',
  missing_price: '缺收盤價',
  stale_price: '報價過期',
  capital_loss: '投資虧損（已計入損益）',
};

const NEXT_STEPS: Record<InvestmentIntegrityKind, string> = {
  unmatched_sell: '到 AndroMoney 核對這筆賣出的股數，或補上對應的買進紀錄',
  cost_price_mismatch: '到 AndroMoney 核對賣出備註的成本價；損益仍以 FIFO 成本為準',
  sale_proceeds_mismatch: '到 AndroMoney 核對賣出備註的價金與實際入帳',
  dividend_amount_mismatch: '到 AndroMoney 核對股息備註的股數與每股股利',
  missing_buy_price: '到 AndroMoney 在備註補上「股名 價格 股數」',
  missing_sell_price: '到 AndroMoney 在備註補上「股名 成本→賣價 股數」',
  missing_sell_prices: '到 AndroMoney 在備註補上「股名 成本→賣價 股數」',
  missing_note: '到 AndroMoney 補上完整備註，例如「0050 84.2 500股」',
  missing_name: '到 AndroMoney 在備註補上股票名稱',
  missing_shares: '到 AndroMoney 在備註補上股數',
  missing_dividend_per_share: '到 AndroMoney 在備註補上每股股利',
  unparsed_line: '到 AndroMoney 依建議格式修正備註',
  amount_mismatch: '到 AndroMoney 核對備註價格×股數與實際金額',
  unknown_currency: '到 AndroMoney 確認幣別，或補上該幣別的匯率',
  unsupported_corporate_action: '到 AndroMoney 確認分割／減資／增資後的股數，並用配股備註補上',
  corporate_action: '到 AndroMoney 核對配股備註的股數',
  unmatched_fee: '到 AndroMoney 讓手續費備註與同日交易的證券名稱、股數一致',
  missing_price: '到投資頁按「同步」；若仍缺，表示 FinMind 查無此代號收盤價',
  stale_price: '到投資頁按「同步」更新收盤價',
  capital_loss: '不需處理：已反映在損益，不會重複列為費用',
};

function nextStepOf(kind: InvestmentIntegrityKind): string {
  return NEXT_STEPS[kind];
}

const SEVERITIES: Partial<Record<InvestmentIntegrityKind, InvestmentIntegritySeverity>> = {
  unmatched_sell: 'error',
  missing_buy_price: 'error',
  missing_sell_price: 'error',
  missing_sell_prices: 'error',
  missing_note: 'error',
  missing_name: 'error',
  missing_shares: 'error',
  missing_dividend_per_share: 'error',
  unparsed_line: 'error',
  amount_mismatch: 'error',
  unknown_currency: 'error',
  unsupported_corporate_action: 'error',
  capital_loss: 'info',
};

function severityOf(kind: InvestmentIntegrityKind): InvestmentIntegritySeverity {
  return SEVERITIES[kind] || 'warning';
}

function round(value: number): number {
  return Math.round(value);
}

export function buildInvestmentIntegrity(
  input: InvestmentIntegrityInput,
): InvestmentIntegrityResult {
  const items: InvestmentIntegrityItem[] = [];
  const tradeById = new Map(input.trades.map(trade => [trade.id, trade]));
  const matchedTradeIds = new Set(input.trades.map(trade => trade.id));

  input.qualityIssues.forEach(issue => {
    const trade = tradeById.get(issue.tradeId);
    items.push({
      id: `quality:${issue.id}`,
      kind: issue.kind,
      severity: severityOf(issue.kind),
      title: TITLES[issue.kind],
      detail: issue.message,
      nextStep: nextStepOf(issue.kind),
      date: issue.date,
      account: issue.account,
      symbol: issue.symbol,
      note: trade?.note,
      sourceIds: trade ? [trade.sourceId] : [issue.tradeId.split(':')[0]].filter(Boolean),
    });
  });

  input.issues.forEach((issue, index) => {
    const kind = issue.reasons[0] || 'unparsed_line';
    items.push({
      id: `note:${issue.id}:${index}`,
      kind,
      severity: severityOf(kind),
      title: TITLES[kind],
      detail: `建議格式：${issue.expectedFormat}`,
      nextStep: nextStepOf(kind),
      date: issue.date,
      account: issue.account,
      amount: Math.abs(issue.amount) || undefined,
      note: issue.note,
      sourceIds: [issue.sourceId].filter(Boolean),
    });
  });

  input.fees.forEach(fee => {
    if (fee.matchedTradeIds.some(id => matchedTradeIds.has(id))) return;
    items.push({
      id: `fee:${fee.id}`,
      kind: 'unmatched_fee',
      severity: 'warning',
      title: TITLES.unmatched_fee,
      detail: `付款帳戶 ${fee.account || '未註明'} · 找不到同一天、同備註的交易，未計入損益`,
      nextStep: nextStepOf('unmatched_fee'),
      date: fee.date,
      account: fee.account,
      amount: round(fee.amount),
      note: fee.note,
      sourceIds: [fee.sourceId].filter(Boolean),
    });
  });

  (input.capitalLosses || []).forEach(loss => {
    const linkedSourceIds = loss.matchedTradeIds
      .map(id => tradeById.get(id)?.sourceId)
      .filter((id): id is string => Boolean(id));
    items.push({
      id: `loss:${loss.id}`,
      kind: 'capital_loss',
      severity: 'info',
      title: TITLES.capital_loss,
      detail: `「理財投資/股票」的 ${fmtAmount(loss.amount)} 為投資虧損，已計入損益、不另列為費用`,
      nextStep: nextStepOf('capital_loss'),
      date: loss.date,
      account: loss.account,
      amount: round(loss.amount),
      note: loss.note,
      sourceIds: Array.from(new Set([loss.sourceId, ...linkedSourceIds])),
    });
  });

  const staleSymbols = new Set(input.staleSymbols || []);
  (input.positions || []).forEach(position => {
    if (position.shares <= 0) return;
    const sourceIds = input.trades
      .filter(trade => (
        trade.account === position.account
        && (position.symbol
          ? trade.symbol === position.symbol
          : trade.name === position.name)
      ))
      .map(trade => trade.sourceId);
    const uniqueSourceIds = Array.from(new Set(sourceIds.filter(Boolean)));
    if (position.marketValue === undefined) {
      items.push({
        id: `missing-price:${position.id}`,
        kind: 'missing_price',
        severity: 'warning',
        title: TITLES.missing_price,
        detail: `${position.name} ${position.shares} 股以成本 ${fmtAmount(position.totalCost)} 計入市值，未計入損益`,
        nextStep: nextStepOf('missing_price'),
        account: position.account,
        symbol: position.symbol,
        amount: round(position.totalCost),
        sourceIds: uniqueSourceIds,
      });
    } else if (position.symbol && staleSymbols.has(position.symbol)) {
      items.push({
        id: `stale-price:${position.id}`,
        kind: 'stale_price',
        severity: 'warning',
        title: TITLES.stale_price,
        detail: `${position.name} ${position.shares} 股仍以最近收盤估算市值與損益`,
        nextStep: nextStepOf('stale_price'),
        account: position.account,
        symbol: position.symbol,
        sourceIds: uniqueSourceIds,
      });
    }
  });

  const countsByKind: Partial<Record<InvestmentIntegrityKind, number>> = {};
  let errorCount = 0;
  let warningCount = 0;
  let infoCount = 0;
  items.forEach(item => {
    countsByKind[item.kind] = (countsByKind[item.kind] || 0) + 1;
    if (item.severity === 'error') errorCount += 1;
    else if (item.severity === 'warning') warningCount += 1;
    else infoCount += 1;
  });

  return { items, countsByKind, errorCount, warningCount, infoCount };
}

function fmtAmount(value: number): string {
  return `$${Math.round(value).toLocaleString('en-US')}`;
}

const SEVERITY_ORDER: InvestmentIntegritySeverity[] = ['error', 'warning', 'info'];
const SEVERITY_LABELS: Record<InvestmentIntegritySeverity, string> = {
  error: '錯誤',
  warning: '警告',
  info: '提示',
};

export interface InvestmentIntegrityGroup {
  severity: InvestmentIntegritySeverity;
  label: string;
  items: InvestmentIntegrityItem[];
}

/** Groups items error → warning → info, omitting empty severities. */
export function groupIntegrityItemsBySeverity(
  items: readonly InvestmentIntegrityItem[],
): InvestmentIntegrityGroup[] {
  return SEVERITY_ORDER
    .map(severity => ({
      severity,
      label: SEVERITY_LABELS[severity],
      items: items.filter(item => item.severity === severity),
    }))
    .filter(group => group.items.length > 0);
}
