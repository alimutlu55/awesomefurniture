import { cabinetBox } from '../../domain/pieces/pieces';
import { sidePanelClearance } from '../../domain/kitchen/panel-clearance';
import type { EditorCabinet, EditorScene } from '../../../editing/application/projects/editor-scene';
import { smallestMove, type AlignTarget } from '../../../basics/domain/geometry/alignment';
import { furnishingBoxes } from '../../../room/domain/furnishings/furnishing-place';
import { alignments, cornerMoves, gapsAround, nearerWallEnds, wallEndsAround, type GapSide } from '../../../room/domain/scene-gaps';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';

type Collision = { cabinetCollides(cabinet: EditorCabinet): boolean };

/** A gap this small beside a unit is one to fill; a bigger one is room for another cabinet. Centimetres. */
export const FILL_REACH = 15;
/** The gaps around a piece and the sizes it can line up with, under the studio's items. */
export function createAlignTargets({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createAlignTargets');
  /** The gaps on the given sides of a wardrobe in a scene, and what it lines up with. With `wallEnds`, a side reads
   * to where the wall behind stops (its end, a doorway) when that comes first: for the eye, never for fillers or snaps. */
  function measureAround(scene: EditorScene, cabinet: EditorCabinet, sides: readonly GapSide[], { wallEnds = false } = {}) {
    // Gaps read to beds and other furnishings too (the room in front of a wardrobe); alignment is with wardrobes only.
    const all = scene.wardrobes.map(c => cabinetBox(studioCtx, c)), found = gapsAround(cabinetBox(studioCtx, cabinet), [...all, ...furnishingBoxes(scene.studio)], scene.studio, sides);
    const raw = wallEnds ? nearerWallEnds(found, wallEndsAround(cabinetBox(studioCtx, cabinet), scene.studio, sides)) : found;
    const gaps = raw.map(g => {
      if (g.side !== 'left' && g.side !== 'right' || g.target === 'wall-end') return g;
      const reserve = sidePanelClearance(studioCtx, cabinet, scene.wardrobes.find(p => p.id === g.other), g.side === 'left' ? -1 : 1);
      if (!reserve) return g;
      const exact = Math.hypot(g.to.x - g.from.x, g.to.y - g.from.y, g.to.z - g.from.z);
      const t = exact > 0 ? Math.min(1, reserve / exact) : 0;
      return { ...g, distance: Math.max(0, g.distance - reserve),
        from: { x: g.from.x + (g.to.x - g.from.x) * t, y: g.from.y, z: g.from.z + (g.to.z - g.from.z) * t } };
    });
    return { gaps, aligned: alignments(cabinetBox(studioCtx, cabinet), gaps, all) };
  }
  /** The sizes `key` of a wardrobe can be dragged to that line it up with what is around it, as the measuring assistant
   * shows them: its top level with a neighbour's; its side touching the nearer neighbour or wall, or filling the gap; its
   * front in line with a neighbour against the same wall. Centimetres. */
  function sizeTargets(scene: EditorScene, cabinet: EditorCabinet, key: 'w' | 'h' | 'd'): AlignTarget[] {
    const s = cabinet.state, y0 = cabinet.y || 0, out: AlignTarget[] = [], a = cabinet.angle * Math.PI / 180;
    const u = { x: Math.cos(a), z: -Math.sin(a) }, f = { x: Math.sin(a), z: Math.cos(a) };
    const { gaps } = measureAround(scene, cabinet, key === 'w' ? ['left', 'right'] : []);
    const gap = (side: GapSide) => {
      const g = gaps.find(g => g.side === side);
      return g && Math.hypot(g.to.x - g.from.x, g.to.y - g.from.y, g.to.z - g.from.z);
    };
    // Neighbours turned the same way and standing beside it (less than 30 cm between their sides).
    const beside = scene.wardrobes.filter(o => o.id !== cabinet.id && !turned(o, cabinet)
      && Math.abs((o.x - cabinet.x) * u.x + (o.z - cabinet.z) * u.z) - (o.state.w + s.w) / 2 < 30);
    if (key === 'h') {
      // Not "up to the ceiling": the editor lets a top come CEILING_CLEARANCE_TOLERANCE above it, so the slider's own end
      // is the ceiling as the editor sees it, and a snap a few millimetres short of it would fight the slider.
      for (const o of beside) if (Math.abs((o.y || 0) - y0) < .5) out.push({ v: (o.y || 0) + o.state.h - y0, label: 'Level with ' + o.name, kind: 'level' });
    }
    if (key === 'w') {
      const left = gap('left'), right = gap('right');
      const near = Math.min(left ?? Infinity, right ?? Infinity);
      if (Number.isFinite(near) && near > 1e-6) out.push({ v: s.w + 2 * near, label: 'Touching', kind: 'touch' });
      if (left !== undefined && right !== undefined) {
        if (left <= 1e-6 && right > 1e-6) out.push({ v: s.w + right, label: 'Touching', kind: 'touch' });
        if (right <= 1e-6 && left > 1e-6) out.push({ v: s.w + left, label: 'Touching', kind: 'touch' });
        if (left > 1e-6 && right > 1e-6) out.push({ v: s.w + left + right, label: 'Filling the gap', kind: 'fill' });
      }
    }
    if (key === 'd') {
      // Backs in line (against the same wall): the same depth puts the fronts in line.
      for (const o of beside) {
        const back = (o.x - cabinet.x) * f.x + (o.z - cabinet.z) * f.z - (o.state.d - s.d) / 2;
        if (Math.abs(back) < .5) out.push({ v: o.state.d, label: 'Front in line with ' + o.name, kind: 'fronts' });
      }
    }
    return out.filter(t => Number.isFinite(t.v) && t.v > 0).map(t => ({ ...t, v: Math.round(t.v * 10) / 10 }));
  }
  return { measureAround, sizeTargets };
}

const turned = (a: EditorCabinet, b: EditorCabinet) => Math.abs(((a.angle - b.angle) % 360 + 540) % 360 - 180) > .5;

/** The measuring assistant's commands for wardrobes: the small move that lines one up while it is dragged. */
export function createAlignCommands(studioCtx: StudioContext, getScene: () => EditorScene, collision: Collision) {
  /** While a wardrobe is dragged: the nearest of touching its neighbour or the wall on either side, sitting
   * centred between them, or putting its front in line with another wardrobe's, within `tolerance` cm. The
   * pose to use (unchanged when nothing is that close, or when it would run into something). */
  const { measureAround } = createAlignTargets({ studioCtx });
  function alignSnap(cabinet: EditorCabinet, tolerance: number, depth = true): Pick<EditorCabinet, 'x' | 'z'> & { y?: number } {
    const a = cabinet.angle * Math.PI / 180, u = { x: Math.cos(a), z: -Math.sin(a) }, f = { x: Math.sin(a), z: Math.cos(a) };
    const { gaps } = measureAround(getScene(), cabinet, ['left', 'right', 'back', 'top', 'bottom']), at = (side: GapSide) => gaps.find(g => g.side === side)?.distance;
    const left = at('left'), right = at('right'), y0 = cabinet.y || 0;
    // Along its width: touching a neighbour or the wall on either side, or centred between them.
    // A piece already touching something stays touching it: a snap never pulls it away from the side it was put against.
    const touchingLeft = left !== undefined && left <= .05, touchingRight = right !== undefined && right <= .05;
    const across: number[] = [];
    if (left !== undefined && !touchingRight) across.push(-left);
    if (right !== undefined && !touchingLeft) across.push(right);
    if (left !== undefined && right !== undefined && !touchingLeft && !touchingRight) across.push((right - left) / 2);
    // Along its depth: its front in line with a wardrobe turned the same way (not when it is pressed to a wall: the wall wins).
    const along: number[] = [], vertical: number[] = [];
    for (const o of getScene().wardrobes) {
      const oy0 = o.y || 0;
      if (o.id === cabinet.id || Math.abs(((o.angle - cabinet.angle) % 360 + 540) % 360 - 180) > .5) continue;
      if (y0 > .5 && oy0 > .5) {
        vertical.push(oy0 - y0, (oy0 + o.state.h) - (y0 + cabinet.state.h));
      }
      if (!depth || oy0 >= y0 + cabinet.state.h - .5 || oy0 + o.state.h <= y0 + .5) continue;
      along.push((o.x - cabinet.x) * f.x + (o.z - cabinet.z) * f.z + (o.state.d - cabinet.state.d) / 2);
    }
    // A quarter turn from a neighbour (an L-shaped run): a side in line with its front, or the front in line with its side.
    if (depth) for (const o of getScene().wardrobes) {
      const c = cornerMoves(cabinetBox(studioCtx, cabinet), cabinetBox(studioCtx, o));
      if (!touchingLeft && !touchingRight) across.push(...c.across.map(m => m.move));
      along.push(...c.along.map(m => m.move));
    }
    // The two are separate choices: a front that is nearly in line must not stop it closing a gap beside a neighbour.
    const s = smallestMove(across, tolerance), t = smallestMove(along, tolerance), dy = y0 > .5 ? smallestMove(vertical, tolerance) : 0;
    if (!s && !t && !dy) return { x: cabinet.x, z: cabinet.z };
    const round = (v: number) => Math.round(v * 10) / 10;
    let out: Pick<EditorCabinet, 'x' | 'z'> & { y?: number } = { x: cabinet.x, z: cabinet.z };
    for (const [ds, dt] of [[s, t], [s, 0], [0, t]] as const) {
      if (!ds && !dt) continue;
      const pose = { x: round(cabinet.x + u.x * ds + f.x * dt), z: round(cabinet.z + u.z * ds + f.z * dt) };
      if (!collision.cabinetCollides({ ...cabinet, ...pose })) { out = pose; break; }
    }
    if (dy) {
      const nextY = Math.max(0, round(y0 + dy));
      if (!collision.cabinetCollides({ ...cabinet, ...out, y: nextY })) out = { ...out, y: nextY };
    }
    return out;
  }
  /** Room beside a kitchen unit that a wider unit could fill: its gaps to the walls and units on either side, where
   * those are close (a gap that is a whole other cabinet wide is not one to fill). Centimetres. */
  function fillableGap(cabinet: EditorCabinet): number {
    const { gaps } = measureAround(getScene(), cabinet, ['left', 'right']);
    return Math.round(gaps.filter(g => g.distance > .05 && g.distance <= FILL_REACH).reduce((sum, g) => sum + g.distance, 0) * 10) / 10;
  }
  return { alignSnap, fillableGap };
}
