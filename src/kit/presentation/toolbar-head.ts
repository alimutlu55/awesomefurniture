import { ibIcon, icon } from './editor-format.js';

/**
 * The line over a selection's tools: what is selected and its size, the way back to what it is part of, Undo and Redo,
 * and the bin that takes it away. It is the top of the bar's one surface and rides up with it when More opens
 * (toolbar-drawer.ts). Remove is always here, never a tool among the others (contextual-actions.js removeTool).
 */

/** What a selection is called on the bar. `up`: it is part of something the back arrow goes to. `bad`: what
 * `detail` says is wrong with it. */
export interface ToolbarTitle {
  readonly name: string; readonly detail?: string | undefined; readonly up?: boolean | undefined;
  readonly bad?: boolean | undefined;
}

export interface ToolbarHead {
  readonly element: HTMLElement;
  /** Shows the selection's name and the bin for `remove` (its key, label, and why not now when it is blocked). */
  render(title: ToolbarTitle | undefined, remove: { readonly key: string; readonly label: string; readonly blocked?: string | undefined } | undefined): void;
}

export function createToolbarHead(document: Document, { undo, redo, up, remove }: {
  undo: HTMLElement; redo: HTMLElement; up(): void; remove(key: string, trigger: HTMLElement): void;
}): ToolbarHead {
  const element = document.createElement('div');
  element.className = 'contextual-head';
  const back = document.createElement('button');
  back.type = 'button'; back.className = 'th-up'; back.innerHTML = icon('back');
  const title = document.createElement('div');
  title.className = 'th-title';
  const name = document.createElement('b'), detail = document.createElement('span');
  name.className = 'th-name'; detail.className = 'th-detail';
  title.append(name, detail);
  const history = document.createElement('div');
  history.className = 'contextual-history';
  for (const [button, label] of [[undo, 'Undo'], [redo, 'Redo']] as const) {
    const text = document.createElement('span');
    text.className = 'contextual-history-label';
    text.textContent = label;
    button.append(text);
  }
  history.append(undo, redo);
  const bin = document.createElement('button');
  bin.type = 'button'; bin.className = 'th-remove'; bin.innerHTML = ibIcon('del');
  element.append(back, title, history, bin);
  back.onclick = () => up();
  bin.onclick = () => { if (bin.dataset.action) remove(bin.dataset.action, bin); };
  let shown = '';
  return {
    element,
    render(next, removal) {
      const key = JSON.stringify([next, removal]);
      if (key === shown) return;
      shown = key;
      element.hidden = !next;
      if (!next) return;
      name.textContent = next.name;
      detail.textContent = next.detail ?? '';
      detail.hidden = !next.detail;
      detail.classList.toggle('bad', !!next.bad);
      back.hidden = !next.up;
      back.setAttribute('aria-label', 'Back');
      bin.hidden = !removal;
      bin.disabled = !!removal?.blocked;
      if (!removal) { delete bin.dataset.action; return; }
      bin.dataset.action = removal.key;
      // "Remove wall" already names what goes; a bare "Remove" does not.
      bin.setAttribute('aria-label', removal.label.includes(' ') ? removal.label : `${removal.label} ${next.name.toLowerCase()}`);
      bin.title = removal.blocked ?? removal.label;
    },
  };
}
