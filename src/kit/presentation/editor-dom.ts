interface EditorControls {
    "#designs-back": HTMLElementTagNameMap["button"];
    "#designs-separator": HTMLElementTagNameMap["span"];
    "#reset-scene": HTMLElementTagNameMap["button"];
    "#view-modes": HTMLElementTagNameMap["div"];
    "#app": HTMLElementTagNameMap["div"];
    "#view": HTMLElementTagNameMap["main"];
    "#c": HTMLElementTagNameMap["canvas"];
    "#labels": HTMLElementTagNameMap["div"];
    "#item-resize-handles": HTMLElementTagNameMap["div"];
    "#pill-menu": HTMLElementTagNameMap["div"];
    "#move-status": HTMLElementTagNameMap["div"];
    "#empty-scene": HTMLElementTagNameMap["div"];
    "#empty-x": HTMLElementTagNameMap["button"];
    "#empty-launch": HTMLElementTagNameMap["button"];
    "#hint": HTMLElementTagNameMap["div"];
    "#pop2": HTMLElementTagNameMap["div"];
    "#ptitle": HTMLElementTagNameMap["b"];
    "#px": HTMLElementTagNameMap["button"];
    "#section-meta": HTMLElementTagNameMap["p"];
    "#pfree": HTMLElementTagNameMap["span"];
    "#add-intent": HTMLElementTagNameMap["div"];
    "#padd": HTMLElementTagNameMap["div"];
    "#more-count": HTMLElementTagNameMap["span"];
    "#padd2": HTMLElementTagNameMap["div"];
    "#pop3": HTMLElementTagNameMap["div"];
    "#ititle": HTMLElementTagNameMap["b"];
    "#ix": HTMLElementTagNameMap["button"];
    "#ih": HTMLElementTagNameMap["input"];
    "#iw": HTMLElementTagNameMap["input"];
    "#ialign": HTMLElementTagNameMap["div"];
    "#ipurpose": HTMLElementTagNameMap["select"];
    "#ifin": HTMLElementTagNameMap["div"];
    "#imeas": HTMLElementTagNameMap["div"];
    "#itype": HTMLElementTagNameMap["div"];
    "#move-controls": HTMLElementTagNameMap["div"];
    "#swap-mode": HTMLElementTagNameMap["button"];
    "#move-cancel": HTMLElementTagNameMap["button"];
    "#iback": HTMLElementTagNameMap["button"];
    "#pop4": HTMLElementTagNameMap["div"];
    "#divider-title": HTMLElementTagNameMap["b"];
    "#divider-close": HTMLElementTagNameMap["button"];
    "#divider-dup": HTMLElementTagNameMap["button"];
    "#divider-remove": HTMLElementTagNameMap["button"];
    "#dgap0-l": HTMLElementTagNameMap["span"];
    "#dgap0": HTMLElementTagNameMap["input"];
    "#dgap1-l": HTMLElementTagNameMap["span"];
    "#dgap1": HTMLElementTagNameMap["input"];
    "#dmeas": HTMLElementTagNameMap["div"];
    "#divider-hint": HTMLElementTagNameMap["div"];
    "#topleft": HTMLElementTagNameMap["div"];
    "#menu-btn": HTMLElementTagNameMap["button"];
    "#menu": HTMLElementTagNameMap["div"];
    "#help-menu": HTMLElementTagNameMap["button"];
    "#support-menu": HTMLElementTagNameMap["a"];
    "#share-menu": HTMLElementTagNameMap["button"];
    "#toolbar": HTMLElementTagNameMap["div"];
    "#props-btn": HTMLElementTagNameMap["button"];
    "#add-furniture-btn": HTMLElementTagNameMap["button"];
    "#padd-kitchen": HTMLElementTagNameMap["div"];
    "#launch-wizard": HTMLElementTagNameMap["button"];
    "#topright": HTMLElementTagNameMap["div"];
    "#fitchip": HTMLElementTagNameMap["button"];
    "#score": HTMLElementTagNameMap["b"];
    "#plan-panel": HTMLElementTagNameMap["div"];
    "#score-sub": HTMLElementTagNameMap["div"];
    "#plan-title": HTMLElementTagNameMap["div"];
    "#plan-summary": HTMLElementTagNameMap["div"];
    "#plan-capacity": HTMLElementTagNameMap["div"];
    "#plan-warnings": HTMLElementTagNameMap["div"];
    "#specs": HTMLElementTagNameMap["div"];
    "#left-bar": HTMLElementTagNameMap["div"];
    "#left-rail": HTMLElementTagNameMap["nav"];
    "#left-bar-back": HTMLElementTagNameMap["button"];
    "#left-sections": HTMLElementTagNameMap["div"];
    "#left-bar-show": HTMLElementTagNameMap["button"];
    "#left-bar-hide": HTMLElementTagNameMap["button"];
    "#left-panel": HTMLElementTagNameMap["div"];
    "#left": HTMLElementTagNameMap["aside"];
    "#wardrobe-select": HTMLElementTagNameMap["select"];
    "#wardrobe-add": HTMLElementTagNameMap["button"];
    "#left-body": HTMLElementTagNameMap["div"];
    "#sliders": HTMLElementTagNameMap["div"];
    "#section-row": HTMLElementTagNameMap["div"];
    "#nseg": HTMLElementTagNameMap["div"];
    "#sec-minus": HTMLElementTagNameMap["button"];
    "#section-count": HTMLElementTagNameMap["span"];
    "#sec-plus": HTMLElementTagNameMap["button"];
    "#fins": HTMLElementTagNameMap["div"];
    "#hnds": HTMLElementTagNameMap["div"];
    "#open": HTMLElementTagNameMap["button"];
    "#reset-all": HTMLElementTagNameMap["button"];
    "#remove-wardrobe": HTMLElementTagNameMap["button"];
    "#bl": HTMLElementTagNameMap["div"];
    "#undo2": HTMLElementTagNameMap["button"];
    "#redo2": HTMLElementTagNameMap["button"];
    "#br": HTMLElementTagNameMap["div"];
    "#zoom-out": HTMLElementTagNameMap["button"];
    "#zoom-val": HTMLElementTagNameMap["span"];
    "#zoom-in": HTMLElementTagNameMap["button"];
    "#help-btn": HTMLElementTagNameMap["button"];
    "#help-panel": HTMLElementTagNameMap["div"];
    "#keys": HTMLElementTagNameMap["div"];
    "#qc": HTMLElementTagNameMap["span"];
    "#rank": HTMLElementTagNameMap["div"];
    "#lvl": HTMLElementTagNameMap["span"];
    "#xp": HTMLElementTagNameMap["span"];
    "#xpb": HTMLElementTagNameMap["i"];
    "#quests": HTMLElementTagNameMap["ul"];
    "#clock": HTMLElementTagNameMap["b"];
    "#wizard": HTMLElementTagNameMap["div"];
    "#wizard-size": HTMLElementTagNameMap["p"];
    "#close-wizard": HTMLElementTagNameMap["button"];
    "#need-short": HTMLElementTagNameMap["input"];
    "#jackets": HTMLElementTagNameMap["input"];
    "#need-long": HTMLElementTagNameMap["input"];
    "#coats": HTMLElementTagNameMap["input"];
    "#need-pants": HTMLElementTagNameMap["input"];
    "#need-folded": HTMLElementTagNameMap["input"];
    "#need-shoes": HTMLElementTagNameMap["input"];
    "#need-small": HTMLElementTagNameMap["input"];
    "#ideas-count": HTMLElementTagNameMap["span"];
    "#ideas-note": HTMLElementTagNameMap["p"];
    "#ideas": HTMLElementTagNameMap["div"];
    "#w": HTMLElementTagNameMap["input"];
    "#h": HTMLElementTagNameMap["input"];
    "#d": HTMLElementTagNameMap["input"];
    "#wv": HTMLElementTagNameMap["b"];
    "#hv": HTMLElementTagNameMap["b"];
    "#dv": HTMLElementTagNameMap["b"];
    "#item-bar": HTMLElementTagNameMap["div"];
    "#item-type-menu": HTMLElementTagNameMap["div"];
    "#ctx-menu": HTMLElementTagNameMap["div"];
}
/** DOM and global-event ownership for one editor. */
const activeEditors = new WeakMap<Document, HTMLElement | ShadowRoot>();
let nextEditorId = 0;
export const dropdowns = [['menu-btn', 'menu'], ['fitchip', 'plan-panel'], ['help-btn', 'help-panel']];
export function createEditorDom(root: HTMLElement | ShadowRoot) {
    const owner = root.ownerDocument;
    const view = owner.defaultView;
    if (!view)
        throw new Error('An editor needs a browser document.');
    const host = 'host' in root ? root.host as HTMLElement : root;
    const prefix = `wardrobe-${++nextEditorId}-`;
    const cleanup: (() => void)[] = [];
    let disposed = false;
    const activate = () => { if (!disposed)
        activeEditors.set(owner, root); };
    if (!activeEditors.has(owner))
        activate();
    for (const event of ['pointerdown', 'focusin']) {
        root.addEventListener(event, activate);
        cleanup.push(() => root.removeEventListener(event, activate));
    }
    const selector = (value: string) => value.replace(/#([\w-]+)/g, '[data-editor-id="$1"]');
    const setId = (element: HTMLElement, id: string) => { element.dataset.editorId = id; element.id = prefix + id; };
    const REFERENCES = ['for', 'aria-labelledby', 'aria-describedby', 'aria-controls'], URLS = ['fill', 'stroke', 'filter', 'clip-path', 'mask'];
    const ID_REFERENCES = '[for],[aria-labelledby],[aria-describedby],[aria-controls]';
    const URL_REFERENCES = '[fill*="url("],[stroke*="url("],[filter*="url("],[clip-path*="url("],[mask*="url("]';
    /** Scopes an element's id to this editor. */
    const scopeId = (element: HTMLElement) => { if (element.id && !element.dataset?.editorId) setId(element, element.id); };
    /** Scopes an element's references to ids (labels, ARIA) and its SVG url(#id) references to this editor. */
    const scopeReferences = (element: Element) => {
        for (const name of REFERENCES) {
            const value = element.getAttribute(name);
            if (value) {
                const scoped = value.split(/\s+/).map(id => id.startsWith(prefix) ? id : prefix + id).join(' ');
                if (scoped !== value) element.setAttribute(name, scoped);
            }
        }
        for (const name of URLS) {
            const value = element.getAttribute(name);
            if (value && value.includes('url(#')) {
                const scoped = value.replace(/url\(#([^)]+)\)/g, (_match, id) => `url(#${id.startsWith(prefix) ? id : prefix + id})`);
                if (scoped !== value) element.setAttribute(name, scoped);
            }
        }
    };
    /** Everything under `node` (and `node` itself when it is an element). */
    const scopeWithin = (node: Element | ShadowRoot | HTMLElement) => {
        if (node.nodeType === 1) { scopeId(node as HTMLElement); scopeReferences(node as Element); }
        for (const element of node.querySelectorAll<HTMLElement>('[id]')) scopeId(element);
        for (const element of node.querySelectorAll(ID_REFERENCES + ',' + URL_REFERENCES)) scopeReferences(element);
    };
    // Only what was added or changed since the last look is scoped: walking the whole editor on every lookup cost seconds
    // a frame once its panels held hundreds of decors. Without a MutationObserver (scripted documents) every lookup walks.
    const scopeChanges = (records: MutationRecord[]) => {
        for (const record of records) {
            if (record.type === 'childList') { for (const node of record.addedNodes) if (node.nodeType === 1) scopeWithin(node as Element); }
            else if (record.target.nodeType === 1) { scopeId(record.target as HTMLElement); scopeReferences(record.target as Element); }
        }
    };
    const Observer = (view as Window & typeof globalThis).MutationObserver;
    const changes = Observer ? new Observer(records => scopeChanges(records)) : null;
    changes?.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['id', ...REFERENCES, ...URLS] });
    if (changes) cleanup.push(() => changes.disconnect());
    const scopeAll = () => {
        for (const element of root.querySelectorAll<HTMLElement>('[id]')) scopeId(element);
        for (const element of root.querySelectorAll(ID_REFERENCES)) scopeReferences(element);
        for (const element of root.querySelectorAll(URL_REFERENCES)) scopeReferences(element);
    };
    /** Scopes what changed since the last call (synchronously, before a lookup), then forgets the scoping's own changes. */
    const normalizeIds = () => {
        if (!changes) { scopeAll(); return; }
        const pending = changes.takeRecords();
        if (pending.length) { scopeChanges(pending); changes.takeRecords(); }
    };
    scopeAll();
    changes?.takeRecords();
    // Window gestures continue outside the canvas; only the active editor receives them.
    const listeners = new Map<EventListenerOrEventListenerObject, Map<string, EventListener>>();
    const windowEvents = {
        addEventListener(event: string, handler: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) {
            const scoped: EventListener = value => {
                if (disposed)
                    return;
                const target = value.composedPath?.()[0] ?? value.target;
                if (event === 'pointerdown' && root.contains(target && 'nodeType' in target ? target as Node : null))
                    activate();
                if (/^(key|pointer)/.test(event) && activeEditors.get(owner) !== root)
                    return;
                const eventValue = new Proxy(value, { get(event, key) { if (key === 'target')
                        return target; const member = Reflect.get(event, key, event); return typeof member === 'function' ? member.bind(event) : member; } });
                if (typeof handler === 'function')
                    handler(eventValue);
                else
                    handler.handleEvent(eventValue);
            };
            let registered = listeners.get(handler);
            if (!registered)
                listeners.set(handler, registered = new Map());
            registered.set(event, scoped);
            view.addEventListener(event, scoped, options);
            cleanup.push(() => view.removeEventListener(event, scoped, options));
        },
        removeEventListener(event: string, handler: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions) {
            const scoped = listeners.get(handler)?.get(event);
            if (scoped)
                view.removeEventListener(event, scoped, options);
        }
    };
    const documentScope = {
        querySelector: <E extends Element = HTMLElement>(value: string): E | null => { normalizeIds(); return root.querySelector<E>(selector(value)); },
        querySelectorAll: <E extends Element = HTMLElement>(value: string): NodeListOf<E> => { normalizeIds(); return root.querySelectorAll<E>(selector(value)); },
        getElementById: (id: string): HTMLElement | null => { normalizeIds(); return root.querySelector<HTMLElement>(selector('#' + id)); },
        createElement: <K extends keyof HTMLElementTagNameMap>(tag: K) => owner.createElement(tag),
        createElementNS: (namespace: string, tag: string) => owner.createElementNS(namespace, tag),
        get activeElement() { return ('host' in root ? root.activeElement : null) || (root.contains(owner.activeElement) ? owner.activeElement : null); },
        get documentElement() { return host; },
        addEventListener: (type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => root.addEventListener(type, listener, options),
        removeEventListener: (type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions) => root.removeEventListener(type, listener, options)
    };
    const matchMedia = (query: string) => {
        if (!/(min|max)-width/.test(query))
            return view.matchMedia(query);
        const target = new EventTarget();
        const evaluate = () => {
            const min = query.match(/min-width:\s*(\d+)px/), max = query.match(/max-width:\s*(\d+)px/);
            return (!min || host.clientWidth >= Number(min[1])) && (!max || host.clientWidth <= Number(max[1]));
        };
        let matches = evaluate();
        const observer = new ResizeObserver(() => {
            const next = evaluate();
            if (next !== matches) {
                matches = next;
                target.dispatchEvent(new Event('change'));
            }
        });
        observer.observe(host);
        cleanup.push(() => observer.disconnect());
        return Object.defineProperty(target, 'matches', { get: () => matches }) as EventTarget & {
            readonly matches: boolean;
        };
    };
    function queryControl<K extends keyof EditorControls>(value: K): EditorControls[K];
    function queryControl<E extends HTMLElement = HTMLElement>(value: string): E;
    function queryControl(value: string): HTMLElement {
        const element = documentScope.querySelector<HTMLElement>(value);
        if (!element)
            throw new Error('Editor control is missing: ' + value);
        return element;
    }
    return {
        root, host, selector, setId, controlId: (element: HTMLElement) => element.dataset.editorId || element.id,
        $: queryControl, document: documentScope, window: windowEvents, matchMedia,
        /** For sharing: the share sheet, the clipboard and the address bar of the page the editor is in. */
        navigator: view.navigator, history: view.history,
        get width() { return host.clientWidth; }, get height() { return host.clientHeight; },
        dispose() {
            if (disposed)
                return;
            disposed = true;
            if (activeEditors.get(owner) === root)
                activeEditors.delete(owner);
            for (const fn of cleanup.reverse())
                fn();
        }
    };
}
export const getEditorElements = (dom: ReturnType<typeof createEditorDom>) => ({ app: dom.$('#app'), propsButton: dom.$('#props-btn'), pillMenu: dom.$('#pill-menu') });
/** Finds an optional control without throwing when a feature omitted it, supporting both real and mocked DOMs. */
export function optionalControl(
    dom: { $(value: string): HTMLElement; selector?(value: string): string; document?: { querySelector(selector: string): Element | null } },
    id: string,
): HTMLElement | null {
    if (dom.document?.querySelector && dom.selector) return dom.document.querySelector(dom.selector(id)) as HTMLElement | null;
    try { return dom.$(id); } catch { return null; }
}
