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
  /** Whether the 3D view draws anything of it: a change of it builds the piece again. */
  readonly drawn: boolean;
  /** `own-words`: the change history has words of its own for it (engine/scene-diff.ts). */
  readonly told: 'own-words' | ToldSetting | UntoldSetting;
}
/** What a change of a setting is of. */
export type SettingChange = 'doors' | 'construction' | 'shape';
/** A change told as `<piece>: <words> changed`. Settings changed together share their words, and are told once. */
export interface ToldSetting { readonly kind: SettingChange; readonly words: string }
/** A change the history leaves out, and why. */
export interface UntoldSetting { readonly silent: string }

const END_PANELS = { kind: 'construction', words: 'end panels' } as const;
const VENT_GRILLE = { kind: 'construction', words: 'ventilation grille' } as const;
const SET_WHEN_MADE = { silent: 'Chosen when the piece is added, and never changed after.' } as const;

export const DESIGN_SETTINGS = {
  // Its size and its bays
  w: { saved: 'mapped', drawn: true, told: 'own-words' },
  h: { saved: 'mapped', drawn: true, told: 'own-words' },
  d: { saved: 'mapped', drawn: true, told: 'own-words' },
  n: { saved: 'mapped', drawn: true, told: 'own-words' },
  wt: { saved: 'mapped', drawn: true, told: 'own-words' },
  openFloors: { saved: 'mapped', drawn: true, told: 'own-words' },
  shape: { saved: 'as-is', drawn: true, told: 'own-words' },
  corners: { saved: 'as-is', drawn: true, told: { kind: 'shape', words: 'rounded corners' } },
  // What is in it
  secs: { saved: 'mapped', drawn: true, told: 'own-words' },
  dividers: { saved: 'mapped', drawn: true, told: 'own-words' },
  hobKind: { saved: 'as-is', drawn: true, told: 'own-words' },
  // Its fronts
  doors: { saved: 'mapped', drawn: true, told: 'own-words' },
  fronts: { saved: 'mapped', drawn: true, told: 'own-words' },
  doorHang: { saved: 'mapped', drawn: true, told: { kind: 'doors', words: 'hinge side' } },
  drawerFronts: { saved: 'as-is', drawn: true, told: { kind: 'doors', words: 'drawer fronts' } },
  fridgeSplit: { saved: 'as-is', drawn: true, told: { kind: 'doors', words: 'fridge door height' } },
  frontThickness: { saved: 'as-is', drawn: true, told: { kind: 'construction', words: 'front thickness' } },
  // Its colours and boards
  fin: { saved: 'mapped', drawn: true, told: 'own-words' },
  materials: { saved: 'mapped', drawn: true, told: 'own-words' },
  // How it is built and stands
  construction: { saved: 'as-is', drawn: true, told: 'own-words' },
  stands: { saved: 'as-is', drawn: true, told: { kind: 'construction', words: 'how it stands' } },
  plinthHeight: { saved: 'as-is', drawn: true, told: { kind: 'construction', words: 'plinth height' } },
  plinthSetback: { saved: 'as-is', drawn: true, told: { kind: 'construction', words: 'plinth setback' } },
  worktopThickness: { saved: 'as-is', drawn: true, told: { kind: 'construction', words: 'worktop thickness' } },
  // What closes it to its neighbours and the room
  wallStrips: { saved: 'as-is', drawn: true, told: 'own-words' },
  cornerStrip: { saved: 'as-is', drawn: true, told: { kind: 'construction', words: 'corner strip' } },
  leftPanelThickness: { saved: 'as-is', drawn: true, told: END_PANELS },
  rightPanelThickness: { saved: 'as-is', drawn: true, told: END_PANELS },
  endPanelThickness: { saved: 'as-is', drawn: true, told: END_PANELS },
  endPanelSides: { saved: 'as-is', drawn: true, told: { silent: 'Which end panels stay when units join: kept by the app itself.' } },
  ventilationWidth: { saved: 'as-is', drawn: true, told: VENT_GRILLE },
  ventilationHeight: { saved: 'as-is', drawn: true, told: VENT_GRILLE },
  // What it is
  product: { saved: 'as-is', drawn: true, told: SET_WHEN_MADE },
  unit: { saved: 'as-is', drawn: true, told: SET_WHEN_MADE },
  unitType: { saved: 'as-is', drawn: false, told: SET_WHEN_MADE },
  piecePreset: { saved: 'as-is', drawn: false, told: SET_WHEN_MADE },
  // Who uses it: its clothes are drawn as long and as close together as it says, and its storage boxes as large
  profile: { saved: 'mapped', drawn: true, told: { silent: 'What its owner keeps and reaches, not the piece itself.' } },
  proposal: { saved: 'mapped', drawn: false, told: { silent: 'The words of a suggested layout; its fittings are told.' } },
  reachLine: { saved: 'mapped', drawn: false, told: { silent: 'A line shown in the editor, not a part.' } },
} as const satisfies Record<keyof EditorDesign, DesignSetting>;

type Settings = typeof DESIGN_SETTINGS;
/** The settings a saved design holds under their own names, as the design does. */
export type SavedAsIs = { [K in keyof Settings]: Settings[K] extends { readonly saved: 'as-is' } ? K : never }[keyof Settings];

const KEYS = Object.keys(DESIGN_SETTINGS) as (keyof EditorDesign)[];
const setting = (key: keyof EditorDesign): DesignSetting => DESIGN_SETTINGS[key];
const SAVED_AS_IS = KEYS.filter(key => setting(key).saved === 'as-is') as SavedAsIs[];
const DRAWN = KEYS.filter(key => setting(key).drawn);

/** A copy of the settings saved as they are, without those that are not set: from a design to be saved, or from a saved one. */
export function savedAsIs(from: Pick<EditorDesign, SavedAsIs>): Pick<EditorDesign, SavedAsIs> {
  return Object.fromEntries(SAVED_AS_IS.flatMap(key => from[key] == null ? [] : [[key, structuredClone(from[key])]]));
}

/** What the 3D view draws of a design: while it stays the same, nothing drawn of the piece is built again. */
export const drawnSettings = (design: EditorDesign): unknown[] => DRAWN.map(key => design[key]);

/** The changes from one design to the next that are told in the settings' own words here, each wording once. */
export function toldChanges(before: EditorDesign, after: EditorDesign): ToldSetting[] {
  const told = new Map<string, ToldSetting>();
  for (const key of KEYS) {
    const { told: as } = setting(key);
    if (typeof as === 'object' && 'words' in as && JSON.stringify(before[key]) !== JSON.stringify(after[key])) told.set(as.words, as);
  }
  return [...told.values()];
}
