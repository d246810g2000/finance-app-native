import * as fs from 'fs';
import { parseCsvData } from '../services/financeService';
import { normalizeRecord } from '../services/core/recordIndex';
import { isCountableExpense } from '../services/expenseAccounting';
import { isTravelProjectName } from '../services/projectDefinitions';

const CSV = '/Users/d246810g2000/Downloads/AndroMoney.csv';
const OUT = '/private/var/folders/g1/9bbw1dxx4hzgr8t3tqwxr4lr0000gn/T/opencode/household.json';

describe('tmp household model', () => {
  it('dumps', () => {
    const rows = parseCsvData(fs.readFileSync(CSV, 'utf8'))
      .map(normalizeRecord)
      .filter((r) => r.dateKey && r.dateKey >= '2025-11-01' && r.dateKey <= '2026-10-31');

    const countable = rows.filter(isCountableExpense);
    const isShared = (a: string) => a.startsWith('共享');

    let shared = 0;
    let personal = 0;
    const sharedByMonth: Record<string, number> = {};
    const personalByMonth: Record<string, number> = {};
    const personalCats: Record<string, number> = {};
    const sharedCats: Record<string, number> = {};

    for (const r of countable) {
      const amt = Math.round(Math.abs(Number(r.raw['金額']) || 0));
      const pay = (r.raw['付款(轉出)'] || '').trim();
      const m = r.dateKey!.slice(0, 7);
      const cat = r.category || '(無)';
      if (isShared(pay)) {
        shared += amt;
        sharedByMonth[m] = (sharedByMonth[m] || 0) + amt;
        sharedCats[cat] = (sharedCats[cat] || 0) + amt;
      } else {
        personal += amt;
        personalByMonth[m] = (personalByMonth[m] || 0) + amt;
        personalCats[cat] = (personalCats[cat] || 0) + amt;
      }
    }

    // 旅遊是否走共享帳戶
    let travelShared = 0;
    let travelPersonal = 0;
    for (const r of countable) {
      if (!isTravelProjectName(r.raw['專案'] || '')) continue;
      const amt = Math.round(Math.abs(Number(r.raw['金額']) || 0));
      if (isShared((r.raw['付款(轉出)'] || '').trim())) travelShared += amt;
      else travelPersonal += amt;
    }

    const desc = (o: Record<string, number>) =>
      Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, v]);

    fs.writeFileSync(OUT, JSON.stringify({
      totalFull: shared + personal,
      shared,
      personal,
      sharedByMonth,
      personalByMonth,
      sharedCats: desc(sharedCats),
      personalCats: desc(personalCats),
      travelShared,
      travelPersonal,
    }, null, 1));
    expect(true).toBe(true);
  });
});
