import type { EditorState } from '../projects/editor-scene';
import { boardFinishZones, materialZoneFields, resolveMaterials } from '../../domain/materials/configured-materials';
import { chosenBoard } from '../../domain/materials/material-stocks';
import { resolveHandle } from '../../domain/wardrobe/handles';
import { DEFAULT_FRONT, madeStyle, type LeafSettings } from '../../domain/wardrobe/front-styles';
import { carriesFront } from '../../domain/drawings/fronts';
import type { EditorItem } from '../../domain/wardrobe/editor-design';
import { standsInRuns } from '../../domain/furniture/furniture';
import { pieceCapabilities } from '../../domain/furniture/part-capabilities';
import { type StandChoice, standChoiceOf } from '../../domain/furniture/stand-choice';
import { drawerFrontChoices } from '../../domain/wardrobe/drawer-fronts';
import { takesWallStrips, wallStripsOf, type WallStrips } from '../../domain/wardrobe/wall-strips';
import { frontStacks, sizingOf, type DrawerSizing } from '../../domain/wardrobe/drawer-stacks';
import { doorsEqual } from '../../domain/wardrobe/equal-doors';
import { runnerProduct } from '../../domain/hardware/piece-runner';
import { hasDrawers } from '../../domain/make/board-values';
import { drawerBoxesOf } from '../../domain/make/runner-fit';
import { PARAMETERS, applies, param } from '../../domain/construction/parameters';
import { createPieceLevels } from '../quality/piece-levels';
import { isFixture } from '../../domain/kitchen/kitchen-units';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';

/** What one front has of its own, not as the piece's: a door's or a fitting's. */
export interface FrontOwnDress { style?: string; handle?: string; finish?: string; madeAs?: string }
/** What a fitting has of its own: its front's dress, the side it is hinged on, a pull-out's baskets, how a shoe tray lies,
 * and the thickness of its own shelf boards (mm). */
export interface FittingOwn { front?: FrontOwnDress; hinge?: 'left' | 'right'; tiers?: number; tray?: string; mm?: number }

/**
 * How a piece is dressed and built, as the report gives it beside its inside: what each part is finished in, its handles,
 * its doors (none, hinged, glass, sliding; their style, how they sit, the gap round them, and each door that differs),
 * how it stands, how its drawers show their fronts and what they run on, its filler strips, and a kitchen unit's own
 * settings, each by the key its step sets.
 * Every value is an id the catalog and the steps name, so a report can be read back into steps.
 */
export interface PieceDress {
  /** Each part it has and the decor it is finished in (a step's `finish` part and decor); null where the part keeps the
   * kitchen's usual worktop or backsplash, none chosen. */
  readonly finishes: Readonly<Record<string, string | null>>;
  readonly handle: { readonly kind: string; readonly size: number | 'full' | null; readonly finish: string } | null;
  /** The colour of the metal inside it (rails, hinges, runners). */
  readonly metal: string;
  readonly fronts: null | {
    readonly kind: 'none' | 'hinged' | 'glass' | 'sliding'; readonly style: string; readonly overlay: string | null; readonly reveal: number | null;
    /** The style the fronts are made in where it is not the one set: a style its fronts' finish is not made in falls
     * back to the plain one (madeStyle), as the editor shows it. Left out where they are made as set. */
    readonly madeAs?: string;
    /** The side its single doors hang on, where one is set for the whole piece (`door-hang`). */
    readonly hang?: 'left' | 'right';
    /** Its sliding doors. `own` lists each leaf that differs from the piece's fronts: its own finish, and where it is
     * split, how many panels it has with each panel's own finish from the bottom (null: its leaf's). */
    readonly sliding?: { readonly leaves: number | null; readonly tracks: number | null; readonly carriage: string | null; readonly build: string | null; readonly softClose: boolean;
      readonly own: readonly { readonly leaf: number; readonly decor?: string; readonly panels?: readonly (string | null)[] }[] };
    /** The doors that are not as the piece is: their own style, handle or finish, by the door's key. */
    readonly own: Readonly<Record<string, FrontOwnDress>>;
  };
  /** How it stands, as the step `stand` names it. */
  readonly stand: StandChoice;
  readonly drawerFronts: 'inner' | 'overlay' | null;
  /** Its filler strips, by the side each is on (`filler-strip`), each as wide as the gap it closes (cm); its width and
   * height are the carcass without them. Null on a piece that takes none. */
  readonly strips: WallStrips | null;
  /** How the fronts of its drawers standing one over another share their height (drawer-stacks.ts): every stack equal, or
   * growing towards the floor. Null where they are neither, or no such fronts show. */
  readonly drawerSizing: DrawerSizing | null;
  /** Whether its hinged doors, side by side across it, are equally wide (equal-doors.ts). Null where no two stand so. */
  readonly equalDoors: boolean | null;
  /** The runner its drawers run on (a step's `drawer-runner`): whether it shuts them softly, and the kilograms a pair
   * carries. And the boxes on it: how thick their walls are, the board they are cut from, and how they are put together (a
   * step's `build-method`, the `drawer-box` family). Null without drawers. */
  readonly drawerRunner: { readonly id: string; readonly softClose: boolean; readonly loadKg: number | null;
    readonly wallsMm: readonly number[]; readonly board: string; readonly built: string } | null;
  /** How well it is made (a step's `quality`): the level it is at, or null and the one it is `nearest`; what of that level it
   * could not take, with why. Null on a loose board or an appliance, and where the studio has no levels to choose from. */
  readonly quality: { readonly level: string | null; readonly nearest?: string; readonly notTaken?: readonly string[] } | null;
  /** A kitchen unit's settings, by the step that sets each (`plinth-height`...), in the parameter's unit. */
  readonly settings: Readonly<Record<string, number>>;
}

const kebab = (key: string) => key.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
const KITCHEN_FIELDS = PARAMETERS.filter(p => p.field && p.measure === 'length');

/** A piece described for an agent under the studio's items. */
export function createPieceDescriber({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createPieceDescriber');

  /** What a front is made as, read as the 3D view and Make read it: the style set, or the plain one its finish falls back to. */
  const madeAs = (state: EditorState, style: string, decor?: string) => {
    const made = madeStyle(studioCtx, { ...state, materials: resolveMaterials(state) }, decor, style).key;
    return made === style ? {} : { madeAs: made };
  };
  const levels = createPieceLevels({ studioCtx });
  function qualityOf(state: EditorState): PieceDress['quality'] {
    const { at, near } = levels.read([state]), notTaken = at ? levels.take(state, at.level).kept.map(k => k.why) : [];
    return { level: at?.id ?? null, ...(near ? { nearest: near.id } : {}), ...(notTaken.length ? { notTaken } : {}) };
  }
  /** What one front (a door's settings, a fitting) has of its own on this piece. */
  function ownDress(state: EditorState) {
    const handle = resolveHandle(studioCtx, resolveMaterials(state)), set = state.fronts?.style ?? DEFAULT_FRONT.style;
    return ({ style, decor, handle: pull }: Pick<LeafSettings, 'style' | 'decor' | 'handle'>): FrontOwnDress => {
      const kind = pull?.kind ?? (pull?.size !== undefined ? handle.kind.key : undefined);
      return { ...(style ? { style } : {}), ...(style || decor ? madeAs(state, style ?? set, decor) : {}),
        ...(kind || pull?.finish ? { handle: [kind, pull?.size, pull?.finish].filter(v => v !== undefined).join(' ') } : {}),
        ...(decor ? { finish: decor } : {}) };
    };
  }
  /** What a fitting has of its own, each by the name the step that sets it takes; nothing where it follows the piece. */
  function ownSettings(state: EditorState, it: EditorItem): FittingOwn {
    const front = carriesFront(state, it) ? ownDress(state)(it) : {};
    return { ...(Object.keys(front).length ? { front } : {}), ...(it.hinge ? { hinge: it.hinge } : {}), ...(it.tiers ? { tiers: it.tiers } : {}), ...(it.tray ? { tray: it.tray } : {}), ...(it.thicknessMm ? { mm: it.thicknessMm } : {}) };
  }

  /** `hung`: whether a door hangs in any of its door spaces (the report's `doors`). */
  function describeDress(state: EditorState, hung: boolean): PieceDress {
    const materials = resolveMaterials(state), zones = boardFinishZones(state);
    // The back and the drawers follow the carcass until they are given their own.
    const follows = (zone: string) => zone === 'backing' || zone === 'drawers' ? materials.carcassDecorId : null;
    // The board, as the finish step takes it, whatever thickness of it the piece is cut from.
    const finishes = Object.fromEntries(zones.map(zone => {
      const id = materials[materialZoneFields[zone as keyof typeof materialZoneFields]] ?? follows(zone);
      return [zone, id && chosenBoard(studioCtx, id)];
    }));
    const doors = pieceCapabilities(studioCtx, state).doors === true, handle = resolveHandle(studioCtx, materials), fronts = state.fronts, sliding = fronts?.sliding;
    const set = fronts?.style ?? DEFAULT_FRONT.style, ownOf = ownDress(state);
    const own: Record<string, FrontOwnDress> = {};
    for (const [key, leaf] of Object.entries(fronts?.leaves ?? {})) {
      const entry = ownOf(leaf);
      if (Object.keys(entry).length) own[key] = entry;
    }
    const boxes = (of: EditorState) => { const made = drawerBoxesOf(studioCtx, of); return { ...made, board: chosenBoard(studioCtx, made.board) }; };
    const kitchen = standsInRuns(state) && !isFixture(state), runner = hasDrawers(state) ? runnerProduct(studioCtx, state) : null;
    return {
      finishes,
      handle: doors || (state.secs ?? []).flat().length ? { kind: handle.kind.key, size: handle.size ?? null, finish: handle.finish } : null,
      metal: materials.internalAccessoryFinish,
      fronts: doors ? {
        kind: sliding ? 'sliding' : !hung ? 'none' : state.doors === 'glass' ? 'glass' : 'hinged',
        style: set, ...(sliding ? {} : madeAs(state, set)), overlay: fronts?.overlay ?? null, reveal: fronts?.reveal ?? null, ...(state.doorHang ? { hang: state.doorHang } : {}),
        ...(sliding ? { sliding: { leaves: sliding.leaves ?? null, tracks: sliding.tracks ?? null, carriage: sliding.carriage ?? null, build: sliding.build ?? null, softClose: !!sliding.softClose,
          own: [...new Set([...Object.keys(sliding.decors ?? {}), ...Object.keys(sliding.panels ?? {})])].map(Number).sort((a, b) => a - b).map(k => {
            const split = sliding.panels?.[String(k)], decor = sliding.decors?.[String(k)];
            return { leaf: k + 1, ...(decor ? { decor } : {}), ...(split ? { panels: Array.from({ length: split.at.length + 1 }, (_, p) => split.decors?.[p] ?? null) } : {}) };
          }) } } : {}),
        own,
      } : null,
      stand: standChoiceOf(state),
      drawerFronts: drawerFrontChoices(state).length ? state.drawerFronts ?? 'inner' : null,
      strips: takesWallStrips(state) ? wallStripsOf(state) : null,
      drawerSizing: sizingOf(state, frontStacks(studioCtx, state)),
      equalDoors: doorsEqual(studioCtx, state),
      drawerRunner: runner && { id: runner.key, softClose: !!runner.softClose, loadKg: runner.loadKg ?? null, ...boxes(state) },
      quality: pieceCapabilities(studioCtx, state).quality ? qualityOf(state) : null,
      settings: kitchen ? Object.fromEntries(KITCHEN_FIELDS.filter(p => applies(studioCtx, state, p.key)).map(p => [kebab(p.key), Math.round(param(studioCtx, state, p.key) * 10) / 10])) : {},
    };
  }
  return { describeDress, ownSettings };
}
