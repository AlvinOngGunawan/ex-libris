// Run: node tests/genre.test.mjs  (prints "genre: ok" when everything passes)
import assert from 'node:assert/strict';
import { GENRES, NO_GENRE, validGenre, genreFromSubjects, guessGenre, genreShares, pieGradient } from '../js/genre.js';

let count = 0;
const check = (name, fn) => { try { fn(); count++; } catch (e) { console.error(`FAIL: ${name}\n`, e.message); process.exitCode = 1; } };

check('subjects pick the matching genre', () => {
  assert.equal(genreFromSubjects(['Hobbits', 'Fantasy fiction', 'Dragons', 'Fiction']), 'Fantasy');
  assert.equal(genreFromSubjects(['Science fiction', 'Fiction']), 'Science Fiction');
  assert.equal(genreFromSubjects(['Detective and mystery stories']), 'Mystery & Thriller');
  assert.equal(genreFromSubjects(['Biography', 'Authors, English']), 'Biography');
});
check('the genre most subjects agree on wins', () => {
  assert.equal(genreFromSubjects(['Love stories', 'Fantasy', 'Magic', 'Wizards']), 'Fantasy');
});
check('no clue means no genre (null), never a crash', () => {
  assert.equal(genreFromSubjects(['Fiction', 'Hobbits']), null);
  assert.equal(genreFromSubjects([]), null);
  assert.equal(genreFromSubjects(undefined), null);
  assert.equal(genreFromSubjects([null, 5, {}]), null);
});
check('validGenre accepts only known genres', () => {
  assert.equal(validGenre('Fantasy'), 'Fantasy');
  assert.equal(validGenre('Cooking'), null);
  assert.equal(validGenre(undefined), null);
  assert.ok(GENRES.includes('Other'));
});
check('shares count books, biggest first, percentages add up to 100', () => {
  const books = [{ genre: 'Fantasy' }, { genre: 'Fantasy' }, { genre: 'Romance' }, { genre: null }, { genre: 'Horror' }, { genre: 'Horror' }, { genre: 'Horror' }];
  const s = genreShares(books);
  assert.deepEqual(s.map(x => [x.genre, x.count]), [['Horror', 3], ['Fantasy', 2], ['Romance', 1], [NO_GENRE, 1]]);
  assert.equal(s.reduce((n, x) => n + x.pct, 0), 100);
});
check('three equal genres still add up to 100', () => {
  const s = genreShares([{ genre: 'Fantasy' }, { genre: 'Romance' }, { genre: 'Horror' }]);
  assert.equal(s.reduce((n, x) => n + x.pct, 0), 100);
});
check('no books gives no shares', () => assert.deepEqual(genreShares([]), []));
check('pie gradient covers the whole circle', () => {
  const g = pieGradient(genreShares([{ genre: 'Fantasy' }, { genre: 'Romance' }]));
  assert.match(g, /^conic-gradient\(/);
  assert.match(g, /50%/);
  assert.match(g, /100%\)$/);
});

check('guessGenre: tags but no match means Other; no tags means null (try again later)', () => {
  assert.equal(guessGenre(['Fantasy fiction']), 'Fantasy');
  assert.equal(guessGenre(['Fiction', 'Hobbits']), 'Other');
  assert.equal(guessGenre([]), null);
  assert.equal(guessGenre(undefined), null);
});

if (!process.exitCode) console.log(`genre: ok (${count} checks)`);
