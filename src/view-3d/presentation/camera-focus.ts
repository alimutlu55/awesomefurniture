import type { ChosenInside, EditorCabinet } from '../../editing/application/projects/editor-scene';
import { wardrobePanelThickness } from '../../furniture/domain/wardrobe/carcass';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

export interface FocusBox {
  x: number;
  y: number;
  w: number;
  h: number;
  d: number;
}

export const PANEL_GAP = 36;

/** The box the camera frames for a selection, under the studio's items. */
export function createCameraFocus({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createCameraFocus');

  function selectionFocusBox(ports: {
    model: { activeCabinet(): EditorCabinet };
    inspector: { inside(): boolean };
    geometry: {
      itemGeom(bay: number, item: number): any;
      dividerRect(d: any): any;
      widths(): number[];
      interiorFloor(): number;
      sectionSpaceMeasurements(bay: number, point: ChosenInside['space']): any;
    };
  }): { w: EditorCabinet; angle: number; box: FocusBox } {
    const w = ports.model.activeCabinet(), { bay, item, divider, space } = w.chosen, angle = (w.angle || 0) * Math.PI / 180;
    let box: FocusBox = { x: 0, y: w.state.h / 2, w: w.state.w, h: w.state.h, d: w.state.d };
    const g = item >= 0 ? ports.geometry.itemGeom(bay, item) : null;
    if (g) {
      box = { x: (g.x0 + g.x1) / 2 - w.state.w / 2, y: (g.y0 + g.y1) / 2, w: g.w + 18, h: g.h + 18, d: w.state.d };
    } else if (divider >= 0) {
      const d = w.state.dividers[divider]!, stock = wardrobePanelThickness(studioCtx, w.state);
      const r = ports.geometry.dividerRect(d);
      const base = -w.state.w / 2 + stock + ports.geometry.widths().slice(0, d.i).reduce((a: number, b: number) => a + b + stock, 0);
      box = { x: base + (r.x0 + r.x1) / 2, y: ports.geometry.interiorFloor() + (r.y0 + r.y1) / 2, w: Math.max(50, r.x1 - r.x0 + 24), h: Math.max(50, r.y1 - r.y0 + 24), d: w.state.d };
    } else if (ports.inspector.inside()) {
      const r = ports.geometry.sectionSpaceMeasurements(bay, space), stock = wardrobePanelThickness(studioCtx, w.state);
      const base = -w.state.w / 2 + stock + ports.geometry.widths().slice(0, bay).reduce((a: number, b: number) => a + b + stock, 0);
      box = { x: base + (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2, w: r.w + 18, h: r.h + 18, d: w.state.d };
    }
    return { w, angle, box };
  }
  return { selectionFocusBox };
}

/** Stands the camera where its state says: round its target at its angles and distance, looking at it. */
export function aimCamera(cam: import('three').Camera, { tgt, dist, az, el }: Pick<import('./camera-types').CameraState, 'tgt' | 'dist' | 'az' | 'el'>) {
  cam.position.set(tgt.x + dist * Math.cos(el) * Math.sin(az), tgt.y + dist * Math.sin(el), tgt.z + dist * Math.cos(el) * Math.cos(az));
  cam.lookAt(tgt);
}

export function cameraAnchoredTarget(target: { x: number; y: number; z: number }, anchor: { x: number; y: number; z: number } | null, ratio: number) {
  if (!anchor) return { x: target.x, y: target.y, z: target.z };
  return { x: anchor.x + (target.x - anchor.x) * ratio, y: anchor.y + (target.y - anchor.y) * ratio, z: anchor.z + (target.z - anchor.z) * ratio };
}

export function modelHalfWidthPx(box: FocusBox, angle: number, az: number, el: number, dist: number, viewWidth: number, viewHeight: number) {
  const a = az - angle, e = el, d = dist, tanH = Math.tan(35 * Math.PI / 360) * viewWidth / viewHeight;
  let frac = 0;
  for (const x of [-box.w / 2, box.w / 2]) {
    for (const y of [-box.h / 2, box.h / 2]) {
      for (const z of [-box.d / 2, box.d / 2]) {
        const depth = x * Math.cos(e) * Math.sin(a) + y * Math.sin(e) + z * Math.cos(e) * Math.cos(a);
        const horizontal = x * Math.cos(a) - z * Math.sin(a);
        const range = Math.max(1, d - depth);
        frac = Math.max(frac, Math.abs(horizontal) / (range * tanH));
      }
    }
  }
  return Math.min(1, frac) * viewWidth / 2;
}

export function measurePanelRight($: (sel: string) => HTMLElement): number {
  try {
    const panel = $('#left')?.getBoundingClientRect?.(), view = $('#view').getBoundingClientRect();
    const right = panel && panel.width > 0 ? panel.right - (view.left ?? 0) : NaN;
    return $('#app').classList.contains('props-open') && Number.isFinite(right) ? Math.max(0, right) : 340;
  } catch { return 340; }
}

/** How far back a camera at `angle` and `elevation` stands to see every corner of `bounds` in a view of `aspect` (35° tall). */
export function cameraFitDistance(bounds: { w: number; h: number; d: number }, angle: number, elevation: number, aspect: number, minimum = 120) {
  const tanV = Math.tan(35 * Math.PI / 360), tanH = tanV * aspect;
  let distance = minimum;
  for (const x of [-bounds.w / 2, bounds.w / 2]) {
    for (const y of [-bounds.h / 2, bounds.h / 2]) {
      for (const z of [-bounds.d / 2, bounds.d / 2]) {
        const depth = x * Math.cos(elevation) * Math.sin(angle) + y * Math.sin(elevation) + z * Math.cos(elevation) * Math.cos(angle);
        const horizontal = x * Math.cos(angle) - z * Math.sin(angle);
        const vertical = -x * Math.sin(elevation) * Math.sin(angle) + y * Math.cos(elevation) - z * Math.sin(elevation) * Math.cos(angle);
        distance = Math.max(distance, depth + Math.abs(horizontal) / tanH, depth + Math.abs(vertical) / tanV);
      }
    }
  }
  return distance;
}
