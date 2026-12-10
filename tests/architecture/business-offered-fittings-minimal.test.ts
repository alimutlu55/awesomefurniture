import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createEditorState } from '../../src/application/projects/editor-state';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { activeCatalog, installCatalog } from '../../src/domain/catalog/active-catalog';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { furnitureOffer } from '../../src/domain/furniture/furniture-offer';
import { PIECE_PRESETS } from '../../src/domain/furniture/piece-presets';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { generateDesignedLayouts } from '../../src/domain/planner/wardrobe-composer';
import { createPresetDesign } from '../../src/domain/wardrobe/default-design';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';

/** B23 with minimal installed: it offers eight wardrobe fittings, so Add item, a fitting's type menu, the add command and
 * Auto design keep to them, and a saved design holding another still opens and edits (own file: it installs a catalog
 * for the whole process). */
const text = readFileSync(new URL('../fixtures/businesses/minimal.json', import.meta.url), 'utf8');
installCatalog({ business: 'minimal', profile: deserializeBusinessProfile(text) });
const offer = furnitureOffer(catalogPort(activeCatalog()));
const options = { fittings: offer.fittingLimit };
const LEFT_OUT = ['pants', 'basket', 'lift'];

const wardrobe = (w: number): EditorState => {
  const state = createEditorState();
  state.w = w;
  state.n = Math.max(1, Math.min(state.n, createWardrobeGeometry(() => state).maxN()));
  return state;
};
const kindsIn = (proposals: readonly { sections: readonly { items: readonly { k: string }[] }[] }[]) =>
  new Set(proposals.flatMap(p => p.sections.flatMap(s => s.items.map(it => it.k))));

test('minimal · Auto design plans 60–300 cm wardrobes and every storage piece, with none of the fittings it leaves out', () => {
  const pieces = [
    ...[60, 100, 200, 300].map(w => ({ what: `${w} cm wardrobe`, state: wardrobe(w) })),
    ...PIECE_PRESETS.map(preset => ({ what: preset.id, state: { ...createEditorState(), ...createPresetDesign(preset.id) } as EditorState })),
  ];
  for (const { what, state } of pieces) {
    const cfg = createWardrobeGeometry(() => state, undefined, options).plannerConfig();
    assert.deepEqual(cfg.fittings, offer.fittingLimit, what);
    const proposals = generateDesignedLayouts(cfg), kinds = kindsIn(proposals);
    assert.ok(proposals.length >= 1, `${what}: no proposal`);
    for (const kind of LEFT_OUT) assert.ok(!kinds.has(kind), `${what} holds ${kind}`);
  }
});

test('minimal · bay autofill on a 200 cm wardrobe places none of them either', () => {
  const state = wardrobe(200);
  state.n = 2;
  state.profile.needs = { ...state.profile.needs, pants: 12 } as never;
  const commands = createDesignCommands(() => state, {}, options);
  for (let i = 0; i < state.n; i++) commands.autofill(i);
  const kinds = new Set<string>(state.secs.flat().map(it => it.k));
  assert.ok(kinds.size > 0, 'autofill placed something');
  for (const kind of LEFT_OUT) assert.ok(!kinds.has(kind), `autofill placed ${kind}`);
});
