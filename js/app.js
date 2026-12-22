import * as store from './storage.js';
import { toast, timeAgo } from './ui.js';
import * as library from './pages/library.js';
import * as add from './pages/add.js';
import * as book from './pages/book.js';
import * as profile from './pages/profile.js';
import { backfillGenres } from './backfill.js';

const view = document.getElementById('view');
let cleanup = null;

function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, query = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  const params = Object.fromEntries(new URLSearchParams(query));
  if (parts[0] === 'add') return { page: add, nav: 'add', params };
  if (parts[0] === 'profile') return { page: profile, nav: 'profile', params };
  if (parts[0] === 'book' && parts[1]) return { page: book, nav: 'library', params: { ...params, id: decodeURIComponent(parts[1]) } };
  return { page: library, nav: 'library', params };
}

function route() {
  if (typeof cleanup === 'function') cleanup();
  cleanup = null;
  const { page, nav, params } = parseHash();
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === nav));
  view.innerHTML = '';
  view.classList.remove('enter');
  void view.offsetWidth;
  view.classList.add('enter');
  cleanup = page.render(view, params) || null;
  if (!params.ch) window.scrollTo(0, 0);
}

// ---- Theme ---------------------------------------------------------------------
const themeBtn = document.getElementById('theme-toggle');
const SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 1.5v3M12 19.5v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M1.5 12h3M19.5 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" stroke-width="2" stroke-linecap="round"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/></svg>';
function applyTheme() {
  const dark = store.getState().settings.theme === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  themeBtn.innerHTML = dark ? SUN : MOON;
  themeBtn.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
}
themeBtn.addEventListener('click', () => {
  store.update(s => { s.settings.theme = s.settings.theme === 'dark' ? 'light' : 'dark'; });
  applyTheme();
});

// ---- Backup indicator ------------------------------------------------------------
const indicator = document.getElementById('backup-indicator');
function drawIndicator() {
  const b = store.backup;
  indicator.className = 'backup-indicator ' + b.status;
  if (b.status === 'ok') {
    indicator.innerHTML = '<span class="dot"></span><span class="lbl">Saved</span>';
    indicator.title = `Backed up to data/journal.json${b.lastSaved ? ' · ' + timeAgo(b.lastSaved) : ''}`;
  } else if (b.status === 'saving') {
    indicator.innerHTML = '<span class="dot"></span><span class="lbl">Saving…</span>';
    indicator.title = 'Saving backup…';
  } else if (b.status === 'offline') {
    indicator.innerHTML = '<span class="dot"></span><span class="lbl">Backup off</span>';
    indicator.title = 'The backup file is not connected. Start the app with "Start Ex Libris.bat". Your data is still saved in this browser.';
  } else {
    indicator.innerHTML = '';
  }
}
indicator.addEventListener('click', () => { location.hash = '#/profile?tab=data'; });

// ---- Start ---------------------------------------------------------------------
(async function start() {
  const { restored } = await store.init();
  applyTheme();
  drawIndicator();
  store.subscribe(drawIndicator);
  window.addEventListener('hashchange', route);
  route();
  if (restored === 'wiped') toast('Restored your journal from the backup file', { type: 'success', timeout: 5000 });
  if (restored === 'newer') toast('Loaded the newer journal from the backup file', { type: 'success', timeout: 5000 });
  backfillGenres().then(n => {
    if (!n) return;
    toast(`Found the genre of ${n} book${n === 1 ? '' : 's'} on Open Library`, { type: 'success' });
    if (location.hash.startsWith('#/profile')) window.dispatchEvent(new HashChangeEvent('hashchange')); // redraw the pie
  });
  if (store.backup.status === 'offline') {
    toast('Backup file not connected. Open the app with "Start Ex Libris.bat" to keep journal.json updated.', { type: 'warn', timeout: 7000 });
  }
})();
