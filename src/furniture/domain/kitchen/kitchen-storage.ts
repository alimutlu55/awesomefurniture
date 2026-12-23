import { fitting, hasTrait } from '../../../design/domain/wardrobe/fittings';
import { FRONT_TYPES } from '../wardrobe/front-types';
import { fittingFrontSpaces, spaceFrontType } from './fitting-fronts';
import type { EditorDesign, EditorItem } from '../../../design/domain/wardrobe/editor-design';
import { cabinetDoors } from '../wardrobe/door-layout';
import { sectionWidths } from '../wardrobe/shape/wardrobe-shape';
import { kitchenAlong, kitchenSpans, type UnitPose } from './kitchen-runs';
import { KITCHEN_UNIT_KEYS, kitchenUnit, type KitchenUnitKey } from '../../../design/domain/kitchen/kitchen-units';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
type Unit = UnitPose & { readonly state: UnitPose['state'] & EditorDesign };

/** What a kitchen holds, for the Storage panel: how many of each kind of front, the appliances, the worktop
 * length and the units, with notes on what a working kitchen still lacks. Counts the whole kitchen along the
 * selected unit's wall, since a kitchen is used as one. Plain data; the panel words it. */
export function kitchenStorage(studioCtx: StudioContext, scene: readonly Unit[], selected: Unit) {
  const kitchen = kitchenAlong(scene, selected) as Unit[];
  const items = kitchen.flatMap(u => u.state.secs.slice(0, u.state.n).flat());
  const count = (test: (it: EditorItem) => boolean) => items.filter(test).length;
  // A drawer: a pull-out on runners of its own (a drawer, a hob's drawer under it is the hob's), not a cargo or a basket.
  const drawers = count(it => hasTrait(it.k, 'pullout') && !!fitting(it.k)?.hardware?.includes('runners') && !hasTrait(it.k, 'appliance') && !hasTrait(it.k, 'cargoPullout') && (fitting(it.k)?.height ?? 0) < 60);
  // The doors hung (door-layout.ts cabinetDoors: one door, a pair or one over joined spaces), and the fronts fittings hang
  // that open as a door (fitting-fronts.ts: a flap; not an appliance's door, a corner mechanism's or a fixed cover).
  const hung = kitchen.reduce((sum, u) => sum + cabinetDoors(studioCtx, u.state, sectionWidths(studioCtx, u.state)).filter(door => door.of > 0).length, 0);
  const fronted = kitchen.reduce((sum, u) => sum + fittingFrontSpaces(studioCtx, u.state).filter(s => {
    const kind = u.state.secs[s.item[0]]![s.item[1]]!.k;
    return s.part === 0 && FRONT_TYPES[spaceFrontType(studioCtx, u.state, s)].motion !== null && !hasTrait(kind, 'appliance') && !hasTrait(kind, 'pullout');
  }).length, 0);
  const doors = hung + fronted;
  const open = count(it => hasTrait(it.k, 'openShelf'));
  const tall = count(it => hasTrait(it.k, 'pullout') && (fitting(it.k)?.height ?? 0) >= 60);
  const appliances = [...new Set(items.filter(it => hasTrait(it.k, 'appliance')).map(it => fitting(it.k)!.name))];
  const worktop = kitchenSpans(studioCtx, kitchen).filter(s => s.kind === 'worktop').reduce((sum, s) => sum + s.length, 0);
  const units = Object.fromEntries(KITCHEN_UNIT_KEYS.map(k => [k, kitchen.filter(u => kitchenUnit(u.state.unit).key === k).length])) as Record<KitchenUnitKey, number>;
  const has = (kind: string) => items.some(it => it.k === kind);
  const notes: string[] = [];
  const standing = (kind: 'sink' | 'hob') => kitchen.some(u => kitchenUnit(u.state.unit).fixture === kind);
  if (!has('sink') && !standing('sink')) notes.push('No sink yet: add one from Sinks and appliances, then place it on the worktop.');
  if (!has('hob') && !standing('hob')) notes.push('No hob yet: add one from Sinks and appliances, then place it on the worktop.');
  const empty = kitchen.filter(u => !kitchenUnit(u.state.unit).installation && !u.state.secs.slice(0, u.state.n).some(s => s.length)).length;
  if (empty) notes.push(empty + (empty === 1 ? ' cabinet is' : ' cabinets are') + ' still empty: select a space and use Add item.');
  return { drawers, doors, open, tall, appliances, worktop: Math.round(worktop), units, notes };
}
