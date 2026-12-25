import * as THREE from 'three';
import type { EditorCabinet } from '../../editing/application/projects/editor-scene';
import { placedKey } from '../../editing/application/projects/scene-key';
import { drawnSettings } from '../../design/domain/design-settings';
import { roomOf } from '../../layout/domain/pieces/pieces';
import type { Studio } from '../../design/domain/studio/studio';
import { samePiece, viewCutaway, type PieceRef, type ViewBody } from '../../room/domain/view-cutaway';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

/** How long a piece stays aside after it stops being in the way, so orbiting past the edge of one does not make it
 * flicker. Seconds. */
const LINGER = .2;
const name = (key: PieceRef) => key.family + ':' + key.id;

export interface ViewCutawayPorts {
  readonly scene: THREE.Scene;
  /** The room and the cabinets standing in it, as they are now. */
  room(): { readonly studio: Studio | undefined; readonly cabinets: readonly EditorCabinet[] };
  /** Each cabinet's 3D group, in the cabinets' order. */
  groups(): readonly THREE.Object3D[];
  /** The piece being worked on, and the point on the floor the camera is aimed at. */
  aim(): { readonly subject: PieceRef | null; readonly focus: { readonly x: number; readonly z: number } | undefined };
  /** The room's own view: its walls lower, its fixtures and furnishings hide. */
  readonly studio: {
    frame(camera: THREE.Camera, dt: number, lowered?: readonly string[]): void;
    keptWall(): string | undefined;
    hide(hidden: (family: 'fixture' | 'furnishing', id: string) => boolean): void;
  } | null;
  /** The parts kitchen units share. Worktops and plinths hide with their units; a splashback hangs on the wall, so it is
   * a body of its own (`bodies`), which the rule asks as it asks a wall cabinet. */
  readonly runs: { bodies(): readonly ViewBody[]; hide(hidden: (unit: number) => boolean, gone: (part: PieceRef) => boolean): void } | null;
  /** Told which cabinets stepped aside (their ids, spaced) whenever that changes: for assistive tools and checks. */
  mark?(cabinets: string): void;
}

/**
 * The view cut open towards the camera, every frame: what gives way is decided by one rule for walls and pieces of every
 * family (room/domain/view-cutaway.ts); this draws it. Walls lower to a stub (studio-renderer.ts). A piece that gives
 * way is hidden, with the parts it shares and what it carries, and a dashed outline on the floor keeps its place, as a
 * plan draws what is above the cut. It comes back as soon as it is out of the way. Hidden pieces take no clicks and show
 * no labels (scene picking and label placement skip what is not drawn).
 */
export function createViewCutaway(studioCtx: StudioContext, ports: ViewCutawayPorts) {
  requireStudioCtx(studioCtx, 'createViewCutaway');
  const { scene } = ports;
  const outlines = new THREE.Group();
  outlines.name = 'stepped-aside';
  scene.add(outlines);
  const material = new THREE.LineDashedMaterial({ color: new THREE.Color('#8d7d65').convertSRGBToLinear(), toneMapped: false, dashSize: 5, gapSize: 4, transparent: true, opacity: .8, depthTest: false });
  /** Piece → seconds it has been out of the way while still hidden. */
  const hidden = new Map<string, number>();
  let drawn = '', marked = '', pieces: readonly ViewBody[] = [], shared: readonly ViewBody[] = [], bodies: readonly ViewBody[] = [], of: Studio | undefined, stamp = '';

  /** The pieces of the room as boxes, made again only when the room, a cabinet or its place changes. */
  function read() {
    const { studio, cabinets } = ports.room();
    const next = placedKey(cabinets, drawnSettings), parts = ports.runs?.bodies() ?? [], changed = studio !== of || next !== stamp;
    if (changed) { of = studio; stamp = next; pieces = roomOf(studioCtx, studio, cabinets).bodies; }
    if (changed || parts !== shared) { shared = parts; bodies = [...pieces, ...parts]; }
    return { studio, cabinets };
  }

  function frame(camera: THREE.Camera, dt: number) {
    const { studio, cabinets } = read(), { subject, focus } = ports.aim();
    const cut = viewCutaway(studio, bodies, { eye: camera.position, focus, subject, keep: ports.studio?.keptWall() });
    ports.studio?.frame(camera, dt, cut.walls);
    const away = new Set(cut.pieces.map(p => name(p.key))), present = new Set<string>();
    for (const b of bodies) {
      const key = name(b.key);
      present.add(key);
      if (away.has(key)) hidden.set(key, 0);
      else if (hidden.has(key)) {
        const clear = hidden.get(key)! + dt;
        // The piece being worked on shows at once.
        if (clear >= LINGER || samePiece(b.key, subject)) hidden.delete(key); else hidden.set(key, clear);
      }
    }
    for (const key of hidden.keys()) if (!present.has(key)) hidden.delete(key);
    const groups = ports.groups();
    cabinets.forEach((c, i) => { const g = groups[i]; if (g) g.visible = !hidden.has('cabinet:' + c.id); });
    ports.runs?.hide(unit => hidden.has('cabinet:' + unit), part => hidden.has(name(part)));
    ports.studio?.hide((family, id) => hidden.has(family + ':' + id));
    const aside = pieces.filter(b => hidden.has(name(b.key)));
    const key = aside.map(b => [name(b.key), b.x, b.z, b.angle, b.width, b.depth].join()).join('|');
    if (key !== drawn) { drawn = key; drawOutlines(aside); }
    const ids = hiddenIds().join(' ');
    if (ids !== marked) ports.mark?.(marked = ids);
  }
  /** Ids of the cabinets currently stepped aside. */
  const hiddenIds = () => [...hidden.keys()].flatMap(key => key.startsWith('cabinet:') ? [Number(key.slice(8))] : []).sort((a, b) => a - b);

  /** Footprints of the hidden pieces, dashed, on the floor. */
  function drawOutlines(list: readonly ViewBody[]) {
    outlines.children.forEach(o => (o as THREE.Line).geometry.dispose());
    outlines.clear();
    for (const b of list) {
      const a = b.angle * Math.PI / 180, ux = Math.cos(a), uz = -Math.sin(a), vx = Math.sin(a), vz = Math.cos(a);
      const corner = (sx: number, sz: number) => new THREE.Vector3(b.x + ux * sx * b.width / 2 + vx * sz * b.depth / 2, .7, b.z + uz * sx * b.width / 2 + vz * sz * b.depth / 2);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), corner(-1, -1)]), material);
      line.computeLineDistances();
      line.renderOrder = 15;
      outlines.add(line);
    }
  }

  return {
    frame,
    hiddenIds,
    /** Every piece currently stepped aside, as `family:id`: changes whenever the picture does. */
    hiddenKeys: () => [...hidden.keys()].sort(),
    dispose() { drawOutlines([]); material.dispose(); scene.remove(outlines); },
  };
}
