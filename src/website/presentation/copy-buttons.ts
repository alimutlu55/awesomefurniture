/** Every button with `data-copy` copies that text and says so for a moment, in the words round it (`data-copied`,
 * `data-copy-failed` on the page's main). */
export function mountCopyButtons(root: ParentNode = document): void {
  root.querySelectorAll<HTMLButtonElement>('button[data-copy]').forEach(button => {
    const label = button.textContent, words = button.closest<HTMLElement>('[data-copied]')?.dataset;
    let back = 0;
    button.addEventListener('click', () => {
      void navigator.clipboard.writeText(button.dataset.copy ?? '').then(() => {
        button.textContent = words?.copied ?? label;
        clearTimeout(back);
        back = window.setTimeout(() => { button.textContent = label; }, 1600);
      }, () => { button.textContent = words?.copyFailed ?? label; });
    });
  });
}
