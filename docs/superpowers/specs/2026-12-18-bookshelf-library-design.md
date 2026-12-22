# Ex Libris: Bookshelf Library (design)

Status: awaiting approval. Date: 2026-12-18.

## Intent and why

The Library page is a grid of cards. The owner wants it to feel like a personal wooden bookcase: books stand on shelves, you pick one up and put it where you like, and you throw one away by dropping it into a bin on the bookcase. The feeling matters more than the data: it should look and behave like a small private library (wood, a reader, a lamp), in the app's existing maroon / black / beige palette.

## Goals

- The Library page is one or more wooden bookcases, each with a decoration shelf on top (a reader, a lamp, a mug) and three book shelves.
- Books you are **reading** stand cover-out with a progress bar. All other books are **spines**. A finished book's spine keeps the colour of its cover.
- **Drag a book** to any empty gap on any shelf. **Drag it onto a bookcase tab** to move it to that bookcase. **Drag it onto the bin** built into the bookcase's wooden base to delete it (with a confirmation).
- **Click** a book (no drag) to open it, as today.
- **Many bookcases.** Tabs switch between them. A tab shows how full it is and says "Full" when no gap is left. "+ New bookcase" adds one. New books go into the first free gap, spilling into the next bookcase, or a new one, when all are full.
- Positions persist in the same way as everything else (browser storage plus `data/journal.json`), and survive export and import.
- Palette stays maroon `#7A1F2B`, black `#1A1416`, beige `#F3EBDD`, plus warm wood browns drawn from the same family. Dark mode still works.

## Non-goals and anti-goals

- No free-form placement at pixel positions, no stacking books horizontally, no multiple rows of decoration.
- No keyboard way to *move* books (opening a book and the existing "Remove book" button on its page stay keyboard-accessible). Move-by-keyboard can be added later.
- No renaming or deleting bookcases in this version (add only).
- Not a polished mobile experience: on a narrow screen the bookcase scrolls sideways.
- Failure to avoid: a drag that silently loses or hides a book, a wrong drop that deletes without asking, or an old journal that opens with books missing.

## Constraints

- Plain HTML / CSS / JavaScript, no build step, no new dependencies, nothing to install. Windows `.bat` + PowerShell server unchanged.
- Existing journals must load: books with no position are laid out automatically.
- Cover colours are read in the browser from Open Library covers (they allow it: `access-control-allow-origin: *`). The app must work when a cover is missing or the colour can't be read.

## Approaches considered

| | What | Trade-off |
|---|---|---|
| **A. Custom pointer drag, fixed slots (chosen)** | Each shelf has fixed slots. A spine takes 1, a cover-out book takes 2. The book follows the pointer and snaps to free slots. | Most code, but a real "holding the book" feel, works with mouse and touch, can switch bookcases while dragging. |
| B. Browser built-in drag and drop | Same slots, browser handles the drag. | Little code, but only a faint ghost image, no touch, awkward tab switching. |
| C. Free placement | Drop anywhere, store x/y. | Most literal, but books overlap, no clear "full". |

The owner chose A.

## Design

### Data

- `settings.cases`: list of `{ id, name }`. Default: one case, "Bookcase 1".
- Each book gets `shelf: { case, row, slot }` (row 0 to 2, slot 0 to 23) and `spineColor` (a `#rrggbb` string or absent).
- Layout constants: **3 rows, 24 slots per row, slot width 36 px**. A book's width is 2 slots when its status is `reading`, otherwise 1. A bookcase therefore holds 72 spines.
- Old chapter-score fields remain in stored data and are ignored (unchanged from the previous change).

### Layout rules (pure logic, `js/shelf.js`)

- `placeNew(state, book)`: first free run of the book's width, scanning bookcases, rows, slots in order; if nothing is free anywhere, add "Bookcase N+1" and place it there.
- `canPlace(state, caseId, row, slot, width, ignoreId)`: slots are inside the row and not taken by another book.
- `ensureLayout(state)`: run on load and after import; any book without a valid position is placed with `placeNew`, in order of `addedAt`. Anything overlapping is re-placed.
- When a book's status changes so it needs more room (to `reading`) and the next slot is taken, it is moved to the first free run (same bookcase first) and a toast says so. Shrinking never needs a move.
- Moving a book to another bookcase by tab drop uses `placeNew` restricted to that bookcase; if that bookcase is full, nothing moves and a toast says it is full.
- Deleting removes the book and frees its slots.

### Spine colour (`js/spine.js`)

- When a book is added (and once, in the background, for existing books that have a cover but no `spineColor`), load the cover with `crossOrigin="anonymous"`, shrink it to a tiny canvas, pick the dominant colour (weighted towards saturated pixels, ignoring near-white and near-black), darken it about 18%, and store it.
- Text on the spine is beige or black depending on the colour's brightness.
- If the cover is missing or can't be read, the spine uses a colour from a small palette chosen from the book's id (maroon, black, deep maroon, dark brown, rose, tan). That fallback is not stored, so a later successful read still wins.
- Spine height and thickness vary a little by title and page count so the row doesn't look machine-made (builder's choice of exact numbers).

### The page (`js/pages/library.js`, rewritten)

- Header: title, "N books · M finished", "+ Add Book" button, and the library search box.
- "Continue reading" strip stays as it is today (not requested to change).
- Tabs row (bookcases), each tab showing `used/72` or a "Full" badge. While a search is active, tabs with matches show the match count.
- The bookcase: decoration shelf, three book shelves (dark back panel, plank, subtle wood grain), and a wooden base with the bin on the right, always visible, brightening while a book is held over it.
- Search dims books that don't match; it never hides or moves anything.
- Spines show title and author in a tooltip on hover (including status and star rating for finished books). Cover-out books show title and progress.
- Empty library: an empty bookcase with a message and an "Add your first book" button.
- Empty slots are drawn dashed only while a book is being dragged.
- The Library's old controls (status filter tabs, sort menu) and book cards (synopsis, stars) are removed; the synopsis and rating remain on the book page and Profile.

### Dragging (pointer events)

- Pointer down on a book starts a possible drag. Movement under 6 px counts as a click and opens the book.
- During a drag the book is lifted out and follows the pointer; valid drop gaps under it are highlighted. Hovering a bookcase tab for about 0.4 s switches to that bookcase. Releasing over a valid gap places the book; over a tab moves it to that bookcase's first free gap; over the bin asks "Remove this book?" and deletes on confirm; anywhere else, or Esc, puts it back.
- Positions are saved through the existing `save()`, so backups work as before.

### Files

- New: `js/shelf.js` (layout logic), `js/spine.js` (colour), CSS for the bookcase in `css/style.css`.
- Changed: `js/pages/library.js` (rewrite), `js/storage.js` (`shelf`, `spineColor`, `settings.cases`, run `ensureLayout`), `js/pages/add.js` (place the new book, start colour read), `js/pages/book.js` (status change to reading may need a move), `README.txt`, `PLAN.md`, and removal of the now-unused card/filter CSS.
- No server change.

### Testing

- `js/shelf.js` gets one runnable `assert` self-check (placing, full bookcase spill, collisions, reading widening).
- Browser walk-through on a scratch copy with seeded data: add books, drag into gaps, drag to another tab, drop on the bin (cancel and confirm), status change, search dimming, reload (positions kept), wipe storage (positions restored from the backup file), old journal without positions.

## Left to the builder

Exact spine sizes, wood and shadow styling, the reader / lamp / mug drawings (taken from the approved mockups), animation timings, tooltip styling, and the colour-reading details.
