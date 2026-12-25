import type { SettingsPanel } from './settings-panel';

/** A view of the camera: where it looks from and at (camera-controller.js camNow). */
interface Pose { az: number; el: number; dist: number; x: number; y: number; z: number }

export interface PieceCloseUpPorts {
  readonly settings: SettingsPanel;
  /** The canvas the model is drawn on: a drag on it is the person moving the view. */
  readonly canvas: HTMLElement;
  readonly camera: {
    camNow(): Pose;
    frameBox(bounds: { x: number; z: number; w: number; d: number; h: number; y: number }, az: number, el: number, padding: number, resizing: boolean, instant: boolean, zoom: boolean): void;
    cameraFlyTo(goal: Pose, zoom?: boolean): void;
    camRelease(): void;
  };
  /** The view's own zoom, which a framing sets back (camera-types.ts). */
  readonly cameraState: { vzT: number };
  /** Whether one piece among several is chosen: it is small in a view of the whole room. */
  near(): boolean;
  /** Hears of every change, what is chosen among them. */
  readonly changes: { listen(heard: () => void): () => void };
  /** The piece that is chosen: where it stands (centimetres, its turn in degrees) and its size. */
  piece(): { readonly id: number; readonly x: number; readonly z: number; readonly y?: number; readonly angle?: number; readonly state: { readonly w: number; readonly h: number; readonly d: number } } | undefined;
  /** Where a point of the piece's front is on the view: `x` from its left outer face, `y` from its floor (scene-picking.js). */
  frontScreen(x: number, y: number): { readonly x: number; readonly y: number; readonly behind: boolean };
  readonly lifetime: { listen(target: EventTarget, type: string, listener: (event: Event) => void): void; cleanup(dispose: () => void): void };
}

/** How far a pointer travels on the canvas before it is the person moving the view rather than a tap. Pixels. */
const DRAG = 8;
/** The least box framed, so a narrow cabinet is seen with a little of its neighbours rather than filling the screen. Centimetres. */
const LEAST = 200;
/** The view's top the buttons over it cover. Pixels. */
const BUTTONS = 66;

/**
 * The view moves in on a piece that is tapped among several (a cabinet in a kitchen), so what is done to it is seen, follows
 * a tap onto another piece, and goes back to where it was once nothing is chosen. A piece alone keeps the view it has, unless
 * the sheet a phone shows its Fronts in leaves part of it out of view: then the view steps back until it is whole again, for
 * as long as the panel is open. Once the person moves the view themselves it is theirs: it stays as they left it.
 */
export function createPieceCloseUp({ settings, canvas, camera, cameraState, near, changes, piece, frontScreen, lifetime }: PieceCloseUpPorts) {
  const win = canvas.ownerDocument.defaultView;
  let before: (Pose & { vz: number; height: number }) | null = null, moved = false, shown: number | undefined, down: { x: number; y: number } | null = null, dragged = false, frameId = 0;
  /** The view's height: the camera keeps what it shows the same size as a sheet makes the view shorter (camera-controller.js
   * keepScreenSize), so a distance kept across the panel opening and closing is kept per pixel of height. */
  const height = () => Math.max(1, canvas.getBoundingClientRect().height);
  /** Looks at the piece from a little to the side and above, as a design opens on its furniture (furniture-framing.ts). */
  function frame() {
    const p = piece();
    if (!p) return;
    shown = p.id;
    // Alone it is seen from where it was, only from further back.
    const { w, d, h } = p.state, turn = (p.angle ?? 0) * Math.PI / 180, y = (p.y ?? 0) + h / 2;
    if (!near()) {
      const now = camera.camNow(), [c, s] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
      camera.frameBox({ x: p.x, z: p.z, w: w * c + d * s, d: w * s + d * c, h, y }, now.az, now.el, 1.08, false, false, true);
      return;
    }
    const across = Math.max(w, d, LEAST);
    camera.frameBox({ x: p.x, z: p.z, w: across, d: across, h: Math.max(h, LEAST), y }, turn + .2, .16, 1.2, false, false, true);
  }
  /** Whether there is something to be close to. */
  const wanted = () => near() || settings.shows('handles');
  /** Whether the piece's front stands whole in the view, clear of the buttons over it. */
  function whole() {
    const p = piece(), view = canvas.getBoundingClientRect();
    if (!p) return true;
    const { w, h } = p.state;
    return [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => frontScreen(x!, y!)).every(c => !c.behind && c.x >= 0 && c.x <= view.width && c.y >= BUTTONS && c.y <= view.height);
  }
  function enter() {
    if (before || (!near() && whole())) return;
    before = { ...camera.camNow(), vz: cameraState.vzT, height: height() }; moved = false;
    frame();
  }
  function leave() {
    const back = before;
    before = null; down = null;
    if (frameId) win?.cancelAnimationFrame(frameId);
    frameId = 0;
    if (!back || moved) return;
    camera.camRelease();
    camera.cameraFlyTo({ ...back, dist: back.dist * height() / back.height }, true);
    cameraState.vzT = back.vz;
  }
  /** Goes to the piece that is chosen among several, or to another one, unless the person has taken the view over. */
  function follow() {
    if (!near()) return;
    if (!before) enter(); else if (!moved && piece()?.id !== shown) frame();
  }
  /** Once it is close it stays with what is chosen, however that was; a press on the canvas may still become a drag. */
  const settle = () => { if (before && !wanted()) leave(); else if (before && !down) follow(); };
  settings.listen(settle);
  lifetime.cleanup(changes.listen(settle));
  lifetime.listen(canvas, 'pointerdown', e => { down = { x: (e as PointerEvent).clientX, y: (e as PointerEvent).clientY }; dragged = false; });
  lifetime.listen(canvas, 'pointermove', e => {
    if (!down || Math.hypot((e as PointerEvent).clientX - down.x, (e as PointerEvent).clientY - down.y) <= DRAG) return;
    dragged = true;
    if (before) moved = true;
  });
  lifetime.listen(canvas, 'wheel', () => { if (before) moved = true; });
  for (const end of ['pointerup', 'pointercancel']) lifetime.listen(canvas, end, () => { down = null; });
  // A tap that chose a piece, or another one.
  lifetime.listen(canvas, 'click', () => { if (!dragged) follow(); });
  // The sheet a phone shows the panel in leaves less of the view: the piece is fitted again into what is left, a frame
  // after the camera has taken the new size itself.
  const Resize = win?.ResizeObserver, sized = Resize ? new Resize(() => {
    if (moved || !wanted() || frameId) return;
    frameId = win!.requestAnimationFrame(() => { frameId = 0; if (moved || !wanted()) return; if (before) frame(); else if (settings.shows('handles')) enter(); });
  }) : null;
  sized?.observe(canvas);
  lifetime.cleanup(() => { sized?.disconnect(); if (frameId) win?.cancelAnimationFrame(frameId); });
  return { enter, follow };
}
