import type { EditorScene } from '../../../editing/application/projects/editor-scene';
import type { TrackEvent } from '../../../usage/application/analytics-port';
import type { NextStep } from '../../../design/domain/project/next-step';

/** Someone coming back: given by the app only for the first design a return visit opens (src/app/design-workspace.ts). */
export interface ReturnVisit {
  /** Whole days since the editor was last used here (0: earlier today). */
  readonly daysAway: number;
  /** The design's own name, shown as the person wrote it. */
  readonly designName: string;
  /** A guest whose work lives only in this browser, not reminded lately: the card offers an account. */
  readonly keepSafe: boolean;
  /** "Not now" on that offer: the app holds it back for a while (KEEP_SAFE_SNOOZE_MS). */
  snoozeKeepSafe(): void;
}

/** What the return card needs from the editor: where to sit, its lifetime, the design, and the step it can start. */
export interface ReturnCardPorts {
  readonly dom: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>, '$'>>;
  readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen' | 'cleanup'>>;
  readonly visit: ReturnVisit;
  readonly scene: () => EditorScene;
  /** Blocking findings of the engine's check on the design now; read only once its inside is planned. */
  readonly blocking: () => number;
  /** Starts the step: Add furniture, Auto design on the empty piece, Design check, the drawings. */
  readonly start: (step: NextStep) => void;
  /** Opens the account sheet to create an account for this browser's work. */
  readonly keepSafe: () => void;
  readonly track?: TrackEvent | undefined;
  /** Filter for which next steps may be offered. */
  readonly allowedSteps?: ((step: NextStep) => boolean) | undefined;
  readonly now?: (() => number) | undefined;
}

/** A guest with cloud saving, not reminded lately, who did not get the return card this visit (src/app/return-visit.ts). */
export interface KeepWorkOffer {
  /** "Not now" or ×: the app holds the offer back for a while (KEEP_SAFE_SNOOZE_MS). */
  snooze(): void;
}

/** What the first-visit offer to keep a guest's work needs from the editor. */
export interface KeepWorkOfferPorts {
  readonly dom: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>, '$'>>;
  readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>,
    'listen' | 'cleanup' | 'timeout'>>;
  readonly offer: KeepWorkOffer;
  /** The design holds work the person did in this visit. */
  readonly working: () => boolean;
  /** The number of pieces in the design, for analytics. */
  readonly pieces: () => number;
  /** Another panel or sheet is open: the offer waits. */
  readonly busy: () => boolean;
  readonly keepSafe: () => void;
  readonly track?: TrackEvent | undefined;
  readonly now?: (() => number) | undefined;
}
