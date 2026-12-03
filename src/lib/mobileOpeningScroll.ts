/** Reset every possible page scroll owner, including nested iOS overflow roots. */
export function resetMobileOpeningScroll(): void {
  if (!window.matchMedia('(max-width: 767px)').matches) return;
  const reset = () => {
    // Do not move a newly opened editor while a closing sheet is being removed.
    if (document.querySelector('[data-mobile-mode-editor="true"]')) return;
    const opening = document.querySelector<HTMLElement>('[data-mobile-opening]');
    let ancestor: HTMLElement | null = opening;
    while (ancestor) {
      ancestor.scrollTop = 0;
      ancestor = ancestor.parentElement;
    }
    document.scrollingElement?.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  };
  requestAnimationFrame(() => {
    reset();
    requestAnimationFrame(reset);
  });
}
