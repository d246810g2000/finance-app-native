import * as fs from 'fs';
import { parseCsvData } from '../services/financeService';
import { normalizeRecord } from '../services/core/recordIndex';

const CSV = '/Users/d246810g2000/Downloads/AndroMoney.csv';
const OUT = '/private/var/folders/g1/9bbw1dxx4hzgr8t3tqwxr4lr0000gn/T/opencode/shared-flow2.json';

describe('tmp shared flow 2', () => {
  it('dumps', () => {
    const rows = parseCsvData(fs.readFileSync(CSV, 'utf8'))
      .map(normalizeRecord)
      .filter((r) => r.dateKey && r.dateKey >= '2025-11-01' && r.dateKey <= '2026-10-31');

    const isShared = (a: string) => a.startsWith('共享');

    // 共享帳戶的「無付款方」收款，逐筆分類
    const ext: { d: string; amt: number; recv: string; cat: string; sub: string; proj: string; note: string }[] = [];
    for (const r of rows) {
      const recv = (r.raw['收款(轉入)'] || '').trim();
      const pay = (r.raw['付款(轉出)'] || '').trim();
      if (recv && isShared(recv) && !pay) {
        ext.push({
          d: r.dateKey!,
          amt: Math.round(Math.abs(Number(r.raw['金額']) || 0)),
          recv,
          cat: r.category || '(無)',
          sub: r.raw['子分類'] || '',
          proj: r.raw['專案'] || '',
          note: (r.raw['備註'] || '').slice(0, 26),
        });
      }
    }
    ext.sort((a, b) => a.d.localeCompare(b.d));

    const byCat: Record<string, { n: number; amt: number }> = {};
    for (const e of ext) {
      const k = `${e.cat} / ${e.sub}`;
      byCat[k] = byCat[k] || { n: 0, amt: 0 };
      byCat[k].n += 1;
      byCat[k].amt += e.amt;
    }

    // 薪資入帳在哪個帳戶
    const salaryAcct: Record<string, number> = {};
    for (const r of rows) {
      if (r.category !== '薪資') continue;
      const recv = (r.raw['收款(轉入)'] || '(無)').trim();
      salaryAcct[recv] = (salaryAcct[recv] || 0) + Math.round(Math.abs(Number(r.raw['金額']) || 0));
    }

    fs.writeFileSync(OUT, JSON.stringify({
      externalToShared: ext,
      byCat: Object.entries(byCat).sort((a, b) => b[1].amt - a[1].amt),
      salaryAcct: Object.entries(salaryAcct).sort((a, b) => b[1] - a[1]),
    }, null, 1));
    expect(true).toBe(true);
  });
});
