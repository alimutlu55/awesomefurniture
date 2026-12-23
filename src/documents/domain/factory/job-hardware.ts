import type { BuildModel } from '../../../checks/domain/build-model';
import {
  PUSH_TO_OPEN_ENTRY,
  VENT_GRILLE_ENTRY,
  hardware as hardwareEntry,
} from '../../../catalogue/domain/hardware/hardware-registry';
import { hardwareVariantName, listedProduct } from '../../../catalogue/domain/hardware/piece-variants';
import { ventilationGrille } from '../../../furniture/domain/kitchen/ventilation';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { FRONT_TYPES } from '../../../furniture/domain/wardrobe/front-types';
import { handlePurchaseLabel, resolveLeafHandle } from '../../../catalogue/domain/wardrobe/handles';
import { frontGrips, pieceFront } from '../../../furniture/domain/wardrobe/made-fronts';
import { cornerFaceWidths } from '../../../furniture/domain/boards/corner-widths';
import { drawerFronts } from '../../../furniture/domain/drawings/drawer-fronts';
import { piecefronts } from '../../../furniture/domain/drawings/fronts';
import { fittingsShowFronts } from '../../../design/domain/furniture/furniture-traits';
import type { FactoryJobTree } from './product-tree';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * Single authoritative Job Hardware BOM & Cabinet Kitting List.
 *
 * Unifies:
 * - All modeled hardware & screws from `MakePiece.buy`
 * - Front-style profiles & corner brackets from `FactoryAssembly.styleHardware` (alu frames, J-pull rails)
 * - Handleless push-to-open latches & plinth ventilation grilles
 * - Run-level worktop dogbone bolts & inter-cabinet connecting screws
 */

export interface JobHardwareLine {
  readonly key: string;
  readonly name: string;
  readonly size: string;
  readonly unit: string;
  readonly qty: number;
  readonly marks: readonly string[];
  readonly category: 'carcass' | 'front' | 'mechanism' | 'installation' | 'run';
}

export interface UnitHardwareKit {
  readonly mark: string;
  readonly items: readonly { readonly key: string; readonly name: string; readonly size: string; readonly qty: number; readonly unit: string }[];
}

export interface JobHardwareBom {
  readonly purchasing: readonly JobHardwareLine[];
  readonly kittingByUnit: readonly UnitHardwareKit[];
  readonly totalItems: number;
}

const mm = (cm: number) => Math.round(cm * 10);

function categoryOf(kind: string): JobHardwareLine['category'] {
  const cat = hardwareEntry(kind)?.category;
  if (cat === 'connector' || cat === 'fixing') return 'carcass';
  if (cat === 'hinge' || cat === 'handle' || cat === 'track') return 'front';
  if (cat === 'bracket' || cat === 'leg' || cat === 'plinth' || cat === 'support') return 'installation';
  return 'mechanism';
}

/** Compile the complete unified purchasing & kitting hardware BOM for a factory job. */
export function compileJobHardware(studioCtx: StudioContext, model: BuildModel, tree: FactoryJobTree): JobHardwareBom {
  const purchasingMap = new Map<string, {
    key: string; name: string; size: string; unit: string; qty: number; marks: Set<string>; category: JobHardwareLine['category'];
  }>();
  const kits = new Map<string, Map<string, { key: string; name: string; size: string; qty: number; unit: string }>>();

  const add = (
    mark: string,
    key: string,
    name: string,
    size: string,
    qty: number,
    unit: string,
    category: JobHardwareLine['category'],
  ) => {
    if (qty <= 0) return;
    const id = `${key}|${name}|${size}`;
    const existing = purchasingMap.get(id);
    if (existing) {
      existing.qty += qty;
      existing.marks.add(mark);
    } else {
      purchasingMap.set(id, { key, name, size, unit, qty, marks: new Set([mark]), category });
    }
    let unitKit = kits.get(mark);
    if (!unitKit) kits.set(mark, unitKit = new Map());
    const kitLine = unitKit.get(id);
    if (kitLine) kitLine.qty += qty;
    else unitKit.set(id, { key, name, size, qty, unit });
  };

  // 1. Every piece's Make hardware + front-style hardware + push-to-open + ventilation grilles.
  for (const built of model.pieces) {
    const p = built.piece, d = p.design, mark = p.mark, materials = resolveMaterials(d);
    for (const line of built.make.buy) {
      const entry = hardwareEntry(line.kind), own = listedProduct(studioCtx, line.kind, line.item);
      const name = own ? hardwareVariantName(own) : entry?.display.listLine.label ?? entry?.name ?? line.kind;
      const size = line.kind === 'handle' ? handlePurchaseLabel(studioCtx, line, materials.handleFinish) : line.size ?? '';
      const unit = entry?.unit ?? 'pc';
      add(mark, line.kind, name, size, line.qty, unit, categoryOf(line.kind));
    }

    // Front-style hardware from exploded assemblies (aluminium profiles, corner brackets, J-pull profiles).
    const unitTree = tree.units.find(u => u.id === p.id);
    for (const asm of unitTree?.assemblies ?? []) {
      for (const hw of asm.styleHardware) {
        // A grip's rail profile is counted front by front below, as the drawings count it: a drawer front has no
        // assembly of its own to carry one.
        if (hw.kind === 'grip-profile') continue;
        add(mark, `front-${hw.kind}`, hw.name, hw.sizeMm ? `${hw.sizeMm} mm` : '', hw.qty, hw.unit, 'front');
      }
    }

    // Push-to-open latches for handleless fronts & non-J-pull gripping fronts.
    const fronts = piecefronts(studioCtx, d, cornerFaceWidths(studioCtx, p, model.placed)).fronts;
    for (const f of fronts) {
      if (f.own || !f.type || FRONT_TYPES[f.type].handle === 'none') continue;
      if (frontGrips(studioCtx, d, pieceFront(studioCtx, d, f))) {
        add(mark, 'front-grip-profile', 'Handle rail profile', `${mm(f.x1 - f.x0)} mm`, 1, 'pc', 'front');
        continue;
      }
      if (resolveLeafHandle(studioCtx, materials, f.handle).none) {
        add(mark, PUSH_TO_OPEN_ENTRY.key, PUSH_TO_OPEN_ENTRY.display.listLine.label, PUSH_TO_OPEN_ENTRY.display.listLine.defaultSpec, 1, 'pc', 'front');
      }
    }
    if (!fittingsShowFronts(d)) {
      for (const df of drawerFronts(studioCtx, d).filter(b => !b.behindDoor)) {
        if (frontGrips(studioCtx, d, df)) {
          add(mark, 'front-grip-profile', 'Handle rail profile', `${mm(df.x1 - df.x0)} mm`, 1, 'pc', 'front');
        } else if (resolveLeafHandle(studioCtx, materials, df.handle).none) {
          add(mark, PUSH_TO_OPEN_ENTRY.key, PUSH_TO_OPEN_ENTRY.display.listLine.label, PUSH_TO_OPEN_ENTRY.display.listLine.defaultSpec, 1, 'pc', 'front');
        }
      }
    }

    // Plinth ventilation grille.
    const vent = ventilationGrille(d);
    if (vent) {
      add(mark, VENT_GRILLE_ENTRY.key, VENT_GRILLE_ENTRY.display.listLine.label,
        `${mm(vent.width)} × ${mm(vent.height)} mm`, 1, 'pc', 'installation');
    }
  }

  // 2. Run seam connecting hardware (worktop dogbone bolts).
  for (const run of tree.runs) {
    if (run.kind === 'worktop' && run.seams > 0) {
      add(run.runLabel, 'worktop-bolt', 'Worktop connecting bolt (dogbone)', '150 mm', run.seams * 3, 'pc', 'run');
    }
  }

  // 3. Inter-cabinet connecting screws along shared vertical seams.
  for (const joint of tree.interCabinetJoints) {
    add(`${joint.leftMark}-${joint.rightMark}`, 'cabinet-connector', 'Cabinet connecting screw', joint.fastener, joint.connectors, 'pc', 'installation');
  }

  const purchasing: JobHardwareLine[] = [...purchasingMap.values()]
    .map(l => ({
      key: l.key, name: l.name, size: l.size, unit: l.unit, qty: l.qty,
      marks: [...l.marks], category: l.category,
    }))
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name) || a.size.localeCompare(b.size));

  const kittingByUnit: UnitHardwareKit[] = [...kits.entries()].map(([mark, items]) => ({
    mark,
    items: [...items.values()].sort((a, b) => a.name.localeCompare(b.name) || a.size.localeCompare(b.size)),
  }));

  return {
    purchasing,
    kittingByUnit,
    totalItems: purchasing.reduce((s, l) => s + l.qty, 0),
  };
}
