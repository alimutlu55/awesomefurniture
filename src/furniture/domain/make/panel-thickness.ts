import { pieceBoards } from '../../../documents/domain/unit-detail';
import { placePieces } from '../../../layout/domain/room-pieces';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { shelfContact, uprightContact, FACE_CONTACT_CM } from '../geometry/wardrobe-rules/board-contact.js';
import { drawerBoxes } from '../boards/drawer-box';
import { plinthOf, wardrobePanelThickness } from '../wardrobe/carcass';
import { fitting } from '../../../design/domain/wardrobe/fittings';
import { resolveShape, shapeProblems } from '../wardrobe/shape/wardrobe-shape';
import type { BoardRect } from '../geometry/shared-board-spans';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
export type ThicknessTarget = { kind: 'wardrobe' } | { kind: 'item'; bay: number; index: number } | { kind: 'divider'; index: number };
const round = (v: number) => Math.round(v * 1000) / 1000;

/** The candidate, the same piece with a face moved (its stock thicker, a bay wider), with the boards and fittings that met
 * the face recut to it; null when one no longer has room. */
export function recutToFaces<Design extends EditorDesign>(studioCtx: StudioContext, state: EditorDesign, candidate: Design): Design | null {
  // The geometry facade also serves selection-sensitive editor rules. A stock refit uses only the piece.
  const geometry = (design: EditorDesign) => createWardrobeGeometry(studioCtx, () => ({ sel: 0, item: -1, divider: -1, space: null, ...design }));
  const before = geometry(state), after = geometry(candidate);
  const oldWidths = before.widths(), newWidths = after.widths(), stock = wardrobePanelThickness(studioCtx, candidate);
  if (newWidths.some(w => w <= 0) || shapeProblems(resolveShape(studioCtx, candidate), candidate.w, stock, plinthOf(candidate)).length) return null;

  const faces = state.dividers.map((d, j) => ({ i: d.i, orientation: d.orientation,
    old: before.visibleRect(d), next: after.visibleRect(candidate.dividers[j]!) }));
  function retarget(i: number, rect: BoardRect) {
    let left = rect.x0, right = rect.x1, bottom = rect.y0;
    if (Math.abs(rect.x1 - oldWidths[i]!) <= FACE_CONTACT_CM) right = newWidths[i]!;
    for (const f of faces) {
      if (f.i !== i) continue;
      if (f.orientation === 'vertical') {
        const side = uprightContact(rect, f.old);
        if (side === 'left' && f.next.x0 !== f.old.x0) right = f.next.x0;
        if (side === 'right' && f.next.x1 !== f.old.x1) left = f.next.x1;
      } else if (f.next.y1 !== f.old.y1 && shelfContact(rect, f.old) === 'top') {
        bottom = f.next.y1;
      }
    }
    return { left: round(left), right: round(right), bottom: round(bottom) };
  }
  candidate.dividers = candidate.dividers.map((d, j) => {
    const r = faces[j]!.old, { left, right, bottom } = retarget(d.i, r);
    if (d.orientation === 'horizontal') {
      if (Math.abs(right - r.x1) <= .001 && Math.abs(left - r.x0) <= .001) return d;
      return { ...d, x0: left, x1: right, ...(d.area ? { area: { ...d.area, x0: left, x1: right } } : {}) };
    }
    if (Math.abs(bottom - r.y0) <= .001) return d;
    return { ...d, y0: bottom, ...(d.area ? { area: { ...d.area, y0: bottom } } : {}) };
  });
  candidate.secs = candidate.secs.map((items, i) => {
    const layout = before.computeLayout(i);
    return items.map((item, j) => {
      const { x0, x1, relY0: y0, relY1: y1 } = layout[j]!;
      const { left, right, bottom } = retarget(i, { x0, x1, y0, y1 });
      const shifted = Math.abs(left - x0) > .001 || Math.abs(right - x1) > .001;
      const horizontal = shifted && item.w !== undefined ? { x: left, w: round(right - left) } : {};
      const vertical = Math.abs(bottom - y0) > .001 && item.y !== undefined ? { y: bottom } : {};
      return { ...item, ...horizontal, ...vertical };
    });
  });
  const blocked = newWidths.some((_, i) => before.sectionLayoutValid(i) && !after.sectionLayoutValid(i))
    || candidate.dividers.some((d, j) => before.dividerValid(state.dividers[j]!, j) && !after.dividerValid(d, j));
  return blocked ? null : candidate;
}

/** Recut boards that meet a face which moved. Keep fixed stock changes atomic when there is no room. */
export function fitPanelThickness<Design extends EditorDesign>(studioCtx: StudioContext, state: EditorDesign, next: Design): Design | null {
  const candidate = recutToFaces(studioCtx, state, next);
  if (!candidate) return null;
  // A thicker deck can leave too little room for a drawer box even when its front still fits.
  if (state.secs.some(items => items.some(item => fitting(item.k)?.innerFront))) {
    const boxCount = (studioCtx: StudioContext, design: EditorDesign) => {
      const [piece] = placePieces(studioCtx, { pieces: [{ id: 1, name: '', x: 0, y: 0, z: 0, angle: 0, design }] });
      return drawerBoxes(studioCtx, piece!, pieceBoards(studioCtx, piece!, [piece!])).filter(b => b.name === 'Box bottom').length;
    };
    if (boxCount(studioCtx, candidate) < boxCount(studioCtx, state)) return null;
  }
  return candidate;
}
