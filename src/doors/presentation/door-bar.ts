import type { PlacingBoard } from './door-mode.ports';

interface DoorBarPorts { readonly toolbar: HTMLElement; cancel(): void; middle(): void; place(): void }

/** What ends placing a board, in the toolbar while one is placed (door-mode.ts): Cancel, Middle, Place. */
export function createDoorBar(ports: DoorBarPorts) {
  const doc = ports.toolbar.ownerDocument, row = doc.createElement('div');
  row.className = 'door-row'; row.hidden = true;
  let kind: PlacingBoard['kind'] | null = null;
  const pill = (name: string, words: string, run: () => void) => {
    const button = doc.createElement('button');
    button.type = 'button'; button.className = 'door-act'; button.dataset.doorAct = name; button.textContent = words; button.onclick = run;
    return button;
  };
  return {
    show(board: PlacingBoard | null) {
      // The toolbar gathers what stands in it when it is made (contextual-toolbar.js): the row joins it after.
      if (board && row.parentElement !== ports.toolbar) ports.toolbar.append(row);
      row.hidden = !board;
      if (!board) return;
      if (board.kind !== kind) {
        kind = board.kind;
        const place = pill('place', kind === 'divider' ? 'Place divider' : 'Place shelf', ports.place);
        place.classList.add('main');
        row.replaceChildren(pill('cancel', 'Cancel', ports.cancel), pill('middle', 'Middle', ports.middle), place);
      }
      const place = row.querySelector<HTMLButtonElement>('[data-door-act="place"]')!;
      place.disabled = !!board.reason; place.title = board.reason ?? '';
    },
    dispose() { row.remove(); },
  };
}
