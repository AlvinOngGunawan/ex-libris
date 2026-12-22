import { getState, update, backup, subscribe, exportJournal, importJournal, resetJournal, retryBackup } from '../storage.js';
import { genreShares, pieGradient, GENRE_COLORS } from '../genre.js';
import { esc, ring, coverHtml, starsHtml, pagesRead, progress, toast, confirmDialog, formatDate, timeAgo } from '../ui.js';

const I = {
  book: '<svg viewBox="0 0 24 24"><path d="M4 19.5V5a2 2 0 0 1 2-2h14v18H6a2 2 0 0 1-2-1.5z"/><path d="M4 19.5A2 2 0 0 1 6 17.5h14"/></svg>',
  open: '<svg viewBox="0 0 24 24"><path d="M2 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H2z"/><path d="M22 5h-7a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h8z"/></svg>',
  page: '<svg viewBox="0 0 24 24"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.94 6.24 6.81.82-5.03 4.66 1.33 6.73L12 17.6l-6.05 3.35 1.33-6.73L2.25 9.56l6.81-.82z"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  save: '<svg viewBox="0 0 24 24"><path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M7 3v5h8V3M7 21v-7h10v7"/></svg>',
  warn: '<svg viewBox="0 0 24 24"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M12 4v12M6 11l6 6 6-6M4 20h16"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M12 20V8M6 13l6-6 6 6M4 4h16"/></svg>',
};

export function render(root, params) {
  const draw = () => {
    const s = getState();
    const books = s.books;
    const year = new Date().getFullYear();
    const finished = books.filter(b => b.status === 'finished');
    const reading = books.filter(b => b.status === 'reading');
    const finishedThisYear = finished.filter(b => b.finishedAt && b.finishedAt.startsWith(String(year)));
    const totalPages = books.reduce((n, b) => n + pagesRead(b), 0);
    const pagesFinished = finished.reduce((n, b) => n + (b.pages || 0), 0);
    const rated = finished.filter(b => b.rating != null);
    const avgRating = rated.length ? rated.reduce((n, b) => n + b.rating, 0) / rated.length : null;
    const chaptersRead = books.reduce((n, b) => n + progress(b).read, 0);

    // Goal
    const goal = Number(s.settings.goals[year]) || 0;
    const done = finishedThisYear.length;
    const start = new Date(year, 0, 1), end = new Date(year + 1, 0, 1);
    const frac = (Date.now() - start) / (end - start);
    const expected = goal * frac;
    const diff = Math.round(done - expected);
    let goalStatus = '';
    if (goal) {
      if (done >= goal) goalStatus = `<span class="status ahead">Goal reached! 🎉</span>`;
      else if (diff >= 1) goalStatus = `<span class="status ahead">${diff} book${diff === 1 ? '' : 's'} ahead</span>`;
      else if (diff <= -1) goalStatus = `<span class="status">${-diff} book${diff === -1 ? '' : 's'} behind</span>`;
      else goalStatus = `<span class="status">On track</span>`;
    }

    // Top rated
    const top = [...rated].sort((a, b) => b.rating - a.rating).slice(0, 5);

    const shares = genreShares(finishedThisYear);

    const recent = [...finished].filter(b => b.finishedAt).sort((a, b) => b.finishedAt.localeCompare(a.finishedAt)).slice(0, 5);

    root.innerHTML = `
      <div class="page-head"><div><h1>Your reading</h1><p>Everything you've read, in numbers.</p></div></div>

      <div class="profile-top">
        <div class="card goal">
          <div class="eyebrow" style="margin:0">${year} reading goal</div>
          ${ring(goal ? (done / goal) * 100 : 0, 150, 12, `<b>${done}${goal ? `<span style="font-size:1rem;color:var(--muted)"> / ${goal}</span>` : ''}</b><small>books finished</small>`)}
          ${goalStatus}
          <div class="edit">
            <label for="goal-in">Goal:</label>
            <input class="input" id="goal-in" type="number" min="0" max="999" value="${goal || ''}" placeholder="—">
            <span>books in ${year}</span>
          </div>
        </div>

        <div class="stats">
          ${stat(I.book, 'Books finished', finished.length, `${done} this year`)}
          ${stat(I.open, 'Reading now', reading.length, reading.length ? esc(reading.slice(0, 2).map(b => b.title).join(', ')) + (reading.length > 2 ? '…' : '') : 'Nothing in progress')}
          ${stat(I.page, 'Pages read', totalPages.toLocaleString(), `${pagesFinished.toLocaleString()} from finished books · ${(totalPages - pagesFinished).toLocaleString()} est. in progress`)}
          ${stat(I.star, 'Avg book rating', avgRating != null ? `${avgRating.toFixed(1)}<small> / 5</small>` : '—', `${rated.length} rated book${rated.length === 1 ? '' : 's'}`)}
          ${stat(I.check, 'Chapters read', chaptersRead.toLocaleString(), `across ${books.length} book${books.length === 1 ? '' : 's'}`)}
        </div>
      </div>

      <div class="two-col section">
        <div>
          <div class="section-head"><h2>Top rated</h2></div>
          ${top.length ? `<div class="card top-list">${top.map((b, i) => `
            <a class="top-item" href="#/book/${encodeURIComponent(b.id)}">
              <span class="rank">${i + 1}</span>
              ${coverHtml(b, 'M')}
              <div class="info">
                <div class="title">${esc(b.title)}</div>
                <div class="sub">${esc(b.authors[0] || 'Unknown author')}</div>
              </div>
              <div style="text-align:right">${starsHtml(b.rating)}<div class="sub" style="font-size:.78rem;color:var(--muted)">${b.rating} / 5</div></div>
            </a>`).join('')}</div>`
          : `<div class="card pad muted">Finish and rate a book to see your favourites here.</div>`}
        </div>

        <div>
          <div class="section-head"><h2>Finished in ${year}</h2></div>
          <div class="card chart">
            <div class="muted" style="font-size:.85rem">Genres of books finished in ${year}</div>
            ${shares.length ? `
              <div class="pie-wrap">
                <div class="pie" role="img" aria-label="Genre share of ${finishedThisYear.length} books finished in ${year}" style="background:${pieGradient(shares)}"></div>
                <ul class="pie-legend">${shares.map(x => `<li><i style="background:${GENRE_COLORS[x.genre]}"></i><span>${esc(x.genre)}</span><b>${x.pct}%</b><small>${x.count} book${x.count === 1 ? '' : 's'}</small></li>`).join('')}</ul>
              </div>`
              : `<p class="muted" style="margin:14px 0 6px">Finish a book this year and its genre shows up here.</p>`}
          </div>
          ${recent.length ? `
            <div class="card pad" style="margin-top:16px">
              <h3 style="margin-bottom:6px">Recently finished</h3>
              ${recent.map(b => `<div class="recent-item"><a href="#/book/${encodeURIComponent(b.id)}">${esc(b.title)}</a><span class="muted">${formatDate(b.finishedAt)}</span></div>`).join('')}
            </div>` : ''}
        </div>
      </div>

      <section class="section" id="data">
        <div class="section-head"><h2>Your data</h2></div>
        <div class="data-grid">
          <div class="card pad" id="backup-card"></div>
          <div class="card pad">
            <h3 style="margin-bottom:6px">Export & import</h3>
            <p class="muted" style="margin:0 0 14px;font-size:.88rem">Download a copy of your journal (e.g. to move it to another computer), or restore one.</p>
            <div class="data-actions">
              <button class="btn ghost small" id="export" type="button">${I.down} Export journal</button>
              <button class="btn ghost small" id="import" type="button">${I.up} Import journal</button>
              <input type="file" id="import-file" accept=".json,application/json" hidden>
              <button class="btn danger small" id="reset" type="button">Reset all data</button>
            </div>
          </div>
        </div>
      </section>`;

    drawBackup();
    wire();
  };

  function stat(icon, label, value, sub) {
    return `<div class="card stat"><div class="lbl">${icon}${label}</div><div class="val">${value}</div><div class="sub">${sub}</div></div>`;
  }

  function drawBackup() {
    const box = root.querySelector('#backup-card');
    if (!box) return;
    const ok = backup.status === 'ok' || backup.status === 'saving';
    box.innerHTML = `
      <div class="backup-box">
        <div class="ic">${ok ? I.save : I.warn}</div>
        <div style="flex:1">
          <h3>${ok ? 'Automatic backup is on' : 'Backup file not connected'}</h3>
          ${ok
            ? `<p>Every change is saved in this browser and copied to <code>data/journal.json</code> in the app folder.</p>
               <p style="margin-top:8px"><b style="color:var(--maroon)">${backup.status === 'saving' ? 'Saving…' : `Last backup: ${backup.lastSaved ? timeAgo(backup.lastSaved) : 'not yet'}`}</b> · daily copies of the last 7 days are kept in <code>data/backups</code>.</p>`
            : `<p>Your changes are still saved in this browser, but <code>journal.json</code> isn't being updated. Close this tab and open the app with <b>Start Ex Libris.bat</b>.</p>
               <button class="btn soft small" id="retry" type="button" style="margin-top:12px">Try again</button>`}
        </div>
      </div>`;
    box.querySelector('#retry')?.addEventListener('click', async () => {
      const okNow = await retryBackup();
      toast(okNow ? 'Backup connected' : 'Still not connected. Start the app with the .bat file.', { type: okNow ? 'success' : 'warn' });
    });
  }

  function wire() {
    const goalIn = root.querySelector('#goal-in');
    goalIn.addEventListener('change', () => {
      const v = Math.max(0, Math.min(999, Math.floor(Number(goalIn.value) || 0)));
      const y = new Date().getFullYear();
      update(s => { if (v) s.settings.goals[y] = v; else delete s.settings.goals[y]; });
      draw();
      toast(v ? `Goal set: ${v} books in ${y}` : 'Goal cleared');
    });

    root.querySelector('#export').addEventListener('click', () => { exportJournal(); toast('Journal exported'); });
    const fileIn = root.querySelector('#import-file');
    root.querySelector('#import').addEventListener('click', () => fileIn.click());
    fileIn.addEventListener('change', async () => {
      const f = fileIn.files[0];
      if (!f) return;
      const ok = await confirmDialog('Import journal?', 'This replaces everything in your current journal with the file you picked.', { confirmText: 'Import', danger: true });
      if (!ok) { fileIn.value = ''; return; }
      try {
        const n = await importJournal(f);
        document.documentElement.dataset.theme = getState().settings.theme === 'dark' ? 'dark' : 'light';
        toast(`Imported ${n} book${n === 1 ? '' : 's'}`, { type: 'success' });
        draw();
      } catch (e) {
        toast(e.message, { type: 'warn' });
      }
      fileIn.value = '';
    });
    root.querySelector('#reset').addEventListener('click', async () => {
      const ok = await confirmDialog('Reset all data?', 'Every book, note and goal will be deleted. Export a copy first if you might want it back.', { confirmText: 'Delete everything', danger: true });
      if (!ok) return;
      resetJournal();
      toast('All data reset');
      draw();
    });
  }

  draw();
  const unsub = subscribe(drawBackup);
  if (params.tab === 'data') setTimeout(() => root.querySelector('#data')?.scrollIntoView({ behavior: 'smooth' }), 100);
  return () => unsub();
}
