#!/usr/bin/env python3
"""Check the situational judgement bank (assessments/sjt.json) and publish it.

    python3 assessments/check_tests.py            # check, then write site/data/tests/
    python3 assessments/check_tests.py --review   # also write private/sjt-review.md for Kayes

Only scenarios Kayes has approved ("checked": true) go into site/data/tests/sjt.json, which
the live site reads. Unchecked ones go into sjt-preview.json, which the page loads only on
localhost. build.py runs publish(), so a broken scenario stops the build.
"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "assessments", "sjt.json")
OUT_DIR = os.path.join(ROOT, "site", "data", "tests")
REVIEW = os.path.join(ROOT, "private", "sjt-review.md")
COMPETENCIES = {"Prioritising", "Integrity", "Teamwork", "Customer focus", "Safety",
                "Learning from feedback", "Communication", "Resilience", "Initiative"}


def load():
    data = json.load(open(SRC, encoding="utf-8"))
    errors, ids = [], set()
    for n, s in enumerate(data["scenarios"], 1):
        where = f"scenario {n} ({s.get('id', '?')})"
        if not s.get("id") or s["id"] in ids:
            errors.append(f"{where}: missing or repeated id")
        ids.add(s.get("id"))
        if s.get("competency") not in COMPETENCIES:
            errors.append(f"{where}: competency must be one of {sorted(COMPETENCIES)}")
        for k in ("setting", "text"):
            if not s.get(k):
                errors.append(f"{where}: '{k}' is missing")
        opts = s.get("options") or []
        if len(opts) != 4:
            errors.append(f"{where}: needs exactly 4 options")
        if sorted(o.get("rank") for o in opts) != [1, 2, 3, 4]:
            errors.append(f"{where}: ranks must be 1, 2, 3 and 4, once each")
        for o in opts:
            if not o.get("text") or not o.get("why"):
                errors.append(f"{where}: every option needs 'text' and 'why'")
        if len({o.get("text") for o in opts}) != len(opts):
            errors.append(f"{where}: two options have the same text")
        if not isinstance(s.get("checked"), bool):
            errors.append(f"{where}: 'checked' must be true or false")
    if errors:
        sys.exit("SJT bank has problems:\n  " + "\n  ".join(errors))
    return data["scenarios"]


def publish():
    sc = load()
    os.makedirs(OUT_DIR, exist_ok=True)
    live = [s for s in sc if s["checked"]]
    for name, items in (("sjt.json", live), ("sjt-preview.json", sc)):
        with open(os.path.join(OUT_DIR, name), "w", encoding="utf-8") as f:
            json.dump({"scenarios": items}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"OK: {len(sc)} SJT scenarios, {len(live)} checked by Kayes and live, {len(sc) - len(live)} waiting for his check.")
    return sc


def review(sc):
    todo = [s for s in sc if not s["checked"]]
    lines = ["# Situational judgement: answer keys to check", "",
             f"{len(todo)} scenarios. For each one: is the order right (1 = most effective, 4 = least)? "
             "Is any reason wrong or unfair? Tell Claude which numbers to change, or say \"approved\".", ""]
    for n, s in enumerate(todo, 1):
        lines += [f"## {n}. {s['competency']} · {s['setting']} (`{s['id']}`)", "", s["text"], ""]
        for o in sorted(s["options"], key=lambda o: o["rank"]):
            lines.append(f"{o['rank']}. **{o['text']}**  \n   _{o['why']}_")
        lines.append("")
    open(REVIEW, "w", encoding="utf-8").write("\n".join(lines))
    print(f"Wrote {os.path.relpath(REVIEW, ROOT)}")


if __name__ == "__main__":
    scenarios = publish()
    if "--review" in sys.argv:
        review(scenarios)
