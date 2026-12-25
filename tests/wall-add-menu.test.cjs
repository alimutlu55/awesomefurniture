const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { createAddMenuPresenter } = require('../src/editor/presentation/add-menu-presenter.js');
const { createEditorState } = require('../src/furniture/application/projects/editor-state.ts');
const { createWardrobeGeometry } = require('../src/furniture/domain/geometry/wardrobe-geometry.js');

const { studioContext } = require('../src/catalogue/domain/studio-context.ts');
const { platformCatalog } = require('../src/setup/domain/platform-catalog.ts');
const { furnitureOffer } = require('../src/furniture/domain/furniture-offer.ts');
const { nothingChosen } = require('../src/editing/application/projects/editor-scene.ts');
const platform = studioContext(platformCatalog());
test('Add to wall does not include the All tab or force wardrobe items', () => {
    // 1. Verify CSS does not force button[data-category="all"] to display:flex
    const css = readFileSync(path.join(__dirname, '../src/kit/presentation/mobile-sheet.css'), 'utf8');
    assert.ok(!css.includes('button[data-category="all"]'), 'mobile-sheet.css must not have rogue display:flex for all button');

    // 2. Set up DOM for add menu presenter
    const categoriesEl = {
        innerHTML: '',
        ownerDocument: { createElement: () => ({ className: '', textContent: '' }) },
        prepend() {},
        querySelector() { return null; },
        querySelectorAll(sel) {
            if (sel === '[data-wall-tab]') return this._wallTabs || [];
            if (sel === '[data-category]') return this._catButtons || [];
            return [];
        }
    };
    const productsEl = {
        innerHTML: '',
        querySelectorAll() { return []; },
        scrollLeft: 0
    };
    const browserEl = {
        querySelectorAll() { return []; },
        querySelector(sel) {
            if (sel === '.mobile-add-categories') return categoriesEl;
            if (sel === '.mobile-add-products') return productsEl;
            if (sel === '[data-add-wardrobe]') return { onclick: null };
            return null;
        }
    };
    const pop2 = {
        dataset: { addContext: 'wall' },
        closest() { return null; },
        toggleAttribute() {},
        querySelector(sel) {
            if (sel === '.mobile-add-browser') return browserEl;
            return null;
        },
        querySelectorAll() { return []; }
    };

    const elements = {
        '#add-intent': { innerHTML: '' },
        '#padd': { innerHTML: '' },
        '#padd2': { innerHTML: '' },
        '#more-count': { textContent: '' },
        '#padd-shapes': { innerHTML: '' },
        '#pop2': pop2,
        '#launch-wizard': { click() {} }
    };

    const state = createEditorState(platform);
    const model = { activeCabinet: () => ({ state, chosen: nothingChosen() }) };
    const geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => state);

    const presenter = createAddMenuPresenter({ studioCtx: PLATFORM_STUDIO,
        $: id => elements[id],
        model,
        geometry,
        addCabinet: () => {},
        roomProducts: () => '',
        offer: furnitureOffer(platform)
    });

    presenter.renderAddChoices();

    // Verify categories markup does not contain data-category="all"
    assert.ok(!categoriesEl.innerHTML.includes('data-category="all"'), 'categories markup must not contain all tab');
    assert.ok(!categoriesEl.innerHTML.includes('>All<'), 'categories markup must not have an All button');
    assert.ok(categoriesEl.innerHTML.includes('data-category="utilities"'), 'wall categories must include utilities');
    assert.ok(categoriesEl.innerHTML.includes('data-category="openings"'), 'wall categories must include openings');
});

test('a phone\'s Add for the room has a tab for all that goes in it, doors and windows first', () => {
    const { roomTabs } = require('../src/editor/presentation/add-menu-presenter.js');
    assert.deepEqual(roomTabs('studio', true), ['openings', 'room', 'ceilings', 'utilities', 'fixtures', 'furnishings']);
    assert.deepEqual(roomTabs('studio', false).slice(0, 2), ['room', 'openings'], 'with no room yet the rooms come first');
    assert.deepEqual(roomTabs('wall', true), ['utilities', 'openings', 'ceilings', 'fixtures']);
    assert.deepEqual(roomTabs(undefined, true), []);
});
