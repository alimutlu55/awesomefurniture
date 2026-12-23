import { constructionOf } from '../../../catalogue/domain/make/saved-construction';
import { FITTING_HARDWARE_KEYS } from '../../../catalogue/domain/hardware/fitting-hardware';
import { hangsOnWall } from '../../../design/domain/furniture/piece-stand';
import { piecefronts, type PiecefrontsResult } from '../drawings/fronts';
import { installationKind, kitchenUnit } from '../../../design/domain/kitchen/kitchen-units';
import { ventilationGrille } from '../kitchen/ventilation';
import { hasRunnerBoxes } from '../../../catalogue/domain/make/board-values';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { getDecor } from '../../../catalogue/domain/materials/decor-catalog';
import { isPane } from '../../../catalogue/domain/materials/substrate';
import { hasPlinth } from '../wardrobe/carcass';
import { DRAWER_BOX, drawerBoxMakingOf } from '../../../catalogue/domain/construction/drawer-box-methods';
import { methodHardware, pieceMethods } from '../construction/piece-methods';
import { METHODS } from '../construction/methods';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { fitting } from '../../../design/domain/wardrobe/fittings';
import { resolveLeafHandle } from '../../../catalogue/domain/wardrobe/handles';
import { frontThicknessOf } from '../wardrobe/front-values';
import { hingesByThickness } from '../wardrobe/hinges';
import type { SideRoom, HingeDef, HingeLeaf } from '../wardrobe/hinge-rules';
import { slidingSetup } from '../wardrobe/sliding-doors';
import {
  APPLIANCE_KIT_ENTRY, CABINET_HANGER_ENTRY, CARGO_MECHANISM_ENTRY,
  HANDLE_ENTRY, HINGE_ENTRY,
  PLATE_ENTRY, RAIL_ENTRY, RAIL_SUPPORT_ENTRY, RUNNER_ENTRY,
  SCREW_ENTRY, SHELF_BRACKET_ENTRY, SHELF_PIN_ENTRY, SLIDING_DAMPER_ENTRY, SLIDING_PROFILE_ENTRY,
  SLIDING_TRACK_ENTRY, VENT_GRILLE_ENTRY, WALL_BRACKET_ENTRY, requireHardware,
} from '../../../catalogue/domain/hardware/hardware-registry';
import type { HardwareEntry, MountTarget } from '../../../catalogue/domain/hardware/hardware-types';
import { pieceRunner, runnerGeometry } from '../../../catalogue/domain/hardware/piece-runner';
import { mountingOf } from '../../../catalogue/domain/hardware/runner-geometry';
import { pieceVariant } from '../../../catalogue/domain/hardware/piece-variants';
import { frontGrips, pieceFront, type FrontOwn } from '../wardrobe/made-fronts';
import { drawerFronts } from '../drawings/drawer-fronts';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** A hardware board-thickness limit for one entry or resolved variant. */
export interface HardwareThicknessRecord {
  readonly key: string;
  readonly mountsOn: readonly MountTarget[];
  readonly boardThicknessMm: { readonly min: number; readonly max: number };
}

/** The piece's fronts are panes of glass or mirror, clamped at their edge: no cup hinge goes in them (substrate.ts isPane). */
const clampedFronts = (studioCtx: StudioContext, design: EditorDesign): boolean => isPane(studioCtx, resolveMaterials(design).frontDecorId);

export function hasGlassFronts(studioCtx: StudioContext, design: EditorDesign): boolean {
  return getDecor(studioCtx, resolveMaterials(design).frontDecorId).category === 'glass_mirror';
}

/** The entries Make can use on the piece, without setting out joints, drilling or fixings. */
export function pieceHardware(studioCtx: StudioContext, design: EditorDesign, layout?: PiecefrontsResult): readonly HardwareEntry[] {
  const unit = design.product === 'kitchen' ? kitchenUnit(design.unit) : undefined;
  if (unit?.fixture) return unit.fixture === 'shelf' ? [SHELF_BRACKET_ENTRY, SCREW_ENTRY] : [];
  if (installationKind(design)) return [SCREW_ENTRY];

  // The joints' connector first, with what Make switches to where it cannot be made (the joint method's hardware), then
  // the back's fixings.
  const { joints, back } = constructionOf(design);
  const entries = new Set([...METHODS.method('joints', joints).hardware, ...METHODS.method('back', back).hardware].map(requireHardware));

  const items = design.secs.flat();
  for (const item of items) {
    for (const key of fitting(item.k)?.hardware ?? []) entries.add(requireHardware(FITTING_HARDWARE_KEYS[key]));
  }
  if (entries.has(RAIL_ENTRY) || entries.has(CARGO_MECHANISM_ENTRY)) entries.add(RAIL_SUPPORT_ENTRY);
  if (entries.has(CARGO_MECHANISM_ENTRY)) entries.add(RAIL_ENTRY).add(RUNNER_ENTRY).add(PLATE_ENTRY);
  if (items.some(item => fitting(item.k)?.hardware?.includes('runners'))) {
    // What holds them on their runners, where that is bought beside the pair (runner-geometry.ts).
    const { lockedBy } = mountingOf(pieceRunner(studioCtx, design));
    if (lockedBy) entries.add(requireHardware(lockedBy));
    // What the boxes' corners are joined with, by the way they are built.
    for (const key of METHODS.method(DRAWER_BOX.key, pieceMethods(design)[DRAWER_BOX.key]!).hardware) entries.add(requireHardware(key));
    entries.add(SCREW_ENTRY);
  }

  const { fronts, inside } = layout ?? piecefronts(studioCtx, design);
  const made = fronts.filter(front => !front.own && front.opens !== 'open');
  const hinged = made.filter(front => front.opens === 'side' && !front.label);
  if (hinged.length) entries.add(PLATE_ENTRY);
  if (hinged.some(front => !(front.glass ?? clampedFronts(studioCtx, design)))) entries.add(HINGE_ENTRY);
  if (made.some(front => front.label && (front.opens === 'side' || front.opens === 'down'))) entries.add(APPLIANCE_KIT_ENTRY);
  if (made.some(front => front.opens === 'fixed')) entries.add(SCREW_ENTRY);
  if (inside.some(part => part.kind === 'shelf')) entries.add(SHELF_PIN_ENTRY);

  const materials = resolveMaterials(design);
  const handleOn = (front: FrontOwn) => !resolveLeafHandle(studioCtx, materials, front.handle).none;
  const handled = made.some(front => front.opens !== 'fixed' && front.opens !== 'slide'
    && handleOn(front) && !frontGrips(studioCtx, design, pieceFront(studioCtx, design, front)));
  // A drawer's own front on show (no door covers it), unless its style is its own grip: decided on the front as Make cuts it.
  const openDrawer = !unit && items.some(item => fitting(item.k)?.innerFront)
    && drawerFronts(studioCtx, design).some(b => !b.behindDoor && handleOn(b) && !frontGrips(studioCtx, design, b));
  if (handled || openDrawer) entries.add(HANDLE_ENTRY);
  const slides = made.flatMap(front => front.sliding ? [front.sliding] : []);
  if (slides.length) {
    entries.add(SLIDING_TRACK_ENTRY);
    if (slidingSetup(studioCtx, design).softClose) entries.add(SLIDING_DAMPER_ENTRY);
    if (slides.some(leaf => leaf.build === 'board' && !frontGrips(studioCtx, design, { ...leaf, decorId: leaf.decorId }))) entries.add(HANDLE_ENTRY);
    if (slides.some(leaf => leaf.build !== 'board')) entries.add(SLIDING_PROFILE_ENTRY);
  }

  // A piece hung on its wall hangs on hangers (piece-stand.ts); one standing is held to it by brackets.
  const hung = hangsOnWall(design);
  if (!unit) entries.add(SCREW_ENTRY);
  if (!unit && !hung) entries.add(WALL_BRACKET_ENTRY);
  if (unit?.elevation || hung) entries.add(CABINET_HANGER_ENTRY);
  // What the piece's methods fit (the legs and their clips), for every family whose part the piece builds.
  for (const key of methodHardware(design)) entries.add(requireHardware(key));
  if (unit && hasPlinth(design) && !unit.worktop) entries.add(WALL_BRACKET_ENTRY);
  if (ventilationGrille(design)) entries.add(VENT_GRILLE_ENTRY);
  if ([...entries].some(entry => entry.fixings.some(fixing => fixing.fastenerKind === SCREW_ENTRY.key))) entries.add(SCREW_ENTRY);
  return [...entries];
}

/**
 * The hinges a piece's non-glass hinged leaves may hang on (`hingesByThickness`), as thickness records. A hinge without
 * its own door range keeps the key `'hinge'` and the entry's range; one with its own range names itself by its `name`. A
 * leaf the thick-door rule may reach takes its thinner hinge's range joined to the thick-door hinge's, when the two meet:
 * two records, one bounding it below and one above. Where they do not meet, the range is the side the leaf stands on now.
 */
function hingeRecords(studioCtx: StudioContext, design: EditorDesign, layout?: PiecefrontsResult): readonly HardwareThicknessRecord[] {
  const { fronts } = layout ?? piecefronts(studioCtx, design);
  const glassFronts = clampedFronts(studioCtx, design);
  const hinged = fronts.filter(front => !front.own && front.opens === 'side' && !front.label && !(front.glass ?? glassFronts));
  const out: HardwareThicknessRecord[] = [];
  const seen = new Set<string>();
  const rangeOf = (def: HingeDef) => def.boardThicknessMm ?? HINGE_ENTRY.rules.boardThicknessMm;
  const keyOf = (def: HingeDef) => def.boardThicknessMm ? def.name : HINGE_ENTRY.key;
  const add = (id: string, key: string, min: number, max: number) => {
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ key, mountsOn: HINGE_ENTRY.mountsOn, boardThicknessMm: { min, max } });
  };
  const addHinge = (def: HingeDef) => add(def.boardThicknessMm ? def.key : HINGE_ENTRY.key, keyOf(def), rangeOf(def).min, rangeOf(def).max);
  const addLeaf = (studioCtx: StudioContext, front: HingeLeaf, room?: SideRoom) => {
    const { thin, thick } = hingesByThickness(studioCtx, front, design, false, room);
    if (!thick) return addHinge(thin);
    const below = rangeOf(thin), above = rangeOf(thick);
    if (below.max >= above.min - 1 && below.min < above.min) {
      add(`${thin.boardThicknessMm ? thin.key : HINGE_ENTRY.key}:from`, keyOf(thin), below.min, Infinity);
      add(`${thick.key}:to`, keyOf(thick), -Infinity, above.max);
      return;
    }
    const mm = Math.round(front.decorId ? getDecor(studioCtx, front.decorId).thicknessMm : frontThicknessOf(studioCtx, design) * 10);
    return addHinge(mm >= above.min ? thick : thin);
  };
  const tight = { piece: 0, wall: 0 }, tightRoom = { left: tight, right: tight };
  for (const front of hinged) {
    addLeaf(studioCtx, front);
    // Piece-level limits do not know what stands beside the cabinet; an end-hinged leaf may need the hinge for a tight side.
    const side = front.hinge ?? 'left';
    const atEnd = side === 'left' ? front.x0 < 2 : front.x1 > design.w - 2;
    if (atEnd) addLeaf(studioCtx, front, tightRoom);
  }
  return out;
}

/** What a business's own drawer runner asks of the boards it is fitted to, where the piece has drawers: the cabinet sides it
 * is screwed to and the drawer walls it carries, each by its maker's sheet. The front a drawer carries is screwed on
 * from inside its box, as on any runner. A pull-out frame's slides are its own set's. */
function runnerRecords(studioCtx: StudioContext, design: EditorDesign): readonly HardwareThicknessRecord[] {
  const own = pieceVariant(studioCtx, design, RUNNER_ENTRY), platform = { key: RUNNER_ENTRY.key, mountsOn: RUNNER_ENTRY.mountsOn, boardThicknessMm: RUNNER_ENTRY.rules.boardThicknessMm };
  if (!own.boardThicknessMm || !hasRunnerBoxes(design)) return [platform];
  return [
    { key: own.name, mountsOn: ['side', 'partition'], boardThicknessMm: own.boardThicknessMm },
    { key: own.name, mountsOn: ['drawer-box'], boardThicknessMm: runnerGeometry(own).wallMm },
    { ...platform, mountsOn: ['front'] },
  ];
}

/** The variants of an entry a piece uses, as thickness records. Hinges have their rule table (a piece hangs several) and
 *  a drawer runner a record for each board it meets; every other entry uses its one variant, `pieceVariant`. */
const VARIANTS_IN_USE: Partial<Record<string, (studioCtx: StudioContext, design: EditorDesign, layout?: PiecefrontsResult) => readonly HardwareThicknessRecord[]>> = {
  [HINGE_ENTRY.key]: hingeRecords,
  [RUNNER_ENTRY.key]: runnerRecords,
};

/** The one variant of an entry a piece uses (B48): named by its `name` where it has its own board range (an own product's),
 * else the entry's key and range, so a platform piece's records are the entries' own. */
function variantRecord(studioCtx: StudioContext, design: EditorDesign, entry: HardwareEntry): HardwareThicknessRecord {
  const variant = pieceVariant(studioCtx, design, entry);
  return {
    key: variant.boardThicknessMm ? variant.name : entry.key,
    mountsOn: entry.mountsOn,
    boardThicknessMm: variant.boardThicknessMm ?? entry.rules.boardThicknessMm,
  };
}

/** What the way its drawer boxes are built asks of their walls, where it has drawers. */
function boxRecords(design: EditorDesign): readonly HardwareThicknessRecord[] {
  if (!hasRunnerBoxes(design)) return [];
  const { wallsBy, wallMm } = drawerBoxMakingOf(pieceMethods(design)[DRAWER_BOX.key]!);
  return [{ key: wallsBy, mountsOn: ['drawer-box'], boardThicknessMm: wallMm }];
}

/**
 * Hardware thickness limits for a piece: for every entry in `pieceHardware`, the records of the variants the piece uses
 * (`VARIANTS_IN_USE`: the hinges by their rule table, a drawer runner by the boards it meets; any other entry its one
 * variant), then what the corners of its drawer boxes take. One general step (B48).
 */
export function pieceHardwareLimits(studioCtx: StudioContext, design: EditorDesign, layout?: PiecefrontsResult): readonly HardwareThicknessRecord[] {
  return [...pieceHardware(studioCtx, design, layout).flatMap(entry => VARIANTS_IN_USE[entry.key]?.(studioCtx, design, layout) ?? [variantRecord(studioCtx, design, entry)]), ...boxRecords(design)];
}
