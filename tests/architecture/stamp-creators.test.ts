import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

type Creation = 'stamps' | 'copy' | 'check only';
const sites: Record<string, Creation> = {
  'furniture/application/projects/editor-state.ts:const piece = preset === undefined ? undefined : createPresetDesign(studioCtx, preset);': 'stamps',
  'furniture/application/projects/editor-state.ts:const fresh = { ...piece ?? createInitialDesign(), materials: defaultMaterials() };': 'stamps',
  'furniture/application/projects/editor-state.ts:const defaults = design ? { ...design, ...initialSelection } : initialDesign(preset);': 'stamps',
  // The spare shown with no piece: a detached empty design that no command saves.
  'layout/application/commands/scene-commands.ts:const active = (): EditorCabinet => { if (!getScene().wardrobes.length) return spare ??= emptyCabinet(createEditorState(studioCtx));': 'check only',
  'editing/application/projects/editor-model.ts:if (!scene.wardrobes.length) return spare ??= emptyCabinet(createEditorState(studioCtx));': 'check only',
  "ideas/application/projects/build-starter-design.ts:const scene: EditorScene = { wardrobes: [{ id: 1, name: `${preset?.name ?? 'Wardrobe'} 1`, x: 0, y: 0, z: 0, angle: 0, state: createEditorState(studioCtx, preset?.id) }],": 'stamps',
  // The construction a reset piece is laid out on: a new one's, before its preset's layout.
  'furniture/application/projects/editor-state.ts:const base = state.construction === defaults.construction ? { ...state, construction: initialDesign(preset, true).construction } : state;': 'stamps',
  // The layout Sketch's catalogue draws for a storage piece; the piece itself is made by addCabinet.
  'furniture/application/projects/editor-state.ts:const base = { ...createEditorState(studioCtx, preset.id, true), ...size };': 'check only',
  'layout/application/commands/scene-commands.ts:export function createSceneCommands(getScene: () => EditorScene, { studioCtx, initialDesign = (preset, empty, asked) => createEditorState(studioCtx, preset, empty, asked), checkpoint = () => { },': 'stamps',
  'layout/application/commands/cabinet-piece-commands.ts:const state = copy ? structuredClone(original.state) : initialDesign(size.preset, size.empty, size);': 'stamps',
  'layout/application/commands/kitchen-commands.ts:const design = endPanelDesign(studioCtx, anchor.state, side, width);': 'copy',
  'layout/application/commands/kitchen-commands.ts:: stampNewPiece(studioCtx, createKitchenDesign(studioCtx, preset.unit, preset.key), kitchenUnitStart(studioCtx, preset).own).design.w;': 'stamps',
  'layout/application/commands/kitchen-commands.ts:const raw = createKitchenDesign(studioCtx, preset.unit, preset.key, empty);': 'stamps',
  'layout/application/commands/kitchen-commands.ts:const state = { ...createKitchenFiller(studioCtx, neighbour.state), ...(fresh.state.unitType ? { unitType: fresh.state.unitType } : {}), ...unselected };': 'copy',
  'layout/application/commands/kitchen-commands.ts:? createKitchenFiller(studioCtx, end.state, coverW)': 'copy',
  'layout/application/commands/kitchen-commands.ts:: createKitchenCover(studioCtx, end.state, coverW);': 'copy',
  'layout/application/commands/kitchen-commands.ts:const id = getScene().nextWardrobeId, state = copyOf(original);': 'copy',
  'layout/application/commands/kitchen-commands.ts:const id = scene.nextWardrobeId + copies.length, state = copyOf(original);': 'copy',
  'layout/application/commands/kitchen-commands.ts:const id = scene.nextWardrobeId, state = copyOf(original);': 'copy',
  'spec/application/build-from-spec.ts:const narrowed = narrowSizes(offer.studioCtx, createEditorState(offer.studioCtx), { w: width, h: height, d: depth });': 'check only',
  'spec/application/build-from-spec.ts:const wardrobeModule = furnitureModule(createEditorState(offer.studioCtx));': 'check only',
  // A storage piece's own size limits, read from the piece its preset starts as; the piece itself is made by addCabinet.
  'spec/application/spec-piece-checks.ts:const fresh = preset ? createEditorState(offer.studioCtx, preset.id) : undefined, own = fresh && furnitureModule(fresh).sizes(offer.studioCtx, fresh);': 'check only',
  // A wardrobe or storage piece that was not added, measured to say what stands in its way.
  'spec/application/spec-piece-checks.ts:const there = whyNotAdded(build, { ...w, against: w.against, width: w.width ?? fresh?.w ?? dimensions.width[0]! }, why, { cabinet, state: fresh ?? createEditorState(offer.studioCtx) });': 'check only',
  // A furniture set's pieces measured as each would start (stamped as the add command stamps it), to lay the set out
  // before anything is built; the pieces themselves are made by addCabinet and addKitchenUnit.
  'spec/application/build-spec-sets.ts:return stampNewPiece(studioCtx, createKitchenDesign(studioCtx, preset.unit, preset.key), kitchenUnitStart(studioCtx, preset).own).design;': 'check only',
  'spec/application/build-spec-sets.ts:return offer.offersPreset(piece.storage.piece) ? withStrip(createEditorState(studioCtx, piece.storage.piece)) : `There is no storage piece "${piece.storage.piece}" here.`;': 'check only',
  "spec/application/build-spec-sets.ts:return offer.offersKind('wardrobe') ? withStrip(createEditorState(studioCtx)) : 'Wardrobes are not offered here.';": 'check only',
  // The catalog's storage pieces, each with the size limits of the piece its preset starts as; nothing is added.
  'assistants/app/agent-catalog-topics.ts:const design = createEditorState(studioContext(catalog), preset), known = studioContext(catalog), range = furnitureModule(design).sizes(known, design);': 'check only',
  'assistants/app/agent-catalog-topics.ts:const range = (preset?: string) => { const design = { ...createEditorState(studioCtx, preset), h: 0 }; return furnitureModule(design).sizes(studioCtx, design); };': 'check only',
  "assistants/app/agent-design.ts:const reveals = limitValues(studioCtx.limits.limitFor(studioCtx, 'frontReveal', FURNITURE[0]!.newDesign(studioCtx)));": 'check only',
  'ideas/application/commands/sketch-commands.ts:if (preset !== undefined) return createEditorState(studioCtx, preset);': 'check only',
  'ideas/application/commands/sketch-commands.ts:return stampNewPiece(studioCtx, createInitialDesign()).design;': 'check only',
};

const primitives = ['createEditorState', 'createKitchenDesign', 'createKitchenFiller', 'createKitchenCover', 'createInitialDesign', 'createPresetDesign', 'newDesign',
  'initialDesign', 'endPanelDesign', 'copyOf'];

function calls(path: string, text: string): string[] {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const names = new Set(primitives);
  for (const statement of file.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const bindings = statement.importClause?.namedBindings;
    if (bindings && ts.isNamedImports(bindings)) {
      for (const { propertyName, name } of bindings.elements) {
        if (propertyName && names.has(propertyName.text)) names.add(name.text);
      }
    }
  }

  const lines = text.split('\n'), found: string[] = [];
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node)) {
      const target = ts.isPropertyAccessExpression(node.expression) ? node.expression.name : node.expression;
      if (ts.isIdentifier(target) && names.has(target.text)) {
        const { line } = file.getLineAndCharacterOfPosition(node.getStart(file));
        found.push(`${path}:${lines[line]!.trim()}`);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return found;
}

function classify(found: readonly string[]): void {
  const unclassified = found.filter(site => !Object.hasOwn(sites, site));
  assert.deepEqual(unclassified, [], 'Unclassified creation call');
  assert.equal(new Set(found).size, found.length, 'Distinguish multiple creation calls on the same line');
}

test('every application, presentation and app creation call is classified', () => {
  const src = fileURLToPath(new URL('../../src/', import.meta.url));
  const found = ['application', 'presentation', 'app'].flatMap(dir =>
    readdirSync(join(src, dir), { recursive: true, encoding: 'utf8' })
      .filter(path => /\.(?:[cm]?[jt]sx?)$/.test(path))
      .flatMap(file => {
        const path = join(dir, file);
        return calls(path, readFileSync(join(src, path), 'utf8'));
      }));
  classify(found);
  assert.deepEqual(found.sort(), Object.keys(sites).sort(), 'Remove stale classifications');
});

test('a new unclassified call fails, including an aliased import', () => {
  const found = calls('application/example.ts', "import { createKitchenDesign as create } from './kitchen';\ncreate('base');");
  assert.throws(() => classify(found), /Unclassified creation call/);
});
