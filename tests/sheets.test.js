// Merging uploaded sheets (sheets.js). An upload can add and correct rows, but never delete them.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'infant-test-'));
const { mergeWorkbook } = require('../sheets');

const HEADERS = ['Outlet', 'Headline', 'Date', 'Reach'];
const sheet = rows => ({ name: 'Press', headers: HEADERS, rows: rows.map(r => Object.fromEntries(HEADERS.map((h, i) => [h, r[i]]))) });
const upload = rows => ({ fileName: 'press.xlsx', sheets: [sheet(rows)] });
const saved = () => upload([
  ['RTÉ', 'New monitor for newborns', '2026-03-01', '1000'],
  ['Irish Times', 'Cork centre wins award', '2026-04-10', '500'],
]);
const merge = rows => mergeWorkbook('press', saved(), upload(rows)).workbook.sheets[0].rows;
const findRow = (rows, headline) => rows.find(r => r.Headline === headline);

test('adds new rows and keeps saved rows missing from the upload', () => {
  const rows = merge([['Echo', 'Parents praise new app', '2026-05-02', '300']]);
  assert.strictEqual(rows.length, 3);
});

test('a changed cell corrects the saved value', () => {
  const rows = merge([['RTÉ', 'New monitor for newborns', '2026-03-01', '1500']]);
  assert.strictEqual(findRow(rows, 'New monitor for newborns').Reach, '1500');
});

test('a blank cell keeps the saved value', () => {
  const rows = merge([['RTÉ', 'New monitor for newborns', '', '']]);
  assert.strictEqual(findRow(rows, 'New monitor for newborns').Reach, '1000');
});

test('differences in capitals or accents do not create duplicates', () => {
  const rows = merge([['rte', 'new monitor for newborns', '2026-03-01', '1000']]);
  assert.strictEqual(rows.length, 2);
});

test('event sheets are matched by event name and date', () => {
  const events = { name: 'Events', headers: ['Event', 'Date'], rows: [{ Event: 'Open day', Date: '2026-05-01' }] };
  const result = mergeWorkbook('events', { fileName: 'a.xlsx', sheets: [events] }, { fileName: 'b.xlsx', sheets: [events] });
  assert.strictEqual(result.summary.unchanged, 1);
});