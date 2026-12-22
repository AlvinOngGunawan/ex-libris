// Browser test for dragging books on the bookcase.
// Run in the app page (scratch copy, never the real data):  const t = await import('/tests/drag.browser.js?v=' + Date.now()); await t.run();
// Drives synthetic pointer events and reads the real app state. Returns PASS/FAIL lines.
import { getState, update } from '/js/storage.js';
import { placeNew, bookWidth, SLOTS } from '/js/shelf.js';

const PAD = 14; // side padding of a shelf row (slot width is fluid: row width / SLOTS)
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const res = [];
const ok = (name, cond, extra = '') => res.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  -> ' + extra));
const fire = (type, x, y, target) => (target || document).dispatchEvent(new PointerEvent(type, {
  bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1,
}));
const book = (id) => getState().books.find(b => b.id === id);
const shelf = (id) => JSON.stringify(book(id)?.shelf);
const bookEl = (id) => document.querySelector(`.book[data-id="${id}"]`);
const ctr = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

async function seed(count, { reading = [] } = {}) {
  update(s => {
    s.settings.cases = [{ id: 'k1', name: 'Bookcase 1' }];
    s.books = [];
    for (let i = 0; i < count; i++) {
      const b = { id: 'B' + i, title: 'Book ' + i, authors: ['A'], coverId: null, synopsis: '', pages: 300, year: 2000, status: reading.includes(i) ? 'reading' : 'want',
        addedAt: new Date(2026, 0, 1, 0, 0, i).toISOString(), startedAt: null, finishedAt: null, rating: null, review: '', chaptersSource: 'manual', chapters: [], shelf: null, spineColor: '#7A1F2B' };
      placeNew(s, b); s.books.push(b);
    }
  });
  location.hash = '#/add'; await sleep(60); location.hash = '#/'; await sleep(200);
}
const view = (where) => {
  document.body.style.paddingBottom = '900px'; // short pages can't scroll the case up into view
  const el = where === 'tabs' ? document.querySelector('.case-tabs') : document.querySelector('.bookcase');
  window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - (where === 'tabs' ? 80 : 85), behavior: 'instant' }); // page CSS has smooth scrolling
};
// Pointer position that puts the centre of the (grabbed-at-centre) book over row/slot.
const slotPx = (rowEl) => (rowEl.getBoundingClientRect().width - 2 * PAD) / SLOTS;
const pointAt = (id, row, slot) => {
  const rowEl = document.querySelector(`.shelf-row[data-row="${row}"]`);
  const r = rowEl.getBoundingClientRect();
  return [r.left + PAD + (slot + bookWidth(book(id)) / 2) * slotPx(rowEl), r.top + 70];
};
async function drag(id, to, { esc = false, release = true, hold = 0, steps = 6 } = {}) {
  const [x0, y0] = ctr(bookEl(id));
  fire('pointerdown', x0, y0, bookEl(id));
  for (let k = 1; k <= steps; k++) { fire('pointermove', x0 + (to[0] - x0) * k / steps, y0 + (to[1] - y0) * k / steps); await sleep(16); }
  if (hold) await sleep(hold);
  if (esc) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  else if (release) fire('pointerup', to[0], to[1]);
  await sleep(150);
}
const clean = () => !document.querySelector('.drag-ghost') && !document.querySelector('.bookcase.dragging') && !document.querySelector('.book.lifted');

export async function run() {
  try {
    // 1. drag to an empty gap, saved to storage and backup file
    await seed(10); view('case');
    await drag('B0', pointAt('B0', 2, 5));
    ok('drag to empty gap moves the book', shelf('B0') === '{"case":"k1","row":2,"slot":5}', shelf('B0'));
    ok('drag leaves no ghost behind', clean());
    await sleep(500);
    const file = await fetch('/api/journal').then(r => r.json());
    ok('move is saved to journal.json', JSON.stringify(file.books.find(b => b.id === 'B0').shelf) === '{"case":"k1","row":2,"slot":5}');
    ok('book rendered at its new slot', bookEl('B0').style.gridColumn.startsWith('6'), bookEl('B0').style.gridColumn);

    // 2. a click (movement under 6px) is not a drag
    await seed(10); view('case');
    { const el = bookEl('B1'); const [x, y] = ctr(el); fire('pointerdown', x, y, el); fire('pointermove', x + 3, y + 2); await sleep(30);
      ok('under 6px: no ghost', !document.querySelector('.drag-ghost')); fire('pointerup', x + 3, y + 2); await sleep(60);
      ok('under 6px: book unmoved', shelf('B1') === '{"case":"k1","row":0,"slot":1}', shelf('B1')); }

    // 3. Esc cancels, nothing lost
    await seed(10); view('case');
    await drag('B2', pointAt('B2', 2, 10), { esc: true });
    ok('Esc puts the book back', shelf('B2') === '{"case":"k1","row":0,"slot":2}' && clean(), shelf('B2'));

    // 4. released over nothing (outside the case): back where it was
    await seed(10); view('case');
    await drag('B3', [30, 300]);
    ok('release over empty wall: unchanged', shelf('B3') === '{"case":"k1","row":0,"slot":3}' && clean(), shelf('B3'));

    // 5. onto an occupied slot: unchanged
    await seed(10); view('case');
    await drag('B4', pointAt('B4', 0, 7));
    ok('drop on occupied slot: unchanged', shelf('B4') === '{"case":"k1","row":0,"slot":4}', shelf('B4'));

    // 6. reading (2-wide) book lands only where 2 slots are free
    await seed(6, { reading: [0] }); view('case');
    await drag('B0', pointAt('B0', 2, 22));
    ok('2-wide book drops on free pair', shelf('B0') === '{"case":"k1","row":2,"slot":22}', shelf('B0'));
    await drag('B0', pointAt('B0', 2, 23));
    ok('2-wide book snaps inside the row end', JSON.parse(shelf('B0')).slot <= 22, shelf('B0'));

    // 7. drop on another bookcase's tab: first free gap there
    await seed(6); update(s => { s.settings.cases.push({ id: 'k2', name: 'Bookcase 2' }); }); location.hash = '#/add'; await sleep(60); location.hash = '#/'; await sleep(200); view('tabs');
    { const tab = document.querySelector('.case-tab[data-case="k2"]'); await drag('B1', ctr(tab));
      ok('drop on tab moves to that bookcase', shelf('B1') === '{"case":"k2","row":0,"slot":0}', shelf('B1')); }

    // 8. drop on the tab of a full bookcase: nothing moves, says so
    await seed(75); view('tabs');
    { const k2book = getState().books.find(b => b.shelf.case === 'k2').id;
      document.querySelector('.case-tab[data-case="k2"]').click(); await sleep(100); view('tabs');
      const before = shelf(k2book);
      await drag(k2book, ctr(document.querySelector('.case-tab[data-case="k1"]')));
      ok('drop on full bookcase tab: unchanged', shelf(k2book) === before, shelf(k2book));
      ok('drop on full bookcase tab: says it is full', /full/i.test(document.getElementById('toasts').innerText), document.getElementById('toasts').innerText); }

    // 9. hovering a tab switches bookcase; drop in an empty gap there
    await seed(6); update(s => { s.settings.cases.push({ id: 'k2', name: 'Bookcase 2' }); }); location.hash = '#/add'; await sleep(60); location.hash = '#/'; await sleep(200); view('tabs');
    { const tab = document.querySelector('.case-tab[data-case="k2"]'); const [x0, y0] = ctr(bookEl('B2'));
      fire('pointerdown', x0, y0, bookEl('B2'));
      const [tx, ty] = ctr(tab);
      for (let k = 1; k <= 5; k++) { fire('pointermove', x0 + (tx - x0) * k / 5, y0 + (ty - y0) * k / 5); await sleep(16); }
      await sleep(600);
      ok('hover on tab for 0.4s switches bookcase', document.querySelector('.case-tab.active')?.dataset.case === 'k2' && document.querySelector('.bookcase').dataset.case === 'k2');
      const row = document.querySelector('.shelf-row[data-row="1"]').getBoundingClientRect();
      const rowEl = document.querySelector('.shelf-row[data-row="1"]'); const px = row.left + PAD + 10.5 * slotPx(rowEl), py = row.top + 70;
      fire('pointermove', px, py); await sleep(30); fire('pointerup', px, py); await sleep(150);
      ok('drop into the switched bookcase', shelf('B2') === '{"case":"k2","row":1,"slot":10}', shelf('B2')); }

    // 10. bin: Cancel keeps the book, OK deletes it and updates the count
    await seed(10); view('case');
    { const bin = () => ctr(document.querySelector('.case-base'));
      await drag('B5', bin());
      ok('drop on bin asks first', !!document.querySelector('.modal'), `bin at ${bin()} under=${document.elementFromPoint(...bin())?.className} ih=${innerHeight} B5=${shelf('B5')} ghost=${!!document.querySelector('.drag-ghost')} dragging=${!!document.querySelector('.dragging')}`);
      document.querySelector('.modal [data-act="cancel"]').click(); await sleep(300);
      ok('Cancel keeps the book', !!book('B5') && getState().books.length === 10);
      view('case'); await drag('B5', bin());
      document.querySelector('.modal [data-act="ok"]').click(); await sleep(300);
      ok('OK deletes the book', !book('B5') && getState().books.length === 9);
      ok('count in header updated', /9 books/.test(document.querySelector('.page-head p').innerText), document.querySelector('.page-head p').innerText);
      ok('deleted book gone from shelf', !bookEl('B5')); }

    // 11. leaving the page mid-drag leaves nothing behind
    await seed(10); view('case');
    { const [x0, y0] = ctr(bookEl('B6')); fire('pointerdown', x0, y0, bookEl('B6')); fire('pointermove', x0 + 60, y0 + 40); await sleep(30);
      ok('mid-drag ghost exists', !!document.querySelector('.drag-ghost'));
      ok('mid-drag: books stay on their shelf', [...document.querySelectorAll('.shelf-row')].every(row => [...row.querySelectorAll('.book:not(.lifted)')].every(b => Math.abs(b.getBoundingClientRect().bottom - row.getBoundingClientRect().bottom) <= 2)));
      location.hash = '#/profile'; await sleep(300);
      ok('hash change mid-drag removes the ghost', !document.querySelector('.drag-ghost'));
      fire('pointermove', x0 + 200, y0 + 40); fire('pointerup', x0 + 200, y0 + 40); await sleep(100);
      ok('late pointer events do nothing', shelf('B6') === '{"case":"k1","row":0,"slot":6}', shelf('B6')); }
  } catch (e) { res.push('ERROR ' + e.message); }
  return res.join('\n');
}
