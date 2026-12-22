const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

/** A next step offered over the bar: what is said, the button's word and the tool it runs. `key` is what a close is
 * remembered by: the same suggestion for the same state of the same thing stays closed. `run`: what a tap does where no
 * tool of the selection does it (a step for the whole project). */
export interface Suggestion { readonly key: string; readonly step: string; readonly text: string; readonly action: string; readonly tool: string; readonly run?: (() => void) | undefined }

/**
 * The line over the toolbar that offers the next thing to do: one at a time, with a close button, in the piece picker's
 * bar. What is offered is the host's (`next-steps.ts`); a tap runs the tool as its button on the bar would. It gives way
 * to an open panel, a tool in use and the open drawer, and a suggestion closed stays closed until what it was about changes.
 */
export function createToolbarSuggestion(document: Document, { take, closed }: { take(suggestion: Suggestion, trigger: HTMLElement): void; closed(suggestion: Suggestion): void }) {
  const element = document.createElement('div');
  element.className = 'piece-picker next-step contextual-suggestion'; element.hidden = true;
  element.setAttribute('role', 'group'); element.setAttribute('aria-label', 'Suggestion');
  element.innerHTML = `<button type="button" class="pp-close" data-suggestion-close aria-label="Close">${CROSS}</button>`
    + '<span class="pp-count" aria-live="polite"></span><button type="button" class="pp-apply" data-suggestion-take></button>';
  const text = element.querySelector<HTMLElement>('.pp-count')!, apply = element.querySelector<HTMLButtonElement>('[data-suggestion-take]')!;
  const shut = new Set<string>();
  let shown: Suggestion | null = null;
  element.querySelector<HTMLElement>('[data-suggestion-close]')!.onclick = () => { if (shown) { shut.add(shown.key); closed(shown); } shown = null; element.hidden = true; };
  apply.onclick = () => { const s = shown; if (!s) return; shut.add(s.key); element.hidden = true; shown = null; take(s, apply); };
  return {
    element,
    /** Shows the first of `offers` that is not closed. While the person is busy with something else (a panel, a tool,
     * the open drawer) the styles keep it out of the way (toolbar-layout.css). */
    render(offers: readonly Suggestion[]) {
      const next = offers.find(offer => !shut.has(offer.key));
      shown = next ?? null;
      element.hidden = !next;
      if (!next) return;
      text.textContent = next.text; apply.textContent = next.action; element.dataset.step = next.step;
    },
  };
}
