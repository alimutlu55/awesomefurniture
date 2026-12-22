/** The number of sections.
 * Event bindings only: each binder reads controls and calls commands or presenters it is given. */
/** @param {import('./sections.ports').BindSecMinusPorts} ports */
export function bindSecMinus({ dom, commands }) {
    const { $ } = dom;
    $('#sec-minus').onclick = () => commands.changeSections(-1);
}
/** @param {import('./sections.ports').BindSecPlusPorts} ports */
export function bindSecPlus({ dom, commands }) {
    const { $ } = dom;
    $('#sec-plus').onclick = () => commands.changeSections(1);
}
