// Run: node tests/shelf.test.mjs  (prints "shelf: ok" when everything passes)
import assert from 'node:assert/strict';
import {
  ROWS, SLOTS, CASE_CAPACITY, bookWidth, canPlace, addCase, placeNew, moveBook, ensureRoom, ensureLayout, usedSlots,
  NAME_MAX, cleanName, shelfNames, renameCase, nameShelf,
} from '../js/shelf.js';

const mkState = () => ({ settings: { cases: [{ id: 'k1', name: 'Bookcase 1' }] }, books: [] });
let n = 0;
const mk = (extra = {}) => ({ id: `b${++n}`, status: 'want', addedAt: new Date(2026, 0, n).toISOString(), shelf: null, ...extra });
const put = (state, book) => { state.books.push(book); return book; };
let count = 0;
const check = (name, fn) => { try { fn(); count++; } catch (e) { console.error(`FAIL: ${name}\n`, e.message); process.exitCode = 1; } };

check('constants', () => {
  assert.deepEqual([ROWS, SLOTS, CASE_CAPACITY], [3, 24, 72]);
});

check('bookWidth: reading is 2, others 1', () => {
  assert.equal(bookWidth({ status: 'reading' }), 2);
  assert.equal(bookWidth({ status: 'want' }), 1);
  assert.equal(bookWidth({ status: 'finished' }), 1);
});

check('first placeNew goes to k1 row 0 slot 0; reading book pushes the next to slot 2', () => {
  const s = mkState();
  const a = mk({ status: 'reading' });
  assert.equal(placeNew(s, a), true); put(s, a);
  assert.deepEqual(a.shelf, { case: 'k1', row: 0, slot: 0 });
  const b = mk();
  placeNew(s, b); put(s, b);
  assert.deepEqual(b.shelf, { case: 'k1', row: 0, slot: 2 });
});

check('canPlace: overlap false, slot 23 width 2 false, slot 22 width 2 true', () => {
  const s = mkState();
  put(s, mk({ shelf: { case: 'k1', row: 0, slot: 5 } }));
  assert.equal(canPlace(s, 'k1', 0, 5, 1), false);
  assert.equal(canPlace(s, 'k1', 0, 4, 2), false);
  assert.equal(canPlace(s, 'k1', 0, 23, 2), false);
  assert.equal(canPlace(s, 'k1', 0, 22, 2), true);
  assert.equal(canPlace(s, 'k1', 3, 0, 1), false); // row out of range
  assert.equal(canPlace(s, 'nope', 0, 0, 1), false); // unknown case
});

check('72 spines fill k1; the 73rd creates k2', () => {
  const s = mkState();
  for (let i = 0; i < 72; i++) { const b = mk(); assert.equal(placeNew(s, b), true); put(s, b); }
  assert.equal(usedSlots(s, 'k1'), 72);
  const last = mk();
  placeNew(s, last); put(s, last);
  assert.equal(s.settings.cases.length, 2);
  assert.equal(last.shelf.case, 'k2');
});

check('placeNew with onlyCaseId on a full case returns false and changes nothing', () => {
  const s = mkState();
  for (let i = 0; i < 72; i++) { const b = mk(); placeNew(s, b); put(s, b); }
  const extra = mk();
  assert.equal(placeNew(s, extra, 'k1'), false);
  assert.equal(extra.shelf, null);
  assert.equal(s.settings.cases.length, 1);
});

check('moveBook: occupied false/unchanged, free true, shift onto own old slot allowed', () => {
  const s = mkState();
  const a = put(s, mk({ status: 'reading', shelf: { case: 'k1', row: 0, slot: 0 } }));
  const b = put(s, mk({ shelf: { case: 'k1', row: 0, slot: 4 } }));
  assert.equal(moveBook(s, b, 'k1', 0, 1), false);
  assert.deepEqual(b.shelf, { case: 'k1', row: 0, slot: 4 });
  assert.equal(moveBook(s, b, 'k1', 1, 3), true);
  assert.deepEqual(b.shelf, { case: 'k1', row: 1, slot: 3 });
  assert.equal(moveBook(s, a, 'k1', 0, 1), true); // shifts one slot, overlapping its own old slot
  assert.deepEqual(a.shelf, { case: 'k1', row: 0, slot: 1 });
});

check('ensureRoom: next slot taken -> moves to a free 2-wide run; next slot free -> stays', () => {
  const s = mkState();
  const a = put(s, mk({ shelf: { case: 'k1', row: 0, slot: 5 } }));
  put(s, mk({ shelf: { case: 'k1', row: 0, slot: 6 } }));
  a.status = 'reading';
  assert.equal(ensureRoom(s, a), true);
  assert.notDeepEqual(a.shelf, { case: 'k1', row: 0, slot: 5 });
  assert.equal(canPlace(s, a.shelf.case, a.shelf.row, a.shelf.slot, 2, a.id), true);

  const t = mkState();
  const c = put(t, mk({ shelf: { case: 'k1', row: 0, slot: 5 } }));
  c.status = 'reading';
  assert.equal(ensureRoom(t, c), false);
  assert.deepEqual(c.shelf, { case: 'k1', row: 0, slot: 5 });
});

check('ensureLayout: missing positions placed in addedAt order', () => {
  const s = mkState();
  const late = put(s, mk({ addedAt: '2026-12-01T00:00:00Z' }));
  const early = put(s, mk({ addedAt: '2026-01-01T00:00:00Z' }));
  assert.equal(ensureLayout(s), true);
  assert.deepEqual(early.shelf, { case: 'k1', row: 0, slot: 0 });
  assert.deepEqual(late.shelf, { case: 'k1', row: 0, slot: 1 });
});

check('ensureLayout: same slot twice -> the later one is re-placed, both stay', () => {
  const s = mkState();
  const a = put(s, mk({ addedAt: '2026-01-01T00:00:00Z', shelf: { case: 'k1', row: 1, slot: 7 } }));
  const b = put(s, mk({ addedAt: '2026-02-01T00:00:00Z', shelf: { case: 'k1', row: 1, slot: 7 } }));
  assert.equal(ensureLayout(s), true);
  assert.deepEqual(a.shelf, { case: 'k1', row: 1, slot: 7 });
  assert.notDeepEqual(b.shelf, a.shelf);
  assert.equal(canPlace(s, b.shelf.case, b.shelf.row, b.shelf.slot, 1, b.id), true);
});

check('ensureLayout: slot 99, unknown case and a reading book hanging off the row end are re-placed', () => {
  const s = mkState();
  const x = put(s, mk({ shelf: { case: 'k1', row: 0, slot: 99 } }));
  const y = put(s, mk({ shelf: { case: 'gone', row: 0, slot: 0 } }));
  const z = put(s, mk({ status: 'reading', shelf: { case: 'k1', row: 2, slot: 23 } }));
  assert.equal(ensureLayout(s), true);
  for (const b of [x, y, z]) assert.equal(canPlace(s, b.shelf.case, b.shelf.row, b.shelf.slot, bookWidth(b), b.id), true);
});

check('ensureLayout: missing settings.cases yields k1; second run reports no change', () => {
  const s = { settings: {}, books: [] };
  assert.equal(ensureLayout(s), true);
  assert.deepEqual(s.settings.cases, [{ id: 'k1', name: 'Bookcase 1' }]);
  put(s, mk());
  ensureLayout(s);
  assert.equal(ensureLayout(s), false);
});

check('addCase numbers ids and names', () => {
  const s = mkState();
  assert.deepEqual(addCase(s), { id: 'k2', name: 'Bookcase 2', shelves: ['', '', ''] });
  assert.deepEqual(addCase(s), { id: 'k3', name: 'Bookcase 3', shelves: ['', '', ''] });
});

check('cleanName trims, collapses spaces and caps the length', () => {
  assert.equal(cleanName('  Sci-fi   &  Fantasy '), 'Sci-fi & Fantasy');
  assert.equal(cleanName(null), '');
  assert.equal(cleanName(undefined), '');
  assert.equal(cleanName('x'.repeat(100)).length, NAME_MAX);
  assert.equal(cleanName(42), '42');
});

check('shelfNames always gives one entry per shelf', () => {
  assert.deepEqual(shelfNames({ id: 'k1' }), ['', '', '']);
  assert.deepEqual(shelfNames({ shelves: ['Fiction'] }), ['Fiction', '', '']);
  assert.deepEqual(shelfNames({ shelves: ['a', 'b', 'c', 'd'] }), ['a', 'b', 'c']);
  assert.deepEqual(shelfNames({ shelves: 'oops' }), ['', '', '']);
  assert.deepEqual(shelfNames(undefined), ['', '', '']);
});

check('renameCase renames, trims, refuses empty and unknown', () => {
  const s = mkState();
  assert.equal(renameCase(s, 'k1', '  Living room  '), true);
  assert.equal(s.settings.cases[0].name, 'Living room');
  assert.equal(renameCase(s, 'k1', '   '), false);
  assert.equal(s.settings.cases[0].name, 'Living room');
  assert.equal(renameCase(s, 'nope', 'X'), false);
});

check('nameShelf sets, clears, and refuses a bad row or case', () => {
  const s = mkState();
  assert.equal(nameShelf(s, 'k1', 1, ' Fantasy '), true);
  assert.deepEqual(s.settings.cases[0].shelves, ['', 'Fantasy', '']);
  assert.equal(nameShelf(s, 'k1', 1, ''), true);
  assert.deepEqual(s.settings.cases[0].shelves, ['', '', '']);
  assert.equal(nameShelf(s, 'k1', 3, 'X'), false);
  assert.equal(nameShelf(s, 'k1', -1, 'X'), false);
  assert.equal(nameShelf(s, 'zz', 0, 'X'), false);
});

check('names never touch book positions', () => {
  const s = mkState(); const b = put(s, mk()); placeNew(s, b);
  const before = JSON.stringify(b.shelf);
  renameCase(s, 'k1', 'New'); nameShelf(s, 'k1', 0, 'Cat');
  assert.equal(JSON.stringify(b.shelf), before);
  assert.equal(ensureLayout(s), false);
});

if (!process.exitCode) console.log(`shelf: ok (${count} checks)`);
