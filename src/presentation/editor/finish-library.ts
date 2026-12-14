import type { BoardDecorSKU } from '../../domain/materials/decor-catalog';

type Shelf = 'all' | 'recent' | 'saved';
const key = 'furnidraw.finish-library.v1';
/** Only IDs are stored. Resolve each against the current business and part before display. */
export function finishLibrary(document: Document) {
  let recent: string[] = [], saved: string[] = [];
  try {
    const data = JSON.parse(document.defaultView?.localStorage.getItem(key) ?? '{}');
    const ids = (v: unknown) => Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : [];
    saved = ids(data.saved); recent = ids(data.recent);
  } catch { /* Private storage is optional. */ }
  function persist() {
    try { document.defaultView?.localStorage.setItem(key, JSON.stringify({recent,saved})); } catch { /* Session only. */ }
  }
  return {
    items(shelf: Shelf, choices: readonly BoardDecorSKU[]) {
      if (shelf === 'all') return choices;
      const available = new Map(choices.map(s => [s.id,s]));
      return (shelf === 'recent' ? recent : saved).flatMap(id => available.get(id) ?? []);
    },
    has: (id: string) => saved.includes(id),
    toggle(id: string) {
      saved = saved.includes(id) ? saved.filter(s => s !== id) : [id,...saved];
      persist();
    },
    remember(id: string) {
      recent = [id,...recent.filter(s => s !== id)].slice(0,18);
      persist();
    },
  };
}

/** A comparison never writes to the design until a side is applied. */
export function finishComparison(document: Document, apply: (sku: BoardDecorSKU) => void) {
  const element = document.createElement('section');
  element.className = 'finish-pair';
  element.hidden = true;
  element.setAttribute('aria-label','Compare finishes');
  let chosen: BoardDecorSKU[] = [];
  function render() {
    element.replaceChildren();
    for (const index of [0,1]) {
      const sku = chosen[index], side = document.createElement('div');
      if (!sku) {
        side.className = 'finish-prompt';
        side.textContent = index ? 'Choose another finish below' : 'Choose a finish below';
      } else {
        const sample = document.createElement('i'), label = document.createElement('b');
        const code = document.createElement('small'), button = document.createElement('button');
        const src = sku.pbr.swatchUrl ?? sku.pbr.textureUrl;
        sample.style.backgroundColor = sku.pbr.baseHex;
        if (src) sample.style.backgroundImage = 'url("' + src + '")';
        label.textContent = sku.name;
        code.textContent = [sku.manufacturer,sku.code,sku.surfaceStructure].join(' ');
        button.type = 'button'; button.dataset.apply = String(index);
        button.textContent = 'Apply'; button.setAttribute('aria-label','Apply '+sku.name+' '+sku.surfaceStructure);
        button.onclick = () => apply(sku);
        side.append(sample,label,code,button);
      }
      element.append(side);
    }
  }
  return {
    element,
    start(sku?: BoardDecorSKU) { chosen = sku ? [sku] : []; element.hidden = false; render(); },
    close() { chosen = []; element.hidden = true; element.replaceChildren(); },
    add(sku: BoardDecorSKU) {
      if (sku.id !== chosen[0]?.id) chosen[chosen.length ? 1 : 0] = sku;
      render();
    },
  };
}
