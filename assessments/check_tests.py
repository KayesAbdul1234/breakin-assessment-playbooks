#!/usr/bin/env python3
"""Check the situational judgement bank (assessments/sjt.json), then publish it.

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
COMPETENCIES = {"Prioritising", "Integrity", "Teamwork", "Customer focus", "Safety", "Learning from feedback",
                "Communication", "Resilience", "Initiative", "Adaptability", "Inclusion"}
# A test-wise student picks the longest option. Real tests guard against that, so the keyed
# best answer may be the longest option in at most this share of scenarios (and the keyed
# worst the shortest in at most this share).
MAX_LONGEST_BEST = 1 / 3


def load():
    data = json.load(open(SRC, encoding="utf-8"))
    themes, errors = data.get("themes") or {}, []
    if not themes:
        errors.append("sjt.json needs 'themes': the behaviours a best response can show")
    sc, ids = data["scenarios"], set()
    by_id = {s.get("id"): s for s in sc}
    longest_best = shortest_worst = 0
    for n, s in enumerate(sc, 1):
        where = f"scenario {n} ({s.get('id', '?')})"
        if not s.get("id") or s["id"] in ids:
            errors.append(f"{where}: missing or repeated id")
        ids.add(s.get("id"))
        if s.get("competency") not in COMPETENCIES:
            errors.append(f"{where}: competency must be one of {sorted(COMPETENCIES)}")
        for k in ("setting", "text"):
            if not s.get(k):
                errors.append(f"{where}: '{k}' is missing")
        if not s.get("values") or any(t not in themes for t in s["values"]):
            errors.append(f"{where}: 'values' must list one or more of {sorted(themes)}")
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
        if len(opts) == 4 and all(o.get("text") for o in opts):
            by_len = sorted(opts, key=lambda o: len(o["text"]))
            longest_best += by_len[-1]["rank"] == 1
            shortest_worst += by_len[0]["rank"] == 4
        if not isinstance(s.get("checked"), bool):
            errors.append(f"{where}: 'checked' must be true or false")
        t = s.get("twin")
        if t is not None:
            other = by_id.get(t)
            if not other or other.get("twin") != s.get("id"):
                errors.append(f"{where}: twin '{t}' must exist and name this scenario as its twin")
            elif other.get("competency") != s.get("competency"):
                errors.append(f"{where}: twins must test the same competency")
            elif other.get("text") == s.get("text"):
                errors.append(f"{where}: a twin must use different words")
    if sc and longest_best > len(sc) * MAX_LONGEST_BEST:
        errors.append(f"the best answer is the longest option in {longest_best} of {len(sc)} scenarios: "
                      "shorten some best answers or lengthen weaker ones, so length doesn't give the key away")
    if sc and shortest_worst > len(sc) * MAX_LONGEST_BEST:
        errors.append(f"the worst answer is the shortest option in {shortest_worst} of {len(sc)} scenarios")
    if errors:
        sys.exit("SJT bank has problems:\n  " + "\n  ".join(errors))
    return sc, themes


def publish():
    sc, themes = load()
    os.makedirs(OUT_DIR, exist_ok=True)
    live = [dict(s) for s in sc if s["checked"]]
    live_ids = {s["id"] for s in live}
    for s in live:  # a twin only counts once both halves are approved
        if s.get("twin") not in live_ids:
            s.pop("twin", None)
    for name, items in (("sjt.json", live), ("sjt-preview.json", sc)):
        with open(os.path.join(OUT_DIR, name), "w", encoding="utf-8") as f:
            json.dump({"themes": themes, "scenarios": items}, f, ensure_ascii=False, separators=(",", ":"))
    stale = os.path.join(OUT_DIR, "values.json")  # the old per-employer values map (removed Dec 2026)
    if os.path.exists(stale):
        os.remove(stale)
    pairs = sum(1 for s in sc if s.get("twin")) // 2
    print(f"OK: {len(sc)} SJT scenarios ({pairs} reworded pairs), {len(live)} approved and live, "
          f"{len(sc) - len(live)} waiting for approval.")
    return sc


def review(sc):
    todo = [s for s in sc if not s["checked"]]
    lines = ["# Situational judgement: answer keys to check", "",
             f"{len(todo)} scenarios. For each one: is the order right (1 = most effective, 4 = least)? "
             "Is any reason wrong or unfair? Tell Claude which numbers to change, or say \"approved\".", "",
             "Pairs marked **Twin of** are the same judgement in different words. The full test uses them to "
             "check a student answers consistently, so their keys must match rank for rank.", ""]
    for n, s in enumerate(todo, 1):
        lines += [f"## {n}. {s['competency']} · {s['setting']} (`{s['id']}`)", "",
                  f"Shows: {', '.join(s['values'])}" + (f" · **Twin of** `{s['twin']}`" if s.get("twin") else ""), "",
                  s["text"], ""]
        for o in sorted(s["options"], key=lambda o: o["rank"]):
            lines.append(f"{o['rank']}. **{o['text']}**  \n   _{o['why']}_")
        lines.append("")
    open(REVIEW, "w", encoding="utf-8").write("\n".join(lines))
    print(f"Wrote {os.path.relpath(REVIEW, ROOT)}")


if __name__ == "__main__":
    scenarios = publish()
    if "--review" in sys.argv:
        review(scenarios)
