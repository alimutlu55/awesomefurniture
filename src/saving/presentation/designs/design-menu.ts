/** What can be done with one design, on its own card: behind the ⋮ of the card. */
export type DesignDeed = 'rename' | 'duplicate' | 'remove';
const DEEDS: readonly (readonly [DesignDeed, string])[] = [['rename', 'Rename'], ['duplicate', 'Duplicate'], ['remove', 'Delete']];

/** The small menu a card's ⋮ opens, one at a time, right under it. It closes when something is chosen, on Escape, and when
 * the person presses or goes elsewhere. */
export function createDesignMenu(document: Document, root: ShadowRoot, floor: () => number, chosen: (deed: DesignDeed, opener: HTMLButtonElement) => void) {
  const menu = document.createElement('div');
  menu.className = 'design-menu'; menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', 'More');
  const items = DEEDS.map(([deed, label]) => {
    const item = document.createElement('button');
    item.type = 'button'; item.textContent = label; item.tabIndex = -1; item.setAttribute('role', 'menuitem');
    if (deed === 'remove') item.className = 'danger';
    item.addEventListener('click', () => { const from = opener!; close(); chosen(deed, from); });
    return item;
  });
  menu.append(...items);
  let opener: HTMLButtonElement | null = null;

  function close() {
    opener?.setAttribute('aria-expanded', 'false'); opener = null;
    menu.remove();
  }
  function toggle(button: HTMLButtonElement) {
    const again = opener === button;
    close();
    if (again) return;
    opener = button; button.setAttribute('aria-expanded', 'true');
    menu.classList.remove('up'); button.after(menu);
    // Where the tools at the bottom would cover it, it opens upwards.
    menu.classList.toggle('up', menu.getBoundingClientRect().bottom > floor());
    items[0]!.focus({ preventScroll: true });
  }
  menu.addEventListener('keydown', event => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (event.key === 'Escape') { const from = opener; close(); from?.focus({ preventScroll: true }); }
    else if (event.key === 'Tab') close();
    else if (step) items[(items.indexOf(root.activeElement as HTMLButtonElement) + step + items.length) % items.length]!.focus({ preventScroll: true });
    else return;
    if (event.key !== 'Tab') event.preventDefault();
    event.stopPropagation();
  });
  root.addEventListener('pointerdown', event => {
    if (opener && !menu.contains(event.target as Node) && !opener.contains(event.target as Node)) close();
  });
  return { toggle, close };
}
