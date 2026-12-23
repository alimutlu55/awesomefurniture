import { APPLIANCE_KIT_ENTRY, HINGE_ENTRY, LIFT_FITTING_ENTRY, RUNNER_ENTRY, SCREW_ENTRY, SLIDING_TRACK_ENTRY } from '../../../catalogue/domain/hardware/hardware-registry';
import type { HardwareEntry } from '../../../catalogue/domain/hardware/hardware-types';
import { fitting, kitchenFrontOpening, type FrontOpening } from '../../../design/domain/wardrobe/fittings';
import { isDrawerBoxFitting } from '../../../catalogue/domain/make/board-values';

/**
 * The front type registry (D3): every kind of front a cabinet has, with how it opens, what it hangs on and what can be done
 * with it. A front is one of two families (D2): *hung* on the carcass (a hinged door, a lift-up flap, a drop-down door, a
 * fixed panel, a sliding door), independent of what is inside, or *carried* by a fitting (a drawer front, a pull-out's
 * front, an appliance's own face), which comes and goes with it.
 *
 * A fitting points at its type through its `opens` and `ownFront` (fittingFrontType); each front the drawings set out
 * carries its type (drawings/fronts.ts `Front.type`). Its motion, the hardware that hangs it, whether it is cut, its handle,
 * its drawing symbol and its tools are read here, never decided by comparing `opens` or a fitting's name.
 */
export type FrontTypeKey = 'hinged' | 'lift-up' | 'drop-down' | 'drawer' | 'pull-out' | 'fixed' | 'sliding' | 'own-face';
export type FrontFamily = 'hung' | 'carried';
/** How a front moves as it opens: a door swings on its hinges, a lift-up flap tilts about its top edge, a drop-down door
 * about its bottom edge, a drawer or pull-out slides out, a sliding door glides along the front. */
export type FrontMotionKind = 'swing' | 'tilt-top' | 'tilt-bottom' | 'slide' | 'glide';
/** What each motion looks like from the front, in words. */
const MOTION_WORDS: Readonly<Record<FrontMotionKind, string>> = {
  swing: 'swings open on hinges at one side', 'tilt-top': 'lifts up from its bottom edge', 'tilt-bottom': 'drops down from its top edge', slide: 'slides out', glide: 'slides along the front',
};
/** Where its handle goes: `door` by the edge away from its hinges at the handle height (doorHandleHeight), `edge` centred
 * along its top edge as a drawer's, `bottom` centred along its bottom edge, the edge a lift-up flap is lifted by, `none`
 * (it takes no handle that stands proud). */
export type FrontHandle = 'door' | 'edge' | 'bottom' | 'none';
/** How the plan and elevations draw it opening. */
export type FrontSymbol = 'swing' | 'tilt-up' | 'tilt-down' | 'pull' | 'slide' | 'fixed' | 'none';
/** What can be done with a chosen front of this type. */
export interface FrontTools {
  readonly hingeSide: boolean;
  readonly leaves: boolean;
  readonly join: boolean;
  readonly handle: boolean;
  readonly takeOff: boolean;
}
export interface FrontTypeDef {
  readonly key: FrontTypeKey;
  readonly name: string;
  readonly family: FrontFamily;
  /** How the drawings say it opens (drawings/fronts.ts `Front.opens`); null: as the appliance it is the face of. */
  readonly opens: FrontOpening | null;
  readonly motion: FrontMotionKind | null;
  /** The hardware that hangs it: on the carcass (`board`), and on an appliance it is the door of (`appliance`: the
   * appliance's own fixing kit). Null: nothing hangs it (an appliance's own face; a drop-down door only on an appliance). */
  readonly hangs: { readonly board: HardwareEntry['key'] | null; readonly appliance: HardwareEntry['key'] | null };
  /** Cut from board: in the cutting list and Make. */
  readonly cut: boolean;
  readonly handle: FrontHandle;
  readonly symbol: FrontSymbol;
  readonly tools: FrontTools;
}

const tools = (on: Partial<FrontTools>): FrontTools => ({ hingeSide: false, leaves: false, join: false, handle: false, takeOff: false, ...on });

export const FRONT_TYPES = {
  hinged: { key: 'hinged', name: 'Hinged door', family: 'hung', opens: 'side', motion: 'swing',
    hangs: { board: HINGE_ENTRY.key, appliance: APPLIANCE_KIT_ENTRY.key }, cut: true, handle: 'door', symbol: 'swing',
    tools: tools({ hingeSide: true, leaves: true, join: true, handle: true, takeOff: true }) },
  'lift-up': { key: 'lift-up', name: 'Lift-up flap', family: 'hung', opens: 'up', motion: 'tilt-top',
    hangs: { board: LIFT_FITTING_ENTRY.key, appliance: null }, cut: true, handle: 'bottom', symbol: 'tilt-up', tools: tools({ handle: true, takeOff: true }) },
  'drop-down': { key: 'drop-down', name: 'Drop-down door', family: 'hung', opens: 'down', motion: 'tilt-bottom',
    hangs: { board: null, appliance: APPLIANCE_KIT_ENTRY.key }, cut: true, handle: 'edge', symbol: 'tilt-down', tools: tools({ handle: true }) },
  drawer: { key: 'drawer', name: 'Drawer front', family: 'carried', opens: 'pull', motion: 'slide',
    hangs: { board: RUNNER_ENTRY.key, appliance: null }, cut: true, handle: 'edge', symbol: 'pull', tools: tools({ handle: true }) },
  'pull-out': { key: 'pull-out', name: 'Pull-out front', family: 'carried', opens: 'pull', motion: 'slide',
    hangs: { board: RUNNER_ENTRY.key, appliance: null }, cut: true, handle: 'edge', symbol: 'pull', tools: tools({ handle: true }) },
  fixed: { key: 'fixed', name: 'Fixed panel', family: 'hung', opens: 'fixed', motion: null,
    hangs: { board: SCREW_ENTRY.key, appliance: null }, cut: true, handle: 'none', symbol: 'fixed', tools: tools({ takeOff: true }) },
  sliding: { key: 'sliding', name: 'Sliding door', family: 'hung', opens: 'slide', motion: 'glide',
    hangs: { board: SLIDING_TRACK_ENTRY.key, appliance: null }, cut: true, handle: 'none', symbol: 'slide', tools: tools({ leaves: true, takeOff: true }) },
  'own-face': { key: 'own-face', name: 'Appliance face', family: 'carried', opens: null, motion: null,
    hangs: { board: null, appliance: null }, cut: false, handle: 'none', symbol: 'none', tools: tools({}) },
} as const satisfies Record<FrontTypeKey, FrontTypeDef>;
export const FRONT_TYPE_KEYS = Object.keys(FRONT_TYPES) as FrontTypeKey[];
export const frontType = (key: FrontTypeKey): FrontTypeDef => FRONT_TYPES[key];
/** What a front of this type is and does, in words. */
export const frontTypeMeans = (key: FrontTypeKey) => { const { name, motion } = frontType(key); return `${name}: ${motion ? MOTION_WORDS[motion] : 'it does not open'}.`; };

/** The type of the front a fitting carries or shows, null for none (an open shelf's opening, a rail). An appliance's own
 * face (`ownFront`) is its own; otherwise its opening names it (kitchenFrontOpening), a pull that builds a drawer box being a
 * drawer front and any other a pull-out's front. Wardrobe fittings point at it the same way (a drawer's inner front). */
export function fittingFrontType(kind: string | undefined): FrontTypeKey | null {
  if (!fitting(kind)) return null;
  if (fitting(kind)!.ownFront) return 'own-face';
  const opens = kitchenFrontOpening(kind);
  if (!opens) return null;
  const drawer = isDrawerBoxFitting(kind);
  return FRONT_TYPE_KEYS.find(k => FRONT_TYPES[k].opens === opens && (opens !== 'pull' || (FRONT_TYPES[k].key === FRONT_TYPES.drawer.key) === drawer)) ?? null;
}

/** What hangs a front of this type: the appliance's own kit when it is an appliance's door (`appliance`), else the
 * carcass's hardware. Null: nothing. */
export const frontHangsOn = (key: FrontTypeKey | null | undefined, appliance: boolean) =>
  key ? (appliance ? FRONT_TYPES[key].hangs.appliance : FRONT_TYPES[key].hangs.board) : null;
