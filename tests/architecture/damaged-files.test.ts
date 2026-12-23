import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { PLATFORM_OFFER } from './platform-offer';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ZodError } from 'zod';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';

/**
 * A saved file with one value gone or wrong, whichever it is, opens or is refused with what is wrong with it. An error of
 * the code itself tells the person nothing, so it is never the answer.
 */
const { parseProject } = createProjectCodec({ studioCtx: PLATFORM_STUDIO });

// A saved file is plain JSON; the test damages it by path.
type Saved = Record<string, any>;
type Path = readonly (string | number)[];

/** A room with a sloped ceiling, a door, a basin and a bed, and in it a wardrobe with a shaped top, a divider and doors. */
function saved(): Saved {
  const built = buildFromSpec({ specVersion: 1,
    room: { width: 420, depth: 380, height: 250, openings: [{ kind: 'door', wall: 3, width: 90, from: 40 }], fixtures: [{ kind: 'basin', wall: 2, at: 60 }], furnishings: [{ kind: 'bed', wall: 4 }] },
    ceilings: [{ wall: 3, shape: 'slope' }],
    wardrobes: [{ against: 1, width: 240, height: 240, depth: 60, shape: 'sloped', doors: 'hinged', steps: [{ do: 'bays', count: 2 }, { do: 'place-fitting', bay: 1, kind: 'short', from: 0, height: 90 }] }],
  } as never, 'project', { offer: PLATFORM_OFFER });
  assert.ok(built.ok, JSON.stringify(built));
  return JSON.parse(JSON.stringify(built.project)) as Saved;
}
/** The same as the reverted fixtures build saved it: its basin in the older form, on an enclosure. */
function retired(): Saved {
  const document = saved(), wall = document.studio.walls[1].id;
  return { ...document, schemaVersion: 3, studio: { ...document.studio,
    enclosures: [{ id: 'e1', anchor: { kind: 'wall', wall, offset: 60, y: 0 }, w: 90, h: 120, d: 20 }],
    fixtures: [{ id: 'f1', kind: 'basin', variant: 'wall-hung', anchor: { kind: 'enclosure', enclosure: 'e1', offset: 0, y: 40 }, w: 50, h: 40, d: 40 }] } };
}

/** Every place in a file, from the whole of it down. */
const places = (value: unknown, at: Path = []): Path[] => [at, ...value !== null && typeof value === 'object'
  ? Object.keys(value).flatMap(key => places((value as Saved)[key], [...at, Array.isArray(value) ? Number(key) : key])) : []];
const GONE = Symbol('gone'), WRONG = [GONE, null, 'x', 7, -1, true, {}, [], [null], [{}]];
/** The file with one value in place of another, or without it. */
function damaged(file: Saved, at: Path, wrong: unknown): unknown {
  const whole = { file: structuredClone(file) } as Saved, path = ['file', ...at], last = path.pop()!;
  const holder = path.reduce<Saved>((value, key) => value[key], whole);
  if (wrong !== GONE) holder[last] = wrong;
  else if (Array.isArray(holder)) holder.splice(Number(last), 1);
  else delete holder[last];
  return whole.file;
}

for (const [name, file] of [['a design', saved()], ['a design of the reverted fixtures build', retired()]] as const) {
  test(`${name} with any one value wrong opens or is refused with the reason`, () => {
    assert.doesNotThrow(() => parseProject(structuredClone(file)), 'it opens as it was saved');
    const broken = new Set<string>();
    for (const at of places(file)) for (const wrong of WRONG) {
      try { parseProject(damaged(file, at, wrong)); }
      catch (error) { if (!(error instanceof ZodError)) broken.add(`${at.join('.')} = ${wrong === GONE ? 'gone' : JSON.stringify(wrong)}: ${String(error)}`); }
    }
    assert.deepEqual([...broken], []);
  });
}
