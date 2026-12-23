/** Explicit dependencies of Make: the selected piece taken down to its parts, inside the editor. */
export interface MakeViewPorts {
  readonly dom: Pick<ReturnType<typeof import('../../../kit/presentation/editor-dom').createEditorDom>, '$' | 'document' | 'matchMedia' | 'window'>;
  readonly lifetime: Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen' | 'cleanup' | 'frame' | 'observe'>;
  /** The editor's own scene, camera and canvas: Make draws its boards there, on a layer of their own. */
  readonly resources: Pick<ReturnType<typeof import('../../../view-3d/presentation/viewport-resources.js').createViewportResources>, 'scene' | 'cam' | 'cv' | 'M' | 'decorTexture' | 'frameHooks' | 'R' | 'contact'>;
  /** The editor's own camera framing. */
  readonly camera: Pick<ReturnType<typeof import('../../../view-3d/presentation/camera-controller.js').createCameraController>, 'frameWardrobe' | 'frameBox' | 'camNow' | 'fittedCamera' | 'cameraFitDistance' | 'camRelease' | 'cameraSample' | 'cameraTransition'>;
  /** The scene, read when Make opens: the active piece is the one taken apart. */
  scene(): import('../../../editing/application/projects/editor-scene').EditorScene;
  /** Closes the editor's own panels before Make opens its own. */
  closePanels(): void;
  /** Redraws the bottom toolbar for the current selection (Make's tools while it is open). */
  refreshToolbar(): void;
  /** Opens the full technical drawing set (a paid feature). */
  openDrawings?(): void;
  /** Whether Assembly Studio is enabled (default true). */
  assembly?: boolean;
  /** Whether Drawings & paid cut list exports are enabled (default true). */
  drawings?: boolean;
  /** Whether links into Design check are enabled (default true). */
  designCheck?: boolean;
  /** A short message over the editor. */
  toast(message: string): void;
  /** Saves how a piece goes together with the design, as one undo step; false when nothing changed. */
  setConstruction(id: number, change: Partial<import('../../../design/domain/make/make-construction').Construction>): boolean;
  /** Builds the piece with a method of a family a person chooses (the carcass, the joints, the back), as one undo step;
   * false when nothing changed or it was refused. */
  setMethod?(id: number, family: string, method: string): boolean;
  /** Pays for saving the piece's drawings or cut list (the drawing set's price and pass); false when not paid. */
  pay(): Promise<boolean>;
  /** The gate into assembly for a piece, from the engine's check of the design as it is now (assembly-gate.ts). */
  gate?(piece: number): import('../../../checks/domain/assembly-gate').AssemblyGate;
  /** Leaves Make and opens Design check, where every finding has its fix. */
  openCheck?(): void;
  /** What a piece costs to have built, per builder profile (the quotes of Design check's Price tab, for this piece). */
  estimate?(piece: number): readonly import('../../../checks/domain/catalog/quote').Quote[];
  /** Leaves Make and opens Design check on its Price tab, every line of the estimate. */
  openPrice?(): void;
  /** What the person does in Make and Assembly Studio, one note at a time (product analytics: usage/application/make-usage.ts). */
  note?(note: import('../../../usage/application/make-usage').MakeNote): void;
  /** The methods the business offers in a family (Joints, Back): what Make's switches show. */
  offeredMethods?(family: string): readonly import('../../../catalogue/domain/construction/method-registry').Method[];
  /** PDF Producer metadata (studio name). */
  readonly producer: string;
}
