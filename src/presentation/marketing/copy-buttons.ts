/** Every button with `data-copy` copies that text and says so for a moment. */
export function mountCopyButtons(root: ParentNode = document): void {
  root.querySelectorAll<HTMLButtonElement>('button[data-copy]').forEach(button => {
    const label = button.textContent;
    let back = 0;
    button.addEventListener('click', () => {
      void navigator.clipboard.writeText(button.dataset.copy ?? '').then(() => {
        button.textContent = 'Copied';
        clearTimeout(back);
        back = window.setTimeout(() => { button.textContent = label; }, 1600);
      }, () => { button.textContent = 'Select the text to copy it'; });
    });
  });
}
