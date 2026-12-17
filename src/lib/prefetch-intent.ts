/**
 * Event handlers that call `onIntent` when the user shows they are about to open something:
 * the pointer moves over it, keyboard focus lands on it, or a finger/mouse presses it.
 * Used to start loading a screen's data a moment before the click.
 */
export function intentHandlers(onIntent: (() => void) | undefined) {
  if (!onIntent) return {}
  return { onPointerEnter: onIntent, onFocus: onIntent, onPointerDown: onIntent }
}
