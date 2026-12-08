#!/usr/bin/env python3
"""Click-through test for the online tests page (site/tests/).

Plays every mode the way a student would (clicks, typing, keyboard), with a planned mix of right and
wrong answers, then checks the report against what it did: score, breakdown, mistakes list, timer,
extra time, running out of time, the Hard level, saved mistakes and both "Retry your mistakes" rounds, the
"How real was it?" form (nothing is ever sent) and saved history.
Runs on a desktop screen and a phone screen (light), plus a phone in dark mode, and fails on any
JavaScript error or anything wider than the screen.

  python3 serve.py &                      # the local server must be running
  python3 assessments/clickthrough.py     # about a minute; exit code 1 if anything failed
  python3 assessments/clickthrough.py --quick   # desktop only

Report screenshots go to "temporary screenshots/clickthrough/" (overwritten each run).
Driver: assessments/clickthrough.js. Numerical answers come from the localhost-only window.BTQA hook.
"""
import base64, json, os, shutil, subprocess, sys, tempfile, time, urllib.request, random

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from screenshot import WS, CHROME, OUT  # noqa: E402

URL = "http://localhost:3000/site/tests/"
SHOTS = os.path.join(OUT, "clickthrough")
DRIVER = open(os.path.join(ROOT, "assessments", "clickthrough.js")).read()

# (label, JS call). Each one plays a whole test and checks its report.
SCENARIOS = [
    ("hub", "QA.hub()"),
    ("numerical demo", "QA.numerical('demo')"),
    ("numerical practice", "QA.numerical('practice')"),
    ("numerical timed test", "QA.numerical('standard')"),
    ("numerical timed test, 50% extra time", "QA.numerical('standard', {extra: .5})"),
    ("numerical timed test, time runs out", "QA.numerical('standard', {runOut: 5})"),
    ("numerical quick-fire", "QA.numerical('quick')"),
    ("numerical quick-fire, 25% extra time, time runs out", "QA.numerical('quick', {extra: .25, runOut: 10})"),
    ("numerical type your answer", "QA.numerical('typed')"),
    ("numerical type your answer, double time", "QA.numerical('typed', {extra: 1, wrongEvery: 2})"),
    ("situational judgement demo", "QA.sjt('demo')"),
    ("situational judgement practice", "QA.sjt('practice')"),
    ("situational judgement full test", "QA.sjt('full')"),
    ("situational judgement ranking", "QA.sjt('rank')"),
    ("situational judgement rate each response", "QA.sjt('rate')"),
    ("numerical timed test, hard", "QA.numerical('standard', {level: 'hard'})"),
    ("numerical quick-fire, hard", "QA.numerical('quick', {level: 'hard'})"),
    ("numerical type your answer, hard", "QA.numerical('typed', {level: 'hard'})"),
    ("numerical retry your mistakes", "QA.numRetry()"),
    ("situational judgement full test, hard", "QA.sjt('full', {level: 'hard'})"),
    ("situational judgement retry your mistakes", "QA.sjtRetry()"),
]
# A phone in dark mode only needs to show the screens render: one of each kind.
DARK = {"numerical practice", "numerical type your answer", "situational judgement full test", "situational judgement ranking",
        "situational judgement rate each response", "numerical retry your mistakes", "situational judgement retry your mistakes"}


def errors_since(ws, start):
    out = []
    for ev in ws.events[start:]:
        m, p = ev.get("method"), ev.get("params", {})
        if m == "Runtime.exceptionThrown":
            d = p.get("exceptionDetails", {})
            out.append("JavaScript error: " + (d.get("exception", {}).get("description") or d.get("text", "")).split("\n")[0])
        elif m == "Runtime.consoleAPICalled" and p.get("type") in ("error", "assert"):
            out.append("console error: " + " ".join(str(a.get("value", a.get("description", ""))) for a in p.get("args", [])))
        elif m == "Log.entryAdded" and p.get("entry", {}).get("level") == "error" and not p["entry"].get("url", "").endswith("favicon.ico"):
            out.append("browser error: " + p["entry"].get("text", ""))
    return out


def shoot(ws, path, width):
    h = ws.call("Runtime.evaluate", expression="Math.ceil(document.documentElement.scrollHeight)", returnByValue=True)["result"]["value"]
    shot = ws.call("Page.captureScreenshot", format="png", captureBeyondViewport=True,
                   clip={"x": 0, "y": 0, "width": width, "height": min(h, 6000), "scale": 1})
    with open(path, "wb") as f:
        f.write(base64.b64decode(shot["data"]))


def run_viewport(name, width, mobile, dark, only=None):
    port = random.randint(9300, 9800)
    profile = tempfile.mkdtemp()
    proc = subprocess.Popen([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
                             "--no-default-browser-check", f"--user-data-dir={profile}",
                             # Headless pages count as "in the background", where Chrome slows timers right down.
                             "--disable-background-timer-throttling", "--disable-renderer-backgrounding",
                             "--disable-backgrounding-occluded-windows", "--disable-features=IntensiveWakeUpThrottling",
                             f"--remote-debugging-port={port}", "about:blank"],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    results = []
    try:
        targets = None
        for _ in range(100):
            try:
                targets = json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/json/list", timeout=1))
                if any(t["type"] == "page" for t in targets): break
            except Exception:
                pass
            time.sleep(0.1)
        ws = WS(next(t for t in targets if t["type"] == "page")["webSocketDebuggerUrl"])
        for m in ("Page.enable", "Runtime.enable", "Log.enable"):
            ws.call(m)
        ws.call("Emulation.setDeviceMetricsOverride", width=width, height=844 if mobile else 900,
                deviceScaleFactor=2 if mobile else 1, mobile=mobile)
        if mobile:
            ws.call("Emulation.setTouchEmulationEnabled", enabled=True)
        ws.call("Emulation.setFocusEmulationEnabled", enabled=True)
        ws.call("Emulation.setEmulatedMedia", features=[{"name": "prefers-color-scheme", "value": "dark" if dark else "light"}])
        ws.call("Page.navigate", url=URL)
        deadline = time.time() + 20
        while time.time() < deadline:
            m = ws.recv()
            if "method" in m: ws.events.append(m)
            if m.get("method") == "Page.loadEventFired": break
        ws.call("Runtime.evaluate", expression=DRIVER, returnByValue=True)
        for label, call in SCENARIOS:
            if only and label not in only:
                continue
            start, t1 = len(ws.events), time.time()
            r = ws.call("Runtime.evaluate", expression=call, awaitPromise=True, returnByValue=True)
            if r.get("exceptionDetails"):
                res = {"fails": ["driver error: " + str(r["exceptionDetails"].get("exception", {}).get("description", r["exceptionDetails"]))]}
            else:
                res = r.get("result", {}).get("value") or {"fails": ["the driver returned nothing"]}
            res["fails"] = res.get("fails", []) + errors_since(ws, start)
            res["secs"] = time.time() - t1
            if mobile or res["fails"]:
                slug = label.replace(",", "").replace(" ", "-")
                path = os.path.join(SHOTS, f"{name}-{slug}.png")
                shoot(ws, path, width)
                res["shot"] = os.path.relpath(path, ROOT)
            results.append((label, res))
    finally:
        proc.terminate()
        try: proc.wait(5)
        except Exception: proc.kill()
        shutil.rmtree(profile, ignore_errors=True)
    return results


def main():
    try:
        urllib.request.urlopen(URL, timeout=3)
    except Exception:
        sys.exit("The local server isn't running. Start it with: python3 serve.py")
    shutil.rmtree(SHOTS, ignore_errors=True)
    os.makedirs(SHOTS, exist_ok=True)
    viewports = [("desktop", 1440, False, False, None)]
    if "--quick" not in sys.argv:
        viewports += [("phone", 390, True, False, None), ("phone-dark", 390, True, True, DARK)]
    failed = 0
    t0 = time.time()
    for name, width, mobile, dark, only in viewports:
        print(f"\n{name} ({width}px{', dark' if dark else ''})")
        for label, res in run_viewport(name, width, mobile, dark, only):
            if res["fails"]:
                failed += 1
                print(f"  ❌ {label}")
                for f in res["fails"][:12]:
                    print(f"       {f}")
                if len(res["fails"]) > 12:
                    print(f"       … and {len(res['fails']) - 12} more")
            else:
                print(f"  ✅ {label}: {res.get('summary', '')}" + (f"  ({res['secs']:.0f} s)" if res['secs'] >= 5 else ""))
    print(f"\n{'All passed' if not failed else f'{failed} failed'} in {time.time() - t0:.0f} s. "
          f"Report screenshots: {os.path.relpath(SHOTS, ROOT)}/")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
