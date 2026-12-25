// What the keys do while the sketch sheet is open: undo and redo, copy and paste, a letter for each tool, the arrows for
// what is picked, and Escape, which gives up one thing at a time.
import type { SketchItem } from '../../../design/domain/sketch/sketch';
import type { createSketchBar } from './sketch-bar';
import type { createSketchCorners } from './sketch-corners';
import type { SketchDesk, SketchTool } from './sketch-desk';
import type { createSketchHands } from './sketch-hands';
import type { createSketchKit } from './sketch-kit';
import type { createSketchPicked } from './sketch-picked';
import type { SketchSheetPorts } from './sketch-sheet.ports';

const TOOL_KEYS: Readonly<Record<string, SketchTool>> = { v: 'move', p: 'draw', e: 'erase' };
/** Which way each arrow goes: across and up. */
const ARROWS: Readonly<Record<string, readonly [number, number]>> = { arrowup: [0, 1], arrowdown: [0, -1], arrowleft: [-1, 0], arrowright: [1, 0] };

/** The parts of the sheet its keys work on. */
interface SketchKeyPorts {
  readonly root: HTMLElement;
  readonly lifetime: Pick<SketchSheetPorts['lifetime'], 'listen'>;
  readonly desk: Pick<SketchDesk, 'picked' | 'pick' | 'say'>;
  readonly bar: Pick<ReturnType<typeof createSketchBar>, 'shut'>;
  readonly hands: Pick<ReturnType<typeof createSketchHands>, 'giveUp' | 'pasteAt'>;
  readonly kit: Pick<ReturnType<typeof createSketchKit>, 'inHand' | 'pulling' | 'putBack'>;
  readonly corners: Pick<ReturnType<typeof createSketchCorners>, 'unpick' | 'picked'>;
  readonly chosen: Pick<ReturnType<typeof createSketchPicked>, 'copied' | 'duplicate' | 'nudge' | 'remove'>;
  /** What a button of the rail does (undo, redo), by its name. */
  action(act: string): void;
  take(tool: SketchTool): void;
  /** Escape with nothing left to give up: the sheet closes as its Cancel does. */
  leave(): void;
}
/** What was copied last. */
interface Clipboard { item?: SketchItem }
/** What a key does, once it is known to be the sheet's; undefined leaves the key to the browser. */
type Deed = (() => void) | undefined;

/** The keys of the open sheet. They are its own, wherever the last click left the focus. */
export function createSketchKeys(ports: SketchKeyPorts) {
  const { root, lifetime } = ports, clipboard: Clipboard = {};
  lifetime.listen(root.ownerDocument, 'keydown', (e: Event) => {
    const ev = e as KeyboardEvent, at = ev.composedPath()[0] as HTMLElement | undefined;
    if (root.hidden || root.querySelector('.intro-card:not([hidden]),.sk-ask[open]')) return;
    const typing = !!at && ['INPUT', 'SELECT', 'TEXTAREA'].includes(at.tagName), key = ev.key.toLowerCase();
    if (ev.key === 'Escape') {
      ev.stopPropagation();
      if (typing) at!.blur();
      // Leaving a box is a step of its own.
      if (giveUp(ports) || typing) return;
      // The browser would close with the same key the question it opens.
      ev.preventDefault();
      ports.leave();
      return;
    }
    if (typing) return;
    const deed = ev.metaKey || ev.ctrlKey ? commandDeed(ports, clipboard, key, ev.shiftKey) : ev.altKey ? undefined : plainDeed(ports, key, ev.shiftKey ? 10 : 1);
    if (!deed) return;
    ev.preventDefault(); ev.stopPropagation();
    deed();
  }, { capture: true });
}

/** Escape gives up one thing: the row that is open, else what is held, else what is in hand, else what is picked.
 * False when there was nothing to give up. */
function giveUp({ bar, hands, kit, corners, desk }: SketchKeyPorts): boolean {
  if (bar.shut() || hands.giveUp()) return true;
  if (kit.inHand || kit.pulling) { kit.putBack(); return true; }
  const { panel, item, cell } = desk.picked(), picked = !!panel || !!item || cell !== undefined || !!corners.picked;
  corners.unpick(); desk.pick({});
  return picked;
}

/** What a key does with Command or Ctrl. Copy is the sheet's only with a fitting picked, paste only once one was copied. */
function commandDeed({ chosen, hands, desk, action }: SketchKeyPorts, clipboard: Clipboard, key: string, shift: boolean): Deed {
  if (key === 'z' || key === 'y') return () => action(key === 'y' || shift ? 'redo' : 'undo');
  if (key === 'd') return () => chosen.duplicate();
  const copied = key === 'c' ? chosen.copied() : undefined, { item } = clipboard;
  if (copied) return () => { clipboard.item = copied; };
  if (key === 'v' && item) return () => { if (!hands.pasteAt(item)) desk.say('Point at the space to paste it into.', false); };
  return undefined;
}

/** What a key does by itself; `step`: how far an arrow goes, cm. The arrows are the sheet's only with something picked. */
function plainDeed({ chosen, desk, take }: SketchKeyPorts, key: string, step: number): Deed {
  if (key === 'delete' || key === 'backspace') return () => chosen.remove();
  const arrow = ARROWS[key], tool = TOOL_KEYS[key], { panel, item } = desk.picked();
  if (arrow && (panel || item)) return () => chosen.nudge(arrow[0] * step, arrow[1] * step);
  return tool && (() => take(tool));
}
