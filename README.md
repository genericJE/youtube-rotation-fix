# YouTube Rotation Fix

A small Firefox for Android extension for one bug: you leave a fullscreen YouTube video, and Firefox stays in landscape no matter how you hold the phone.

## What it does

**Automatically.** If the screen is in landscape, nothing is fullscreen and you are holding the phone upright, the rotation is stuck. Your next tap on the page then fixes it. The tap still does what it normally does, and the video keeps playing.

**By hand.** Firefox menu > Extensions > *Fix YouTube rotation*, then tap the page once. From another tab, the button takes you to your last used YouTube tab first.

## Why it needs a tap

Firefox for Android remembers whether a tab is playing a fullscreen video, and forces landscape while it thinks so (`MediaSessionFullscreenFeature`). Sometimes that memory outlives the actual fullscreen. What makes it go stale is not known yet.

A web page cannot reset it directly, and `screen.orientation.unlock()` has no effect. Entering and leaving fullscreen does, so the extension does that in a fraction of a second. Browsers only allow fullscreen right after a tap. Firefox may briefly show its "press back to exit" hint.

## Things worth knowing

- A phone lying flat gives no usable reading, so the automatic fix waits until you pick it up. The button works either way.
- The motion sensor is only read while the screen is in unexplained landscape.
- Nothing is stored or sent anywhere.

## Install

Get it from [addons.mozilla.org](https://addons.mozilla.org/firefox/addon/youtube-rotation-fix/) in Firefox for Android 142 or newer.

The signed `.xpi` files are also attached to the [releases](https://github.com/genericJE/youtube-rotation-fix/releases).

## Build

```bash
npm install
npm run build
npm test
npm run lint
```

`python3 scripts/device_test.py` recreates the stuck state on a USB connected phone and checks the repair. It needs adb and *Remote debugging via USB* in Firefox. Add `--real-sensor` while the phone stands upright to test with real motion readings.
