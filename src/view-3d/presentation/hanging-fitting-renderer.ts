/**
 * What hangs in 3D: a rail with its garments, the rod that pulls a lift rail down, and the trousers on their pull-out.
 */
import * as THREE from 'three';
import { depthBehindDoors } from '../../furniture/domain/fit/fitting-bodies';
import { SET_SLIDES } from '../../catalogue/domain/hardware/pullout-hardware';
import { resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import { WardrobePlanner } from '../../furniture/domain/planner/wardrobe-planner.js';
import { fittingDepthOf } from '../../furniture/domain/wardrobe/door-fit';
import { railDropOf, railRadius } from '../../furniture/domain/wardrobe/interior-values';
import { slides } from '../../furniture/domain/wardrobe/sliding-doors';
import { GARMENT_COLOURS } from './fabric';
import type { FittingPlace, FittingTools } from './fitting-place';
import type { GarmentKey } from './garment-types';
import type { createTrouserRenderer } from './trouser-renderer';

export interface HangingTools extends FittingTools {
  /** The metal rails and trouser rods are in. */
  readonly rail: THREE.Material;
  garment(cx: number, top: number, z: number, height: number, depth: number, color: string, front?: boolean, kind?: GarmentKey): void;
  /** Draws a trouser rack with its trousers; absent: plain bars and boxes stand for it. */
  readonly trouserPullOut: ReturnType<typeof createTrouserRenderer>['trouserPullOut'] | undefined;
}
/** How much deeper a hung garment stands than its shoulders, turned on its hanger with its sleeves and hem: measured on
 * the drawn coats and shirts. */
const GARMENT_SPREAD = 1.45;

/** The trouser pull-out: as many trousers as its width takes. */
export function drawTrouserPullOut(tools: HangingTools, { y, core, riseAt }: FittingPlace): void {
  const { studioCtx, design, box, d, rail, trouserPullOut, cloth, sliding } = tools;
  const count = Math.max(1, WardrobePlanner.geo.pantsCount(core.w));
  if (trouserPullOut) {
    const drop = Math.max(5, Math.min(60, core.h - riseAt() - 12)), depth = depthBehindDoors(studioCtx, { ...design, d });
    trouserPullOut(sliding(SET_SLIDES, depth), core.x, y + core.h - 7, (depth - d) / 2, core.w, Math.min(depth - 10, 44), drop, count, resolveMaterials(design).internalAccessoryFinish);
    return;
  }
  box(Math.max(4, core.w - 5), 1.5, d - 8, core.x, y + core.h - 7, -1, rail);
  for (let j = 0; j < count; j++) {
    const x = core.x - (count - 1) * 3 + j * 6;
    box(1, 1, Math.min(d - 10, 40), x, y + core.h - 9, 0, rail);
    box(2, Math.min(core.h - 14, 60), Math.min(d - 15, 28), x, y + (core.h - 14) / 2 + 2, 0, cloth(GARMENT_COLOURS[j % GARMENT_COLOURS.length]!));
  }
}

/** A rail where it hangs: its height, the z it is centred on, its length, how deep a garment on it may be drawn, and the
 * depth its space has behind sliding doors' tracks. */
interface HungRail {
  readonly y: number; readonly z: number; readonly length: number;
  readonly reach: number; readonly garmentDepth: number;
  readonly behindTracks: ReturnType<typeof fittingDepthOf> | null;
}
/** Rails hang only across the part of the fitting where garments clear the top. A rail run front to back is as long as the
 * depth fittings have (behind sliding doors' tracks, less than the piece's): 2 cm short of the piece's depth otherwise, as
 * before. Behind sliding doors the leaves run inside the piece: rail and garments are centred in the depth left behind the
 * tracks, and a garment (its turn on the hanger, sleeves and hem standing out about 1.45 times its shoulders) drawn no
 * deeper than that depth. Otherwise centred in the piece, as before. */
function hungRail(tools: HangingTools, { it, y, core }: FittingPlace): HungRail {
  const { studioCtx, d } = tools, design = tools.getRenderDesign(), behindTracks = slides(design) ? fittingDepthOf(studioCtx, design) : null, reach = behindTracks ? behindTracks.depth + 2 : d;
  return { y: y + core.h - railDropOf(design), z: behindTracks ? (behindTracks.z0 + behindTracks.z1) / 2 - d / 2 : 0, length: it.front ? reach - 8 : Math.max(4, core.w - 3),
    reach, garmentDepth: behindTracks ? Math.min(42, (behindTracks.depth - 2) / GARMENT_SPREAD) : Math.min(reach - 14, 42), behindTracks };
}

/** The garments on a rail, as many as go on it up to twelve: facing the front on one run front to back, else side by side. */
function hangGarments({ getRenderDesign, garment }: HangingTools, { it: { k, front }, core, riseAt }: FittingPlace, rail: HungRail): void {
  const count = Math.min(12, Math.max(1, WardrobePlanner.geo.hangCount(core.w, !!front, rail.reach, k))), least = WardrobePlanner.geo.spacing(k);
  const spacing = front ? least : Math.min(14, Math.max(least, (rail.length - 24) / Math.max(1, count - 1)));
  // Drape Lab variation amount: 0%: every garment hangs as low as the next.
  const height = Math.min(k === 'long' ? getRenderDesign().profile.longDrop : core.h - 12, core.h - 10, core.h - riseAt() - 9), kind: GarmentKey = k === 'long' ? 'coat' : 'shirt';
  for (let j = 0; j < count; j++) {
    const colour = GARMENT_COLOURS[j % GARMENT_COLOURS.length]!;
    if (front) garment(core.x, rail.y - 3, rail.z - (count - 1) * spacing / 2 + j * spacing, height, Math.min(core.w - 8, 42), colour, true, kind);
    else garment(core.x - (count - 1) * spacing / 2 + j * spacing, rail.y - 3, rail.z, height, rail.garmentDepth, colour, false, kind);
  }
}

/** A lift rail's two arms, and the pull rod and handle at the front of the space: behind sliding doors' tracks, not through
 * the leaves. */
function drawPullDown({ box, d, metal }: HangingTools, { core }: FittingPlace, { y, behindTracks }: HungRail): void {
  for (const side of [-1, 1]) box(1.8, Math.min(45, core.h / 2), 2, core.x + side * (core.w / 2 - 4), y - 20, 1, metal);
  const z = behindTracks ? Math.min(d / 2 - 7, behindTracks.z1 - d / 2 - 2) : d / 2 - 7, rod = Math.min(65, core.h - 12);
  box(1.2, rod, 1.2, core.x, y - rod / 2, z, metal);
  box(12, 2, 2, core.x, y - rod, z, metal);
}

/** A hanging rail with its garments; a lift rail's pull-down gear too. */
export function drawHanging(tools: HangingTools, place: FittingPlace): void {
  const rail = hungRail(tools, place), { it, core } = place, radius = railRadius();
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, rail.length, 12), tools.rail);
  rod.rotation[it.front ? 'x' : 'z'] = Math.PI / 2;
  rod.position.set(core.x, rail.y, rail.z);
  rod.castShadow = true;
  tools.group.add(rod);
  hangGarments(tools, place, rail);
  if (it.k === 'lift') drawPullDown(tools, place, rail);
}
