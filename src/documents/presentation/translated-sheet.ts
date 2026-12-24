import type { Item, Sheet, Table } from '../../basics/domain/drawings/drawing';
import { translate, translateInSense } from '../../kit/presentation/i18n/language';

const all = (texts: readonly string[]) => texts.map(translate);

function item(i: Item): Item {
  if (i.kind === 'note') return { ...i, lines: all(i.lines) };
  if (i.kind === 'dims' && i.labels) return { ...i, labels: Object.fromEntries(Object.entries(i.labels).map(([stop, label]) => [stop, translate(label)])) };
  return i;
}

/** A cutting list names boards in its column "Part". */
const table = (t: Table): Table => ({
  ...t, columns: all(t.columns), notes: all(t.notes),
  rows: t.rows.map(row => row.map((cell, i) => t.columns[i] === 'Part' ? translateInSense(cell, 'board') : translate(cell))),
});

/**
 * A sheet as it is drawn in the page's language. It is made before the sheet is laid out, so a longer word wraps, moves and
 * is measured as any other. Marks, figures and decor codes have no message and stay as they are.
 */
export const translatedSheet = (sheet: Sheet): Sheet => ({
  ...sheet,
  title: translate(sheet.title),
  views: sheet.views.map(view => ({ title: translate(view.title), items: view.items.map(item) })),
  checks: all(sheet.checks),
  ...(sheet.legend && { legend: all(sheet.legend) }),
  ...(sheet.table && { table: table(sheet.table) }),
});
