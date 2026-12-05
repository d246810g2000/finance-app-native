import * as fs from 'fs';
import { parseCsvData } from '../services/financeService';
import { normalizeRecord } from '../services/core/recordIndex';

const CSV = '/Users/d246810g2000/Downloads/AndroMoney.csv';
const OUT = '/private/var/folders/g1/9bbw1dxx4hzgr8t3tqwxr4lr0000gn/T/opencode/account-flow.json';

describe('tmp account flow', () => {
  it('dumps', () => {
    const rows = parseCsvData(fs.readFileSync(CSV, 'utf8'))
      .map(normalizeRecord)
      .filter((r) => r.dateKey && r.dateKey >= '2025-11-01' && r.dateKey <= '2026-10-31');

    const payAcct: Record<string, { n: number; amt: number }> = {};
    const recvAcct: Record<string, { n: number; amt: number }> = {};
    const catFlow: Record<string, { nIn: number; inAmt: number; nOut: number; outAmt: number }> = {};
    const xiaoyi: { d: string; dir: string; amt: number; acct: string; note: string }[] = [];
    const splitAcct: Record<string, Record<string, number>> = {};
    const SPLIT = ['共同開銷', '住家支出', '房屋購置', '裝潢家具'];

    for (const r of rows) {
      const amt = Math.round(Math.abs(Number(r.raw['金額']) || 0));
      const pay = (r.raw['付款(轉出)'] || '').trim();
      const recv = (r.raw['收款(轉入)'] || '').trim();
      const cat = r.category || '(無)';
      const p = (r.raw['專案'] || '').trim();

      if (pay) {
        payAcct[pay] = payAcct[pay] || { n: 0, amt: 0 };
        payAcct[pay].n += 1;
        payAcct[pay].amt += amt;
        catFlow[cat] = catFlow[cat] || { nIn: 0, inAmt: 0, nOut: 0, outAmt: 0 };
        catFlow[cat].nOut += 1;
        catFlow[cat].outAmt += amt;
        if (SPLIT.includes(p)) {
          splitAcct[p] = splitAcct[p] || {};
          splitAcct[p][pay] = (splitAcct[p][pay] || 0) + amt;
        }
      }
      if (recv) {
        recvAcct[recv] = recvAcct[recv] || { n: 0, amt: 0 };
        recvAcct[recv].n += 1;
        recvAcct[recv].amt += amt;
        catFlow[cat] = catFlow[cat] || { nIn: 0, inAmt: 0, nOut: 0, outAmt: 0 };
        catFlow[cat].nIn += 1;
        catFlow[cat].inAmt += amt;
      }
      if (cat === '小伊轉帳') {
        xiaoyi.push({ d: r.dateKey!, dir: recv ? 'in' : 'out', amt, acct: recv || pay, note: (r.raw['備註'] || '').slice(0, 20) });
      }
    }

    const top = (o: Record<string, { n: number; amt: number }>) =>
      Object.entries(o).sort((a, b) => b[1].amt - a[1].amt).map(([k, v]) => ({ name: k, ...v }));

    fs.writeFileSync(OUT, JSON.stringify({
      payAcct: top(payAcct),
      recvAcct: top(recvAcct),
      transferCats: Object.entries(catFlow)
        .filter(([k]) => ['轉帳', '小伊轉帳', '代付', 'SYSTEM', '信用卡'].some((x) => k.includes(x)))
        .map(([k, v]) => ({ cat: k, ...v })),
      xiaoyi,
      splitAcct,
    }, null, 1));
    expect(true).toBe(true);
  });
});
