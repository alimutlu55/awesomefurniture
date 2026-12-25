import type { SketchSheetPorts } from './sketch-sheet.ports';

/** The question asked before a drawing that is not built is left, over the sheet: go on drawing (Escape too), or lose it. */
export function createSketchAsk({ document, host, lifetime }: { readonly document: Document; readonly host: HTMLElement; readonly lifetime: Pick<SketchSheetPorts['lifetime'], 'listen'> }) {
  const card = document.createElement('dialog');
  card.className = 'sk-ask';
  card.setAttribute('role', 'alertdialog'); card.setAttribute('aria-label', 'Leave without building?');
  card.innerHTML = '<h2>Leave without building?</h2><p>What you drew is not in the room yet. If you leave now, it is lost.</p>'
    + '<div><button type="button" data-ask="discard">Discard drawing</button><button type="button" data-ask="keep">Keep drawing</button></div>';
  host.append(card);
  let discard = () => {};
  lifetime.listen(card, 'click', (e: Event) => {
    // The card's presses are its own: the sheet under it hears none of them.
    e.stopPropagation();
    const answer = (e.target as HTMLElement).closest<HTMLElement>('[data-ask]')?.dataset.ask;
    if (!answer) return;
    card.close();
    if (answer === 'discard') discard();
  });
  // Escape closes the dialog by itself; the editor behind does not hear it.
  lifetime.listen(card, 'keydown', (e: Event) => e.stopPropagation());
  return {
    open(lose: () => void) {
      discard = lose;
      if (!card.open) card.showModal();
      card.querySelector<HTMLElement>('[data-ask="keep"]')!.focus();
    },
    shut() { if (card.open) card.close(); },
  };
}
