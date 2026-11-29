import test from 'node:test';
import assert from 'node:assert/strict';
import { createDecorTextureLoader } from '../../src/presentation/viewport/decor-textures';

/** A page whose images load when told to. */
function page() {
  const images: { src: string; onload?: () => void; onerror?: () => void }[] = [];
  class Image { decoding = ''; onload?: () => void; onerror?: () => void; set src(value: string) { images.push(Object.assign(this, { url: value })); } }
  return { images, document: { defaultView: { Image } } as unknown as Document };
}
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

test('decor scans: one image and one GPU texture per scan, shared by every board that uses it', async () => {
  const { images, document } = page(), load = createDecorTextureLoader(document), got: unknown[] = [];
  const a = load('/oak.webp', t => got.push(t)), b = load('/oak.webp', t => got.push(t));
  assert.equal(images.length, 1, 'the scan is fetched once');
  images[0]!.onload!();
  assert.equal(got.length, 2); assert.equal(got[0], got[1], 'both boards draw the same texture');
  // A board made after the scan arrived gets it at once, without another fetch.
  const c = load('/oak.webp', t => got.push(t)); await tick();
  assert.equal(got.length, 3); assert.equal(got[2], got[0]); assert.equal(images.length, 1);
  let freed = 0; (got[0] as { addEventListener(type: string, fn: () => void): void }).addEventListener('dispose', () => freed++);
  a.dispose(); b.dispose(); c.dispose(); c.dispose();
  assert.equal(freed, 0, 'a scan nobody uses stays for a while');
  // Six more unused scans push it out.
  for (let i = 0; i < 6; i++) { const h = load(`/s${i}.webp`, () => {}); images.at(-1)!.onload!(); h.dispose(); }
  assert.equal(freed, 1, 'then its GPU texture is freed');
});

test('decor scans: a board disposed before its scan arrives is never handed it; a failed scan says so', async () => {
  const { images, document } = page(), load = createDecorTextureLoader(document);
  let given = 0, failed = 0;
  const early = load('/a.webp', () => given++); early.dispose();
  images[0]!.onload!();
  assert.equal(given, 0);
  load('/missing.webp', () => given++, () => failed++); images[1]!.onerror!();
  load('/missing.webp', () => given++, () => failed++); await tick();
  assert.equal(failed, 2); assert.equal(given, 0);
});
