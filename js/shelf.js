// Bookcase layout rules. Pure functions on the journal state: no DOM, no storage.
// A book's position is book.shelf = { case, row, slot }. A spine takes 1 slot, a
// book you are reading (cover-out) takes 2.

export const ROWS = 3;
export const SLOTS = 24;
export const CASE_CAPACITY = ROWS * SLOTS;

export const bookWidth = (book) => (book.status === 'reading' ? 2 : 1);

const hasCase = (state, id) => state.settings.cases.some(c => c.id === id);
const inRange = (row, slot, width) =>
  Number.isInteger(row) && Number.isInteger(slot) && row >= 0 && row < ROWS && slot >= 0 && slot + width <= SLOTS;

function takenSlots(state, caseId, ignoreId) {
  const taken = new Set();
  for (const b of state.books) {
    if (b.id === ignoreId || !b.shelf || b.shelf.case !== caseId) continue;
    for (let i = 0; i < bookWidth(b); i++) taken.add(`${b.shelf.row}:${b.shelf.slot + i}`);
  }
  return taken;
}

export function canPlace(state, caseId, row, slot, width, ignoreId = null) {
  if (!hasCase(state, caseId) || !inRange(row, slot, width)) return false;
  const taken = takenSlots(state, caseId, ignoreId);
  for (let i = 0; i < width; i++) if (taken.has(`${row}:${slot + i}`)) return false;
  return true;
}

export function usedSlots(state, caseId) {
  return state.books.reduce((n, b) => n + (b.shelf && b.shelf.case === caseId ? bookWidth(b) : 0), 0);
}

// ---- Names: a bookcase has a name and each of its shelves has an optional label (a category) ------
export const NAME_MAX = 30;
export const cleanName = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
export const shelfNames = (c) => Array.from({ length: ROWS }, (_, r) => cleanName(Array.isArray(c?.shelves) ? c.shelves[r] : ''));

/** false = unchanged (unknown bookcase or empty name: a bookcase always keeps a name). */
export function renameCase(state, caseId, name) {
  const c = state.settings.cases.find(x => x.id === caseId), n = cleanName(name);
  if (!c || !n) return false;
  c.name = n;
  return true;
}

/** An empty name clears the label. */
export function nameShelf(state, caseId, row, name) {
  const c = state.settings.cases.find(x => x.id === caseId);
  if (!c || !Number.isInteger(row) || row < 0 || row >= ROWS) return false;
  c.shelves = shelfNames(c);
  c.shelves[row] = cleanName(name);
  return true;
}

export function addCase(state) {
  if (!Array.isArray(state.settings.cases)) state.settings.cases = [];
  const max = state.settings.cases.reduce((m, c) => Math.max(m, Number(/^k(\d+)$/.exec(c.id)?.[1]) || 0), 0);
  const made = { id: `k${max + 1}`, name: `Bookcase ${max + 1}`, shelves: shelfNames() };
  state.settings.cases.push(made);
  return made;
}

function firstFree(state, caseId, width, ignoreId) {
  for (let row = 0; row < ROWS; row++) {
    for (let slot = 0; slot + width <= SLOTS; slot++) {
      if (canPlace(state, caseId, row, slot, width, ignoreId)) return { case: caseId, row, slot };
    }
  }
  return null;
}

/** Put a book in the first free gap. With onlyCaseId, only that bookcase is tried (false if full). */
export function placeNew(state, book, onlyCaseId = null) {
  const width = bookWidth(book);
  const ids = onlyCaseId ? [onlyCaseId] : state.settings.cases.map(c => c.id);
  for (const id of ids) {
    const spot = firstFree(state, id, width, book.id);
    if (spot) { book.shelf = spot; return true; }
  }
  if (onlyCaseId) return false;
  book.shelf = firstFree(state, addCase(state).id, width, book.id);
  return true;
}

export function moveBook(state, book, caseId, row, slot) {
  if (!canPlace(state, caseId, row, slot, bookWidth(book), book.id)) return false;
  book.shelf = { case: caseId, row, slot };
  return true;
}

/** After a status change: if the book no longer fits where it stands, move it. True if it moved. */
export function ensureRoom(state, book) {
  const s = book.shelf;
  if (s && canPlace(state, s.case, s.row, s.slot, bookWidth(book), book.id)) return false;
  if (!(s && placeNew(state, book, s.case))) placeNew(state, book);
  return true;
}

/** Repair the whole journal: at least one bookcase, and every book on a valid, unshared spot. */
export function ensureLayout(state) {
  let changed = false;
  if (!state.settings) state.settings = {};
  if (!Array.isArray(state.settings.cases) || !state.settings.cases.length) {
    state.settings.cases = [{ id: 'k1', name: 'Bookcase 1' }];
    changed = true;
  }
  const byAge = [...state.books].sort((a, b) => (Date.parse(a.addedAt) || 0) - (Date.parse(b.addedAt) || 0));
  const taken = new Set();
  const redo = [];
  for (const b of byAge) {
    const s = b.shelf;
    const w = bookWidth(b);
    const cells = s && hasCase(state, s.case) && inRange(s.row, s.slot, w)
      ? Array.from({ length: w }, (_, i) => `${s.case}:${s.row}:${s.slot + i}`) : null;
    if (cells && !cells.some(c => taken.has(c))) cells.forEach(c => taken.add(c));
    else redo.push(b);
  }
  redo.forEach(b => { b.shelf = null; });
  redo.forEach(b => placeNew(state, b));
  return changed || redo.length > 0;
}
