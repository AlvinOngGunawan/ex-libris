// Genres: a short fixed list, guessed from Open Library subjects when a book is added, editable on the book page.
export const GENRES = ['Fantasy', 'Science Fiction', 'Mystery & Thriller', 'Romance', 'Horror', 'Historical', 'Classics', 'Biography', 'Self-help', 'Non-fiction', 'Other'];
export const NO_GENRE = 'No genre';

export const GENRE_COLORS = {
  'Fantasy': '#7A1F2B', 'Science Fiction': '#2F6F7E', 'Mystery & Thriller': '#3E3A4D', 'Romance': '#D4798A',
  'Horror': '#A8461F', 'Historical': '#B8893B', 'Classics': '#6E5B3A', 'Biography': '#5E7F4F',
  'Self-help': '#8C6BB1', 'Non-fiction': '#4F7CAC', 'Other': '#8F8580', [NO_GENRE]: '#CFC4B4',
};

// Order matters only for ties: the first genre listed wins.
const RULES = [
  ['Fantasy', /fantas|wizard|dragon|magic|fairy/i],
  ['Science Fiction', /science fiction|sci-fi|dystopia|space|robot|alien/i],
  ['Mystery & Thriller', /mystery|detective|thriller|crime|suspense|spy/i],
  ['Romance', /romance|love stor/i],
  ['Horror', /horror|ghost|vampire|supernatural/i],
  ['Historical', /historical|history|war\b/i],
  ['Classics', /classic/i],
  ['Biography', /biograph|memoir|autobiograph/i],
  ['Self-help', /self-help|self help|personal development|success|habit/i],
  ['Non-fiction', /non-?fiction|essays|science$|philosophy|psycholog|econom/i],
];

export const validGenre = (g) => (GENRES.includes(g) ? g : null);

export function genreFromSubjects(subjects) {
  const tally = new Map();
  for (const s of Array.isArray(subjects) ? subjects : []) {
    if (typeof s !== 'string') continue;
    const hit = RULES.find(([, re]) => re.test(s));
    if (hit) tally.set(hit[0], (tally.get(hit[0]) || 0) + 1);
  }
  let best = null;
  for (const [g] of RULES) if (tally.has(g) && (!best || tally.get(g) > tally.get(best))) best = g;
  return best;
}

/** Best guess for the Library: a match, else Other if the book has tags, else null (no data yet, try again later). */
export const guessGenre = (subjects) => genreFromSubjects(subjects) || (Array.isArray(subjects) && subjects.length ? 'Other' : null);

/** [{genre, count, pct}] biggest first; pct are whole numbers that add up to exactly 100. */
export function genreShares(books) {
  const counts = new Map();
  for (const b of books) { const g = validGenre(b.genre) || NO_GENRE; counts.set(g, (counts.get(g) || 0) + 1); }
  const rank = (g) => (g === NO_GENRE ? GENRES.length : GENRES.indexOf(g));
  const rows = [...counts].map(([genre, count]) => ({ genre, count, pct: Math.floor(count * 100 / books.length) }))
    .sort((a, b) => b.count - a.count || rank(a.genre) - rank(b.genre));
  // Hand the leftover points to the biggest remainders (largest-remainder method).
  let left = rows.length ? 100 - rows.reduce((n, r) => n + r.pct, 0) : 0;
  [...rows].sort((a, b) => (b.count * 100 % books.length) - (a.count * 100 % books.length)).forEach(r => { if (left > 0) { r.pct++; left--; } });
  return rows;
}

export function pieGradient(shares) {
  let at = 0;
  const stops = shares.map(s => { const from = at; at += s.pct; return `${GENRE_COLORS[s.genre]} ${from}% ${at}%`; });
  return `conic-gradient(${stops.join(', ')})`;
}
