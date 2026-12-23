import { furnitureTraits } from '../furniture/furniture-traits';
import type { EditorDesign } from '../wardrobe/editor-design';

/**
 * The one thing that moves a design closer to being made, read from the design as it is: furniture to add, then the
 * inside to plan (furniture Auto design can plan), then what stops it being built, then the drawings to build it from.
 * The return card offers it to someone coming back, so that a visit starts from where the work stopped.
 */
export type NextStep = 'add-furniture' | 'plan-inside' | 'fix-findings' | 'drawings';
/** The pieces of a design, as the editor holds them. */
type Pieces = { readonly wardrobes: readonly { readonly state: Pick<EditorDesign, 'secs' | 'product'> }[] };

/** `blocking`: how many blocking findings the engine's check has on the design (read only when it matters). */
export function nextStep(scene: Pieces, blocking: () => number, allowed: (step: NextStep) => boolean = () => true): NextStep {
  if (!scene.wardrobes.length) return 'add-furniture';
  if (allowed('plan-inside') && emptyPieceIndex(scene) >= 0) return 'plan-inside';
  if (allowed('fix-findings') && blocking() > 0) return 'fix-findings';
  return allowed('drawings') ? 'drawings' : 'add-furniture';
}

/** The first piece whose inside is still empty, to select before Auto design opens on it. */
export function emptyPieceIndex(scene: Pieces): number {
  return scene.wardrobes.findIndex(c => furnitureTraits(c.state).autoDesign && c.state.secs.every(section => !section.length));
}

/** Coming back after this long, to a design with work in it, opens the return card. */
export const RETURN_AFTER_MS = 6 * 3_600_000;
/** "Not now" on the reminder to keep work in an account holds it back this long. */
export const KEEP_SAFE_SNOOZE_MS = 14 * 86_400_000;

export interface ReturnContext {
  /** Time since the editor was last used in this browser; null on a first visit. */
  readonly awayMs: number | null;
  /** The design that opened holds work (hasDesignWork), and opened as the person's own (not a link or a starter). */
  readonly resumable: boolean;
  /** Signed in as a guest, so the work lives only in this browser. */
  readonly guest: boolean;
  /** The person asked not to be reminded about an account for now. */
  readonly keepSafeSnoozed: boolean;
}

/** Whether to show the return card, and whether it also offers to keep the work in an account. */
export function returnPrompt(context: ReturnContext): { readonly keepSafe: boolean } | null {
  if (!context.resumable || context.awayMs === null || context.awayMs < RETURN_AFTER_MS) return null;
  return { keepSafe: context.guest && !context.keepSafeSnoozed };
}

/**
 * A guest working on a design in a visit without the return card is offered an account once: after this much time
 * since the design first held work, at the first pause this long (so it never lands under a finger or mid-gesture).
 * Some browsers clear what a site keeps after a week without a visit, so waiting for a return can be too late.
 */
export const KEEP_WORK_AFTER_MS = 3 * 60_000, KEEP_WORK_PAUSE_MS = 12_000;
export function keepWorkDue(workingSince: number | null, lastInput: number, now: number): boolean {
  return workingSince !== null && now - workingSince >= KEEP_WORK_AFTER_MS && now - lastInput >= KEEP_WORK_PAUSE_MS;
}
