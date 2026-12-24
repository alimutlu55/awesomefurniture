const FIRST = 4;

/** Beside the room a long group of cards starts with its first four, and the link on its heading opens it out
 * (section-parts.css, `.bar-folded`). The chosen card stays in sight. A sheet shows them all. */
export function foldCards(heading: HTMLElement, cards: HTMLElement) {
  const count = [...cards.children].filter(card => !(card as HTMLElement).hidden).length;
  if (count <= FIRST) return;
  const link = heading.ownerDocument.createElement('button');
  link.type = 'button';
  link.className = 'bar-link bar-only';
  const draw = (folded: boolean) => {
    cards.classList.toggle('bar-folded', folded);
    link.textContent = folded ? `All ${count}` : 'Less';
    link.setAttribute('aria-expanded', String(!folded));
  };
  link.onclick = () => draw(!cards.classList.contains('bar-folded'));
  heading.append(link);
  draw(true);
}
