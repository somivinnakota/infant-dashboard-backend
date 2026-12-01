// Publication counting rules (publications.js).

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'infant-test-'));
const { namesInfant, view, setOverride } = require('../publications');

const paper = (id, status) => ({ id, doi: `10.9999/test.${id}`, status, year: 2025, title: `Paper ${id}` });
const list = () => ({ papers: [paper('a', 'verified'), paper('b', 'verified'), paper('c', 'investigator')], sources: {} });

test('an address naming INFANT in Cork counts; look-alike names do not', () => {
  assert.ok(namesInfant('INFANT Research Centre, University College Cork, Cork, Ireland'));
  assert.ok(!namesInfant('Mother-Milk-Infant Center, San Diego, USA'));
  assert.ok(!namesInfant('Children and Infant Hospital, Cork'));
});

test('a UCC address without INFANT does not count', () => {
  assert.ok(!namesInfant('Department of Paediatrics, University College Cork, Ireland'));
});

test('a paper added by hand counts', () => {
  setOverride('doi:10.9999/test.c', 'include');
  assert.strictEqual(view(list()).totalCounted, 3);
  setOverride('doi:10.9999/test.c', null);
});

test('a paper removed by hand stops counting', () => {
  setOverride('doi:10.9999/test.a', 'exclude');
  assert.strictEqual(view(list()).totalCounted, 1);
  setOverride('doi:10.9999/test.a', null);
});