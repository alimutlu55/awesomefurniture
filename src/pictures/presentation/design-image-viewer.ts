import type { createEditorDom } from '../../kit/presentation/editor-dom';
import type { createEditorLifetime } from '../../kit/presentation/viewport/editor-lifetime.js';
import { IMAGE_DAYS, type DesignImageRequest, type DesignImageView } from '../application/projects/design-image';
import { renderCategory } from '../application/projects/configuration-summary';
import { createDesignImageRequests, isDebugMode } from './design-image-client';
import { DesignImageUserError, designImageErrorMessage } from './design-image-errors';
import { createDesignImageLoading } from './design-image-loading';
import { createDesignImageReferences } from './design-image-references';
import { createImageResult } from './design-image-result';
import { createDecorSwatchReferences } from './decor-swatch-references';
import { IMAGE_STYLES, SPARKLE_ICON, ARROW_ICON, CLOSE_ICON, trapDialogFocus, type ImageStyle } from './generate-image-dialog';
import type { CreditWalletApi } from '../../account/presentation/credits/credit-wallet';
import { bindImageCredits } from './design-image-credits';
import { createYourImages } from './your-images';
import { createYourImagesView } from './your-images-view';
import { createLoadingState } from '../../kit/presentation/components/loading-state';
import { bindLoadingImage } from '../../kit/presentation/components/loading-image';
import { imageFunnel, type DesignImageAnalytics } from './design-image-analytics';
import { bindEmptyDesign, isEmptyDesign } from './design-image-empty';
import type { StudioContext } from '../../catalogue/domain/studio-context';

export { IMAGE_STYLES, type ImageStyle } from './generate-image-dialog';

interface Ports {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  dom: ReturnType<typeof createEditorDom>;
  lifetime: ReturnType<typeof createEditorLifetime>;
  capture(): DesignImageRequest;
  /** The wallet that pays for each image; absent, images are requested without credits. */
  credits?: CreditWalletApi | null;
  analytics?: DesignImageAnalytics | null;
  /** Opens the editor's Add furniture sheet, offered when the design is empty. */
  addFurniture?: () => void;
  /** Says something to the person when the window is closed. */
  toast(message: string): void;
}

/** What the window shows: the choice of a look, an image being made, a finished one, or all the person's images. */
type Phase = 'closed' | 'select' | 'generating' | 'result' | 'images';
/** The heading that names the window in each view; the image being made has a dialog of its own. */
const TITLES = { select: 'ai-dialog-title', generating: 'ai-dialog-title', result: 'ai-result-title', images: 'ai-images-title' } as const;

const IMAGE_READY = 'Your AI image is ready. Open “AI image” to see it.';

const TOOLBAR_SPARKLE = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">'
  + '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5ZM20 2v4m-2-2h4"/></svg>';

export function bindDesignImageViewer(ports: Ports) {
  const { studioCtx, dom, lifetime, capture, credits = null, analytics = null, addFurniture, toast } = ports;
  const { loadDecorSwatches } = createDecorSwatchReferences({ studioCtx });
  const page = dom.host.ownerDocument, funnel = imageFunnel(analytics);
  const button = page.createElement('button');
  button.type = 'button';
  button.className = 'tb ai-image-button';
  button.setAttribute('aria-label', 'Generate image with AI');
  button.title = 'Generate image with AI';
  button.innerHTML = TOOLBAR_SPARKLE + '<span>AI image</span>';
  dom.$('#topright').prepend(button);

  const overlay = page.createElement('div');
  overlay.className = 'ai-overlay';
  overlay.hidden = true;

  overlay.innerHTML = '<div class="ai-dialog" tabindex="-1" role="dialog" aria-modal="true" '
    + 'aria-labelledby="ai-dialog-title" aria-describedby="ai-dialog-desc" data-state="select">'
    + '<p class="ai-status" role="status" aria-live="polite"></p>'
    + `<button type="button" class="ai-close" aria-label="Close dialog">${CLOSE_ICON}</button>`
    + '<section class="ai-select-view">'
    + '<header class="ai-header">'
    + '<h2 id="ai-dialog-title">Generate image</h2>'
    + '<p id="ai-dialog-desc">Turn your design into a realistic image, as if it were already in your home.</p>'
    + '</header>'
    + '<div class="ai-style-list" role="radiogroup" aria-label="Image style">'
    + IMAGE_STYLES.map(({ value, title, description, thumbnail }, i) => {
      const active = i === 0;
      return `<button type="button" role="radio" data-style="${value}" aria-checked="${active}" tabIndex="${active ? 0 : -1}" `
        + `class="ai-style-option${active ? ' ai-style-option--selected' : ''}">`
        + `<img class="ai-style-thumbnail" src="${thumbnail}" alt="" />`
        + `<span class="ai-style-copy"><span class="ai-style-title">${title}</span>`
        + `<span class="ai-style-description">${description}</span></span>`
        + '<span class="ai-radio" aria-hidden="true"><span></span></span>'
        + '</button>';
    }).join('')
    + '</div>'
    + '<p class="ai-error" hidden></p>'
    + `<button type="button" class="ai-generate-button">${SPARKLE_ICON}<span>Generate image</span><span class="ai-cost" hidden></span>${ARROW_ICON}</button>`
    + '</section>'
    + '</div>';

  dom.$('#app').append(overlay);

  const status = overlay.querySelector<HTMLElement>('.ai-status')!;
  const dialog = overlay.querySelector<HTMLElement>('.ai-dialog')!;
  const selectView = dialog.querySelector<HTMLElement>('.ai-select-view')!;
  const generate = selectView.querySelector<HTMLButtonElement>('.ai-generate-button')!;
  const preparationLoading = createLoadingState(generate), empty = bindEmptyDesign({ generate, lifetime, close: () => close(), addFurniture });
  const selectError = selectView.querySelector<HTMLElement>('.ai-error')!;
  const radioGroup = selectView.querySelector<HTMLDivElement>('.ai-style-list')!;
  const styleButtons = Array.from(radioGroup.querySelectorAll<HTMLButtonElement>('.ai-style-option'));
  for (const option of styleButtons) lifetime.cleanup(bindLoadingImage(option.querySelector('img')!, option));

  const debugPreviewEnabled = isDebugMode();
  const loading = createDesignImageLoading(page, lifetime, {
    isDebug: debugPreviewEnabled,
    caption: `Usually about a minute. You can close this: your image will wait in “Your images” for ${IMAGE_DAYS} days.`,
    onClose: () => close(),
    onRestart: () => { void run(selectedStyle); },
  });

  const references = createDesignImageReferences(studioCtx, page, debugPreviewEnabled);
  radioGroup.after(references.element);

  const leaving = new AbortController();
  const images = createYourImages({ requests: createDesignImageRequests(more => pay.headers(more), leaving.signal), lifetime, finished });
  const result = createImageResult({ page, lifetime, images, again: () => { void run(selectedStyle); }, saved: ({ style }) => funnel.downloaded(style),
    removed: () => { if (phase === 'result') show('images'); } });
  const yourImages = createYourImagesView({ page, lifetime, images, open: showImage, back: () => show('select') });
  const toImages = page.createElement('button');
  toImages.type = 'button'; toImages.className = 'ai-to-images';
  toImages.innerHTML = '<span></span> <b translate="no"></b>';
  const notice = page.createElement('p');
  notice.className = 'ai-notice'; notice.hidden = true; notice.setAttribute('role', 'status');
  dialog.append(result.element, yourImages.element, notice, toImages, loading.element);

  const pay = bindImageCredits({ credits, dialog, lifetime, reopen: () => { if (phase === 'closed') openModal(); } });
  let phase: Phase = 'closed';
  let selectedStyle: ImageStyle = 'realistic';
  /** The order whose making the window shows, with its image's id once the server has it; null when it shows none. */
  let watched: { id: string | null } | null = null;
  /** An image that got ready while the window did not wait for it, and has not been looked at. */
  let unseen: DesignImageView | null = null;
  /** That an image got ready beneath the screen of another one being made, which covers it. */
  let covered: string | null = null;
  /** The images the person has heard about: that each is ready, or could not be made. */
  const told = new Set<string>();
  /** The orders of this page that are being made. */
  const runs = new Map<string, ReturnType<typeof funnel.started>>();
  let prepared: DesignImageRequest | null = null;
  let preparation = 0;
  let originalOverflow = '';
  let previouslyFocused: HTMLElement | null = null;

  function updateRadioSelection(style: ImageStyle, focusRadio = false) {
    selectedStyle = style;
    const index = IMAGE_STYLES.findIndex(s => s.value === style);
    styleButtons.forEach((btn, i) => {
      const active = i === index;
      btn.classList.toggle('ai-style-option--selected', active);
      btn.setAttribute('aria-checked', String(active));
      btn.tabIndex = active ? 0 : -1;
      if (active && focusRadio) btn.focus();
    });
  }

  function show(next: Exclude<Phase, 'closed'>) {
    // The screen of an image being made covers what was said: that waits for the next view.
    if (phase !== 'generating') notice.hidden = true;
    phase = next;
    covered = null;
    overlay.hidden = dialog.hidden = false;
    dialog.dataset.state = overlay.dataset.state = next;
    selectView.hidden = next !== 'select';
    result.element.hidden = next !== 'result';
    if (next === 'images') yourImages.show(); else yourImages.element.hidden = true;
    if (next === 'images') unseen = null;
    toImages.hidden = next === 'images' || next === 'generating';
    dialog.setAttribute('aria-labelledby', TITLES[next]);
    if (next === 'select') dialog.setAttribute('aria-describedby', 'ai-dialog-desc'); else dialog.removeAttribute('aria-describedby');
    count();
    if (next !== 'generating') { watched = null; loading.stop(); dialog.focus(); }
    references.element.hidden = !debugPreviewEnabled || !prepared;
  }

  /** The button under each view: how many images there are, or that a new one waits to be looked at. */
  function count() {
    const kept = images.list.filter(image => image.status !== 'failed').length, badge = toImages.querySelector('b')!;
    toImages.querySelector('span')!.textContent = unseen ? 'Your image is ready. Open it' : 'Your images';
    toImages.classList.toggle('ai-to-images--new', !!unseen);
    badge.textContent = unseen || !kept ? '' : String(kept);
  }

  function showImage(image: DesignImageView) {
    if (unseen?.id === image.id) unseen = null;
    void result.show(image);
    show('result');
  }

  function showError(message: string | null) {
    selectError.hidden = !message;
    selectError.textContent = message ?? '';
    if (message) status.textContent = message;
  }

  /** An order that came to nothing, where the person is: on the page to try again, or the wallet or sign-in when that helps. */
  function refuse(error: unknown) {
    show('select');
    if (pay.refused(error)) return;
    showError(designImageErrorMessage(error));
    generate.focus();
  }

  /** Says something that has nothing to do with what the window shows: on the window, or on the page when it is closed. */
  function say(message: string) {
    if (phase === 'closed') { toast(message); return; }
    notice.textContent = message;
    notice.hidden = false;
  }

  /** Closes the window. An image being made goes on: the person hears when it is ready. */
  function close() {
    // What the screen of an image being made covers is said on the page instead.
    const unread = phase === 'generating' && !notice.hidden ? notice.textContent : covered;
    covered = null;
    preparationLoading.stop();
    preparation++;
    prepared = null;
    references.clear();
    watched = null;
    loading.stop();
    phase = 'closed';
    overlay.hidden = true;
    dialog.hidden = true;
    showError(null);
    page.body.style.overflow = originalOverflow;
    previouslyFocused?.focus();
    if (unread) toast(unread);
  }

  function openModal() {
    originalOverflow = page.body.style.overflow;
    previouslyFocused = document.activeElement as HTMLElement | null;
    page.body.style.overflow = 'hidden';
    showError(null);
    const image = unseen ?? result.image;
    if (image) showImage(image); else show('select');
    funnel.opened(!!image);
    void images.refresh();
    void prepare();
  }

  /** An image is ready, or could not be made: shown to who waits for it, said to who does not. */
  function finished(image: DesignImageView) {
    const ran = runs.get(image.id), watching = watched?.id === image.id, error = image.status === 'failed' ? new DesignImageUserError(image.failure) : null;
    runs.delete(image.id);
    if (error) { ran?.failed(error); pay.refresh(); } else ran?.completed();
    // The list can tell of it before its order is answered: it is said once.
    if (told.has(image.id)) {
      if (!watching) return;
      if (error) notice.hidden = true;
    }
    told.add(image.id);
    if (error) {
      if (watching) refuse(error); else say('An AI image could not be created. Your credits are back.');
      return;
    }
    if (watching) showImage(image); else if (phase !== 'images') { unseen = image; if (phase === 'generating') covered = IMAGE_READY; count(); }
    if (phase === 'closed') toast(IMAGE_READY); else status.textContent = 'Your image is ready.';
  }

  images.subscribe(() => {
    count();
    if (!watched?.id) return;
    if (images.problem) { show('select'); showError(images.problem); }
    else if (!images.list.some(image => image.id === watched?.id)) show('images');
  });

  /** Takes the pictures of the design an image is made from. Answers false when the window was closed, or the design is
   * being prepared again, in the meantime. */
  async function prepare(): Promise<boolean> {
    const current = ++preparation;
    prepared = null;
    references.clear();
    generate.disabled = true;
    preparationLoading.start();
    status.textContent = 'Preparing your design…';
    await new Promise<void>(resolve => lifetime.frame(() => lifetime.frame(() => resolve())));
    if (lifetime.disposed || phase === 'closed' || current !== preparation) return false;
    try {
      const captured = capture();
      const swatches = await loadDecorSwatches(captured.specification, AbortSignal.timeout(5000));
      if (current !== preparation || lifetime.disposed) return false;
      prepared = { ...captured, ...(swatches.length ? { decorSwatches: swatches } : {}) };
      references.update(prepared);
      showError(null); empty.show(false);
      status.textContent = 'Your design is ready to generate.';
    } catch (error) {
      prepared = null;
      const message = designImageErrorMessage(error);
      showError(message); empty.show(isEmptyDesign(error));
    } finally {
      if (current === preparation) { generate.disabled = false; preparationLoading.stop(); }
    }
    return true;
  }

  /** Orders an image and shows it being made. Once the server has the order it is made whatever becomes of the window. */
  async function run(style: ImageStyle) {
    if (phase === 'generating') return;
    if (!prepared && !await prepare()) return;
    if (!prepared) { show('select'); return; }
    if (pay.short()) return;
    const category = renderCategory(prepared.specification);
    // Each style has its own prompt on the server; the staging level only shapes the realistic photo.
    const input: DesignImageRequest = { ...prepared, renderConfig: { category, style, stagingLevel: 2 } };
    const order: { id: string | null } = { id: null };
    show('generating');
    watched = order;
    showError(null);
    status.textContent = 'Creating your image. This usually takes about a minute.';
    loading.start(); loading.close.focus();
    const ran = funnel.started(style, category);
    await new Promise<void>(resolve => lifetime.frame(() => lifetime.frame(() => resolve())));
    loading.rendering();
    try {
      const ordered = await images.order(input), { image } = ordered;
      order.id = image.id;
      runs.set(image.id, ran);
      pay.paid(ordered);
      if (image.status !== 'making') finished(image);
    } catch (error) {
      if (lifetime.disposed) return;
      ran.failed(error); pay.refresh();
      if (watched === order) refuse(error); else say(designImageErrorMessage(error));
    }
  }

  function onRadioKeyDown(event: KeyboardEvent) {
    const delta = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1
      : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 0;
    if (!delta && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const selectedIndex = IMAGE_STYLES.findIndex(s => s.value === selectedStyle);
    const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? IMAGE_STYLES.length - 1
      : (selectedIndex + delta + IMAGE_STYLES.length) % IMAGE_STYLES.length;
    updateRadioSelection(IMAGE_STYLES[nextIndex]!.value, true);
  }

  lifetime.listen(button, 'click', () => {
    if (phase !== 'closed') return;
    openModal();
  });

  lifetime.listen(overlay, 'mousedown', (event: MouseEvent) => {
    if (event.target === overlay) close();
  });

  overlay.querySelectorAll('.ai-close').forEach(closeBtn => {
    lifetime.listen(closeBtn, 'click', close);
  });

  styleButtons.forEach(btn => {
    lifetime.listen(btn, 'click', () => {
      const style = btn.dataset.style as ImageStyle;
      if (style) updateRadioSelection(style, true);
    });
  });

  lifetime.listen(radioGroup, 'keydown', (e: Event) => onRadioKeyDown(e as KeyboardEvent));

  lifetime.listen(generate, 'click', () => {
    void run(selectedStyle);
  });

  lifetime.listen(toImages, 'click', () => {
    if (pay.guest()) return;
    if (unseen) { showImage(unseen); return; }
    void images.refresh();
    show('images');
  });

  const onGlobalKeyDown = (event: globalThis.KeyboardEvent) => {
    if (phase === 'closed') return;
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
      return;
    }
    trapDialogFocus(dialog, event);
  };
  document.addEventListener('keydown', onGlobalKeyDown);

  lifetime.cleanup(() => {
    preparationLoading.stop();
    preparation++;
    leaving.abort();
    references.clear();
    prepared = null;
    document.removeEventListener('keydown', onGlobalKeyDown);
    page.body.style.overflow = originalOverflow;
    overlay.remove();
    button.remove();
  });

  return { close };
}
