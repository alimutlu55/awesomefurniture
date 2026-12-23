import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { furnitureModule } from '../../../furniture/domain/furniture';
import { type HobKind, hasHob, hobKindOf, withHobKind } from '../../../design/domain/kitchen/hob-kinds';
import { type Hob, hobsOf } from '../../domain/kitchen/hood-over-hob';
import { centredOver, hobFor, hobsWithoutHood, hoodWidth, placeOver } from '../../domain/kitchen/hood-places';
import { worktopsOf } from '../../domain/kitchen/on-worktop';
import type { EditorCabinet, EditorScene } from '../../../editing/application/projects/editor-scene';

/**
 * A cooker hood put over its hob (layout/domain/kitchen/hood-over-hob.ts says what is over what, hood-places.ts where it goes): a
 * new one, and one that hangs beside its hob or over none. How it goes along with the hob is not here: every edit passes
 * layout/application/projects/worktop-settling.ts.
 */
interface HoodCommandOptions {
  readonly studioCtx: StudioContext;
  readonly checkpoint: () => void;
  readonly report: (message: string) => void;
  /** Puts a new piece into the design as one undo step, selected. */
  readonly add: (cabinet: EditorCabinet) => EditorCabinet;
}

export function createHoodCommands(getScene: () => EditorScene, { studioCtx, checkpoint, report, add }: HoodCommandOptions) {
  const room = () => ({ units: getScene().wardrobes, studio: getScene().studio });
  const hobs = (): Hob[] => hobsOf(studioCtx, getScene().wardrobes, worktopsOf(studioCtx, getScene().wardrobes));
  const named = (unit: { readonly id: unknown } | null) => getScene().wardrobes.find(one => one.id === unit?.id)?.name;
  const cm = (n: number) => `${Math.round(Math.abs(n) * 10) / 10} cm`;

  return {
    /** The kind of hob a piece has (hob-kinds.ts). Nothing moves: a hood that then hangs too low is named by Design check,
     * with one tap that raises it (engine/rules/hood-over-hob.ts). */
    setHobKind(kind: HobKind, piece = getScene().wardrobes.find(unit => unit.id === getScene().activeWardrobe)): boolean {
      if (!piece || !hasHob(piece.state) || hobKindOf(piece.state).key === kind) return false;
      if (!studioCtx.offered('hob-kinds').some(entry => entry.id === kind)) { report('That kind of hob is not offered here.'); return false; }
      checkpoint();
      const next = withHobKind(piece.state, kind);
      if (next.hobKind === undefined) delete piece.state.hobKind; else piece.state.hobKind = next.hobKind;
      return true;
    },
    /** Hangs a new hood over a hob that has none: as wide as it, or `size` where a hood is made so wide; `usual`: how high a wall
     * unit hangs over a worktop that high. Undefined with no such hob; null, and why, where the wall over it is taken. */
    addOverHob(hood: EditorCabinet, near: EditorCabinet | null, usual: (worktop: number) => number, size: { readonly w?: number | undefined } = {}): EditorCabinet | null | undefined {
      const free = hobsWithoutHood(room(), hobs(), near);
      if (!free.length) return undefined;
      const [least, most] = furnitureModule(hood.state).sizes(studioCtx, hood.state).w, own = size.w !== undefined && size.w >= least! && size.w <= most! ? size.w : null;
      let blocked: string | null = null;
      for (const hob of free) {
        const fresh = { ...hood, state: { ...hood.state, w: own ?? hoodWidth(studioCtx, hood.state, hob) } };
        const { pose, inWay, ...place } = placeOver(studioCtx, room(), hob, fresh, usual(hob.at.y));
        if (!pose) { blocked ??= named(inWay) ?? ''; continue; }
        const added = add({ ...fresh, ...pose });
        if ('off' in place && place.off) report(`${named(inWay) ?? 'Something'} hangs over the hob, so the hood is ${cm(place.off)} off its middle. Move or take out the cabinet, then centre the hood in Design check.`);
        return added;
      }
      report(blocked ? `${blocked} hangs over the hob. Move it or take it out, then add the hood.` : 'There is no room for a hood over the hob: something is in the way, or the ceiling is too low.');
      return null;
    },
    /** A hood centred over the hob it hangs over, or over the nearest hob with none (Design check's fix). */
    centreOverHob(id: number): boolean {
      const hood = getScene().wardrobes.find(unit => unit.id === id), hob = hood && hobFor(room(), hobs(), hood);
      if (!hood || !hob) return false;
      const pose = centredOver(studioCtx, room(), hob, hood);
      if (!pose) { report('There is no room for the hood over the middle of the hob.'); return false; }
      checkpoint();
      Object.assign(hood, pose);
      return true;
    },
  };
}
