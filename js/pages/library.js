import { getState, update, save } from '../storage.js';
import { esc, coverHtml, progress, confirmDialog, modal, toast, STATUS } from '../ui.js';
import { ROWS, SLOTS, CASE_CAPACITY, NAME_MAX, usedSlots, bookWidth, addCase, canPlace, moveBook, placeNew, cleanName, shelfNames, renameCase, nameShelf } from '../shelf.js';
import { spineColorFor, textColorFor, ensureSpineColors } from '../spine.js';

// Remembered while moving between pages.
const ui = { q: '', caseId: null };

// Must match the CSS: the 14px side padding of a shelf row. A slot is (row width - 2 x padding) / SLOTS wide.
const ROW_PAD = 14;
const DRAG_PX = 6;        // movement under this is a click, not a drag
const TAB_HOVER_MS = 400; // hold a book over a tab this long to switch bookcase

const ICON_SEARCH = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
const ICON_PLUS = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
const ICON_EDIT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/></svg>';
const ICON_BIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>';

// Decoration shelf: a reader, a lamp and a mug (palette colours only).
const DECO = `
  <svg class="deco-item" width="64" height="84" viewBox="0 0 64 86" aria-hidden="true"><rect x="6" y="74" width="52" height="10" rx="2" fill="#3E241D"/><path d="M10 74 V52 Q10 44 18 44 H46 Q54 44 54 52 V74Z" fill="#52302A"/><circle cx="32" cy="22" r="9" fill="#E8C9A8"/><path d="M23 20 Q32 6 41 20 Q32 14 23 20Z" fill="#1A1416"/><path d="M19 48 Q32 36 45 48 L48 72 H16Z" fill="#7A1F2B"/><rect x="24" y="52" width="16" height="12" rx="1" fill="#F3EBDD" stroke="#1A1416" stroke-width="1"/><line x1="32" y1="52" x2="32" y2="64" stroke="#1A1416" stroke-width="1"/></svg>
  <svg class="deco-item" width="40" height="84" viewBox="0 0 40 86" style="margin-left:18px" aria-hidden="true"><path d="M8 28 L32 28 L27 8 L13 8Z" fill="#F3EBDD"/><rect x="18" y="28" width="4" height="46" fill="#1A1416"/><ellipse cx="20" cy="78" rx="14" ry="5" fill="#1A1416"/></svg>
  <svg class="deco-item" width="34" height="34" viewBox="0 0 34 34" style="margin-left:26px" aria-hidden="true"><rect x="4" y="10" width="20" height="20" rx="3" fill="#7A1F2B"/><path d="M24 14 h5 a5 5 0 0 1 0 10 h-5" fill="none" stroke="#7A1F2B" stroke-width="3"/></svg>`;

export function render(root) {
  const state = getState();
  let alive = true;

  const cases = () => state.settings.cases;
  const activeCase = () => {
    if (!cases().some(c => c.id === ui.caseId)) ui.caseId = cases()[0].id;
    return ui.caseId;
  };
  const q = () => ui.q.trim().toLowerCase();
  const matches = (b) => !q() || b.title.toLowerCase().includes(q()) || b.authors.join(' ').toLowerCase().includes(q());

  root.innerHTML = `
    <div id="lib-top"></div>

    <div class="toolbar">
      <div class="search-wrap">${ICON_SEARCH}
        <input class="input" id="lib-search" type="search" placeholder="Search your library by title or author…" value="${esc(ui.q)}" aria-label="Search your library">
      </div>
    </div>

    <div class="bookcase-wrap"><div class="case-area">
      <div class="case-tabs" id="case-tabs" role="tablist" aria-label="Bookcases"></div>
      <div id="case-slot"></div>
    </div></div>`;

  const $top = root.querySelector('#lib-top');
  const $tabs = root.querySelector('#case-tabs');
  const $slot = root.querySelector('#case-slot');

  // ---- Header and empty message (redrawn when a book is deleted) ------------
  function drawTop() {
    const finished = state.books.filter(b => b.status === 'finished').length;
    $top.innerHTML = `
      <div class="page-head">
        <div>
          <h1>My Library</h1>
          <p>${state.books.length} book${state.books.length === 1 ? '' : 's'} · ${finished} finished</p>
        </div>
        <a class="btn primary" href="#/add">${ICON_PLUS} Add Book</a>
      </div>

      ${state.books.length ? '' : `
        <div class="card empty">
          <h2>Your bookcase is empty</h2>
          <p>Search Open Library for a book you're reading, then tick off chapters and keep notes as you read.</p>
          <a class="btn primary" href="#/add">${ICON_PLUS} Add your first book</a>
        </div>`}`;
  }

  // ---- Tabs ------------------------------------------------------------------------------
  function drawTabs() {
    const active = activeCase();
    $tabs.innerHTML = cases().map(c => {
      const used = usedSlots(state, c.id);
      const hits = q() ? state.books.filter(b => b.shelf && b.shelf.case === c.id && matches(b)).length : 0;
      return `<button type="button" class="case-tab ${c.id === active ? 'active' : ''}" role="tab" aria-selected="${c.id === active}" data-case="${esc(c.id)}">
        ${esc(c.name)}
        ${used >= CASE_CAPACITY ? '<small class="full">Full</small>' : `<small>${used}/${CASE_CAPACITY}</small>`}
        ${q() ? `<small class="match" title="Books matching your search">${hits} found</small>` : ''}
      </button>${c.id === active ? `<button type="button" class="case-edit" data-rename-case title="Rename this bookcase" aria-label="Rename this bookcase">${ICON_EDIT}</button>` : ''}`;
    }).join('') + `<button type="button" class="case-tab add" data-add-case>+ New bookcase</button>`;
  }

  $tabs.addEventListener('click', e => {
    if (e.target.closest('[data-rename-case]')) { renameActiveCase(); return; }
    if (e.target.closest('[data-add-case]')) {
      update(s => { ui.caseId = addCase(s).id; });
      redraw();
      return;
    }
    const t = e.target.closest('.case-tab[data-case]');
    if (t) { ui.caseId = t.dataset.case; redraw(); }
  });

  // ---- The bookcase ----------------------------------------------------------------------
  // dragId: while that book is held, its own slots count as free so they can be drop targets too.
  function drawCase(dragId = null) {
    const caseId = activeCase();
    const here = state.books.filter(b => b.shelf && b.shelf.case === caseId);
    let rows = '';
    const names = shelfNames(cases().find(c => c.id === caseId));
    for (let r = 0; r < ROWS; r++) {
      const inRow = here.filter(b => b.shelf.row === r).sort((a, b) => a.shelf.slot - b.shelf.slot); // left to right
      const taken = new Set();
      inRow.filter(b => b.id !== dragId).forEach(b => { for (let i = 0; i < bookWidth(b); i++) taken.add(b.shelf.slot + i); });
      let hints = '';
      for (let s = 0; s < SLOTS; s++) if (!taken.has(s)) hints += `<i class="slot-hint" style="grid-column:${s + 1}" data-slot="${s}"></i>`;
      rows += `<div class="shelf-row" data-row="${r}">${hints}${inRow.map(bookHtml).join('')}</div>
        <div class="plank"><button type="button" class="shelf-label${names[r] ? '' : ' empty'}" data-shelf-label="${r}" title="Name this shelf, e.g. a category" aria-label="${names[r] ? `Shelf ${r + 1}: ${esc(names[r])}. Rename` : `Name shelf ${r + 1}`}">${names[r] ? esc(names[r]) : '+ Label'}</button></div>`;
    }
    $slot.innerHTML = `
      <div class="bookcase" data-case="${esc(caseId)}">
        <div class="deco-row">${DECO}</div><div class="plank"></div>
        ${rows}
        <div class="case-base"><span class="bin-label">Drop here to delete</span><div class="bin" aria-label="Bin: drop a book here to delete it">${ICON_BIN}</div></div>
      </div>`;
  }

  function bookHtml(b) {
    const tip = bookTip(b);
    const col = `grid-column:${b.shelf.slot + 1} / span ${bookWidth(b)}`;
    const dim = matches(b) ? '' : ' dim';
    if (b.status === 'reading') {
      return `<a class="book face${dim}" href="#/book/${encodeURIComponent(b.id)}" data-id="${esc(b.id)}" style="${col}" title="${esc(tip)}">
        <div class="face-cover">${coverHtml(b, 'M')}</div>
      </a>`;
    }
    const bg = spineColorFor(b);
    return `<a class="book spine${dim}" href="#/book/${encodeURIComponent(b.id)}" data-id="${esc(b.id)}"
      style="${col};--c:${bg};--t:${textColorFor(bg)};--w:${spineWidth(b)}%;--h:${spineHeight(b)}px" title="${esc(tip)}"><span>${esc(b.title)}</span></a>`;
  }

  function redraw() { drawTop(); drawTabs(); drawCase(); }

  // ---- Search ------------------------------------------------------------------------------
  root.querySelector('#lib-search').addEventListener('input', e => { ui.q = e.target.value; drawTabs(); drawCase(); });

  // ---- Names: the bookcase and each shelf (a category) -------------------------------------------
  /** Asks for a name in a dialog. Resolves to the typed text, or null if cancelled. */
  async function askName({ title, label, value, required }) {
    const v = await modal({
      title, confirmText: 'Save',
      body: `<label for="name-in" class="muted" style="display:block;margin-bottom:6px">${esc(label)}</label><input class="input" id="name-in" maxlength="${NAME_MAX}" autocomplete="off" value="${esc(value)}">`,
      onOpen: (dlg) => {
        const input = dlg.querySelector('#name-in');
        setTimeout(() => input.select(), 40);
        dlg._value = () => input.value;
        if (required) dlg._validate = () => { const good = !!cleanName(input.value); input.classList.toggle('invalid', !good); if (!good) input.focus(); return good; };
      },
    });
    return v === false ? null : v;
  }

  async function renameActiveCase() {
    const id = activeCase();
    const name = await askName({ title: 'Rename bookcase', label: 'Bookcase name', value: cases().find(c => c.id === id)?.name || '', required: true });
    if (name === null || !alive) return;
    update(s => { renameCase(s, id, name); });
    drawTabs();
  }

  async function labelShelf(row) {
    const id = activeCase();
    const name = await askName({ title: 'Name this shelf', label: `Shelf ${row + 1} (a category, e.g. Fantasy). Leave empty to remove the label.`, value: shelfNames(cases().find(c => c.id === id))[row], required: false });
    if (name === null || !alive) return;
    update(s => { nameShelf(s, id, row, name); });
    drawCase();
  }

  $slot.addEventListener('click', e => {
    const b = e.target.closest('[data-shelf-label]');
    if (b && !suppressClick) labelShelf(Number(b.dataset.shelfLabel));
  });

  // ---- Dragging a book (pointer events: mouse and touch) ------------------------------------
  let drag = null;            // { book, id, pointerId, x0, y0, started, homeCase, grab, ghost, target }
  let suppressClick = false;  // a drag must not also open the book
  let hoverTab = null;
  let hoverTimer = null;

  $slot.addEventListener('dragstart', e => e.preventDefault());
  $slot.addEventListener('click', e => { if (suppressClick) { e.preventDefault(); e.stopPropagation(); } }, true);

  $slot.addEventListener('pointerdown', e => {
    const a = e.target.closest('a.book');
    if (!a || drag || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const book = state.books.find(b => b.id === a.dataset.id);
    if (!book) return;
    drag = { book, id: book.id, pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, started: false, homeCase: activeCase(), grab: null, ghost: null, target: null };
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onCancel);
    document.addEventListener('keydown', onKey);
  });

  function startDrag() {
    const el = $slot.querySelector(`.book[data-id="${CSS.escape(drag.id)}"]`);
    if (!el) return endDrag();
    const r = el.getBoundingClientRect();
    drag.grab = { x: drag.x0 - r.left, y: drag.y0 - r.top };
    drag.w = r.width;
    const g = el.cloneNode(true);
    g.removeAttribute('href'); g.removeAttribute('title'); g.classList.remove('dim'); g.classList.add('drag-ghost');
    g.style.width = `${r.width}px`; g.style.height = `${r.height}px`; g.style.left = `${r.left}px`; g.style.top = `${r.top}px`;
    document.body.appendChild(g);
    drag.ghost = g;
    drag.started = true;
    try { document.body.setPointerCapture(drag.pointerId); } catch { /* synthetic pointers can't be captured */ }
    drawCase(drag.id);
    markDragging();
  }

  function markDragging() {
    $slot.querySelector('.bookcase')?.classList.add('dragging');
    $slot.querySelector(`.book[data-id="${CSS.escape(drag.id)}"]`)?.classList.add('lifted');
  }

  function clearMarks() {
    root.querySelectorAll('.slot-hint.ok').forEach(h => h.classList.remove('ok'));
    root.querySelector('.bin')?.classList.remove('hot');
    root.querySelectorAll('.case-tab.drop-target').forEach(t => t.classList.remove('drop-target'));
  }

  function scheduleTabSwitch(caseId) {
    if (!caseId || caseId === activeCase()) { clearTimeout(hoverTimer); hoverTab = null; return; }
    if (hoverTab === caseId) return;
    clearTimeout(hoverTimer);
    hoverTab = caseId;
    hoverTimer = setTimeout(() => {
      hoverTab = null;
      if (!drag) return;
      ui.caseId = caseId;
      drawTabs(); drawCase(drag.id); markDragging();
    }, TAB_HOVER_MS);
  }

  /** What is under the pointer: { kind: 'slot' | 'tab' | 'bin', ... } or null. Also paints the highlights. */
  function locate(x, y) {
    clearMarks();
    const under = document.elementFromPoint(x, y);
    if (under?.closest('.case-base')) { root.querySelector('.bin').classList.add('hot'); scheduleTabSwitch(null); return { kind: 'bin' }; }
    const tab = under?.closest('.case-tab[data-case]');
    if (tab) {
      scheduleTabSwitch(tab.dataset.case);
      if (tab.dataset.case === drag.book.shelf?.case) return null;
      tab.classList.add('drop-target');
      return { kind: 'tab', caseId: tab.dataset.case };
    }
    scheduleTabSwitch(null);
    const rowEl = [...$slot.querySelectorAll('.shelf-row')].find(r => { const b = r.getBoundingClientRect(); return y >= b.top && y <= b.bottom + (r.nextElementSibling?.offsetHeight || 0); });
    if (!rowEl) return null;
    const width = bookWidth(drag.book);
    const rowBox = rowEl.getBoundingClientRect();
    const slotPx = (rowBox.width - 2 * ROW_PAD) / SLOTS;
    const centre = x - drag.grab.x + drag.w / 2; // snap by the middle of the held book
    const slot = Math.max(0, Math.min(SLOTS - width, Math.round((centre - rowBox.left - ROW_PAD) / slotPx - width / 2)));
    const row = Number(rowEl.dataset.row);
    if (!canPlace(state, activeCase(), row, slot, width, drag.id)) return null;
    rowEl.querySelectorAll('.slot-hint').forEach(h => { const s = Number(h.dataset.slot); if (s >= slot && s < slot + width) h.classList.add('ok'); });
    return { kind: 'slot', caseId: activeCase(), row, slot };
  }

  function onMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (!drag.started) {
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < DRAG_PX) return;
      startDrag();
      if (!drag) return;
    }
    e.preventDefault();
    drag.ghost.style.left = `${e.clientX - drag.grab.x}px`;
    drag.ghost.style.top = `${e.clientY - drag.grab.y}px`;
    drag.target = locate(e.clientX, e.clientY);
  }

  function endDrag() {
    if (!drag) return null;
    const d = drag;
    drag = null;
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', onUp);
    document.removeEventListener('pointercancel', onCancel);
    document.removeEventListener('keydown', onKey);
    clearTimeout(hoverTimer); hoverTab = null;
    d.ghost?.remove();
    clearMarks();
    root.querySelector('.bookcase')?.classList.remove('dragging');
    root.querySelectorAll('.book.lifted').forEach(b => b.classList.remove('lifted'));
    try { document.body.releasePointerCapture(d.pointerId); } catch { /* not captured */ }
    return d;
  }

  async function finishDrag(cancelled) {
    const d = endDrag();
    if (!d || !d.started) return;
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 60);
    const t = cancelled ? null : d.target;

    if (t?.kind === 'slot') {
      update(s => { moveBook(s, d.book, t.caseId, t.row, t.slot); });
      ui.caseId = t.caseId;
    } else if (t?.kind === 'tab') {
      let moved = false;
      update(s => { moved = placeNew(s, d.book, t.caseId); });
      if (moved) ui.caseId = t.caseId;
      else {
        ui.caseId = d.homeCase;
        toast(`${cases().find(c => c.id === t.caseId)?.name || 'That bookcase'} is full`, { type: 'warn' });
      }
    } else if (t?.kind === 'bin') {
      ui.caseId = d.homeCase;
      redraw();
      const yes = await confirmDialog('Remove this book?', `“${d.book.title}” and all its chapter notes will be removed. This can't be undone.`, { confirmText: 'Remove', danger: true });
      if (yes && alive) {
        update(s => { s.books = s.books.filter(b => b.id !== d.id); });
        toast(`Removed “${d.book.title}”`);
      }
    } else {
      ui.caseId = d.homeCase; // dropped nowhere (or Esc): the book stays where it was
    }
    if (alive) redraw();
  }

  const onUp = (e) => { if (drag && e.pointerId === drag.pointerId) finishDrag(false); };
  const onCancel = (e) => { if (drag && e.pointerId === drag.pointerId) finishDrag(true); };
  const onKey = (e) => { if (e.key === 'Escape' && drag?.started) { e.preventDefault(); finishDrag(true); } };

  redraw();

  // Colour spines from their covers once, in the background, then keep the result.
  ensureSpineColors(state.books, () => { save(); if (alive && !drag) drawCase(); });

  return () => { alive = false; endDrag(); };
}

// ---- Helpers ------------------------------------------------------------------------------
const hash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
// Percent of one slot: thicker books get thicker spines.
const spineWidth = (b) => Math.max(58, Math.min(88, Math.round(52 + (b.pages || 300) / 25)));
const spineHeight = (b) => 98 + (hash(b.title) % 27);

function bookTip(b) {
  const status = b.status === 'reading' ? `Reading · ${progress(b).pct}%`
    : b.status === 'finished' ? `Finished${b.rating ? ` · ${b.rating} / 5 stars` : ''}` : STATUS[b.status];
  return `${b.title}\n${b.authors.join(', ') || 'Unknown author'}\n${status}`;
}
