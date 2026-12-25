/** The piece a design is about, for where one has to be chosen among several: the one with the largest front, of equals the
 * first. There must be one. */
export const mainPiece = <Piece extends { readonly state: { readonly w: number; readonly h: number } }>(pieces: readonly Piece[]): Piece =>
  pieces.reduce((main, piece) => piece.state.w * piece.state.h > main.state.w * main.state.h ? piece : main);
