import { mountResizeFields } from '../../layout/presentation/resize-fields.js';
import { bindSizeNumber, syncResizeFields } from '../../kit/presentation/size-control';
import type { createEditorDom } from '../../kit/presentation/editor-dom';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';

type Lifetime = { listen(target: EventTarget, event: string, handler: (e: Event) => void, options?: AddEventListenerOptions | boolean): void };
type Run = { lo: number; hi: number } | null;

type Ports = {
  dom: ReturnType<typeof createEditorDom>;
  lifetime: Lifetime;
  model: { activeCabinet(): { state: EditorDesign & { divider: number } }; snapshot(): string; restore(snapshot: string): void };
  history: { checkpoint(snapshot: string): void };
  geometry: { boardRun(index: number): Run };
  commands: {
    setDividerHeight(index: number, height: number, options?: { preview?: boolean }): boolean;
    setShelfWidth(index: number, width: number, open?: 'left' | 'right', options?: { preview?: boolean }): boolean;
    shelfOpenEnd(index: number): 'left' | 'right' | null;
  };
  refresh(): void;
};

/**
 * A chosen board's own size in its Size panel, set with a slider as every other size is: a divider's height, from its
 * base up to what is above it; a shelf's width, from the support it stands on to the one across (made shorter, from its
 * right end unless it already stands on the right). The gap fields beside them are the panel's own.
 */
export function mountBoardSizeFields({ dom, lifetime, model, history, geometry, commands, refresh }: Ports) {
  const panel = dom.$('#pop4'), heightRow = dom.$('#divider-height-row');
  const row = dom.document.createElement('div');
  row.className = 'item-size-pair'; row.hidden = true;
  row.innerHTML = '<label class="item-size-label"><span>Width</span><span class="item-size-field">'
    + '<input type="number" step="0.5" min="15" inputmode="decimal" aria-label="Shelf width"><small>cm</small></span></label>';
  heightRow.after(row);
  const width = row.querySelector('input')!;
  // Named as the other Size fields are, so the guides know which end it moves (smart-guide-overlay.ts).
  dom.setId(width, 'dwidth');
  const board = () => model.activeCabinet().state.divider, openEnd = () => commands.shelfOpenEnd(board()) ?? 'right';

  mountResizeFields({ dom, lifetime, model, history, refresh, fields: [{ input: dom.$('#dheight'), axis: 'height' }, { input: width, axis: 'width' }],
    preview: (input: HTMLInputElement, value: number) => {
      if (input === width) commands.setShelfWidth(board(), value, openEnd(), { preview: true });
      else commands.setDividerHeight(board(), value, { preview: true });
    } });
  bindSizeNumber({ input: width, lifetime, commit: value => { commands.setShelfWidth(board(), value, openEnd()); refresh(); }, finished: () => render() });

  function render() {
    const { state } = model.activeCabinet(), d = state.dividers?.[state.divider], run = d ? geometry.boardRun(state.divider) : null;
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
