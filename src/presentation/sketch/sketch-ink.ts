/**
 * The pen on the sketch (docs/sketch.md#drawing-freely): a stroke is drawn as ink exactly as the hand makes it, nothing
 * snapped while it is drawn. When the pen lifts the sheet reads it (`readInk`), the ink fades while what it became settles
 * in where it was drawn, and a note beside it says what that is, with Undo. Screen pixels over the drawing: the ink keeps
 * its place whatever the drawing below is redrawn as.
 */
export interface SketchInkPorts {
  /** The drawing area the ink lies over. */
  stage: HTMLElement;
  lifetime: { timeout(fn: () => void, ms: number): unknown };
}

const SVG = 'http://www.w3.org/2000/svg';
const n = (v: number) => Math.round(v * 10) / 10;

export function createSketchInk({ stage, lifetime }: SketchInkPorts) {
  const doc = stage.ownerDocument;
  const layer = doc.createElementNS(SVG, 'svg');
  layer.setAttribute('class', 'sk-ink');
  layer.setAttribute('aria-hidden', 'true');
  const said = doc.createElement('div');
  said.className = 'sk-said';
  said.setAttribute('role', 'status');
  said.hidden = true;
  stage.append(layer, said);
  let path: SVGPathElement | null = null, points: { x: number; y: number }[] = [], shown = 0;

  const local = (clientX: number, clientY: number) => { const box = stage.getBoundingClientRect(); return { x: clientX - box.left, y: clientY - box.top }; };
  const d = () => points.map((p, i) => `${i ? 'L' : 'M'}${n(p.x)} ${n(p.y)}`).join('');

  return {
    /** The pen down at a screen point. */
    start(clientX: number, clientY: number) {
      path = doc.createElementNS(SVG, 'path');
      path.setAttribute('class', 'sk-ink-line');
      layer.append(path);
      points = [local(clientX, clientY)];
      path.setAttribute('d', d());
    },
    /** The pen moved. */
    add(clientX: number, clientY: number) {
      if (!path) return;
      points.push(local(clientX, clientY));
      path.setAttribute('d', d());
    },
    /** The pen lifted: the ink fades (`kept`: what it made is on the drawing; otherwise it fades faster, nothing made). */
    end(kept: boolean) {
      const line = path;
      path = null;
      if (!line) return;
      line.classList.add(kept ? 'is-settling' : 'is-dropped');
      lifetime.timeout(() => line.remove(), 420);
    },
    /** The pen lifted for a tap, or the stroke cancelled: the ink goes at once. */
    drop() { path?.remove(); path = null; },
    get drawing() { return !!path; },
    /** Where the last stroke ended, on the stage. */
    get last() { return points.at(-1) ?? null; },
    /** What the stroke became, beside where it ended; Undo where it changed the drawing. Gone after a moment. */
    say(text: string, undo: boolean, bad = false) {
      const at = points.at(-1), box = stage.getBoundingClientRect();
      said.innerHTML = '';
      const b = doc.createElement('b');
      b.textContent = text;
      said.append(b);
      if (undo) {
        const button = doc.createElement('button');
        button.type = 'button';
        button.dataset.act = 'undo';
        button.textContent = 'Undo';
        said.append(button);
      }
      said.classList.toggle('is-bad', bad);
      said.hidden = false;
      if (at) {
        said.style.left = Math.max(8, Math.min(box.width - 220, at.x + 14)) + 'px';
        said.style.top = Math.max(8, Math.min(box.height - 48, at.y + 14)) + 'px';
      }
      const mine = ++shown;
      lifetime.timeout(() => { if (shown === mine) said.hidden = true; }, undo ? 3200 : 2400);
    },
    hush() { shown++; said.hidden = true; },
    /** Boards and corners just made, in the drawing as redrawn: they settle in. */
    settle(svg: SVGSVGElement, panels: readonly string[], corners: boolean) {
      for (const id of panels) svg.querySelector(`[data-panel="${id}"]`)?.classList.add('is-new');
      if (corners) svg.querySelectorAll('.is-corner').forEach(el => el.classList.add('is-new'));
    },
  };
}
