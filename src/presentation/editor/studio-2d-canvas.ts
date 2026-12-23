import { planScale } from './studio-2d-overlays';
import type { Studio } from '../../domain/studio/studio';
import { cornerDegree, wallLine } from '../../domain/studio/studio';
import type { EditorCabinet } from '../../application/projects/editor-scene';
import { detectRooms, door2DPlan, wall2DPlan, window2DPlan, type Point2D } from '../../domain/studio/studio-plan';
export type { Point2D };
import { isWallUtility, openingNoun } from '../../domain/studio/wall-utilities';
import type { RoomSelection } from '../viewport/studio-renderer';
import { partitionPositions } from '../../domain/wardrobe/shape/wardrobe-shape';
import { wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import { esc } from './editor-format.js';

export interface ViewportTransform {
  readonly panX: number;
  readonly panZ: number;
  readonly zoom: number; // pixels per cm
  readonly width: number;
  readonly height: number;
}


/** Converts scene coordinate (cm) to screen pixel in 2D viewport. */
export function createTransform(t: ViewportTransform) {
  const cx = t.width / 2, cz = t.height / 2;
  const toScreen = (p: Point2D): Point2D => ({
    x: Math.round((cx + (p.x - t.panX) * t.zoom) * 10) / 10,
    z: Math.round((cz + (p.z - t.panZ) * t.zoom) * 10) / 10,
  });
  const toScene = (sx: number, sz: number): Point2D => ({
    x: Math.round(((sx - cx) / t.zoom + t.panX) * 10) / 10,
    z: Math.round(((sz - cz) / t.zoom + t.panZ) * 10) / 10,
  });
  return { toScreen, toScene };
}

/** Returns the SVG defs containing GPU-accelerated pattern grids. */
export function buildDefsSvg(): string {
  return `
    <pattern id="sp2d-pat-minor" width="20" height="20" patternUnits="userSpaceOnUse">
      <path d="M 20 0 L 0 0 0 20" fill="none" class="sp2d-grid-line-minor" stroke-width="0.5"/>
    </pattern>
    <pattern id="sp2d-pat-major" width="100" height="100" patternUnits="userSpaceOnUse">
      <rect width="100" height="100" fill="url(#sp2d-pat-minor)"/>
      <path d="M 100 0 L 0 0 0 100" fill="none" class="sp2d-grid-line-major" stroke-width="1"/>
    </pattern>
  `;
}

/** Room fill only; readable labels are laid out separately in screen space. */
export function renderRooms(studio: Studio): string {
  const rooms = detectRooms(studio);
  const out: string[] = [];
  for (const r of rooms) {
    const pts = r.polygon.map(p => `${p.x},${p.z}`).join(' ');
    out.push(`<polygon points="${pts}" class="sp2d-room-fill"/>`);

  }
  return out.join('');
}

/** Wall geometry only; dimensions live above the drawing in their own layer. */
export function renderWalls(studio: Studio, selection: RoomSelection): string {
  const out: string[] = [];
  for (const w of studio.walls) {
    const plan = wall2DPlan(studio, w);
    if (!plan) continue;
    const isSel = selection?.kind === 'wall' && selection.id === w.id;
    const pts = plan.solid.map(p => `${p.x},${p.z}`).join(' ');
    out.push(`<polygon points="${pts}" class="sp2d-wall-poly ${isSel ? 'selected' : ''}" data-wall-id="${esc(w.id)}" vector-effect="non-scaling-stroke"/>`);

    const pA = plan.faceFrom, pB = plan.faceTo;
    out.push(`<line x1="${pA.x}" y1="${pA.z}" x2="${pB.x}" y2="${pB.z}" class="sp2d-wall-face ${isSel ? 'selected' : ''}" data-wall-id="${esc(w.id)}" vector-effect="non-scaling-stroke"/>`);


  }
  return out.join('');
}

/** Renders doors (leaves and swing arcs), windows, and utilities. */
export function renderOpenings(studio: Studio, selection: RoomSelection): string {
  const out: string[] = [];
  for (const o of studio.openings) {
    if (isWallUtility(o.kind)) continue;
    const isSel = selection?.kind === 'opening' && selection.id === o.id;
    if (o.kind === 'door') {
      const dp = door2DPlan(studio, o);
      if (!dp) continue;
      const h = dp.hingePoint, c = dp.closedPoint, op = dp.openPoint;
      const r = dp.radius;
      const sweep = dp.swingDir > 0 ? 1 : 0;
      const arcPath = `M ${c.x} ${c.z} A ${r} ${r} 0 0 ${sweep} ${op.x} ${op.z}`;
      out.push(`<g class="sp2d-opening sp2d-door ${isSel ? 'selected' : ''}" data-opening-id="${esc(o.id)}">
        <path d="${arcPath}" class="sp2d-door-arc" vector-effect="non-scaling-stroke"/>
        <line x1="${h.x}" y1="${h.z}" x2="${op.x}" y2="${op.z}" class="sp2d-door-leaf" vector-effect="non-scaling-stroke"/>
        <circle cx="${h.x}" cy="${h.z}" r="3.5" class="sp2d-door-hinge" vector-effect="non-scaling-stroke"/>
      </g>`);
    } else if (o.kind === 'window') {
      const wp = window2DPlan(studio, o);
      if (!wp) continue;
      const iA = wp.innerFrom, iB = wp.innerTo;
      const oA = wp.outerFrom, oB = wp.outerTo;
      const midA = { x: (iA.x + oA.x) / 2, z: (iA.z + oA.z) / 2 };
      const midB = { x: (iB.x + oB.x) / 2, z: (iB.z + oB.z) / 2 };
      const poly = `${iA.x},${iA.z} ${iB.x},${iB.z} ${oB.x},${oB.z} ${oA.x},${oA.z}`;
      out.push(`<g class="sp2d-opening sp2d-window ${isSel ? 'selected' : ''}" data-opening-id="${esc(o.id)}">
        <polygon points="${poly}" class="sp2d-window-reveal"/>
        <line x1="${iA.x}" y1="${iA.z}" x2="${oA.x}" y2="${oA.z}" class="sp2d-window-frame" vector-effect="non-scaling-stroke"/>
        <line x1="${iB.x}" y1="${iB.z}" x2="${oB.x}" y2="${oB.z}" class="sp2d-window-frame" vector-effect="non-scaling-stroke"/>
        <line x1="${midA.x}" y1="${midA.z}" x2="${midB.x}" y2="${midB.z}" class="sp2d-window-glass" vector-effect="non-scaling-stroke"/>
      </g>`);
    } else {
      const w = studio.walls.find(x => x.id === o.wall);
      const line = w && wallLine(studio, w);
      if (!line) continue;
      const half = (w?.thickness ?? 12) / 2;
      const pos = {
        x: line.a.x + line.ux * o.offset + line.nx * half,
        z: line.a.z + line.uz * o.offset + line.nz * half,
      };
      out.push(`<g class="sp2d-opening sp2d-utility ${isSel ? 'selected' : ''}" data-opening-id="${esc(o.id)}" transform="translate(${pos.x}, ${pos.z})">
        <rect x="-8" y="-8" width="16" height="16" rx="3" class="sp2d-util-box" vector-effect="non-scaling-stroke"/>
        <text x="0" y="3" class="sp2d-util-icon">${openingNoun(o.kind).slice(0, 1).toUpperCase()}</text>
      </g>`);
    }
  }
  return out.join('');
}

/** Draws each piece's footprint from above, with its partitions and its front. */
export function createFurniturePlan(studioCtx: StudioContext) {
  requireStudioCtx(studioCtx, 'createFurniturePlan');
  const footprint = ({ id, x, z, angle, state }: EditorCabinet, active: boolean) => {
    const turn = angle * Math.PI / 180, cos = Math.cos(turn), sin = Math.sin(turn), w = state.w / 2, d = state.d / 2;
    /** A point of the piece in the room: `along` its width and `out` to its front, both from its middle. */
    const at = (along: number, out: number): Point2D => ({ x: x + along * cos + out * sin, z: z - along * sin + out * cos });
    const line = (a: Point2D, b: Point2D, what: string) =>
      `<line x1="${a.x}" y1="${a.z}" x2="${b.x}" y2="${b.z}" class="${what}" vector-effect="non-scaling-stroke"/>`;
    const middle = wardrobePanelThickness(studioCtx, state) / 2 - w;
    return `<g class="sp2d-furniture-item ${active ? 'active' : ''}" data-cabinet-id="${id}">
      <polygon points="${[at(-w, -d), at(w, -d), at(w, d), at(-w, d)].map(p => `${p.x},${p.z}`).join(' ')}" class="sp2d-furn-body" vector-effect="non-scaling-stroke"/>
      ${line(at(-w, d), at(w, d), 'sp2d-furn-front')}
      ${partitionPositions(studioCtx, state).map(left => line(at(left + middle, -d), at(left + middle, d), 'sp2d-furn-bay')).join('')}
    </g>`;
  };
  return (wardrobes: readonly EditorCabinet[], activeId: number | null): string => wardrobes.map(piece => footprint(piece, piece.id === activeId)).join('');
}

/** Add-wall controls belong only to the free ends of wall chains. */
export function wallExtensionHandles(studio: Studio, zoom: number) {
  return studio.corners.flatMap(c => {
    if (cornerDegree(studio, c.id) !== 1) return [];
    const w = studio.walls.find(w => w.a === c.id || w.b === c.id)!;
    const line = wallLine(studio, w);
    if (!line) return [];
    const sign = w.b === c.id ? 1 : -1;
    return [{ cornerId: c.id, x: c.x + line.ux * sign * 26 / zoom, z: c.z + line.uz * sign * 26 / zoom }];
  });
}

/** Corner nodes drag existing walls; plus handles add a new wall at an open end. */
export function renderHandles(studio: Studio, selection: RoomSelection, zoom = 1): string {
  const out: string[] = [];
  for (const c of studio.corners) {
    const isCornerSel = selection?.kind === 'wall' && (studio.walls.find(w => w.id === selection.id)?.a === c.id || studio.walls.find(w => w.id === selection.id)?.b === c.id);
    out.push(`<g class="sp2d-corner-handle-group" data-corner-id="${esc(c.id)}">
      <circle cx="${c.x}" cy="${c.z}" r="${22 / zoom}" class="sp2d-hit-target" fill="transparent" pointer-events="all"/>
      <circle cx="${c.x}" cy="${c.z}" r="${(isCornerSel ? 9 : 7) * Math.min(1, zoom / .6) / zoom}" class="sp2d-handle-corner ${isCornerSel ? 'selected' : ''}" aria-label="Corner ${esc(c.id)}" vector-effect="non-scaling-stroke"/>
    </g>`);
  }
  for (const handle of wallExtensionHandles(studio, zoom)) {
    out.push(`<g class="sp2d-handle-extend" data-extend-id="${esc(handle.cornerId)}" transform="translate(${handle.x},${handle.z})"
      role="button" tabindex="0" aria-label="Add wall from open end">
      <circle r="${22 / zoom}" fill="transparent" pointer-events="all"/>
      <circle r="${9 / zoom}" class="sp2d-extend-circle" vector-effect="non-scaling-stroke"/>
      <path d="M ${-3.5 / zoom} 0 H ${3.5 / zoom} M 0 ${-3.5 / zoom} V ${3.5 / zoom}" class="sp2d-extend-plus" vector-effect="non-scaling-stroke"/>
    </g>`);
  }
  return out.join('');
}

/** Renders the architectural scale bar and north compass arrow in screen space. */
export function renderOverlays(t: ViewportTransform, insets: { bottom?: number; top?: number } = {}): string {
  const compass = `<g class="sp2d-compass" transform="translate(${t.width - 30}, ${Math.max(45, insets.top ?? 0)})">
    <circle cx="0" cy="0" r="18" class="sp2d-compass-ring"/>
    <polygon points="0,-14 5,2 0,-1 -5,2" class="sp2d-compass-arrow-n"/>
    <polygon points="0,14 5,-2 0,1 -5,-2" class="sp2d-compass-arrow-s"/>
    <text x="0" y="-18" class="sp2d-compass-label">N</text>
  </g>`;
  const scale = planScale(t.zoom, t.width);
  const y = Math.max(40, Math.min(t.height - 24, insets.bottom ?? t.height - 35));
  const scaleBar = `<g class="sp2d-scale-bar" transform="translate(20, ${y})">
    <line x1="0" y1="0" x2="${scale.pixels}" y2="0" class="sp2d-scale-line"/>
    <line x1="0" y1="-5" x2="0" y2="5" class="sp2d-scale-tick"/>
    <line x1="${scale.pixels}" y1="-5" x2="${scale.pixels}" y2="5" class="sp2d-scale-tick"/>
    <text x="0" y="-10" class="sp2d-scale-text">0</text>
    <text x="${scale.pixels}" y="-10" class="sp2d-scale-text">${scale.label}</text>
  </g>`;
  return `${compass}${scaleBar}`;
}

