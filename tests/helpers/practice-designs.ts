/**
 * The designs the agents' text and the practice rules are held to (tests/fixtures/practice): three an agent made on
 * 2026-12-21 and got wrong, replayed call by call, and a U kitchen designed well for the same request as the bad one.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { handleAgentMcp } from '../../src/assistants/app/agent-mcp';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { drawingInputOf } from '../../src/layout/application/scene-input';
import { memoryDesignStores } from '../../src/spec/application/agent-design-store';
import type { ProjectDocument } from '../../src/design/domain/project/project';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { FURNIDRAW_BUSINESS } from '../architecture/furnidraw-business';
import { PLATFORM_STUDIO } from './platform-catalog';

export type PracticeDesign = 'l-kitchen' | 'u-kitchen' | 'bedroom-wall' | 'good-u-kitchen';
export const PRACTICE_DESIGNS: readonly PracticeDesign[] = ['l-kitchen', 'u-kitchen', 'bedroom-wall', 'good-u-kitchen'];
export const practiceFixture = (name: PracticeDesign) => JSON.parse(readFileSync(join(import.meta.dirname, '../fixtures/practice', name + '.json'), 'utf8'));

/** An agent at work on its own server: its tool calls, and the design as it is kept. `open` puts a design there. */
export function practiceAgent() {
  const stores = memoryDesignStores();
  let kept: ProjectDocument | null = null;
  const store = (studio: Parameters<typeof stores>[0]) => {
    const at = stores(studio), keep = <T extends { document: ProjectDocument }>(k: T) => { kept = k.document; return k; };
    return { ...at, create: async (d: ProjectDocument) => keep(await at.create(d)), save: async (d: ProjectDocument, r: number) => keep(await at.save(d, r)) };
  };
  const answer = async (name: string, args: unknown) => {
    const response = await handleAgentMcp(new Request('http://127.0.0.1/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }), {}, { business: FURNIDRAW_BUSINESS, designs: store, allowTest: true } as never);
    return (await response.json() as { result: { structuredContent: any; content: { text: string }[] } }).result;
  };
  const call = async (name: string, args: unknown) => (await answer(name, args)).structuredContent;
  /** A design a person has, its wardrobes planned by Auto design (their link says `for`): an agent works on it, and cannot ask for one. */
  const planned = (spec: object) => call('start_design', { from: 'https://example.test/editor#spec=' + encodeURIComponent(JSON.stringify(spec)) });
  /** A design started from its spec, whether an agent wrote it or a person had it planned. */
  const start = (spec: { readonly wardrobes?: readonly object[]; readonly [field: string]: unknown }) => spec.wardrobes?.some(w => 'for' in w) ? planned(spec) : call('start_design', { spec });
  return { call, start, planned, text: async (name: string, args: unknown) => (await answer(name, args)).content[0]!.text, document: () => kept!, open: (document: ProjectDocument) => store(PLATFORM_STUDIO as never).create(structuredClone(document)) };
}

const sceneOf = (document: ProjectDocument) => createEditorMapper({ studioCtx: PLATFORM_STUDIO }).projectToScene(document)!;
const made = new Map<PracticeDesign, Promise<ProjectDocument>>();
async function make(name: PracticeDesign): Promise<ProjectDocument> {
  const saved = practiceFixture(name);
  if (name === 'good-u-kitchen') return createProjectCodec({ studioCtx: PLATFORM_STUDIO }).deserializeProject(JSON.stringify(saved));
  const agent = practiceAgent();
  // The bedroom was planned by Auto design, as an agent could then: it is a person's design now, and its changes are the agent's.
  // (Its call to hang hinged doors on the 265 cm tall piece 2 is left out: a door that tall is refused now, and it made them sliding next.)
  let design = await (saved.start.spec ? agent.start(saved.start.spec) : agent.call('start_design', saved.start));
  for (const step of saved.applies) design = await agent.call('apply', { ...step, design: design.design, revision: design.revision });
  return agent.document();
}
/** The design as it is saved. */
export function practiceDocument(name: PracticeDesign): Promise<ProjectDocument> {
  if (!made.has(name)) made.set(name, make(name));
  return made.get(name)!;
}
/** A saved design: its scene as the editor opens it and the input the drawings, the engine and the practice reading take. */
export async function practiceDesign(name: PracticeDesign) {
  const scene = sceneOf(structuredClone(await practiceDocument(name)));
  return { scene, input: drawingInputOf(scene) };
}
