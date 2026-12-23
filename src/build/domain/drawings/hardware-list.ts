import type { PlacedPiece } from '../../../furniture/domain/placed-piece';
import type { FittingKind } from '../../../catalogue/domain/hardware/placed-hardware';
import { FITTING_HARDWARE } from '../../../catalogue/domain/hardware/fitting-hardware';
import { FRONT_TYPES } from '../../../furniture/domain/wardrobe/front-types';
import { makePlacedPiece } from '../make-parts';
import { BISCUIT_ENTRY, DOMINO_ENTRY } from '../../../catalogue/domain/hardware/joiner-hardware';
import { CABINEO_ENTRY, CLAMEX_ENTRY } from '../../../catalogue/domain/hardware/knockdown-hardware';
import {
  APPLIANCE_KIT_ENTRY,
  BOLT_ENTRY,
  CABINET_HANGER_ENTRY,
  CAM_ENTRY,
  CARGO_MECHANISM_ENTRY,
  CONFIRMAT_ENTRY,
  DOWEL_ENTRY,
  HANDLE_ENTRY,
  HINGE_ENTRY,
  FURNITURE_LEG_ENTRY, LEG_ENTRY, PLINTH_CLIP_ENTRY,
  NAIL_ENTRY,
  PLATE_ENTRY,
  PUSH_TO_OPEN_ENTRY,
  RAIL_ENTRY,
  RAIL_SUPPORT_ENTRY,
  DRAWER_CATCH_ENTRY,
  DRAWER_LOCK_ENTRY,
  RUNNER_ENTRY,
  SCREW_ENTRY,
  SHELF_BRACKET_ENTRY,
  SHELF_PIN_ENTRY,
  SLIDING_DAMPER_ENTRY,
  SLIDING_PROFILE_ENTRY,
  SLIDING_TRACK_ENTRY,
  VENT_GRILLE_ENTRY,
  WALL_BRACKET_ENTRY,
} from '../../../catalogue/domain/hardware/hardware-registry';
import { STOP_90 } from '../../../furniture/domain/wardrobe/hinges';
import { HINGES, hinge, hingeDisplayName } from '../../../furniture/domain/wardrobe/hinge-rules';
import { legLineName } from '../../../catalogue/domain/hardware/leg-line';
import { hardwareVariantName, ownHardwareItem, sheetNotes } from '../../../catalogue/domain/hardware/piece-variants';
import type { BuyLine } from '../make-assembly';
import { ventilationGrille } from '../../../furniture/domain/kitchen/ventilation';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { handlePurchaseLabel, resolveLeafHandle } from '../../../catalogue/domain/wardrobe/handles';
import { fitting, type FittingHardware } from '../../../design/domain/wardrobe/fittings';
import { createWardrobeGeometry } from '../../../furniture/domain/geometry/wardrobe-geometry.js';
import { installationKind } from '../../../design/domain/kitchen/kitchen-units';
import { isKitchen } from '../../../design/domain/furniture/furniture-traits';
import { mm, ROWS_PER_SHEET, type Table } from '../../../basics/domain/drawings/drawing';
import { piecefronts } from '../../../furniture/domain/drawings/fronts';
import { frontThicknessOf } from '../../../furniture/domain/wardrobe/front-values';
import { cornerFaceWidths } from '../../../furniture/domain/boards/corner-widths';
import { frontGrips, frontManufacturingSpec, pieceFront } from '../../../furniture/domain/wardrobe/made-fronts';
import { drawerFronts } from '../../../furniture/domain/drawings/drawer-fronts';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
interface Line { item: string; size: string; qty: number; marks: string[] }

/**
 * The hardware list: every hinge, runner, rail, fitting and handle the pieces need, added up across the job, with the
 * marks of the pieces each goes to. Fittings name their own hardware in the registry (FITTING_HARDWARE); doors take
 * hinges by height, every cut front a handle; kitchen floor units stand on legs, wall units hang on hangers, tall
 * pieces are fixed to the wall.
 */
export function hardwareList(studioCtx: StudioContext, pieces: readonly PlacedPiece[]): Table[] {
  const lines: Line[] = [], bought: BuyLine[] = [];
  const add = (p: PlacedPiece, item: string, size: string, qty: number) => {
    if (qty <= 0) return;
    const same = lines.find(l => l.item === item && l.size === size);
    if (same) { same.qty += qty; if (!same.marks.includes(p.mark)) same.marks.push(p.mark); } else lines.push({ item, size, qty, marks: [p.mark] });
  };
  for (const p of pieces) {
    const d = p.design;
    // A wall shelf, a filler strip and an end panel are one board each: their brackets and screws come from Make.
    if (p.fixture === 'shelf' || installationKind(d)) { made(studioCtx, p); continue; }
    if (p.fixture) continue;
    const vent = ventilationGrille(d);
    if (vent) add(p, VENT_GRILLE_ENTRY.display.listLine.label, mm(vent.width) + ' × ' + mm(vent.height) + ' overall; ' + VENT_GRILLE_ENTRY.display.listLine.defaultSpec, 1);
    const kitchen = isKitchen(d);
    for (const f of piecefronts(studioCtx, d, cornerFaceWidths(studioCtx, p, pieces)).fronts) {
      // A sliding leaf's gear, dampers, profiles and routed pull come from Make (below).
      if (f.own || !f.type || FRONT_TYPES[f.type].handle === 'none') continue;
      // Front-style hardware from geometry spec (aluminium frame profiles & corner brackets; handle rail profiles).
      const frontLeaf = pieceFront(studioCtx, d, f);
      const { spec } = frontManufacturingSpec(studioCtx, d, frontLeaf, frontThicknessOf(studioCtx, d));
      for (const hw of spec.hardware) {
        if (hw.kind !== 'grip-profile') add(p, hw.name, hw.sizeMm ? hw.sizeMm + ' mm' : '', hw.qty);
      }
      // A front made in a style that is its own grip (made-fronts.ts), an integrated appliance's too: its profile, as long as
      // the front is wide, in place of a handle.
      const gripping = frontGrips(studioCtx, d, frontLeaf);
      if (gripping) { add(p, 'Handle rail profile', mm(f.x1 - f.x0) + ' mm long', 1); continue; }
      const handle = resolveLeafHandle(studioCtx, resolveMaterials(d), f.handle);
      if (handle.none) add(p, PUSH_TO_OPEN_ENTRY.display.listLine.label, PUSH_TO_OPEN_ENTRY.display.listLine.defaultSpec, 1);

    }
    // A drawer's own front on show takes a handle or, made as its own grip, its rail profile (behind doors: a finger grip, D4),
    // decided on the front as Make cuts it (drawer-fronts.ts).
    if (!kitchen) for (const b of drawerFronts(studioCtx, d).filter(b => !b.behindDoor)) {
      if (frontGrips(studioCtx, d, b)) add(p, 'Handle rail profile', mm(b.x1 - b.x0) + ' mm long', 1);
      else if (resolveLeafHandle(studioCtx, resolveMaterials(d), b.handle).none) add(p, PUSH_TO_OPEN_ENTRY.display.listLine.label, PUSH_TO_OPEN_ENTRY.display.listLine.defaultSpec, 1);
    }
    // Fittings: what each is built with, sized to its place.
    const editing = { ...d, sel: 0, item: -1, divider: -1, space: null }, geometry = createWardrobeGeometry(studioCtx, () => editing);
    geometry.widths().forEach((_, i) => geometry.computeLayout(i).forEach((pos, j) => {
      const it = d.secs[i]![j]!;
      for (const h of (fitting(it.k)?.hardware ?? []) as readonly FittingHardware[]) {
        // Runners, rails, shelf supports and the sets mounted whole are counted where Make sets them out (below).
        if (h !== 'cargoMechanism') continue;
        add(p, FITTING_HARDWARE[h].replace(/, one .*$/, ''), 'for ' + mm(pos.w) + ' wide', 1);
      }
    }));
    made(studioCtx, p);
  }
  function made(studioCtx: StudioContext, p: PlacedPiece) {
    const names: Record<FittingKind, string> = {
      confirmat: CONFIRMAT_ENTRY.display.listLine.label,
      cam: CAM_ENTRY.display.listLine.label,
      bolt: BOLT_ENTRY.display.listLine.label,
      dowel: DOWEL_ENTRY.display.listLine.label,
      domino: DOMINO_ENTRY.display.listLine.label,
      biscuit: BISCUIT_ENTRY.display.listLine.label,
      cabineo: CABINEO_ENTRY.display.listLine.label,
      clamex: CLAMEX_ENTRY.display.listLine.label,
      screw: SCREW_ENTRY.display.listLine.label,
      nail: NAIL_ENTRY.display.listLine.label,
      pin: SHELF_PIN_ENTRY.display.listLine.label,
      hinge: HINGE_ENTRY.display.listLine.label,
      plate: PLATE_ENTRY.display.listLine.label,
      runner: `${RUNNER_ENTRY.display.listLine.label}, ${RUNNER_ENTRY.display.listLine.defaultSpec.replace(/^\d+ mm /, '')}, ${RUNNER_ENTRY.display.listLine.unit}`,
      drawerLock: `${DRAWER_LOCK_ENTRY.display.listLine.label}, ${DRAWER_LOCK_ENTRY.display.listLine.defaultSpec}`,
      drawerCatch: `${DRAWER_CATCH_ENTRY.display.listLine.label}, ${DRAWER_CATCH_ENTRY.display.listLine.defaultSpec}`,
      handle: HANDLE_ENTRY.display.listLine.label,
      rail: RAIL_ENTRY.display.listLine.label,
      support: RAIL_SUPPORT_ENTRY.display.listLine.label,
      leg: LEG_ENTRY.display.listLine.label,
      furnitureLeg: FURNITURE_LEG_ENTRY.display.listLine.label,
      plinthClip: PLINTH_CLIP_ENTRY.display.listLine.label,
      hanger: CABINET_HANGER_ENTRY.display.listLine.label,
      bracket: WALL_BRACKET_ENTRY.display.listLine.label,
      pullDownRail: FITTING_HARDWARE.pullDownRail, trouserRack: FITTING_HARDWARE.trouserRack, basket: FITTING_HARDWARE.basket, wasteBins: FITTING_HARDWARE.wasteBins,
      liftFitting: FITTING_HARDWARE.liftFitting.replace(/, one .*$/, ''), cornerMechanism: FITTING_HARDWARE.cornerMechanism,
      applianceKit: APPLIANCE_KIT_ENTRY.display.listLine.label, shelfBracket: SHELF_BRACKET_ENTRY.display.listLine.label,
      slidingTrack: SLIDING_TRACK_ENTRY.display.listLine.label, slidingDamper: SLIDING_DAMPER_ENTRY.display.listLine.label,
      slidingProfile: SLIDING_PROFILE_ENTRY.display.listLine.label,
    };
    for (const line of makePlacedPiece(studioCtx, p, pieces)?.buy ?? []) {
      bought.push(line);
      const def = line.kind === 'hinge' ? (line.item ? hinge(studioCtx, line.item) : HINGES.find(h => h.size === line.size)) : undefined;
      const size = line.kind === 'handle' ? handlePurchaseLabel(studioCtx, line, resolveMaterials(p.design).handleFinish)
        : line.kind === 'slidingProfile' ? line.size + ' mm long'
        : def ? def.cup ? def.cup.d+' mm cup' : 'compatible with frame/carrier; no cup drilling in glass' : line.kind==='runner' ? line.size+' mm' : line.size ?? '';
      // An own product of an entry with a collection (an own leg, an own flap stay) is named by its name and code (B48).
      const own = ownHardwareItem(studioCtx, line.kind, line.item);
      let name = def ? hingeDisplayName(def) : legLineName(studioCtx, line) ?? (own ? hardwareVariantName(own) + (line.kind === 'runner' ? `, ${RUNNER_ENTRY.display.listLine.unit}` : '') : names[line.kind]);
      let itemSize = size;
      const cargoVariant = (key: string) => CARGO_MECHANISM_ENTRY.variants?.find(v => v.key === key);
      if (line.size?.includes('cargo frame') || (line.kind === 'support' && line.size?.includes('cargo'))) {
        const v = cargoVariant('frame')!;
        name = v.name;
        itemSize = v.sizeLabel;
      } else if (line.size?.includes('cargo basket')) {
        const v = cargoVariant(line.size.includes('solid') ? 'solid-basket' : 'wire-basket')!;
        name = v.name;
        itemSize = v.sizeLabel;
      } else if ((line.kind === 'bracket' || line.kind === 'plate') && line.size?.includes('cargo')) {
        const v = cargoVariant('front-bracket')!;
        name = v.name;
        itemSize = v.sizeLabel;
      } else if (line.kind === 'screw' && line.size === 'M4 × 6') {
        const v = cargoVariant('locking-screw')!;
        name = v.name;
        itemSize = v.sizeLabel;
      }
      add(p, name, itemSize, line.qty);
      if (def && line.size?.endsWith(STOP_90)) add(p, STOP_90, hingeDisplayName(def), line.qty);
    }
  }
  const body = lines.map(l => [l.item, l.size, String(l.qty), l.marks.join(', ')]);
  const notes = ['Quantities follow common practice (hinges by door height: up to 900 mm two, 1600 mm three, 2000 mm four, above five). Check against your hardware maker\'s guide.',
    'Modeled fittings, screws and connectors come from the construction schedule. Proprietary kits require the manufacturer template; edge banding is listed separately.',
    ...sheetNotes(studioCtx, bought)];
  const pages: Table[] = [];
  for (let k = 0; k < Math.max(1, body.length); k += ROWS_PER_SHEET) {
    pages.push({ columns: ['Item', 'Size', 'Qty', 'For'], rows: body.slice(k, k + ROWS_PER_SHEET), numeric: [2], notes: k + ROWS_PER_SHEET >= body.length ? notes : ['Continued on the next sheet.'] });
  }
  return pages;
}
