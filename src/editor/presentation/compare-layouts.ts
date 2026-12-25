import type { PlannerProposal } from '../../planner/domain/planner-proposal';
import { PURPOSE } from '../../furniture/domain/wardrobe/catalog.js';

/** Keep the top result. Prefer different capacities for the next two slots,
 * without changing the rank used by Apply or by analytics. */
export function shortlist(ideas: PlannerProposal[], requested: string[]) {
  const ranks = new Set<number>(), signatures = new Set<string>();
  ideas.forEach((idea,i) => {
    const key = requested.map(k => Math.floor(idea.metrics.capacities[k] ?? 0)).join(',');
    if (ranks.size < 3 && !signatures.has(key)) ranks.add(i);
    signatures.add(key);
  });
  for (let i=0; ranks.size < Math.min(3,ideas.length); i++) ranks.add(i);
  return ranks;
}

/** What each layout is called: the best match, then what each is for, no two alike. One whose name is taken is called by what
 * it holds more of than the best match, else by its place. */
export function layoutNames(ideas: readonly PlannerProposal[], requested: readonly (keyof typeof PURPOSE)[]): string[] {
  const taken = new Set<string>(), best = ideas[0]?.metrics.capacities ?? {};
  return ideas.map((idea, i) => {
    const more = requested.map(k => ({ k, by: Math.floor(idea.metrics.capacities[k] ?? 0) - Math.floor(best[k] ?? 0) }))
      .filter(({ by }) => by > 0).sort((a, b) => b.by - a.by).map(({ k }) => `More room: ${PURPOSE[k]}`);
    const name = [idea.title, ...more].find(n => !taken.has(n)) ?? `Layout ${i + 1}`;
    taken.add(name);
    return name;
  });
}

export function bindComparison(grid: HTMLElement, ranks: Set<number>) {
  const cards = [...grid.querySelectorAll<HTMLElement>('article.idea')];
  grid.classList.remove('comparing');
  if (cards.length < 2) return;
  const doc = grid.ownerDocument, tools = doc.createElement('div');
  tools.className = 'layout-tools';
  const all = doc.createElement('button'), compare = doc.createElement('button');
  compare.type = all.type = 'button';
  tools.append(compare,all);
  grid.prepend(tools);
  let expanded = false, comparing = false;
  const picks = new Set<number>();
  const draw = () => {
    all.hidden = comparing || cards.length <= ranks.size;
    all.textContent = expanded ? 'Top picks' : 'All ' + cards.length + ' layouts';
    all.setAttribute('aria-expanded',String(expanded));
    compare.disabled = picks.size !== 2;
    compare.textContent = comparing ? 'End comparison' : 'Compare (' + picks.size + '/2)';
    grid.classList.toggle('comparing',comparing);
    cards.forEach((card,i) => {
      card.hidden = comparing ? !picks.has(i) : !(expanded || ranks.has(i) || picks.has(i));
      card.style.order = String(i);
      const pick = card.querySelector<HTMLButtonElement>('.layout-pick')!;
      pick.setAttribute('aria-pressed',String(picks.has(i)));
      pick.textContent = picks.has(i) ? '✓ Pinned' : 'Pin';
      pick.disabled = comparing || (!picks.has(i) && picks.size === 2);
    });
  };
  cards.forEach((card,i) => {
    const pick = doc.createElement('button');
    pick.type = 'button';
    pick.className = 'layout-pick';
    pick.setAttribute('aria-label','Pin layout ' + (i+1));
    pick.onclick = () => { if (!picks.delete(i)) picks.add(i); draw(); };
    card.querySelector('h4')!.append(pick);
  });
  all.onclick = () => { expanded = !expanded; draw(); };
  compare.onclick = () => {
    comparing = !comparing;
    draw();
    tools.scrollIntoView({block:'start'});
  };
  draw();
}
