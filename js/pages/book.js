import { getBook, getState, update, save, newChapterId } from '../storage.js';
import { ensureRoom } from '../shelf.js';
import { GENRES } from '../genre.js';

const MOVED_MSG = 'Moved to a free spot on the shelf';
import {
  esc, h, coverHtml, progress, ring, progressBar, starsHtml, starInput,
  toast, modal, confirmDialog, today, formatDate, pagesRead, STATUS,
} from '../ui.js';

const I = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  note: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  del: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  trophy: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg>',
};

export function render(root, params) {
  const book = getBook(params.id);
  if (!book) {
    root.innerHTML = `<div class="card empty"><h2>Book not found</h2>
      <p>This book isn't in your library (it may have been removed).</p>
      <a class="btn primary" href="#/">Back to Library</a></div>`;
    return;
  }

  const view = { editing: false, editRating: false, openNotes: new Set(), synopsisOpen: false };

  root.innerHTML = `
    <a class="back" href="#/">${I.back} Library</a>
    <div id="hero"></div>
    <section class="section">
      <div class="section-head" id="ch-head"></div>
      <div id="chapters"></div>
    </section>
    <section class="section" id="finish-wrap"></section>
    <div class="card danger-zone">
      <p>Remove this book and all its chapter notes from your library.</p>
      <button class="btn danger small" id="remove-book" type="button">Remove book</button>
    </div>`;

  const $hero = root.querySelector('#hero');
  const $head = root.querySelector('#ch-head');
  const $chapters = root.querySelector('#chapters');
  const $finish = root.querySelector('#finish-wrap');

  // ---- Shared rules ------------------------------------------------------------
  /** Keep status consistent after chapter changes. Returns a message or null. */
  function reconcile() {
    const p = progress(book);
    if (book.status === 'finished' && !p.all) {
      book.status = 'reading';
      book.finishedAt = null;
      const moved = reshelf();
      return 'Moved back to Reading (your rating is kept)' + (moved ? ' · ' + MOVED_MSG.toLowerCase() : '');
    }
    if (book.status === 'want' && p.read > 0) {
      book.status = 'reading';
      book.startedAt = book.startedAt || today();
      if (reshelf()) return MOVED_MSG;
    }
    return null;
  }

  /** A reading book is shown cover-out (2 slots wide): find it a free spot if its neighbour is in the way. */
  function reshelf() { return ensureRoom(getState(), book); }

  function commit({ redraw = ['hero', 'chapters', 'finish'], wasAll = null } = {}) {
    const msg = reconcile();
    save();
    if (redraw.includes('hero')) drawHero();
    if (redraw.includes('chapters')) drawChapters();
    if (redraw.includes('finish')) drawFinish();
    if (msg) toast(msg);
    const nowAll = progress(book).all;
    if (wasAll === false && nowAll && book.status !== 'finished') {
      toast('All chapters read! Rate the book to finish it.', { type: 'success' });
      setTimeout(() => $finish.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
    }
  }

  // ---- Hero --------------------------------------------------------------------------
  function drawHero() {
    const p = progress(book);
    const pr = pagesRead(book);
    const dates = [
      book.startedAt ? `Started <b>${formatDate(book.startedAt)}</b>` : null,
      book.finishedAt ? `Finished <b>${formatDate(book.finishedAt)}</b>` : null,
    ].filter(Boolean).join(' · ');
    const long = (book.synopsis || '').length > 360;

    $hero.innerHTML = `
      <div class="card hero">
        ${coverHtml(book, 'L', 'lg')}
        <div>
          <h1>${esc(book.title)}</h1>
          <div class="authors">${esc(book.authors.join(', ') || 'Unknown author')}</div>
          <div class="meta-row">
            <span><b>${book.pages || '—'}</b> pages <button class="link-btn" id="edit-pages" type="button">edit</button></span>
            <span><label for="genre">Genre</label> <select class="select genre-select" id="genre"><option value="">Not set</option>${GENRES.map(g => `<option ${book.genre === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></span>
            ${book.year ? `<span>First published <b>${book.year}</b></span>` : ''}
            ${dates ? `<span>${dates}</span>` : ''}
          </div>
          <div class="status-seg" role="group" aria-label="Reading status">
            ${['want', 'reading', 'finished'].map(s => `
              <button type="button" data-status="${s}" class="${book.status === s ? 'active' : ''}"
                ${s === 'finished' && !p.all ? 'disabled title="Read all chapters to finish this book"' : ''}>${STATUS[s]}</button>`).join('')}
          </div>
          <div class="hero-progress">
            ${ring(p.pct, 92, 9, `<b>${p.pct}%</b>`)}
            <div class="txt">
              <b>${p.read} of ${p.total} chapters read</b>
              <span>${book.pages ? `≈ ${pr} of ${book.pages} pages` : 'Add the page count to track pages'}</span>
            </div>
          </div>
          ${book.synopsis
            ? `<p class="synopsis ${long && !view.synopsisOpen ? 'clamped' : ''}">${esc(book.synopsis)}</p>
               ${long ? `<button class="link-btn" id="toggle-syn" type="button" style="margin-top:6px">${view.synopsisOpen ? 'Show less' : 'Read more'}</button>` : ''}`
            : '<p class="synopsis muted">No synopsis available.</p>'}
        </div>
      </div>`;

    $hero.querySelector('#toggle-syn')?.addEventListener('click', () => { view.synopsisOpen = !view.synopsisOpen; drawHero(); });
    $hero.querySelector('#edit-pages').addEventListener('click', editPages);
    $hero.querySelector('#genre').addEventListener('change', e => { book.genre = e.target.value || null; save(); toast(book.genre ? `Genre: ${book.genre}` : 'Genre cleared'); });
    $hero.querySelector('.status-seg').addEventListener('click', e => {
      const b = e.target.closest('[data-status]');
      if (!b || b.disabled) return;
      setStatus(b.dataset.status);
    });
  }

  function setStatus(s) {
    if (s === book.status) return;
    if (s === 'finished') {
      $finish.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (book.rating == null) { toast('Pick a rating below to finish the book'); return; }
      book.status = 'finished';
      book.finishedAt = book.finishedAt || today();
    } else {
      book.status = s;
      if (s === 'reading') book.startedAt = book.startedAt || today();
      book.finishedAt = null;
    }
    const moved = s === 'reading' && reshelf();
    save();
    drawHero(); drawFinish();
    toast(`Marked as ${STATUS[book.status]}` + (moved ? ' · ' + MOVED_MSG.toLowerCase() : ''));
  }

  async function editPages() {
    const val = await modal({
      title: 'Page count',
      body: `<p>How many pages does your copy have?</p><input class="input" id="pages-in" type="number" min="1" max="20000" value="${book.pages || ''}">`,
      confirmText: 'Save',
      onOpen: (dlg) => { dlg._value = () => Number(dlg.querySelector('#pages-in').value); },
    });
    if (val === false) return;
    if (!Number.isFinite(val) || val < 0) return;
    book.pages = Math.round(val);
    save(); drawHero();
    toast('Page count updated');
  }

  // ---- Chapters ------------------------------------------------------------------------
  function drawHead() {
    const p = progress(book);
    $head.innerHTML = `
      <div><h2>Chapters</h2>
        ${p.total ? `<div class="muted" style="font-size:.88rem">${p.read} of ${p.total} read${book.chaptersSource === 'openlibrary' ? ' · from Open Library' : ''}</div>` : ''}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${view.editing
          ? `<button class="btn primary small" id="done-edit" type="button">Done</button>`
          : (p.total ? `<button class="btn ghost small" id="start-edit" type="button">${I.edit} Edit chapters</button>` : '')}
      </div>`;
    $head.querySelector('#start-edit')?.addEventListener('click', () => { view.editing = true; drawChapters(); });
    $head.querySelector('#done-edit')?.addEventListener('click', () => { view.editing = false; drawChapters(); drawHero(); drawFinish(); });
  }

  function drawChapters() {
    drawHead();
    if (view.editing) return drawEditor();
    if (!book.chapters.length) return drawNoChapters();

    $chapters.innerHTML = `
      <div class="card chapters">
        ${book.chapters.map((c, i) => chapterRow(c, i)).join('')}
      </div>`;
  }

  function chapterRow(c, i) {
    const open = view.openNotes.has(c.id);
    return `<div class="chapter ${c.read ? 'read' : ''} ${open ? 'open' : ''} lvl-${c.level || 0}" data-id="${c.id}">
      <button type="button" class="check" data-act="toggle" aria-label="${c.read ? 'Mark as unread' : 'Mark as read'}" aria-pressed="${c.read}">${I.check}</button>
      <div class="ch-title"><span class="num">${i + 1}</span>${esc(c.title)}</div>
      <button type="button" class="note-btn ${c.note ? 'has' : ''}" data-act="note" aria-label="Notes" aria-expanded="${open}" title="${c.note ? 'Edit note' : 'Add a note'}">${I.note}</button>
      <div class="note-area"><textarea class="textarea" data-act="note-text" placeholder="Your thoughts on this chapter…" aria-label="Note for ${esc(c.title)}">${esc(c.note)}</textarea></div>
    </div>`;
  }

  // Event delegation for chapter rows (attached once).
  $chapters.addEventListener('click', e => {
    if (view.editing) return;
    const row = e.target.closest('.chapter');
    if (!row) return;
    const ch = book.chapters.find(c => c.id === row.dataset.id);
    if (!ch) return;
    const wasAll = progress(book).all;

    if (e.target.closest('[data-act="toggle"]')) {
      ch.read = !ch.read;
      commit({ wasAll });
      focusRow(ch.id, '[data-act="toggle"]');
    } else if (e.target.closest('[data-act="note"]')) {
      if (view.openNotes.has(ch.id)) view.openNotes.delete(ch.id); else view.openNotes.add(ch.id);
      row.classList.toggle('open');
      const btn = row.querySelector('[data-act="note"]');
      btn.setAttribute('aria-expanded', String(row.classList.contains('open')));
      if (row.classList.contains('open')) row.querySelector('textarea').focus();
    }
  });
  $chapters.addEventListener('input', e => {
    if (!e.target.matches('[data-act="note-text"]')) return;
    const row = e.target.closest('.chapter');
    const ch = book.chapters.find(c => c.id === row.dataset.id);
    if (!ch) return;
    ch.note = e.target.value;
    row.querySelector('.note-btn').classList.toggle('has', !!ch.note.trim());
    save();
  });

  function focusRow(id, sel) {
    const el = $chapters.querySelector(`.chapter[data-id="${id}"] ${sel}`);
    if (el) el.focus({ preventScroll: true });
  }

  // ---- No chapters ----------------------------------------------------------------------
  function drawNoChapters() {
    $chapters.innerHTML = `
      <div class="card nochap">
        <h3>Open Library doesn't have the chapters for this book</h3>
        <p>No problem: set them up yourself. You can rename them anytime later.</p>
        <div class="nochap-options">
          <div class="option">
            <h3>Quick generate</h3>
            <p>Creates “Chapter 1”, “Chapter 2”… up to the number you choose.</p>
            <div class="inline">
              <input class="input" id="gen-n" type="number" min="1" max="500" placeholder="How many chapters?">
              <button class="btn primary" id="gen-btn" type="button">Create</button>
            </div>
          </div>
          <div class="option">
            <h3>Type or paste a list</h3>
            <p>One chapter per line, e.g. copied from the book's contents page.</p>
            <textarea class="textarea" id="paste-in" placeholder="Prologue&#10;The Beginning&#10;A New Friend"></textarea>
            <button class="btn primary" id="paste-btn" type="button">Add chapters</button>
          </div>
        </div>
        <p style="margin:18px auto 0"><button class="link-btn" id="manual-btn" type="button">Or add them one by one →</button></p>
      </div>`;

    const genIn = $chapters.querySelector('#gen-n');
    const gen = () => {
      const n = Math.floor(Number(genIn.value));
      if (!n || n < 1 || n > 500) { toast('Enter a number between 1 and 500', { type: 'warn' }); genIn.focus(); return; }
      setChapters(Array.from({ length: n }, (_, i) => `Chapter ${i + 1}`), 'generated');
      toast(`Created ${n} chapters`, { type: 'success' });
    };
    $chapters.querySelector('#gen-btn').addEventListener('click', gen);
    genIn.addEventListener('keydown', e => { if (e.key === 'Enter') gen(); });
    $chapters.querySelector('#paste-btn').addEventListener('click', () => {
      const lines = parseLines($chapters.querySelector('#paste-in').value);
      if (!lines.length) { toast('Type at least one chapter name', { type: 'warn' }); return; }
      setChapters(lines, 'manual');
      toast(`Added ${lines.length} chapters`, { type: 'success' });
    });
    $chapters.querySelector('#manual-btn').addEventListener('click', () => { view.editing = true; drawChapters(); });
  }

  function setChapters(titles, source) {
    book.chapters = titles.map(t => ({ id: newChapterId(), title: t, level: 0, read: false, note: '' }));
    book.chaptersSource = source;
    commit();
  }

  // ---- Chapter editor ---------------------------------------------------------------------
  function drawEditor() {
    const n = book.chapters.length;
    $chapters.innerHTML = `
      <div class="card chapters">
        ${n ? book.chapters.map((c, i) => `
          <div class="edit-row" data-id="${c.id}">
            <span class="num">${i + 1}</span>
            <input class="input" data-act="rename" value="${esc(c.title)}" aria-label="Chapter ${i + 1} name">
            <div class="ops">
              <button type="button" class="op" data-act="up" ${i === 0 ? 'disabled' : ''} aria-label="Move up">${I.up}</button>
              <button type="button" class="op" data-act="down" ${i === n - 1 ? 'disabled' : ''} aria-label="Move down">${I.down}</button>
              <button type="button" class="op del" data-act="delete" aria-label="Delete chapter">${I.del}</button>
            </div>
          </div>`).join('') : '<div class="hint">No chapters yet. Add your first one below.</div>'}
        <div class="add-row">
          <input class="input" id="new-ch" placeholder="New chapter name… (press Enter)" aria-label="New chapter name">
          <button class="btn primary" id="add-ch" type="button">${I.plus} Add</button>
          <button class="btn ghost" id="paste-more" type="button">${I.list} Paste list</button>
          <button class="btn ghost" id="gen-more" type="button">Generate…</button>
        </div>
      </div>`;

    const newIn = $chapters.querySelector('#new-ch');
    const addOne = () => {
      const t = newIn.value.trim();
      if (!t) { newIn.focus(); return; }
      book.chapters.push({ id: newChapterId(), title: t, level: 0, read: false, note: '' });
      if (book.chaptersSource === 'openlibrary' || book.chaptersSource === 'generated') book.chaptersSource = 'manual';
      commit({ redraw: ['hero', 'chapters', 'finish'] });
      const again = $chapters.querySelector('#new-ch');
      again && again.focus();
    };
    $chapters.querySelector('#add-ch').addEventListener('click', addOne);
    newIn.addEventListener('keydown', e => { if (e.key === 'Enter') addOne(); });
    $chapters.querySelector('#paste-more').addEventListener('click', pasteList);
    $chapters.querySelector('#gen-more').addEventListener('click', generateMore);
  }

  $chapters.addEventListener('change', e => {
    if (!view.editing || !e.target.matches('[data-act="rename"]')) return;
    const id = e.target.closest('.edit-row').dataset.id;
    const ch = book.chapters.find(c => c.id === id);
    const t = e.target.value.trim();
    if (!ch) return;
    if (!t) { e.target.value = ch.title; return; }
    ch.title = t;
    save();
  });
  $chapters.addEventListener('click', async e => {
    if (!view.editing) return;
    const btn = e.target.closest('.op');
    if (!btn) return;
    const id = btn.closest('.edit-row').dataset.id;
    const idx = book.chapters.findIndex(c => c.id === id);
    if (idx < 0) return;
    const act = btn.dataset.act;
    if (act === 'up' && idx > 0) {
      [book.chapters[idx - 1], book.chapters[idx]] = [book.chapters[idx], book.chapters[idx - 1]];
      save(); drawEditor();
      $chapters.querySelector(`.edit-row[data-id="${id}"] [data-act="up"]`)?.focus();
    } else if (act === 'down' && idx < book.chapters.length - 1) {
      [book.chapters[idx + 1], book.chapters[idx]] = [book.chapters[idx], book.chapters[idx + 1]];
      save(); drawEditor();
      $chapters.querySelector(`.edit-row[data-id="${id}"] [data-act="down"]`)?.focus();
    } else if (act === 'delete') {
      const ch = book.chapters[idx];
      if (ch.note || ch.read) {
        const ok = await confirmDialog('Delete chapter?', `“${ch.title}” has a note or read mark. These will be lost.`, { confirmText: 'Delete', danger: true });
        if (!ok) return;
      }
      book.chapters.splice(idx, 1);
      commit({ redraw: ['hero', 'chapters', 'finish'] });
    }
  });

  async function pasteList() {
    const res = await modal({
      title: 'Paste chapter list',
      body: `<p>One chapter per line.</p>
        <textarea class="textarea" id="paste-modal" placeholder="Chapter name&#10;Chapter name"></textarea>
        <label style="display:flex;gap:8px;align-items:center;margin-top:12px;font-size:.9rem;cursor:pointer">
          <input type="checkbox" id="replace-all"> Replace all current chapters (notes and read marks will be lost)</label>`,
      confirmText: 'Add chapters',
      onOpen: dlg => {
        dlg._value = () => ({ lines: parseLines(dlg.querySelector('#paste-modal').value), replace: dlg.querySelector('#replace-all').checked });
      },
    });
    if (!res || !res.lines.length) return;
    const items = res.lines.map(t => ({ id: newChapterId(), title: t, level: 0, read: false, note: '' }));
    book.chapters = res.replace ? items : book.chapters.concat(items);
    book.chaptersSource = 'manual';
    commit({ redraw: ['hero', 'chapters', 'finish'] });
    toast(`${res.replace ? 'Replaced with' : 'Added'} ${items.length} chapters`, { type: 'success' });
  }

  async function generateMore() {
    const start = book.chapters.length + 1;
    const n = await modal({
      title: 'Generate chapters',
      body: `<p>Adds numbered chapters starting from Chapter ${start}.</p><input class="input" id="gen-modal" type="number" min="1" max="500" placeholder="How many?">`,
      confirmText: 'Generate',
      onOpen: dlg => { dlg._value = () => Math.floor(Number(dlg.querySelector('#gen-modal').value)); },
    });
    if (!n || n < 1 || n > 500) return;
    for (let i = 0; i < n; i++) {
      book.chapters.push({ id: newChapterId(), title: `Chapter ${start + i}`, level: 0, read: false, note: '' });
    }
    commit({ redraw: ['hero', 'chapters', 'finish'] });
    toast(`Added ${n} chapters`, { type: 'success' });
  }

  // ---- Finish & rate ------------------------------------------------------------------------
  function drawFinish() {
    const p = progress(book);

    if (!p.all) {
      $finish.innerHTML = `
        <div class="card finish locked">
          <div class="lock-ic">${I.lock}</div>
          <h3>Rate this book</h3>
          <p>${p.total
            ? `Read all chapters to unlock your book rating. <b>${p.read} of ${p.total}</b> done.`
            : 'Add chapters first, then read them all to unlock your book rating.'}</p>
          ${p.total ? progressBar(p.pct) : ''}
        </div>`;
      return;
    }

    if (book.status === 'finished' && book.rating != null && !view.editRating) {
      $finish.innerHTML = `
        <div class="card finish unlocked">
          <div class="finish-badge">${I.trophy} Finished ${book.finishedAt ? formatDate(book.finishedAt) : ''}</div>
          <div class="finished-view">
            <div>
              ${starsHtml(book.rating, 'big-stars')}
              <span class="rating-value">${book.rating} / 5</span>
            </div>
            ${book.review ? `<p class="review">“${esc(book.review)}”</p>` : '<p class="review muted" style="font-style:normal">No review written.</p>'}
          </div>
          <div class="finish-actions"><button class="btn ghost small" id="edit-rating" type="button">${I.edit} Edit rating</button></div>
        </div>`;
      // Larger read-only stars
      $finish.querySelectorAll('.big-stars .star').forEach(s => s.classList.add('big'));
      $finish.querySelector('#edit-rating').addEventListener('click', () => { view.editRating = true; drawFinish(); });
      return;
    }

    // Unlocked form (first time, or editing)
    let rating = book.rating;
    const isEdit = book.status === 'finished';
    $finish.innerHTML = `
      <div class="card finish unlocked">
        <h2>${isEdit ? 'Edit your rating' : 'You read every chapter! 🎉'}</h2>
        <p class="muted" style="margin:6px 0 0">${isEdit ? 'Update your rating, review or finish date.' : 'Rate the book to mark it as finished.'}</p>
        <div class="finish-grid">
          <div>
            <label class="field">Your rating</label>
            <div style="display:flex;align-items:center"><span id="star-slot"></span><span class="rating-value" id="rating-val">${rating ? rating + ' / 5' : ''}</span></div>
            <label class="field" for="fin-date" style="margin-top:18px">Finished on</label>
            <input class="input" id="fin-date" type="date" value="${book.finishedAt || today()}" max="${today()}" style="max-width:200px">
          </div>
          <div>
            <label class="field" for="review">Review <span class="muted" style="font-weight:400">(optional)</span></label>
            <textarea class="textarea" id="review" rows="5" placeholder="What did you think of the book?">${esc(book.review)}</textarea>
          </div>
        </div>
        <div class="finish-actions">
          ${isEdit ? '<button class="btn ghost" id="cancel-rating" type="button">Cancel</button>' : ''}
          <button class="btn primary" id="finish-btn" type="button" ${rating ? '' : 'disabled'}>${isEdit ? 'Save changes' : (rating ? 'Finish book' : 'Pick a rating to finish')}</button>
        </div>
      </div>`;

    const btn = $finish.querySelector('#finish-btn');
    const val = $finish.querySelector('#rating-val');
    const stars = starInput(rating, v => {
      rating = v;
      val.textContent = v ? `${v} / 5` : '';
      btn.disabled = !v;
      if (!isEdit) btn.textContent = v ? 'Finish book' : 'Pick a rating to finish';
    });
    $finish.querySelector('#star-slot').appendChild(stars);
    $finish.querySelector('#cancel-rating')?.addEventListener('click', () => { view.editRating = false; drawFinish(); });
    btn.addEventListener('click', () => {
      if (!rating) return;
      const first = book.status !== 'finished';
      book.rating = rating;
      book.review = $finish.querySelector('#review').value.trim();
      book.finishedAt = $finish.querySelector('#fin-date').value || today();
      book.status = 'finished';
      view.editRating = false;
      save();
      drawHero(); drawFinish();
      toast(first ? `Finished “${book.title}” · ${rating}/5 ⭐` : 'Rating updated', { type: 'success' });
    });
  }

  // ---- Remove -------------------------------------------------------------------------------
  root.querySelector('#remove-book').addEventListener('click', async () => {
    const ok = await confirmDialog('Remove this book?', `“${book.title}” and all its chapter notes will be removed. This can't be undone.`, { confirmText: 'Remove', danger: true });
    if (!ok) return;
    update(s => { s.books = s.books.filter(b => b.id !== book.id); });
    toast(`Removed “${book.title}”`);
    location.hash = '#/';
  });

  drawHero();
  drawChapters();
  drawFinish();

  if (params.ch) {
    setTimeout(() => {
      const row = $chapters.querySelector(`.chapter[data-id="${CSS.escape(params.ch)}"]`);
      if (row) {
        row.scrollIntoView({ behavior: 'smooth', block: 'center' });
        row.classList.add('flash');
      }
    }, 120);
  }
}

function parseLines(text) {
  return String(text || '').split(/\r?\n/).map(s => s.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean).slice(0, 500);
}
