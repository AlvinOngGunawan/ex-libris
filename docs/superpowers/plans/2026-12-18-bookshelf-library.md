# Bookshelf Library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Library card grid with draggable books on wooden bookcases (several shelves, several bookcases, a bin in the base), with spines that keep the cover's colour.

**Architecture:** Pure layout logic (`js/shelf.js`) and pure colour logic (`js/spine.js`) are unit-checked with Node. `js/storage.js` keeps positions in the saved journal. `js/pages/library.js` is rewritten to draw the bookcase and handle pointer-event dragging. `add.js` and `book.js` call the layout helpers.

**Tech Stack:** Plain HTML/CSS/ES-module JavaScript. No build step, no dependencies. Tests are plain `node` scripts using `node:assert`. This folder is not a git repo, so there are no commit steps.

**Spec:** `docs/superpowers/specs/2026-12-18-bookshelf-library-design.md`

## Global Constraints

- No new dependencies, no build step; Windows `.bat` + PowerShell server unchanged (the server is not touched).
- Layout: **3 rows, 24 slots per row, 36 px per slot, 72 spines per bookcase**. A book is 2 slots wide when `status === 'reading'`, else 1.
- Palette: maroon `#7A1F2B`, black `#1A1416`, beige `#F3EBDD`, card beige `#FBF7F0`, border beige `#DCCDB5`, plus the wood browns `#6B3F34` `#52302A` `#3E241D` `#8A5645` from the approved mockup (`.superpowers` mockup `shelf-layout.html`, kept in the session scratchpad). Dark mode must still work.
- Fallback spine palette (by book id): `#7A1F2B #1A1416 #5C1520 #3E241D #B23A48 #DCCDB5`.
- Spine colour = cover's dominant colour darkened 18% (`rgb * 0.82`); text colour `#F3EBDD`, or `#1A1416` when the colour is light. Cover read uses `crossOrigin="anonymous"`.
- Click vs drag threshold 6 px. Hover a tab 0.4 s while dragging to switch bookcase. Esc cancels a drag. Deleting asks `Remove this book?` first.
- Old chapter `rating` / `readAt` fields stay in stored data (ignored). Old journals must load with no book lost or hidden.

## Review Focus

- A drag released over nothing, or cancelled with Esc, returns the book to its original slot (never lost). Pinned in Task 5.
- A journal with books on the same slot, out-of-range slots, or missing positions is repaired on load and import; every book stays visible. Pinned in Task 1 and Task 2.
- The cover can't be loaded (offline, 404, no cover): fallback colour, no console error, spine still readable. Pinned in Task 3.
- Navigating away (hash change) mid-drag leaves no stray listeners or floating book. Pinned in Task 5.
- Dropping onto the tab of a full bookcase moves nothing and says so. Pinned in Task 5.

---

## File structure

- Create `js/shelf.js`: layout constants and pure functions on `state` (cases, positions). Create `tests/shelf.test.mjs`.
- Create `js/spine.js`: colour logic. Create `tests/spine.test.mjs`.
- Modify `js/storage.js`: persist `shelf`, `spineColor`, `settings.cases`; run `ensureLayout`.
- Rewrite `js/pages/library.js`; add bookcase CSS to `css/style.css`, remove the dead card/filter/sort CSS.
- Modify `js/pages/add.js`, `js/pages/book.js`; docs `README.txt`, `PLAN.md`.

### Task 1: Layout logic (`js/shelf.js`)

**Files:** Create `js/shelf.js`, `tests/shelf.test.mjs`.

**Interfaces:**
- Produces (all take `state = { settings: { cases: [{id, name}] }, books: [...] }`; a book position is `book.shelf = { case, row, slot }`):
  - `export const ROWS = 3, SLOTS = 24, CASE_CAPACITY = 72`
  - `bookWidth(book): 1 | 2`
  - `canPlace(state, caseId, row, slot, width, ignoreId = null): boolean` (in range, no overlap with other books)
  - `addCase(state): {id, name}` (ids `k1`, `k2`, ...; names `Bookcase 1`, ...)
  - `placeNew(state, book, onlyCaseId = null): boolean` (first free run scanning cases, rows, slots; sets `book.shelf`; with no `onlyCaseId` and no room it calls `addCase`; with `onlyCaseId` and no room it returns `false` and changes nothing)
  - `moveBook(state, book, caseId, row, slot): boolean` (validates with `canPlace` ignoring the book itself)
  - `ensureRoom(state, book): boolean` (true if the book had to move because its current width no longer fits)
  - `ensureLayout(state): boolean` (guarantees at least one case; re-places books with missing, out-of-range or overlapping positions, in `addedAt` order; true if anything changed)
  - `usedSlots(state, caseId): number`

- [ ] **Step 1: Write `tests/shelf.test.mjs`** with these named checks (use a tiny `check(name, fn)` helper, print `shelf: ok` at the end):
  - first `placeNew` puts a book at `{case:'k1',row:0,slot:0}`; a `reading` book then makes the next book land at slot 2
  - `canPlace` is false when overlapping, false for `slot 23, width 2`, true for `slot 22, width 2`
  - 72 spines fill `k1`; the 73rd `placeNew` creates `k2` and lands there
  - `placeNew(state, book, 'k1')` on a full `k1` returns `false` and leaves `book.shelf` untouched
  - `moveBook` to an occupied slot is `false` and unchanged; to a free slot is `true`; shifting by one slot onto its own old slot is allowed
  - `ensureRoom`: a spine whose next slot is taken, status set to `reading`, returns `true` and ends on a free 2-wide run; if the next slot is free it returns `false` and stays put
  - `ensureLayout`: books with no `shelf` are placed in `addedAt` order; two books on the same slot leaves the second re-placed; `slot: 99` is re-placed; missing `settings.cases` yields `k1`; running it twice returns `false` the second time
- [ ] **Step 2:** Run `node tests/shelf.test.mjs`. Expected: fails (module not found).
- [ ] **Step 3:** Implement `js/shelf.js` to the interfaces above (occupancy from a per-case 3x24 grid built from `state.books`, skipping `ignoreId`).
- [ ] **Step 4:** Run `node tests/shelf.test.mjs`. Expected: `shelf: ok`.

### Task 2: Persist positions (`js/storage.js`)

**Files:** Modify `js/storage.js`.

**Interfaces:**
- Consumes: `ensureLayout(state): boolean` from Task 1.
- Produces: every loaded book has `shelf: {case,row,slot}` and `spineColor: string | null`; `state.settings.cases` always has at least one entry; `emptyState()` includes `cases: [{id:'k1', name:'Bookcase 1'}]`.

- [ ] **Step 1:** In `normalize`/`normalizeBook`, keep `settings.cases` (array of `{id,name}`, else `[]`), `shelf` (object with integer `row`/`slot` and a string `case`, else `null`) and `spineColor` (only if it matches `^#[0-9a-fA-F]{6}$`, else `null`).
- [ ] **Step 2:** In `init()`, call `ensureLayout(state)` after `normalize` and before `writeLocal`; if it returned `true` and the file is reachable, `scheduleFileSave()`. In `importJournal`, call `ensureLayout(state)` before `save()`.
- [ ] **Step 3: Verify in the browser** on a scratch copy (port other than 8417, `Start-Process $Url` line removed, path quoted) seeded with the current `data/journal.json`: after load, `JSON.parse(localStorage.getItem('readingJournal.v1')).books[0].shelf` is `{case:'k1',row:0,slot:0}`, `settings.cases.length >= 1`, `data/journal.json` on the scratch server contains the same. Then set a duplicated slot in localStorage by hand, reload, and confirm both books exist with distinct slots.

### Task 3: Spine colour (`js/spine.js`)

**Files:** Create `js/spine.js`, `tests/spine.test.mjs`.

**Interfaces:**
- Consumes: `coverUrl(coverId, size)` from `js/openlibrary.js`.
- Produces:
  - `dominantFromPixels(rgba: ArrayLike<number>): [number, number, number] | null` (ignores pixels with lightness > 0.9 or < 0.08; buckets 3 bits per channel; weight `0.3 + saturation`; null if nothing qualifies)
  - `shade(rgb): string` (`#rrggbb` of `rgb * 0.82`, rounded)
  - `textColorFor(hex): '#1A1416' | '#F3EBDD'` (luminance `0.299r+0.587g+0.114b`, `> 0.55*255` gives dark text)
  - `fallbackColor(id: string): string` (stable hash into the fallback palette)
  - `spineColorFor(book): string` (`book.spineColor` if set, else `fallbackColor(book.id)`)
  - `readCoverColor(coverId): Promise<string | null>` (loads the `S` cover with `crossOrigin="anonymous"`, draws to a 24x36 canvas, returns `shade(dominant)`; resolves `null` on any error)
  - `ensureSpineColors(books, onChange: (book) => void): Promise<void>` (sequentially for books with a `coverId` and no `spineColor`: set `book.spineColor` on success and call `onChange(book)`; never throws)

- [ ] **Step 1: Write `tests/spine.test.mjs`:** a red-heavy pixel array with a white border gives `r > g && r > b` after `shade`; all-white and all-black arrays give `null`; `textColorFor('#7A1F2B') === '#F3EBDD'` and `textColorFor('#DCCDB5') === '#1A1416'`; `fallbackColor('OL1W')` is in the palette and equal on repeat calls; `spineColorFor({id:'x', spineColor:'#112233'}) === '#112233'` and without `spineColor` it equals `fallbackColor('x')`; `ensureSpineColors([{id:'x', coverId:null}], fn)` resolves without calling `fn`. Print `spine: ok`.
- [ ] **Step 2:** Run `node tests/spine.test.mjs`. Expected: fails (module not found).
- [ ] **Step 3:** Implement `js/spine.js`. Keep DOM use (`Image`, `canvas`) inside `readCoverColor` only so the file imports in Node.
- [ ] **Step 4:** Run it. Expected: `spine: ok`.
- [ ] **Step 5: Verify `readCoverColor` in the browser:** on a scratch copy, `await readCoverColor(6498519)` returns a `#rrggbb` string; `await readCoverColor(1)` (no such cover) and a run with the network blocked both return `null` with no uncaught error.

### Task 4: Draw the bookcase (`js/pages/library.js`, CSS)

**Files:** Rewrite `js/pages/library.js`; modify `css/style.css`.

**Interfaces:**
- Consumes: `getState`, `update` (storage); `usedSlots`, `CASE_CAPACITY`, `ROWS`, `SLOTS`, `bookWidth`, `addCase` (shelf); `spineColorFor`, `textColorFor`, `ensureSpineColors` (spine); `coverHtml`, `progress`, `progressBar`, `nextChapter`, `STATUS`, `esc` (ui).
- Produces: `export function render(root, params): () => void` (same signature as today; the returned function removes any listeners). Module state `ui = { q: '', caseId: null }`. DOM contract for Task 5: tabs are `button.case-tab[data-case]`; rows are `.shelf-row[data-row]` (CSS grid, 24 columns of 36 px) inside `.bookcase[data-case]`; each book is `a.book[data-id]` with `style="grid-column: {slot+1} / span {width}"`; the bin is `.bin`.

- [ ] **Step 1:** Draw: page head (title, "N books · M finished", `+ Add Book`), search box, the unchanged "Continue reading" strip, tabs (`used/72`, `Full` badge when no 1-slot gap remains, match counts on other tabs while searching, `+ New bookcase` which calls `addCase` and switches to it), then the bookcase: decoration shelf (reader, lamp, mug SVGs copied from the approved mockup), three `.shelf-row`s with planks, and a wooden base holding the bin. Reading books render as a cover with a progress bar spanning 2 slots; other books as a spine (title vertical, colour from `spineColorFor`, text from `textColorFor`, `title` tooltip with title, author, status and, if finished, `★ rating`). Search adds a `.dim` class to non-matches only. Empty library shows an empty bookcase plus "Add your first book".
- [ ] **Step 2:** On render, call `ensureSpineColors(state.books, () => {})` then `save()` once if any colour was stored, and redraw the spines.
- [ ] **Step 3:** CSS: add the bookcase styles (wood planks with grain, dark back panel, base, bin, `.dim`, tabs, `.drag-ghost`, dashed `.slot-hint` shown only while a `.dragging` class is on the bookcase, horizontal scroll on narrow screens). Before deleting the old `.book-grid`, `.book-card`, `.badge`, `.synopsis-clamp`, `.toolbar`, `.tabs`, `.tab`, filter/sort styles, grep `js/` and `index.html` to confirm nothing else uses them; delete only unused ones.
- [ ] **Step 4: Verify** on a scratch copy seeded with about 30 generated books (mixed statuses, some without covers): shelves fill left to right, 3 rows, a reading book is cover-out and 2 slots wide, `Full` appears after seeding 72+, search dims without moving anything, an empty journal shows the empty bookcase, dark mode looks right, no console errors. Screenshot light and dark.

### Task 5: Dragging (`js/pages/library.js`)

**Files:** Modify `js/pages/library.js`, `css/style.css`.

**Interfaces:**
- Consumes: `moveBook`, `placeNew`, `canPlace`, `usedSlots` (shelf); `confirmDialog`, `toast` (ui); `update` (storage).
- Produces: pointer-driven drag on `a.book`; no new exports.

- [ ] **Step 1:** On `pointerdown` (primary button) on `a.book`: record start point and the grab offset inside the book; set `touch-action: none` on books. Prevent the link's default navigation only once the 6 px threshold is crossed; a release under the threshold lets the click open the book.
- [ ] **Step 2:** Past the threshold, lift the book: add `.dragging` to the bookcase, clone it as a `.drag-ghost` that follows the pointer, dim the original. Compute the target slot from the ghost's left edge snapped to the 36 px grid and the `.shelf-row` under the pointer; highlight the span if `canPlace(..., ignoreId)` is true. Highlight a tab or the bin when hovered. Hovering a different tab for 0.4 s switches to that bookcase.
- [ ] **Step 3:** On `pointerup`: valid gap gives `update(s => moveBook(...))` and redraw; over a tab gives `update(s => placeNew(s, book, thatCase))` and, if it returns `false`, a toast "Bookcase N is full" with no change; over the bin awaits `confirmDialog('Remove this book?', ...)` and on confirm filters the book out inside `update` (on cancel the book stays); anywhere else, or `Escape`, restores the original position. Always remove the ghost and `.dragging`.
- [ ] **Step 4:** The cleanup function returned by `render` removes `document`-level pointer and key listeners and any ghost, so leaving the page mid-drag leaves nothing behind.
- [ ] **Step 5: Verify (synthetic):** drive `PointerEvent`s with `javascript_tool` on a scratch copy: drag a spine to an empty gap and check `book.shelf` and `data/journal.json`; to a tab (with a free slot); to a full bookcase tab (toast, unchanged); to the bin with confirm Cancel (still present) and OK (gone); release over empty wall and press Esc mid-drag (both unchanged); change `location.hash` mid-drag and check no `.drag-ghost` remains. **Then verify with a real mouse:** one `left_click_drag` of a book to a gap and one onto the bin.

### Task 6: Hook up Add Book and status changes

**Files:** Modify `js/pages/add.js`, `js/pages/book.js`.

**Interfaces:** Consumes `placeNew`, `ensureRoom` (shelf), `readCoverColor` (spine).

- [ ] **Step 1:** In `add.js`, inside the `update` that pushes the new book, call `placeNew(s, book)` on the pushed object. After the update, `readCoverColor(book.coverId)` and, if it returns a colour, `update(() => { book.spineColor = colour; })`.
- [ ] **Step 2:** In `book.js`, after any change that can set `status` to `'reading'` (`reconcile()` and `setStatus`), call `ensureRoom(getState(), book)` before `save()`; if it returned `true`, `toast('Moved to a free spot on the shelf')`.
- [ ] **Step 3: Verify** on a scratch copy: add a book with chapters, confirm it appears in the first free gap and gets its colour once finished loading; fill the next slot, tick a chapter on a spine-placed `want` book until it becomes `reading`, confirm it relocates with the toast; add books until `k1` is full and confirm the next lands in `k2` (or a new case).

### Task 7: Docs, cleanup, final check, re-zip

**Files:** `README.txt`, `PLAN.md`, `css/style.css`, `Ex Libris.zip`.

- [ ] **Step 1:** `README.txt`: describe the bookcase (drag, bin, tabs). `PLAN.md`: add a note that the Library is now the bookcase described in the spec, and that sort and filter tabs were removed.
- [ ] **Step 2:** Syntax-check every JS file with `node --input-type=module --check < file`; run both Node tests.
- [ ] **Step 3: Final walk-through** on a scratch copy of the real `data/` folder: reload keeps positions; wipe `localStorage` and reload restores positions from `journal.json`; export then import keeps positions; an old journal (no `shelf` fields) opens with every book placed; no console errors on Library, Add, Book, Profile.
- [ ] **Step 4:** Rebuild `C:\Users\Pongo\Documents\Code\Ex Libris.zip` from a staging copy that excludes `data`, `docs`, `tests` and `.superpowers`; extract it, boot it on a test port (path quoted), confirm it loads with an empty library and the copyright footer; stop every test server and close test tabs.
