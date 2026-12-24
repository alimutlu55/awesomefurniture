import { besideTools, contextualActions, historyTools, moreActionsFor, fieldActions, makeViewActionsFor, blockedReason, overflowActions, hasOwnMore,
    removeTool, isRemoveTool, usableTools, MAX_BAR_TOOLS } from '../../layout/domain/pieces/contextual-actions.js';
import { currentLanguage, onLanguageChange } from '../../kit/presentation/i18n/language';
import { icon, ibIcon } from '../../kit/presentation/editor-format.js';
import { drawerColumns, raiseDrawer, lowerDrawer } from '../../kit/presentation/toolbar-drawer';
import { createToolbarHead } from '../../kit/presentation/toolbar-head';
import { arrangeDrawer } from '../../kit/presentation/toolbar-more';
import { createToolbarSuggestion } from '../../kit/presentation/toolbar-suggestion';
import { createToolbarNextStep } from '../../kit/presentation/toolbar-next-step';
const mounted = new WeakMap();
/** The room a label keeps clear inside its button on a phone bar (px), so neighbouring labels never touch. */
const LABEL_ROOM = 4;
/** Reusable selection toolbar. Command execution and selection stay with its host. `autoDesign` is the Auto design
 * button: it waits hidden among the defaults and the Auto design action presses it. `state`, when given, says what a tool
 * shows now (`label`, e.g. "Hinged left"), which of a menu's choices is the current one (`checked`) and which it leaves out
 * now (`offered` false). `getCapabilities`, when given, says what the selected part of a piece, or a piece of the room, can do
 * (part-capabilities.ts, piece-model.ts): its tools are built from it, and a tool it can do but not now is shown disabled with the reason. `describe` names the
 * selection for the bar's name line (toolbar-head.ts) and `up` goes back to what it is part of;
 * `tools` are More's tools (Measure...); `used` hears every tool run, from the bar, More or a
 * suggestion; `suggest` lists the next steps (next-steps.ts). On a phone (`compactLayout`) the bar holds a selection's first
 * tools and offers a next step over itself; on a wider screen it stands beside the left bar, holds none of the tools that
 * open a section there (`sections` says whether a tool's section is open, and opens it) and ends in the next step. */
export function createContextualToolbar({ document, root, app, undo, redo, getSelection, getCapabilities, execute, replacements, controls, lifetime, autoDesign, state, compactLayout, allowed = () => true,
    describe = /** @type {(selection: string) => import('../../kit/presentation/toolbar-head').ToolbarTitle | undefined} */ (() => undefined), up = () => {},
    tools = /** @type {() => string[][]} */ (() => []),
    used = /** @type {(key: string, from: 'bar' | 'more' | 'suggestion') => void} */ (() => {}),
    suggest = /** @type {(selection: string) => readonly import('../../kit/presentation/toolbar-next-step').NextStep[]} */ (() => []),
    sections = { shows: /** @type {(tool: string) => boolean} */ (() => false), open: /** @type {(tool: string) => boolean} */ (() => false) },
    suggested = /** @type {(step: string, outcome: 'taken' | 'closed') => void} */ (() => {}) }) {
    const defaults = document.createElement('div');
    defaults.className = 'contextual-defaults';
    defaults.append(...root.childNodes);
    const row = document.createElement('div');
    row.className = 'contextual-actions';
    /** Runs a tool for the person: the host hears which, and whether it came from the bar or More. */
    const run = (key, trigger, from) => { used(key, from); execute(key, trigger); };
    /** Whether the bar stands beside the left bar. */
    const beside = () => !compactLayout?.matches;
    const head = createToolbarHead(document, { undo, redo, up: () => { close(); if (current.leave) run(current.leave[0], undefined, 'bar'); else up(); }, remove: (key, trigger) => { close(); run(key, trigger, 'bar'); refresh(); } });
    /** Takes a next step: it opens its section of the left bar, or runs as its button would; Auto design is its own button's.
     * @param {{ step: string, tool: string }} step @param {HTMLElement} trigger */
    const take = ({ step, tool }, trigger) => {
        suggested(step, 'taken'); close();
        if (tool === 'auto' && autoDesign) { used('auto', 'suggestion'); autoDesign.click(); }
        else if (sections.open(tool)) used(tool, 'suggestion');
        else run(tool, trigger, 'suggestion');
        refresh();
    };
    const suggestion = createToolbarSuggestion(document, { closed: s => suggested(s.step, 'closed'), take });
    const next = createToolbarNextStep(document, { take });
    root.append(suggestion.element, head.element, defaults, row, next.element);
    const menu = document.createElement('div');
    menu.className = 'contextual-popover';
    menu.setAttribute('role', 'menu');
    menu.hidden = true;
    app.append(menu);
    let context;
    /** The tools moved into More because the bar is too narrow for them, in their order on the bar. */
    let folded = [];
    let current = {};
    let menuTrigger;
    let borrowed = [];
    /** How many of the drawer's tiles stand side by side now. */
    let across = 1;
    /** Whether what is open is the drawer (toolbar-drawer.ts), not a tool's own menu or fields. */
    const drawerOpen = () => !menu.hidden && menu.classList.contains('contextual-drawer');
    const close = () => {
        for (const [node, placeholder] of borrowed) placeholder.replaceWith(node);
        borrowed = [];
        menu.hidden = true;
        lowerDrawer(root);
        root.querySelectorAll('[aria-haspopup="menu"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
    };
    const icons = {plan:icon('shape-edit'),'open-all':icon('open'),'turn-piece':icon('turn'),new:icon('plus'),auto:icon('spark'),'add-item':icon('plus'),fronts:icon('material'),handles:icon('doors'),resize:icon('sliders'),'legs-top':icon('legs-top'),
        shape:icon('wardrobe'),sections:icon('divider'),duplicate:ibIcon('dup'),remove:ibIcon('del'),replace:ibIcon('typ'),
        'wall-size':icon('sliders'),'opening-size':icon('sliders'),split:icon('split'),'wall-paint':icon('material'),door:icon('room-door'),window:icon('room-window'),
        'room-size':icon('sliders'),'room-paint':icon('material'),'door-opens':icon('room-door'),
        'slope-wall':icon('room-wall'),turn:icon('turn'),'ceiling-size':icon('sliders'),'ceiling-shape':icon('room-stairs'),'surface-shape':icon('shape-edit'),flip:icon('flip'),
        'fixture-type':icon('fixture-type'),'furnishing-type':icon('furnishing-type'),'fixture-size':icon('sliders'),'fixture-finish':icon('material'),make:icon('make'),drawings:icon('drawings'),sketch:icon('sketch'),
        'make-done':icon('done'),'make-assembly':icon('apart'),'make-apart':icon('apart'),'make-fronts':icon('doors'),'make-measures':icon('dims'),'make-view':icon('view'),'make-parts':icon('parts'),
        'leaf-open':icon('open'),'shelf-held':icon('divider'),'leaf-hinge':icon('hinge-side'),'leaf-front':icon('doors'),'drawer-front':icon('doors'),
        'leaf-material':icon('material'),'leaf-separate':icon('split'),'leaf-facts':icon('facts'),
        'leaves-1':icon('one-door'),'leaves-2':icon('two-doors'),'leaf-divide':icon('add-divider'),'leaf-shelf':icon('add-shelf'),
        'leaf-join-up':icon('join'),'leaf-join-down':icon('join'),'leaf-join-left':icon('join'),'leaf-join-right':icon('join'),
        'open-drawer':icon('open'),'open-fronts':icon('open'),'item-hinge':icon('flip'),'drawer-material':icon('material'),
        more:icon('more'),stores:icon('stores'),add:icon('plus'),'all-finish':icon('material'),'all-doors':icon('doors'),
        'line-up':icon('align'),'several-duplicate':ibIcon('dup'),measure:icon('measure'),'copy-finish':icon('brush'),'select-several':icon('several'),share:icon('share'),reset:icon('reset')};
    const menuIcons = {auto:icon('spark'),'add-item':icon('plus'),new:icon('plus'),
        shape:icon('wardrobe'),sections:icon('divider'),fronts:icon('material'),handles:icon('doors'),material:icon('material'),doors:icon('doors'),duplicate:ibIcon('dup'),reset:icon('reset'),remove:ibIcon('del'),
        stores:icon('drawer'),replace:ibIcon('typ'),turn:icon('turn'),door:icon('room-door'),window:icon('room-window'),archway:icon('room-archway'),
        water:icon('room-water'),socket:icon('room-socket'),duct:icon('room-duct'),gas:icon('room-gas'),radiator:icon('room-radiator'),switch:icon('room-switch'),
        'add-wall':icon('room-wall'),split:icon('split'),'wall-size':icon('sliders'),
        'view-iso':icon('make'),'view-front':icon('front'),'view-side':icon('side'),'view-top':icon('top'),'look-lines':icon('lines'),'look-material':icon('material'),
        'look-xray':icon('xray'),'make-apart':icon('apart'),'make-open':icon('open'),'make-numbers':icon('numbers'),'open-drawer':icon('open'),'open-fronts':icon('open')};
    /** The tools that open a menu, and what each lists. */
    const menuOf = key => key === 'replace' ? replacements() : key === 'make-view' ? makeViewActionsFor(allowed) : undefined;
    /** Front, a door's or drawer's, is another word than the front view in most languages (localized-ui.ts). */
    const sense = (b, key) => { b.dataset.i18nSense = key === 'leaf-front' || key === 'drawer-front' ? 'door or drawer' : 'tool'; };
    /** A tool the selected part can do but not now: disabled, saying why. */
    const block = (b, key) => {
        const reason = blockedReason(current.selection, current.can, key);
        b.disabled = !!reason;
        if (reason) { b.title = reason; b.setAttribute('aria-description', reason); b.dataset.blocked = reason; }
    };
    const opensMenu = key => key === 'replace' || key === 'make-view';
    function positionMenu(trigger) {
        menuTrigger = trigger;
        const bounds = app.getBoundingClientRect(), anchor = trigger.getBoundingClientRect();
        const center = anchor.x + anchor.width / 2 - bounds.x;
        trigger.setAttribute('aria-expanded', 'true');
        if (drawerOpen()) { standTiles(); raiseDrawer(app, root, menu); return; }
        menu.style.width = '';
        const left = Math.max(12, Math.min(center - menu.offsetWidth / 2, bounds.width - menu.offsetWidth - 12));
        // A menu stands above the bar's one line, and one opened from the drawer above the bar the drawer went back into.
        menu.style.bottom = beside() || trigger.dataset.action === 'more' ? bounds.bottom - root.getBoundingClientRect().top + 14 + 'px' : '';
        menu.style.left = left + 'px';
        menu.style.setProperty('--popover-pointer', Math.max(24, Math.min(center - left, menu.offsetWidth - 24)) + 'px');
    }
    /** Sets how many of the drawer's tiles stand side by side: above the bar's tools while every label fits there, on two
     * lines at most. */
    function standTiles() {
        menu.style.width = root.offsetWidth + 'px';
        const tiles = [...menu.querySelectorAll('button[data-action]')], set = n => menu.style.setProperty('--drawer-columns', String(across = n));
        set(drawerColumns(tiles.length, [...row.querySelectorAll('.tb')].filter(b => b.offsetWidth).length, n => {
            set(n);
            return tiles.every(b => { const text = b.querySelector('span'); return text.scrollWidth <= text.clientWidth && text.offsetHeight <= 30; });
        }));
    }
    function showControls(key, label, trigger) {
        close();
        const nodes = controls(key);
        if (!nodes.length) return;
        menu.setAttribute('role', 'dialog');
        menu.setAttribute('aria-label', label);
        menu.classList.add('contextual-control-popover');
        menu.classList.remove('contextual-drawer');
        const title = document.createElement('b');
        title.textContent = label;
        menu.replaceChildren(title);
        for (const node of nodes) {
            const placeholder = document.createElement('span');
            placeholder.hidden = true;
            node.replaceWith(placeholder);
            borrowed.push([node, placeholder]);
            menu.append(node);
        }
        menu.hidden = false;
        positionMenu(trigger);
        menu.tabIndex = -1;
        menu.focus({preventScroll:true});
    }
    /** Shows a menu of `options`: a tool's own as a list, or the handle's as the drawer's tiles (`drawer`). */
    function showMenu(options, trigger, { force = false, drawer = false, focus = true } = {}) {
        const opening = force || drawer || menu.hidden || menuTrigger !== trigger || menu.classList.contains('contextual-control-popover');
        close();
        if (!opening) return;
        menu.setAttribute('role', 'menu');
        menu.removeAttribute('aria-label');
        menu.classList.remove('contextual-control-popover');
        menu.classList.toggle('contextual-drawer', drawer);
        const items = document.createElement('div');
        items.className = 'contextual-menu-items';
        // A tool's state may leave out choices it cannot take now (a join with no door beside it).
        items.append(...options.filter(([key]) => state?.offered?.(key) !== false).map(([key, label]) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.dataset.action = key;
            sense(b, key);
            b.setAttribute('role', 'menuitem');
            const textLabel = state?.label?.(key) ?? label;
            if (menuIcons[key] ?? icons[key]) b.innerHTML = menuIcons[key] ?? icons[key];
            const text = document.createElement('span');
            text.textContent = textLabel;
            b.append(text);
            block(b, key);
            const checked = state?.checked?.(key);
            if (checked !== undefined) { b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', String(checked)); }
            b.onclick = () => fieldActions.includes(key) ? (used(key, 'more'), showControls(key, textLabel, trigger)) : key === 'auto' && autoDesign ? (close(), used(key, 'more'), autoDesign.click())
                : opensMenu(key) ? showMenu(menuOf(key), trigger, { force: true }) : (close(), run(key, trigger, drawer ? 'more' : 'bar'));
            return b;
        }));
        menu.replaceChildren(items);
        if (drawer) arrangeDrawer(document, menu, items, { context: current.selection, name: describe(current.selection)?.name, tools: tools().map(([key]) => key) });
        menu.hidden = false;
        positionMenu(trigger);
        // Translated labels arrive before the next frame: the tiles are fitted to them then.
        if (drawer && currentLanguage() !== 'en') lifetime.frame(() => { if (!lifetime.disposed && drawerOpen()) positionMenu(menuTrigger); });
        if (focus) menu.querySelector('button')?.focus({preventScroll:true});
    }
    /** More, the bar's last tool: opens the drawer with the tools that are not on the bar, or beside the left bar a menu of
     * them, and closes it again. */
    function moreButton() {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'tb'; b.dataset.action = 'more'; b.dataset.label = 'More'; sense(b, 'more');
        b.setAttribute('aria-label', 'More'); b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false');
        b.innerHTML = icons.more + '<span>More</span>';
        // A tap opens More without a focus ring on its first tile: only a key press moves the focus there.
        b.onclick = event => { if (drawerOpen()) close(); else showMenu(moreMenu(), b, { drawer: !beside(), focus: event.detail === 0 }); };
        return b;
    }
    /** Each tool's label and visibility as it stands now: its state's, else its own. */
    const sync = () => row.querySelectorAll('button[data-action]:not([data-action="more"])').forEach(b => {
        b.hidden = state?.offered?.(b.dataset.action) === false || 'folded' in b.dataset;
        const text = b.querySelector('span'), now = state?.label?.(b.dataset.action) ?? b.dataset.label, on = state?.checked?.(b.dataset.action);
        // How many doors an opening has now, or a tool whose choices are open: dark, as a chosen thing is everywhere.
        if (on !== undefined) b.setAttribute('aria-pressed', String(on));
        // The localizer owns the displayed text. Only write when the underlying action actually changes.
        if (text && now && (b.dataset.renderedLabel ?? b.dataset.label) !== now) {
            b.dataset.renderedLabel = now;
            text.textContent = now;
            b.setAttribute('aria-label', now === b.dataset.label ? b.title || now : now);
        }
    });
    /** What a phone's More holds: what did not fit the bar first, in priority order (contextual-actions.js MAX_BAR_TOOLS),
     * then More's own, and the tools (Measure...) last, whatever is selected. Remove is the bin beside the name. */
    const phoneMore = (selection, can) => {
        const led = overflowActions(selection, can, allowed), shared = tools();
        const own = hasOwnMore(selection, can, allowed) || shared.length ? moreActionsFor(selection, allowed, can) : [];
        return [...led, ...own.filter(([key]) => !led.some(([k]) => k === key) && !isRemoveTool(key)), ...shared];
    };
    /** More, with the tools folded into it first; the next step has a button of its own. */
    const moreMenu = () => [...folded, ...current.more.filter(([key]) => !folded.some(([k]) => k === key))];
    /** A label that does not fit its button's share of the bar, or a bar wider than its place. */
    const crowded = () => [root, row].some(line => line.scrollWidth > line.clientWidth + 1) || [...row.querySelectorAll('button.tb')].some(b => {
        const text = b.querySelector('span');
        if (b.hidden || !b.getClientRects().length || !text?.textContent) return false;
        const range = root.ownerDocument.createRange();
        range.selectNodeContents(text);
        return b.getBoundingClientRect().width < 44 || text.scrollHeight > 30 || range.getBoundingClientRect().width > b.getBoundingClientRect().width - LABEL_ROOM;
    });
    /** On a phone the tools share the bar equally; beside the left bar they stand in one line with the name and the next step,
     * or, where that is too long, in a second line under them. While a label does not fit its share, or the bar its place, the
     * last tool before More moves into More (added where the selection has none), so the bar never runs labels into each other. */
    function fit() {
        row.querySelectorAll('[data-folded]').forEach(b => { delete b.dataset.folded; });
        // Kept when it is needed again: an open drawer stays with its handle while the screen changes size.
        const added = row.querySelector('[data-overflow]');
        added?.remove();
        folded = [];
        root.classList.remove('two-lines');
        sync();
        const measured = root.getClientRects().length > 0;
        if (measured && beside()) root.classList.toggle('two-lines', crowded());
        if (!measured || (!beside() && root.dataset.context === 'none') || !crowded()) {
            if (added && menuTrigger === added && !menu.hidden) close();
            return;
        }
        const tools = [...row.querySelectorAll('button[data-action]')].filter(b => !b.hidden && b.dataset.action !== 'more');
        if (!row.querySelector('[data-action="more"]:not([hidden])')) {
            const more = added ?? moreButton();
            more.dataset.overflow = '';
            row.append(more);
        }
        while (tools.length > 1 && (!folded.length || crowded())) {
            // Keep Finish one tap away on narrow phones; fold Make ahead of Finish.
            const last = tools.length - 1;
            const keepFinish = tools[last].dataset.action === 'fronts' && tools[last - 1].dataset.action === 'make';
            const [b] = tools.splice(keepFinish ? last - 1 : last, 1);
            b.dataset.folded = ''; b.hidden = true;
            folded.unshift([b.dataset.action, b.dataset.label]);
        }
    }
    // Localized text is applied after insertion, before the next animation frame.
    const refit = () => lifetime.frame(() => { if (!lifetime.disposed) fit(); });
    lifetime.cleanup(onLanguageChange(refit));
    const refresh = () => { fit(); if (currentLanguage() !== 'en') refit(); };
    const render = () => {
        const selection = getSelection(), can = getCapabilities?.(selection), wide = beside();
        const phone = wide ? [] : contextualActions(selection, can, allowed).filter(([key]) => key !== 'undo' && key !== 'redo');
        const stands = wide ? besideTools(selection, can, allowed, tools()) : { bar: phone.filter(([key]) => key !== 'more'), more: phoneMore(selection, can), leave: undefined };
        // Offered only where the selection has the tool and can use it now, or the step is a button of Size (Fit to wall, Fit between walls).
        const usable = [...usableTools(selection, can, allowed, wide), 'fit-run'], steps = suggest(selection).filter(s => usable.includes(s.tool));
        suggestion.render(wide ? [] : steps.flatMap(({ step, tool, offer }) => offer ? [{ ...offer, step, tool }] : []));
        next.render(wide ? steps : [], sections.shows);
        current = { selection, can, leave: stands.leave, more: wide ? stands.more.filter(([key]) => key !== steps[0]?.tool) : stands.more };
        const removal = removeTool(selection, can, allowed), title = describe(selection);
        head.render(title && { ...title, up: title.up || !!stands.leave }, removal && { key: removal[0], label: removal[2] ?? removal[1], blocked: blockedReason(selection, can, removal[0]) });
        const history = historyTools(selection).map(([key]) => key).filter(allowed), now = JSON.stringify([selection, can, wide, stands.bar.map(([key]) => key), current.more.length > 0, history]);
        if (now === context) { refresh(); return; }
        context = now;
        undo.hidden = !history.includes('undo');
        redo.hidden = !history.includes('redo');
        close();
        // Another selection, another bar: the old one's drawer is gone at once instead of gliding into it.
        menu.classList.remove('contextual-drawer');
        root.dataset.context = selection;
        // What a phone's bar is measured by (mobile.css, studio.css).
        root.style.setProperty('--contextual-action-count', String(Math.max(phone.length, MAX_BAR_TOOLS - 2)));
        root.setAttribute('aria-label', selection === 'none' ? 'Furniture' : selection + ' editing actions');
        if (autoDesign && row.contains(autoDesign)) defaults.append(autoDesign);
        // A phone with nothing in the room shows the defaults (Add furniture) instead of a row.
        row.replaceChildren(...(!wide && selection === 'none' ? [] : stands.bar.map(([key,label,name]) => {
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'tb'; b.dataset.action = key; b.dataset.label = label; sense(b, key);
            b.setAttribute('aria-label', name ?? label);
            if (name) b.title = name;
            b.innerHTML = icons[key] + '<span>' + label + '</span>';
            block(b, key);
            if (opensMenu(key)) {b.setAttribute('aria-haspopup','menu'); b.setAttribute('aria-expanded','false');}
            if (fieldActions.includes(key)) {b.setAttribute('aria-haspopup','dialog'); b.setAttribute('aria-expanded','false');}
            b.onclick = () => key === 'auto' && autoDesign ? (close(), used(key, 'bar'), autoDesign.click()) : opensMenu(key) ? showMenu(menuOf(key),b)
                : fieldActions.includes(key) ? (menu.hidden || menuTrigger !== b ? (used(key, 'bar'), showControls(key,label,b)) : close()) : (close(),run(key,b,'bar'),refresh());
            return b;
        })), ...(current.more.length && (wide || selection !== 'none') ? [moreButton()] : []));
        refresh();
    };
    lifetime.listen(app, 'pointerdown', e => { if (!menu.contains(e.target) && !row.contains(e.target) && e.target !== root) close(); });
    lifetime.listen(app, 'pointerdown', e => { if (drawerOpen() && head.element.contains(e.target) && !e.target.closest('button')) close(); });
    lifetime.listen(app, 'keydown', e => {
        if (e.key !== 'Escape' || menu.hidden) return;
        e.preventDefault(); e.stopPropagation();
        close(); menuTrigger?.focus();
    });
    lifetime.listen(menu, 'keydown', e => {
        if (e.key !== 'Escape' || menu.getAttribute('role') !== 'dialog') return;
        e.preventDefault(); e.stopPropagation(); close(); menuTrigger?.focus();
    }, true);
    lifetime.listen(menu, 'keydown', e => {
        if (menu.getAttribute('role') !== 'menu') return;
        const buttons = [...menu.querySelectorAll('button')];
        // The drawer's tiles stand in rows: up and down go to the tile above or below, left and right to the one beside.
        const tiles = drawerOpen(), row = tiles ? across : 1;
        const step = { ArrowDown: row, ArrowUp: -row, ...(tiles ? { ArrowRight: 1, ArrowLeft: -1 } : {}) }[e.key];
        if (!step && e.key !== 'Home' && e.key !== 'End') return;
        e.preventDefault();
        const index = buttons.indexOf(root.getRootNode().activeElement);
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : Math.abs(step) > 1
            ? Math.max(0, Math.min(buttons.length - 1, index + step)) : (index + step + buttons.length) % buttons.length;
        buttons[next]?.focus();
    });
    if (compactLayout) lifetime.listen(compactLayout, 'change', render);
    const Resize = root.ownerDocument.defaultView?.ResizeObserver;
    // The bar fits its tools again when the editor is resized and when it is shown again: while hidden (a panel took its
    // place) it cannot measure its labels, so it unfolds them, and only its own resize says it is back.
    if (Resize) { const resized = new Resize(() => { fit(); if (drawerOpen()) positionMenu(menuTrigger); }); lifetime.observe(resized, app); lifetime.observe(resized, root); }
    root.ownerDocument.fonts?.ready.then(() => { if (!lifetime.disposed) fit(); });
    mounted.set(root, render);
    lifetime.cleanup(() => { close(); mounted.delete(root); menu.remove(); });
    render();
    return { sync };
}
export function refreshContextualToolbar(root) { mounted.get(root)?.(); }
