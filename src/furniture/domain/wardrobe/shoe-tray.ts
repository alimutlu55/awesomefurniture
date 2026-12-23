/**
 * A shoe pull-out (the `shoepull` fitting): an open tray on drawer runners, with no drawer front. It is built as a low
 * drawer box (make/drawer-box.ts): a bottom, low sides and back, and a board upstand at its front, the tray front, that
 * stops shoes sliding off. It stands behind the piece's doors, flat or angled down towards the front so the shoes show
 * their toes. Centimetres.
 */
import type { EditorItem } from '../../../design/domain/wardrobe/editor-design';
import type { RunnerGeometry } from '../../../catalogue/domain/hardware/runner-geometry';

/** How a shoe tray lies: level, or angled down towards its front. */
export type ShoeTrayLie = 'flat' | 'angled';
export const SHOE_TRAY_LIES: readonly ShoeTrayLie[] = ['flat', 'angled'];
/** What each is, in words. */
export const SHOE_TRAY_LIE_MEANS: Readonly<Record<ShoeTrayLie, string>> = { flat: 'The tray lies level.', angled: 'The tray is angled down towards the front, so the shoes are seen.' };
export const SHOE_TRAY_LIE_NAMES: Readonly<Record<ShoeTrayLie, string>> = { flat: 'Flat', angled: 'Angled' };

/** The board upstand at the tray's front: what the cutting list calls it, and how far it stands above the tray's bottom. */
export const TRAY_FRONT = 'Tray front';
const LIP = 6;
/** An angled tray's slope, as shoe pull-outs on angled runner brackets are set. */
const ANGLE_DEG = 15;
/** The least room over an angled tray's raised back for a shoe: under it the tray lies flatter, never through its top. */
const SHOE_ROOM = 12;

/** The fitting kind that is a shoe tray. */
export const SHOE_TRAY_KIND = 'shoepull';
export const isShoeTray = (kind: string | undefined) => kind === SHOE_TRAY_KIND;

/** How a shoe pull-out lies: its own choice, else flat. */
export const shoeTrayLie = (it: Pick<EditorItem, 'tray'>): ShoeTrayLie => it.tray ?? 'flat';

/** Lays a shoe pull-out's tray flat or angled (flat is saved as nothing); false for any other fitting, which has no tray. */
export function layShoeTray(it: EditorItem, lie: ShoeTrayLie): boolean {
  if (!isShoeTray(it.k)) return false;
  if (lie === 'flat') delete it.tray; else it.tray = lie;
  return true;
}

/** Whether a board is a shoe tray's front (its upstand): the box Make builds behind it is a tray. */
export const isTrayFront = (b: { readonly name: string }) => b.name === TRAY_FRONT;

/** The tray front's height: from the board under the tray, past the runner it stands on (the box stands this far up,
 * drawer-box.ts), to the lip over its bottom. */
export const trayFrontHeight = (runner: RunnerGeometry) => runner.underMm / 10 + LIP;

/**
 * The tray as the 3D view draws it in a fitting `h` high and `depth` deep: the lip, and the angle it lies at (radians),
 * less than ANGLE_DEG where the raised back would leave no room for a shoe. The tray turns about its front edge.
 */
export function shoeTray(it: Pick<EditorItem, 'tray'>, h: number, depth: number): { readonly lip: number; readonly angle: number; readonly rise: number } {
  if (shoeTrayLie(it) === 'flat' || depth <= 0) return { lip: LIP, angle: 0, rise: 0 };
  const most = Math.tan(ANGLE_DEG * Math.PI / 180) * depth, rise = Math.max(0, Math.min(most, h - SHOE_ROOM - 2));
  return { lip: LIP, angle: Math.atan2(rise, depth), rise };
}

/** How high a tray stands over the board under it, its raised back included: the room everything it slides past must leave
 * it. `h` is the fitting's height, `length` the tray's, from its upstand to its back. */
export function trayReach(runner: RunnerGeometry, it: Pick<EditorItem, 'tray'>, h: number, length: number): number {
  const { lip, angle } = shoeTray(it, h, length);
  return trayFrontHeight(runner) - lip + lip * Math.cos(angle) + length * Math.sin(angle);
}
