import type { SpecProblem } from '../domain/design-spec';
import { createMethodChoices } from '../../furniture/application/commands/method-commands';
import type { EditorState } from '../../editing/application/projects/editor-scene';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';

/** A spec piece's methods, chosen as Make's switches choose them, under the studio context. */
export function createSpecMethods({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSpecMethods');
  const { chooseMethod } = createMethodChoices({ studioCtx });

  /** A spec piece's `methods` (how it is built, by method family a person chooses), each chosen as Make's switches choose it
   * (`chooseMethod`): one the business offers that can build the piece, else refused with the reason at its path. */
  function runSpecMethods(design: EditorState, methods: Readonly<Record<string, string>> | undefined,
    path: string): SpecProblem[] {
    const problems: SpecProblem[] = [];
    for (const [family, method] of Object.entries(methods ?? {})) {
      const change = chooseMethod(design, family, method);
      if ('refusal' in change) problems.push({ path: `${path}.methods.${family}`, message: change.refusal });
      else if (change.design.construction) design.construction = change.design.construction;
    }
    return problems;
  }
  return { runSpecMethods };
}
