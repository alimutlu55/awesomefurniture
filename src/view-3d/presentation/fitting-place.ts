/**
 * Where a fitting is drawn and what it is made of, worked out once before any of it is: the boards over and under it, the
 * front of its own, the core its working parts have under a sloped or stepped top, and how high its contents stand.
 */
import type * as THREE from 'three';
import type { EditorState } from '../../editing/application/projects/editor-scene';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import type { drawerFronts } from '../../furniture/domain/drawings/drawer-fronts';
import type { PullOutSlides } from '../../catalogue/domain/hardware/runner-geometry';
import { defaultMaterials } from '../../catalogue/domain/materials/configured-materials';
import { getDecor } from '../../catalogue/domain/materials/decor-catalog';
import { backFaceOf, besideInnerFrontDepth, innerFront, wardrobeShelfThickness } from '../../furniture/domain/wardrobe/carcass';
import { fittingDepthOf, frontInside } from '../../furniture/domain/wardrobe/door-fit';
import type { EditorItem } from '../../design/domain/wardrobe/editor-design';
import { fitting } from '../../design/domain/wardrobe/fittings';
import { innerFrontFit, type InnerFrontFit, innerFrontThickness } from '../../furniture/domain/wardrobe/front-values';
import { createDecorMaterial } from './cabinet-materials';
import type { BoxBuilder } from './frame-geometry';
import type { createViewportResources } from './viewport-resources.js';

/** A shelf over or under a fitting, across its width; `y1`, its top, where it lies lower than the fitting's (ceiling.js boardUnder). */
export interface FittingPanel { readonly x0: number; readonly x1: number; readonly y1?: number }
/** A fitting meeting a sloped or stepped top. Coordinates are cabinet-centred x and floor-relative y. */
export interface FittingCut {
  /** Working core in the fitting's own x (0 at its left edge) and its height. */
  core: { x0: number; x1: number; h: number };
  /** Box builder that cuts the box's front outline to the top. */
  slab: BoxBuilder;
  /** Lowest clear height over an x span. */
  clearAt(x0: number, x1: number): number;
}
/** A drawer's front as Make cuts it. */
export type DrawerFrontBoard = ReturnType<typeof drawerFronts>[number];

/** A fitting where the layout puts it: its middle, its bottom and its width, and what is round it. */
export interface FittingSpot {
  readonly it: EditorItem;
  readonly cx: number;
  readonly y: number;
  readonly sw: number;
  /** The shelves over and under it, and what its contents stand on: how far over its bottom, along its width. */
  readonly topSpans: readonly FittingPanel[];
  readonly bottomSpans: readonly FittingPanel[];
  readonly support: readonly { readonly x0: number; readonly x1: number; readonly rise: number }[];
  /** The underside of the top over it. */
  readonly ceiling: number;
  /** Present when it meets a sloped or stepped top: boards and fronts go through `slab`, which cuts them to the angle;
   * working parts use the core rectangle; shelf contents that would touch the top are left out. */
  readonly cut: FittingCut | undefined;
  /** A drawer stack's own sides within its width (shared-board-spans.ts). */
  readonly sides: readonly { readonly x0: number; readonly x1: number }[];
  /** The heights its own front covers: its share of its stack (shared-board-spans.ts), so fronts stand at one even reveal. */
  readonly frontSpan: { readonly y0: number; readonly y1: number };
}
/** What a fitting's boards, its own front and its box are made of. */
export interface FittingFinish { readonly panel: THREE.Material; readonly front: THREE.Material; readonly box: THREE.Material; readonly boxBottom: THREE.Material }
/** A fitting's own front: its height and the z of its middle. */
export interface FrontSpot { readonly y0: number; readonly y1: number; readonly centre: number }
export interface FittingPlace extends FittingSpot {
  readonly finish: FittingFinish;
  /** How thick the boards over and under it are, and a front of its own inside the carcass. */
  readonly shelf: number;
  readonly frontStock: number;
  /** The gaps round a front inside the carcass, and how far behind the carcass's front edge the doors keep it. */
  readonly fit: InnerFrontFit;
  readonly inside: number;
  /** A front of its own: where it stands, and the board it is where it lies over the carcass. */
  readonly front: FrontSpot | null;
  readonly overlay: DrawerFrontBoard | undefined;
  /** How deep the boards over and under it are, and their middle. */
  readonly board: { readonly depth: number; readonly centre: number };
  /** Draws a board or a front, cut to the top where it meets it. */
  readonly slab: BoxBuilder;
  /** Its working core: the whole fitting unless the top cuts into it. */
  readonly core: { readonly x: number; readonly w: number; readonly h: number };
  /** Whether what stands across x0..x1 as high as `top` clears the top. */
  clears(x0: number, x1: number, top: number): boolean;
  /** How far over its bottom what stands across x0..x1 of its width stands, on the highest board under it there. */
  riseAt(x0?: number, x1?: number): number;
  /** What contents across its whole width stand on. */
  readonly base: number;
}

type Resources = ReturnType<typeof createViewportResources>;
/** What every kind of fitting is drawn with. */
export interface FittingTools {
  readonly studioCtx: StudioContext;
  /** The piece its renderer was made for, and the piece as it stands now. */
  readonly design: EditorState;
  getRenderDesign(): EditorState;
  readonly resources: Pick<Resources, 'M' | 'wood' | 'shade'> & Partial<Pick<Resources, 'fabric'>>;
  readonly box: BoxBuilder;
  readonly group: THREE.Group;
  /** The piece's depth. */
  readonly d: number;
  /** The metal its working parts are in, woven cloth for clothes and linen, and the matte colours shoes and book bindings share. */
  readonly metal: THREE.Material;
  cloth(colour: string): THREE.Material;
  matte(colour: string): THREE.Material;
  /** The moving part of a pull-out in a piece this deep, on the slides it comes on: the piece's drawer runners or a set's own. */
  sliding(slides: PullOutSlides, depth: number): THREE.Group;
}
/** The decor a fitting has of its own: the one picked for it, none where the studio no longer has it, else its old finish's. */
function ownDecor(tools: Pick<FittingTools, 'studioCtx'>, it: EditorItem) {
  const { studioCtx } = tools;
  if (!it.decor) return it.f ? getDecor(studioCtx, defaultMaterials(it.f).carcassDecorId) : null;
  try { return getDecor(studioCtx, it.decor); } catch { return null; }
}
/** What the fitting is made of: its own decor, its materials kept with the piece's, else the piece's. */
function fittingFinish(tools: Pick<FittingTools, 'studioCtx' | 'resources' | 'group'>, piece: FittingFinish, it: EditorItem): FittingFinish {
  const { resources, group } = tools, decor = ownDecor(tools, it);
  if (!decor) return piece;
  // A drawer's own finish is its front's: its box stays plywood where the piece's boxes are.
  const ownBox = !piece.box.userData.boardMapping?.plies ? createDecorMaterial(resources, decor) : undefined;
  const panel = createDecorMaterial(resources, decor);
  ((group.userData.ownedMaterials ??= []) as THREE.Material[]).push(panel, ...(ownBox ? [ownBox] : []));
  return { panel, front: panel, box: ownBox ?? piece.box, boxBottom: ownBox ?? piece.boxBottom };
}

/** Works out a fitting's place; `piece` is what the piece's own boards, fronts and drawer boxes are made of.
 * `overlayFrontOver` finds the front over the carcass that Make cuts for a drawer between these heights, by its span from the
 * piece's left face. */
export function fittingPlace(tools: Pick<FittingTools, 'studioCtx' | 'design' | 'getRenderDesign' | 'resources' | 'group' | 'box' | 'd'>, piece: FittingFinish, spot: FittingSpot,
  overlayFrontOver: (x0: number, x1: number, y0: number, y1: number) => DrawerFrontBoard | undefined): FittingPlace {
  const { studioCtx, design, getRenderDesign, box, d } = tools, { it, cx, y, sw, support, cut, frontSpan } = spot;
  const shelf = wardrobeShelfThickness(studioCtx, design, it), frontStock = innerFrontThickness(studioCtx, design, it), fit = innerFrontFit(design);
  const finish = fittingFinish(tools, piece, it), left = cx - sw / 2;
  // A drawer's own front, and the boards over and under it stopping behind that front (carcass.ts).
  // A drawer with no door over it on a piece set to overlay shows its front over the carcass, as Make cuts it
  // (drawer-fronts.ts): drawn from that board; the boards over and under it run to the front edge.
  const ownFront = fitting(it.k)?.innerFront;
  const overlay = ownFront ? overlayFrontOver(left + getRenderDesign().w / 2, cx + sw / 2 + getRenderDesign().w / 2, frontSpan.y0, frontSpan.y1) : undefined;
  const inside = frontInside(studioCtx, getRenderDesign());
  const front = overlay ? { y0: overlay.y0, y1: overlay.y1, centre: (overlay.z0 + overlay.z1) / 2 - d / 2 }
    : ownFront ? innerFront(d, frontSpan.y0, frontSpan.y1 - frontSpan.y0, fit, inside, frontStock) : null;
  const riseAt = (x0 = 0, x1 = sw) => Math.max(0, ...support.filter(span => span.x1 > x0 + .01 && span.x0 < x1 - .01).map(span => span.rise));
  return {
    ...spot, finish, shelf, frontStock, fit, inside, front, overlay, riseAt, base: y + riseAt(), slab: cut ? cut.slab : box,
    board: front && !overlay ? besideInnerFrontDepth(d, inside, backFaceOf(studioCtx, design), fit, frontStock) : fittingDepthOf(studioCtx, design),
    core: cut ? { x: left + (cut.core.x0 + cut.core.x1) / 2, w: cut.core.x1 - cut.core.x0, h: cut.core.h } : { x: cx, w: sw, h: it.h },
    clears: (x0, x1, top) => !cut || top <= cut.clearAt(x0, x1) + .01,
  };
}
