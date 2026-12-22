// Browser test: renaming bookcases and labelling shelves. Run in the app page on a scratch copy:
//   const t = await import('/tests/names.browser.js?v=' + Date.now()); await t.run();
import { getState, update } from '/js/storage.js';
import { placeNew } from '/js/shelf.js';

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const res = [];
const ok = (name, cond, extra = '') => res.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  -> ' + extra));
const $ = (sel) => document.querySelector(sel);
const kase = (id = 'k1') => getState().settings.cases.find(c => c.id === id);
const dlg = () => $('.modal');

async function seed() {
  update(s => {
    s.settings.cases = [{ id: 'k1', name: 'Bookcase 1', shelves: ['', '', ''] }, { id: 'k2', name: 'Bookcase 2', shelves: ['', '', ''] }];
    s.books = [];
    for (let i = 0; i < 4; i++) {
      const b = { id: 'N' + i, title: 'Book ' + i, authors: ['A'], coverId: null, synopsis: '', pages: 300, year: 2000, status: 'want', addedAt: new Date(2026, 0, 1, 0, 0, i).toISOString(),
        startedAt: null, finishedAt: null, rating: null, review: '', chaptersSource: 'manual', chapters: [], shelf: null, spineColor: '#7A1F2B' };
      placeNew(s, b); s.books.push(b);
    }
  });
  window.__pwn = undefined;
  location.hash = '#/add'; await sleep(60); location.hash = '#/'; await sleep(300);
}
/** Click `el`, type `text` in the dialog, press OK (or Enter). Returns whether a dialog opened. */
async function ask(el, text, { enter = false } = {}) {
  el.click(); await sleep(200);
  if (!dlg()) return false;
  const input = dlg().querySelector('input'); input.value = text; input.dispatchEvent(new Event('input', { bubbles: true }));
  if (enter) input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); else dlg().querySelector('[data-act="ok"]').click();
  await sleep(300);
  return true;
}
const tabText = () => [...document.querySelectorAll('.case-tab[data-case]')].map(t => t.innerText.replace(/\s+/g, ' ').trim());
const labels = () => [...document.querySelectorAll('.shelf-label')].map(l => l.innerText.trim());

export async function run() {
  try {
    await seed();
    ok('a rename button sits next to the active tab', !!$('[data-rename-case]') && $('[data-rename-case]').previousElementSibling?.classList.contains('active'));
    ok('every shelf has a label plate', document.querySelectorAll('.shelf-label').length === 3, String(document.querySelectorAll('.shelf-label').length));
    ok('unnamed shelves invite a label', labels().every(l => /label/i.test(l)), labels().join('|'));
    ok('the "+ Label" plates are visible without hovering', [...document.querySelectorAll('.shelf-label')].every(l => Number(getComputedStyle(l).opacity) >= 0.5 && l.getBoundingClientRect().width > 20),
      [...document.querySelectorAll('.shelf-label')].map(l => getComputedStyle(l).opacity).join(','));

    // --- bookcase name
    $('[data-rename-case]').click(); await sleep(200);
    ok('rename dialog opens, prefilled', !!dlg() && /rename bookcase/i.test(dlg().innerText) && dlg().querySelector('input').value === 'Bookcase 1', dlg()?.innerText);
    dlg().querySelector('[data-act="cancel"]').click(); await sleep(300);
    ok('cancel leaves the name alone', kase().name === 'Bookcase 1');

    await ask($('[data-rename-case]'), '  Living   room ');
    ok('rename shows on the tab', tabText()[0].startsWith('Living room'), tabText().join(' | '));
    ok('rename is saved (trimmed, spaces collapsed)', kase().name === 'Living room', kase().name);
    await sleep(600);
    const file = await fetch('/api/journal').then(r => r.json());
    ok('rename reaches journal.json', file.settings.cases[0].name === 'Living room', JSON.stringify(file.settings.cases[0]));
    ok('other bookcase untouched', kase('k2').name === 'Bookcase 2');

    $('[data-rename-case]').click(); await sleep(200);
    const inp = dlg().querySelector('input'); inp.value = '   '; dlg().querySelector('[data-act="ok"]').click(); await sleep(250);
    ok('blank name is refused, dialog stays open', !!dlg() && kase().name === 'Living room', String(!!dlg()));
    dlg()?.querySelector('[data-act="cancel"]').click(); await sleep(300);

    await ask($('[data-rename-case]'), 'x'.repeat(80));
    ok('name is capped at 30 characters', kase().name.length === 30, String(kase().name.length));

    await ask($('[data-rename-case]'), 'Kitchen', { enter: true });
    ok('Enter saves the name', kase().name === 'Kitchen', kase().name);

    await ask($('[data-rename-case]'), '<b>bold</b><img src=x onerror="window.__pwn=1">');
    await sleep(200);
    ok('name is shown as text, never as HTML', !$('.case-tab img') && !$('.case-tabs b') && window.__pwn === undefined && tabText()[0].includes('<b>bold</b>'), tabText()[0]);
    await ask($('[data-rename-case]'), 'Kitchen');

    // --- shelf labels
    ok('shelf dialog opens', await ask($('[data-shelf-label="1"]'), 'Fantasy'));
    ok('label shows on that shelf only', labels()[1] === 'Fantasy' && /label/i.test(labels()[0]) && /label/i.test(labels()[2]), labels().join('|'));
    ok('label is saved in the bookcase', JSON.stringify(kase().shelves) === '["","Fantasy",""]', JSON.stringify(kase().shelves));
    await ask($('[data-shelf-label="0"]'), 'Fiction & more');
    ok('labels are independent', JSON.stringify(kase().shelves) === '["Fiction & more","Fantasy",""]', JSON.stringify(kase().shelves));
    ok('labels are text, not HTML', labels()[0] === 'Fiction & more', labels()[0]);
    await ask($('[data-shelf-label="2"]'), '<i>x</i>'); ok('html in a label stays text', !$('.shelf-label i') && labels()[2] === '<i>x</i>', labels()[2]);

    $('[data-shelf-label="1"]').click(); await sleep(200);
    ok('shelf dialog is prefilled with the current label', dlg().querySelector('input').value === 'Fantasy');
    dlg().querySelector('input').value = ''; dlg().querySelector('[data-act="ok"]').click(); await sleep(300);
    ok('an empty label clears it', JSON.stringify(kase().shelves)[0] === '[' && kase().shelves[1] === '' && /label/i.test(labels()[1]), JSON.stringify(kase().shelves));

    // --- bookcases are separate; a new bookcase starts blank
    $('.case-tab[data-case="k2"]').click(); await sleep(200);
    ok('the other bookcase has its own blank labels', labels().every(l => /label/i.test(l)), labels().join('|'));
    ok('rename button follows the active bookcase', $('[data-rename-case]').previousElementSibling?.dataset.case === 'k2');
    $('[data-add-case]').click(); await sleep(250);
    ok('a new bookcase has a default name and blank labels', /Bookcase 3/.test(tabText().join('|')) && labels().every(l => /label/i.test(l)), tabText().join('|'));

    // --- the books are not disturbed
    ok('book positions unchanged by naming', getState().books.every((b, i) => b.shelf.case === 'k1' && b.shelf.row === 0 && b.shelf.slot === i), JSON.stringify(getState().books.map(b => b.shelf)));
  } catch (e) { res.push('ERROR ' + e.message); }
  return res.join('\n');
}
