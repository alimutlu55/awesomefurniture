import type { EditorItem } from '../../design/domain/wardrobe/editor-design';
import { cargoTierCount, cargoTierOptions, isTallCargo } from '../domain/kitchen/cargo-sizes';

/** Updates the cargo customization controls in the item settings popover. `room`: how high the frame is built, cm (less
 * than the fitting where the frame brings a board of its own: pulloutRoomOf). */
export function updateCargoUI(popover: HTMLElement, item: EditorItem, room: number): void {
  const icargo = popover.querySelector<HTMLElement>('#icargo');
  if (!icargo) return;
  const isCargo = item.k === 'cargo';
  icargo.hidden = !isCargo;
  if (!isCargo) return;

  // Only the counts a frame this high is made with; a count saved before the pull-out was resized is not offered. The
  // count marked is the one built (cargoTierCount): the saved count when the frame is made with it, else the standard.
  const tierOptions = cargoTierOptions(item.h);
  const activeTiers = cargoTierCount(room, item.tiers, isTallCargo(item.h));
  const tiersContainer = icargo.querySelector('#icargo-tiers-btns');
  if (tiersContainer) {
    tiersContainer.innerHTML = tierOptions.map(t =>
      `<button type="button" data-tiers="${t}" class="${t === activeTiers ? 'on' : ''}" aria-pressed="${t === activeTiers}">${t}</button>`
    ).join('');
  }

  const activeStyle = item.basketStyle ?? 'wire';
  icargo.querySelectorAll<HTMLButtonElement>('[data-basket-style]').forEach(b => {
    const on = b.getAttribute('data-basket-style') === activeStyle;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });

  const activeMount = item.cargoMount ?? 'left';
  icargo.querySelectorAll<HTMLButtonElement>('[data-cargo-mount]').forEach(b => {
    const on = b.getAttribute('data-cargo-mount') === activeMount;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
}
