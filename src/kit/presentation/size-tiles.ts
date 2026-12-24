import { esc } from './editor-format.js';
import { bindSizeNumber } from './size-control';

export interface SizeTile { readonly key: string; readonly label: string; readonly value: number; readonly min: number; readonly max: number }

/** The sizes of something, side by side, each typed over in place. Centimetres; they are shown in the person's unit
 * (length-inputs.ts). `set` is told of what is typed. */
export function createSizeTiles({ document, set }: { readonly document: Pick<Document, 'createElement'>; set(key: string, value: number): void }) {
  const host = document.createElement('div');
  host.className = 'bar-nums';
  let shown = '', now: readonly SizeTile[] = [];
  const field = (key: string) => host.querySelector<HTMLInputElement>(`[data-size-tile="${key}"]`)!;
  function write() {
    for (const { key, value, min, max } of now) {
      const input = field(key), root = input.getRootNode() as Document | ShadowRoot;
      input.min = String(min); input.max = String(max);
      if (root.activeElement !== input) input.value = String(Math.round(value * 10) / 10);
    }
  }
  return {
    host,
    render(tiles: readonly SizeTile[]) {
      now = tiles;
      host.hidden = !tiles.length;
      const keys = tiles.map(({ key, label }) => key + label).join();
      if (keys !== shown) {
        shown = keys;
        host.innerHTML = tiles.map(({ key, label }) => `<label><span>${esc(label)}</span><i><input type="number" inputmode="decimal" step="0.1" data-size-tile="${key}" aria-label="${esc(label)}"><small>cm</small></i></label>`).join('');
        for (const { key } of tiles) bindSizeNumber({ input: field(key), lifetime: { listen: (target, type, heard) => { target.addEventListener(type, heard); } },
          commit: value => { if (Number.isFinite(value)) set(key, value); }, finished: write });
      }
      write();
    },
  };
}
