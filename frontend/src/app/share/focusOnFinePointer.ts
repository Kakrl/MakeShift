/** Mouse or trackpad only, so phones don't pop the keyboard. */
export function focusOnFinePointer(element: HTMLElement | null) {
  if (element && window.matchMedia?.("(pointer: fine)").matches) element.focus();
}
