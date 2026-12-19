/**
 * The toolbar's drawer: what a selection can do beyond the tools on its bar, as tiles that rise from the bar. It is opened
 * by the handle on the bar's top edge, a short line lifted in the middle, which takes no tool's place: pulled up, tapped,
 * or a mouse resting on it. A new action needs nothing here: the drawer lists whatever its selection's More holds
 * (contextual-actions.js).
 */

/** The least width a tile's icon and label need (px), and the widest the drawer grows on a large screen. */
const TILE_LEAST = 84, DRAWER_WIDEST = 600;
/** The room beside the drawer and inside it, both sides together (px). */
const DRAWER_ROOM = 24;
/** How long a mouse rests on the handle before the drawer opens, and how long it may be away before it closes (ms). */
const HOVER_OPEN = 120, HOVER_CLOSE = 280;
/** How far a press moves before it is a pull, and how far the pull goes before the drawer goes on by itself (px): the same
 * for a drawer of any height, since under the bar a phone has little room left to pull down. */
const PULL_STARTS = 6, PULL_SETTLES = 44;
/** The gap between the bar and the open drawer (px). */
export const DRAWER_GAP = 6;

/** How many tiles stand side by side for `count` actions on an editor this wide: as many as fit, the rows kept even, so
 * the last row is never a single tile left over from a full one. */
export function drawerColumns(count: number, width: number): number {
  const most = Math.max(1, Math.floor(Math.min(width - DRAWER_ROOM, DRAWER_WIDEST) / TILE_LEAST));
  return count <= most ? Math.max(1, count) : Math.ceil(count / Math.ceil(count / most));
}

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
    listen(target: EventTarget, type: string, listener: (e: Event) => void): void;
    cleanup(dispose: () => void): void;
  };
}

/** Opening and closing by the handle: pulled up or down with the drawer under the finger, tapped, or rested on by a mouse. */
export function createDrawerGestures({ bar, drawer, isOpen, isBusy, close, lifetime }: DrawerGesturePorts) {
  let timer: ReturnType<typeof setTimeout> | undefined, hovered = false;
  const wait = (run: () => void, ms: number) => { clearTimeout(timer); timer = setTimeout(run, ms); };
  const byMouse = (e: Event) => (e as PointerEvent).pointerType === 'mouse';
  /** How much of the drawer is still behind the bar (px). */
  const hide = (px: number) => drawer.style.setProperty('--drawer-hidden', px + 'px');
  const pulling = (on: boolean) => { for (const el of [bar, drawer]) el.toggleAttribute('data-drawer-pulling', on); };
  // The bar and the drawer are one place to the mouse: it may cross from the handle to a tile without the drawer closing.
  for (const el of [bar, drawer]) {
    lifetime.listen(el, 'pointerenter', () => { if (hovered) clearTimeout(timer); });
    lifetime.listen(el, 'pointerleave', e => {
      if (byMouse(e) && hovered) wait(() => { if (hovered && isOpen()) close(); hovered = false; }, HOVER_CLOSE);
    });
  }
  lifetime.cleanup(() => clearTimeout(timer));
  return {
    /** Wires a handle: `open(focus)` shows the drawer, moving the focus into it only when it was pressed. */
    bind(handle: HTMLElement, open: (focus: boolean) => void) {
      let pull: { id: number; y: number; from: number; hidden: number; moved: boolean } | null = null, pulled = false;
      handle.onpointerenter = e => {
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
        if (!pull || pull.id !== e.pointerId) return;
        const up = pull.y - e.clientY;
        if (!pull.moved) {
          if (Math.abs(up) < PULL_STARTS) return;
          if (!isOpen()) { if (up < 0) return; open(false); pull.from = drawer.offsetHeight; }
          pull.moved = pulled = true;
          hovered = false;
          pulling(true);
        }
        pull.hidden = Math.max(0, Math.min(drawer.offsetHeight, pull.from - up));
        hide(pull.hidden);
      };
      const release = (cancelled: boolean) => {
        if (!pull) return;
        const { moved, hidden, from } = pull, opening = from > 0;
        pull = null;
        if (!moved) return;
        pulling(false);
        hide(0);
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
        // Opened by the mouse resting on it: the click keeps it open instead of shutting what has just appeared.
        if (hovered && isOpen()) { hovered = false; return; }
        hovered = false;
        if (isOpen()) close(); else open(true);
      };
    },
  };
}
