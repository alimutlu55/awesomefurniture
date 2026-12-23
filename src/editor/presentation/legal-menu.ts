import type { createEditorDom } from '../../kit/presentation/editor-dom';
import { PRIVACY_PAGE } from '../../kit/presentation/components/legal-links';

const SHIELD = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v5c0 4.5 2.9 8 7 10 4.1-2 7-5.5 7-10V6Z"/></svg>';

/** "Privacy and terms" in the editor menu, after Support: the privacy policy in a new tab, whose footer has the terms. */
export function bindLegalMenu({ dom, lifetime, closeMenu }: {
  dom: ReturnType<typeof createEditorDom>;
  lifetime: { listen(target: EventTarget, event: string, handler: (e: Event) => void): void };
  closeMenu(): void;
}) {
  const page = dom.host.ownerDocument, item = page.createElement('button');
  item.type = 'button'; item.className = 'mi legal-menu'; item.setAttribute('role', 'menuitem');
  item.innerHTML = SHIELD + '<span>Privacy and terms</span>';
  dom.$('#support-menu').after(item);
  lifetime.listen(item, 'click', () => { closeMenu(); page.defaultView?.open(PRIVACY_PAGE, '_blank', 'noopener'); });
}
