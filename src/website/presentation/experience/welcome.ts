import { wardrobeSteps } from './wardrobe-steps';
import type { SceneReport } from '../../../spec/application/describe-scene';
export interface WardrobeJourney {
  brand: string;
  back(): void;
}
import { welcomeSize } from './welcome-size';
import { POSSESSIONS, possessionIcon } from '../../../design/domain/wardrobe/possessions';
import { PERSONAS, SPACES, countBelongings, personaBelongings, space as spaceById, type Belongings, type Space } from './spaces';
import { spaceArt } from './space-art';
import { mountMobileSheet } from '../../../kit/presentation/mobile-sheet.js';
import { createPageHead, pageTop } from '../../../kit/presentation/page-head';
import { animateMobileSheetClose } from '../../../kit/presentation/mobile-sheet-motion.js';
import type { ExperienceDocument, ExperienceLifetime } from './lifetime.ports';
import { createLoadingPlaceholder, paintLoading } from '../../../kit/presentation/components/loading-state';
import { besideRoom } from '../../../kit/presentation/panel-over-room';
import type { TrackEvent } from '../../../usage/application/analytics-port';

export interface WelcomePorts {
  /** The editor's own element. */
  readonly container: HTMLElement;
  /** What the editor's panels stand in: the welcome is one of them. */
  readonly panels: HTMLElement;
  readonly document: ExperienceDocument;
  readonly lifetime: ExperienceLifetime;
  /** The page's window, for observing the welcome's size. */
  readonly view: (Window & typeof globalThis) | null;
  /** Matches while panels are docked beside the view (desktop): the sheet's drag gestures are off then. */
  readonly docked: { readonly matches: boolean };
  /** Shows the space in 3D beside the welcome, its wardrobes still empty. */
  preview(space: Space): { error: string } | { sizes: readonly import('../../../spec/application/describe-scene').WardrobeReport[] };
  manual(space: Space): void;
  turn(angle: number): void;
  review(space: Space, belongings: Belongings): Promise<{ ok: true; report: SceneReport; accept(): void } | { ok: false; message: string }>;
  /** Starts building ahead, so Build answers at once. */
  prepare(space: Space, belongings: Belongings): void;
  /** Builds the design and shows it going together; answers why not when it cannot be built. */
  build(space: Space, belongings: Belongings): Promise<{ ok: true; report?: never; accept?: never } | { ok: false; message: string }>;
  /** The person closes it: back to the design as it was. */
  skip(): void;
  /** Where the welcome is drawn changed: the editor keeps the room in view beside or above it. */
  layout(rect: DOMRect | null, instant?: boolean): void;
  /** Product analytics: where people stop in the welcome, and what they build. */
  readonly track?: TrackEvent | undefined;
}

const icon = (path: string) => '<svg class="xp-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const BUSY = ['Measuring the space…', 'Planning layouts…', 'Fitting shelves…', 'Checking the layout…'];
const TITLES = { review: 'Your wardrobe', space: 'Space & size', things: 'What goes inside?', building: 'Building your wardrobe' } as const;

/**
 * The welcome, one of the editor's panels (a sheet on phones, beside the view on desktop): where the wardrobe
 * will live, what goes inside, then Build. The room shows in 3D as a space is chosen; the design is planned by
 * Auto design for exactly what was counted, built ahead while the person counts, and assembled in front of them.
 */
export function createWelcome(ports: WelcomePorts) {
  const { document: doc, lifetime } = ports, listen = lifetime.listen;
  let step: keyof typeof TITLES = 'space', chosen: Space = SPACES[0]!, persona = 'everyday', belongings = personaBelongings(persona);
  let journey: WardrobeJourney | undefined;
  let guided: ReturnType<typeof wardrobeSteps> | undefined;
  let accept: (() => void) | undefined;
  let open = false, prepareTimer: unknown = null, openedAt = 0, previewed = new Set<string>();
  const track: TrackEvent = ports.track ?? (() => {});
  /** Closed without building: back to the design as it was. */
  function dismiss() {
    if (open && step !== 'building') track('welcome_skipped', { abandoned_at_step: step === 'things' ? 'things' : 'space', space_id: chosen.id, time_spent_ms: Date.now() - openedAt, manual: false });
    close(); ports.skip();
  }
  const root = doc.createElement('div');
  root.className = 'pop editor-panel xp-welcome';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'New design');
  root.tabIndex = -1;
  root.innerHTML = `<div class="ph"><b class="xp-title"></b><span class="pbtns"><button type="button" class="xp-close" aria-label="Close" title="Close">×</button></span></div>
    <div class="xp-step" data-step="space">
      <div class="xp-spaces" role="radiogroup" aria-label="Space">${SPACES.map(s => `<button type="button" class="xp-space" role="radio" title="${esc(s.line)}" data-space="${s.id}" aria-checked="false">
        ${spaceArt(s.id)}<b>${esc(s.name)}</b></button>`).join('')}</div>
      <div class="xp-size"></div>
    </div>
    <div class="xp-step" data-step="things" hidden>
      <div class="xp-personas" role="radiogroup" aria-label="Start from"><button type="button" role="radio" data-persona="custom" hidden>My counts</button>
        ${PERSONAS.map(p => `<button type="button" role="radio" data-persona="${p.id}" aria-checked="false">${esc(p.name)}</button>`).join('')}</div>
      <ul class="xp-things">${POSSESSIONS.map(p => `<li class="xp-thing" data-thing="${p.key}">${icon(possessionIcon(p))}<span>${esc(p.label)}</span>
        <div class="xp-count"><button type="button" data-step-by="-1" aria-label="Fewer ${esc(p.label.toLowerCase())}">−</button>
        <input type="number" inputmode="numeric" min="0" max="${p.need.max}" aria-label="${esc(p.label)}"><button type="button" data-step-by="1" aria-label="More ${esc(p.label.toLowerCase())}">+</button></div></li>`).join('')}</ul>
    </div>
    <div class="xp-step xp-building" data-step="building" hidden>
      <div class="xp-loom" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><p class="xp-lede xp-busy" role="status" aria-live="polite"></p>
    </div>
    <p class="xp-problem" role="alert" hidden></p>
    <div class="xp-foot">
      <button type="button" class="xp-manual">Edit manually</button>
      <span class="xp-total" aria-live="polite"></span>
      <button type="button" class="xp-back">Back</button><button type="button" class="xp-next"></button>
    </div>`;
  ports.panels.append(root);
  const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector(s) as T;
  const $$ = <T extends Element = HTMLElement>(s: string) => [...root.querySelectorAll(s)] as T[];
  $('.xp-loom').replaceWith(createLoadingPlaceholder(doc, 'Planning your wardrobe…', 'canvas'));
  // The editor's own sheet: a handle to drag it up or down (down closes it), the same heights as every panel.
  const page = createPageHead(doc, () => { if ($('.xp-back').hidden) dismiss(); else back(); });
  root.prepend(pageTop(doc, page.host));
  mountMobileSheet({ document: doc, lifetime, panel: root, name: 'New design', close: () => { dismiss(); }, bottom: true, scene: ports.container, docked: ports.docked });

  const size = welcomeSize($('.xp-size'));
  let custom: Belongings | undefined;
  let template = chosen;
  const edited = new Map<string, Space>();
  function choose(space: Space) {
    template = chosen = space;
    const preview = ports.preview(space);
    if ('error' in preview) { size.show([]); problem(preview.error); return; }
    $('.xp-problem').hidden = true;
    size.show(preview.sizes);
    const previous = edited.get(space.id);
    if (previous) { size.restore(previous); measure(); }
    render();
  }
  function measure() {
    const next = size.read(template);
    if (!next) { problem('Enter a positive number for each measurement.'); return false; }
    if (JSON.stringify(next) !== JSON.stringify(chosen)) {
      const preview = ports.preview(next);
      if ('error' in preview) { problem(preview.error); return false; }
      size.sync(preview.sizes);
      chosen = next;
      edited.set(template.id, next);
    }
    $('.xp-problem').hidden = true;
    return true;
  }
  listen(root, 'change', e => {
    const field = e.target as HTMLInputElement;
    if (field.dataset.axis) { field.dataset.edited = ''; measure(); }
  });

  function render() {
    $('.xp-title').textContent = TITLES[step];
    page.show(TITLES[step], step === 'things' ? TITLES.space : undefined);
    page.button.hidden = step === 'building';
    for (const el of $$('.xp-step')) el.hidden = el.dataset.step !== step;
    for (const b of $$('.xp-space')) b.setAttribute('aria-checked', String(b.dataset.space === chosen.id));
    for (const b of $$('[data-persona]')) b.setAttribute('aria-checked', String(b.dataset.persona === persona));
    for (const li of $$('.xp-thing')) {
      const input = li.querySelector('input')!, value = String(belongings[li.dataset.thing!] ?? 0);
      if (input.value !== value && doc.activeElement !== input) input.value = value;
      li.classList.toggle('none', !(belongings[li.dataset.thing!] ?? 0));
    }
    const total = countBelongings(belongings);
    $('.xp-total').textContent = step === 'things' ? `${total} ${total === 1 ? 'item' : 'items'}` : '';
    $('.xp-back').hidden = step !== 'things' && !guided;
    // Beside the room the way back is at the top.
    $('.xp-back').classList.toggle('sheet-only', !guided);
    $('.xp-manual').hidden = step !== 'space' || !!guided;
    $('.xp-next').textContent = step === 'space' ? 'Plan storage' : 'Build';
    $('.xp-foot').hidden = step === 'building';
    root.dataset.step = step;
    guided?.render(step);
  }
  function go(next: typeof step) {
    step = next;
    $('.xp-problem').hidden = true;
    render();
    root.scrollTop = 0;
    guided?.reset();
    if (next === 'things') warm(0);
    queueLayout();
  }
  /** One step back. */
  function back() {
    if (step === 'space' && journey) { const { back: leave } = journey; dismiss(); leave(); }
    else if (step === 'review') { accept = undefined; ports.preview(chosen); go('things'); }
    else go('space');
  }
  /** Builds the current choice ahead, a moment after the counting stops. */
  function warm(delay = 450) {
    lifetime.cancelTimeout(prepareTimer);
    prepareTimer = lifetime.timeout(() => ports.prepare(chosen, belongings), delay);
  }
  function setCount(key: string, value: number) {
    const p = POSSESSIONS.find(x => x.key === key);
    if (!p) return;
    belongings = { ...belongings, [key]: Math.max(0, Math.min(p.need.max, Math.round(Number.isFinite(value) ? value : 0))) };
    custom = belongings; persona = 'custom';
    $('[data-persona=custom]').hidden = false;
    render();
    warm();
  }
  async function build() {
    if (step === 'building') return;
    if (!countBelongings(belongings)) { problem('Count at least one thing to plan for.'); return; }
    go('building');
    let k = 0;
    const busy = $('.xp-busy'), tick = () => { if (step === 'building') { busy.textContent = BUSY[k++ % BUSY.length]!; lifetime.timeout(tick, 1100); } };
    tick();
    try {
      await paintLoading(root);
      const active = guided;
      const result = await (active ? ports.review(chosen, belongings) : ports.build(chosen, belongings));
      if (!open || guided !== active) return;
      track('welcome_built', { space_id: chosen.id, persona_id: persona || 'custom', total_belongings: countBelongings(belongings), build_ok: result.ok,
        duration_ms: Date.now() - openedAt });
      if (result.ok) {
        if (guided && result.accept) {
          accept = result.accept;
          guided.summary(result.report);
          go('review');
        } else close();
        return;
      }
      go('things'); problem(result.message);
    } catch {
      go('things'); problem('Your wardrobe could not be built. Please try again.');
    }
  }
  function problem(message: string) {
    const p = $('.xp-problem');
    p.textContent = message;
    p.hidden = false;
    p.scrollIntoView({ block: 'center' });
  }

  listen(root, 'click', e => {
    const target = e.target as HTMLElement;
    const card = target.closest<HTMLElement>('.xp-space');
    if (card) { if (card.dataset.space !== template.id) choose(spaceById(card.dataset.space!)); previewed.add(template.id); return; }
    const chip = target.closest<HTMLElement>('[data-persona]');
    if (chip) { persona = chip.dataset.persona!; belongings = persona === 'custom' && custom ? custom : personaBelongings(persona); render(); warm(); return; }
    if (target.closest('.xp-next')) {
      if (step === 'space') { if (!measure()) return; track('welcome_space_selected', { space_id: chosen.id, previewed_spaces_count: previewed.size }); go('things'); }
      else if (step === 'review' && accept && journey) {
        accept(); close();
      } else void build();
      return;
    }
    if (target.closest('.xp-back')) { back(); return; }
    if (target.closest('.xp-manual') && measure()) {
      track('welcome_skipped', { abandoned_at_step: 'space', space_id: chosen.id, time_spent_ms: Date.now() - openedAt, manual: true });
      close(); ports.manual(chosen);
    }
    if (target.closest('.xp-close') && step !== 'building') { dismiss(); }
  });
  // − and + count on each tap; held down, they repeat, faster the longer they are held.
  let hold: unknown = null;
  const release = () => { lifetime.cancelTimeout(hold); hold = null; };
  listen(root, 'pointerdown', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-step-by]');
    if (!b) return;
    e.preventDefault();
    const key = b.closest<HTMLElement>('.xp-thing')!.dataset.thing!, by = Number(b.dataset.stepBy);
    let wait = 380, repeats = 0;
    const bump = () => { setCount(key, (belongings[key] ?? 0) + by * (repeats > 12 ? 5 : 1)); repeats++; hold = lifetime.timeout(bump, wait); wait = Math.max(45, wait * .78); };
    bump();
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) listen(root, type, release);
  listen(root, 'keydown', e => {
    const k = e as KeyboardEvent, b = (k.target as HTMLElement).closest?.<HTMLElement>('[data-step-by]');
    if (b && (k.key === 'Enter' || k.key === ' ')) { k.preventDefault(); const key = b.closest<HTMLElement>('.xp-thing')!.dataset.thing!; setCount(key, (belongings[key] ?? 0) + Number(b.dataset.stepBy)); }
    if (guided) {
      k.stopPropagation();
      if (k.key === 'Tab') {
        const controls = [...root.querySelectorAll<HTMLElement>('button:enabled,input,summary')].filter(b => b.offsetWidth);
        const first = controls[0], last = controls.at(-1);
        if (k.shiftKey && (k.target === first || k.target === root)) { k.preventDefault(); last?.focus(); }
        if (!k.shiftKey && k.target === last) { k.preventDefault(); first?.focus(); }
      }
    }
    // Beside the room Escape is the way back (page-head.ts).
    if (k.key === 'Escape' && step !== 'building' && (guided || !besideRoom(root))) { dismiss(); }
  });
  listen(root, 'input', e => {
    const input = e.target as HTMLInputElement, row = input.closest<HTMLElement>('.xp-thing');
    if (input.dataset.axis) input.dataset.edited = '';
    if (row && input.value !== '') setCount(row.dataset.thing!, Number(input.value));
  });
  listen(root, 'focusout', e => { if ((e.target as HTMLElement).matches('.xp-thing input')) render(); });

  let layoutFrame: unknown = null;
  function queueLayout() {
    lifetime.cancelFrame(layoutFrame);
    if (guided) {
      ports.layout(open ? guided.panel.getBoundingClientRect() : null, true);
      return;
    }
    layoutFrame = lifetime.frame(() => ports.layout(open ? root.getBoundingClientRect() : null));
  }
  const Observer = ports.view?.ResizeObserver;
  const layoutObserver = Observer ? lifetime.observe(new Observer(queueLayout), root) : undefined;
  // Panels replace one another: another panel opening closes the welcome, as closing it would.
  const Mutations = ports.view?.MutationObserver;
  if (Mutations) lifetime.observe(new Mutations(() => { if (open && !root.classList.contains('show') && step !== 'building') { dismiss(); } }), root,
    { attributes: true, attributeFilter: ['class'] });

  function show(trigger: 'initial_empty_design' | 'menu_plan_from_owned' = 'initial_empty_design', flow?: WardrobeJourney) {
    if (open) return;
    journey = flow;
    if (flow) {
      guided = wardrobeSteps(root, ports.container, flow.brand, ports.turn);
      layoutObserver?.observe(guided.panel);
    }
    open = true; openedAt = Date.now(); previewed = new Set([chosen.id]);
    track('welcome_opened', { trigger });
    step = 'space';
    render();
    root.dataset.sheetPosition = 'expanded';
    root.classList.add('show');
    ports.container.classList.add('xp-welcoming');
    choose(template);
    queueLayout();
    root.focus({ preventScroll: true });
  }
  function close() {
    if (!open) return;
    open = false;
    release();
    lifetime.cancelTimeout(prepareTimer);
    step = 'space';
    if (guided) {
      layoutObserver?.unobserve(guided.panel);
      guided.dispose(); guided = undefined; journey = undefined; accept = undefined;
    } else animateMobileSheetClose(root);
    root.classList.remove('show');
    ports.container.classList.remove('xp-welcoming');
    ports.layout(null);
  }
  return { open: show, close, isOpen: () => open, dispose() { root.remove(); } };
}
