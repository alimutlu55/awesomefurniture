/**
 * One browser page in Node, for the tests that run the app as a browser does. The page itself (elements, events, shadow
 * roots, storage, address) is happy-dom's; what stands in here is only what that has not:
 *   - WebGL: a context that draws nothing. Three.js is all there, its renderer too, and asks this one instead of a graphics
 *     card; so what the scene holds, and what a tap on the picture hits, is real;
 *   - drawing on a 2D canvas, which leaves nothing;
 *   - layout: every element is as large as the window, and no observer of sizes ever speaks;
 *   - time: it passes only when the test lets it (`page.pause`), at once, and what falls due runs always in the same order.
 * The names a browser gives a script (`document`, `location`, `HTMLInputElement`) are Node's globals from the import on,
 * for the whole process: a test file runs in one of its own.
 */
import { Window } from 'happy-dom';

const WIDTH = 1280, HEIGHT = 800;
/** The time a person takes between two deeds (ms): the page has answered, and saved, before the next. */
const PAUSE = 3000;

/** Whatever is asked of it: a name in capitals is itself, as the constant it is, and any other a function that does nothing. */
const silent = (answers: Record<string, unknown>): Record<string, unknown> => new Proxy(answers, {
  get: (known, name) => name in known || typeof name !== 'string' ? known[name as string] : known[name] = /^[A-Z][A-Z0-9_]*$/.test(name) ? name : () => undefined,
});

/** The WebGL contexts that are open: made, and not given back. */
const contexts = new Set<object>();

function webgl(canvas: unknown) {
  const facts: Record<string, unknown> = { VERSION: 'WebGL 2.0', SHADING_LANGUAGE_VERSION: 'WebGL GLSL ES 3.00', SCISSOR_BOX: [0, 0, WIDTH, HEIGHT], VIEWPORT: [0, 0, WIDTH, HEIGHT] };
  const extensions: Record<string, unknown> = { EXT_color_buffer_float: {}, WEBGL_lose_context: { loseContext: () => contexts.delete(context) } };
  const makes = ['Buffer', 'Framebuffer', 'Program', 'Renderbuffer', 'Shader', 'Texture', 'VertexArray'].map(name => ['create' + name, () => ({})]);
  const context = silent({
    ...Object.fromEntries(makes), canvas, drawingBufferWidth: WIDTH, drawingBufferHeight: HEIGHT,
    getContextAttributes: () => ({ alpha: true, antialias: true }), isContextLost: () => false,
    getSupportedExtensions: () => Object.keys(extensions), getExtension: (name: string) => extensions[name] ?? null,
    getParameter: (name: string) => facts[name] ?? 16, getShaderPrecisionFormat: () => ({ precision: 23 }),
    checkFramebufferStatus: () => 'FRAMEBUFFER_COMPLETE', getShaderParameter: () => true, getShaderInfoLog: () => '', getProgramInfoLog: () => '',
    getProgramParameter: (_program: unknown, name: string) => name === 'LINK_STATUS' ? true : 0,
  });
  contexts.add(context);
  return context;
}

const pixels = (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });
const drawing = (canvas: unknown) => silent({
  canvas, createImageData: pixels, getImageData: (_x: number, _y: number, width: number, height: number) => pixels(width, height),
  createLinearGradient: () => silent({}), createRadialGradient: () => silent({}), measureText: (text: string) => ({ width: text.length * 7 }),
});

interface Timer { at: number; every?: number; run(): void }

/** Time that passes only in `wait`, and is drawn once each time: a frame costs a look through the whole page. */
function createClock() {
  const timers = new Map<number, Timer>(), frames = new Map<number, Run>();
  let now = 0, made = 0;
  type Run = (...given: unknown[]) => void;
  const start = (timer: Timer) => { timers.set(++made, timer); return made; };
  const stop = (id: number) => { timers.delete(id); };
  /** Lets every promise that can go on do so. */
  const settle = () => new Promise(done => { setImmediate(done); });
  /** Runs what falls due up to `end`, in the order of its time. */
  async function runTimers(end: number) {
    await settle();
    for (;;) {
      const next = [...timers].filter(([, timer]) => timer.at <= end).sort(([a, x], [b, y]) => x.at - y.at || a - b)[0];
      if (!next) break;
      const [id, timer] = next;
      now = Math.max(now, timer.at);
      if (timer.every) timer.at += timer.every; else timers.delete(id);
      timer.run();
      await settle();
    }
    now = end;
  }
  return {
    now: () => now,
    /** The timers and frames still to come. */
    get waiting() { return timers.size + frames.size; },
    names: {
      setTimeout: (run: Run, delay = 0, ...given: unknown[]) => start({ at: now + delay, run: () => run(...given) }), clearTimeout: stop,
      setInterval: (run: Run, every: number, ...given: unknown[]) => start({ at: now + every, every, run: () => run(...given) }), clearInterval: stop,
      requestAnimationFrame: (run: Run) => { frames.set(++made, run); return made; }, cancelAnimationFrame: (id: number) => { frames.delete(id); },
    },
    /** Lets `ms` pass, then draws the page. */
    async wait(ms: number) {
      const end = now + ms;
      await runTimers(end);
      const due = [...frames];
      frames.clear();
      for (const [, run] of due) run(now);
      await runTimers(end);
    },
  };
}

const clock = createClock();
const browser = new Window({ url: 'https://studio.test/', width: WIDTH, height: HEIGHT, console, settings: { disableJavaScriptFileLoading: true, handleDisabledFileLoadingAsSuccess: true, canvasAdapter: {
  getContext: ({ canvas }, kind) => (kind === 'webgl2' ? webgl(canvas) : kind === '2d' ? drawing(canvas) : null) as never,
  toDataURL: () => 'data:image/png;base64,', toBlob: (_canvas, done) => done(null),
} } });
const window = browser as unknown as globalThis.Window & typeof globalThis;
/** How the stylesheets draw an element. Slow, and wrong in one place: happy-dom 21 reads only the first step of a selector such as
 * `.a > .b` inside `:is()`, so the toolbar of a room without furniture counts as put away. */
const stylesOf = window.getComputedStyle.bind(window);

Object.assign(window, clock.names, {
  // The app only copies styles, onto the picture of a panel as it slides away: an element's own do for that.
  getComputedStyle: (element: HTMLElement) => element.style,
  fetch: (address: unknown) => { console.error('The page asked the network for ' + String(address)); return Promise.reject(new Error('No network in a test.')); },
});
for (const [size, names] of [[WIDTH, ['clientWidth', 'offsetWidth']], [HEIGHT, ['clientHeight', 'offsetHeight']]] as const) {
  for (const name of names) Object.defineProperty(window.HTMLElement.prototype, name, { get: () => size });
}
window.Element.prototype.getBoundingClientRect = () => new window.DOMRect(0, 0, WIDTH, HEIGHT);
Object.assign(window.Element.prototype, { setPointerCapture() {}, releasePointerCapture() {}, hasPointerCapture: () => false });
const focused = Object.getOwnPropertyDescriptor(window.ShadowRoot.prototype, 'activeElement')!.get!;
// A browser answers null where the focus is in another shadow root; happy-dom 21 fails there.
Object.defineProperty(window.ShadowRoot.prototype, 'activeElement', { get(this: ShadowRoot) { try { return focused.call(this) as unknown; } catch { return null; } } });
performance.now = clock.now;

/** Names Node has too, whose page's own the app must get. */
const PAGE_OWN = ['navigator', 'localStorage', 'sessionStorage', 'fetch', 'Event', 'CustomEvent', 'EventTarget', ...Object.keys(clock.names)];
for (const name of [...Object.getOwnPropertyNames(window).filter(name => !(name in globalThis)), ...PAGE_OWN]) {
  Object.defineProperty(globalThis, name, { configurable: true, get: () => window[name as never] });
}

/** Whether a person sees it: neither it nor anything round it is put away. */
function shown(element: Element) {
  const round: HTMLElement[] = [];
  for (let at: Node | null = element; at && at !== window.document; at = at instanceof window.ShadowRoot ? at.host : at.parentNode) if (at instanceof window.HTMLElement) round.push(at);
  return !round.some(at => at.hidden || at.inert) && stylesOf(element).visibility !== 'hidden' && round.every(at => stylesOf(at).display !== 'none');
}

/** Every element of the page, those of the shadow roots in it too. */
function elements(root: ParentNode, found: HTMLElement[] = []) {
  for (const element of root.children) {
    found.push(element as HTMLElement);
    if (element.shadowRoot) elements(element.shadowRoot, found);
    elements(element, found);
  }
  return found;
}

/** What a control is called: its label, or what is written on it. */
function nameOf(element: HTMLElement) {
  const label = element.matches('input,select,textarea') ? element.closest('label') ?? (element as HTMLInputElement).labels?.[0] : null;
  return (element.getAttribute('aria-label') ?? (label?.firstElementChild ?? label ?? element).textContent ?? '').replace(/\s+/g, ' ').trim();
}

const CONTROLS = { button: 'button,[role="menuitem"]', field: 'input,select,textarea', dialog: 'dialog,[role="dialog"]', picture: 'canvas' };

/** The page, and what a person does with it. A pause follows every deed. */
export const page = {
  window,
  /** What of the page still goes on: timers and frames to come, and WebGL contexts not given back. */
  get goesOn() { return { timers: clock.waiting, contexts: contexts.size }; },
  /** Lets time pass (ms), and draws the page at the end of it. */
  pause: (ms = PAUSE) => clock.wait(ms),
  /** Goes to `address` with nothing kept from before and shows `html` there. */
  open(address: string, html: string) {
    browser.happyDOM.setURL(new URL(address, 'https://studio.test/').href);
    window.localStorage.clear(); window.sessionStorage.clear();
    window.document.open(); window.document.write(html); window.document.close();
  },
  /** The shown controls of a kind that are called `name`: those of the dialog in front, where one keeps the rest away. */
  all(kind: keyof typeof CONTROLS, name: string | RegExp) {
    const there = elements(window.document), front = there.filter(element => element.matches('dialog[open],[aria-modal="true"]') && shown(element)).at(-1);
    return there.filter(element => element.matches(CONTROLS[kind]) && (front?.contains(element) ?? true))
      .filter(element => typeof name === 'string' ? nameOf(element) === name : name.test(nameOf(element))).filter(shown);
  },
  /** The first shown control of a kind that is called `name`; none is a failure that says what there is. */
  the(kind: keyof typeof CONTROLS, name: string | RegExp) {
    const found = this.all(kind, name)[0];
    if (!found) throw new Error(`No ${kind} "${name}" is shown. Shown: ${this.all(kind, /./).map(nameOf).join(' | ')}`);
    return found;
  },
  async press(name: string | RegExp) {
    const button = this.the('button', name) as HTMLButtonElement;
    if (button.disabled) throw new Error(`"${name}" cannot be pressed now.`);
    point(button, 'pointerdown'); button.focus(); point(button, 'pointerup'); button.click();
    await this.pause();
  },
  /** Types `value` in a field and leaves it. */
  async type(name: string | RegExp, value: string) {
    const field = this.the('field', name) as HTMLInputElement;
    field.focus(); field.value = value;
    for (const kind of ['input', 'change']) field.dispatchEvent(new window.Event(kind, { bubbles: true, composed: true }));
    field.blur();
    await this.pause();
  },
  /** Presses a key where the keyboard is. */
  async key(key: string, held: KeyboardEventInit = {}) {
    let at = window.document.activeElement ?? window.document.body;
    while (at.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
    for (const kind of ['keydown', 'keyup']) at.dispatchEvent(new window.KeyboardEvent(kind, { key, bubbles: true, composed: true, cancelable: true, ...held }));
    await this.pause();
  },
  /** Taps an element at a place given in parts of its width and height. */
  async tap(element: HTMLElement, at: { x: number; y: number }) {
    for (const kind of ['pointermove', 'pointerdown', 'pointerup', 'click']) point(element, kind, at);
    await this.pause();
  },
  /** The page is left: the tab closes, or goes to another address. */
  async leave() {
    window.dispatchEvent(new window.Event('beforeunload', { cancelable: true }));
    window.dispatchEvent(new window.Event('pagehide'));
    await this.pause(0);
  },
};

function point(element: HTMLElement, kind: string, at = { x: .5, y: .5 }) {
  element.dispatchEvent(new window.PointerEvent(kind, { bubbles: true, composed: true, cancelable: true, clientX: at.x * WIDTH, clientY: at.y * HEIGHT,
    pointerId: 1, pointerType: 'mouse', isPrimary: true, buttons: kind === 'pointerdown' ? 1 : 0 }));
}
