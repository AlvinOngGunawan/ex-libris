// Browser test: a book that becomes "reading" (2 slots wide) must never overlap its neighbour.
// Run in the app page on a scratch copy:  const t = await import('/tests/reshelf.browser.js?v=' + Date.now()); await t.run();
import { getState, update } from '/js/storage.js';
import { placeNew } from '/js/shelf.js';

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const res = [];
const ok = (name, cond, extra = '') => res.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  -> ' + extra));
const shelf = (id) => JSON.stringify(getState().books.find(b => b.id === id)?.shelf);

async function seed(count) {
  update(s => {
    s.settings.cases = [{ id: 'k1', name: 'Bookcase 1' }];
    s.books = [];
    for (let i = 0; i < count; i++) {
      const b = { id: 'B' + i, title: 'Book ' + i, authors: ['A'], coverId: null, synopsis: '', pages: 300, year: 2000, status: 'want',
        addedAt: new Date(2026, 0, 1, 0, 0, i).toISOString(), startedAt: null, finishedAt: null, rating: null, review: '', chaptersSource: 'manual',
        chapters: [{ id: 'c1', title: 'One', level: 0, read: false, note: '' }, { id: 'c2', title: 'Two', level: 0, read: false, note: '' }], shelf: null, spineColor: '#7A1F2B' };
      placeNew(s, b); s.books.push(b);
    }
  });
}
const open = async (id) => { location.hash = '#/'; await sleep(150); location.hash = '#/book/' + id; await sleep(250); }; // via Library so the page re-renders
const setStatus = async (s) => { document.querySelector(`[data-status="${s}"]`).click(); await sleep(250); };

export async function run() {
  try {
    // 1. neighbour in the way: B0 (slot 0) becomes reading, B1 sits on slot 1
    await seed(6); await open('B0'); await setStatus('reading');
    ok('want -> reading: book moves off its neighbour', shelf('B0') === '{"case":"k1","row":0,"slot":6}', shelf('B0'));
    ok('neighbour stays where it was', shelf('B1') === '{"case":"k1","row":0,"slot":1}', shelf('B1'));
    ok('user is told it moved', /free spot/i.test(document.getElementById('toasts').innerText), document.getElementById('toasts').innerText);

    // 2. free space next door: no move, no message
    await seed(1); await open('B0'); await setStatus('reading');
    ok('room available: stays put', shelf('B0') === '{"case":"k1","row":0,"slot":0}', shelf('B0'));
    ok('room available: status is reading', getState().books[0].status === 'reading');

    // 3. ticking the first chapter of a want book starts it too
    await seed(6); await open('B0');
    document.querySelector('.chapter [data-act="toggle"]')?.click(); await sleep(250);
    ok('first tick -> reading and relocated', getState().books[0].status === 'reading' && shelf('B0') === '{"case":"k1","row":0,"slot":6}', getState().books[0].status + ' ' + shelf('B0'));

    // 4. bookcase 1 completely full: the reading book spills into a new bookcase
    await seed(72); await open('B71'); await setStatus('reading');
    ok('full bookcase: book goes to a new bookcase', JSON.parse(shelf('B71')).case === 'k2' && getState().settings.cases.length === 2, shelf('B71'));
    ok('nothing else disturbed', shelf('B70') === '{"case":"k1","row":2,"slot":22}', shelf('B70'));

    // 5. the screen: after three books turn to reading (they end up out of left-to-right order),
    //    every book in a row must stand on its shelf, not float on an extra grid row.
    await seed(3);
    for (const id of ['B0', 'B1', 'B2']) { await open(id); await setStatus('reading'); }
    location.hash = '#/'; await sleep(400);
    const floating = [...document.querySelectorAll('.shelf-row')].flatMap(row => {
      const base = row.getBoundingClientRect().bottom;
      return [...row.querySelectorAll('.book')].filter(b => Math.abs(b.getBoundingClientRect().bottom - base) > 2).map(b => b.dataset.id + ' off by ' + Math.round(base - b.getBoundingClientRect().bottom) + 'px');
    });
    ok('three reading books all stand on the shelf', floating.length === 0, floating.join(', '));
    ok('shelf row keeps its height', [...document.querySelectorAll('.shelf-row')].every(r => Math.round(r.getBoundingClientRect().height) === 136), [...document.querySelectorAll('.shelf-row')].map(r => r.getBoundingClientRect().height).join(','));
  } catch (e) { res.push('ERROR ' + e.message); }
  return res.join('\n');
}
