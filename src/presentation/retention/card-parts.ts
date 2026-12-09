/** The parts the retention cards share (return-card.ts, keep-work-offer.ts): the card, its ×, and the account offer. */
export function cardParts(page: Document, label: string) {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') => {
    const node = page.createElement(tag); node.className = className; if (text) node.textContent = text; return node;
  };
  const card = el('section', 'rc-card');
  card.setAttribute('role', 'region'); card.setAttribute('aria-label', label);
  const close = el('button', 'rc-close', '×'); close.type = 'button'; close.setAttribute('aria-label', 'Close');
  /** "Keep it safe" and "Not now" under a line of why. */
  const offer = (copy: string) => {
    const safe = el('div', 'rc-safe');
    const keep = el('button', 'rc-keep', 'Keep it safe'), later = el('button', 'rc-later', 'Not now');
    keep.type = later.type = 'button';
    const actions = el('div', 'rc-safe-actions'); actions.append(keep, later);
    safe.append(el('p', 'rc-safe-copy', copy), actions);
    return { safe, keep, later };
  };
  return { el, card, close, offer };
}
