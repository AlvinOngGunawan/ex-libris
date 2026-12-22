// Small UI helpers shared by all pages.
import { coverUrl } from './openlibrary.js';

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

// ---- Dates -----------------------------------------------------------------
export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? iso + 'T00:00:00' : iso);
  if (isNaN(d)) return '';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
export function timeAgo(iso) {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 10) return 'just now';
  if (s < 60) return `${Math.floor(s)}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return formatDate(iso);
}

// ---- Book math -----------------------------------------------------------------
export function progress(book) {
  const total = book.chapters.length;
  const read = book.chapters.filter(c => c.read).length;
  return { read, total, pct: total ? Math.round((read / total) * 100) : 0, all: total > 0 && read === total };
}
export function pagesRead(book) {
  if (book.status === 'finished') return book.pages || 0;
  if (book.status !== 'reading') return 0;
  const p = progress(book);
  return p.total ? Math.round((book.pages || 0) * (p.read / p.total)) : 0;
}
export function nextChapter(book) {
  return book.chapters.find(c => !c.read) || null;
}
export const STATUS = {
  want: 'Want to Read',
  reading: 'Reading',
  finished: 'Finished',
};

// ---- Covers ----------------------------------------------------------------------
export function coverHtml(book, size = 'M', cls = '') {
  const url = coverUrl(book.coverId, size);
  const ph = `<div class="cover-ph"><span>${esc(book.title)}</span></div>`;
  if (!url) return `<div class="cover ${cls}">${ph}</div>`;
  return `<div class="cover ${cls}">${ph}<img src="${url}" alt="Cover of ${esc(book.title)}" loading="lazy" onload="this.classList.add('loaded')" onerror="this.remove()"></div>`;
}

// ---- Stars (book rating, 0.5–5) ----------------------------------------------------
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.94 6.24 6.81.82-5.03 4.66 1.33 6.73L12 17.6l-6.05 3.35 1.33-6.73L2.25 9.56l6.81-.82z"/></svg>';

export function starsHtml(value, cls = '') {
  const v = Number(value) || 0;
  let out = `<span class="stars ${cls}" role="img" aria-label="${v} out of 5 stars">`;
  for (let i = 1; i <= 5; i++) {
    const fill = Math.max(0, Math.min(1, v - (i - 1)));
    out += `<span class="star"><span class="star-bg">${STAR}</span><span class="star-fg" style="width:${fill * 100}%">${STAR}</span></span>`;
  }
  return out + '</span>';
}

/** Interactive half-star input. onChange(value) */
export function starInput(value, onChange) {
  let current = Number(value) || 0;
  const el = h(`<div class="star-input" role="radiogroup" aria-label="Book rating"></div>`);
  // Build the stars once; hovering only changes the fill (never rebuilds, so clicks are reliable).
  for (let i = 1; i <= 5; i++) {
    el.appendChild(h(`<span class="star big"><span class="star-bg">${STAR}</span><span class="star-fg">${STAR}</span>
      <button type="button" class="half left" role="radio" aria-label="${i - 0.5} stars" data-v="${i - 0.5}"></button>
      <button type="button" class="half right" role="radio" aria-label="${i} stars" data-v="${i}"></button></span>`));
  }
  const fgs = [...el.querySelectorAll('.star-fg')];
  const halves = [...el.querySelectorAll('.half')];
  const draw = (v) => {
    fgs.forEach((fg, idx) => { fg.style.width = `${Math.max(0, Math.min(1, v - idx)) * 100}%`; });
    halves.forEach(b => b.setAttribute('aria-checked', String(Number(b.dataset.v) === current)));
  };
  el.addEventListener('mouseover', e => { const b = e.target.closest('.half'); if (b) draw(Number(b.dataset.v)); });
  el.addEventListener('mouseleave', () => draw(current));
  el.addEventListener('click', e => {
    const b = e.target.closest('.half'); if (!b) return;
    const v = Number(b.dataset.v);
    current = current === v ? 0 : v;
    draw(current);
    onChange(current || null);
  });
  draw(current);
  el.setValue = (v) => { current = Number(v) || 0; draw(current); };
  return el;
}

// ---- Progress ---------------------------------------------------------------------
export function progressBar(pct, small = false) {
  return `<div class="pbar ${small ? 'small' : ''}" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>`;
}
export function ring(pct, size = 120, stroke = 10, inner = '') {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c * (1 - Math.max(0, Math.min(100, pct)) / 100);
  return `<div class="ring" style="width:${size}px;height:${size}px">
    <svg viewBox="0 0 ${size} ${size}"><circle class="ring-bg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"/>
    <circle class="ring-fg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" stroke-dasharray="${c}" stroke-dashoffset="${off}"/></svg>
    <div class="ring-inner">${inner}</div></div>`;
}

// ---- Toasts -----------------------------------------------------------------------
export function toast(message, { type = 'info', action = null, timeout = 3200 } = {}) {
  const box = document.getElementById('toasts');
  const el = h(`<div class="toast ${type}"><span>${esc(message)}</span></div>`);
  if (action) {
    const a = h(`<button type="button" class="toast-action">${esc(action.label)}</button>`);
    a.addEventListener('click', () => { action.onClick(); remove(); });
    el.appendChild(a);
  }
  box.appendChild(el);
  while (box.children.length > 3) box.firstElementChild.remove();
  requestAnimationFrame(() => el.classList.add('show'));
  const remove = () => { el.classList.remove('show'); setTimeout(() => el.remove(), 250); };
  setTimeout(remove, timeout);
}

// ---- Modal dialogs ------------------------------------------------------------------
export function modal({ title, body = '', confirmText = 'OK', cancelText = 'Cancel', danger = false, onOpen = null }) {
  return new Promise(resolve => {
    const dlg = h(`<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <h3 id="modal-title">${esc(title)}</h3>
      <div class="modal-body">${body}</div>
      <div class="modal-actions">
        ${cancelText ? `<button type="button" class="btn ghost" data-act="cancel">${esc(cancelText)}</button>` : ''}
        <button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-act="ok">${esc(confirmText)}</button>
      </div></div></div>`);
    const prevFocus = document.activeElement;
    const close = (val) => {
      document.removeEventListener('keydown', onKey);
      dlg.classList.remove('show');
      setTimeout(() => dlg.remove(), 180);
      if (prevFocus && prevFocus.focus) prevFocus.focus();
      resolve(val);
    };
    const ok = () => {
      if (dlg._validate && !dlg._validate()) return;
      close(dlg._value ? dlg._value() : true);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') close(false);
      // Buttons handle Enter themselves (Cancel must cancel), so only act from inputs.
      if (e.key === 'Enter' && !['TEXTAREA', 'BUTTON'].includes(e.target.tagName)) { e.preventDefault(); ok(); }
    };
    dlg.addEventListener('click', e => {
      if (e.target === dlg) close(false);
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'cancel') close(false);
      if (act === 'ok') ok();
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(dlg);
    requestAnimationFrame(() => dlg.classList.add('show'));
    if (onOpen) onOpen(dlg);
    const focusEl = dlg.querySelector('input, textarea') || dlg.querySelector('[data-act="ok"]');
    setTimeout(() => focusEl && focusEl.focus(), 30);
  });
}

export function confirmDialog(title, message, { confirmText = 'Confirm', danger = false } = {}) {
  return modal({ title, body: `<p>${esc(message)}</p>`, confirmText, danger });
}
