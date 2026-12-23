const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { PAINT_BRANDS, PAINT_ID, POPULAR_PAINTS, paintsFrom, paintLabel, paintIdTitle, popularPaints, searchPaints } = require('../src/room/domain/paints/paint-catalogue.ts');
const { PAINT_FAMILIES, paintFamily } = require('../src/room/domain/paints/paint-family.ts');
const { paintWalls, wallAppearance } = require('../src/room/domain/studio-paint.ts');
const { studioProblems } = require('../src/layout/domain/studio/studio-validation.ts');
const { createStudio } = require('../src/design/domain/studio/studio-templates.ts');
const { createEditorModel } = require('../src/ideas/application/projects/session-start.ts');
const { createProject } = require('../src/design/domain/project/project.ts');
const { createEditorMapper } = require('../src/saving/application/editor-mapper.ts');
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const { createProjectCodec } = require('../src/saving/infrastructure/serialization/project-codec.ts');
const { studioContext } = require('../src/catalogue/domain/studio-context.ts');
const { platformStudio } = require('../src/setup/domain/platform-catalog.ts');

const { platformCatalog } = require('../src/setup/domain/platform-catalog.ts');
const platform = studioContext(platformCatalog());
// The same files the editor loads (paint-catalogue.ts imports them when the panel opens).
const data = PAINT_BRANDS.map(b => JSON.parse(readFileSync(join(__dirname, `../src/room/domain/paints/data/${b.id}.json`), 'utf8')));
const paints = data.flatMap(paintsFrom), byId = new Map(paints.map(p => [p.id, p]));

test('every maker has its file, and every colour a valid id, a colour and a family', () => {
  // Counts as read from each maker's site on 2026-12-01 (scripts/paints/README.md): a smaller file means a harvest lost colours.
  const least = { flugger: 2300, jotun: 1020, tikkurila: 3200, 'farrow-ball': 300, dulux: 100 };
  for (const file of data) {
    assert.ok(file.rows.length >= least[file.brand], `${file.brand}: ${file.rows.length} colours`);
    for (const [, , , keys] of file.rows) for (const k of keys ? keys.split(',') : []) assert.ok(file.collections[k], `${file.brand}: card ${k} is named`);
  }
  assert.equal(byId.size, paints.length, 'ids are unique');
  const families = new Set(PAINT_FAMILIES.map(f => f.id));
  for (const p of paints) {
    assert.match(p.id, PAINT_ID); assert.match(p.hex, /^#[0-9a-f]{6}$/); assert.ok(families.has(p.family), p.id);
    assert.ok(paintLabel(p).name, `${p.id} has something to show`);
  }
  for (const id of POPULAR_PAINTS) assert.ok(byId.get(id), `popular ${id} is in the catalogue`);
});

test('the colours asked for are there with the makers\' own values', () => {
  const expect = { 'flugger:S1002-Y50R': '#e3ded7', 'flugger:S1002-Y20R': '#e4e1d8', 'flugger:FL0801': '#e9e4db', 'flugger:FL0701': '#ece5d8',
    'flugger:FL0704': '#cfc2b0', 'jotun:12124': '#b07c5a', 'tikkurila:M442': '#465d55', 'farrow-ball:229': '#c7beb3', 'farrow-ball:30': '#3f4d57' };
  for (const [id, hex] of Object.entries(expect)) assert.equal(byId.get(id)?.hex, hex, id);
  assert.deepEqual(paintLabel(byId.get('flugger:FL0801')), { line: 'Flügger FL0801', name: 'Clay 01' });
  assert.deepEqual(paintLabel(byId.get('flugger:S1002-Y50R')), { line: 'Flügger NCS', name: 'S1002-Y50R' });
  assert.deepEqual(paintLabel(byId.get('farrow-ball:229')), { line: 'Farrow & Ball No.229', name: 'Elephant\'s Breath' });
  assert.equal(paintIdTitle('farrow-ball:229'), 'Farrow & Ball No.229');
});

test('families follow the colour: off-whites are whites, greige is beige, a sage is green, the deepest blue is deep', () => {
  for (const [id, family] of [['flugger:S1002-Y50R', 'white'], ['flugger:FL0801', 'white'], ['farrow-ball:229', 'beige'],
    ['flugger:FL8022', 'green'], ['farrow-ball:30', 'dark'], ['tikkurila:M442', 'green'], ['jotun:12124', 'brown']]) {
    assert.equal(byId.get(id).family, family, id);
  }
  assert.equal(paintFamily('#ffffff'), 'white'); assert.equal(paintFamily('#101010'), 'dark');
  for (const f of PAINT_FAMILIES) assert.ok(paints.some(p => p.family === f.id), `${f.title} has colours`);
});

test('search finds a maker\'s code however it is typed, and each word within one field', () => {
  const ids = q => searchPaints(paints, q).map(p => p.id);
  for (const q of ['S1002-Y50R', 's 1002 y50r', 'flugger s1002y50r', 'Flügger S1002-Y50R']) assert.ok(ids(q).includes('flugger:S1002-Y50R'), q);
  assert.deepEqual(ids('clay 01'), ['flugger:FL0801']);
  assert.ok(ids('no.229').includes('farrow-ball:229'));
  assert.ok(ids('elephants breath').includes('farrow-ball:229'));
  assert.ok(ids('fjord').includes('tikkurila:M442'));
  assert.ok(ids('jotun natural clay').includes('jotun:12124'));
  assert.deepEqual(ids('   '), []);
});

test('Popular starts with the colours named one by one, then Flügger 32', () => {
  const popular = popularPaints(paints).map(p => p.id);
  assert.deepEqual(popular.slice(0, POPULAR_PAINTS.length), POPULAR_PAINTS);
  assert.ok(popular.includes('flugger:FL0801') && popular.includes('flugger:FL0701'));
  assert.equal(popular.length, POPULAR_PAINTS.length + 32);
});

test('a maker\'s paint is stored with its colour; a plain colour clears it; validation and save keep it', () => {
  const room = createStudio('bedroom');
  const painted = paintWalls(room, 'w1', { color: '#E3DED7', paint: 'flugger:S1002-Y50R' });
  assert.deepEqual(wallAppearance(painted.walls[0]), { color: '#e3ded7', finish: 'matte', paint: 'flugger:S1002-Y50R' });
  assert.equal(paintWalls(painted, 'w1', { color: '#e3ded7', paint: 'flugger:S1002-Y50R' }), null, 'the same paint again is no change');
  assert.equal(paintWalls(painted, 'w1', { finish: 'satin' }).walls[0].paint, 'flugger:S1002-Y50R', 'sheen keeps the paint');
  assert.equal(paintWalls(painted, 'w1', { color: '#9da995' }).walls[0].paint, undefined, 'a plain colour replaces it');
  assert.equal(paintWalls(room, 'w1', { paint: 'flugger:S1002-Y50R' }), null, 'a paint needs its colour');
  assert.equal(paintWalls(room, 'w1', { color: '#e3ded7', paint: 'not an id' }), null);
  const all = paintWalls(room, 'w1', { color: '#e9e4db', paint: 'flugger:FL0801' }, true);
  assert.ok(all.walls.every(w => w.paint === 'flugger:FL0801'));
  assert.deepEqual(studioProblems(PLATFORM_STUDIO, painted), studioProblems(PLATFORM_STUDIO, room));
  assert.ok(studioProblems(PLATFORM_STUDIO, { ...room, walls: [{ ...room.walls[0], paint: 'flugger:S1002-Y50R' }, ...room.walls.slice(1)] })
    .includes('Choose a valid wall paint.'), 'a paint without its colour is refused');
  const model = createEditorModel(platform); model.scene.studio = painted;
  const project = sceneToProject(createProject('paint', 'Paint'), model.scene);
  assert.deepEqual(projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(project))).studio, painted);
});
