import type { ViewFollowers } from './view-followers';

const SIGNS = {
  picked: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  problem: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v8.5M12 18.4v.1"/></svg>',
};

/** Marks on pieces, kept on them as the view turns: a tick on those that are picked (the finish picker's, Select several's), or
 * a sign on those with a problem. */
export function createPieceMarks(view: HTMLElement, pieceScreen: (id: number) => { x: number; y: number } | null, followers: ViewFollowers, sign: keyof typeof SIGNS = 'picked') {
  const doc = view.ownerDocument;
  const marks = doc.createElement('div');
  marks.className = 'pp-marks'; marks.hidden = true;
  view.append(marks);
  function place() {
    let moved = false;
    const canvas = view.querySelector('canvas'), offset = canvas ? canvas.getBoundingClientRect() : null, box = view.getBoundingClientRect();
    // A piece partly out of view keeps its mark at the edge, so every picked piece shows.
    const keep = (v: number, size: number) => Math.min(size - 16, Math.max(16, v));
    for (const mark of marks.children as HTMLCollectionOf<HTMLElement>) {
      const p = pieceScreen(Number(mark.dataset.piece));
      const { hidden, style: { transform } } = mark;
      mark.hidden = !p;
      if (p) mark.style.transform = `translate(${keep(p.x + (offset ? offset.left - box.left : 0), box.width)}px, ${keep(p.y + (offset ? offset.top - box.top : 0), box.height)}px)`;
      moved ||= mark.hidden !== hidden || mark.style.transform !== transform;
    }
    return moved;
  }
  return {
    /** Marks each of `ids`; none hides the marks. Those already shown stay (only a new one pops in). */
    show(ids: readonly number[]) {
      marks.hidden = !ids.length;
      const shown = new Map([...marks.children as HTMLCollectionOf<HTMLElement>].map(m => [Number(m.dataset.piece), m]));
      marks.replaceChildren(...ids.map(id => {
        const kept = shown.get(id);
        if (kept) return kept;
        const mark = doc.createElement('span'); mark.className = 'pp-mark ' + sign; mark.dataset.piece = String(id); mark.innerHTML = SIGNS[sign];
        return mark;
      }));
      if (ids.length) { followers.add(place); place(); } else followers.delete(place);
    },
    dispose() { followers.delete(place); marks.remove(); },
  };
}
