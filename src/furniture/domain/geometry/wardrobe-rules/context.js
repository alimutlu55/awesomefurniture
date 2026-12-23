/** What every wardrobe rules module receives.
 * @typedef {object} GeometryContext
 * @property {() => import('../../../../design/domain/wardrobe/editor-design').EditorDesign & { sel: number; item: number; divider: number; space: {i:number;x:number;y:number}|null }} getDesign
 * @property {() => number} getBudget
 * @property {import('../../../../catalogue/domain/studio-context').StudioContext} studioCtx The studio context the rules look things up in.
 * @property {readonly import('../../../../design/domain/wardrobe/fittings').FittingKind[] | undefined} [fittings] The kinds Auto design may
 * place (B23); absent, every kind.
 */
export {};
