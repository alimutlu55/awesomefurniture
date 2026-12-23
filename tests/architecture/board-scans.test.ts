import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { boardScan } from '../../src/furniture/domain/materials/board-scans';
import { decorCatalog, getDecor } from '../../src/catalogue/domain/materials/decor-catalog';
import { createDecorMaterial } from '../../src/view-3d/presentation/cabinet-materials';

const boards = new URL('../../public/textures/boards/', import.meta.url);

test('sharp scans: every scanned decor has its larger file, or is listed as large already; no file is left over', () => {
  const wanted = new Set<string>();
  for (const { id, pbr } of decorCatalog) {
    const sharp = pbr.textureUrl && boardScan(pbr.textureUrl);
    if (!sharp) continue;
    const name = sharp.split('/').pop()!;
    wanted.add(name);
    assert.ok(existsSync(new URL(name, boards)), `${id}: add public/textures/boards/${name} (twice the everyday scan), or list its scan in board-scans.ts as large already`);
  }
  assert.deepEqual(readdirSync(boards).filter(name => !wanted.has(name)), []);
});

test('sharp scans: a business\'s own scan has none', () => {
  assert.equal(boardScan('/_businesses/acme/textures/oak.webp'), undefined);
});

test('sharp scans: a board shows the everyday scan first, then the sharp one, and lets go of both', () => {
  const asked: { url: string; ready: (t: THREE.Texture) => void; disposed: number }[] = [];
  const decorTexture = (url: string, ready: (t: THREE.Texture) => void) => {
    const scan = { url, ready, disposed: 0 };
    asked.push(scan);
    return { dispose() { scan.disposed++; } };
  };
  const M = (color: string, options?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color, ...options });
  const sku = getDecor(PLATFORM_STUDIO, 'egger-h1318-st10'), material = createDecorMaterial({ M, decorTexture } as unknown as Parameters<typeof createDecorMaterial>[0], sku);
  assert.deepEqual(asked.map(a => a.url), [sku.pbr.textureUrl], 'the sharp scan waits for the everyday one');
  const small = new THREE.Texture(), large = new THREE.Texture();
  asked[0]!.ready(small);
  assert.equal(material.map, small);
  assert.equal(asked[1]!.url, '/textures/boards/egger-h1318-st10.webp');
  const compiled = material.version;
  asked[1]!.ready(large);
  assert.equal(material.map, large);
  assert.equal(material.version, compiled, 'the surface is not compiled again');
  assert.equal(asked[0]!.disposed, 1, 'the everyday scan is let go');
  material.dispose();
  assert.equal(asked[1]!.disposed, 1);
});
