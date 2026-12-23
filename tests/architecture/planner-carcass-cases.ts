import { constructionOf } from '../../src/catalogue/domain/make/saved-construction';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { generateDesignedLayouts } from '../../src/planner/domain/wardrobe-composer';
import type { PlannerConfig } from '../../src/furniture/domain/planner/planner-types';
import { interiorFloorOf, wardrobePanelThickness } from '../../src/furniture/domain/wardrobe/carcass';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { createFromTemplate } from '../../src/furniture/domain/wardrobe/shape/shape-templates';
import { maxHeight } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { alone } from './rule-fixtures';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { worked } from '../helpers/worked';
export const platformPort = studioContext(platformCatalog());

/** What the planner-carcass tests share (planner-carcass*.test.ts). */

export type Blank = ReturnType<typeof createEditorState>;
export const config = (s: Blank) => createWardrobeGeometry(PLATFORM_STUDIO, () => s).plannerConfig() as PlannerConfig;
export const withoutCarcass = ({ carcass: _carcass, ...rest }: PlannerConfig): PlannerConfig => rest;

/** A wardrobe on a 19 mm carcass board standing on a plinth of `plinth` cm; its shelves follow the carcass board unless
 * `shelfMm` saves their own thickness. */
export function blank19(w: number, h: number, d: number, plinth: number, template?: 'sloped', shelfMm?: number): Blank {
  const s = createEditorState(platformPort);
  Object.assign(s, { w, h, d, plinthHeight: plinth,
    construction: { ...constructionOf({}), panelThicknessMm: 19, ...(shelfMm === undefined ? {} : { shelfThicknessMm: shelfMm }) } });
  if (template) {
    const start = createFromTemplate(template, { studioCtx: PLATFORM_STUDIO, w, h, maxN: 6 });
    Object.assign(s, { shape: start.shape, n: start.n, wt: start.wt, h: maxHeight(start.shape) });
  }
  return s;
}

/** Auto design's first proposal, applied as buildability.test.ts applies it. */
export function firstProposal(make: () => Blank): { design: Blank; count: number } | undefined {
  const proposals = generateDesignedLayouts(PLATFORM_STUDIO, config(make()));
  if (!proposals.length) return undefined;
  const design = make();
  createDesignCommands(PLATFORM_STUDIO, worked(() => design), {}, { fittings: undefined, items: platformPort, limits: platformPort.limits }).applyProposal(proposals[0] as never);
  return { design, count: proposals.length };
}

/** The live check: every bay valid (sectionLayoutValid) and nothing overflowing its top (overflow). */
export function liveIssues(design: Blank): string[] {
  const g = createWardrobeGeometry(PLATFORM_STUDIO, () => design), out: string[] = [];
  for (let i = 0; i < design.n; i++) {
    if (!g.sectionLayoutValid(i)) out.push(`bay ${i + 1}: sectionLayoutValid is false`);
    if (g.overflow(i) > .05) out.push(`bay ${i + 1}: overflows its top by ${g.overflow(i).toFixed(2)} cm`);
  }
  return out;
}

/** Clear room left above the tallest fitting of each bay, in the editor's coordinates: (h − top board) − its top. */
export function ceilingMargins(design: Blank): number[] {
  const g = createWardrobeGeometry(PLATFORM_STUDIO, () => design), floor = interiorFloorOf(PLATFORM_STUDIO, design), ceiling = design.h - wardrobePanelThickness(PLATFORM_STUDIO, design);
  return Array.from({ length: design.n }, (_, i) => ceiling - Math.max(floor, ...g.computeLayout(i).map(q => q.y1)));
}

export const verify = (design: EditorDesign) => verifyPiece(PLATFORM_STUDIO, makePiece(PLATFORM_STUDIO, alone(design), 1)!).map(d => d.kind + ': ' + d.what);

/** Shelves of their own thickness on a 19 mm carcass, at 60 and 300 cm. */
export function shelvesWalk(shelfMm: number) {
  for (const w of [60, 300]) {
    const made = firstProposal(() => blank19(w, 230, 60, 12, undefined, shelfMm));
    assert.ok(made, `${shelfMm} mm shelves, ${w} × 230 × 60: Auto design proposes something`);
    const { design } = made!;
    assert.deepEqual(liveIssues(design), [], `${shelfMm} mm shelves, ${w} × 230 × 60: live check`);
    assert.deepEqual(verify(design), [], `${shelfMm} mm shelves, ${w} × 230 × 60: verifyPiece`);
  }
}
