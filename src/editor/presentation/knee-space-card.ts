import type { createDesignCommands } from '../../furniture/application/commands/design-commands';
import type { createEditorModel } from '../../editing/application/projects/editor-model';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { openFloorsOf } from '../../furniture/domain/wardrobe/open-floor';
import { offersOpenFloor } from '../../furniture/domain/wardrobe/open-floor-rules';
import type { createEditorLifetime } from '../../kit/presentation/viewport/editor-lifetime.js';
import type { createEditorDom } from '../../kit/presentation/editor-dom.js';
import type { createInspectorPresenter } from './inspector-presenter.js';
import { pickerPreview } from '../../room/presentation/picker-preview';

type Section = EditorDesign & { readonly sel: number };
interface BindKneeSpacePorts {
  readonly dom: ReturnType<typeof createEditorDom>;
  readonly model: Pick<ReturnType<typeof createEditorModel>, 'activeCabinet'>;
  readonly commands: Pick<ReturnType<typeof createDesignCommands>, 'setBayFloor'>;
  readonly inspector: Pick<ReturnType<typeof createInspectorPresenter>, 'update'>;
  readonly lifetime: Pick<ReturnType<typeof createEditorLifetime>, 'listen'>;
}

/** A piece whose top is no higher than this is sat at or worked on: its Knee space card comes right after the first two
 * fittings, on a taller one after them all. Centimetres. */
const LOW_TOP = 110;
const hasKneeSpace = (design: Section) => openFloorsOf(design).has(design.sel);

/** Knee space in Fittings: the chosen section open to the floor (open-floor.ts), a card among the fittings where the piece
 * can be built so, ticked where the section is. */
export function createKneeSpaceCard({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createKneeSpaceCard');
  return {
    /** The card, none where the section cannot be open to the floor. */
    kneeSpaceCard(design: Section): string[] {
      if (!offersOpenFloor(studioCtx, design, design.sel)) return [];
      const on = hasKneeSpace(design);
      return [`<button type="button" data-knee-space data-product-category="section" aria-pressed="${on}"${on ? ' class="on"' : ''} title="Knee space">`
        + pickerPreview('knee-space', () => '') + '<span>Knee space</span></button>'];
    },
    /** Where the card stands among `fittings` cards of what suits the piece. */
    placeOfCard: (design: Section, fittings: number) => design.h <= LOW_TOP ? Math.min(2, fittings) : fittings,
  };
}

/** Ticks the card as the chosen section stands. */
export function syncKneeSpaceCard(dom: BindKneeSpacePorts['dom'], design: Section) {
  const card = dom.$('#pop2').querySelector<HTMLElement>('[data-knee-space]'), on = hasKneeSpace(design);
  card?.classList.toggle('on', on); card?.setAttribute('aria-pressed', String(on));
}

/** The card opens the chosen section to the floor, or gives it its floor board back: one undo step; what cannot be is refused
 * by the command, with the reason. */
export function bindKneeSpaceCard({ dom, model, commands, inspector, lifetime }: BindKneeSpacePorts) {
  lifetime.listen(dom.$('#pop2'), 'click', (event: Event) => {
    if (!(event.target as HTMLElement).closest('[data-knee-space]')) return;
    const design = model.activeCabinet().state;
    if (commands.setBayFloor(design.sel, !hasKneeSpace(design))) inspector.update(true);
  });
}
