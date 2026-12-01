// Reading social media exports (social-import.js).

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'infant-test-'));
const { parseCsv, analyseSheet, importFile } = require('../social-import');

const emptyStore = () => ({ series: {}, meta: {}, breakdowns: {}, items: {}, uploads: [] });
const META_VIEWS = 'sep=,\n"Views"\n"Date","Primary"\n'
  + '"2026-01-01T00:00:00","10"\n"2026-01-02T00:00:00","12"\n"2026-01-03T00:00:00","1,234"\n';

test('reads a Meta CSV export as daily figures', () => {
  const table = analyseSheet(parseCsv(META_VIEWS), 'Views');
  assert.strictEqual(table.kind, 'daily');
  assert.deepStrictEqual(table.series[0].points, [
    { date: '2026-01-01', value: 10 },
    { date: '2026-01-02', value: 12 },
    { date: '2026-01-03', value: 1234 },
  ]);
});

test('reads dates as day/month', () => {
  const table = analyseSheet([['Date', 'Reach'], ['05/01/2026', '5'], ['06/01/2026', '6'], ['13/01/2026', '7']], 'Reach');
  assert.deepStrictEqual(table.series[0].points.map(p => p.date), ['2026-01-05', '2026-01-06', '2026-01-13']);
});

test('an older export does not overwrite figures from a newer one', () => {
  const store = emptyStore();
  importFile(store, { fileName: 'new.csv', platform: 'ig', sheets: [{ name: 'Views', rows: parseCsv(META_VIEWS) }] });
  const older = parseCsv('Date,Views\n2026-01-01,999\n2026-01-02,999\n');
  importFile(store, { fileName: 'old.csv', platform: 'ig', sheets: [{ name: 'Views', rows: older }] });
  assert.strictEqual(store.series['ig-views']['2026-01-01'], 10);
});

test('refuses a file uploaded under the wrong platform', () => {
  const rows = [['Post title', 'Post link', 'Impressions']];
  for (let i = 1; i <= 3; i++) rows.push([`Post ${i}`, `https://www.linkedin.com/feed/update/${i}`, String(i * 10)]);
  const result = importFile(emptyStore(), { fileName: 'posts.xlsx', platform: 'ig', sheets: [{ name: 'Posts', rows }] });
  assert.strictEqual(result.ok, false);
});