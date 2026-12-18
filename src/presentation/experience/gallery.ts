import { startHeader, bindStarts, type Actions } from './start-options';
import type { FurnitureOffer } from '../../domain/furniture/furniture-offer';
import { esc } from '../editor/editor-format.js';

export type Layout = FurnitureOffer['roomTemplates'][number];

export function gallery(root: HTMLElement, rooms: readonly Layout[], labels: FurnitureOffer['rooms'],
  brand: string, pick: (layout: Layout) => void, actions: Actions, initial = rooms[0]!.item.room) {
  let room = initial, group = '';
  const groups = [...new Set(rooms.map(r => r.item.room))];
  const label = (id: string) => labels.find(l => l.id === id)?.label ?? id;
  root.className = 'fv-gallery';
  root.innerHTML = startHeader(brand, actions) + `
    <main><div class="fv-intro"><h1>What are you planning?</h1><p></p>
      ${actions.choices ? '<button data-start="choices"><span aria-hidden="true">←</span> Back to start</button>' : ''}
    </div><nav aria-label="Rooms"></nav>
    <div class="fv-layouts" role="group" aria-label="Layout"></div><section></section></main>`;
  bindStarts(root, actions);
  const nav = root.querySelector('nav')!;
  nav.innerHTML = groups.map(id => `<button>${esc(label(id))} ${rooms.filter(r => r.item.room === id).length}</button>`).join('');
  const layouts = root.querySelector<HTMLElement>('.fv-layouts')!;
  function draw() {
    root.querySelector('p')!.textContent = 'Pick a layout for your ' + label(room).toLowerCase() + ' to open it in the studio.';
    nav.querySelectorAll('button').forEach((b,i) => {
      b.setAttribute('aria-pressed', String(groups[i] === room));
      b.onclick = () => { room = groups[i]!; group = ''; layouts.scrollLeft = 0; draw(); };
    });
    const all = rooms.filter(r => r.item.room === room);
    const filters = ['', ...new Set(all.map(r => r.item.layout))];
    layouts.innerHTML = filters.map(g => {
      const count = all.filter(r => !g || g === r.item.layout).length;
      return `<button aria-pressed="${group === g}">${esc(g || 'All layouts')}${count > 1 ? ` <small>${count}</small>` : ''}</button>`;
    }).join('');
    layouts.querySelectorAll('button').forEach((b,i) => {
      b.onclick = () => { group = filters[i]!; draw(); layouts.querySelector('button[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'}); };
    });
    const cards = all.filter(r => !group || group === r.item.layout);
    const grid = root.querySelector('section')!;
    grid.innerHTML = cards.map(({id,label,item}) => {
      const area = item.spec.room;
      const facts = area?.width && area.depth ? `Room ${area.width/100} × ${area.depth/100} m` : item.description;
      return `<button><img src="/onboarding/${encodeURIComponent(id)}.jpg" alt=""><em>${esc(item.layout)}</em><b>${esc(label)}</b><small>${esc(facts)}</small></button>`;
    }).join('');
    grid.querySelectorAll('img').forEach(img => { img.onerror = () => img.hidden = true; });
    grid.querySelectorAll('button').forEach((b,i) => { b.onclick = () => pick(cards[i]!); });
  }
  draw();
  nav.querySelector('button[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
}
