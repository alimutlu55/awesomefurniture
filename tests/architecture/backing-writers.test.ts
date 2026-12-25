import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';

/**
 * B72: `withBacking` (`catalogue/domain/make/backing-stock.ts`) is the only writer of a piece's `backingDecorId`, so the drawers'
 * bottom stock is always saved with it. Read from the sources, as the architecture checks do: any `backingDecorId:` or
 * `backingDecorId =` outside the allowed places fails, as does a write through `materialZoneFields` that could reach the
 * backing.
 */
const ROOT = new URL('../../', import.meta.url).pathname;
const ALLOWED: Record<string, RegExp> = {
  'src/catalogue/domain/make/backing-stock.ts': /./,
  // The saved shape: the type and the schema.
  'src/design/domain/wardrobe/material-choices.ts': /^\s*backingDecorId\?: string \| undefined;$/,
  'src/saving/infrastructure/serialization/materials-schema.ts': /backingDecorId: decorId\('backing'\)\.optional\(\)/,
  // The designer palettes' data (each names a backing; applyDesignerPalette writes it through withBacking).
  'src/catalogue/domain/materials/designer-palettes.ts': /^\s*materials: \{ carcassDecorId: body, .*backingDecorId: `\$\{body\}-backing-6`/,
};
// A key in an object literal (never after a `.`: `a ? m.backingDecorId : b` is a read) or an assignment.
const WRITE = /(?<![.\w])backingDecorId\??\s*:|\bbackingDecorId\s*=(?!=)/;
const ZONE_WRITE = /\[materialZoneFields\[[^\]]+\]\]\s*=(?!=)/;

function backingWriters(sources: Readonly<Record<string, string>>): string[] {
  const found: string[] = [];
  for (const [file, text] of Object.entries(sources)) {
    text.split('\n').forEach((line, i) => {
      const code = line.replace(/\/\/.*$/, '');
      if (/^\s*(\*|\/\*)/.test(code)) return;
      if (WRITE.test(code) && !ALLOWED[file]?.test(code)) found.push(`${file}:${i + 1}: ${line.trim()}`);
      if (ZONE_WRITE.test(code) && !/zone !== 'backing'/.test(code)) found.push(`${file}:${i + 1}: ${line.trim()}`);
    });
  }
  return found;
}

function sources(dir: string, out: Record<string, string> = {}): Record<string, string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) sources(path, out);
    else if (/\.(ts|js|mjs|cjs)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) out[relative(ROOT, path)] = readFileSync(path, 'utf8');
  }
  return out;
}

test('backing writers · backingDecorId is written only by withBacking', () => {
  assert.deepEqual(backingWriters(sources(join(ROOT, 'src'))), []);
});

test('backing writers · the check catches a write elsewhere', () => {
  assert.equal(backingWriters({ 'src/x.ts': 'materials.backingDecorId = id;' }).length, 1);
  assert.equal(backingWriters({ 'src/x.ts': 'const m = { ...rest, backingDecorId: id };' }).length, 1);
  assert.equal(backingWriters({ 'src/x.ts': 'materials[materialZoneFields[zone]] = id;' }).length, 1);
  assert.equal(backingWriters({ 'src/x.ts': 'if (m.backingDecorId === id) return;' }).length, 0, 'a read is not a write');
  assert.equal(backingWriters({ 'src/x.ts': 'const id = m.backingDecorId ? m.backingDecorId : m.carcassDecorId;' }).length, 0);
  assert.equal(backingWriters({ 'src/catalogue/domain/make/backing-stock.ts': 'return { backingDecorId: backing.id };' }).length, 0);
});
