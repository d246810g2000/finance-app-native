import * as fs from 'fs';
import { parseCsvData } from '../services/financeService';
import { normalizeRecord } from '../services/core/recordIndex';

const CSV = '/Users/d246810g2000/Downloads/AndroMoney.csv';
const OUT = '/private/var/folders/g1/9bbw1dxx4hzgr8t3tqwxr4lr0000gn/T/opencode/shared-flow.json';

describe('tmp shared flow', () => {
  it('dumps', () => {
    const rows = parseCsvData(fs.readFileSync(CSV, 'utf8'))
      .map(normalizeRecord)
      .filter((r) => r.dateKey && r.dateKey >= '2025-11-01' && r.dateKey <= '2026-10-31');

    const isShared = (a: string) => a.startsWith('共享') || a.includes('小伊');

    // 1) 小伊轉帳 明細
    const xiaoyi = rows
      .filter((r) => (r.category || '').includes('小伊'))
      .map((r) => ({
        d: r.dateKey,
        amt: Math.round(Math.abs(Number(r.raw['金額']) || 0)),
        pay: r.raw['付款(轉出)'] || '',
        recv: r.raw['收款(轉入)'] || '',
        cat: r.category,
        sub: r.raw['子分類'] || '',
        note: (r.raw['備註'] || '').slice(0, 30),
        project: r.raw['專案'] || '',
      }));

    // 2) 流入共享帳戶的錢，來源帳戶
    const inflowToShared: Record<string, { n: number; amt: number }> = {};
    // 3) 共享帳戶「無付款方」的收款（＝外部存入，可能是另一半）
    const sharedExternal: Record<string, { n: number; amt: number }> = {};
    // 4) 共享帳戶付款出去的總額
    const sharedOut: Record<string, { n: number; amt: number }> = {};

    for (const r of rows) {
      const amt = Math.round(Math.abs(Number(r.raw['金額']) || 0));
      const pay = (r.raw['付款(轉出)'] || '').trim();
      const recv = (r.raw['收款(轉入)'] || '').trim();
      if (recv && isShared(recv)) {
        const key = pay || `(無付款方) ${recv}`;
        inflowToShared[key] = inflowToShared[key] || { n: 0, amt: 0 };
        inflowToShared[key].n += 1;
        inflowToShared[key].amt += amt;
        if (!pay) {
          sharedExternal[recv] = sharedExternal[recv] || { n: 0, amt: 0 };
          sharedExternal[recv].n += 1;
          sharedExternal[recv].amt += amt;
        }
      }
      if (pay && isShared(pay)) {
        sharedOut[pay] = sharedOut[pay] || { n: 0, amt: 0 };
        sharedOut[pay].n += 1;
        sharedOut[pay].amt += amt;
      }
    }

    // 5) 投資相關：分類/子分類
    const inv: Record<string, { nIn: number; inAmt: number; nOut: number; outAmt: number }> = {};
    for (const r of rows) {
      const cat = r.category || '(無)';
      const sub = r.raw['子分類'] || '';
      const key = `${cat} / ${sub}`;
      if (!/投資|理財|股票|股利|利息|基金/.test(key)) continue;
      const amt = Math.round(Math.abs(Number(r.raw['金額']) || 0));
      inv[key] = inv[key] || { nIn: 0, inAmt: 0, nOut: 0, outAmt: 0 };
      if ((r.raw['收款(轉入)'] || '').trim()) {
        inv[key].nIn += 1;
        inv[key].inAmt += amt;
      } else if ((r.raw['付款(轉出)'] || '').trim()) {
        inv[key].nOut += 1;
        inv[key].outAmt += amt;
      }
    }

    // 6) 房貸是誰付的
    const mortgage = rows
      .filter((r) => /房貸/.test((r.raw['備註'] || '') + (r.raw['商家'] || '')))
      .map((r) => ({
        d: r.dateKey,
        amt: Math.round(Math.abs(Number(r.raw['金額']) || 0)),
        pay: r.raw['付款(轉出)'] || '',
        project: r.raw['專案'] || '',
      }));

    const sorted = (o: Record<string, unknown>) =>
      Object.entries(o).sort((a, b) => {
        const av = (a[1] as { amt?: number; inAmt?: number }).amt ?? (a[1] as { inAmt?: number }).inAmt ?? 0;
        const bv = (b[1] as { amt?: number; inAmt?: number }).amt ?? (b[1] as { inAmt?: number }).inAmt ?? 0;
        return bv - av;
      });

    fs.writeFileSync(OUT, JSON.stringify({
      xiaoyi,
      xiaoyiTotal: xiaoyi.reduce((s, x) => s + x.amt, 0),
      inflowToShared: sorted(inflowToShared),
      sharedExternal,
      sharedOut: sorted(sharedOut),
      investment: Object.entries(inv).sort((a, b) => b[1].inAmt - a[1].inAmt),
      mortgageCount: mortgage.length,
      mortgageByAcct: Object.entries(
        mortgage.reduce<Record<string, number>>((acc, m) => {
          acc[m.pay || '(無)'] = (acc[m.pay || '(無)'] || 0) + m.amt;
          return acc;
        }, {})
      ),
      mortgageSample: mortgage.slice(0, 4),
    }, null, 1));
    expect(true).toBe(true);
  });
});
