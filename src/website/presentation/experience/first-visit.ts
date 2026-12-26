import type { WardrobeJourney } from './welcome';
import { startOptions } from './start-options';
import { translate } from '../../../kit/presentation/i18n/language';
import type { createEditorLifetime } from '../../../kit/presentation/viewport/editor-lifetime.js';
import type { FurnitureOffer } from '../../../furniture/domain/furniture-offer';
import type { SpecOffer } from '../../../spec/application/spec-offer';
import type { ProjectDocument } from '../../../design/domain/project/project';
import { starterLayouts } from '../../../ideas/application/projects/starter-layouts';
import type { BuildInBackground } from '../../../spec/presentation/spec-worker-client';
import { gallery, type Layout } from './gallery';

interface Ports {
  designId: string | undefined;
  app: HTMLElement;
  lifetime: ReturnType<typeof createEditorLifetime>;
  offer: FurnitureOffer;
  spec: SpecOffer;
  buildInBackground: BuildInBackground;
  brand: string;
  auto: boolean;
  replace(project: ProjectDocument): void;
  snapshot(): string;
  sketch: (() => void) | undefined;
  signIn: (() => void) | undefined;
  toast(message: string): void;
}

export function firstVisit(p: Ports) {
  const { app, lifetime, offer } = p;
  const rooms = starterLayouts(p.spec, p.auto);
  if (!rooms.length) return;
  const page = app.ownerDocument;
  const panel = page.createElement('div');
  lifetime.cleanup(() => panel.remove());
  let plan: (flow: WardrobeJourney) => void;
  /** The question stands over a view that holds nothing yet, which is hidden for as long (first-visit.css). It says so itself, on the
   * root: a style that looks for the question in the page (`:has`) is looked at again late in Safari 26, and the room that
   * was picked stayed hidden for 25 seconds. */
  const asking = (now: boolean) => { app.classList.toggle('asking-start', now); };
  function close() { asking(false); panel.remove(); }
  const starts = {
    ...(p.signIn && { signIn: p.signIn }),
    skip: close,
    ...(p.sketch && { sketch: () => { close(); p.sketch?.(); } }),
  };
  // The card never intercepts an action on the studio behind it.
  lifetime.listen(app, 'pointerdown', (event: PointerEvent) => {
    if (app.classList.contains('asking-start') && !panel.contains(event.target as Node)) close();
  }, true);
  function choose() {
    startOptions(panel, { ...starts, layouts: browse, plan: () => {
      close();
      plan({ brand: p.brand, back: choose });
    } });
    app.append(panel);
    asking(true);
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-label',panel.querySelector('h1')!.textContent!);
    panel.tabIndex = -1;
    panel.onkeydown = event => {
      if (event.key === 'Escape') { event.stopPropagation(); close(); }
    };
    panel.focus({preventScroll:true});
  }
  function browse() {
    asking(false);
    gallery(panel, rooms, offer.rooms, p.brand, pick, { ...starts, choices: choose });
    showPanel(choose);
  }
  function showPanel(back: () => void) {
    app.append(panel);
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-label',panel.querySelector('h1')!.textContent!);
    panel.scrollTop = 0;
    panel.onkeydown = event => {
      if (event.key === 'Escape') { event.stopPropagation(); back(); }
      if (event.key !== 'Tab') return;
      const buttons = [...panel.querySelectorAll('button')].filter(b => b.offsetWidth);
      const first = buttons[0], last = buttons.at(-1);
      if (event.shiftKey && (event.target === first || event.target === panel)) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && event.target === last) { event.preventDefault(); first?.focus(); }
    };
    panel.tabIndex = -1;
    panel.focus({preventScroll:true});
  }
  async function pick(layout: Layout) {
    if (panel.inert) return;
    panel.inert = true;
    panel.setAttribute('aria-busy','true');
    const before = p.snapshot();
    const result = await p.buildInBackground({ ...layout.item.spec, name: translate(layout.label) }, p.spec);
    panel.inert = false;
    panel.removeAttribute('aria-busy');
    if (lifetime.disposed || !panel.isConnected) return;
    if (!result?.ok || before !== p.snapshot()) {
      close();
      p.toast('Could not open this layout. Your current design is unchanged.');
      return;
    }
    close();
    p.replace(result.project);
  }
  return {
    open(owned: typeof plan, force = false) {
      const seen = p.designId && 'furnidraw:started:' + p.designId;
      if (seen && !force) {
        try {
          if (localStorage.getItem(seen)) return;
          localStorage.setItem(seen, '1');
        } catch { /* The studio also works without storage. */ }
      }
      plan = owned;
      choose();
    },
    close,
  };
}
