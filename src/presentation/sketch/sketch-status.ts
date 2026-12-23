// What the sketch sheet's status line says: what was just tried, what is wrong with the piece, or what to do next.
import { INK_START } from '../../domain/sketch/ink/ink-read';
import type { SketchReading, SketchTool } from './sketch-desk';

const HINTS: Readonly<Record<SketchTool, string>> = {
  draw: 'Draw a line for a shelf or an upright. Add drawers, rails and the rest, and tap anything to change it.',
  move: 'Drag anything to move it. Drag the paper to look around.',
  erase: 'Tap what should go, or rub over it.',
};

/** Something the sheet has to say, and whether it is that something is wrong. */
export interface SketchSaying { readonly message: string; readonly bad: boolean }
/** What the status line goes by. */
export interface SketchMoment {
  /** The drawing as kept, read, and whether anything is drawn yet. */
  readonly reading: Pick<SketchReading, 'problems'> & { readonly seen: Pick<SketchReading['seen'], 'sketch' | 'problems'> };
  readonly begun: boolean;
  /** About what is held, or about what was just tried. */
  readonly said: SketchSaying | null | undefined;
  /** The fitting taken from the cards, waiting for its place. */
  readonly inHand: { readonly name: string | undefined } | null;
  readonly tool: SketchTool;
}
export interface SketchStatus {
  readonly text: string;
  /** Only what to do next: nothing has to be said. */
  readonly hint: boolean;
  readonly bad: boolean;
  /** Whether there is a piece that can be built. */
  readonly ready: boolean;
}

/** What the status line says now. */
export function sketchStatus({ reading, begun, said, inHand, tool }: SketchMoment): SketchStatus {
  const { seen: { sketch, problems } } = reading, first = problems[0]?.message ?? reading.problems[0]?.message;
  // Before there is a piece nothing is wrong: the lines drawn so far are on their way to one.
  const wrong = sketch ? first : undefined, ready = !!sketch && !first;
  if (said?.message) return { text: said.message, hint: false, bad: said.bad, ready };
  if (wrong) return { text: wrong, hint: false, bad: true, ready };
  if (inHand) return { text: `${inHand.name}: tap where it goes.`, hint: false, bad: false, ready };
  return { text: sketch ? HINTS[tool] : begun ? 'Keep going: two sides and a top make the piece.' : INK_START, hint: true, bad: false, ready };
}
