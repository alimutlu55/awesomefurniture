import type { EditorDesign } from '../wardrobe/editor-design';

/**
 * The settings of a piece's design, each described once: how it is saved, whether the 3D view shows it and how the Changes
 * tab tells it. Saving and opening (application/projects/editor-mapper.ts), the saved form's type and schema, the 3D view's
 * redraw and the change history all follow this list. A setting added to `EditorDesign` and not described here does not
 * compile.
 */
export interface DesignSetting {
  /** `as-is`: under its own name, as the design holds it. `mapped`: the editor mapper gives it the saved form's own shape. */
  readonly saved: 'as-is' | 'mapped';
  /** Where the 3D view draws it. `piece`: in the piece itself. `shared`: also in what a piece shares with its neighbours (the
   * worktop and plinth of a kitchen run, end panels). False: nowhere. */
  readonly drawn: 'piece' | 'shared' | false;
  /** `own-words`: the change history has words of its own for it (engine/scene-diff.ts). */
  readonly told: 'own-words' | ToldSetting | UntoldSetting;
}
/** The kinds of change this list tells in its own words. The change history has more (engine/scene-diff.ts). */
export type ToldKind = 'doors' | 'construction' | 'shape';
/** A change told as `<piece>: <words> changed`. Settings changed together share their words, and are told once. */
export interface ToldSetting { readonly kind: ToldKind; readonly words: string }
/** A change the history leaves out, and why. */
export interface UntoldSetting { readonly silent: string }

const END_PANELS = { kind: 'construction', words: 'end panels' } as const;
const VENT_GRILLE = { kind: 'construction', words: 'ventilation grille' } as const;
const SET_WHEN_MADE = { silent: 'Chosen when the piece is added, and never changed after.' } as const;

export const DESIGN_SETTINGS = {
  // Its size and its bays
  w: { saved: 'mapped', drawn: 'shared', told: 'own-words' },
  h: { saved: 'mapped', drawn: 'shared', told: 'own-words' },
  d: { saved: 'mapped', drawn: 'shared', told: 'own-words' },
  n: { saved: 'mapped', drawn: 'shared', told: 'own-words' },
  wt: { saved: 'mapped', drawn: 'shared', told: 'own-words' },
  openFloors: { saved: 'mapped', drawn: 'piece', told: 'own-words' },
  shape: { saved: 'as-is', drawn: 'shared', told: 'own-words' },
  corners: { saved: 'as-is', drawn: 'piece', told: { kind: 'shape', words: 'rounded corners' } },
  // What is in it
  secs: { saved: 'mapped', drawn: 'shared', told: 'own-words' },
  dividers: { saved: 'mapped', drawn: 'piece', told: 'own-words' },
  hobKind: { saved: 'as-is', drawn: 'shared', told: 'own-words' },
  // Its fronts
  doors: { saved: 'mapped', drawn: 'piece', told: 'own-words' },
  fronts: { saved: 'mapped', drawn: 'piece', told: 'own-words' },
  doorHang: { saved: 'mapped', drawn: 'piece', told: { kind: 'doors', words: 'hinge side' } },
  drawerFronts: { saved: 'as-is', drawn: 'piece', told: { kind: 'doors', words: 'drawer fronts' } },
  fridgeSplit: { saved: 'as-is', drawn: 'piece', told: { kind: 'doors', words: 'fridge door height' } },
  frontThickness: { saved: 'as-is', drawn: 'shared', told: { kind: 'construction', words: 'front thickness' } },
  // Its colours and boards
  fin: { saved: 'mapped', drawn: 'shared', told: 'own-words' },
  materials: { saved: 'mapped', drawn: 'shared', told: 'own-words' },
  // How it is built and stands
  construction: { saved: 'as-is', drawn: 'shared', told: 'own-words' },
  stands: { saved: 'as-is', drawn: 'shared', told: { kind: 'construction', words: 'how it stands' } },
  plinthHeight: { saved: 'as-is', drawn: 'shared', told: { kind: 'construction', words: 'plinth height' } },
  plinthSetback: { saved: 'as-is', drawn: 'shared', told: { kind: 'construction', words: 'plinth setback' } },
  worktopThickness: { saved: 'as-is', drawn: 'shared', told: { kind: 'construction', words: 'worktop thickness' } },
  // What closes it to its neighbours and the room
  wallStrips: { saved: 'as-is', drawn: 'piece', told: 'own-words' },
  cornerStrip: { saved: 'as-is', drawn: 'shared', told: { kind: 'construction', words: 'corner strip' } },
  leftPanelThickness: { saved: 'as-is', drawn: 'shared', told: END_PANELS },
  rightPanelThickness: { saved: 'as-is', drawn: 'shared', told: END_PANELS },
  endPanelThickness: { saved: 'as-is', drawn: 'shared', told: END_PANELS },
  endPanelSides: { saved: 'as-is', drawn: 'shared', told: { silent: 'Which end panels stay when units join: kept by the app itself.' } },
  ventilationWidth: { saved: 'as-is', drawn: 'piece', told: VENT_GRILLE },
  ventilationHeight: { saved: 'as-is', drawn: 'piece', told: VENT_GRILLE },
  // What it is
  product: { saved: 'as-is', drawn: 'shared', told: SET_WHEN_MADE },
  unit: { saved: 'as-is', drawn: 'shared', told: SET_WHEN_MADE },
  unitType: { saved: 'as-is', drawn: false, told: SET_WHEN_MADE },
  piecePreset: { saved: 'as-is', drawn: false, told: SET_WHEN_MADE },
  // Who uses it: its clothes are drawn as long and as close together as it says, and its storage boxes as large
  profile: { saved: 'mapped', drawn: 'piece', told: { silent: 'What its owner keeps and reaches, not the piece itself.' } },
  proposal: { saved: 'mapped', drawn: false, told: { silent: 'The words of a suggested layout; its fittings are told.' } },
  reachLine: { saved: 'mapped', drawn: false, told: { silent: 'A line shown in the editor, not a part.' } },
} as const satisfies Record<keyof EditorDesign, DesignSetting>;

type Settings = typeof DESIGN_SETTINGS;
/** The settings a saved design holds under their own names, as the design does. */
export type SavedAsIs = { [K in keyof Settings]: Settings[K] extends { readonly saved: 'as-is' } ? K : never }[keyof Settings];

const KEYS = Object.keys(DESIGN_SETTINGS) as (keyof EditorDesign)[];
const setting = (key: keyof EditorDesign): DesignSetting => DESIGN_SETTINGS[key];
const SAVED_AS_IS = KEYS.filter(key => setting(key).saved === 'as-is') as SavedAsIs[];
const DRAWN = KEYS.filter(key => setting(key).drawn), SHARED = KEYS.filter(key => setting(key).drawn === 'shared');

/** A copy of the settings saved as they are, without those that are not set: from a design to be saved, or from a saved one. */
export function savedAsIs(from: Pick<EditorDesign, SavedAsIs>): Pick<EditorDesign, SavedAsIs> {
  return Object.fromEntries(SAVED_AS_IS.flatMap(key => from[key] == null ? [] : [[key, structuredClone(from[key])]]));
}

/** A design written down: the same text until one of its settings changes, whatever is chosen or shown open in the editor. */
export const designKey = (design: EditorDesign): string => JSON.stringify(KEYS.map(key => design[key]));
/** The settings the 3D view draws in a piece. What is drawn of it also follows its place, its neighbours and the selection. */
export const drawnSettings = (design: EditorDesign): unknown[] => DRAWN.map(key => design[key]);
/** The settings drawn in what a piece shares with its neighbours. */
export const sharedSettings = (design: EditorDesign): unknown[] => SHARED.map(key => design[key]);

/** The changes from one design to the next that are told in the settings' own words here, each wording once. */
export function toldChanges(before: EditorDesign, after: EditorDesign): ToldSetting[] {
  const told = new Map<string, ToldSetting>();
  for (const key of KEYS) {
    const { told: as } = setting(key);
    if (typeof as === 'object' && 'words' in as && JSON.stringify(before[key]) !== JSON.stringify(after[key])) told.set(as.words, as);
  }
  return [...told.values()];
}
