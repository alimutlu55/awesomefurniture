import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createAgentApi, registerWebMcpTools } from '../../src/app/agent-api';
import { FURNITURE } from '../../src/domain/furniture/furniture';
import { PIECE_PRESET_IDS } from '../../src/domain/furniture/piece-presets';
import { starterDesignFromUrl, starterDesignHref, STARTER_WARDROBE_SHAPES, STARTER_WARDROBE_WIDTH } from '../../src/domain/project/starter-design';
import {
  contextualActions, furnitureMoreFor, installationMoreActions, itemMoreActions,
  leafCountActions, makeViewActions, roomPieceMoreActions, studioMoreActions, wallMoreActions,
} from '../../src/domain/wardrobe/contextual-actions.js';

const publicSurfaces = JSON.parse(readFileSync('tests/fixtures/public-surfaces.json', 'utf8'));

test('public catalog surfaces match the recorded public-surfaces fixture', () => {
  for (const [selection, expected] of Object.entries(publicSurfaces.contextual) as [string, { wide: unknown; compact: unknown }][]) {
    assert.deepEqual(contextualActions(selection, undefined, false), expected.wide, `${selection} wide`);
    assert.deepEqual(contextualActions(selection, undefined, true), expected.compact, `${selection} compact`);
  }

  for (const entry of publicSurfaces.roomPieces) {
    assert.deepEqual(contextualActions(entry.selection, entry.capabilities, false), entry.wide, `${entry.selection} ${entry.label} wide`);
    assert.deepEqual(contextualActions(entry.selection, entry.capabilities, true), entry.compact, `${entry.selection} ${entry.label} compact`);
    assert.deepEqual(roomPieceMoreActions(entry.capabilities), entry.more, `${entry.selection} ${entry.label} more`);
  }

  for (const module of FURNITURE) {
    assert.deepEqual(furnitureMoreFor(module.key, false), publicSurfaces.furnitureMore[module.key].wide, `${module.key} more wide`);
    assert.deepEqual(furnitureMoreFor(module.key, true), publicSurfaces.furnitureMore[module.key].compact, `${module.key} more compact`);
  }

  assert.deepEqual({
    wallMore: wallMoreActions,
    installationMore: installationMoreActions,
    itemMore: itemMoreActions,
    studioMore: studioMoreActions,
    makeView: makeViewActions,
    leafCount: leafCountActions,
  }, publicSurfaces.menus);

  const tools: string[] = [];
  const api = createAgentApi(() => null, { href: 'https://example.test/' });
  assert.equal(registerWebMcpTools(api, { modelContext: { registerTool: (tool: { name: string }) => tools.push(tool.name) } }, {}), true);
  assert.deepEqual(tools, publicSurfaces.agentTools);

  const starterSpecs = [
    ...STARTER_WARDROBE_SHAPES.map(shape => ({ kind: 'wardrobe' as const, width: STARTER_WARDROBE_WIDTH.initial, shape })),
    { kind: 'kitchen' as const },
    ...PIECE_PRESET_IDS.map(preset => ({ kind: 'piece' as const, preset })),
  ];
  assert.deepEqual(starterSpecs.map(spec => {
    const href = starterDesignHref('en', spec);
    return { href, parsed: starterDesignFromUrl(new URL(href, 'https://example.test')) };
  }), publicSurfaces.starterLinks);
});
