import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { FITTINGS, isWardrobeKind, type FittingDef, type FittingKind } from '../../src/design/domain/wardrobe/fittings';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { fittingHardware } from '../../src/catalogue/domain/hardware/fitting-hardware';
import { isPlaced } from '../../src/catalogue/domain/hardware/hardware-registry';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { makePlacedPiece } from '../../src/build/domain/make-parts';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
const { roomRenderFixture } = createRequire(import.meta.url)('../helpers/room-render-fixture.cjs');

/**
 * Every fitting kind in a piece it suits, built by Make and drawn in 3D. A kind added later is walked too: hardware it names
 * that nothing sets out would be on no list, and nothing else would say so.
 */
const defs = FITTINGS as readonly FittingDef[];

/** A wardrobe or a kitchen unit, whichever the kind suits, 60 cm wide or as near to it as the kind takes, with it inside. */
function pieceWith(f: FittingDef): EditorDesign {
  const items: EditorDesign['secs'] = [[{ k: f.key as FittingKind, h: f.height, purpose: f.purpose }]];
  const w = Math.min(Math.max(60, f.fits.minWidth + 4), (f.fits.maxWidth ?? Infinity) + 3);
  return isWardrobeKind(f.key as FittingKind)
    ? { ...createEditorState(PLATFORM_STUDIO), w, n: 1, wt: [1, 1, 1, 1, 1, 1], doors: 'none', secs: [...items, [], [], [], [], []] }
    : { ...createKitchenDesign(PLATFORM_STUDIO, f.height > 100 ? 'tall' : 'base'), w, secs: items };
}

test('fittings · what each kind is built with is on the buy list and the hardware list', () => {
  for (const f of defs) {
    const pieces = placePieces(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'Unit', x: 0, y: 0, z: 0, angle: 0, design: pieceWith(f) }] });
    const bought = new Set(makePlacedPiece(PLATFORM_STUDIO, pieces[0]!, pieces)!.buy.map(line => line.kind as string));
    const listed = hardwareList(PLATFORM_STUDIO, pieces).flatMap(table => table.rows.map(row => row[0]));
    for (const entry of fittingHardware(f.key)) {
      if (isPlaced(entry)) assert.ok(bought.has(entry.key), `${f.key}: Make sets out no ${entry.key} (build/domain/make-hardware.ts)`);
      else assert.ok(listed.includes(entry.display.listLine.label), `${f.key}: the hardware list leaves out ${entry.key}`);
    }
    assert.ok(listed.every(Boolean), `${f.key}: every line of the hardware list has a name`);
  }
});

test('fittings · every kind that suits a wardrobe is drawn in one', t => {
  for (const f of defs.filter(def => isWardrobeKind(def.key as FittingKind))) {
    const room = roomRenderFixture(t);
    Object.assign(room.model.activeCabinet().state, pieceWith(f));
    assert.doesNotThrow(() => room.renderer.build(), `${f.key}: view-3d/presentation/fitting-renderer.ts`);
  }
});
