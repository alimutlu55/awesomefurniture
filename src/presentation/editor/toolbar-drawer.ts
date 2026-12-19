/**
 * The toolbar's drawer: what a selection can do beyond the tools on its bar. The bar itself grows taller, one surface, and
 * the further actions stand on it as tiles above its tools. It is opened by the handle on the bar's top edge, a short line
 * lifted in the middle, which takes no tool's place and rides up with the edge: pulled up, tapped, or a mouse resting on
 * it. A new action needs nothing here: the drawer lists whatever its selection's More holds (contextual-actions.js).
 */

/** The room between the risen edge and the tiles, where the handle stands, and how far the tiles reach down into the room
 * the handle left at the top of the bar (px). */
const DRAWER_HEAD = 18, DRAWER_FOOT = 12;
/** How long a mouse rests on the handle before the drawer opens, and how long it may be away before it closes (ms). */
const HOVER_OPEN = 120, HOVER_CLOSE = 280;
/** How far a press moves before it is a pull, and how far the pull goes before the drawer goes on by itself (px): the same
 * for a drawer of any height, since under the bar a phone has little room left to pull down. */
const PULL_STARTS = 6, PULL_SETTLES = 44;
/** How far a mouse may have moved since the drawer opened under it for its click to be meant for the handle still (px). */
const REST_REACH = 6;

/** How many tiles stand side by side for `count` actions: as many as the bar has tools (`tools`), so each tile stands
 * above a tool. Where a label does not fit that (`fits`), as many as do, the rows kept even. */
export function drawerColumns(count: number, tools: number, fits: (columns: number) => boolean): number {
  if (tools > 1 && fits(tools)) return tools;
  let most = Math.max(1, Math.min(count, tools - 1));
  while (most > 1 && !fits(most)) most--;
  return Math.max(1, Math.ceil(count / Math.ceil(count / most)));
}

/** Stands the drawer's tiles on its bar, inside `app`, and raises the bar's edge over them, less what is still `hidden`
 * (px) while it is pulled. */
export function raiseDrawer(app: HTMLElement, bar: HTMLElement, drawer: HTMLElement) {
  const bounds = app.getBoundingClientRect(), frame = bar.getBoundingClientRect();
  drawer.style.left = frame.x - bounds.x + 'px';
  drawer.style.width = frame.width + 'px';
  drawer.style.bottom = bounds.bottom - frame.top - DRAWER_FOOT + 'px';
  hideDrawer(bar, drawer, bar.hasAttribute('data-drawer-pulling') ? parseFloat(drawer.style.getPropertyValue('--drawer-hidden')) || 0 : 0);
}
/** How far the bar's edge rises for the whole drawer (px). */
const drawerRise = (drawer: HTMLElement) => drawer.offsetHeight + DRAWER_HEAD - DRAWER_FOOT;
function hideDrawer(bar: HTMLElement, drawer: HTMLElement, hidden: number) {
  drawer.style.setProperty('--drawer-hidden', hidden + 'px');
  bar.style.setProperty('--drawer-rise', drawerRise(drawer) - hidden + 'px');
}
/** The bar is its own height again. */
export const lowerDrawer = (bar: HTMLElement) => bar.style.setProperty('--drawer-rise', '0px');

/** The handle on the bar's top edge: the selection's More. One curved line: lifted in the middle, level while it is
 * pulled, dipped while the drawer is open. */
export function createDrawerHandle(document: Document): HTMLButtonElement {
  const handle = document.createElement('button');
  handle.type = 'button';
  handle.className = 'toolbar-handle';
  handle.dataset.action = 'more';
  handle.setAttribute('aria-label', 'More');
  handle.setAttribute('aria-haspopup', 'menu');
  handle.setAttribute('aria-expanded', 'false');
  handle.innerHTML = '<svg viewBox="0 0 36 10" aria-hidden="true"><path d="M3 7.2 13.6 3.9Q18 2.5 22.4 3.9L33 7.2"/></svg>';
  return handle;
}

export interface DrawerGesturePorts {
  /** The bar the handle stands on. */
  bar: HTMLElement;
  drawer: HTMLElement;
  /** Whether the drawer (not another of the bar's menus) is open now. */
  isOpen(): boolean;
  /** Whether any of the bar's menus is open now: a mouse passing over the handle never replaces it. */
  isBusy(): boolean;
  close(): void;
  lifetime: {
    listen(target: EventTarget, type: string, listener: (e: Event) => void, options?: boolean): void;
    cleanup(dispose: () => void): void;
  };
}

/** Opening and closing by the handle: pulled up or down with the drawer under the finger, tapped, or rested on by a mouse. */
export function createDrawerGestures({ bar, drawer, isOpen, isBusy, close, lifetime }: DrawerGesturePorts) {
  let timer: ReturnType<typeof setTimeout> | undefined, hovered = false, rest = { x: 0, y: 0 };
  const wait = (run: () => void, ms: number) => { clearTimeout(timer); timer = setTimeout(run, ms); };
  const byMouse = (e: Event) => (e as PointerEvent).pointerType === 'mouse';
  /** Opened by the mouse resting on the handle, which then rides up from under it: a click where the mouse still is was
   * meant for the handle, not for the tile that has just come there. It keeps the drawer open. */
  const keepsOpen = (e: Event) => {
    const { clientX, clientY } = e as MouseEvent;
    if (!hovered || !isOpen() || Math.hypot(clientX - rest.x, clientY - rest.y) > REST_REACH) return false;
    hovered = false;
    return true;
  };
  const pulling = (on: boolean) => { for (const el of [bar, drawer]) el.toggleAttribute('data-drawer-pulling', on); };
  // The bar and the drawer are one place to the mouse: it may cross from the handle to a tile without the drawer closing.
  for (const el of [bar, drawer]) {
    lifetime.listen(el, 'pointerenter', () => { if (hovered) clearTimeout(timer); });
    lifetime.listen(el, 'pointerleave', e => {
      if (byMouse(e) && hovered) wait(() => { if (hovered && isOpen()) close(); hovered = false; }, HOVER_CLOSE);
    });
    lifetime.listen(el, 'click', e => { if (keepsOpen(e)) { e.preventDefault(); e.stopPropagation(); } }, true);
  }
  lifetime.cleanup(() => clearTimeout(timer));
  return {
    /** Wires a handle: `open(focus)` shows the drawer, moving the focus into it only when it was pressed. */
    bind(handle: HTMLElement, open: (focus: boolean) => void) {
      let pull: { id: number; y: number; from: number; hidden: number; moved: boolean } | null = null, pulled = false;
      handle.onpointerenter = e => {
        rest = { x: e.clientX, y: e.clientY };
        if (byMouse(e) && !isBusy()) wait(() => { if (!handle.isConnected || isBusy() || pull) return; hovered = true; open(false); }, HOVER_OPEN);
      };
      handle.onpointerleave = () => { if (!hovered) clearTimeout(timer); };
      handle.onpointerdown = e => {
        if (!e.isPrimary || e.button !== 0) return;
        clearTimeout(timer);
        pulled = false;
        pull = { id: e.pointerId, y: e.clientY, from: 0, hidden: 0, moved: false };
        handle.setPointerCapture(e.pointerId);
      };
      handle.onpointermove = e => {
        if (!isOpen()) rest = { x: e.clientX, y: e.clientY };
        if (!pull || pull.id !== e.pointerId) return;
        const up = pull.y - e.clientY;
        if (!pull.moved) {
          if (Math.abs(up) < PULL_STARTS) return;
          if (!isOpen()) { if (up < 0) return; open(false); pull.from = drawerRise(drawer); }
          pull.moved = pulled = true;
          hovered = false;
          pulling(true);
        }
        pull.hidden = Math.max(0, Math.min(drawerRise(drawer), pull.from - up));
        hideDrawer(bar, drawer, pull.hidden);
      };
      const release = (cancelled: boolean) => {
        if (!pull) return;
        const { moved, hidden, from } = pull, opening = from > 0;
        pull = null;
        if (!moved) return;
        pulling(false);
        hideDrawer(bar, drawer, 0);
        // Short of PULL_SETTLES, or interrupted, it goes back to where it was.
        if (opening ? cancelled || from - hidden < PULL_SETTLES : !cancelled && hidden >= PULL_SETTLES) close();
      };
      handle.onpointerup = () => release(false);
      handle.onpointercancel = () => release(true);
      handle.onlostpointercapture = () => release(true);
      handle.onclick = () => {
        clearTimeout(timer);
        // The end of a pull is not a tap.
        if (pulled) { pulled = false; return; }
        hovered = false;
        if (isOpen()) close(); else open(true);
      };
    },
  };
}
