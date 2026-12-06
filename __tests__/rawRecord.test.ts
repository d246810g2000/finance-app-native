import { getRawRecordDate, sanitizeRawRecord, sanitizeRawRecords } from '../services/core/rawRecord';
import type { RawRecord } from '../types';

describe('rawRecord sanitization', () => {
  it('strips derived and deprecated fields', () => {
    const row = {
      id: '1',
      日期: '20260115',
      金額: '10',
      parsedDate: new Date(2026, 0, 15),
      postponedToPeriod: '2025-12',
      isReconciled: true,
    } as RawRecord;

    expect(sanitizeRawRecord(row)).toEqual({
      id: '1',
      日期: '20260115',
      金額: '10',
      isReconciled: true,
    });
  });

  it('parses dates without requiring parsedDate', () => {
    const row = { id: '1', 日期: '20260115' } as RawRecord;
    const date = getRawRecordDate(row);
    expect(date?.getFullYear()).toBe(2026);
    expect(date?.getMonth()).toBe(0);
    expect(date?.getDate()).toBe(15);
  });

  it('sanitizes arrays for storage', () => {
    expect(sanitizeRawRecords([
      { id: 'a', postponedToPeriod: 'x' } as RawRecord,
    ])).toEqual([{ id: 'a' }]);
  });
});
