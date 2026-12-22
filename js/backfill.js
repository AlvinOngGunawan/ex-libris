// Fill in the genre of books that have none, from Open Library. Runs in the background on app start.
import { getState, update } from './storage.js';
import { fetchGenre } from './openlibrary.js';

const GIVE_UP_AFTER = 3; // failures in a row (offline / Open Library down): try again next time the app opens

export async function backfillGenres(fetchOne = fetchGenre) {
  let filled = 0, failures = 0;
  for (const { id } of getState().books.filter(b => !b.genre)) {
    let g;
    try { g = await fetchOne(id); failures = 0; } catch { if (++failures >= GIVE_UP_AFTER) break; continue; }
    if (!g) continue;
    update(s => { const b = s.books.find(x => x.id === id); if (b && !b.genre) b.genre = g; }); // never overwrite a genre set meanwhile
    filled++;
  }
  return filled;
}
