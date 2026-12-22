import { getBook, update, newChapterId } from '../storage.js';
import { searchBooks, getBookDetails } from '../openlibrary.js';
import { esc, debounce, coverHtml, toast } from '../ui.js';
import { placeNew } from '../shelf.js';
import { readCoverColor } from '../spine.js';

const SEARCH_DEBOUNCE_MS = 300;
const ICON_SEARCH = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
const ICON_CHECK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

let lastQuery = '';
let lastResults = [];

export function render(root, params) {
  const startQ = params.q ?? lastQuery;
  root.innerHTML = `
    <div class="add-hero">
      <h1>Add a book</h1>
      <p>Search Open Library by title, author or ISBN. We'll fetch the cover, synopsis and chapters for you.</p>
      <div class="search-wrap big">${ICON_SEARCH}
        <input class="input" id="ol-search" type="search" placeholder="e.g. The Hobbit, Agatha Christie, 9780140449136" value="${esc(startQ)}" autocomplete="off" aria-label="Search Open Library">
      </div>
    </div>
    <div class="results" id="results"></div>`;

  const input = root.querySelector('#ol-search');
  const box = root.querySelector('#results');
  let controller = null;

  const showHint = (msg) => { box.innerHTML = `<div class="hint">${msg}</div>`; };
  const showSkeleton = () => {
    box.innerHTML = Array.from({ length: 4 }, () => `
      <div class="card result sk"><div class="cover skeleton" style="width:62px"></div>
        <div class="info"><div class="skeleton" style="height:16px;width:60%;margin-bottom:8px"></div>
        <div class="skeleton" style="height:12px;width:35%"></div></div></div>`).join('');
  };

  const drawResults = (results) => {
    if (!results.length) { showHint('No books found. Try a different title or check the spelling.'); return; }
    box.innerHTML = results.map(r => resultRow(r)).join('');
  };

  const run = async (q) => {
    q = q.trim();
    lastQuery = q;
    if (controller) controller.abort();
    if (q.length < 2) { lastResults = []; showHint('Start typing to search millions of books.'); return; }
    controller = new AbortController();
    showSkeleton();
    try {
      const results = await searchBooks(q, controller.signal);
      lastResults = results;
      drawResults(results);
    } catch (e) {
      if (e.name === 'AbortError') return;
      showHint('Couldn’t reach Open Library. Check your internet connection and try again.');
    }
  };
  const debounced = debounce(run, SEARCH_DEBOUNCE_MS);

  input.addEventListener('input', () => debounced(input.value));
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); run(input.value); } });

  box.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-add]');
    if (!btn) return;
    const r = lastResults.find(x => x.id === btn.dataset.add);
    if (!r) return;
    btn.classList.add('loading');
    btn.textContent = 'Adding…';
    try {
      const d = await getBookDetails(r);
      if (getBook(d.id)) { replaceWithInLibrary(btn, d.id); return; }
      update(s => {
        const book = {
          id: d.id, title: d.title, authors: d.authors, coverId: d.coverId, synopsis: d.synopsis,
          pages: d.pages, year: d.year, genre: d.genre, status: 'want', addedAt: new Date().toISOString(),
          startedAt: null, finishedAt: null, rating: null, review: '',
          chaptersSource: d.chapters.length ? 'openlibrary' : 'manual',
          chapters: d.chapters.map(c => ({ id: newChapterId(), title: c.title, level: c.level, read: false, note: '' })),
          shelf: null, spineColor: null,
        };
        placeNew(s, book); // first free gap on the shelves
        s.books.push(book);
      });
      // Spine colour from the cover, in the background (null = the Library falls back to a palette colour).
      readCoverColor(d.coverId).then(color => {
        if (color) update(s => { const b = s.books.find(x => x.id === d.id); if (b) b.spineColor = color; });
      });
      replaceWithInLibrary(btn, d.id);
      const chMsg = d.chapters.length ? `${d.chapters.length} chapters found` : 'no chapters found, you can add them';
      toast(`Added “${d.title}” · ${d.genre ? d.genre : 'genre not found'} · ${chMsg}`, { type: 'success', action: { label: 'Open', onClick: () => { location.hash = `#/book/${encodeURIComponent(d.id)}`; } } });
    } catch {
      btn.classList.remove('loading');
      btn.textContent = 'Add to Library';
      toast('Couldn’t load this book from Open Library. Please try again.', { type: 'warn' });
    }
  });

  if (startQ && startQ === lastQuery && lastResults.length && params.q === undefined) drawResults(lastResults);
  else if (startQ) run(startQ);
  else showHint('Start typing to search millions of books.');
  setTimeout(() => input.focus(), 50);

  return () => { if (controller) controller.abort(); };
}

function replaceWithInLibrary(btn, id) {
  const a = document.createElement('a');
  a.className = 'in-lib';
  a.href = `#/book/${encodeURIComponent(id)}`;
  a.innerHTML = `${ICON_CHECK} In Library`;
  btn.replaceWith(a);
}

function resultRow(r) {
  const inLib = !!getBook(r.id);
  const sub = [r.authors.slice(0, 2).join(', ') || 'Unknown author', r.year, r.pages ? `${r.pages} pages` : null].filter(Boolean).join(' · ');
  return `<div class="card result">
    ${coverHtml(r, 'M')}
    <div class="info">
      <div class="title">${esc(r.title)}</div>
      <div class="sub">${esc(sub)}</div>
    </div>
    <div class="actions">
      ${inLib
        ? `<a class="in-lib" href="#/book/${encodeURIComponent(r.id)}">${ICON_CHECK} In Library</a>`
        : `<button type="button" class="btn primary small" data-add="${esc(r.id)}">Add to Library</button>`}
    </div>
  </div>`;
}
