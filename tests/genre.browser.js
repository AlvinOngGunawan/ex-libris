// Browser test: genre pie on the profile + genre picker on the book page.
// Run in the app page on a scratch copy:  const t = await import('/tests/genre.browser.js?v=' + Date.now()); await t.run();
import { getState, update, importJournal } from '/js/storage.js';

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const res = [];
const ok = (name, cond, extra = '') => res.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  -> ' + extra));
const Y = new Date().getFullYear();

const mk = (id, status, genre, finishedAt) => ({ id, title: 'Book ' + id, authors: ['A'], coverId: null, synopsis: '', pages: 100, year: 2000, genre, status,
  addedAt: new Date().toISOString(), startedAt: null, finishedAt, rating: 4, review: '', chaptersSource: 'manual',
  chapters: [{ id: 'c1', title: 'One', level: 0, read: status === 'finished', note: '' }], shelf: null, spineColor: '#7A1F2B' });
const seed = (books) => update(s => { s.books = books; });
const go = async (h) => { location.hash = '#/'; await sleep(150); location.hash = h; await sleep(300); };
const legend = () => [...document.querySelectorAll('.pie-legend li')].map(li => li.innerText.replace(/\s+/g, ' ').trim());

export async function run() {
  try {
    // 1. pie counts only books FINISHED THIS YEAR
    seed([mk('a', 'finished', 'Fantasy', `${Y}-02-01`), mk('b', 'finished', 'Fantasy', `${Y}-03-01`),
      mk('c', 'finished', 'Romance', `${Y}-04-01`), mk('d', 'finished', null, `${Y}-05-01`),
      mk('e', 'finished', 'Horror', `${Y - 1}-05-01`), mk('f', 'want', 'Fantasy', null)]);
    await go('#/profile');
    const rows = legend();
    ok('legend lists the 3 genres + no genre', rows.length === 3, JSON.stringify(rows));
    ok('Fantasy is 50% (2 books)', /Fantasy 50% 2 books/.test(rows[0] || ''), rows[0]);
    ok('last year / unfinished books are left out', !rows.join().includes('Horror'), rows.join());
    ok('unknown genre is labelled', rows.some(r => /No genre 25%/.test(r)), rows.join());
    const pct = [...document.querySelectorAll('.pie-legend b')].reduce((n, b) => n + parseInt(b.innerText), 0);
    ok('percentages add up to 100', pct === 100, pct);
    const pie = document.querySelector('.pie');
    ok('pie is round and uses a conic gradient', pie && /conic-gradient/.test(pie.style.background) && getComputedStyle(pie).borderRadius === '50%', pie?.getAttribute('style'));
    ok('pie has a text alternative', !!pie?.getAttribute('aria-label'));
    ok('old monthly bar chart is gone', !document.querySelector('.bars'));

    // 2. nothing finished this year -> friendly hint, no pie
    seed([mk('e', 'finished', 'Horror', `${Y - 1}-05-01`)]);
    await go('#/profile');
    ok('no books this year: hint, no pie', !document.querySelector('.pie') && /Finish a book this year/.test(document.querySelector('.chart').innerText));

    // 3. book page: genre picker shows, saves, clears
    seed([mk('g', 'want', 'Fantasy', null), mk('h', 'want', null, null)]);
    await go('#/book/g');
    const sel = document.querySelector('#genre');
    ok('picker shows the book genre', sel && sel.value === 'Fantasy', sel?.value);
    ok('picker lists every genre + Not set', sel.options.length === 12, sel.options.length);
    sel.value = 'Horror'; sel.dispatchEvent(new Event('change', { bubbles: true })); await sleep(150);
    ok('changing the genre saves it', getState().books.find(b => b.id === 'g').genre === 'Horror');
    sel.value = ''; sel.dispatchEvent(new Event('change', { bubbles: true })); await sleep(150);
    ok('Not set clears it', getState().books.find(b => b.id === 'g').genre === null);
    await go('#/book/h');
    ok('a book without a genre shows Not set', document.querySelector('#genre').value === '');

    // 4. old / hand-edited journals: unknown genre is dropped, missing one is null
    const j = JSON.stringify({ app: 'ex-libris', version: 1, books: [{ ...mk('x', 'want', 'Cooking', null) }, (() => { const o = mk('y', 'want', 'Romance', null); delete o.genre; return o; })()], settings: {} });
    try { await importJournal(new File([j], 'j.json')); } catch (e) { ok('import ran', false, e.message); }
    const bs = getState().books;
    ok('unknown genre dropped on import', bs.find(b => b.id === 'x')?.genre === null, JSON.stringify(bs.map(b => b.genre)));
    ok('missing genre is null', bs.find(b => b.id === 'y')?.genre === null);
  } catch (e) { ok('test crashed', false, e.stack || e.message); }
  const fails = res.filter(r => r.startsWith('FAIL'));
  return `${res.length - fails.length}/${res.length} pass\n` + res.join('\n');
}
