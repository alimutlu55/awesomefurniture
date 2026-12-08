import { piecefronts, type PiecefrontsResult } from '../drawings/fronts';
import { installationKind, kitchenUnit } from '../kitchen/kitchen-units';
import { ventilationGrille } from '../kitchen/ventilation';
import { constructionOf } from '../make/make-construction';
import { resolveMaterials } from '../materials/configured-materials';
import { getDecor } from '../materials/decor-catalog';
import { plinthOf } from '../wardrobe/carcass';
import type { EditorDesign } from '../wardrobe/editor-design';
import { fitting, FITTING_HARDWARE_KEYS } from '../wardrobe/fittings';
import { madeStyle } from '../wardrobe/front-styles';
import { resolveHandle } from '../wardrobe/handles';
import { resolveHinge } from '../wardrobe/hinges';
import { slidingSetup } from '../wardrobe/sliding-doors';
import {
  APPLIANCE_KIT_ENTRY, BOLT_ENTRY, CABINET_HANGER_ENTRY, CAM_ENTRY, CARGO_MECHANISM_ENTRY,
  CONFIRMAT_ENTRY, DOWEL_ENTRY, DRAWER_LOCK_ENTRY, HANDLE_ENTRY, HINGE_ENTRY, LEG_ENTRY,
  NAIL_ENTRY, PLATE_ENTRY, PLINTH_CLIP_ENTRY, RAIL_ENTRY, RAIL_SUPPORT_ENTRY, RUNNER_ENTRY,
  SCREW_ENTRY, SHELF_BRACKET_ENTRY, SHELF_PIN_ENTRY, SLIDING_DAMPER_ENTRY, SLIDING_PROFILE_ENTRY,
  SLIDING_TRACK_ENTRY, VENT_GRILLE_ENTRY, WALL_BRACKET_ENTRY, requireHardware,
} from './hardware-registry';
import type { HardwareEntry, MountTarget } from './hardware-types';

/** A hardware board-thickness limit for one entry or resolved variant. */
export interface HardwareThicknessRecord {
  readonly key: string;
  readonly mountsOn: readonly MountTarget[];
  readonly boardThicknessMm: { readonly min: number; readonly max: number };
}

export function hasGlassFronts(design: EditorDesign): boolean {
  return getDecor(resolveMaterials(design).frontDecorId).category === 'glass_mirror';
}

/** The entries Make can use on the piece, without setting out joints, drilling or fixings. */
export function pieceHardware(design: EditorDesign, layout?: PiecefrontsResult): readonly HardwareEntry[] {
  const unit = design.product === 'kitchen' ? kitchenUnit(design.unit) : undefined;
  if (unit?.fixture) return unit.fixture === 'shelf' ? [SHELF_BRACKET_ENTRY, SCREW_ENTRY] : [];
  if (installationKind(design)) return [SCREW_ENTRY];

  const { joints, back } = constructionOf(design);
  const entries = new Set([requireHardware(joints)]);
  // Make can switch connectors for access and uses bolts with cams.
  entries.add(joints === CONFIRMAT_ENTRY.key ? DOWEL_ENTRY : CONFIRMAT_ENTRY);
  if (joints === CAM_ENTRY.key) entries.add(BOLT_ENTRY);
  if (back === 'nailed') entries.add(NAIL_ENTRY);

  const items = design.secs.flat();
  for (const item of items) {
    for (const key of fitting(item.k)?.hardware ?? []) entries.add(requireHardware(FITTING_HARDWARE_KEYS[key]));
  }
  if (entries.has(RAIL_ENTRY) || entries.has(CARGO_MECHANISM_ENTRY)) entries.add(RAIL_SUPPORT_ENTRY);
  if (entries.has(CARGO_MECHANISM_ENTRY)) entries.add(RAIL_ENTRY).add(RUNNER_ENTRY).add(PLATE_ENTRY);
  if (items.some(item => fitting(item.k)?.hardware?.includes('runners'))) {
    entries.add(DRAWER_LOCK_ENTRY).add(DOWEL_ENTRY).add(BOLT_ENTRY).add(CAM_ENTRY).add(SCREW_ENTRY);
  }

  const { fronts, inside } = layout ?? piecefronts(design);
  const made = fronts.filter(front => !front.own && front.opens !== 'open');
  const hinged = made.filter(front => front.opens === 'side' && !front.label);
  if (hinged.length) entries.add(PLATE_ENTRY);
  if (hinged.some(front => !(front.glass ?? hasGlassFronts(design)))) entries.add(HINGE_ENTRY);
  if (made.some(front => front.label && (front.opens === 'side' || front.opens === 'down'))) entries.add(APPLIANCE_KIT_ENTRY);
  if (made.some(front => front.opens === 'fixed')) entries.add(SCREW_ENTRY);
  if (inside.some(part => part.kind === 'shelf')) entries.add(SHELF_PIN_ENTRY);

  const materials = resolveMaterials(design);
  const handled = made.some(front => !front.label && front.opens !== 'fixed' && front.opens !== 'slide'
    && !(front.opens === 'side' && madeStyle({ ...design, materials }, front.decorId).grip));
  const openDrawer = !unit && design.doors === 'none' && items.some(item => fitting(item.k)?.innerFront);
  if (!resolveHandle(materials).none && (handled || openDrawer)) entries.add(HANDLE_ENTRY);
  const slides = made.flatMap(front => front.sliding ? [front.sliding] : []);
  if (slides.length) {
    entries.add(SLIDING_TRACK_ENTRY);
    if (slidingSetup(design).softClose) entries.add(SLIDING_DAMPER_ENTRY);
    if (slides.some(leaf => leaf.build === 'board')) entries.add(HANDLE_ENTRY);
    if (slides.some(leaf => leaf.build !== 'board')) entries.add(SLIDING_PROFILE_ENTRY);
  }

  if (!unit) entries.add(SCREW_ENTRY).add(WALL_BRACKET_ENTRY);
  if (unit?.elevation) entries.add(CABINET_HANGER_ENTRY);
  if (unit?.plinth && plinthOf(design) > 0) entries.add(LEG_ENTRY).add(PLINTH_CLIP_ENTRY);
  if (unit?.plinth && !unit.worktop) entries.add(WALL_BRACKET_ENTRY);
  if (ventilationGrille(design)) entries.add(VENT_GRILLE_ENTRY);
  if ([...entries].some(entry => entry.fixings.some(fixing => fixing.fastenerKind === SCREW_ENTRY.key))) entries.add(SCREW_ENTRY);
  return [...entries];
}

/**
 * Hardware thickness limits for a piece: one record per entry in `pieceHardware`, except `HINGE_ENTRY`, which expands
 * to one record per distinct hinge the piece's non-glass hinged leaves resolve to (`resolveHinge`). A platform hinge
 * keeps the key `'hinge'`; an own hinge names itself by its `name`.
 */
export function pieceHardwareLimits(design: EditorDesign, layout?: PiecefrontsResult): readonly HardwareThicknessRecord[] {
  const entries = pieceHardware(design, layout);
  if (!entries.includes(HINGE_ENTRY)) {
    return entries.map(entry => ({ key: entry.key, mountsOn: entry.mountsOn, boardThicknessMm: entry.rules.boardThicknessMm }));
  }
  const { fronts } = layout ?? piecefronts(design);
  const glassFronts = hasGlassFronts(design);
  const hinged = fronts.filter(front => !front.own && front.opens === 'side' && !front.label && !(front.glass ?? glassFronts));
  const out: HardwareThicknessRecord[] = [];
  for (const entry of entries) {
    if (entry !== HINGE_ENTRY) {
      out.push({ key: entry.key, mountsOn: entry.mountsOn, boardThicknessMm: entry.rules.boardThicknessMm });
      continue;
    }
    const seen = new Set<string>();
    const addHinge = (def: ReturnType<typeof resolveHinge>) => {
      const id = def.boardThicknessMm ? def.key : HINGE_ENTRY.key;
      if (seen.has(id)) return;
      seen.add(id);
      out.push({
        key: def.boardThicknessMm ? def.name : HINGE_ENTRY.key,
        mountsOn: HINGE_ENTRY.mountsOn,
        boardThicknessMm: def.boardThicknessMm ?? HINGE_ENTRY.rules.boardThicknessMm,
      });
    };
    const tightRoom = { left: 0, right: 0 };
    for (const front of hinged) {
      addHinge(resolveHinge(front, design, false));
      // Piece-level limits do not know what stands beside the cabinet; an end-hinged leaf may need the by-a-wall hinge.
      const side = front.hinge ?? 'left';
      const atEnd = side === 'left' ? front.x0 < 2 : front.x1 > design.w - 2;
      if (atEnd) addHinge(resolveHinge(front, design, false, tightRoom));
    }
  }
  return out;
}
