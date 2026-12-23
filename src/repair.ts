/**
 * Firefox for Android keeps its own "this tab plays a fullscreen video" flag
 * and forces landscape while it is set. When the flag outlives the fullscreen
 * session, the only thing a page can do is enter and leave fullscreen again,
 * which makes Firefox send itself a fresh "not fullscreen" update.
 */
let repairing = false;

/** Fullscreen events can arrive a little after the promise has resolved. */
const LATE_EVENTS_MS = 150;

/** Keeps YouTube's player from reacting to the short fullscreen round trip. */
export function hideRepairFromPage(): void {
  for (const type of ['fullscreenchange', 'fullscreenerror']) {
    window.addEventListener(type, (event) => {
      if (repairing) event.stopImmediatePropagation();
    }, true);
  }
}

export function isRepairing(): boolean {
  return repairing;
}

/** Needs a recent tap. Resolves to false when Firefox refused fullscreen. */
export async function repair(): Promise<boolean> {
  if (repairing || document.fullscreenElement) return false;
  const root = document.documentElement;
  repairing = true;
  try {
    await root.requestFullscreen({ navigationUI: 'show' });
    // If YouTube went fullscreen in the meantime, leave that alone.
    if (document.fullscreenElement === root) await document.exitFullscreen();
    return true;
  } catch (error) {
    console.warn('[youtube-rotation-fix]', error);
    return false;
  } finally {
    await new Promise((resolve) => setTimeout(resolve, LATE_EVENTS_MS));
    repairing = false;
  }
}
