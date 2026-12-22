# Ex Libris: Project Plan

A personal library website that runs on your own computer. Open Library provides book info (cover, title, synopsis, chapters). Everything you enter (ratings, progress, custom chapters) is saved in your browser **and** copied to a `journal.json` file in the app folder after every change. No database, nothing to install: you start it by double-clicking a `.bat` file.

---

> **Update:** per-chapter 1–10 scores, per-chapter read dates and everything built on them (chapter-score stats and hints) were removed. Chapters now have a read tick and an optional note only. Book ratings (1–5 stars) are unchanged. Sections below that mention chapter scores are out of date.

> **Update (names):** a bookcase can be renamed (pencil next to its tab) and each of its 3 shelves has an optional label (a category) on a plate on the plank. Stored in `settings.cases[i] = { id, name, shelves: [3 strings] }`, max 30 characters each; an empty bookcase name is refused, an empty shelf label clears it. Tests: `tests/names.browser.js`, plus Node checks in `tests/shelf.test.mjs`.

> **Update (bookcase, later):** the "Continue reading" strip and the progress bar on cover-out books were removed from the Library, and the bookcase now fills the same width as the search bar (slots are fluid: row width / 24). Progress is still shown on the book page and in the hover tooltip.

> **Update (bookcase):** the Library is now a wooden bookcase instead of a card grid. 3 shelves x 24 slots (72 spines) per bookcase; reading books are cover-out (2 slots wide) and everything else is a spine coloured from its cover. Books are dragged to a free gap, another bookcase tab, or the bin in the base. Positions live in each book (`shelf: {case,row,slot}`) and the list of bookcases in `settings.cases`. The status-filter tabs and sort menu were dropped; search dims non-matches. Design: `docs/superpowers/specs/2026-12-18-bookshelf-library-design.md`. Tests: `tests/` (Node: `shelf.test.mjs`, `spine.test.mjs`; browser: `drag.browser.js`, `reshelf.browser.js`).

## 1. Tech approach

| Item | Choice | Why |
|---|---|---|
| Frontend | Plain **HTML + CSS + JavaScript** (no framework, no build step) | Easy to run and edit. Nothing to install except a tiny local server |
| Main storage | **localStorage** (browser storage) | Fast, built in, no database. The app always reads from here first |
| Auto backup | **`data/journal.json`**, rewritten after every save | If browser storage gets wiped, the app restores itself from this file automatically |
| Book data | **Open Library API** (free, no key) | Search, synopsis, chapters, covers |
| Run locally | **`Start Ex Libris.bat`** → small built-in **PowerShell** server | Double-click to start. PowerShell comes with Windows, so there's nothing to install (no Node, no Python) |

> Alternative: if you'd rather use **React + Vite**, the plan stays the same. Only the code structure changes. See the open questions.

---

## 2. Pages

### 2.1 Library page (home)
The list of books you've added.

- **"Continue reading" strip** at the top: books with status `Reading`, each showing cover, progress bar and the next unread chapter ("Next: Chapter 8 – The Escape"). One click jumps to that chapter. Hidden when you're not reading anything.

- **Book cards** in a grid, each with:
  - Cover image (with a placeholder if none exists)
  - Title + author
  - Synopsis cut to **3 lines with "…"**
  - Status badge: `Want to Read` / `Reading` / `Finished`
  - Progress bar (e.g. `7 / 20 chapters, 35%`)
  - Your book rating (stars) if finished
- **Search bar**: filters your library instantly by title or author
- **Filter tabs**: All · Reading · Want to Read · Finished
- **Sort**: Recently added · Title A–Z · Rating · Progress
- **"+ Add Book"** button that opens Add Book
- **Empty state**: a friendly message plus a button to add your first book

### 2.2 Add Book (search Open Library)
- Search box (title, author or ISBN)
- Results list: cover, title, author, year
- **"Add to Library"** button on each result
  - Fetches the synopsis and chapters, then saves the book locally
  - Shows a loading state, then a "Added ✓" message
- Books already in your library show **"In Library"** instead

### 2.3 Book Detail page
**Header**
- Large cover, title, author, page count, full synopsis (with "Read more" if long)
- Status selector: Want to Read / Reading / Finished
- Progress ring or bar based on chapters read

**Chapters section**
- A list of chapters, each row showing:
  - ✅ Read checkbox
  - Chapter title
  - 🔢 **1–10 rating**: a row of 10 small numbered pills (click to set, click the same number again to clear). The chosen score shows as a maroon badge, e.g. `8/10`
  - 📝 Optional short note (expandable)
- Progress updates live as you tick chapters
- **Edit chapters** mode: add, rename, delete, reorder (drag or ↑↓ buttons)

**When no chapters are found (criteria 3)**
- Message: *"Open Library doesn't have the chapters for this book."*
- Two options:
  1. **Quick generate**: "How many chapters?" → creates `Chapter 1 … Chapter N`
  2. **Add manually**: type chapter names one by one (or paste a list, one per line)
- You can also replace chapters that Open Library did find

**Finish & rate the book**
- The **"Finish & Rate"** panel stays locked ("7 of 20 chapters read") until **all chapters are marked read**, then it unlocks and the page scrolls to it
- Unticking a chapter on a finished book moves it back to Reading (your rating is kept)
- Book rating: **1–5 stars with half stars** (0.5 to 5, click the left half of a star for .5) + an optional short review
- Shows your average chapter score as a hint while you rate (e.g. "Your chapters averaged 7.8/10")
- The finish date is saved automatically (and can be edited)

**Other actions**
- Edit the page count (if Open Library's is missing or wrong)
- Remove the book from the library (asks you to confirm first)

### 2.4 Profile page (criteria 7)
**Reading goal**
- Set a goal for the year (e.g. "24 books in 2026"), editable anytime
- Progress ring: `9 / 24 books`, plus "on track" / "2 books behind" based on today's date

**Stats cards**
- 📚 Books finished
- 📖 Currently reading
- 📄 **Total pages read** = page counts of finished books **+ estimated pages for books you're reading** (`pages × chapter progress`)
- ⭐ Average book rating (out of 5)
- 🔢 Average chapter score (out of 10)
- ✔️ Chapters read

**Top rated books**
- Top 5 finished books by your rating (cover, title, stars). Ties are broken by average chapter score

**Extras (light)**
- Genre pie chart: share of books finished this year, by genre (replaced the monthly bar chart)
- Recently finished list

**Data section**
- **Backup status**: "✓ Backed up to journal.json · 2 min ago" (or a warning if the backup file isn't reachable)
- **Export journal** (`.json` download, e.g. to move to another computer)
- **Import journal** (restore from a file)
- Reset all data (asks you to confirm first)

---

## 3. Open Library integration

| Need | Endpoint |
|---|---|
| Search books | `https://openlibrary.org/search.json?q={query}&fields=key,title,author_name,cover_i,first_publish_year,number_of_pages_median,edition_key&limit=20` |
| Synopsis | `https://openlibrary.org{workKey}.json` → `description` (can be a string **or** `{ value: "..." }`) |
| Chapters | `https://openlibrary.org{workKey}/editions.json?limit=50` → first edition with `table_of_contents` |
| Page count | Edition `number_of_pages`, otherwise the search's `number_of_pages_median` |
| Cover | `https://covers.openlibrary.org/b/id/{cover_i}-M.jpg` (L for the detail page) |

**How chapters are picked**
1. Get the work's editions.
2. Prefer English editions that have a `table_of_contents`.
3. Normalize entries (some are objects `{title, pagenum}`, some are plain strings) and drop empty ones.
4. If none are found, mark the book as "no chapters" and show the manual options.

**Being polite to the API**
- Book data is fetched **once** when you add a book, then cached locally. The library and profile pages make no API calls.
- Search is debounced (waits **300 ms** after you stop typing).
- Use the cover **ID** (not ISBN) for images to avoid cover rate limits.

---

## 4. Data model (saved in localStorage)

```json
{
  "version": 1,
  "updatedAt": "2026-12-18T10:05:00Z",
  "settings": { "theme": "light", "goals": { "2026": 24 } },
  "books": [
    {
      "id": "OL45804W",
      "title": "Fantastic Mr. Fox",
      "authors": ["Roald Dahl"],
      "coverId": 6498519,
      "synopsis": "The story of ...",
      "pages": 96,
      "status": "reading",
      "addedAt": "2026-12-18T10:00:00Z",
      "startedAt": "2026-12-18",
      "finishedAt": null,
      "rating": null,
      "review": "",
      "chaptersSource": "openlibrary",
      "chapters": [
        { "id": "c1", "title": "The Three Farmers", "read": true, "rating": 8, "note": "Great intro", "readAt": "2026-12-18" },
        { "id": "c2", "title": "Mr. Fox", "read": false, "rating": null, "note": "" }
      ]
    }
  ]
}
```

- Chapter `rating`: whole number 1–10, or `null`
- Book `rating`: 0.5–5 in steps of 0.5, or `null`
- `settings.theme`: `"light"` | `"dark"`; `settings.goals`: one goal per year
- `chaptersSource`: `"openlibrary"` | `"manual"` | `"generated"`
- `updatedAt`: set on every save, used to tell which copy (browser or file) is newer
- Progress = `chapters read ÷ total chapters` (worked out each time, not stored)
- Pages read (in-progress book) ≈ `pages × progress`

---

## 5. Running the app & automatic backup

### 5.1 Starting it (for someone who doesn't code)
1. Double-click **`Start Ex Libris.bat`**.
2. A small black window opens saying *"Ex Libris is running. Close this window to stop."*
3. Your browser opens at `http://localhost:8417` automatically.
4. To stop, close the black window.

What the `.bat` does behind the scenes:
- Runs `server.ps1` with PowerShell (`-ExecutionPolicy Bypass`, so no settings need changing)
- Always uses the **same port (8417)**. This matters because browser storage is tied to the address, so a changing port would look like "empty storage"
- If port 8417 is already in use (e.g. the app is already running), it just opens the browser instead of starting a second copy
- Creates the `data/` folder on first run

### 5.2 What the tiny server does
`server.ps1` (about 100 lines, uses Windows' built-in `HttpListener`):

| Request | Action |
|---|---|
| `GET /…` | Serves the website files (`index.html`, `css/`, `js/`) |
| `GET /api/journal` | Returns `data/journal.json` (or "not found" on the first run) |
| `POST /api/journal` | Saves the journal to `data/journal.json` |

- Listens on `localhost` only, so nobody else on your network can reach it
- **Safe writes**: writes to `journal.tmp` first, then swaps it in, so a crash mid-save can't corrupt the file
- **Daily snapshots**: also keeps `data/backups/journal-YYYY-MM-DD.json`, the last 7 days, in case you ever need to go back

### 5.3 Save flow (after every change)
1. Update the data in memory, set `updatedAt`
2. Write to **localStorage** right away
3. Send to the server → `data/journal.json` (waits **300 ms** after your last click, so rating 5 chapters quickly means 1 file write, not 5)
4. Update the "Backed up" indicator. If the server can't be reached (e.g. the page was opened without the `.bat`), show a small maroon warning: *"Backup file not connected"*

### 5.4 Load flow (when the app opens)
1. Read **localStorage**
2. If it's **empty or broken** → load `data/journal.json` from the server, put it back into localStorage, show a toast: *"Restored your journal from backup file"*
3. If both are empty → first-time welcome screen

4. If both exist but `journal.json` is **newer** (e.g. you used a different browser, or restored a backup), use the file and copy it into localStorage. Otherwise the browser copy is used.

### 5.5 Limits to know
- **Windows only** (the `.bat` and PowerShell server). A Mac/Linux starter could be added later if needed
- Book covers load from the internet. Your journal data stays on your computer
- Searching and adding new books needs internet. Reading your library and rating chapters work offline once the app is running

---

## 6. Design

**Palette**

| Role | Color | Hex |
|---|---|---|
| Primary (maroon) | buttons, active tabs, stars, progress | `#7A1F2B` |
| Maroon dark (hover) | | `#5C1520` |
| Black | text, header/nav | `#1A1416` |
| Beige (background) | page background | `#F3EBDD` |
| Beige light (cards) | card surface | `#FBF7F0` |
| Beige dark (borders, muted) | dividers, placeholders | `#DCCDB5` |
| Muted text | | `#6B5F5A` |

**Dark mode** (toggle 🌙/☀️ in the nav, remembered in settings)

| Role | Hex |
|---|---|
| Background (near black) | `#141012` |
| Cards | `#1F191B` |
| Text (beige) | `#EFE4D2` |
| Muted text | `#A89A90` |
| Primary (lighter maroon, readable on dark) | `#B23A48` |
| Borders | `#3A2F31` |

**Style**
- Library / bookshelf feel: a serif font for titles (e.g. *Playfair Display* or *Lora*), a clean sans-serif for body text (e.g. *Inter*)
- Cards with soft shadows, rounded corners, slight lift on hover
- Black top nav with beige text and a maroon underline on the active page
- Book cover placeholder: maroon block with the title in beige serif text

**UX details**
- Responsive: 4–5 columns on desktop, 2 on mobile
- Loading skeletons while searching
- Toast messages ("Book added", "Chapter rated", "Saved")
- Auto-save on every change, so there's no Save button to forget
- Keyboard friendly: Enter to search, Esc to close dialogs
- Confirmation before deleting anything
- Clear empty states on every page

---

## 7. File structure

```
reading-journal/
├── Start Ex Libris.bat   # ← double-click this
├── server.ps1                  # tiny local server + saves journal.json
├── index.html                  # app shell + nav
├── css/
│   └── style.css               # palette, layout, components
├── js/
│   ├── app.js                  # router (#/library, #/book/:id, #/add, #/profile)
│   ├── storage.js              # localStorage + journal.json sync, export/import
│   ├── openlibrary.js          # search, synopsis, chapters, covers
│   ├── pages/
│   │   ├── library.js
│   │   ├── add.js
│   │   ├── book.js
│   │   └── profile.js
│   └── ui.js                   # stars, progress bar, toast, modal helpers
├── data/                       # created on first run
│   ├── journal.json            # auto backup (updated after every save)
│   └── backups/                # daily snapshots, last 7 days
└── README.txt                  # plain-language "how to start" guide
```

Navigation uses URL hashes (`#/book/OL45804W`), so the browser back button works and no server routing is needed.

---

## 8. Build steps

1. **Base**: `.bat` launcher + `server.ps1`, layout, nav, palette, routing, storage with `journal.json` sync + export/import
2. **Add Book**: Open Library search, fetch synopsis and chapters, save
3. **Library page**: cards, 3-line synopsis, search/filter/sort, progress
4. **Book Detail**: chapter list, read toggle, chapter rating and notes, status
5. **Manual chapters**: generate N, add/rename/delete/reorder, paste a list
6. **Finish & rate**: book rating, review, finish date
7. **Profile page**: reading goal, stats, pages read, top rated, monthly chart
8. **Polish**: dark mode, "Continue reading" strip, responsive, empty states, loading, toasts, testing with real books, testing restore (wipe storage → app reloads from `journal.json`)

---

## 9. Decisions

| # | Topic | Decision |
|---|---|---|
| 1 | Framework | Plain HTML / CSS / JavaScript (no build step, works with the `.bat`) |
| 2 | Chapter rating | **1–10** |
| 3 | Book rating | **1–5 stars with half stars** |
| 4 | Finishing | Book rating **unlocks only after all chapters are read**. The "Finish & Rate" panel then pops up automatically |
| 5 | Pages read | Finished books + **estimated pages for books in progress** |
| 6 | Extras | **All**: yearly reading goal, chapter notes, dark mode, "Continue reading" strip |
| 7 | Newer file wins | **Yes**: if `journal.json` is newer than browser storage, use the file |
| 8 | Daily snapshots | Keep **7 days** |

> **Update, genres:** each book has one `genre` (fixed list in `js/genre.js`, or none). It is guessed from Open Library subjects when the book is added and can be changed in the Genre picker on the book page. The Profile pie counts books finished this year; books without a genre show as "No genre".
> Books with no genre are filled in from Open Library in the background when the app opens (`js/backfill.js`). Tags that match no genre give "Other"; a book with no tags is retried next time.
