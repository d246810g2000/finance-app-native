import type { RawRecord } from '../../types';

export type SyntheticRecordsOptions = {
  /** 預設從 2024-01-01 起逐日輪轉 */
  startDate?: Date;
  seedPrefix?: string;
};

const CATEGORIES = ['餐飲食品', '運輸交通', '居家生活', '休閒娛樂', '購物'] as const;
const PROJECTS = ['正常開銷', '共同開銷', '住家支出'] as const;
const ACCOUNTS = ['現金', '將來銀行', '台新 GoGo 卡', '共享現金帳戶'] as const;

function ymd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

/** 產生可重現、無私人資料的合成帳本（供 snapshot／index／budget 基準） */
export function generateSyntheticRecords(
  count: number,
  options: SyntheticRecordsOptions = {},
): RawRecord[] {
  const start = options.startDate ?? new Date(2024, 0, 1);
  const prefix = options.seedPrefix ?? 'syn';
  const rows: RawRecord[] = [];

  for (let i = 0; i < count; i += 1) {
    const day = new Date(start);
    day.setDate(start.getDate() + (i % 900));
    const uid = `${prefix}_${String(i).padStart(6, '0')}`;
    const category = CATEGORIES[i % CATEGORIES.length];
    const project = PROJECTS[i % PROJECTS.length];
    const account = ACCOUNTS[i % ACCOUNTS.length];
    const amount = String(50 + (i % 500));

    rows.push({
      id: uid,
      uid,
      Id: String(i + 1),
      '日期': ymd(day),
      '時間': `${String(10 + (i % 12)).padStart(2, '0')}00`,
      '分類': category,
      '子分類': '合成',
      '幣別': 'TWD',
      '金額': amount,
      '付款(轉出)': account,
      '收款(轉入)': '',
      '商家(公司)': `商店${i % 40}`,
      '備註': '',
      Periodic: '',
      '專案': project,
    } as RawRecord);
  }

  return rows;
}
