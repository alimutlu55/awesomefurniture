import type { createEditorDom } from '../../kit/presentation/editor-dom';
import type { createEditorLifetime } from '../../kit/presentation/viewport/editor-lifetime.js';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import type { CreditWalletApi } from '../../account/presentation/credits/credit-wallet';
import type { TrackEvent } from '../../usage/application/analytics-port';
import { createImageSheet, type CapturedDesign } from './create-image-sheet';
import { bindImageCredits } from './design-image-credits';
import { designImageErrorMessage } from './design-image-errors';
import { createImageButton } from './image-button';
import { createImageNews } from './image-news';
import type { DesignImageOrder, YourImages } from './your-images';

/** What an editor needs of the page it is on to offer AI images: they outlive it. */
export interface ImagesPage {
  readonly images: YourImages;
  /** The id of the open design; null when it has none yet. */
  design(): string | null;
  /** Leaves the editor for the page with the person's images. */
  show(): void;
}

interface Ports {
  readonly studioCtx: StudioContext;
  dom: ReturnType<typeof createEditorDom>;
  lifetime: ReturnType<typeof createEditorLifetime>;
  readonly images: ImagesPage;
  capture(): CapturedDesign;
  /** The wallet that pays for each image; without one, images are asked for without credits. */
  credits: CreditWalletApi | null;
  track: TrackEvent;
  /** The furniture in the design now, by count only. */
  summary(): { product: 'wardrobe' | 'kitchen'; pieces: number };
  addFurniture(): void;
}

/** AI images in the editor: the button that says whether one is being made, the sheet that orders one, and the bar that says
 * what became of it. Meanwhile, and afterwards, the person goes on with their design. */
export function bindDesignImages(ports: Ports) {
  const { studioCtx, dom, lifetime, images: { images, design, show }, capture, credits, track, summary, addFurniture } = ports;
  const page = dom.host.ownerDocument, app = dom.$('#app'), button = createImageButton({ dom, lifetime, open });
  /** What only a screen reader has to be told: the others see it. */
  const status = page.createElement('p');
  status.className = 'ai-status'; status.setAttribute('role', 'status');

  const toImages = () => { if (pay.guest()) return; sheet.close(); show(); };
  const sheet = createImageSheet({ studioCtx, page, lifetime, capture, addFurniture, toImages, create: order => { void create(order); } });
  const pay = bindImageCredits({ credits, dialog: sheet.element, lifetime, reopen: open });
  app.append(status, createImageNews({ page, lifetime, images, toImages: show }), sheet.element);

  function open() {
    const { product, pieces } = summary();
    track('ai_image_dialog_opened', { category: product, piece_count: pieces, has_previous_result: images.list.some(image => image.status === 'ready') });
    sheet.open();
    void images.refresh();
  }

  /** Orders an image and closes the sheet. It is made whatever becomes of this editor; who is still in it when the order is
   * refused gets the wallet or the sign-in, when that helps. */
  async function create(order: DesignImageOrder) {
    if (pay.short()) return;
    sheet.close();
    status.textContent = 'Creating your image. This usually takes about a minute.';
    try { pay.paid(await images.order({ ...order, ...(design() ? { designId: design()! } : {}) })); }
    catch (error) {
      if (!lifetime.disposed) pay.refresh();
      if (lifetime.disposed || !pay.refused(error)) images.tell(designImageErrorMessage(error));
    }
  }

  function render() {
    button.show(images.making);
    if (!images.making) status.textContent = '';
  }
  lifetime.cleanup(images.subscribe(render));
  lifetime.cleanup(images.onEnd(image => { if (image.status === 'failed') pay.refresh(); }));
  render();
}
