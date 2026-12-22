import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import { insertChoices, type DrawerAt } from '../../domain/make/insert-fit';
import { drawerInsert, takesInsert } from '../../domain/wardrobe/drawer-inserts';
import type { EditorDesign, EditorItem } from '../../domain/wardrobe/editor-design';
import { fitting } from '../../domain/wardrobe/fittings';
import { purposeDef } from '../../domain/wardrobe/purposes';
import type { ItemEdit } from './command-types';

/** A drawer's insert as an edit changes it: `problem` says why it cannot stand there, `apply` puts it in or takes it out (it
 * mutates `it`, and gives what is said of it). */
export function createInsertEdit({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createInsertEdit');
  return {
    /** Why the drawer does not take the insert, or null. Taking one out is never refused. */
    problem(design: EditorDesign, at: DrawerAt, edit: ItemEdit): string | null {
      if (!edit.insert) return null;
      if (!takesInsert(design.secs[at.bay]?.[at.item]?.k)) return 'Only a drawer takes an insert.';
      const choice = insertChoices(studioCtx, design, at).find(one => one.key === edit.insert);
      return !choice ? 'This insert is not offered here.' : choice.refused ? `${choice.name}: ${choice.refused}` : null;
    },
    /** What a drawer stores stays as it is: only one that says nothing takes the insert's own, and that is said. */
    apply(it: EditorItem, edit: ItemEdit): string | null {
      if (edit.insert === undefined) return null;
      if (edit.insert === null) { delete it.insert; return null; }
      it.insert = edit.insert;
      const stores = drawerInsert(edit.insert)?.stores[0];
      if (it.purpose || !stores || !fitting(it.k)?.purposes.includes(stores)) return null;
      it.purpose = stores;
      return `This drawer now stores: ${purposeDef(stores)!.label}`;
    },
  };
}
