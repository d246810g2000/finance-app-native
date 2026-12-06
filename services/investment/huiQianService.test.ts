import {
  DEFAULT_MY_BID,
  annualizedReturnForPeriod,
  buildHuiQianScenario,
  buildProjectedBids,
  deriveKnownBids,
  listHuiQianRecords,
} from './huiQianService';
import type { RawRecord } from '../../types';

describe('huiQianService', () => {
  it('derives known bids from contribution records', () => {
    const records: RawRecord[] = [
      { id: '1', 日期: '20260101', 金額: '9000', '收款(轉入)': '25號會錢' } as RawRecord,
      { id: '2', 日期: '20260201', 金額: '8800', '收款(轉入)': '25號會錢' } as RawRecord,
      { id: '3', 日期: '20260301', 金額: '100', '收款(轉入)': '現金' } as RawRecord,
    ];
    const hui = listHuiQianRecords(records);
    expect(hui).toHaveLength(2);
    expect(deriveKnownBids(hui)).toEqual([1000, 1200]);
  });

  it('projects annualized returns for a win period', () => {
    const projected = buildProjectedBids([1000, 1200], 1000);
    const scenario = buildHuiQianScenario({
      projectedBids: projected,
      winPeriod: 20,
      myBid: DEFAULT_MY_BID,
    });
    expect(scenario.chartData).toHaveLength(37);
    expect(Number.isFinite(annualizedReturnForPeriod(projected, 20, DEFAULT_MY_BID))).toBe(true);
    expect(scenario.bestPeriod.period).toBeGreaterThan(1);
  });
});
