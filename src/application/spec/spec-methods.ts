import type { CatalogPort } from '../../domain/catalog/catalog-port';
import type { SpecProblem } from '../../domain/spec/design-spec';
import { chooseMethod } from '../commands/method-commands';
import type { EditorState } from '../projects/editor-scene';
import type { StudioContext } from '../../domain/catalog/studio-context';

/** A spec piece's `methods` (how it is built, by method family a person chooses), each chosen as Make's switches choose it
 * (`chooseMethod`): one the business offers that can build the piece, else refused with the reason at its path. */
export function runSpecMethods(studioCtx: StudioContext, design: EditorState, methods: Readonly<Record<string, string>> | undefined,
  catalog: Pick<CatalogPort, 'offeredMethods' | 'stamp'>, path: string): SpecProblem[] {
  const problems: SpecProblem[] = [];
  for (const [family, method] of Object.entries(methods ?? {})) {
    const change = chooseMethod(studioCtx, design, family, method, catalog);
    if ('refusal' in change) problems.push({ path: `${path}.methods.${family}`, message: change.refusal });
    else if (change.design.construction) design.construction = change.design.construction;
  }
  return problems;
}
