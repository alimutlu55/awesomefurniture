import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { z } from 'zod';
import { createAgentApi, registerWebMcpTools } from '../../src/assistants/app/agent-api';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { featuresPort } from '../../src/setup/domain/features/feature-on';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { createDesignSpecSchema } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const platformFeatures = featuresPort(platformCatalog(), 'clients');

/** B70 on joinery's page: the agent API's schema and its WebMCP tools name the business's items (its own hinge), the
 * platform's do not. */
const OWN_HINGE = 'b:joinery:blum-110';
const text = readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8');
const testCatalog = catalogFromSource({ business: 'joinery', profile: deserializeBusinessProfile(text), assets: '/businesses/joinery/' });
const api = createAgentApi(studioContext(testCatalog), () => null, { href: 'https://joinery.test/editor.html' }, () => {}, () => platformFeatures);
const toolSchemas = () => {
  const tools: { name: string; inputSchema: object }[] = [];
  registerWebMcpTools(api, { modelContext: { registerTool: (tool: { name: string; inputSchema: object }) => tools.push(tool) } }, {}, platformFeatures);
  return new Map(tools.map(tool => [tool.name, JSON.stringify(tool.inputSchema)]));
};

// The public app's schema, from its items.
const platformSchema = JSON.stringify(z.toJSONSchema(createDesignSpecSchema(platformStudio())));

test('the platform\'s schema names no own hinge', () => {
  assert.ok(!platformSchema.includes(OWN_HINGE));
});

test("on joinery's page the agent API's schema names its own hinge", () => {
  const schema = JSON.stringify(api.schema());
  assert.ok(schema.includes(OWN_HINGE));
  assert.notEqual(schema, platformSchema);
});

test("on joinery's page the WebMCP tools that take a spec are given the business's schema", () => {
  const tools = toolSchemas(), schema = JSON.stringify(api.schema());
  for (const name of ['check_design', 'build_design', 'design_link']) {
    assert.equal(tools.get(name), schema, name);
    assert.ok(tools.get(name)!.includes(OWN_HINGE), name);
  }
});
