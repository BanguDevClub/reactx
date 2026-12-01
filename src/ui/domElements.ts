export function byId<T extends HTMLElement>(
  id: string,
  ctor: abstract new (...args: never[]) => T,
): T {
  const el = document.getElementById(id);
  if (!el || !(el instanceof ctor)) {
    throw new Error(`Expected DOM element #${id} to exist`);
  }
  return el;
}

export function setOverlayVisible(element: HTMLElement, visible: boolean): void {
  element.classList.toggle('overlay--visible', visible);
  element.setAttribute('aria-hidden', visible ? 'false' : 'true');
}
