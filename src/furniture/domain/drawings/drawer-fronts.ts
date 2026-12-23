import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { fittingsShowFronts } from '../../../design/domain/furniture/furniture-traits';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { pieceFront, type FrontOwn, type MadeFront } from '../wardrobe/made-fronts';
import { sectionOrigins } from '../wardrobe/shape/wardrobe-shape';
import { cabinetBoards, type Board } from '../boards/cabinet-boards';
import { overlaysDrawers } from '../wardrobe/drawer-fronts';
import { carriesFront, itemFrontTools, piecefronts } from './fronts';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * A wardrobe's or storage piece's drawer fronts as Make cuts them (cabinetBoards: after the stack's reveal, the hinge
 * spacers and the side gaps), with whether each is on show or behind a door that covers it (a plain board with a finger grip; door-contents.ts). The
 * one rectangle the 3D view, Make, the hardware list and the piece's hardware decide a drawer front's style on
 * (made-fronts.ts). Centimetres, from the piece's left face and the floor.
 */
export function drawerFronts(studioCtx: StudioContext, of: EditorDesign | readonly Board[]): readonly (Board & { readonly behindDoor: boolean })[] {
  return ('secs' in of ? cabinetBoards(studioCtx, of) : of).filter(b => b.name === 'Drawer front' && b.kind).map(b => ({ ...b, behindDoor: !!b.behindDoor }));
}

/** Every front of a piece cut from board and on show, on its own shape: its doors', its fittings', its drawers'. */
export function shownFronts(studioCtx: StudioContext, design: EditorDesign): readonly (MadeFront & FrontOwn)[] {
  const { fronts } = piecefronts(studioCtx, design);
  return [...fronts.filter(f => f.leaf || f.item && !f.own).map(f => pieceFront(studioCtx, design, f)),
    ...(fittingsShowFronts(design) || !showsFronts({ ...design, doors: 'none' }) ? [] : drawerFronts(studioCtx, design).filter(b => !b.behindDoor))];
}

/** Whether a piece has a front of ours to style: doors, or a fitting that carries or hangs one (a drawer, a flap). */
export const showsFronts = (design: EditorDesign): boolean => design.doors !== 'none' || design.secs.some(bay => bay.some(it => itemFrontTools(design, it).ownDecor));

/** Whether a fitting of the piece carries a front of ours (carriesFront): a drawer, a pull-out, a dishwasher. */
export const carriedFronts = (design: EditorDesign): boolean => design.secs.some(bay => bay.some(it => carriesFront(design, it)));

/** Whether the piece has fronts over its carcass, which its gap and overlay set: doors, a kitchen unit's, overlay drawers. */
export const frontsMeetCarcass = (design: EditorDesign): boolean => design.doors !== 'none' || showsFronts(design) && (fittingsShowFronts(design) || overlaysDrawers(design));

/** The front a fitting carries, as it is cut (carriesFront); undefined when it has none. */
export function fittingFront(studioCtx: StudioContext, design: EditorDesign, bay: number, index: number): (MadeFront & FrontOwn) | undefined {
  if (fittingsShowFronts(design)) return piecefronts(studioCtx, design).fronts.find(f => f.item?.[0] === bay && f.item[1] === index);
  const it = design.secs[bay]?.[index], geometry = createWardrobeGeometry(studioCtx, () => ({ ...design, sel: 0, item: -1, divider: -1, space: null }));
  const at = it && geometry.computeLayout(bay)[index];
  if (!at) return undefined;
  const x = (sectionOrigins(studioCtx, design)[bay] ?? 0) + (at.x0 + at.x1) / 2, y = (at.y0 + at.y1) / 2;
  return drawerFronts(studioCtx, design).find(b => b.kind === it.k && b.x0 < x && b.x1 > x && b.y0 < y && b.y1 > y);
}
