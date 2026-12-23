#!/usr/bin/env python3
"""Reproduce the stuck landscape on a USB connected phone and check the repair.

Installs dist/ temporarily in the running Firefox, opens a YouTube video, and
recreates both causes: the app's stale fullscreen flag, by sending the internal
message Firefox sends itself, and an orientation lock left behind on the tab, by
asking for one during a fullscreen request that then fails. Motion readings are simulated, so the
phone can stay on the desk. Needs adb and "Remote debugging via USB".
"""
import re
import subprocess
import sys
import time
from pathlib import Path

from rdp import RDP

VIDEO = "aqz-KE-bpKQ"
PORT = 6124
DIST = Path(__file__).resolve().parent.parent / "dist"
REMOTE = "/data/local/tmp/youtube-rotation-fix"


def adb(*args):
    return subprocess.run(["adb", *args], capture_output=True, text=True,
                          timeout=30, check=True).stdout


def requested():
    """What Firefox's own activity asks for, ignoring other apps in the dump."""
    m = re.search(r"\* Hist  #\d+: ActivityRecord\{\S+ u0 org\.mozilla\.firefox/\.App"
                  r".*?requestedOrientation=SCREEN_ORIENTATION_(\w+)",
                  adb("shell", "dumpsys activity activities"), re.S)
    return m.group(1) if m else None


def wait_for(check, seconds=5):
    end = time.time() + seconds
    while time.time() < end:
        if check():
            return True
        time.sleep(0.2)
    return False


class Console:
    def __init__(self, rdp, actor):
        self.rdp, self.actor = rdp, actor

    def js(self, text):
        self.rdp.send({"to": self.actor, "type": "evaluateJSAsync", "text": text})
        while True:
            packet = self.rdp.read_packet()
            if packet.get("type") == "evaluationResult":
                if packet.get("exceptionMessage"):
                    raise RuntimeError(packet["exceptionMessage"])
                return packet.get("result")


def video_tab():
    rdp = RDP(port=PORT)
    tab = next((t for t in rdp.tabs() if VIDEO in (t.get("url") or "")), None)
    return tab and Console(rdp, rdp.console_for(tab))


def parent_process():
    rdp = RDP(port=PORT)
    process = rdp.request({"to": "root", "type": "getProcess", "id": 0})
    target = rdp.request({"to": process["processDescriptor"]["actor"], "type": "getTarget"})
    return Console(rdp, target["process"]["consoleActor"])


def stored_lock():
    """The orientation lock kept on the tab. 0 is none, 12 is landscape."""
    context, pid = parent_process().js(
        f"(() => {{ const c = {WINDOW}.browser.browsingContext;"
        " return c.id + ' ' + c.currentWindowGlobal.osPid })()").split()
    rdp = RDP(port=PORT)
    processes = rdp.request({"to": "root", "type": "listProcesses"},
                            match=lambda p: "processes" in p)["processes"]
    actor = next(p["actor"] for p in processes if p["id"] == int(pid))
    target = rdp.request({"to": actor, "type": "getTarget"}, match=lambda p: "process" in p)
    return Console(rdp, target["process"]["consoleActor"]).js(
        "Components.utils.getGlobalForObject(Services)"
        f".BrowsingContext.get({context}).window.windowUtils.orientationLock")


def leave_and_return():
    adb("shell", "input", "keyevent", "HOME")
    time.sleep(2)
    adb("shell", "am", "start", "-n", "org.mozilla.firefox/.App")
    time.sleep(3)


def install():
    adb("shell", "rm", "-rf", REMOTE)
    adb("push", str(DIST), REMOTE)
    rdp = RDP(port=PORT)
    root = rdp.request({"to": "root", "type": "getRoot"})
    reply = rdp.request({"to": root["addonsActor"], "type": "installTemporaryAddon",
                         "addonPath": REMOTE})
    if "addon" not in reply:
        sys.exit(f"install failed: {reply}")


def dismiss_added_dialog():
    """Firefox covers the page with "... was added" after every install."""
    adb("shell", "uiautomator dump /sdcard/rotation-ui.xml")
    ui = adb("shell", "cat /sdcard/rotation-ui.xml; rm /sdcard/rotation-ui.xml")
    ok = "was added" in ui and re.search(r'text="OK"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', ui)
    if ok:
        x1, y1, x2, y2 = map(int, ok.groups())
        adb("shell", "input", "tap", str((x1 + x2) // 2), str((y1 + y2) // 2))


WINDOW = f"""[...Services.wm.getEnumerator('navigator:geckoview')]
  .find(w => w.browser.currentURI.spec.includes('{VIDEO}'))"""
CLOSE = f"{WINDOW}.WindowEventDispatcher.sendRequest('GeckoView:DOMWindowClose'); 1"
STICK = f"""
{WINDOW}.WindowEventDispatcher.sendRequestForResult('GeckoView:MediaSession:Fullscreen',
    {{enabled: true, metadata: {{width: 1920, height: 1080, duration: 600,
                                 audioTrackCount: 1, videoTrackCount: 1}}}}); 1
"""

LEAK_LOCK = """
addEventListener('click', () => {
  const box = document.body.appendChild(document.createElement('div'));
  box.requestFullscreen().catch(() => {});
  screen.orientation.lock('landscape').catch(() => {});
  box.remove();
}, {once: true, capture: true}); 1
"""

# Swallows real readings and sends simulated ones along window.__g instead.
MOTION = """
window.__g = null;
addEventListener('devicemotion', e => { if (e.isTrusted && !window.__real) e.stopImmediatePropagation(); }, true);
setInterval(() => window.__g && dispatchEvent(new DeviceMotionEvent('devicemotion',
  {accelerationIncludingGravity: window.__g})), 50);
window.__seen = 0;
document.addEventListener('fullscreenchange', () => window.__seen++);
1
"""
UPRIGHT = "window.__g = {x: 0.3, y: 9, z: 3}; 1"
SIDEWAYS = "window.__g = {x: 9.5, y: 0.3, z: 2}; 1"

failures = 0


def report(name, ok, detail=""):
    global failures
    failures += not ok
    print(f"{'ok  ' if ok else 'FAIL'} {name} {detail}", flush=True)


def main():
    adb("forward", f"tcp:{PORT}", "localabstract:org.mozilla.firefox/firefox-debugger-socket")
    if video_tab():
        sys.exit("close the open Big Buck Bunny tab first")
    install()
    adb("shell", "am start -p org.mozilla.firefox -a android.intent.action.VIEW "
                 f"-d 'https://m.youtube.com/watch?v={VIDEO}'")
    if not wait_for(video_tab, 15):
        sys.exit("the test tab never showed up")
    page, firefox = video_tab(), parent_process()
    if not wait_for(lambda: page.js("document.readyState === 'complete'"
                                    " && !!document.querySelector('video')"), 15):
        sys.exit("no video on the page")
    time.sleep(2)
    dismiss_added_dialog()
    time.sleep(1)

    def stick():
        firefox.js(STICK)
        return wait_for(lambda: requested() == "SENSOR_LANDSCAPE"
                        and page.js("screen.orientation.type").startswith("landscape"))

    def tap(x=1700, y=500):  # empty part of the page in landscape
        adb("shell", "input", "tap", str(x), str(y))

    page.js(MOTION)
    page.js("document.querySelectorAll('video').forEach(v => v.volume = 0.02); 1")
    if page.js("document.querySelector('video').paused"):
        adb("shell", "input", "tap", "540", "540")
        time.sleep(2)
        page.js("document.querySelectorAll('video').forEach(v => v.volume = 0.02); 1")
    report("video plays", not page.js("document.querySelector('video').paused"))
    time.sleep(5)  # let the tap's activation run out

    page.js(SIDEWAYS)
    report("stuck state reproduced", stick(), requested())
    time.sleep(1.5)
    tap()
    time.sleep(2)
    report("held sideways: left alone", requested() == "SENSOR_LANDSCAPE")
    time.sleep(4)

    page.js(UPRIGHT)
    time.sleep(1.5)
    report("held upright: waits for a tap", requested() == "SENSOR_LANDSCAPE")
    href = page.js("location.href")
    tap()
    report("held upright: tap repairs", wait_for(lambda: requested() == "USER"), requested())
    report("page never saw the fullscreen round trip", page.js("window.__seen") == 0)
    report("no fullscreen left over", page.js("document.fullscreenElement === null"))
    report("page stayed put", page.js("location.href") == href)
    report("video kept playing", not page.js("document.querySelector('video').paused"))
    time.sleep(5)

    # The user's own way out, YouTube's fullscreen button, must keep working.
    page.js("window.__g = null; 1")
    stick()
    page.js(UPRIGHT)
    time.sleep(1.5)
    page.js("addEventListener('click', () => document.querySelector('#movie_player')"
            ".requestFullscreen(), {once: true, capture: true}); 1")
    tap()
    time.sleep(2.5)
    report("page's own fullscreen is left alone",
           page.js("document.fullscreenElement && document.fullscreenElement.id") == "movie_player")
    page.js("Document.prototype.exitFullscreen.call(document); 1")
    report("and leaving it returns to portrait", wait_for(lambda: requested() == "USER"))
    time.sleep(5)

    page.js("window.__g = null; 1")
    page.js(LEAK_LOCK)
    adb("shell", "input", "tap", "540", "1000")
    time.sleep(1.5)
    leave_and_return()
    report("leaked lock reproduced", requested() == "SENSOR_LANDSCAPE", stored_lock())
    page.js(UPRIGHT)
    time.sleep(4)
    tap()
    report("tap repairs it", wait_for(lambda: requested() == "USER"), requested())
    time.sleep(1)
    leave_and_return()
    report("and it stays repaired after leaving Firefox",
           requested() != "SENSOR_LANDSCAPE" and stored_lock() == 0, stored_lock())

    if "--real-sensor" in sys.argv:
        page.js("window.__real = true; 1")
        page.js("window.__g = null; 1")
        stick()
        time.sleep(1.5)
        tap()
        report("real sensor, phone held upright", wait_for(lambda: requested() == "USER"))
    if "--keep" not in sys.argv:
        firefox.js(CLOSE)


if __name__ == "__main__":
    main()
    sys.exit(1 if failures else 0)
