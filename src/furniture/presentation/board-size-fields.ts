import { bindSizeNumber, syncResizeFields, mountSizeControls } from '../../kit/presentation/size-control';
import type { createEditorDom } from '../../kit/presentation/editor-dom';
import type { Changes } from '../../editing/application/changes';
import type { DesignHistory } from '../../editing/application/history/design-edits';
import type { WorkedPiece } from '../../editing/application/projects/editor-scene';

type Lifetime = { listen(target: EventTarget, event: string, handler: (e: Event) => void, options?: AddEventListenerOptions | boolean): void };
type Run = { lo: number; hi: number } | null;

type Ports = {
  dom: ReturnType<typeof createEditorDom>;
  lifetime: Lifetime;
  model: { activeCabinet(): WorkedPiece };
  history: Pick<DesignHistory, 'begin'>;
  changes: Pick<Changes, 'together'>;
  geometry: { boardRun(index: number): Run };
  commands: {
    setDividerHeight(index: number, height: number, options?: { preview?: boolean }): boolean;
    setShelfWidth(index: number, width: number, open?: 'left' | 'right', options?: { preview?: boolean }): boolean;
    shelfOpenEnd(index: number): 'left' | 'right' | null;
  };
};

/**
 * A chosen board's own size in its Size panel, set with a slider as every other size is: a divider's height, from its
 * base up to what is above it; a shelf's width, from the support it stands on to the one across (made shorter, from its
 * right end unless it already stands on the right). The gap fields beside them are the panel's own.
 */
export function mountBoardSizeFields({ dom, lifetime, model, history, changes, geometry, commands }: Ports) {
  const panel = dom.$('#pop4'), heightRow = dom.$('#divider-height-row');
  const row = dom.document.createElement('div');
  row.className = 'item-size-pair'; row.hidden = true;
  row.innerHTML = '<label class="item-size-label"><span>Width</span><span class="item-size-field bar-number">'
    + '<input type="number" step="0.5" min="15" inputmode="decimal" aria-label="Shelf width"><small>cm</small></span></label>';
  heightRow.after(row);
  const width = row.querySelector('input')!;
  // Named as the other Size fields are, so the guides know which end it moves (smart-guide-overlay.ts).
  dom.setId(width, 'dwidth');
  const board = () => model.activeCabinet().chosen.divider, openEnd = () => commands.shelfOpenEnd(board()) ?? 'right';

  mountSizeControls({ dom, lifetime, history, changes, fields: [{ input: dom.$('#dheight'), axis: 'height' }, { input: width, axis: 'width' }],
    preview: (input: HTMLInputElement, value: number) => {
      if (input === width) commands.setShelfWidth(board(), value, openEnd(), { preview: true });
      else commands.setDividerHeight(board(), value, { preview: true });
    } });
  bindSizeNumber({ input: width, lifetime, commit: value => { if (!commands.setShelfWidth(board(), value, openEnd())) render(); }, finished: () => render() });

  function render() {
    const d = model.activeCabinet().state.dividers?.[board()], run = d ? geometry.boardRun(board()) : null;
    const shelf = d?.orientation === 'horizontal' && !!run;
    row.hidden = !shelf; row.style.display = shelf ? '' : 'none';
    if (d && run && shelf) {
      width.max = String(Math.round((run.hi - run.lo) * 10) / 10);
      if (dom.document.activeElement !== width) width.value = String(Math.round(((d.x1 ?? 0) - (d.x0 ?? 0)) * 10) / 10);
      width.disabled = d.held === 'pins';
      width.title = d.held === 'pins' ? 'A shelf on pins rests on a board at each end: set it fixed to make it shorter' : '';
    }
    // A divider rises from its base up to what is above it, or the top.
    const input = dom.$('#dheight') as HTMLInputElement;
    if (d && run && !shelf) input.max = String(Math.round((run.hi - (d.y0 ?? 0)) * 10) / 10);
    syncResizeFields(panel);
  }
  return { render };
}
