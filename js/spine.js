// Spine colours: a finished book's spine keeps its cover's main colour.
// The pure parts run in Node (tests/spine.test.mjs); only readCoverColor touches the DOM.
import { coverUrl } from './openlibrary.js';

const PALETTE = ['#7A1F2B', '#1A1416', '#5C1520', '#3E241D', '#B23A48', '#DCCDB5'];
const READ_TIMEOUT_MS = 8000;

/** Main colour of an RGBA pixel array: ignores near-white / near-black, favours saturated pixels. */
export function dominantFromPixels(rgba) {
  const buckets = new Map();
  for (let i = 0; i + 2 < rgba.length; i += 4) {
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const light = (max + min) / 510;
    if (light > 0.9 || light < 0.08) continue;
    const weight = 0.3 + (max ? (max - min) / max : 0);
    const key = `${r >> 5},${g >> 5},${b >> 5}`;
    const o = buckets.get(key) || { w: 0, r: 0, g: 0, b: 0 };
    o.w += weight; o.r += r * weight; o.g += g * weight; o.b += b * weight;
    buckets.set(key, o);
  }
  let best = null;
  for (const o of buckets.values()) if (!best || o.w > best.w) best = o;
  return best ? [Math.round(best.r / best.w), Math.round(best.g / best.w), Math.round(best.b / best.w)] : null;
}

/** Darken by 18% so the spine sits well in the dark wood. */
export function shade(rgb) {
  return '#' + rgb.map(v => Math.round(v * 0.82).toString(16).padStart(2, '0')).join('');
}

export function textColorFor(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 0.55 * 255 ? '#1A1416' : '#F3EBDD';
}

/** A stable colour from the palette for books with no cover colour. */
export function fallbackColor(id) {
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

export const spineColorFor = (book) => book.spineColor || fallbackColor(book.id);

/** Read the cover in the browser. Resolves a #rrggbb string, or null if it can't be read. */
export function readCoverColor(coverId) {
  return new Promise(resolve => {
    try {
      const url = coverUrl(coverId, 'S');
      if (!url) return resolve(null);
      const timer = setTimeout(() => resolve(null), READ_TIMEOUT_MS);
      const done = (v) => { clearTimeout(timer); resolve(v); };
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onerror = () => done(null);
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = 24; c.height = 36;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, 24, 36);
          const rgb = dominantFromPixels(ctx.getImageData(0, 0, 24, 36).data);
          done(rgb ? shade(rgb) : null);
        } catch { done(null); }
      };
      img.src = url;
    } catch { resolve(null); }
  });
}

/** One-time colour pass for books that have a cover but no stored colour. Never throws. */
export async function ensureSpineColors(books, onChange) {
  for (const book of books) {
    if (!book.coverId || book.spineColor) continue;
    const color = await readCoverColor(book.coverId);
    if (color) { book.spineColor = color; onChange(book); }
  }
}
