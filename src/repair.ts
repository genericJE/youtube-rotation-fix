/**
 * Two things can outlive a fullscreen video in Firefox for Android, and either
 * one forces landscape:
 *
 * - the app's own "this tab plays a fullscreen video" flag, which is updated
 *   whenever fullscreen is entered or left;
 * - the orientation lock YouTube asked for, which Firefox stores on the tab and
 *   applies again every time the tab comes back to the front. unlock() clears
 *   it, but is ignored outside fullscreen.
 *
 * So the repair enters fullscreen, unlocks, and leaves again.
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
    if (document.fullscreenElement === root) {
      screen.orientation.unlock();
      await document.exitFullscreen();
    }
    return true;
  } catch (error) {
    console.warn('[youtube-rotation-fix]', error);
    return false;
  } finally {
    await new Promise((resolve) => setTimeout(resolve, LATE_EVENTS_MS));
    repairing = false;
  }
}
