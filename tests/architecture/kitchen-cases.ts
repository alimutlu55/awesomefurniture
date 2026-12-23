// The kitchen designs C2's "nothing built changes" checks walk (kitchen-migration.test.ts, cabinet-openings.test.ts):
// every kitchen preset in base, upper and tall, every kitchen design in the fixtures, a two-bay unit, fridges hinged
// either side (a split one too), a flap, a left and a right corner, and a corner with its installation strip.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { KITCHEN_PRESETS, createKitchenDesign, kitchenInside } from '../../src/furniture/domain/kitchen/kitchen-design';
import type { KitchenUnitKey } from '../../src/design/domain/kitchen/kitchen-units';
import { isKitchen } from '../../src/design/domain/furniture/furniture-traits';
import type { EditorDesign, EditorItem } from '../../src/design/domain/wardrobe/editor-design';
import { parameterDesigns } from '../fixtures/parameter-designs';

export type Placed = { design: EditorDesign; x?: number; z?: number; angle?: number };

/** A design with its first fitting changed as an older save had it (its own hinge side, a corner's side). */
const withFirst = (design: EditorDesign, change: Partial<EditorItem>): EditorDesign =>
  ({ ...design, secs: design.secs.map((s, i) => i === 0 ? s.map((it, j) => j === 0 ? { ...it, ...change } : it) : s) });

export function kitchenCases(): [string, Placed[]][] {
  const twoBay = (() => {
    const d = createKitchenDesign(PLATFORM_STUDIO, 'base');
    return { ...d, w: 120, n: 2, secs: d.secs.map((s, i) => i === 1 ? structuredClone(d.secs[0]!) : s) } as EditorDesign;
  })();
  const presets = KITCHEN_PRESETS.filter(p => ['base', 'upper', 'tall'].includes(p.unit))
    .map(p => [`preset ${p.key}`, [{ design: createKitchenDesign(PLATFORM_STUDIO, p.unit as KitchenUnitKey, p.key) }]] as [string, Placed[]]);
  const fixtures = Object.entries(parameterDesigns()).filter(([, d]) => isKitchen(d)).map(([name, design]) => [`fixture ${name}`, [{ design }]] as [string, Placed[]]);
  const corner = { ...createKitchenDesign(PLATFORM_STUDIO, 'base', 'corner'), w: 117.9 }, base = createKitchenDesign(PLATFORM_STUDIO, 'base');
  return [
    ...presets, ...fixtures,
    ['a two-bay unit', [{ design: twoBay }]],
    ['a fridge hinged right', [{ design: withFirst(createKitchenDesign(PLATFORM_STUDIO, 'tall', 'fridge'), { hinge: 'right' }) }]],
    ['a split fridge hinged right', [{ design: withFirst(createKitchenDesign(PLATFORM_STUDIO, 'tall', 'fridge-tall'), { hinge: 'right' }) }]],
    ['a split fridge with its split set', [{ design: { ...createKitchenDesign(PLATFORM_STUDIO, 'tall', 'fridge-tall'), fridgeSplit: 80 } }]],
    ['a flap', [{ design: createKitchenDesign(PLATFORM_STUDIO, 'upper', 'lift') }]],
    ['a left corner', [{ design: withFirst(createKitchenDesign(PLATFORM_STUDIO, 'base', 'corner'), { ax: 'l' }) }]],
    ['a right corner hinged right', [{ design: withFirst(createKitchenDesign(PLATFORM_STUDIO, 'base', 'corner'), { ax: 'r', hinge: 'right' }) }]],
    ['a cover panel', [{ design: { ...base, w: 30, secs: base.secs.map((_, i) => i === 0 ? [{ k: 'cover', h: kitchenInside(base.h, 'base') }] : []) as EditorDesign['secs'] } }]],
    ['a corner unit with its installation strip', [{ design: corner, x: 0 }, { design: createKitchenDesign(PLATFORM_STUDIO, 'base'), x: 29.95, z: 59, angle: 270 }]],
    ['a right corner unit with its installation strip', [{ design: withFirst(corner, { ax: 'r' }), x: 0 }, { design: createKitchenDesign(PLATFORM_STUDIO, 'base'), x: -29.95, z: 59, angle: 90 }]],
  ];
}
