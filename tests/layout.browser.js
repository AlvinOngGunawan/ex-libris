// Browser test: Library layout. Run in the app page (scratch copy) at any window width:
//   const t = await import('/tests/layout.browser.js?v=' + Date.now()); await t.run();
// Checks the bookcase is as wide as the search bar, nothing sticks out of its shelf, and the removed bits are gone.
import { update } from '/js/storage.js';
import { placeNew } from '/js/shelf.js';

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const res = [];
const ok = (name, cond, extra = '') => res.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  -> ' + extra));
const rect = (sel) => document.querySelector(sel)?.getBoundingClientRect();
const px = (n) => Math.round(n * 10) / 10;

async function seed() {
  update(s => {
    s.settings.cases = [{ id: 'k1', name: 'Bookcase 1' }];
    s.books = [];
    for (let i = 0; i < 40; i++) {
      const reading = i % 7 === 0;
      const b = { id: 'L' + i, title: i % 5 === 0 ? 'A very long book title that must not escape the spine ' + i : 'Book ' + i, authors: ['A'], coverId: reading && i % 2 ? 6498519 : null,
        synopsis: '', pages: 80 + (i * 53) % 900, year: 2000, status: reading ? 'reading' : (i % 3 ? 'want' : 'finished'),
        addedAt: new Date(2026, 0, 1, 0, 0, i).toISOString(), startedAt: null, finishedAt: null, rating: null, review: '', chaptersSource: 'manual',
        chapters: [{ id: 'c1', title: 'One', level: 0, read: reading, note: '' }, { id: 'c2', title: 'Two', level: 0, read: false, note: '' }], shelf: null, spineColor: null };
      placeNew(s, b); s.books.push(b);
    }
  });
  location.hash = '#/add'; await sleep(60); location.hash = '#/'; await sleep(2500); // covers load
}

export async function run() {
  try {
    await seed();
    const search = rect('.search-wrap'), case_ = rect('.bookcase');
    const wide = innerWidth >= 900;
    ok(`bookcase is as wide as the search bar (window ${innerWidth}px)`, !wide || (Math.abs(search.left - case_.left) <= 1 && Math.abs(search.right - case_.right) <= 1),
      `search ${px(search.left)}..${px(search.right)} vs bookcase ${px(case_.left)}..${px(case_.right)}`);
    const tabs = rect('.case-tabs');
    ok('bookcase tabs start at the bookcase left edge', !wide || Math.abs(tabs.left - case_.left) <= 8, `tabs ${px(tabs.left)} vs ${px(case_.left)}`);
    ok('no "Continue reading" strip', !document.querySelector('.continue, .continue-card') && !/continue reading/i.test(document.getElementById('view').innerText));
    ok('no progress bar under cover-out books', !document.querySelector('.book .pbar, .book .face-bar'));
    ok('page does not scroll sideways', document.documentElement.scrollWidth <= innerWidth + 1, document.documentElement.scrollWidth + ' > ' + innerWidth);

    const problems = [];
    document.querySelectorAll('.shelf-row').forEach(row => {
      const r = row.getBoundingClientRect();
      row.querySelectorAll('.book').forEach(b => {
        const q = b.getBoundingClientRect();
        if (q.left < r.left - 0.5 || q.right > r.right + 0.5) problems.push(b.dataset.id + ' sticks out sideways');
        if (Math.abs(q.bottom - r.bottom) > 2) problems.push(b.dataset.id + ' not on the shelf');
        if (q.height > r.height - 4) problems.push(b.dataset.id + ' too tall (' + Math.round(q.height) + 'px)');
        const t = b.querySelector('span'); if (t && t.scrollWidth > b.clientWidth + 1) problems.push(b.dataset.id + ' title wider than its spine');
      });
    });
    ok('every book fits inside its shelf row', problems.length === 0, problems.slice(0, 5).join('; '));

    const faces = [...document.querySelectorAll('.book.face')], spines = [...document.querySelectorAll('.book.spine')];
    const fw = faces.map(f => f.getBoundingClientRect().width), sw = spines.map(s => s.getBoundingClientRect().width);
    ok('cover-out books are about twice as wide as spines', !faces.length || Math.min(...fw) > Math.max(...sw) * 1.3, `faces ${Math.min(...fw)}, spines up to ${Math.max(...sw)}`);
    ok('spines are readable (at least 16px wide)', !spines.length || Math.min(...sw) >= 16, 'narrowest ' + Math.min(...sw));
  } catch (e) { res.push('ERROR ' + e.message); }
  return res.join('\n');
}
