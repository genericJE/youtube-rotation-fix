export interface Gravity {
  x: number | null;
  y: number | null;
  z: number | null;
}

/** How long the phone must be held upright before landscape counts as stuck. */
export const UPRIGHT_MS = 600;

/**
 * True when gravity runs along the long side of the phone. Readings are in the
 * device's own frame, so they do not change with the screen rotation. A phone
 * lying flat gives no answer: Android keeps the last rotation there by design.
 */
export function isUpright({ x, y }: Gravity): boolean {
  if (x === null || y === null) return false;
  return Math.abs(y) > 5 && Math.abs(y) > 1.5 * Math.abs(x);
}

/** Reports true once every reading over UPRIGHT_MS has been upright. */
export class UprightTimer {
  #since: number | null = null;

  update(gravity: Gravity, now: number): boolean {
    if (!isUpright(gravity)) {
      this.#since = null;
      return false;
    }
    this.#since ??= now;
    return now - this.#since >= UPRIGHT_MS;
  }

  reset(): void {
    this.#since = null;
  }
}
