/**
 * The equality gate's recorder (B91): resolves one source (`platform`, `furnidraw`, or a fixture business) and prints
 * what it resolves to and what it creates, as JSON. `resolved-catalogs.test.ts` runs it once per source in its own
 * child process, so no source's resolving reaches another's:
 *
 *   node --import tsx tests/helpers/resolved-catalog-record.ts <source>
 *
 * What it records must not move while profiles are rewritten complete: every collection's known items, offered, retired
 * and slot defaults; every parameter's limit and the value a new piece of each kind starts at; features through
 * `featureOn`; methods offered and their defaults; the studio as the app reads it; and every creation path's stamped piece,
 * as leaf values.
 */
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { catalogFromSource, type CatalogSource } from '../../src/setup/domain/catalog-source';
import { studioContext, type StudioContext } from '../../src/catalogue/domain/studio-context';
import { registryProfile } from '../../src/setup/domain/registry-profile';
import { COLLECTIONS } from '../../src/setup/domain/collections';
import { PUBLIC_BUSINESS } from '../../src/setup/domain/platform-catalog';
import { kitchenUnitStart, stampNewPiece } from '../../src/furniture/domain/catalog/stamp';
import { METHODS } from '../../src/furniture/domain/construction/methods';
import { withEachMethod } from '../../src/furniture/domain/construction/piece-methods';
import type { Parameter } from '../../src/furniture/domain/construction/parameter-registry';
import { featureOn } from '../../src/setup/domain/features/feature-on';
import { FEATURES } from '../../src/setup/domain/features/feature-registry';
import { FURNITURE, type FurnitureModule } from '../../src/furniture/domain/furniture';
import { PIECE_PRESET_IDS } from '../../src/furniture/domain/piece-presets';
import { DEFAULT_LENGTH_UNIT } from '../../src/basics/domain/geometry/length-units';
import { createKitchenDesign, KITCHEN_PRESETS } from '../../src/furniture/domain/kitchen/kitchen-design';
import { STARTING_KITCHEN_SLOT, startingKitchenPreset } from '../../src/furniture/domain/kitchen/kitchen-collections';
import { BUSINESS_ASSETS_PREFIX } from '../../src/setup/infrastructure/business/file-business-directory';
import { parseBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { loadValidatedBusiness, type SourceDirectoryFile } from '../../scripts/business-directory';
import { siteEntry } from '../../scripts/lib/site-entry';
import { withStamp } from './platform-catalog';

export const GATE_SOURCES = ['platform', 'furnidraw', 'joinery', 'kitchen-studio', 'minimal'] as const;
export type GateSource = typeof GATE_SOURCES[number];

const FIXTURE_DIR = resolve(import.meta.dirname, '../fixtures/businesses');

/** What each source installs, as the build and the page install it. */
export async function gateSource(name: GateSource): Promise<CatalogSource> {
  if (name === 'platform') return { business: PUBLIC_BUSINESS, profile: registryProfile() };
  if (name === 'furnidraw') return (await siteEntry()).source;
  const indexPath = resolve(FIXTURE_DIR, 'directory.json');
  const index = JSON.parse(readFileSync(indexPath, 'utf8')) as SourceDirectoryFile;
  const record = index.businesses.find(entry => entry.id === name)!;
  const { record: built, rawProfile } = await loadValidatedBusiness(FIXTURE_DIR, indexPath, record);
  return { business: built.id, profile: parseBusinessProfile(JSON.parse(rawProfile)), agreement: built.agreement, assets: BUSINESS_ASSETS_PREFIX };
}

/** Every leaf of a value by its path (`a.b[0]`): a piece compared value by value, so a difference names its field. */
export function leaves(value: unknown, at = '', into: Record<string, unknown> = {}): Record<string, unknown> {
  if (Array.isArray(value)) {
    if (value.length === 0) into[at] = [];
    value.forEach((item, i) => leaves(item, `${at}[${i}]`, into));
  } else if (value && typeof value === 'object') {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined);
    if (entries.length === 0) into[at] = {};
    for (const [key, inner] of entries) leaves(inner, at ? `${at}.${key}` : key, into);
  } else if (value !== undefined) into[at] = value;
  return into;
}

/** The value a new piece of `module` reads for `parameter` when its business states nothing: the first of its new pieces
 * (with any of its methods) the parameter applies to. */
function registryStart(parameter: Parameter, module: FurnitureModule, known: StudioContext): number | undefined {
  const piece = module.newDesigns(known).flatMap(design => withEachMethod(design, METHODS)).find(design => parameter.appliesTo(design, known));
  return piece === undefined ? undefined : parameter.saved(piece, known) ?? parameter.fallback(piece, known);
}

export async function recordSource(name: GateSource) {
  const catalog = catalogFromSource(await gateSource(name));
  const port = studioContext(catalog), known = studioContext(catalog);
  const kinds = FURNITURE.map(module => module.key);

  const collections = Object.fromEntries(COLLECTIONS.map(({ key, slots }) => {
    const resolved = catalog.collections.get(key);
    // The kitchen's starting preset is recorded once, as `kitchenStart` (a code constant before B91 made it a slot).
    const defaults = Object.fromEntries(slots.filter(slot => !(key === 'kitchen-presets' && slot.key === STARTING_KITCHEN_SLOT)).map(slot => [slot.key,
      Object.fromEntries(kinds.flatMap(kind => {
        const id = slot.kinds(kind) ? resolved.defaultFor(slot.key, kind) : undefined;
        return id === undefined ? [] : [[kind, id]];
      }))]));
    return [key, {
      known: resolved.known.map(entry => `${entry.id} | ${entry.label} | ${entry.layer}`),
      offered: resolved.offered.map(entry => entry.id),
      retired: resolved.retired.map(entry => entry.id),
      defaults,
    }];
  }));

  const parameters = Object.fromEntries(catalog.parameters.list.map(({ key, parameter, limit, defaultFor }) => [key, {
    limit,
    starts: Object.fromEntries(FURNITURE.flatMap(module => {
      const value = defaultFor(module.key) ?? registryStart(parameter, module, known);
      return value === undefined ? [] : [[module.key, value]];
    })),
  }]));

  const features = Object.fromEntries(FEATURES.map(({ key }) => [key, {
    clients: featureOn(catalog, key, 'clients'), staff: featureOn(catalog, key, 'staff'),
  }]));

  const methods = Object.fromEntries(METHODS.families.map(family => [family.key, {
    offered: catalog.methods.offered(family.key).map(method => method.key),
    defaults: Object.fromEntries(kinds.flatMap(kind => {
      const method = catalog.methods.defaultFor(family.key, kind);
      return method === undefined ? [] : [[kind, method]];
    })),
  }]));

  const { studio } = catalog;
  const shownStudio = studio === undefined ? null : {
    ...studio, accent: studio.accent ?? null, lengthUnit: studio.lengthUnit ?? DEFAULT_LENGTH_UNIT, startingRoom: studio.startingRoom ?? null,
  };

  const pieces: Record<string, unknown> = {};
  for (const module of FURNITURE) {
    module.newDesigns(known).forEach((design, i) => {
      const { design: stamped, skipped } = stampNewPiece(withStamp(known, port.stamp), design);
      pieces[`new:${module.key}:${i}`] = leaves({ design: stamped, skipped });
    });
  }
  for (const preset of KITCHEN_PRESETS) {
    const start = kitchenUnitStart(withStamp(known, port.stamp), preset);
    const { design, skipped } = stampNewPiece(withStamp(known, port.stamp), createKitchenDesign(known, preset.unit, preset.key), start.own);
    pieces[`kitchen:${preset.key}`] = leaves({ elevation: start.elevation, design, skipped });
  }
  for (const id of PIECE_PRESET_IDS) pieces[`piece:${id}`] = leaves(createEditorState(port, id));

  return { studio: shownStudio, kitchenStart: startingKitchenPreset(port), collections, parameters, features, methods, pieces };
}

if (process.argv[1] && import.meta.filename === resolve(process.argv[1])) {
  const name = process.argv[2] as GateSource;
  if (!GATE_SOURCES.includes(name)) throw new Error(`Unknown source ${name}: one of ${GATE_SOURCES.join(', ')}`);
  process.stdout.write(JSON.stringify(await recordSource(name)));
}
