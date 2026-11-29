import type { EditorScene } from '../../application/projects/editor-scene';
import type { TrackEvent } from '../../application/analytics/analytics-port';
import type { NextStep } from '../../domain/project/next-step';

/** Someone coming back: given by the app only for the first design a return visit opens (src/app/design-workspace.ts). */
export interface ReturnVisit {
  /** Whole days since the editor was last used here (0: earlier today). */
  readonly daysAway: number;
  readonly visitNumber: number;
  /** The design's own name, shown as the person wrote it. */
  readonly designName: string;
  /** A guest whose work lives only in this browser, not reminded lately: the card offers an account. */
  readonly keepSafe: boolean;
  /** "Not now" on that offer: the app holds it back for a while (KEEP_SAFE_SNOOZE_MS). */
  snoozeKeepSafe(): void;
}

/** What the return card needs from the editor: where to sit, its lifetime, the design, and the step it can start. */
export interface ReturnCardPorts {
  readonly dom: Readonly<Pick<ReturnType<typeof import('../editor/editor-dom.js').createEditorDom>, '$'>>;
  readonly lifetime: Readonly<Pick<ReturnType<typeof import('../viewport/editor-lifetime.js').createEditorLifetime>, 'listen' | 'cleanup'>>;
  readonly visit: ReturnVisit;
  readonly scene: () => EditorScene;
  /** Blocking findings of the engine's check on the design now; read only once its inside is planned. */
  readonly blocking: () => number;
  /** Starts the step: Add furniture, Auto design on the empty piece, Design check, the drawings. */
  readonly start: (step: NextStep) => void;
  /** Opens the account sheet to create an account for this browser's work. */
  readonly keepSafe: () => void;
  readonly track?: TrackEvent | undefined;
  readonly now?: (() => number) | undefined;
}
