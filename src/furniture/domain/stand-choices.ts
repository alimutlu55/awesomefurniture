// The ways one piece may stand here: what its kind allows (its furniture module), and on legs where the business offers them.
// Apart from stand-choice.ts, which how a piece stands now is read from, so that reading it loads no furniture module.
import { BASE } from './construction/base-methods';
import { furnitureModule } from './furniture';
import { STAND_CHOICES, LEGS_METHOD, onFurnitureLegs, offeredLegs, type StandChoice } from './stand-choice';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';

/** The ways the piece may stand here: its kind's (`FurnitureModule.stands`), and on legs where it may stand on a plinth and the
 * business offers both the way of building and a leg. */
export function standChoices(studioCtx: StudioContext, design: EditorDesign): StandChoice[] {
  const module = furnitureModule(design), stands = module.stands(design, studioCtx);
  const legs = !module.sharedPlinth && stands.includes('plinth') && offeredLegs(studioCtx).length > 0 && studioCtx.offeredMethods(BASE.key).some(method => method.key === LEGS_METHOD);
  return STAND_CHOICES.filter(choice => choice === 'legs' ? legs || onFurnitureLegs(design) : stands.includes(choice));
}
