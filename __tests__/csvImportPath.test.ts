import fs from 'fs';
import path from 'path';
import { analyzeImport, parseCsvData } from '../services/records/csvImportService';

const FIXTURE_PATH = path.join(__dirname, '..', 'data', 'AndroMoney.csv');
const fixtureExists = fs.existsSync(FIXTURE_PATH);
const describeFixture = fixtureExists ? describe : describe.skip;

describeFixture('csv import path', () => {
  it('parses AndroMoney fixture and analyzes without throwing', () => {
    const csv = fs.readFileSync(FIXTURE_PATH, 'utf8');
    const rows = parseCsvData(csv);
    expect(rows.length).toBeGreaterThan(10);
    const report = analyzeImport(rows.slice(0, 200));
    expect(report.importableRows).toBeGreaterThan(0);
    expect(report.reviewHintCounts).toBeTruthy();
  });
});

if (!fixtureExists) {
  describe('csv import path (no fixture)', () => {
    it('skips when data/AndroMoney.csv is absent', () => {
      expect(fixtureExists).toBe(false);
    });
  });
}
