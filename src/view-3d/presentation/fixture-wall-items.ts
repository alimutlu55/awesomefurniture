import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { StudioFixture } from '../../design/domain/studio/studio';
import { fixtureType } from '../../design/domain/studio/fixtures/fixture-kinds';
import type { FixtureMaterials, Part } from './fixture-toilet';

/** What hangs on the wall clear of the floor: a mirror and a row of coat hooks. Each in the fixture's frame: x across its
 * middle, y up from the floor, z out from the wall. Centimetres. */
const box = (w: number, h: number, d: number, at: readonly [number, number, number], material: Part['material'], round = .3): Part =>
  ({ geometry: new RoundedBoxGeometry(w, h, d, 2, Math.min(round, w / 2 - .01, h / 2 - .01, d / 2 - .01)), material, at });
const span = (f: StudioFixture) => fixtureType(f.kind, f.type)?.extent(f) ?? { bottom: f.height - 10, top: f.height };

/** The glass in a thin frame of the chosen metal, standing off the wall on its clips. */
export function mirrorParts(f: StudioFixture, m: FixtureMaterials): Part[] {
  const { bottom, top } = span(f), h = top - bottom, frame = Math.min(1.6, f.width / 10), d = f.depth;
  return [
    box(f.width - 2 * frame, h - 2 * frame, Math.max(.4, d * .4), [0, bottom + h / 2, d * .5], m.mirror ?? m.metal, .1),
    ...[-1, 1].map(s => box(frame, h, d, [s * (f.width / 2 - frame / 2), bottom + h / 2, d / 2], m.metal, .3)),
    ...[-1, 1].map(s => box(f.width, frame, d, [0, s < 0 ? bottom + frame / 2 : top - frame / 2, d / 2], m.metal, .3)),
  ];
}

/** A board on the wall with hooks along it, about 20 cm apart. */
export function coatHookParts(f: StudioFixture, m: FixtureMaterials): Part[] {
  const { bottom, top } = span(f), h = top - bottom, board = 2, n = Math.max(1, Math.round(f.width / 20));
  return [
    box(f.width, h, board, [0, bottom + h / 2, board / 2], m.front, .4),
    ...Array.from({ length: n }, (_, i) => -f.width / 2 + f.width * (i + .5) / n).flatMap(x => [
      box(1.4, 1.4, f.depth - board - 1.4, [x, bottom + h * .55, board + (f.depth - board - 1.4) / 2], m.metal, .5),
      box(1.4, 3.2, 1.4, [x, bottom + h * .55 + 1, f.depth - .7], m.metal, .5),
    ]),
  ];
}
