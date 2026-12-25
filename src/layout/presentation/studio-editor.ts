import { cabinetBox, pieceWall, selectedPiece } from '../domain/pieces/pieces';
import { STUDIO_LIMITS, cornerDegree, roomHeight, wallFace, wallLine } from '../../design/domain/studio/studio';
import type { OpeningKind, Studio, StudioWall } from '../../design/domain/studio/studio';
import { moveCorner, moveOpening2D, moveWall, removeOpening, removeWall, splitWall } from '../../room/domain/studio-edit';
import { OPENING_KINDS } from '../../design/domain/studio/wall-utilities';
import { addCeiling, flipCeiling, removeCeiling, setCeilingDepth } from '../../room/domain/studio-ceiling';
import { ceilingHandles, depthRuler, outerEdgeMeasures, restHeights } from '../../room/presentation/studio-ceiling-drag';
import type { RoomSelection } from '../../editing/application/room-selection';
import type { StudioEditorPorts, RoomHandle, RoomMeasure } from '../../room/presentation/studio-editor.ports';
import { cornerAngle, furthestValid, openingMeasures, wallGap } from '../../room/presentation/studio-drag';
import { ceilingOf, startExtend, wallOf, wantedRoom, type DragView, type RoomDrag, type WantedRoom } from '../../room/presentation/studio-handle-drags';
import { measureNumber, unitSuffix } from '../../kit/presentation/editor-format.js';
import { outerEdgeHeight, setOuterEdgeHeight } from '../../room/domain/ceiling-edge';
import { rectangleRoom } from '../../room/domain/room-part-tools';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';

const f = (v: number) => measureNumber(Math.round(v * 10) / 10) + unitSuffix();
/** Rulers stand this far into the room from the face they measure. */
const RULER = 4;

/** Room edits reshape wardrobes live and commit as one undo step. A wall or ceiling shape's outline is drawn
 * in the Shape editor (surface-shape-editor.ts); on the model a shape keeps only its depth grip and edge lift. */
export function createStudioEditor({ model, sceneCommands, history, redraws, picking, selectionState, changes, callbacks, studioCtx }: StudioEditorPorts) {
  requireStudioCtx(studioCtx, 'createStudioEditor');
  let drag: RoomDrag | null = null;
  const room = () => model.scene.studio;
  const selection = (): RoomSelection => selectionState.room ?? null;
  const view: DragView = { picking, standing: () => model.scene.wardrobes.map(f => ({ x: f.x, z: f.z, angle: f.angle, w: f.state.w, d: f.state.d, h: f.state.h })) };
  const selectedWall = (studio = room()) => {
    const s = selection();
    if (!studio || !s) return undefined;
    const piece = selectedPiece(studioCtx, studio, s);
    if (piece) return wallOf(studio, pieceWall(piece, studio) ?? '');
    return wallOf(studio, s.kind === 'wall' ? s.id : s.kind === 'ceiling' ? ceilingOf(studio, s.id)?.wall ?? '' : studio.openings.find(o => o.id === s.id)?.wall ?? '');
  };
  /** Selects a wall or an opening (null clears). One that no longer exists clears itself (selection.ts). */
  function select(next: RoomSelection) {
    if (JSON.stringify(next) === JSON.stringify(selection())) return;
    changes.together(() => {
      callbacks.leaveFurniture();
      selectionState.change({ viewMode: 'studio', room: next });
    });
    callbacks.selectionChanged();
  }
  function pick(hit: { object: { userData: Record<string, unknown> } } | undefined) {
    const u = hit?.object.userData;
    if (u?.studioFixture) select({ kind: 'fixture', id: String(u.studioFixture) });
    else if (u?.studioFurnishing) select({ kind: 'furnishing', id: String(u.studioFurnishing) });
    else if (u?.studioOpening) select({ kind: 'opening', id: String(u.studioOpening) });
    else if (u?.studioCeiling) select({ kind: 'ceiling', id: String(u.studioCeiling) });
    else if (u?.studioWall) select({ kind: 'wall', id: String(u.studioWall) });
    else return false;
    return true;
  }

  /** Handles for the selected wall or ceiling. Surfaces themselves are also draggable. */
  function handles(): RoomHandle[] {
    const studio = room(), s = selection(), w = selectedWall(studio), line = studio && w && wallLine(studio, w);
    if (!studio || !s || !w || !line) return [];
    const out: RoomHandle[] = [];
    if (s.kind === 'wall') {
      for (const c of [line.a, line.b]) out.push({ key: 'corner:' + c.id, kind: 'corner', id: c.id, x: c.x, y: 0, z: c.z, label: 'Corner. Drag to move it; the walls that meet there follow' });
      for (const c of [line.a, line.b]) {
        if (cornerDegree(studio, c.id) !== 1) continue;
        const sign = c.id === w.b ? 1 : -1;
        out.push({ key: 'extend:' + c.id, kind: 'extend', id: c.id, x: c.x + line.ux * sign * 60, y: 0, z: c.z + line.uz * sign * 60, label: 'Add a wall here. Drag to draw it, or click for a corner' });
      }
    } else if (s.kind === 'ceiling') {
      const c = ceilingOf(studio, s.id);
      // Its outline is drawn in the Shape editor; on the model it keeps how far it reaches and its edge lift.
      const grounded = !!c && Math.min(...c.profile.map(p => p.y)) < STUDIO_LIMITS.minCeilingHeight;
      if (c) out.push(...ceilingHandles(studio, c).filter(h => h.kind === 'depth' || (h.kind === 'tilt' && !grounded)));
    }
    const kept = drag?.moved && drag.at && ['corner', 'extend'].includes(drag.handle.kind);
    if (kept && !out.some(x => x.key === drag!.handle.key)) out.push({ ...drag!.handle, x: drag!.at!.x, y: 0, z: drag!.at!.z });
    else if (kept && drag!.handle.kind === 'extend') Object.assign(out.find(x => x.key === drag!.handle.key)!, { x: drag!.at!.x, z: drag!.at!.z });
    return out;
  }

  function wallRuler(studio: Studio, w: StudioWall): RoomMeasure | null {
    const line = wallLine(studio, w), face = wallFace(studio, w);
    if (!line || !face || face.length < 1) return null;
    const o = { x: line.nx * RULER, z: line.nz * RULER }, y = w.height + 12;
    return { a: { x: face.from.x + o.x, y, z: face.from.z + o.z }, b: { x: face.to.x + o.x, y, z: face.to.z + o.z }, text: f(face.length) };
  }
  /** The room's own sizes, by the names their sliders have in Size: along the two walls that are its length and width, and up a corner. */
  function roomRulers(studio: Studio): RoomMeasure[] {
    const plan = rectangleRoom(studio), at = (id?: string) => { const w = wallOf(studio, id ?? ''), line = w && wallLine(studio, w), face = w && wallFace(studio, w); return line && face ? { line, face } : null; };
    const side = (name: 'Length' | 'Width', id?: string): RoomMeasure | null => {
      const wall = at(id);
      if (!wall) return null;
      const { face, line } = wall, p = (q: { x: number; z: number }) => ({ x: q.x + line.nx * RULER, y: 1, z: q.z + line.nz * RULER });
      return { a: p(face.from), b: p(face.to), text: (name === 'Length' ? 'Length ' : 'Width ') + f(face.length) };
    };
    const corner = at(plan?.along ?? studio.walls[0]?.id)?.face.from, height = roomHeight(studio);
    const up: RoomMeasure | null = corner ? { a: { ...corner, y: 0 }, b: { ...corner, y: height }, text: 'Ceiling height ' + f(height), axis: 'height' } : null;
    return [side('Length', plan?.along), side('Width', plan?.across), up].filter((m): m is RoomMeasure => !!m);
  }
  /** Rulers for the selection and adjoining surfaces affected by a drag. */
  function measures(): RoomMeasure[] {
    const studio = drag?.last ?? room(), s = selection();
    if (studio && !s && callbacks.sizingRoom()) return roomRulers(studio);
    if (!studio || !s) return [];
    const w = selectedWall(studio);
    if (!w) return [];
    if (s.kind === 'ceiling') {
      const c = ceilingOf(studio, s.id), h = drag?.moved ? drag.handle : null;
      if (!c) return [];
      const list = h?.kind === 'tilt' ? outerEdgeMeasures(studio, c, handles().find(x => x.key === h.key) ?? h) : h?.kind === 'depth' ? [depthRuler(studio, c, handles().find(x => x.key === h.key) ?? h)] : h ? [] : restHeights(studio, c);
      return list.filter((m): m is RoomMeasure => !!m);
    }
    if (s.kind === 'opening' || drag?.handle.kind === 'opening') {
      return openingMeasures(studio, w, drag?.handle.kind === 'opening' ? drag.handle.id : s.id, !!drag);
    }
    const moving = drag && (drag.handle.kind === 'wall' || drag.handle.kind === 'corner' || drag.created) ? drag : null;
    const ids = new Set([w.id]);
    if (moving) {
      const corners = moving.handle.kind === 'wall' ? [w.a, w.b] : [moving.created ?? moving.handle.id];
      for (const x of studio.walls) if (corners.includes(x.a) || corners.includes(x.b)) ids.add(x.id);
    }
    const gap = moving?.handle.kind === 'wall' ? wallGap(studio, w, model.scene.wardrobes.map(c => cabinetBox(studioCtx, c)), moving.carry) : null;
    const ruler = (x: StudioWall) => { const m = wallRuler(studio, x); return m && x.id === w.id && !moving && s.kind === 'wall' ? { ...m, edit: 'length' } : m; };
    return [...studio.walls.filter(x => ids.has(x.id)).map(ruler), gap].filter((m): m is RoomMeasure => !!m);
  }
  const guides = () => {
    const id = drag?.moved ? (drag.created ?? (drag.handle.kind === 'corner' ? drag.handle.id : null)) : null, angle = id && drag ? cornerAngle(drag.last, drag.locks.join ?? id) : null;
    return [...drag?.guides ?? [], ...(angle ? [angle] : [])];
  };
  const reason = () => {
    if (!drag?.reason) return null;
    const h = handles().find(x => x.key === drag!.handle.key) ?? drag.handle;
    return { text: drag.reason, x: h.x, y: h.y + 10, z: h.z };
  };

  // Dragging. A drag previews quietly and takes one undo step when it ends.
  function begin(e: PointerEvent, handle: RoomHandle, target: HTMLElement) {
    const studio = room();
    if (!studio || e.button > 0) return;
    e.preventDefault();
    e.stopPropagation();
    const ground = picking.groundPoint(e);
    drag = { handle, pointer: e.pointerId, target, edit: history.begin(), original: studio, last: studio, client: { x: e.clientX, y: e.clientY }, ground: ground && { x: ground.x, z: ground.z },
      moved: false, created: null, locks: { x: null, z: null, ray: null, join: null }, lock: null, lockUp: null, guides: [], reason: null, free: false, at: null,
      carry: handle.kind === 'wall' ? sceneCommands.standingAgainst(handle.id) : null };
    try { target.setPointerCapture(e.pointerId); } catch { /* the drag still works from the handle's own events */ }
  }
  /** Grab a selected surface; otherwise leave the gesture to camera orbit. */
  function grab(e: PointerEvent, hit: { point: { x: number; y: number; z: number }; object: { userData: Record<string, unknown> } }, target: HTMLElement) {
    const studio = room(), s = selection(), u = hit.object.userData, w = selectedWall(studio), line = studio && w && wallLine(studio, w);
    if (!studio || !s || !w || !line) return false;
    const at = { x: hit.point.x, y: hit.point.y, z: hit.point.z };
    const opening = u.studioOpening ? studio.openings.find(o => o.id === u.studioOpening && o.wall === w.id) : undefined;
    let handle: RoomHandle | null = null;
    if (opening && s.kind !== 'ceiling') handle = { key: 'opening:' + opening.id, kind: 'opening', id: opening.id, ...at, label: '', ux: line.ux, uz: line.uz };
    else if (s.kind === 'wall' && u.studioWall === w.id) handle = { key: 'wall:' + w.id, kind: 'wall', id: w.id, ...at, label: '', nx: line.nx, nz: line.nz };
    else if (s.kind === 'ceiling' && u.studioCeiling === s.id) handle = { key: 'lift:' + s.id, kind: 'lift', id: s.id, ...at, label: '' };
    if (!handle) return false;
    if (handle.kind === 'opening' && s.id !== handle.id) select({ kind: 'opening', id: handle.id });
    begin(e, handle, target);
    return true;
  }
  /** The pointer moved: the part held goes where it asks. */
  function move(e: PointerEvent) {
    const g = drag;
    if (!g || e.pointerId !== g.pointer) return;
    if (!g.moved && Math.hypot(e.clientX - g.client.x, e.clientY - g.client.y) < 4) return;
    g.free = e.shiftKey;
    if (!g.moved && g.handle.kind === 'extend') startExtend(view, g, e);
    g.moved = true;
    const want = wantedRoom(view, g, e);
    if (want) follow(g, want);
  }
  /** Shows the wanted room, or as much of the way to it as the room allows, and says why it stopped. */
  function follow(g: RoomDrag, want: WantedRoom) {
    const problem = (s: Studio) => sceneCommands.studioProblem(s, g.carry ?? undefined);
    const whole = want(1), wanted = whole && problem(whole);
    const result = furthestValid(want, s => !problem(s));
    if (!result.whole) g.guides = [];
    g.reason = wanted || null;
    if (result.room && JSON.stringify(result.room) !== JSON.stringify(g.last)) {
      g.last = result.room;
      model.scene.studio = result.room;
      if (g.carry?.list.length) sceneCommands.carryWardrobes(g.carry, result.room);
      // Wardrobes under a ceiling follow it live; their fittings are fitted when the drag ends.
      if (sceneCommands.followCeilings(false) || g.carry?.list.length) { redraws.tell(); return; }
    }
    redraws.tell('room');
  }
  /** Ends a drag. Returns whether anything moved: a tap on a surface is left to selection. */
  function end(cancel = false) {
    const g = drag;
    if (!g) return false;
    drag = null;
    try { if (g.target.hasPointerCapture(g.pointer)) g.target.releasePointerCapture(g.pointer); } catch { /* released already */ }
    if (cancel) { g.edit.cancel(); return g.moved; }
    if (!g.moved) { click(g.handle); return false; }
    changes.together(() => {
      sceneCommands.followCeilings(true);
      g.edit.keep();
      if (g.created) selectionState.change({ room: { kind: 'wall', id: g.original.walls.at(-1)!.id } });
    });
    return true;
  }
  function click(h: RoomHandle) {
    if (h.kind === 'tilt') callbacks.openFields('surface-shape', 'outer');
    else if (h.kind === 'extend') {
      chosen('wall', sceneCommands.addStudioWall(selectedWall()?.id));
    } else if (h.kind === 'corner' || h.kind === 'depth') redraws.tell('room');
  }
  function nudge(h: RoomHandle, key: string, shift: boolean) {
    const n = shift ? 10 : 1, dir = key === 'ArrowRight' || key === 'ArrowUp' ? 1 : -1;
    const across = key.endsWith('Left') || key.endsWith('Right') ? dir * n : 0, deep = key.endsWith('Up') || key.endsWith('Down') ? dir * n : 0;
    const ok = h.kind === 'corner' ? sceneCommands.editStudio(s => { const c = s.corners.find(x => x.id === h.id)!; return moveCorner(s, h.id, c.x + across, c.z - deep); })
      : h.kind === 'wall' ? sceneCommands.editStudio(s => moveWall(s, h.id, dir * n))
        : h.kind === 'opening' ? sceneCommands.editStudio(s => { const o = s.openings.find(x => x.id === h.id)!; return moveOpening2D(s, h.id, o.offset + across, o.sill + deep); })
            : h.kind === 'tilt' ? sceneCommands.editStudio(s => setOuterEdgeHeight(s, h.id, outerEdgeHeight(ceilingOf(s, h.id)!) + dir * n))
              : h.kind === 'depth' ? sceneCommands.editStudio(s => setCeilingDepth(s, h.id, ceilingOf(s, h.id)!.depth + dir * n)) : false;
    return ok;
  }

  /** A part just added, with the id it got, is the one chosen. */
  function chosen(kind: 'wall' | 'opening', id: string | null | undefined | false) {
    if (!id) return;
    selectionState.change({ room: { kind, id } });
  }

  /** Toolbar commands for the selection. */
  function act(key: string) {
    const s = selection(), w = selectedWall();
    if (key === 'add-wall') {
      chosen('wall', sceneCommands.addStudioWall(w?.id));
    } else if ((OPENING_KINDS as readonly string[]).includes(key)) {
      chosen('opening', sceneCommands.addStudioOpening(key as OpeningKind, w?.id));
    } else if (key === 'split' && w) {
      if (!sceneCommands.editStudio(r => splitWall(r, w.id)) ) callbacks.report('This wall is too short to split. Each part needs ' + STUDIO_LIMITS.minWallLength + unitSuffix() + '.');
    } else if (key.startsWith('ceiling:') && w) {
      if (sceneCommands.editStudio(r => addCeiling(r, w.id, key.slice(8)))) select({ kind: 'ceiling', id: room()!.ceilings!.at(-1)!.id });
    } else if (key === 'flip' && s?.kind === 'ceiling') {
      if (!sceneCommands.editStudio(r => flipCeiling(r, s.id))) callbacks.report('A sloped ceiling always slopes down to its wall. Pick the wall it slopes down to.');
    } else if (key === 'remove' && s) {
      const removed = s.kind === 'opening' ? sceneCommands.editStudio(r => removeOpening(r, s.id))
        : s.kind === 'ceiling' ? sceneCommands.editStudio(r => removeCeiling(r, s.id)) : sceneCommands.editStudio(r => removeWall(r, s.id));
      if (removed) selectionState.change({ room: null });
    }
  }

  return {
    select, pick, handles, measures, guides, reason, act, nudge, click,
    begin, grab, move, end,
    /** Tapping a length on the model opens its field. */
    editMeasure: (m: RoomMeasure) => {
      if (!m.edit) return;
      // A ceiling's heights are typed in its Shape editor.
      const action = selection()?.kind === 'ceiling' ? 'surface-shape' : selection()?.kind === 'opening' ? 'opening-size' : 'wall-size';
      callbacks.openFields(action, m.edit);
    },
    dragging: () => drag !== null,
    /** The handle being dragged, which stays on show while the others step aside. */
    dragKey: () => drag?.moved ? drag.handle.key : null,
    selection,
  };
}
