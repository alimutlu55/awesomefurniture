import type { createDesignCommands } from '../../planner/application/commands/design-commands';
import type { EditorModel } from '../../editing/application/projects/editor-model';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { openFloorsOf } from '../../furniture/domain/wardrobe/open-floor';
import { offersOpenFloor } from '../../furniture/domain/wardrobe/open-floor-rules';
import type { createEditorLifetime } from '../../kit/presentation/viewport/editor-lifetime.js';
import type { createEditorDom } from '../../kit/presentation/editor-dom.js';
import { pickerPreview } from '../../room/presentation/picker-preview';

/** A section of a piece: the chosen one. */
interface Section { readonly state: EditorDesign; readonly chosen: { readonly bay: number } }
interface BindKneeSpacePorts {
  readonly dom: ReturnType<typeof createEditorDom>;
  readonly model: Pick<EditorModel, 'activeCabinet'>;
  readonly commands: Pick<ReturnType<typeof createDesignCommands>, 'setBayFloor'>;
  readonly lifetime: Pick<ReturnType<typeof createEditorLifetime>, 'listen'>;
}

/** A piece whose top is no higher than this is sat at or worked on: its Knee space card comes right after the first two
 * fittings, on a taller one after them all. Centimetres. */
const LOW_TOP = 110;
const hasKneeSpace = ({ state, chosen }: Section) => openFloorsOf(state).has(chosen.bay);

/** Knee space in Fittings: the chosen section open to the floor (open-floor.ts), a card among the fittings where the piece
 * can be built so, ticked where the section is. */
export function createKneeSpaceCard({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createKneeSpaceCard');
  return {
    /** Whether the section is open to the floor; undefined where it cannot be. */
    kneeSpace: (section: Section) => offersOpenFloor(studioCtx, section.state, section.chosen.bay) ? { open: hasKneeSpace(section) } : undefined,
    /** The card, none where the section cannot be open to the floor. */
    kneeSpaceCard(section: Section): string[] {
      if (!offersOpenFloor(studioCtx, section.state, section.chosen.bay)) return [];
      const on = hasKneeSpace(section);
      return [`<button type="button" data-knee-space data-product-category="section" aria-pressed="${on}"${on ? ' class="on"' : ''} title="Knee space">`
        + pickerPreview('knee-space', () => '') + '<span>Knee space</span></button>'];
    },
    /** Where the card stands among `fittings` cards of what suits the piece. */
    placeOfCard: (design: EditorDesign, fittings: number) => design.h <= LOW_TOP ? Math.min(2, fittings) : fittings,
  };
}

/** Ticks the card as the chosen section stands. */
export function syncKneeSpaceCard(dom: BindKneeSpacePorts['dom'], section: Section) {
  const card = dom.$('#pop2').querySelector<HTMLElement>('[data-knee-space]'), on = hasKneeSpace(section);
  card?.classList.toggle('on', on); card?.setAttribute('aria-pressed', String(on));
}

/** The card opens the chosen section to the floor, or gives it its floor board back: one undo step; what cannot be is refused
 * by the command, with the reason. */
export function bindKneeSpaceCard({ dom, model, commands, lifetime }: BindKneeSpacePorts) {
  lifetime.listen(dom.$('#pop2'), 'click', (event: Event) => {
    if (!(event.target as HTMLElement).closest('[data-knee-space]')) return;
    const section = model.activeCabinet();
    commands.setBayFloor(section.chosen.bay, !hasKneeSpace(section));
  });
}
