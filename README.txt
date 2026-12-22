EX LIBRIS
=========

A personal library for tracking the books you read: tick off chapters
and keep notes, follow your progress, and rate the book when you finish it.
Book covers, synopses and chapter lists come from Open Library.


HOW TO START
------------
1. Double-click "Start Ex Libris.bat".
2. A small black window opens and the app opens in your web browser
   (address: http://localhost:8417).
3. Keep the black window open while you use the app.
4. To stop the app, close the black window.

If Windows shows a blue "Windows protected your PC" box the first time,
click "More info" and then "Run anyway".


WHERE IS MY DATA?
-----------------
- Your journal is saved in your browser AND copied to:
      data\journal.json   (inside this folder)
  after every change.
- A copy for each day is kept in data\backups (the last 7 days).
- If your browser data is ever cleared, just start the app again with the
  .bat file: it restores your journal from journal.json automatically.
- To move to another computer: copy this whole folder (including "data").
  You can also use Profile > Export journal / Import journal.


YOUR BOOKCASE
-------------
- The Library is a wooden bookcase. Books you are reading stand cover-out;
  everything else is a spine in the colour of its cover.
- Drag a book to any empty gap to move it. Drag it onto another bookcase tab
  (or hold it over the tab for a moment to switch) to move it there.
- Drag a book onto the bin in the base of the bookcase to remove it (you are
  asked first).
- Each bookcase holds 72 spines. When one is full, press "+ New bookcase".
  New books are placed in the first free gap automatically.
- Click the pencil next to the bookcase tab to rename the bookcase.
- Each shelf has a label plate on its wooden edge: click it (hover an empty
  one to see "+ Label") to name the shelf, for example a category like
  "Fantasy". Leave it empty to remove the label.
- Typing in the search box dims the books that don't match.


GENRES
------
- A book's genre is taken from Open Library when you add it. Books that have
  no genre yet are filled in automatically when the app opens (needs internet).
- Wrong guess? Change it any time with the Genre menu on the book's page.
- Profile shows a pie chart of the genres of the books you finished this year.
  Books with no genre show as "No genre".


GOOD TO KNOW
------------
- Searching and adding books needs an internet connection.
- The "Saved" dot in the top bar shows the backup is working. If it says
  "Backup off", close the browser tab and start the app with the .bat file.
- Use the same browser each time for the fastest start (any browser works,
  because the app loads from journal.json if needed).
- This launcher works on Windows only.


(c) 2026 Alvin Ong Gunawan. All rights reserved.
