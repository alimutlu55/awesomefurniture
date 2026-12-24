import type { TargetZone } from '../../design/domain/wardrobe/material-choices';
import { decorBadge, type BoardDecorSKU } from '../../catalogue/domain/materials/decor-catalog';
import { browseMaterials, materialFilters, type MaterialFilter } from '../../catalogue/domain/materials/material-browser';
import { bindLoadingImage } from '../../kit/presentation/components/loading-image';
import { translate } from '../../kit/presentation/i18n/language';

/** A plywood's sample as the app draws it: its pale face over its edge, light and dark layers in turn. */
const plySwatch = (hex: string) => `linear-gradient(${hex} 62%, transparent 62%), repeating-linear-gradient(to top, ${hex} 0 2.5px, #b3946b 2.5px 5px)`;

/** Each role keeps its own search/filter so switching zones never changes another role's selection. `materials` is read
 * each time the list is drawn: what a part may be cut from can follow the piece (its drawers' runners). Returns `sync`,
 * which draws an open list again when that changed. */
export function appendDecorBrowser(
  section: HTMLElement,
  zone: TargetZone,
  title: string,
  select: (zone: TargetZone, id: string) => void,
  materials: () => readonly BoardDecorSKU[],
): { sync(): void } {
  const doc = section.ownerDocument, search = doc.createElement('input');
  search.type = 'search'; search.className = 'decor-search'; search.placeholder = 'Egger, H1145, walnut';
  search.setAttribute('aria-label', `Search ${title.toLowerCase()} finishes`);
  const pills = doc.createElement('div'); pills.className = 'decor-filters'; pills.setAttribute('role', 'group'); pills.setAttribute('aria-label', `${title} finish categories`);
  const grid = doc.createElement('div'); grid.className = 'decor-grid';
  const empty = doc.createElement('p'); empty.className = 'decor-empty'; empty.textContent = 'No finishes match.';
  empty.setAttribute('role', 'status');
  let filter: MaterialFilter = 'all', drawn = '';
  const listed = () => browseMaterials(materials(), zone).map(sku => sku.id).join();
  const render = () => {
    grid.replaceChildren();
    if (!shown()) return;
    const items = materials();
    drawn = listed();
    for (const pill of pills.querySelectorAll<HTMLElement>('button')) pill.hidden = !browseMaterials(items, zone, '', pill.dataset.materialFilter as MaterialFilter).length;
    for (const sku of browseMaterials(items, zone, search.value, filter, translate)) {
      const button = doc.createElement('button');
      button.type = 'button'; button.className = 'decor-option'; button.dataset.decorZone = zone; button.dataset.decorId = sku.id;
      button.title = `${sku.name} · ${decorBadge(sku)}`;
      button.setAttribute('aria-label', `${title}: ${sku.name}, ${decorBadge(sku)}`);
      const selected = section.dataset.selectedDecor === sku.id;
      button.classList.toggle('on', selected); button.setAttribute('aria-pressed', String(selected));
      const swatch = doc.createElement('span'); swatch.className = 'decor-swatch'; swatch.dataset.family = sku.category;
      swatch.style.backgroundColor = sku.pbr.baseHex;
      if (sku.plies) swatch.style.backgroundImage = plySwatch(sku.pbr.baseHex);
      const image = sku.pbr.swatchUrl ?? sku.pbr.textureUrl;
      if (image) {
        const thumbnail = doc.createElement('img');
        thumbnail.alt = ''; thumbnail.loading = 'lazy'; thumbnail.decoding = 'async';
        thumbnail.src = image; swatch.append(thumbnail); bindLoadingImage(thumbnail, swatch);
      }
      const name = doc.createElement('span'); name.textContent = sku.name;
      const badge = doc.createElement('small'); badge.textContent = `${sku.manufacturer} · ${sku.code} ${sku.surfaceStructure}`;
      button.append(swatch, name, badge); button.onclick = () => select(zone, sku.id); grid.appendChild(button);
    }
    empty.hidden = grid.childElementCount > 0;
    for (const pill of pills.querySelectorAll<HTMLElement>('button')) pill.setAttribute('aria-pressed', String(pill.dataset.materialFilter === filter));
  };
  for (const option of materialFilters) {
    const pill = doc.createElement('button'); pill.type = 'button'; pill.textContent = option.label; pill.dataset.materialFilter = option.id;
    pill.onclick = () => { filter = option.id; render(); }; pills.appendChild(pill);
  }
  search.oninput = render;
  section.append(search, pills, grid, empty);
  // A section's swatches exist only while it is open: hundreds of hidden cards made every layout of the editor slow.
  const shown = () => !('open' in section) || (section as HTMLDetailsElement).open;
  if (shown()) render();
  section.addEventListener('toggle', () => { if (shown()) render(); else grid.replaceChildren(); });
  return { sync() { if (shown() && drawn !== listed()) { filter = 'all'; render(); } } };
}
