import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { z } from 'zod';
import { createAgentApi, registerWebMcpTools } from '../../src/app/agent-api';
import { installCatalog } from '../../src/domain/catalog/active-catalog';
import { platformKnownItems } from '../../src/domain/catalog/known-items';
import { featuresPort } from '../../src/domain/features/feature-on';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { designSpecSchemaFor } from '../../src/infrastructure/serialization/design-spec-codec';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platformFeatures = featuresPort(platformCatalog(), 'clients');

/** B70 with joinery installed: the agent API's schema and its WebMCP tools name the business's items (its own hinge),
 * the platform's do not (own file: it installs a catalog for the whole process). */
const OWN_HINGE = 'b:joinery:blum-110';
const api = createAgentApi(() => null, { href: 'https://joinery.test/editor.html' }, () => {}, () => platformFeatures);
const toolSchemas = () => {
  const tools: { name: string; inputSchema: object }[] = [];
  registerWebMcpTools(api, { modelContext: { registerTool: (tool: { name: string; inputSchema: object }) => tools.push(tool) } }, {}, platformFeatures);
  return new Map(tools.map(tool => [tool.name, JSON.stringify(tool.inputSchema)]));
};

// The public app's schema, from its items (B87: before an install the agent API has no catalog to read).
const platformSchema = JSON.stringify(z.toJSONSchema(designSpecSchemaFor(platformKnownItems())));
const beforeInstall = (() => { try { return JSON.stringify(api.schema()); } catch (error) { return (error as Error).message; } })();

const text = readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8');
installCatalog({ business: 'joinery', profile: deserializeBusinessProfile(text), assets: '/businesses/joinery/' });

test('with nothing installed the agent API has no schema; the platform\'s names no own hinge', () => {
  assert.equal(beforeInstall, 'No studio catalog is installed.');
  assert.ok(!platformSchema.includes(OWN_HINGE));
});

test('with joinery installed the agent API\'s schema names its own hinge', () => {
  const schema = JSON.stringify(api.schema());
  assert.ok(schema.includes(OWN_HINGE));
  assert.notEqual(schema, platformSchema);
});

test('with joinery installed the WebMCP tools that take a spec are given the business\'s schema', () => {
  const tools = toolSchemas(), schema = JSON.stringify(api.schema());
  for (const name of ['check_design', 'build_design', 'design_link']) {
    assert.equal(tools.get(name), schema, name);
    assert.ok(tools.get(name)!.includes(OWN_HINGE), name);
  }
});
