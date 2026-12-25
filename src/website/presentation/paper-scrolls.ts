/** How far round the piece, in pixels, a finger still draws: a line often starts a little outside the board it is for. */
const REACH = 16;

/**
 * On a phone the page's drawing takes up much of the first screen, so its empty paper scrolls the page like the rest of it
 * (`touch-action: pan-y`, marketing.css); a finger put on the piece itself draws. Set on the drawing's card, which holds
 * the page's first drawing and then the Sketch that takes its place.
 */
export function letPaperScroll(card: HTMLElement) {
  card.addEventListener('touchstart', e => {
    const finger = e.touches[0], boards = Array.from(card.querySelectorAll('.skc-panel'), board => board.getBoundingClientRect());
    if (!finger || (e.target as Element).closest('button')) return;
    const { clientX: x, clientY: y } = finger;
    const onPiece = x >= Math.min(...boards.map(b => b.left)) - REACH && x <= Math.max(...boards.map(b => b.right)) + REACH
      && y >= Math.min(...boards.map(b => b.top)) - REACH && y <= Math.max(...boards.map(b => b.bottom)) + REACH;
    if (onPiece) e.preventDefault();
  }, { passive: false });
}
