import { FINISH_NAMES, TAPS, finish, fixtureKind, fixtureType, type FinishGroup } from '../../../design/domain/studio/fixtures/fixture-kinds';
import { FURNISHING_FINISH_NAMES, furnishingFinish, furnishingKind, furnishingType, type FurnishingFinishGroup } from '../../../design/domain/studio/furnishings/furnishing-kinds';

export interface FixtureForImage {
  wall: string; kind: string; type: string; offset: number; width: number; depth: number; height: number;
  ceramic?: string | undefined; metal?: string | undefined; front?: string | undefined; tap?: string | undefined;
}
export interface FurnishingForImage {
  kind: string; type: string; x: number; z: number; angle: number; width: number; depth: number; height: number;
  fabric?: string | undefined; wood?: string | undefined;
}

const cm = (n: number) => Math.round(n * 10) / 10;
const label = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Toilets and basins, each named and finished from the fixture registry, never from text the client sent. */
export function fixtureDescriptions(fixtures: readonly FixtureForImage[] = []): string[] {
  return fixtures.flatMap(item => {
    const kind = fixtureKind(item.kind);
    if (!kind) return [];
    const type = fixtureType(item.kind, item.type);
    const finishes = kind.finishes.map((group: FinishGroup) => `${FINISH_NAMES[group].toLowerCase()} ${finish(group, item[group]).name.toLowerCase()}`);
    const tap = kind.tap ? `, tap ${(TAPS.find(t => t.id === item.tap) ?? TAPS[0]).name.toLowerCase()}` : '';
    return [`${kind.name}${type ? ` (${type.name})` : ''} on wall ${label(item.wall)}, centred ${cm(item.offset)}cm from its corner, `
      + `${cm(item.width)}×${cm(item.depth)}cm, ${kind.height.label.toLowerCase()} ${cm(item.height)}cm: ${finishes.join(', ')}${tap}`];
  });
}

/** Beds, rugs and other loose furniture, named and finished from the furnishing registry. */
export function furnishingDescriptions(furnishings: readonly FurnishingForImage[] = []): string[] {
  return furnishings.flatMap(item => {
    const kind = furnishingKind(item.kind);
    if (!kind) return [];
    const type = furnishingType(item.kind, item.type);
    const finishes = kind.finishes.map((group: FurnishingFinishGroup) =>
      `${FURNISHING_FINISH_NAMES[group].toLowerCase()} ${furnishingFinish(group, item[group]).name.toLowerCase()}`);
    return [`${kind.name}${type && type.name !== kind.name ? ` (${type.name})` : ''} ${cm(item.width)}×${cm(item.depth)}×${cm(item.height)}cm (W×D×H) `
      + `at floor position (${cm(item.x)}, ${cm(item.z)})cm, rotation ${cm(item.angle)}°: ${finishes.join(', ')}`];
  });
}
