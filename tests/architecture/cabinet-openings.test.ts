// One geometry (C2): any cabinet's openings come from one function (door-layout.ts cabinetOpenings) and any front's
// rectangle from its opening, the piece's overlay and reveal (front-rect.ts frontRect, leafRect). A kitchen fitting's front
// equals the old kitchen rule (kitchen-fronts.ts kitchenFrontRect) to 0.1 mm in every kitchen case; a wardrobe's leaves
// equal the openings the code gave before C2 (copied below as `legacyOpenings`) for the golden wardrobes.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { kitchenFrontRect, fullHeightFridgeHousing } from '../../src/furniture/domain/kitchen/kitchen-fronts';
import { kitchenItemFrontRects } from '../../src/furniture/domain/kitchen/owned-fronts';
import { cabinetOpenings, type DoorOpening } from '../../src/furniture/domain/wardrobe/door-layout';
import { type DoorArea } from '../../src/furniture/domain/wardrobe/door-leaf';
import { doorFit } from '../../src/furniture/domain/wardrobe/door-fit';
import { dividerBoardRect, interiorFloorOf, plinthOf, wardrobePanelThickness } from '../../src/furniture/domain/wardrobe/carcass';
import { ceilingMin, ceilingPieces, resolveShape, sectionWidths } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { goldenWardrobes, wardrobe } from './rule-fixtures';
import { kitchenCases } from './kitchen-cases';

const TENTH_MM = .01;
const near = (a: DoorArea, b: DoorArea, what: string) => {
  for (const k of ['x0', 'x1', 'y0', 'y1'] as const) {
    if (!Number.isFinite(a[k]) || !Number.isFinite(b[k])) assert.equal(a[k], b[k], `${what}: ${k}`);
    else assert.ok(Math.abs(a[k] - b[k]) < TENTH_MM, `${what}: ${k} ${a[k]} against ${b[k]}`);
  }
};

const designs = kitchenCases().flatMap(([name, placed]) => placed.map((p, i) => [`${name} (${i + 1})`, p.design] as const));
for (const [name, design] of designs) test(`${name}: every fitting's front equals kitchenFrontRect to 0.1 mm`, () => {
  const editing = { ...design, sel: 0, item: -1, divider: -1, space: null }, geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => editing);
  const stock = wardrobePanelThickness(PLATFORM_STUDIO, design), rects = kitchenItemFrontRects(PLATFORM_STUDIO, design);
  let bayL = stock, n = 0;
  (geometry.widths() as number[]).forEach((sw, bay) => {
    (geometry.computeLayout(bay) as { off: number; w: number; y0: number }[]).forEach((pos, index) => {
      const it = design.secs[bay]![index]!, cx = bayL + pos.off + pos.w / 2;
      const old = kitchenFrontRect(design.unit, cx, pos.y0, pos.w, it.h, { bottom: interiorFloorOf(PLATFORM_STUDIO, design), top: design.h - stock },
        { left: stock, right: design.w - stock }, fullHeightFridgeHousing(PLATFORM_STUDIO, design), stock);
      const now = rects.find(r => r.bay === bay && r.index === index)!;
      near(now, old, `${name} ${it.k} ${bay}.${index}`);
      // Not only to 0.1 mm: the same numbers, so no cut size rounds differently.
      assert.deepEqual({ x0: now.x0, x1: now.x1, y0: now.y0, y1: now.y1 }, old, `${name} ${it.k} ${bay}.${index}: exactly`);
      n++;
    });
    bayL += sw + stock;
  });
  assert.equal(rects.length, n);
});

function legacyOpenings(design: EditorDesign, widths: readonly number[]): DoorOpening[] {
    const stock = wardrobePanelThickness(PLATFORM_STUDIO, design), floor = interiorFloorOf(PLATFORM_STUDIO, design);
    const pieces = ceilingPieces(resolveShape(PLATFORM_STUDIO, design), stock), result: DoorOpening[] = [], fit = doorFit(PLATFORM_STUDIO, design);
    // Where a leaf edge stands from a board: inside an outer face by what the overlay leaves showing and half a reveal
    // (a whole reveal from an inset leaf to the board); either side of a board between two leaves by half a reveal from
    // its centre line (a whole reveal from its face when inset).
    const outer = fit.showing + (fit.inset ? fit.reveal : fit.reveal / 2), seam = fit.inset ? stock / 2 + fit.reveal : fit.reveal / 2;
    let origin = stock;
    widths.forEach((width, section) => {
        const boards = design.dividers.filter(d => d.i === section), bay: DoorArea[] = [];
        type Clear = { x0: number; x1: number; y0: number; y1: number };
        const visit = (clear: Clear, front: DoorArea, remaining: typeof boards): void => {
            const index = remaining.findIndex(d => {
                const r = dividerBoardRect(PLATFORM_STUDIO, design, d);
                if (d.orientation === 'horizontal') {
                    const roof = ceilingMin(pieces, origin + clear.x0, origin + clear.x1) - floor;
                    return r.x0 <= clear.x0 + .02 && r.x1 >= clear.x1 - .02
                        && r.y0 > clear.y0 + .02 && r.y1 < Math.min(clear.y1, roof) - .02;
                }
                const roof = ceilingMin(pieces, origin + r.x0, origin + r.x1) - floor;
                return r.x0 > clear.x0 + .02 && r.x1 < clear.x1 - .02
                    && r.y0 <= clear.y0 + .02 && (d.want ?? d.y1!) >= Math.min(clear.y1, roof) - .02;
            });
            if (index < 0) { bay.push(front); return; }
            const board = remaining[index]!, rest = remaining.filter((_, i) => i !== index), r = dividerBoardRect(PLATFORM_STUDIO, design, board);
            if (board.orientation === 'vertical') {
                const at = origin + board.x!, offset = fit.inset ? (r.x1 - r.x0) / 2 + fit.reveal : seam;
                visit({ ...clear, x1: r.x0 }, { ...front, x1: at - offset }, rest);
                visit({ ...clear, x0: r.x1 }, { ...front, x0: at + offset }, rest);
            } else {
                const at = floor + (r.y0 + r.y1) / 2, offset = fit.inset ? (r.y1 - r.y0) / 2 + fit.reveal : seam;
                visit({ ...clear, y1: r.y0 }, { ...front, y1: at - offset }, rest);
                visit({ ...clear, y0: r.y1 }, { ...front, y0: at + offset }, rest);
            }
        };
        // A leaf covers the outer sides (as its overlay says) and half of each partition: neighbours meet on its centre line.
        const x0 = section === 0 ? outer : origin - stock / 2 + seam, x1 = section === widths.length - 1 ? origin + width + stock - outer : origin + width + stock / 2 - seam;
        visit({ x0: 0, x1: width, y0: 0, y1: Infinity }, { x0, x1, y0: plinthOf(design) + fit.showing + (fit.inset ? fit.reveal : fit.ends), y1: Infinity }, boards);
        bay.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0).forEach((area, row) => result.push({ ...area, bay: section, row }));
        origin += width + stock;
    });
    return result;
}

const wardrobes: [string, EditorDesign][] = [
  ...goldenWardrobes(),
  ['an inset wardrobe with a fixed shelf and a partition', wardrobe({ w: 160, n: 2, doors: 'hinged', fronts: { overlay: 'inset' },
    dividers: [{ i: 0, orientation: 'horizontal', x0: 0, x1: 78.2, y: 100 }, { i: 1, orientation: 'vertical', x: 39, y0: 0, y1: 300 }] } as Partial<EditorDesign>)],
  ['a half-overlay wardrobe', wardrobe({ w: 120, n: 2, doors: 'hinged', fronts: { overlay: 'half' } } as Partial<EditorDesign>)],
];
// Read as a design was before a divider that stops short parted its doors (door-columns.ts): what a saved one is carried over from.
for (const [name, design] of wardrobes) test(`${name}: its openings are the leaves it had`, () => {
  const widths = sectionWidths(PLATFORM_STUDIO, design), now = cabinetOpenings(PLATFORM_STUDIO, design, widths, 'full height'), before = legacyOpenings(design, widths);
  assert.equal(now.length, before.length);
  now.forEach((o: DoorOpening, i) => { assert.equal(o.bay, before[i]!.bay); assert.equal(o.row, before[i]!.row); near(o, before[i]!, `${name} ${o.bay}.${o.row}`); });
  assert.deepEqual(now, before, `${name}: exactly`);
});
