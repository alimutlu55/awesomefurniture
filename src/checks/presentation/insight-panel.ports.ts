import type { EngineService } from '../application/engine-service';
import type { FixAction } from '../domain/rules/engine-rules';
import type { CreditCurrency } from '../../catalogue/domain/credits/credit-catalog';
import type { EditorScene } from '../../editing/application/projects/editor-scene';

/** What the Insight panel needs from the editor: its DOM scope and lifetime, the scene, the engine and the fixes. */
export interface InsightPanelPorts {
  readonly dom: Readonly<Pick<ReturnType<typeof import('../../kit/presentation/editor-dom.js').createEditorDom>, '$' | 'host'>>;
  readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen' | 'cleanup' | 'timeout' | 'cancelTimeout'>>;
  readonly scene: () => EditorScene;
  readonly engine: EngineService;
  /** Applies a finding's fix with the editor's commands; false when it no longer applies. */
  readonly fix: (action: FixAction) => boolean;
  readonly closeMenu: () => void;
  /** Beside the room the check is a page of one of the panels: brings that under it, so there is a way back to it. */
  readonly bringPanel?: () => void;
  readonly toast: (message: string) => void;
  /** The currency prices start in, before the person picks one. */
  readonly currency: CreditCurrency;
  readonly setCurrency: (currency: CreditCurrency) => void;
  /** Whether indicative three-way price estimates are shown (platform-only feature). Defaults to true. */
  readonly priceEstimates?: boolean;
}
