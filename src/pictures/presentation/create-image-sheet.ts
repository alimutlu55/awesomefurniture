import type { createEditorLifetime } from '../../kit/presentation/viewport/editor-lifetime.js';
import { createLoadingState } from '../../kit/presentation/components/loading-state';
import { bindLoadingImage } from '../../kit/presentation/components/loading-image';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { DEFAULT_STYLE, IMAGE_DAYS, type DesignImageRequest, type RenderStyle } from '../application/projects/design-image';
import { renderCategory } from '../application/projects/configuration-summary';
import { createDecorSwatchReferences } from './decor-swatch-references';
import { isDebugMode } from './design-image-client';
import { DesignImageUserError, designImageErrorMessage } from './design-image-errors';
import { createDesignImageReferences } from './design-image-references';
import { trapDialogFocus } from './dialog-focus';
import { IMAGE_LOOKS, lookName } from './image-looks';
import type { DesignImageOrder } from './your-images';

/** The design as it is now: what an image is made from, and what it looks like in the editor (a picture's address). */
export interface CapturedDesign { readonly request: DesignImageRequest; readonly picture: string | null }

interface Ports {
  readonly studioCtx: StudioContext;
  readonly page: Document;
  readonly lifetime: ReturnType<typeof createEditorLifetime>;
  capture(): CapturedDesign;
  /** The person orders this image. */
  create(order: DesignImageOrder): void;
  /** The person asks for the images they have. */
  toImages(): void;
  /** Opens the editor's Add furniture sheet, offered in place of an image when the design is empty. */
  addFurniture(): void;
}

const svg = (path: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;

/** "Create image": a sheet over the editor with the person's own design on top, the looks an image can have, and the button
 * that orders one. On a computer the same sheet stands in the middle. */
export function createImageSheet({ studioCtx, page, lifetime, capture, create, toImages, addFurniture }: Ports) {
  requireStudioCtx(studioCtx, 'createImageSheet');
  const { loadDecorSwatches } = createDecorSwatchReferences({ studioCtx });
  const overlay = page.createElement('div');
  overlay.className = 'ai-overlay';
  overlay.hidden = true;
  overlay.innerHTML = '<div class="ai-sheet" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="ai-sheet-title">'
    + `<div class="ai-design"><img alt="" hidden><i class="ai-grip" aria-hidden="true"></i><span>Your design</span></div>`
    + `<button type="button" class="ai-close" aria-label="Close dialog">${svg('M6 6 18 18M18 6 6 18')}</button>`
    + '<div class="ai-choice"><h2 id="ai-sheet-title">Choose a look</h2>'
    + '<div class="ai-looks" role="radiogroup" aria-labelledby="ai-sheet-title">'
    + IMAGE_LOOKS.map(({ style, sample }) => `<button type="button" role="radio" class="ai-look" data-style="${style}"><img src="${sample}" alt="">${svg('m6 12.5 4 4 8-9')}${lookName(style)}</button>`).join('')
    + '</div><p class="ai-error" role="alert" hidden></p>'
    + '<button type="button" class="ai-go ai-create"><span>Create image</span> <span class="ai-cost" translate="no" hidden></span></button>'
    + '<button type="button" class="ai-go ai-add-furniture" hidden>Add furniture</button>'
    + `<p class="ai-promise"><span>Takes about a minute. Kept for ${IMAGE_DAYS} days in</span> <button type="button">Your images</button>.</p></div></div>`;
  const $ = <T extends HTMLElement = HTMLElement>(selector: string) => overlay.querySelector<T>(selector)!;
  const sheet = $('.ai-sheet'), design = $('.ai-design'), picture = $<HTMLImageElement>('.ai-design img'), error = $('.ai-error');
  const go = $<HTMLButtonElement>('.ai-create'), furnish = $<HTMLButtonElement>('.ai-add-furniture');
  const looks = [...overlay.querySelectorAll<HTMLButtonElement>('.ai-look')];
  for (const look of looks) lifetime.cleanup(bindLoadingImage(look.querySelector('img')!, look));
  const preparing = createLoadingState(go), drawing = createLoadingState(design);
  const references = createDesignImageReferences(studioCtx, page, isDebugMode());
  $('.ai-looks').after(references.element);

  let chosen: RenderStyle = DEFAULT_STYLE;
  let prepared: DesignImageRequest | null = null;
  /** Which opening, or attempt to prepare the design, is the latest: what comes from an older one is late. */
  let latest = 0;
  let overflow = '', opener: HTMLElement | null = null;

  function choose(style: RenderStyle, focus = true) {
    chosen = style;
    for (const look of looks) {
      const on = look.dataset.style === style;
      look.setAttribute('aria-checked', String(on)); look.tabIndex = on ? 0 : -1;
      if (on && focus) look.focus();
    }
  }
  choose(chosen, false);

  /** Why there can be no image, or that there can; an empty design is offered furniture instead. */
  function say(problem: unknown = null) {
    const empty = problem instanceof DesignImageUserError && problem.code === 'EMPTY_DESIGN';
    error.hidden = !problem; error.textContent = problem ? designImageErrorMessage(problem) : '';
    furnish.hidden = !empty; go.hidden = empty; sheet.classList.toggle('ai-sheet--empty', empty);
    if (empty) furnish.focus();
  }

  /** Takes the pictures of the design an image is made from. Answers false when the sheet was closed, or the design is being
   * prepared again, in the meantime. */
  async function prepare(): Promise<boolean> {
    const mine = ++latest;
    prepared = null; references.clear(); picture.hidden = true;
    go.disabled = true; preparing.start(); drawing.start();
    await new Promise<void>(resolve => lifetime.frame(() => lifetime.frame(() => resolve())));
    if (lifetime.disposed || mine !== latest) return false;
    try {
      const { request, picture: seen } = capture();
      if (seen) { picture.src = seen; picture.hidden = false; }
      drawing.stop();
      const swatches = await loadDecorSwatches(request.specification, AbortSignal.timeout(5000));
      if (lifetime.disposed || mine !== latest) return false;
      prepared = { ...request, ...(swatches.length ? { decorSwatches: swatches } : {}) };
      references.update(prepared);
      say();
    } catch (problem) { if (mine === latest) say(problem); }
    finally { if (mine === latest) { go.disabled = false; preparing.stop(); drawing.stop(); } }
    return true;
  }

  async function order() {
    // One press, one image: the first of two closed the sheet.
    if (overlay.hidden) return;
    if (!prepared && !await prepare() || !prepared) return;
    // Each look has its own prompt on the server; the staging level only shapes the realistic photo.
    create({ ...prepared, renderConfig: { category: renderCategory(prepared.specification), style: chosen, stagingLevel: 2 } });
  }

  function open() {
    if (!overlay.hidden) return;
    overflow = page.body.style.overflow; opener = (overlay.getRootNode() as Document | ShadowRoot).activeElement as HTMLElement | null;
    page.body.style.overflow = 'hidden';
    overlay.hidden = false;
    say(); sheet.focus();
    void prepare();
  }

  function close() {
    if (overlay.hidden) return;
    latest++;
    preparing.stop(); drawing.stop(); references.clear();
    prepared = null;
    overlay.hidden = true;
    page.body.style.overflow = overflow;
    opener?.focus();
  }

  const STEPS: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
  lifetime.listen($('.ai-looks'), 'keydown', (event: KeyboardEvent) => {
    const step = STEPS[event.key], at = IMAGE_LOOKS.findIndex(({ style }) => style === chosen);
    if (!step && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    choose(IMAGE_LOOKS.at(step ? (at + step) % IMAGE_LOOKS.length : event.key === 'Home' ? 0 : -1)!.style);
  });
  for (const look of looks) lifetime.listen(look, 'click', () => { choose(look.dataset.style as RenderStyle); });
  lifetime.listen(go, 'click', () => { void order(); });
  lifetime.listen(furnish, 'click', () => { close(); addFurniture(); });
  lifetime.listen($('.ai-promise button'), 'click', toImages);
  lifetime.listen($('.ai-close'), 'click', close);
  lifetime.listen(overlay, 'mousedown', (event: MouseEvent) => { if (event.target === overlay) close(); });
  lifetime.listen(page, 'keydown', (event: KeyboardEvent) => {
    const inside = (event.composedPath()[0] as Element | undefined)?.closest?.('[role="dialog"]');
    // The wallet or the sign-in stands over the sheet: the keyboard is theirs.
    if (overlay.hidden || (inside && inside !== sheet)) return;
    if (event.key === 'Escape') { event.stopPropagation(); close(); } else trapDialogFocus(sheet, event);
  });
  lifetime.cleanup(close);

  return { element: overlay, open, close };
}
