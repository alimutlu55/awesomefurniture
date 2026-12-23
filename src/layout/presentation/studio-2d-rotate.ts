import { quarterTurnCabinet } from '../application/commands/cabinet-turn';
import type { DesignHistory } from '../../editing/application/history/design-edits';
import type { OpenEdit } from '../../editing/application/history/open-edit';
import type { EditorCabinet } from '../../editing/application/projects/editor-scene';
import { createTransform, type Point2D, type ViewportTransform } from '../../room/presentation/studio-2d-canvas';
import { esc } from '../../kit/presentation/editor-format.js';
import { snapTurn } from '../../kit/domain/pieces/piece-motion';

/** What turns: a wardrobe, or anything shaped like one for the handle (a bed). */
type Turning = Pick<EditorCabinet, 'id' | 'x' | 'z' | 'angle'> & { readonly state: { readonly d: number } };
interface RotationPorts {
  cabinet(): Turning | undefined;
  transform(): ViewportTransform;
  readonly history: Pick<DesignHistory, 'begin'>;
  previewRotation(id: number, angle: number, from: { x: number; z: number }): boolean;
  restorePose(id: number, pose: { x: number; z: number; angle: number }): void;
  settleCabinet(id: number): string | null | undefined;
  /** Draws the plan again. */
  render(): void;
}
export function rotationHandle(c: Turning, t: ViewportTransform, turning = false): string {
  const a = c.angle * Math.PI / 180, distance = c.state.d / 2 + 36 / t.zoom;
  const p = createTransform(t).toScreen({ x: c.x - Math.sin(a) * distance, z: c.z - Math.cos(a) * distance });
  return `<g class="sp2d-rotate" data-rotate-id="${esc(c.id)}" role="button" tabindex="0" aria-label="Turn furniture. Drag or press R">
    <circle cx="${p.x}" cy="${p.z}" r="22" fill="transparent" pointer-events="all"/>
    <circle cx="${p.x}" cy="${p.z}" r="12" class="sp2d-rotate-disc"/>
    <text x="${p.x}" y="${p.z + 5}" text-anchor="middle">↻</text>
    ${turning ? `<text aria-hidden="true" x="${p.x}" y="${p.z - 20}" text-anchor="middle" class="sp2d-angle-halo">${Math.round(c.angle)}°</text>
      <text x="${p.x}" y="${p.z - 20}" text-anchor="middle" class="sp2d-angle">${Math.round(c.angle)}°</text>` : ''}
  </g>`;
}
export function createPlanRotation(ports: RotationPorts) {
  let drag: { id: number; pointer: number; from: { x: number; z: number; angle: number }; polar: number; edit: OpenEdit } | null = null;
  const point = (e: PointerEvent, svg: Element): Point2D => {
    const r = svg.getBoundingClientRect();
    return createTransform(ports.transform()).toScene(e.clientX - r.left, e.clientY - r.top);
  };
  function finish(cancel = false) {
    if (!drag) return;
    const g = drag; drag = null;
    const c = ports.cabinet();
    if (!cancel && c && !ports.settleCabinet(g.id)) { g.edit.keep(); return; }
    ports.restorePose(g.id, g.from);
    g.edit.drop();
  }
  return {
    active: () => !!drag,
    down(e: PointerEvent, svg: Element) {
      if (drag) { finish(true); return false; }
      if (!(e.target as Element).closest('[data-rotate-id]') || e.button !== 0) return false;
      const c = ports.cabinet(); if (!c) return false;
      const p = point(e, svg);
      drag = { id: c.id, pointer: e.pointerId, from: { x: c.x, z: c.z, angle: c.angle },
        polar: Math.atan2(p.x - c.x, p.z - c.z), edit: ports.history.begin() };
      ports.render(); return true;
    },
    move(e: PointerEvent, svg: Element) {
      if (!drag || e.pointerId !== drag.pointer) return;
      const p = point(e, svg), a = Math.atan2(p.x - drag.from.x, p.z - drag.from.z) - drag.polar;
      // The turn every piece shares: 5° steps with a quarter-turn catch; Shift turns exactly.
      ports.previewRotation(drag.id, snapTurn(drag.from.angle + Math.atan2(Math.sin(a), Math.cos(a)) * 180 / Math.PI, e.shiftKey), drag.from);
      drag.edit.show();
    },
    finish,
    quarterTurn() {
      if (drag) return;
      const c = ports.cabinet(); if (!c) return;
      const edit = ports.history.begin();
      quarterTurnCabinet(c, ports);
      edit.keep();
    },
  };
}
