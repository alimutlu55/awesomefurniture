/**
 * The bar of a mode (Measure, picking pieces for a finish) stands in the toolbar's place. Shows or hides `bar`, and says on
 * the editor's root whether any such bar stands there, which is what hides the toolbar (decor-picker.css). It is read from
 * the bars themselves, so a mode that ends does not bring the toolbar back under the bar of another.
 */
export function showInToolbarPlace(view: HTMLElement, bar: HTMLElement, shown: boolean): void {
  bar.hidden = !shown;
  view.parentElement?.classList.toggle('picking', !!view.querySelector('.piece-picker:not([hidden])'));
}
