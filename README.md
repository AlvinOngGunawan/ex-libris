# Ex Libris

A personal library for the books you read. Search a book, tick off its chapters, keep notes, rate it when you finish, and see your reading stats. Covers, synopses, chapter lists and genres come from [Open Library](https://openlibrary.org).

Plain HTML, CSS and JavaScript. No build step, no dependencies, no account.

## Features

- **Bookcase Library.** Wooden bookcases with a reader, lamp and mug. Books you are reading stand cover-out; everything else is a spine coloured from its cover.
  - Drag a book to an empty gap, onto another bookcase tab, or onto the bin to remove it.
  - Each bookcase holds 72 spines, and a new one is added when it is full.
  - Rename a bookcase with the pencil, and name each shelf with a label plate (for example a category).
  - Search dims the books that don't match.
- **Add a book.** Search Open Library by title, author or ISBN. The cover, synopsis, page count, chapters and genre are fetched for you.
- **Book page.** Tick chapters, write a note per chapter (the pencil), set the status, and rate the book (half stars) once every chapter is read.
- **Genres.** Taken from Open Library when you add a book. Books without one are filled in automatically when the app opens. Change a wrong guess in the Genre menu on the book page.
- **Profile.** Yearly reading goal, books and pages read, average rating, top rated, recently finished, and a pie chart of the genres you finished this year.
- **Safe data.** Saved in your browser and copied to `data/journal.json` after every change, with daily backups of the last 7 days. Export and import from the Profile page.
- **Light and dark mode.**

## Run it

Windows only (the launcher is PowerShell). You need a web browser and an internet connection for searching and adding books. Node is not needed.

1. Double-click **`Start Ex Libris.bat`**.
2. The app opens at <http://localhost:8417>. Keep the black window open while you use it, and close it to stop.

If Windows shows "Windows protected your PC" the first time, click **More info** then **Run anyway**.

## Your data

- Browser storage is the main copy; `data/journal.json` is the automatic backup, and `data/backups/` keeps one copy per day for 7 days.
- If browser data is cleared, start the app again with the `.bat` file and it restores from `journal.json`.
- To move to another computer, copy the whole folder including `data/`, or use **Profile → Export journal / Import journal**.

## Project layout

```
index.html            page shell
css/style.css         all styles (maroon / black / beige palette, light + dark)
js/app.js             router, theme, backup indicator
js/storage.js         journal state, localStorage + journal.json sync
js/openlibrary.js     Open Library search, details, genre
js/genre.js           genre list, subject mapping, pie chart maths
js/backfill.js        fills missing genres in the background
js/shelf.js           bookcase layout, placement, names
js/spine.js           spine colour from the cover
js/ui.js              shared UI helpers
js/pages/             library, add, book, profile
server.ps1            small local server + backup writer (port 8417)
tests/                tests (see below)
PLAN.md               original plan and decisions
```

## Tests

Logic tests run with Node:

```
node tests/shelf.test.mjs
node tests/spine.test.mjs
node tests/genre.test.mjs
```

The `*.browser.js` tests run inside the app page on a **scratch copy** of the folder (they overwrite the journal), never on your real `data/`. Import one from the browser console, for example:

```js
const t = await import('/tests/names.browser.js?v=' + Date.now()); await t.run();
```

## Credits

Book data and covers by [Open Library](https://openlibrary.org).

&copy; 2026 Alvin Ong Gunawan. All rights reserved.
