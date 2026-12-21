import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { furnitureOffer } from '../../src/domain/furniture/furniture-offer';
import { decorCatalog } from '../../src/domain/materials/decor-catalog';
import { isMirror } from '../../src/domain/materials/decor-types';
import { newSketch, type Sketch } from '../../src/domain/sketch/sketch';
import { glassDecor, glassKind, sketchToDesign } from '../../src/domain/sketch/sketch-design';
import { designToSketch } from '../../src/domain/sketch/sketch-read';
import { createLeafPopovers } from '../../src/presentation/editor/leaf-popovers';
import { completeProfile } from '../helpers/complete-profile';

/** B82: a mirror is told from glass by `isMirror` (how it is made), never by its name. A business's own mirror called
 * "Spiegel bronze" and its own glass called "Rauchglas" are offered alone. Its own file: it installs a catalog. */
const glazing = (id: string, name: string, construction: 'glass' | 'mirror') => ({
  id, name, code: id.toUpperCase(), supplier: 'Glaserei', category: 'glass_mirror', construction, zones: ['fronts'], thicknessMm: 6,
  edgeBandMm: 0, edgeBandMatching: 'contrasting', edgeBanding: 'Polished edges', grain: 'none', colour: '#b9a58c', description: name,
});
const testCatalog = catalogFromSource({ business: 'glaserei', profile: completeProfile({ collections: { materials: {
  retired: decorCatalog.filter(d => d.category === 'glass_mirror').map(d => d.id),
  own: [glazing('spiegel', 'Spiegel bronze', 'mirror'), glazing('rauch', 'Rauchglas', 'glass')],
} } }) } as never);
const testKnown = studioContext(testCatalog);
const port = catalogPort(testCatalog), offer = furnitureOffer(port);
const { leafStylePopover } = createLeafPopovers({ studioCtx: port });
const offered = port.offered('materials').map(entry => entry.item);
const MIRROR = 'b:glaserei:spiegel', GLASS = 'b:glaserei:rauch';

test('isMirror reads how a decor is made: the platform mirrors and the own mirror, never a name (the leaf popovers ask it too)', () => {
  for (const d of decorCatalog.filter(d => d.category === 'glass_mirror')) assert.equal(isMirror(d), /mirror/i.test(d.name), d.id);
  const own = (id: string) => offered.find(d => d.id === id)!;
  assert.ok(isMirror(own(MIRROR)) && !/mirror/i.test(own(MIRROR).name));
  assert.ok(!isMirror(own(GLASS)));
});

test('a sketch\'s mirrored door takes the own mirror and reads back as a mirror; a glazed door the own glass', () => {
  assert.equal(glassDecor('mirror', offered), MIRROR);
  assert.equal(glassDecor('glass', offered), GLASS);
  assert.equal(glassKind(testKnown, MIRROR), 'mirror');
  assert.equal(glassKind(testKnown, GLASS), 'glass');
  const s: Sketch = { ...newSketch(100, 220, 60), root: { axis: 'v', at: 50,
    a: { fill: 'shelves', count: 3, front: 'door', hinge: 'left', glass: 'mirror' }, b: { fill: 'shelves', count: 3, front: 'door', hinge: 'right', glass: 'glass' } } };
  const { design } = sketchToDesign(testKnown, s, offer.offersFitting, undefined, offered);
  assert.deepEqual(Object.values(design.fronts?.leaves ?? {}).map(l => l.decor).sort(), [GLASS, MIRROR].sort());
  const read = designToSketch(testKnown, design, offer.offersFitting);
  assert.ok(read.ok, read.ok ? '' : read.message);
  if (!read.ok || !('axis' in read.sketch.root)) return;
  assert.deepEqual([read.sketch.root.a, read.sketch.root.b].map(c => 'glass' in c ? c.glass : undefined), ['mirror', 'glass']);
});

test('the leaf popover shows a door in the own mirror as a mirror door', () => {
  const element = (): Record<string, unknown> => {
    const children = new Map<string, Record<string, unknown>>();
    return { innerHTML: '', className: '', dataset: {}, querySelectorAll: () => [], addEventListener: () => {},
      querySelector: (s: string) => s.includes('reset') ? null : (children.get(s) ?? children.set(s, element()).get(s)) };
  };
  const s: Sketch = { ...newSketch(60, 220, 60), root: { fill: 'shelves', count: 3, front: 'door', hinge: 'left', glass: 'mirror' } };
  const { design } = sketchToDesign(testKnown, s, offer.offersFitting, undefined, offered);
  const key = Object.keys(design.fronts?.leaves ?? {})[0]!;
  const panel = leafStylePopover({ createElement: element } as unknown as Document, design, key, () => true, () => true) as unknown as { innerHTML: string };
  assert.match(panel.innerHTML, /<button type="button" class="on" data-leaf-type="mirror" aria-pressed="true">/);
});
