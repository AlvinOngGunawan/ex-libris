// Open Library: search, synopsis, chapters, covers. Free, no key.
import { guessGenre } from './genre.js';

const BASE = 'https://openlibrary.org';
const COVERS = 'https://covers.openlibrary.org';

export function coverUrl(coverId, size = 'M') {
  if (!coverId) return null;
  return `${COVERS}/b/id/${coverId}-${size}.jpg?default=false`;
}

async function getJson(url, signal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Open Library returned ${res.status}`);
  return res.json();
}

/** Search books by title, author or ISBN. */
export async function searchBooks(query, signal) {
  const q = query.trim();
  const isbn = q.replace(/[-\s]/g, '');
  const param = /^(\d{9}[\dXx]|\d{13})$/.test(isbn) ? `isbn=${isbn}` : `q=${encodeURIComponent(q)}`;
  const fields = 'key,title,author_name,cover_i,first_publish_year,number_of_pages_median';
  const data = await getJson(`${BASE}/search.json?${param}&fields=${fields}&limit=20`, signal);
  return (data.docs || [])
    .filter(d => d.key && d.title)
    .map(d => ({
      id: d.key.replace('/works/', ''),
      workKey: d.key,
      title: d.title,
      authors: d.author_name || [],
      coverId: d.cover_i || null,
      year: d.first_publish_year || null,
      pages: d.number_of_pages_median || 0,
    }));
}

function cleanDescription(desc) {
  let text = typeof desc === 'string' ? desc : (desc && desc.value) || '';
  text = text.split(/\r?\n-{3,}/)[0];                    // drop "----------" footers
  text = text.replace(/^\s*\[\d+\]:.*$/gm, '');          // drop link reference lines
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');   // [text](url) -> text
  text = text.replace(/\[([^\]]+)\]\[\d+\]/g, '$1');     // [text][1] -> text
  text = text.replace(/\(\[source\]\)/gi, '');
  return text.replace(/\n{3,}/g, '\n\n').trim();
}

function tocEntryTitle(e) {
  if (typeof e === 'string') return e.trim();
  if (!e || typeof e !== 'object') return '';
  const label = (e.label || '').trim();
  const title = (e.title || '').trim();
  if (label && title && !title.toLowerCase().startsWith(label.toLowerCase())) {
    return `${label}${/[.:]$/.test(label) ? '' : ':'} ${title}`;
  }
  return title || label;
}

export function normalizeToc(toc) {
  if (!Array.isArray(toc)) return [];
  const items = toc
    .map(e => ({ title: tocEntryTitle(e), level: (e && typeof e === 'object' && Number(e.level)) || 0 }))
    .filter(e => e.title && !/^-+$/.test(e.title));
  // Normalize levels so the top level is 0.
  const min = items.length ? Math.min(...items.map(i => i.level)) : 0;
  return items.map(i => ({ title: i.title, level: Math.min(2, i.level - min) }));
}

function pickEdition(editions) {
  const withToc = editions.filter(e => normalizeToc(e.table_of_contents).length > 0);
  const isEng = e => (e.languages || []).some(l => l.key === '/languages/eng');
  const best = withToc.filter(isEng).sort((a, b) => normalizeToc(b.table_of_contents).length - normalizeToc(a.table_of_contents).length)[0]
    || withToc[0] || null;
  return best;
}

/** Get synopsis, chapters, pages and cover for a search result. */
export async function getBookDetails(result) {
  const [work, editionsRes] = await Promise.all([
    // No .catch: if Open Library fails, adding the book fails (the user can retry) instead of saving an empty book.
    getJson(`${BASE}${result.workKey}.json`),
    getJson(`${BASE}${result.workKey}/editions.json?limit=100`),
  ]);
  const editions = editionsRes.entries || [];
  const edition = pickEdition(editions);
  const chapters = edition ? normalizeToc(edition.table_of_contents) : [];

  let pages = (edition && edition.number_of_pages) || result.pages || 0;
  if (!pages) {
    const withPages = editions.find(e => e.number_of_pages);
    pages = withPages ? withPages.number_of_pages : 0;
  }

  const coverId = result.coverId || (work.covers || []).find(c => c > 0) || null;

  return {
    id: result.id,
    title: result.title || work.title || 'Untitled',
    authors: result.authors,
    coverId,
    year: result.year,
    synopsis: cleanDescription(work.description),
    pages,
    chapters,
    genre: guessGenre(work.subjects), // a guess; can be changed on the book page
  };
}

/** Just the genre of a work (for books added before genres existed). Throws if Open Library can't be reached. */
export async function fetchGenre(id) {
  return guessGenre((await getJson(`${BASE}/works/${encodeURIComponent(id)}.json`)).subjects);
}
