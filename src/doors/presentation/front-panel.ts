import { frontCapabilities, type FrontCapabilities } from '../domain/front-capabilities';
import { madeIn } from '../../catalogue/domain/wardrobe/front-style-items';
import { fittingFront } from '../../furniture/domain/drawings/drawer-fronts';
import { frontGrips, madeFrontLeaf } from '../../furniture/domain/wardrobe/made-fronts';
import { frontStyle, madeStyle, resolveFronts } from '../../furniture/domain/wardrobe/front-styles';
import { resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import { findDecor } from '../../catalogue/domain/materials/decor-catalog';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { fittingCapabilities, type FittingCapabilities } from '../../furniture/domain/part-capabilities';
import type { ItemEdit } from '../../furniture/application/commands/command-types';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { createFrontHandlePanel } from '../../furniture/presentation/front-handle-panel';
import { styleRow } from '../../furniture/presentation/front-style-cards';
import { scopeBar } from '../../furniture/presentation/leaf-popover-cards';
import { createLeafPopovers } from './leaf-popovers';
import { bindPanelTabs } from '../../kit/presentation/panel-tabs';

type Look = Partial<Pick<FrontCapabilities | FittingCapabilities, 'style' | 'handle'>>;
type LeafPopovers = ReturnType<typeof createLeafPopovers>;
type StyleArgs = Parameters<LeafPopovers['leafStylePopover']>;
export interface DoorFrontCommands {
  readonly setLeafStyle: StyleArgs[3];
  readonly setLeafDecor: StyleArgs[4];
  readonly setFrontType: NonNullable<StyleArgs[5]>;
  readonly setLeafHandle: Parameters<LeafPopovers['leafHandlePopover']>[3];
}

/**
 * Front: one chosen front's style and handle, as the piece's Fronts panel has them for all of them. The same panel for a
 * door and for the front a fitting carries (a drawer's, a pull-out's), with a tab for each of the two the front takes.
 */
export function createFrontPanels({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createFrontPanels');
  const { leafStylePopover, leafHandlePopover } = createLeafPopovers({ studioCtx });
  const { frontHandlePanel } = createFrontHandlePanel({ studioCtx });

  /** The two pages under their tabs. Each is drawn anew as it is shown, since a style that is its own grip takes the handle
   * away and a door made a fixed panel has none; `can` is asked again after each change, and one page alone has no tabs. */
  function tabbed(doc: Document, can: () => Look, draw: (changed: () => void) => { style(): HTMLElement; handle(): HTMLElement }): HTMLElement {
    const panel = doc.createElement('div'), head = doc.createElement('div'), list = doc.createElement('div');
    panel.className = 'front-panel'; head.className = 'hp-head bar-top'; list.className = 'hp-tabs bar-tabs';
    list.setAttribute('role', 'tablist'); list.setAttribute('aria-label', 'Fronts');
    const names = ['Style', 'Handle'], tabs = names.map(name => {
      const tab = doc.createElement('button');
      tab.type = 'button'; tab.setAttribute('role', 'tab'); tab.textContent = name; tab.dataset.frontTab = name.toLowerCase();
      return tab;
    });
    const pages = names.map(name => {
      const page = doc.createElement('div');
      page.setAttribute('role', 'tabpanel'); page.setAttribute('aria-label', name);
      return page;
    });
    const follow = () => {
      const { style, handle } = can();
      [style, handle].forEach((takes, i) => { tabs[i]!.hidden = !takes; });
      head.hidden = !style || !handle;
    };
    const drawn = draw(follow);
    const { start } = bindPanelTabs(tabs, pages, { shown: index => pages[index]!.replaceChildren(index ? drawn.handle() : drawn.style()) });
    list.append(...tabs); head.append(list); panel.append(head, ...pages);
    follow();
    start();
    return panel;
  }

  /** The style of the front a fitting carries. */
  function fittingStylePanel(doc: Document, design: EditorDesign, bay: number, index: number, edit: (change: ItemEdit) => void): HTMLElement {
    const wrap = doc.createElement('div'), offered = studioCtx.offered('front-styles').map(entry => entry.item);
    wrap.className = 'leaf-panel';
    const render = () => {
      const own = design.secs[bay]?.[index]?.style, active = own ?? resolveFronts(studioCtx, design).style, front = fittingFront(studioCtx, design, bay, index);
      const def = frontStyle(studioCtx, active) ?? madeStyle(studioCtx, design), current = findDecor(studioCtx, front?.decorId ?? resolveMaterials(design).frontDecorId);
      wrap.innerHTML = scopeBar(!!own, 'this front')
        + styleRow(offered, def, active, current && { current, shapes: front ? [madeFrontLeaf(front)] : [] }, !!current && !madeIn(def, current));
      wrap.querySelector<HTMLButtonElement>('[data-leaf-reset]')?.addEventListener('click', () => { edit({ style: null }); render(); });
      for (const b of wrap.querySelectorAll<HTMLButtonElement>('[data-style-key]')) b.onclick = () => { edit({ style: b.dataset.styleKey! }); render(); };
    };
    render();
    return wrap;
  }

  /** A chosen door's Front: its type and style, and its handle. A door made another type may take another key. */
  function doorFrontPanel(doc: Document, design: EditorDesign, key: string, commands: DoorFrontCommands): HTMLElement {
    let at = key;
    return tabbed(doc, () => frontCapabilities(studioCtx, design, at) ?? {}, changed => ({
      style: () => leafStylePopover(doc, design, at, commands.setLeafStyle, commands.setLeafDecor, (from, type) => {
        const next = commands.setFrontType(from, type);
        if (next) { at = next; changed(); }
        return next;
      }),
      handle: () => leafHandlePopover(doc, design, at, commands.setLeafHandle),
    }));
  }

  /** The Front of a fitting that carries its own (a drawer, a pull-out, a dishwasher's). */
  function fittingFrontPanel(doc: Document, design: EditorDesign, bay: number, index: number, edit: (change: ItemEdit) => void): HTMLElement {
    const front = () => fittingFront(studioCtx, design, bay, index);
    return tabbed(doc, () => fittingCapabilities(studioCtx, design, bay, index) ?? {}, () => ({
      style: () => fittingStylePanel(doc, design, bay, index, edit),
      handle: () => frontHandlePanel(doc, design, {
        noun: 'this front',
        own: () => design.secs[bay]?.[index]?.handle,
        set: handle => edit({ handle }),
        grips: () => { const f = front(); return !!f && frontGrips(studioCtx, design, f); },
        solid: () => findDecor(studioCtx, front()?.decorId ?? resolveMaterials(design).frontDecorId)?.category !== 'glass_mirror',
      }),
    }));
  }
  return { doorFrontPanel, fittingFrontPanel };
}
