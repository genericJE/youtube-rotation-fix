import { browser, FIX_MESSAGE } from './browser.ts';
import { UprightTimer } from './gravity.ts';
import { promptForTap } from './prompt.ts';
import { hideRepairFromPage, isRepairing, repair } from './repair.ts';

/** Time for YouTube to act on a tap first, e.g. on its own fullscreen button. */
const TAP_GRACE_MS = 250;
/** Time for Android to rotate back after a repair. */
const SETTLE_MS = 1500;
/** Give up after this many failed repairs until the screen is portrait again. */
const MAX_ATTEMPTS = 2;

const upright = new UprightTimer();
let watching = false;
let stuck = false;
let attempts = 0;
let settling = false;

function suspicious(): boolean {
  return screen.orientation.type.startsWith('landscape')
    && !document.fullscreenElement
    && document.visibilityState === 'visible'
    && attempts < MAX_ATTEMPTS
    && !settling;
}

/** Runs the motion sensor only while the screen is in unexplained landscape. */
function refresh(): void {
  if (isRepairing()) return;
  if (screen.orientation.type.startsWith('portrait')) attempts = 0;
  const wanted = suspicious();
  if (!wanted) stuck = false;
  if (wanted === watching) return;
  watching = wanted;
  upright.reset();
  if (wanted) window.addEventListener('devicemotion', onMotion);
  else window.removeEventListener('devicemotion', onMotion);
}

function onMotion(event: DeviceMotionEvent): void {
  const gravity = event.accelerationIncludingGravity;
  if (!gravity) return;
  stuck = upright.update(gravity, performance.now());
  // The tap that got us here may still count, so no further one is needed.
  if (stuck && navigator.userActivation.isActive) void autoRepair();
}

function onTap(): void {
  if (stuck) setTimeout(() => void autoRepair(), TAP_GRACE_MS);
}

async function autoRepair(): Promise<void> {
  if (!stuck || !suspicious() || !navigator.userActivation.isActive) return;
  attempts++;
  settling = true;
  refresh();
  await repair();
  setTimeout(() => {
    settling = false;
    refresh();
  }, SETTLE_MS);
}

function manualRepair(): void {
  attempts = 0;
  if (navigator.userActivation.isActive) void repair().then(refresh);
  else promptForTap(() => void repair().then(refresh));
}

hideRepairFromPage();
browser.runtime.onMessage.addListener((message) => {
  if (message === FIX_MESSAGE) manualRepair();
});

if (/Android/.test(navigator.userAgent)) {
  screen.orientation.addEventListener('change', refresh);
  document.addEventListener('fullscreenchange', refresh);
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pageshow', refresh);
  window.addEventListener('pointerup', onTap, true);
  refresh();
}
