import * as fs from 'fs';
import { parseCsvData } from '../services/financeService';
import { normalizeRecord } from '../services/core/recordIndex';

const CSV = '/Users/d246810g2000/Downloads/AndroMoney.csv';
const OUT = '/private/var/folders/g1/9bbw1dxx4hzgr8t3tqwxr4lr0000gn/T/opencode/income-flow.json';

describe('tmp income flow', () => {
  it('dumps', () => {
    const rows = parseCsvData(fs.readFileSync(CSV, 'utf8'))
      .map(normalizeRecord)
      .filter((r) => r.dateKey && r.dateKey >= '2025-11-01' && r.dateKey <= '2026-10-31');

    // 外部流入（有收款、無付款）
    const byKey: Record<string, { n: number; amt: number; accts: Record<string, number> }> = {};
    const monthlySalary: Record<string, number> = {};
    const contributions: { d: string; amt: number; who: string }[] = [];
    const invDetail: { d: string; amt: number; sub: string; proj: string; note: string; acct: string }[] = [];

    for (const r of rows) {
      const recv = (r.raw['收款(轉入)'] || '').trim();
      const pay = (r.raw['付款(轉出)'] || '').trim();
      if (!recv || pay) continue;
      const amt = Math.round(Math.abs(Number(r.raw['金額']) || 0));
      const cat = r.category || '(無)';
      const sub = r.raw['子分類'] || '';
      const k = `${cat} / ${sub}`;
      byKey[k] = byKey[k] || { n: 0, amt: 0, accts: {} };
      byKey[k].n += 1;
      byKey[k].amt += amt;
      byKey[k].accts[recv] = (byKey[k].accts[recv] || 0) + amt;

      if (sub === '公司薪資') {
        const m = r.dateKey!.slice(0, 7);
        monthlySalary[m] = (monthlySalary[m] || 0) + amt;
      }
      if (cat === '小伊轉帳' && recv === '共享樂天帳戶') {
        contributions.push({ d: r.dateKey!, amt, who: '妻' });
      }
      if (sub === '公司薪資' && recv === '共享樂天帳戶') {
        contributions.push({ d: r.dateKey!, amt, who: '你' });
      }
      if (cat === '投資收入') {
        invDetail.push({
          d: r.dateKey!,
          amt,
          sub,
          proj: r.raw['專案'] || '',
          note: (r.raw['備註'] || '').slice(0, 28),
          acct: recv,
        });
      }
    }

    contributions.sort((a, b) => a.d.localeCompare(b.d) || a.who.localeCompare(b.who));

    const invBySub: Record<string, number> = {};
    for (const i of invDetail) invBySub[i.sub] = (invBySub[i.sub] || 0) + i.amt;

    fs.writeFileSync(OUT, JSON.stringify({
      byKey: Object.entries(byKey).sort((a, b) => b[1].amt - a[1].amt),
      monthlySalary,
      contributions,
      invBySub,
      invBig: invDetail.filter((i) => i.amt >= 5000).sort((a, b) => b.amt - a.amt).slice(0, 20),
    }, null, 1));
    expect(true).toBe(true);
  });
});
