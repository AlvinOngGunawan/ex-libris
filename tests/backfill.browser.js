// Browser test: books without a genre get one from Open Library automatically (Open Library is faked here).
// Run in the app page on a scratch copy:  const t = await import('/tests/backfill.browser.js?v=' + Date.now()); await t.run();
import { getState, update } from '/js/storage.js';
import { backfillGenres } from '/js/backfill.js';

const res = [];
const ok = (name, cond, extra = '') => res.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  -> ' + extra));
const mk = (id, genre) => ({ id, title: 'Book ' + id, authors: ['A'], coverId: null, synopsis: '', pages: 100, year: 2000, genre, status: 'want',
  addedAt: new Date().toISOString(), startedAt: null, finishedAt: null, rating: null, review: '', chaptersSource: 'manual', chapters: [], shelf: null, spineColor: '#7A1F2B' });
const seed = (...books) => update(s => { s.books = books; });
const genre = (id) => getState().books.find(b => b.id === id)?.genre;

export async function run() {
  try {
    // 1. fills only the empty ones, never overwrites what you set
    seed(mk('a', null), mk('b', 'Romance'), mk('c', null));
    const asked = [];
    const n = await backfillGenres(async (id) => { asked.push(id); return 'Fantasy'; });
    ok('empty genres are filled', genre('a') === 'Fantasy' && genre('c') === 'Fantasy', genre('a') + ',' + genre('c'));
    ok('a genre you set is kept (and not even looked up)', genre('b') === 'Romance' && !asked.includes('b'), asked.join());
    ok('returns how many were filled', n === 2, n);

    // 2. no answer from Open Library (null) leaves it empty
    seed(mk('a', null));
    const n2 = await backfillGenres(async () => null);
    ok('no genre found: left empty, count 0', genre('a') === null && n2 === 0, genre('a'));

    // 3. one failing book does not stop the others
    seed(mk('a', null), mk('b', null), mk('c', null));
    await backfillGenres(async (id) => { if (id === 'a') throw new Error('404'); return 'Horror'; });
    ok('one failure is skipped', genre('a') === null && genre('b') === 'Horror' && genre('c') === 'Horror', [genre('a'), genre('b'), genre('c')].join());

    // 4. offline: gives up after 3 failures in a row instead of hammering
    seed(...['a', 'b', 'c', 'd', 'e', 'f'].map(i => mk(i, null)));
    let calls = 0;
    await backfillGenres(async () => { calls++; throw new Error('offline'); });
    ok('stops after 3 failures in a row', calls === 3, calls);

    // 5. survives a reload (saved)
    seed(mk('a', null));
    await backfillGenres(async () => 'Classics');
    ok('saved to localStorage', JSON.parse(localStorage.getItem('readingJournal.v1')).books[0].genre === 'Classics');
  } catch (e) { ok('test crashed', false, e.stack || e.message); }
  const fails = res.filter(r => r.startsWith('FAIL'));
  return `${res.length - fails.length}/${res.length} pass\n` + res.join('\n');
}
