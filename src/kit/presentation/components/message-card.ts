import { translate } from '../i18n/language';

/** Something the person has to read before it goes: it stays until it is closed, unlike a notice (edit-notice.ts). */
export interface MessageCard {
  readonly title: string;
  readonly text: string;
  /** What exactly is wrong, for whoever made it: shown as it is, never translated, and copied by the button. */
  readonly details?: { readonly lines: readonly string[]; readonly copy: string } | undefined;
}
interface Ports {
  readonly app: HTMLElement;
  readonly lifetime: Readonly<Pick<ReturnType<typeof import('../viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
}

/** The card in the room, one at a time; `null` takes it away. */
export function createMessageCard({ app, lifetime }: Ports) {
  const page = app.ownerDocument;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') => {
    const node = page.createElement(tag); node.className = className; node.textContent = text; return node;
  };
  let shown: HTMLElement | null = null;
  return (message: MessageCard | null) => {
    shown?.remove(); shown = null;
    if (!message) return;
    const card = el('section', 'message-card'), close = el('button', 'message-close', '×');
    card.setAttribute('role', 'alert');
    close.type = 'button'; close.setAttribute('aria-label', 'Close');
    lifetime.listen(close, 'click', () => { card.remove(); });
    card.append(el('h2', '', message.title), el('p', '', message.text), close);
    if (message.details) {
      const { lines, copy } = message.details, list = el('ul', ''), button = el('button', 'message-copy', copy);
      list.lang = 'en'; list.setAttribute('translate', 'no'); list.tabIndex = 0;
      list.append(...lines.map(line => el('li', '', line)));
      button.type = 'button';
      lifetime.listen(button, 'click', () => {
        const select = () => page.getSelection()?.selectAllChildren(list), { clipboard } = page.defaultView?.navigator ?? {};
        // Where a page may not write to the clipboard, the text is chosen to be copied by hand.
        if (clipboard) clipboard.writeText([message.title, ...lines].join('\n')).then(() => { button.textContent = translate('Copied'); }, select); else select();
      });
      card.append(list, button);
    }
    app.append(card); shown = card;
  };
}
