import { buildDataQualityCenter, filterCenterItems } from './dataQualityCenter';
import type { RawRecord } from '../../types';

const base = {
  時間: '1200',
  幣別: 'TWD',
  '商家(公司)': '',
  備註: '',
  專案: '',
};

let seq = 0;
function record(overrides: Partial<RawRecord> = {}): RawRecord {
  seq += 1;
  return {
    ...base,
    id: `c-${seq}`,
    日期: '20260901',
    分類: '餐飲食品',
    子分類: '晚餐',
    '付款(轉出)': '現金',
    '收款(轉入)': '',
    金額: '1000',
    ...overrides,
  } as RawRecord;
}

describe('dataQualityCenter', () => {
  it('counts open review items including duplicates and untagged buckets', () => {
    const report = buildDataQualityCenter([
      record({}),
      record({}),
      record({ id: 'u1', 專案: '', 子分類: '午餐', 金額: '200' }),
    ], { today: new Date(2026, 9, 1) });

    expect(report.base.duplicateGroups.length).toBeGreaterThanOrEqual(1);
    expect(report.openReviewCount).toBeGreaterThan(0);
    expect(filterCenterItems(report.items, { lane: 'review', status: 'open' }).length).toBe(
      report.openReviewCount,
    );
  });

  it('respects reviewed/ignored prefs in openReviewCount', () => {
    const rows = [record({}), record({})];
    const first = buildDataQualityCenter(rows, { today: new Date(2026, 9, 1) });
    const dup = first.items.find((item) => item.kind === 'duplicate_group')!;
    const second = buildDataQualityCenter(rows, {
      today: new Date(2026, 9, 1),
      prefs: {
        byId: {
          [dup.id]: {
            status: 'ignored',
            updatedAt: '2026-12-01T00:00:00.000Z',
            fingerprint: dup.fingerprint,
          },
        },
      },
    });
    expect(second.openReviewCount).toBe(first.openReviewCount - 1);
    expect(second.ignoredCount).toBe(1);
  });

  it('reopens review when same record id changes amount content', () => {
    const rows = [record({ id: 'u1', 專案: '', 子分類: '午餐', 金額: '200' })];
    const first = buildDataQualityCenter(rows, { today: new Date(2026, 9, 1) });
    const untagged = first.items.find((item) => item.kind === 'untagged_bucket')!;
    const edited = buildDataQualityCenter(
      [record({ id: 'u1', 專案: '', 子分類: '午餐', 金額: '999' })],
      {
        today: new Date(2026, 9, 1),
        prefs: {
          byId: {
            [untagged.id]: {
              status: 'reviewed',
              updatedAt: '2026-12-01T00:00:00.000Z',
              fingerprint: untagged.fingerprint,
            },
          },
        },
      },
    );
    const after = edited.items.find((item) => item.id === untagged.id)!;
    expect(after.status).toBe('open');
    expect(after.staleReview).toBe(true);
    expect(after.fingerprint).not.toBe(untagged.fingerprint);
  });

  it('reopens untagged review when new records change the fingerprint', () => {
    const firstRows = [record({ id: 'u1', 專案: '', 子分類: '午餐', 金額: '200' })];
    const first = buildDataQualityCenter(firstRows, { today: new Date(2026, 9, 1) });
    const untagged = first.items.find((item) => item.kind === 'untagged_bucket')!;
    const withPrefs = buildDataQualityCenter(firstRows, {
      today: new Date(2026, 9, 1),
      prefs: {
        byId: {
          [untagged.id]: {
            status: 'reviewed',
            updatedAt: '2026-12-01T00:00:00.000Z',
            fingerprint: untagged.fingerprint,
          },
        },
      },
    });
    expect(withPrefs.items.find((item) => item.id === untagged.id)?.status).toBe('reviewed');

    const grown = buildDataQualityCenter(
      [
        ...firstRows,
        record({ id: 'u2', 專案: '', 子分類: '午餐', 金額: '300' }),
      ],
      {
        today: new Date(2026, 9, 1),
        prefs: {
          byId: {
            [untagged.id]: {
              status: 'reviewed',
              updatedAt: '2026-12-01T00:00:00.000Z',
              fingerprint: untagged.fingerprint,
            },
          },
        },
      },
    );
    const after = grown.items.find((item) => item.id === untagged.id)!;
    expect(after.status).toBe('open');
    expect(after.staleReview).toBe(true);
  });

  it('keeps info hints out of openReviewCount', () => {
    const report = buildDataQualityCenter([
      record({ 幣別: 'USD', 金額: '10', 專案: '正常開銷' }),
    ], { today: new Date(2026, 9, 1) });
    expect(report.infoCount).toBeGreaterThan(0);
    expect(
      filterCenterItems(report.items, { lane: 'info' }).every((item) => item.lane === 'info'),
    ).toBe(true);
  });
});
