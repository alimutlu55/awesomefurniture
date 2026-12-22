import type { createSceneCommands } from '../../application/commands/scene-commands';
import { lengthWithUnit } from './length-unit-state';
import type { Suggestion } from './toolbar-suggestion';

type Commands = Pick<ReturnType<typeof createSceneCommands>, 'hoodToRaise' | 'raiseHood'>;

/** A hood that hangs lower over the selected hob than its kind allows (gas chosen where there was induction): raised in one
 * tap over the toolbar, and by the same button in the hob's Size panel (hob-kind-field.ts). */
export function createHoodOffer({ sceneCommands, refresh }: { readonly sceneCommands: Commands; readonly refresh: () => void }) {
  const raise = () => { if (sceneCommands.raiseHood()) refresh(); };
  const offered = () => {
    const found = sceneCommands.hoodToRaise();
    return found && { ...found, action: `Raise the hood to ${lengthWithUnit(found.to)}`,
      text: `Now ${lengthWithUnit(Math.round(found.gap * 10) / 10)} over the hob. ${found.kind.label} needs at least ${lengthWithUnit(found.least)}.` };
  };
  return {
    raise, offered,
    offers(): Suggestion[] {
      const found = offered();
      return found ? [{ key: ['hood', found.hood, found.to].join(':'), step: 'hood-height', tool: 'raise-hood', run: raise, action: found.action, text: found.text }] : [];
    },
  };
}
