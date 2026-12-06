import type { RawRecord } from '../../types';

export const HUI_QIAN_ACCOUNT = '25號會錢';
export const TOTAL_MEMBERS = 37;
export const MONTHLY_CONTRIBUTION = 10_000;
export const DEFAULT_DEAD_MEMBERS = 10;
export const MIN_BID = 800;
export const MAX_BID = 10_000;
export const RECENT_BID_WINDOW = 5;
export const DEFAULT_MY_BID = 1_000;

export function listHuiQianRecords(records: RawRecord[]): RawRecord[] {
  return records
    .filter((record) => record['收款(轉入)'] === HUI_QIAN_ACCOUNT && Number(record['金額']) > 0)
    .sort((left, right) => String(left['日期'] || '').localeCompare(String(right['日期'] || '')));
}

export function hasHuiQianData(records: RawRecord[]): boolean {
  return records.some((record) => record['收款(轉入)'] === HUI_QIAN_ACCOUNT);
}

export function deriveKnownBids(huiRecords: RawRecord[]): number[] {
  return huiRecords.map((record) => Math.max(0, MONTHLY_CONTRIBUTION - Number(record['金額'] || 0)));
}

export function defaultAssumedBidFromHistory(knownBids: number[]): number {
  const recent = knownBids.filter((value) => value >= MIN_BID).slice(-RECENT_BID_WINDOW);
  if (recent.length === 0) return MIN_BID;
  const sorted = [...recent].sort((left, right) => left - right);
  return sorted[Math.floor(sorted.length / 2)];
}

export function buildProjectedBids(knownBids: number[], unknownBid: number): number[] {
  return Array.from({ length: TOTAL_MEMBERS }, (_, index) => knownBids[index] ?? unknownBid);
}

export function annualizedReturnForPeriod(
  projectedBids: number[],
  period: number,
  myBid: number,
): number {
  const bids = projectedBids.slice(0, Math.max(0, period - 1));
  const paid = bids.reduce((sum, value) => sum + MONTHLY_CONTRIBUTION - value, 0);
  if (paid <= 0 || bids.length === 0) return 0;
  const profit = bids.reduce((sum, value) => sum + value, 0);
  const dead = Math.min(
    TOTAL_MEMBERS - 1,
    DEFAULT_DEAD_MEMBERS + Math.max(0, period - DEFAULT_DEAD_MEMBERS - 1),
  );
  const bidCostAtPeriod = (TOTAL_MEMBERS - 1 - dead) * myBid;
  const net = profit - bidCostAtPeriod;
  if (1 + net / paid <= 0) return -100;
  return ((1 + net / paid) ** (12 / bids.length) - 1) * 100;
}

export interface HuiQianScenario {
  investedBeforeWin: number;
  liveEarningsBeforeWin: number;
  deadAtWin: number;
  liveOthers: number;
  payout: number;
  bidCost: number;
  netBenefit: number;
  remainingPayments: number;
  annualizedReturn: number | undefined;
  chartData: Array<{ value: number; label: string; period: number }>;
  bestPeriod: { value: number; period: number };
  breakEvenPeriod: { value: number; period: number };
  earliestCashPeriod: { value: number; period: number };
}

export function buildHuiQianScenario(input: {
  projectedBids: number[];
  winPeriod: number;
  myBid: number;
}): HuiQianScenario {
  const { projectedBids, winPeriod, myBid } = input;
  const priorBids = projectedBids.slice(0, Math.max(0, winPeriod - 1));
  const investedBeforeWin = priorBids.reduce((sum, value) => sum + MONTHLY_CONTRIBUTION - value, 0);
  const liveEarningsBeforeWin = priorBids.reduce((sum, value) => sum + value, 0);
  const deadAtWin = Math.min(
    TOTAL_MEMBERS - 1,
    DEFAULT_DEAD_MEMBERS + Math.max(0, winPeriod - DEFAULT_DEAD_MEMBERS - 1),
  );
  const liveOthers = TOTAL_MEMBERS - 1 - deadAtWin;
  const deadIncome = deadAtWin * MONTHLY_CONTRIBUTION;
  const liveIncome = liveOthers * (MONTHLY_CONTRIBUTION - myBid);
  const payout = deadIncome + liveIncome;
  const bidCost = liveOthers * myBid;
  const netBenefit = liveEarningsBeforeWin - bidCost;
  const remainingPayments = Math.max(0, TOTAL_MEMBERS - winPeriod);
  const annualizedReturn = investedBeforeWin <= 0 || priorBids.length === 0
    ? undefined
    : 1 + netBenefit / investedBeforeWin <= 0
      ? undefined
      : ((1 + netBenefit / investedBeforeWin) ** (12 / priorBids.length) - 1) * 100;

  const chartData = Array.from({ length: TOTAL_MEMBERS }, (_, index) => ({
    value: annualizedReturnForPeriod(projectedBids, index + 1, myBid),
    label: index === 0 || (index + 1) % 5 === 0 ? String(index + 1) : '',
    period: index + 1,
  }));

  const bestPeriod = chartData.slice(1).reduce((best, point, index) => (
    point.value > best.value ? { value: point.value, period: index + 2 } : best
  ), { value: Number.NEGATIVE_INFINITY, period: 2 });

  const breakEvenPeriod = chartData.slice(1).reduce((best, point, index) => (
    Math.abs(point.value) < Math.abs(best.value) ? { value: point.value, period: index + 2 } : best
  ), { value: Number.POSITIVE_INFINITY, period: 2 });

  const earliestCashPeriod = chartData.slice(1).find((point) => point.value >= 0) || chartData[1];

  return {
    investedBeforeWin,
    liveEarningsBeforeWin,
    deadAtWin,
    liveOthers,
    payout,
    bidCost,
    netBenefit,
    remainingPayments,
    annualizedReturn,
    chartData,
    bestPeriod,
    breakEvenPeriod,
    earliestCashPeriod,
  };
}
