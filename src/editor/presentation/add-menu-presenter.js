import { createKneeSpaceCard } from './knee-space-card';
import { pickerPreview } from '../../room/presentation/picker-preview';
import { categoriesForSpace, createAddSuggestions, menuGroup, orderForSpace } from './add-suggestions.js';
import { productArt as wardrobeFittingArt } from '../../furniture/presentation/product-art.js';
import { kitchenFittingArt } from '../../furniture/presentation/kitchen-art';
import { suits } from '../../design/domain/wardrobe/fittings';
import { FURNITURE } from '../../furniture/domain/furniture';
import { furnitureTraits } from '../../design/domain/furniture/furniture-traits';
/** Card art: a kitchen fitting's front, or the wardrobe fitting's drawing (a shelf on a cupboard's pins draws as a shelf). @param {string} k */
const productArt = k => pickerPreview(k, () => suits(k, 'wardrobe') ? wardrobeFittingArt(k) : kitchenFittingArt(k));
import { shelfPossession } from '../../design/domain/wardrobe/possessions';
import { fitting } from '../../design/domain/wardrobe/fittings';
import { tags } from '../../kit/presentation/storage-tags.js';
import { MODS } from '../../furniture/domain/wardrobe/catalog.js';
import { esc, icon } from '../../kit/presentation/editor-format.js';
import { createShapeArt } from '../../furniture/presentation/shape-art';
import { createPiecePresetArt } from '../../furniture/presentation/piece-preset-art';
import { renderFurnitureCatalog } from './furniture-catalog';
import { leafCategories } from '../../design/domain/furniture/furniture-taxonomy';
import { presetChoice } from '../../furniture/domain/piece-presets';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
/** Phone catalogue categories that add to the scene (the room, a wardrobe, kitchen cabinets) rather than into the selected space. */
const SCENE_CATEGORIES = ['room', 'wall', 'utilities', 'openings', 'ceilings', 'fixtures', 'furnishings', ...leafCategories().map(c => c.id)];
/** The Add item panel: suggestion cards for the selected space, the More items list and the phone
 * catalogue with its categories. Cards only render here; their clicks are bound in bindings/add-menu.js.
 * @param {{ studioCtx: import('../../catalogue/domain/studio-context').StudioContext;
 *   $: ReturnType<typeof import('../../kit/presentation/editor-dom.js').createEditorDom>['$'];
 *   model: Pick<import('../../editing/application/projects/editor-model.js').EditorModel, 'activeCabinet'>;
 *   geometry: Parameters<typeof createAddSuggestions>[2];
 *   addCabinet: (copy?: boolean, template?: string, wall?: string, size?: ReturnType<typeof presetChoice>) => unknown;
 *   roomProducts?: () => string;
 *   kitchenProducts?: () => string;
 *   offer: import('../../furniture/domain/furniture-offer').FurnitureOffer;
 *   startOf: import('../../furniture/presentation/piece-preset-art').PresetStartOf;
 *   allowAutoDesign?: (piece: import('../../setup/domain/features/feature-registry').FeaturePiece) => boolean;
 *   allowSketch?: boolean;
 *   allowStudio?: boolean;
 *   readyMade?: import('./furniture-catalog').ReadyMadeCards;
 *   open?: () => boolean }} ports */
export function createAddMenuPresenter({ studioCtx, $, model, geometry, addCabinet, roomProducts = () => '', kitchenProducts = () => '', offer, startOf,
    allowAutoDesign = piece => furnitureTraits(piece).autoDesign, allowSketch = true, allowStudio = true, readyMade, open = () => false }) {
    /** Add furniture's place: the room filter kept while the editor is open, the category picked each time it opens. */
    requireStudioCtx(studioCtx, 'createAddMenuPresenter');
    const { templateArt } = createShapeArt({ studioCtx });
    const { piecePresetButtons } = createPiecePresetArt({ studioCtx });
    const { kneeSpaceCard, placeOfCard } = createKneeSpaceCard({ studioCtx });
    const catalog = { room: /** @type {import('./furniture-catalog').CatalogState['room']} */ ('all'), category: null };
    const addMenu = createAddSuggestions(studioCtx, () => model.activeCabinet(), geometry, offer.offersFitting, open);
    /** @type {(() => void) | undefined} */
    let reopenCatalog;
    function fittingChoices(categories, shapes, shapeButton) {
        const { list, intent } = addMenu.addSuggestions(), ranked = list.slice().sort((a, c) => (Number(c.fit) - Number(a.fit)) || c.s - a.s || a.o - c.o), feat = ranked.slice(0, 6);
        // More: the rest of what suits the space, then everything else that fits the piece (fitting-fit.ts, D4).
        const more = addMenu.moreSuggestions().filter(x => x.fit).sort((a, c) => c.s - a.s || a.o - c.o);
        const set = new Set(feat.map(x => x.k)), rest = [...list.filter(x => !set.has(x.k)).sort((a, c) => (Number(c.fit) - Number(a.fit)) || c.s - a.s || a.o - c.o), ...more], nm = x => x.label ?? (x.k === 'divider' ? 'Divider' : shelfPossession(x.k) ? shelfPossession(x.k).label : fitting(x.k)?.menu?.label ?? MODS[x.k].n), attr = x => x.k === 'divider' ? 'data-a="divider"' : shelfPossession(x.k) ? 'data-possession="' + x.k + '"' : 'data-m="' + x.k + '"';
        $('#add-intent').innerHTML = tags([(intent.match(/<b>(.*?)<\/b>/)?.[1] || '').replace(/\.$/, '').replace('Low space at floor level', 'Floor zone').replace('Roomy space within reach', 'Within reach').replace('Reaches above your ', 'Above reach ')]);
        $('#padd').innerHTML = feat.map(x => '<button type="button" ' + attr(x) + (!x.fit ? ' class="no" aria-disabled="true"' : x.warn ? ' class="warn"' : '') + ' title="' + esc(nm(x) + (x.fit ? (x.warn ? ' · ' + x.hint : '') : ' · ' + x.hint)) + '">' + productArt(x.k) + '<span>' + nm(x) + '</span>' + (x.hint ? '<small>' + esc(x.hint) + '</small>' : '') + '</button>').join('');
        $('#padd2').innerHTML = rest.map(x => '<button type="button" ' + attr(x) + ' class="' + (!x.fit ? 'no' : x.warn ? 'warn' : '') + '" aria-disabled="' + !x.fit + '" title="' + esc(nm(x) + (x.hint ? ' · ' + x.hint : '')) + '">' + productArt(x.k) + '<span>' + nm(x) + '</span>' + (x.hint ? '<small>' + esc(x.hint) + '</small>' : '') + '</button>').join('');
        $('#more-count').textContent = String(rest.length);
        // Menu groups and phone order come from the fittings registry (fittings.ts, `menu`).
        const group = menuGroup;
        $('#padd-shapes').innerHTML = shapes.map(t => shapeButton(t, '')).join('');
        // The phone sheet follows the selected space: products and category pills in the order that suits it.
        const forSpace = [...orderForSpace(list), ...more], pillOf = { storage: ['Storage', 'seasonal'], hanging: ['Hanging', 'short'], drawers: ['Drawers', 'drawer'], shelves: ['Shelves', 'shelf'], doors: ['Doors', 'cabinet'], appliances: ['Appliances', 'oven'] };
        // Only the categories this furniture offers anything in (a kitchen cabinet has no hanging, a wardrobe no appliances).
        const offered = Object.keys(pillOf).filter(key => forSpace.some(x => menuGroup(x.k) === key));
        const pills = categoriesForSpace(forSpace, offered).map(key => [key, ...pillOf[key]]);
        // Auto design takes the Add item pill's place in this row. Add item stays as the hidden "all" filter the sheet opens on.
        // Only furniture that Auto design can plan offers it (wardrobes, not cabinets).
        const autoDesign = allowAutoDesign(model.activeCabinet().state) ? '<button type="button" data-auto-design>'+icon('spark')+'<span>Auto design</span></button>' : '';
        // The wardrobe and kitchen pills serve their own contexts; Add furniture lists every kind as category tiles instead.
        const tab = key => FURNITURE.some(m => m.key === key) ? ' data-furniture-tab' : '';
        const studioTab = key => ['room', 'ceilings', 'fixtures', 'furnishings'].includes(key) ? ' data-studio-tab' : '';
        const wallTab = key => ['utilities', 'openings', 'ceilings', 'fixtures'].includes(key) ? ' data-wall-tab' : '';
        const wallPills = allowStudio ? [['utilities', 'Utilities', 'room-water'], ['openings', 'Openings', 'room-door'], ['ceilings', 'Ceiling', 'room-stairs'], ['fixtures', 'Fixtures', 'toilet']] : [];
        const scenePills = [...(allowStudio ? [['room', 'Walls', 'room-wall']] : []), ['wardrobe', 'Wardrobe', 'wardrobe'], ['kitchen', 'Cabinets', 'cabinet'], ...wallPills, ...(allowStudio ? [['furnishings', 'Furnishings', 'bed']] : [])];
        categories.innerHTML = autoDesign + [...scenePills, ...pills].map(([key, name, ic]) => '<button type="button" data-category="' + key + '" aria-pressed="false"' + tab(key) + wallTab(key) + studioTab(key) + (SCENE_CATEGORIES.includes(key) ? ' hidden' : '') + '>' + icon(ic) + '<span>' + name + '</span></button>').join('');
        (/** @type {HTMLButtonElement | null} */ (categories.querySelector('[data-auto-design]')))?.addEventListener('click', () => $('#launch-wizard').click());
        const cards = forSpace.map(x => '<button type="button" '+attr(x)+' data-product-category="'+group(x.k)+'" aria-disabled="'+!x.fit+'" class="'+(!x.fit?'no':x.warn?'warn':'')+'" title="'+esc(nm(x)+(x.hint?' · '+x.hint:''))+'">'+productArt(x.k)+'<span>'+nm(x)+'</span></button>');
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
    }
    function renderAddChoices() {
        shownFor = space();
        const browser = $('#pop2').querySelector('.mobile-add-browser');
        const categories = browser.querySelector('.mobile-add-categories'), products = browser.querySelector('.mobile-add-products');
        const context = $('#pop2').dataset.addContext, furniture = context === 'furniture';
        catalog.category = null;
        if (furniture && reopenCatalog) return reopenCatalog();
        reopenCatalog = undefined;
        browser.querySelectorAll('.furniture-catalog').forEach(node => node.remove());
        // Only what the business offers makes a new piece (furniture-offer.ts): its kinds, its shapes under its names.
        const wardrobes = offer.offersKind('wardrobe');
        const shapes = wardrobes ? offer.shapes.map(t => ({ id: t.id, name: t.label, description: t.item.description })) : [], shapeButton = (t, extra) => '<button type="button" class="shape-product" data-add-shape="' + t.id + '"' + extra + ' title="' + esc('New ' + t.name.toLowerCase() + ' wardrobe · ' + t.description) + '">' + templateArt(t.id) + '<span>' + esc(t.name) + '</span></button>';
        // A scene addition has no fitting recommendations or room fixture cards.
        if (furniture) categories.replaceChildren();
        const fittings = furniture ? '' : fittingChoices(categories, shapes, shapeButton);
        const wardrobeArt = '<svg class="product-art" viewBox="0 0 146 110" aria-hidden="true"><path d="M42 17 92 10 112 24 62 32Z" fill="#e0c49b"/><path d="M42 17v80l20 10V32Z" fill="#b59261"/><path d="M62 32 112 24v72l-50 11Z" fill="#cfad79"/><path d="m87 28 0 74m-5-43v10m10-12v10" stroke="#8d734f" stroke-width="1.5"/></svg>';
        products.innerHTML = (wardrobes ? '<button type="button" data-product-category="wardrobe" data-add-wardrobe>'+wardrobeArt+'<span>Wardrobe</span></button>' : '')
            + shapes.map(t => shapeButton(t, ' data-product-category="wardrobe" hidden')).join('')
            + piecePresetButtons(offer.storagePresets.filter(p => !furniture ||
                ['wardrobe','chests','sideboards','shoe-cabinets','dressings','laundry','kitchen'].includes(p.category)), startOf) + fittings + (furniture ? '' : roomProducts())
            + (offer.offersKind('kitchen') ? kitchenProducts() : '');
        const wardrobeCard = /** @type {HTMLButtonElement | null} */ (browser.querySelector('[data-add-wardrobe]'));
        if (wardrobeCard) wardrobeCard.onclick = () => addCabinet();
        // Wardrobe templates add a new wardrobe that starts from that skeleton.
        (/** @type {NodeListOf<HTMLButtonElement>} */ ($('#pop2').querySelectorAll('[data-add-shape]'))).forEach(button => { button.onclick = () => addCabinet(false, button.dataset.addShape); });
        // These pieces start empty with their own fitting and inventory context (piece-presets.ts).
        // A storage card adds its piece as built, or its category's empty carcass (data-add-empty).
        const pieceOf = button => presetChoice(studioCtx, button.dataset.addPiece, button.dataset.addEmpty !== undefined);
        (/** @type {NodeListOf<HTMLButtonElement>} */ ($('#pop2').querySelectorAll('[data-add-piece]'))).forEach(button => { button.onclick = () => addCabinet(false, 'regular', undefined, pieceOf(button)); });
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
        const heading = categories.ownerDocument.createElement('b');
        (/** @type {NodeListOf<HTMLButtonElement>} */ (categories.querySelectorAll('[data-category]'))).forEach(button => {
            button.onclick = () => {
                const active = button.getAttribute('aria-pressed') === 'true';
                show(!context && active ? 'all' : button.dataset.category);
            };
        });
        heading.className = 'add-context-title';
        const titles = { fixtures: 'Fixtures', furnishings: 'Furnishings', ceilings: 'Ceiling', wall: 'Add', studio: 'Add', room: 'Walls', kitchen: 'Add cabinet', furniture: 'Add furniture' };
        heading.textContent = titles[context] ?? 'Add wardrobe';
        categories.prepend(heading);
        // Add furniture: category tiles, a room filter and the pieces of the category picked (furniture-catalog.ts).
        if (context === 'furniture') {
            const host = categories.ownerDocument.createElement('div');
            host.className = 'furniture-catalog';
            categories.after(host);
            reopenCatalog = renderFurnitureCatalog(host, /** @type {HTMLElement} */ (products), show, catalog, offer, allowSketch, readyMade);
        }
        if (context === 'wall') categories.querySelectorAll('[data-wall-tab]').forEach(t => t.removeAttribute('hidden'));
        if (context === 'studio') categories.querySelectorAll('[data-studio-tab]').forEach(t => t.removeAttribute('hidden'));
        // Add furniture opens on the kind last worked on; wall opens on utilities.
        if (context !== 'furniture') show(context === 'wall' ? 'utilities' : context === 'studio' ? 'room' : context ?? 'all');
    }
    return { renderAddChoices, syncAddChoices };
}
