/** Run a state update inside a View Transition when supported. */
export function withViewTransition(update: () => void): void {
  if (typeof document === 'undefined') {
    update()
    return
  }

  const reduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches

  if (
    reduced ||
    typeof document.startViewTransition !== 'function'
  ) {
    update()
    return
  }

  try {
    document.startViewTransition(() => {
      update()
    })
  } catch {
    update()
  }
}
