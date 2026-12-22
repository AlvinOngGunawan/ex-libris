// Run: node tests/spine.test.mjs  (prints "spine: ok" when everything passes)
import assert from 'node:assert/strict';
import { dominantFromPixels, shade, textColorFor, fallbackColor, spineColorFor, ensureSpineColors } from '../js/spine.js';

const PALETTE = ['#7A1F2B', '#1A1416', '#5C1520', '#3E241D', '#B23A48', '#DCCDB5'];
let count = 0;
const check = (name, fn) => { try { fn(); count++; } catch (e) { console.error(`FAIL: ${name}\n`, e.message); process.exitCode = 1; } };
const pixels = (n, rgb) => Array.from({ length: n }).flatMap(() => [...rgb, 255]);

check('dominant colour ignores a white border and finds the red', () => {
  const data = [...pixels(300, [255, 255, 255]), ...pixels(500, [200, 30, 40])];
  const rgb = dominantFromPixels(data);
  assert.deepEqual(rgb, [200, 30, 40]);
});

check('all white or all black gives null', () => {
  assert.equal(dominantFromPixels(pixels(50, [255, 255, 255])), null);
  assert.equal(dominantFromPixels(pixels(50, [0, 0, 0])), null);
});

check('a saturated colour beats a larger grey area', () => {
  const rgb = dominantFromPixels([...pixels(120, [128, 128, 128]), ...pixels(100, [20, 80, 200])]);
  assert.ok(rgb[2] > rgb[0] && rgb[2] > rgb[1], `expected bluish, got ${rgb}`);
});

check('shade darkens by 18% as #rrggbb', () => {
  assert.equal(shade([200, 30, 40]), '#a41921');
});

check('textColorFor: light text on maroon, dark text on tan', () => {
  assert.equal(textColorFor('#7A1F2B'), '#F3EBDD');
  assert.equal(textColorFor('#DCCDB5'), '#1A1416');
});

check('fallbackColor is stable and inside the palette', () => {
  assert.ok(PALETTE.includes(fallbackColor('OL1W')));
  assert.equal(fallbackColor('OL1W'), fallbackColor('OL1W'));
  assert.ok(PALETTE.includes(fallbackColor('')));
});

check('spineColorFor uses the stored colour, else the fallback', () => {
  assert.equal(spineColorFor({ id: 'x', spineColor: '#112233' }), '#112233');
  assert.equal(spineColorFor({ id: 'x', spineColor: null }), fallbackColor('x'));
});

// ensureSpineColors never throws and skips what it can't read (Node has no Image, like an unreadable cover)
let called = 0;
await ensureSpineColors([{ id: 'a', coverId: null }, { id: 'b', coverId: 5, spineColor: '#112233' }, { id: 'c', coverId: 5 }], () => { called++; });
check('ensureSpineColors: no cover / already coloured / unreadable cover -> no change callback', () => {
  assert.equal(called, 0);
});

if (!process.exitCode) console.log(`spine: ok (${count} checks)`);
