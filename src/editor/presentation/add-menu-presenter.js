import { createKneeSpaceCard } from './knee-space-card';
import { createAddPages } from './add-pages';
import { fittingAttributes, fittingGroups, fittingName, noRoomWord } from './fitting-cards';
import { fittingPicture } from '../../furniture/presentation/fitting-picture';
import { categoriesForSpace, createAddSuggestions, menuGroup, orderForSpace } from './add-suggestions.js';
import { FURNITURE } from '../../furniture/domain/furniture';
import { furnitureTraits } from '../../design/domain/furniture/furniture-traits';
import { FITTING_GROUPS } from '../../design/domain/wardrobe/fittings';
import { tags } from '../../kit/presentation/storage-tags.js';
import { esc, icon } from '../../kit/presentation/editor-format.js';
import { createShapeArt } from '../../furniture/presentation/shape-art';
import { createCatalogArt } from '../../furniture/presentation/catalog-art';
import { furnitureCatalog } from '../../furniture/domain/catalog-pieces';
import { roomSize } from '../../ideas/application/projects/starter-layouts';
import { createFurnitureCatalog } from './furniture-catalog';
import { tileCategories } from '../../design/domain/furniture/furniture-taxonomy';
import { presetChoice } from '../../furniture/domain/piece-presets';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
/** Phone catalogue categories that add to the scene (the room, a wardrobe, kitchen cabinets) rather than into the selected space. */
const SCENE_CATEGORIES = ['room', 'wall', 'utilities', 'openings', 'ceilings', 'fixtures', 'furnishings', ...tileCategories().map(c => c.id)];
/** The room's tabs on a phone's Add sheet: name and icon by what they hold. */
const ROOM_TABS = { openings: ['Openings', 'room-door'], room: ['Walls', 'room-wall'], ceilings: ['Ceiling', 'room-stairs'], utilities: ['Utilities', 'room-water'], fixtures: ['Fixtures', 'toilet'], furnishings: ['Furnishings', 'bed'] };
const ON_WALL = ['utilities', 'openings', 'ceilings', 'fixtures'];
/** The tabs the sheet has for `context`, in their order; it opens on the first. The room's stand as they do on its page beside
 * the room (ROOM_GROUPS in studio-panel.ts): doors and windows first, and the walls before them while there is no room yet.
 * @param {string | undefined} context @param {boolean} hasRoom @returns {string[]} */
export function roomTabs(context, hasRoom) {
    if (context === 'wall') return ON_WALL;
    if (context !== 'studio') return [];
    return [...(hasRoom ? ['openings', 'room'] : ['room', 'openings']), 'ceilings', 'utilities', 'fixtures', 'furnishings'];
}
/** The Add item panel: suggestion cards for the selected space, the More items list and the phone
 * catalogue with its categories. Cards only render here; their clicks are bound in bindings/add-menu.js.
 * @param {{ studioCtx: import('../../catalogue/domain/studio-context').StudioContext;
 *   $: ReturnType<typeof import('../../kit/presentation/editor-dom.js').createEditorDom>['$'];
 *   model: Pick<import('../../editing/application/projects/editor-model.js').EditorModel, 'activeCabinet' | 'scene'>;
 *   geometry: Parameters<typeof createAddSuggestions>[2];
 *   addCabinet: (copy?: boolean, template?: string, wall?: string, size?: ReturnType<typeof presetChoice>) => unknown;
 *   roomProducts?: () => string;
 *   kitchenProducts?: () => string;
 *   addUnit?: (preset: string, empty: boolean) => unknown;
 *   offer: import('../../furniture/domain/furniture-offer').FurnitureOffer;
 *   allowAutoDesign?: (piece: import('../../setup/domain/features/feature-registry').FeaturePiece) => boolean;
 *   allowSketch?: boolean;
 *   allowStudio?: boolean;
 *   readyMade?: import('./furniture-catalog').ReadyMadeCards;
 *   roomPage?: ReturnType<typeof import('../../layout/presentation/room-page').createRoomPage>;
 *   open?: () => boolean }} ports */
export function createAddMenuPresenter({ studioCtx, $, model, geometry, addCabinet, roomProducts = () => '', kitchenProducts = () => '', addUnit = () => {}, offer,
    allowAutoDesign = piece => furnitureTraits(piece).autoDesign, allowSketch = true, allowStudio = true, readyMade, roomPage, open = () => false }) {
    requireStudioCtx(studioCtx, 'createAddMenuPresenter');
    const { templateArt } = createShapeArt({ studioCtx });
    const { kneeSpace, kneeSpaceCard, placeOfCard } = createKneeSpaceCard({ studioCtx });
    const addMenu = createAddSuggestions(studioCtx, () => model.activeCabinet(), geometry, offer.offersFitting, open);
    /** @type {ReturnType<typeof createFurnitureCatalog> | undefined} */
    let made;
    /** Add furniture, made when it is first opened. */
    const catalogue = () => made ??= createFurnitureCatalog({
        document: $('#pop2').ownerDocument, catalog: furnitureCatalog(studioCtx, offer), pictureOf: createCatalogArt({ studioCtx }),
        roomLabel: id => offer.rooms.find(room => room.id === id)?.label, roomSize: ({ item }) => item.spec.room ? roomSize(item.spec.room) : {}, allowSketch, ready: readyMade,
        add({ start, empty }) {
            if ('unit' in start) addUnit(start.unit.key, empty);
            else if ('shape' in start) addCabinet(false, start.shape);
            else addCabinet(false, 'regular', undefined, presetChoice(studioCtx, start.preset.id, empty));
        },
    });
    const pages = createAddPages({
        document: $('#pop2').ownerDocument, sheet: $('#pop2'), room: roomPage,
        fittings() {
            const cards = [...addMenu.addSuggestions().list, ...moreCards()];
            const piece = model.activeCabinet();
            return { groups: fittingGroups(cards, kneeSpace(piece)), word: noRoomWord(cards, piece.state.secs[piece.chosen.bay].length > 0) };
        },
        plans: () => allowAutoDesign(model.activeCabinet().state), plan: () => $('#launch-wizard').click(),
    });
    /** What else fits the piece (fitting-fit.ts, D4), the best first. */
    const moreCards = () => addMenu.moreSuggestions().filter(x => x.fit).sort((a, c) => c.s - a.s || a.o - c.o);
    function fittingChoices(categories, shapes, shapeButton, tabs) {
        const { list, intent } = addMenu.addSuggestions(), ranked = list.slice().sort((a, c) => (Number(c.fit) - Number(a.fit)) || c.s - a.s || a.o - c.o), feat = ranked.slice(0, 6);
        // More: the rest of what suits the space, then everything else that fits the piece (fitting-fit.ts, D4).
        const more = moreCards();
        const set = new Set(feat.map(x => x.k)), rest = [...list.filter(x => !set.has(x.k)).sort((a, c) => (Number(c.fit) - Number(a.fit)) || c.s - a.s || a.o - c.o), ...more], nm = fittingName, attr = fittingAttributes;
        $('#add-intent').innerHTML = tags([(intent.match(/<b>(.*?)<\/b>/)?.[1] || '').replace(/\.$/, '').replace('Low space at floor level', 'Floor zone').replace('Roomy space within reach', 'Within reach').replace('Reaches above your ', 'Above reach ')]);
        $('#padd').innerHTML = feat.map(x => '<button type="button" ' + attr(x) + (!x.fit ? ' class="no" aria-disabled="true"' : x.warn ? ' class="warn"' : '') + ' title="' + esc(nm(x) + (x.fit ? (x.warn ? ' · ' + x.hint : '') : ' · ' + x.hint)) + '">' + fittingPicture(x.k) + '<span>' + nm(x) + '</span>' + (x.hint ? '<small>' + esc(x.hint) + '</small>' : '') + '</button>').join('');
        $('#padd2').innerHTML = rest.map(x => '<button type="button" ' + attr(x) + ' class="' + (!x.fit ? 'no' : x.warn ? 'warn' : '') + '" aria-disabled="' + !x.fit + '" title="' + esc(nm(x) + (x.hint ? ' · ' + x.hint : '')) + '">' + fittingPicture(x.k) + '<span>' + nm(x) + '</span>' + (x.hint ? '<small>' + esc(x.hint) + '</small>' : '') + '</button>').join('');
        $('#more-count').textContent = String(rest.length);
        // Menu groups and phone order come from the fittings registry (fittings.ts, `menu`).
        const group = menuGroup;
        $('#padd-shapes').innerHTML = shapes.map(t => shapeButton(t, '')).join('');
        // The phone sheet follows the selected space: products and category pills in the order that suits it.
        const forSpace = [...orderForSpace(list), ...more];
        // Only the categories this furniture offers anything in (a kitchen cabinet has no hanging, a wardrobe no appliances).
        const offered = FITTING_GROUPS.filter(({ key }) => forSpace.some(x => menuGroup(x.k) === key));
        const pills = categoriesForSpace(forSpace, offered.map(({ key }) => key)).map(key => offered.find(of => of.key === key)).map(({ key, label, icon }) => [key, label, icon]);
        // Auto design takes the Add item pill's place in this row. Add item stays as the hidden "all" filter the sheet opens on.
        // Only furniture that Auto design can plan offers it (wardrobes, not cabinets).
        const autoDesign = allowAutoDesign(model.activeCabinet().state) ? '<button type="button" data-auto-design>'+icon('spark')+'<span>Auto design</span></button>' : '';
        // The wardrobe and kitchen pills serve their own contexts; Add furniture lists every kind as category tiles instead.
        const tab = key => FURNITURE.some(m => m.key === key) ? ' data-furniture-tab' : '';
        const scenePills = [...tabs.map(key => [key, ...ROOM_TABS[key]]), ['wardrobe', 'Wardrobe', 'wardrobe'], ['kitchen', 'Cabinets', 'cabinet']];
        categories.innerHTML = autoDesign + [...scenePills, ...pills].map(([key, name, ic]) => '<button type="button" data-category="' + key + '" aria-pressed="false"' + tab(key) + (tabs.includes(key) ? ' data-room-tab' : SCENE_CATEGORIES.includes(key) ? ' hidden' : '') + '>' + icon(ic) + '<span>' + name + '</span></button>').join('');
        (/** @type {HTMLButtonElement | null} */ (categories.querySelector('[data-auto-design]')))?.addEventListener('click', () => $('#launch-wizard').click());
        const cards = forSpace.map(x => '<button type="button" '+attr(x)+' data-product-category="'+group(x.k)+'" aria-disabled="'+!x.fit+'" class="'+(!x.fit?'no':x.warn?'warn':'')+'" title="'+esc(nm(x)+(x.hint?' · '+x.hint:''))+'">'+fittingPicture(x.k)+'<span>'+nm(x)+'</span></button>');
        // Knee space, among them though it is not a fitting (knee-space-card.ts); in no category of its own.
        const piece = model.activeCabinet();
        cards.splice(placeOfCard(piece.state, list.length), 0, ...kneeSpaceCard(piece));
        return cards.join('');
    }
    /** The space the choices shown are for. */
    let shownFor = '';
    /** What is added goes into the chosen space of the chosen piece; into the room it is the same wherever a person last was. */
    function space() {
        const { id, chosen } = model.activeCabinet();
        return $('#pop2').dataset.addContext ? 'room' : JSON.stringify([id, chosen.bay, chosen.space]);
    }
    /** Shows the choices for the chosen space, where another one's stand. */
    function syncAddChoices() {
        if (shownFor !== space()) renderAddChoices();
        else if ($('#pop2').dataset.addContext === 'furniture') catalogue().sync();
        else pages.sync();
    }
    function renderAddChoices() {
        shownFor = space();
        const browser = $('#pop2').querySelector('.mobile-add-browser');
        const categories = browser.querySelector('.mobile-add-categories'), products = browser.querySelector('.mobile-add-products');
        const context = $('#pop2').dataset.addContext;
        pages.open(context);
        const heading = categories.ownerDocument.createElement('b');
        heading.className = 'add-context-title';
        // Add furniture is a catalogue of its own (furniture-catalog.ts), and fills the sheet.
        if (context === 'furniture') {
            heading.textContent = 'Add furniture';
            categories.replaceChildren(heading);
            products.replaceChildren();
            catalogue().open(host => { categories.after(host); });
            return;
        }
        made?.host.remove();
        // Only what the business offers makes a new piece (furniture-offer.ts): its kinds, its shapes under its names.
        const wardrobes = offer.offersKind('wardrobe');
        const shapes = wardrobes ? offer.shapes.map(t => ({ id: t.id, name: t.label, description: t.item.description })) : [], shapeButton = (t, extra) => '<button type="button" class="shape-product" data-add-shape="' + t.id + '"' + extra + ' title="' + esc('New ' + t.name.toLowerCase() + ' wardrobe · ' + t.description) + '">' + templateArt(t.id) + '<span>' + esc(t.name) + '</span></button>';
        const tabs = allowStudio ? roomTabs(context, !!model.scene?.studio) : [];
        const fittings = fittingChoices(categories, shapes, shapeButton, tabs);
        const wardrobeArt = '<svg class="product-art" viewBox="0 0 146 110" aria-hidden="true"><path d="M42 17 92 10 112 24 62 32Z" fill="#e0c49b"/><path d="M42 17v80l20 10V32Z" fill="#b59261"/><path d="M62 32 112 24v72l-50 11Z" fill="#cfad79"/><path d="m87 28 0 74m-5-43v10m10-12v10" stroke="#8d734f" stroke-width="1.5"/></svg>';
        products.innerHTML = (wardrobes ? '<button type="button" data-product-category="wardrobe" data-add-wardrobe>'+wardrobeArt+'<span>Wardrobe</span></button>' : '')
            + shapes.map(t => shapeButton(t, ' data-product-category="wardrobe" hidden')).join('')
            + fittings + roomProducts()
            + (offer.offersKind('kitchen') ? kitchenProducts() : '');
        const wardrobeCard = /** @type {HTMLButtonElement | null} */ (browser.querySelector('[data-add-wardrobe]'));
        if (wardrobeCard) wardrobeCard.onclick = () => addCabinet();
        // Wardrobe templates add a new wardrobe that starts from that skeleton.
        (/** @type {NodeListOf<HTMLButtonElement>} */ ($('#pop2').querySelectorAll('[data-add-shape]'))).forEach(button => { button.onclick = () => addCabinet(false, button.dataset.addShape); });
        const show = category => {
            categories.querySelectorAll('[data-category]').forEach(tab => tab.setAttribute('aria-pressed', String(tab.getAttribute('data-category') === category)));
            (/** @type {NodeListOf<HTMLButtonElement>} */ (products.querySelectorAll('[data-product-category]'))).forEach(product => {
                const kind = product.dataset.productCategory;
                const match = category === 'all' ? !SCENE_CATEGORIES.includes(kind)
                    : kind === category;
                product.hidden = !match;
            });
            products.scrollLeft = 0;
        };
        // Add item shows what goes into the wardrobe; Walls and Wardrobe only their own products, under their name.
        (/** @type {NodeListOf<HTMLButtonElement>} */ (categories.querySelectorAll('[data-category]'))).forEach(button => {
            button.onclick = () => {
                const active = button.getAttribute('aria-pressed') === 'true';
                show(!context && active ? 'all' : button.dataset.category);
            };
        });
        const titles = { fixtures: 'Fixtures', furnishings: 'Furnishings', ceilings: 'Ceiling', wall: 'Add', studio: 'Add', room: 'Walls', kitchen: 'Add cabinet' };
        heading.textContent = titles[context] ?? 'Add wardrobe';
        categories.prepend(heading);
        show(tabs[0] ?? context ?? 'all');
    }
    /** Turns Add furniture, which is open, to one of its categories. @param {string} id */
    const showCategory = id => { catalogue().show(id); };
    return { renderAddChoices, syncAddChoices, showCategory };
}
