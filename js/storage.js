// Storage: browser localStorage is the main copy; data/journal.json (via the
// local server) is the automatic backup, rewritten 300 ms after each change.

import { ensureLayout, cleanName, shelfNames } from './shelf.js';
import { validGenre } from './genre.js';

const KEY = 'readingJournal.v1';
const API = '/api/journal';
const FILE_DEBOUNCE_MS = 300;

let state = null;
let fileTimer = null;
let pending = false;
const listeners = new Set();

export const backup = {
  status: 'unknown', // 'ok' | 'saving' | 'offline' | 'error' | 'unknown'
  lastSaved: null,
};

export function emptyState() {
  return {
    version: 1,
    updatedAt: new Date(0).toISOString(),
    settings: { theme: 'light', goals: {}, cases: [{ id: 'k1', name: 'Bookcase 1', shelves: ['', '', ''] }] },
    books: [],
  };
}

function normalize(data) {
  const s = emptyState();
  if (!data || typeof data !== 'object') return s;
  s.updatedAt = data.updatedAt || s.updatedAt;
  s.settings = { ...s.settings, ...(data.settings || {}) };
  s.settings.goals = { ...(data.settings?.goals || {}) };
  // Bookcases: empty here is fine, ensureLayout() adds the first one.
  s.settings.cases = (Array.isArray(data.settings?.cases) ? data.settings.cases : [])
    .filter(c => c && c.id).map(c => ({ id: String(c.id), name: cleanName(c.name) || String(c.id), shelves: shelfNames(c) }));
  s.books = Array.isArray(data.books) ? data.books.filter(b => b && b.id).map(normalizeBook) : [];
  return s;
}

function validShelf(s) {
  return s && typeof s.case === 'string' && Number.isInteger(s.row) && Number.isInteger(s.slot)
    ? { case: s.case, row: s.row, slot: s.slot } : null;
}

function normalizeBook(b) {
  return {
    id: String(b.id),
    title: b.title || 'Untitled',
    authors: Array.isArray(b.authors) ? b.authors : [],
    coverId: b.coverId ?? null,
    synopsis: b.synopsis || '',
    pages: Number(b.pages) || 0,
    year: b.year ?? null,
    genre: validGenre(b.genre),
    status: ['want', 'reading', 'finished'].includes(b.status) ? b.status : 'want',
    addedAt: b.addedAt || new Date().toISOString(),
    startedAt: b.startedAt || null,
    finishedAt: b.finishedAt || null,
    rating: b.rating ?? null,
    shelf: validShelf(b.shelf),
    spineColor: /^#[0-9a-fA-F]{6}$/.test(b.spineColor) ? b.spineColor : null,
    review: b.review || '',
    chaptersSource: b.chaptersSource || 'manual',
    chapters: Array.isArray(b.chapters) ? b.chapters.map((c, i) => ({
      id: c.id || `c${Date.now().toString(36)}${i}`,
      title: c.title || `Chapter ${i + 1}`,
      level: c.level || 0,
      read: !!c.read,
      // rating and readAt are no longer shown, but kept so old journals lose nothing.
      rating: c.rating ?? null,
      note: c.note || '',
      readAt: c.readAt || null,
    })) : [],
  };
}

function isValidJournal(data) {
  return data && typeof data === 'object' && Array.isArray(data.books);
}

function readLocal() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return isValidJournal(data) ? data : null;
  } catch {
    return null;
  }
}

function writeLocal(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

async function readFile() {
  // Returns { reachable, data }
  try {
    const res = await fetch(API, { cache: 'no-store' });
    if (res.status === 404) return { reachable: true, data: null };
    if (!res.ok) return { reachable: true, data: null };
    const data = await res.json();
    return { reachable: true, data: isValidJournal(data) ? data : null };
  } catch {
    return { reachable: false, data: null };
  }
}

const time = (d) => Date.parse(d?.updatedAt || 0) || 0;

/** Load the journal. Returns { restored: null | 'wiped' | 'newer' }. */
export async function init() {
  const local = readLocal();
  const file = await readFile();
  backup.status = file.reachable ? 'ok' : 'offline';

  let chosen = local;
  let restored = null;
  if (!local && file.data) {
    chosen = file.data; restored = 'wiped';
  } else if (local && file.data && time(file.data) > time(local)) {
    chosen = file.data; restored = 'newer';
  }

  state = normalize(chosen);
  const laidOut = ensureLayout(state); // shelf positions for books that have none (old journals)
  writeLocal(state);

  // Make sure the backup file exists and is up to date.
  if (file.reachable && ((laidOut && chosen) || (chosen === local && local && (!file.data || time(local) > time(file.data))))) {
    scheduleFileSave();
  }
  if (file.reachable && file.data && backup.lastSaved === null) {
    backup.lastSaved = file.data.updatedAt || null;
  }
  return { restored };
}

export function getState() { return state; }

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { listeners.forEach(fn => { try { fn(state); } catch (e) { console.error(e); } }); }

/** Save after a change. Writes localStorage now, the backup file 300 ms later. */
export function save() {
  state.updatedAt = new Date().toISOString();
  const ok = writeLocal(state);
  if (!ok) console.warn('Could not write to browser storage');
  scheduleFileSave();
  emit();
}

/** Change the state with fn(state), then save. */
export function update(fn) {
  fn(state);
  save();
}

function scheduleFileSave() {
  pending = true;
  if (backup.status !== 'offline') backup.status = 'saving';
  emit();
  clearTimeout(fileTimer);
  fileTimer = setTimeout(writeFile, FILE_DEBOUNCE_MS);
}

async function writeFile() {
  const body = JSON.stringify(state, null, 2);
  try {
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    if (!res.ok) throw new Error('save failed');
    pending = false;
    backup.status = 'ok';
    backup.lastSaved = new Date().toISOString();
  } catch {
    backup.status = 'offline';
  }
  emit();
}

// If the page closes during the 300 ms wait, send the last save right away.
function flush() {
  if (!pending || !state) return;
  clearTimeout(fileTimer);
  try {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    if (navigator.sendBeacon(API, blob)) pending = false;
  } catch { /* ignore */ }
}
window.addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

/** Try the backup file again (used by the "retry" button). */
export async function retryBackup() {
  const res = await readFile();
  if (res.reachable) { backup.status = 'saving'; emit(); await writeFile(); }
  else { backup.status = 'offline'; emit(); }
  return backup.status === 'ok';
}

// ---- Export / import / reset ----------------------------------------------

export function exportJournal() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ex-libris-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function importJournal(file) {
  const text = await file.text();
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('This file is not a valid journal (.json).'); }
  if (!isValidJournal(data)) throw new Error('This file does not look like an Ex Libris backup.');
  state = normalize(data);
  ensureLayout(state);
  save();
  return state.books.length;
}

export function resetJournal() {
  const theme = state.settings.theme;
  state = emptyState();
  state.settings.theme = theme;
  save();
}

// ---- Book helpers ------------------------------------------------------------

export function getBook(id) { return state.books.find(b => b.id === id) || null; }

export function newChapterId() {
  return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}
