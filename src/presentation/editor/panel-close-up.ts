/** A view of the camera: where it looks from and at (camera-controller.js camNow). */
interface Pose { az: number; el: number; dist: number; x: number; y: number; z: number }

export interface PanelCloseUpPorts {
  /** The editor's root, which carries `props-open` while the settings panel is open. */
  readonly app: HTMLElement;
  /** The settings panel, which names its section in `data-context-section`. */
  readonly panel: HTMLElement;
  /** The canvas the model is drawn on: a drag on it is the person moving the view. */
  readonly canvas: HTMLElement;
  readonly camera: {
    camNow(): Pose;
    frameBox(bounds: { x: number; z: number; w: number; d: number; h: number; y: number }, az: number, el: number, padding: number, resizing: boolean, instant: boolean, zoom: boolean): void;
    cameraFlyTo(goal: Pose, zoom?: boolean): void;
    camRelease(): void;
  };
  /** The view's own zoom and sideways shift, which a framing sets back (camera-types.ts). */
  readonly cameraState: { vsT: number; vzT: number };
  /** Whether the panel is one piece's among several: it is small in a view of the whole room. */
  applies(): boolean;
  /** The piece the panel is for: where it stands (centimetres, its turn in degrees) and its size. */
  piece(): { readonly id: number; readonly x: number; readonly z: number; readonly y?: number; readonly angle?: number; readonly state: { readonly w: number; readonly h: number; readonly d: number } } | undefined;
  readonly lifetime: { listen(target: EventTarget, type: string, listener: (event: Event) => void): void; cleanup(dispose: () => void): void };
}

/** How far a pointer travels on the canvas before it is the person moving the view rather than a tap. Pixels. */
const DRAG = 8;
/** The least box framed, so a narrow cabinet is seen with a little of its neighbours rather than filling the screen. Centimetres. */
const LEAST = 200;

/**
 * Doors & handles for one piece among several (a cabinet in a kitchen): the view moves in on the piece while the panel
 * is open, so a change to its doors is seen, follows a tap onto another piece, and goes back to where it was when the
 * panel closes. Once the person moves the view themselves it is theirs: it stays as they left it. Every other panel
 * leaves the view alone, as before.
 */
export function createPanelCloseUp({ app, panel, canvas, camera, cameraState, applies, piece, lifetime }: PanelCloseUpPorts) {
  const win = app.ownerDocument.defaultView;
  let before: (Pose & { vs: number; vz: number; height: number }) | null = null, moved = false, shown: number | undefined, down: { x: number; y: number } | null = null, frameId = 0;
  /** The view's height: the camera keeps what it shows the same size as a sheet makes the view shorter (camera-controller.js
   * keepScreenSize), so a distance kept across the panel opening and closing is kept per pixel of height. */
  const height = () => Math.max(1, canvas.getBoundingClientRect().height);
  /** Looks at the piece from a little to the side and above, as a design opens on its furniture (furniture-framing.ts). */
  function frame() {
    const p = piece();
    if (!p) return;
    shown = p.id;
    const across = Math.max(p.state.w, p.state.d, LEAST);
    camera.frameBox({ x: p.x, z: p.z, w: across, d: across, h: Math.max(p.state.h, LEAST), y: (p.y ?? 0) + p.state.h / 2 }, (p.angle ?? 0) * Math.PI / 180 + .2, .16, 1.2, false, false, true);
  }
  const open = () => app.classList.contains('props-open') && panel.dataset.contextSection === 'handles';
  function enter() {
    if (before || !applies()) return;
    before = { ...camera.camNow(), vs: cameraState.vsT, vz: cameraState.vzT, height: height() }; moved = false;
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
    cameraState.vsT = back.vs; cameraState.vzT = back.vz;
  }
  const Observer = app.ownerDocument.defaultView?.MutationObserver;
  const watcher = Observer ? new Observer(() => { if (before && !open()) leave(); }) : null;
  watcher?.observe(app, { attributes: true, attributeFilter: ['class'] });
  watcher?.observe(panel, { attributes: true, attributeFilter: ['data-context-section'] });
  lifetime.listen(canvas, 'pointerdown', e => { if (before) down = { x: (e as PointerEvent).clientX, y: (e as PointerEvent).clientY }; });
  lifetime.listen(canvas, 'pointermove', e => {
    if (before && down && Math.hypot((e as PointerEvent).clientX - down.x, (e as PointerEvent).clientY - down.y) > DRAG) moved = true;
  });
  lifetime.listen(canvas, 'wheel', () => { if (before) moved = true; });
  // A tap that chose another piece: the view goes to it, unless the person has taken the view over.
  lifetime.listen(canvas, 'click', () => {
    down = null;
    if (!before || moved || !open() || !applies() || piece()?.id === shown) return;
    frame();
  });
  // The sheet a phone shows the panel in leaves less of the view: the piece is fitted again into what is left, a frame
  // after the camera has taken the new size itself.
  const Resize = win?.ResizeObserver, sized = Resize ? new Resize(() => {
    if (!before || moved || !open() || frameId) return;
    frameId = win!.requestAnimationFrame(() => { frameId = 0; if (before && !moved && open()) frame(); });
  }) : null;
  sized?.observe(canvas);
  lifetime.cleanup(() => { watcher?.disconnect(); sized?.disconnect(); if (frameId) win?.cancelAnimationFrame(frameId); });
  return { enter };
}
