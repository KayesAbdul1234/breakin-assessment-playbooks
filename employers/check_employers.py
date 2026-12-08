#!/usr/bin/env python3
"""Check BreakIn's employer database and publish the copy the website reads.

    python3 employers/check_employers.py

Reads employers/employers.json (the one you edit), stops with a list of problems if
anything is missing or malformed, and otherwise writes site/data/employers.json without
the private 'notes'. build.py runs this automatically, and newsletter/build_weekly.py
uses load() and match() to put the big-name employers in the Weekly and to link gov.uk
roles to employer profiles. Standard library only.
"""
import datetime as dt, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE = os.path.join(ROOT, "employers", "employers.json")
OUT = os.path.join(ROOT, "site", "data", "employers.json")

# Practice a stage can point to. 'url' is relative to the site root. Until a practice is built, the
# page shows its 'prep' advice instead (no "Coming soon" dead ends). Give a key a 'url' once it's live.
PRACTICE = {
    "arctic-shores": {"label": "Practise the Arctic Shores games", "url": "practice/"},
    "strengths": {"label": "Situational judgement practice",
                  "prep": "These tests show you work situations and ask how you'd respond. Read the employer's values first: the best answers usually deal with the problem directly, honestly and early. Answer as yourself, and check whether each question asks for the most or the least effective response."},
    "video-interview": {"label": "Video interview practice",
                        "prep": "You record answers to questions on screen, often with about 30 seconds to think and a minute or two to answer. Write 6 to 8 short stories (the situation, what you did, the result) and practise answering out loud on your phone's camera. Look at the camera, not the screen."},
    "interview": {"label": "Interview practice",
                  "prep": "Expect questions on why this employer, why this apprenticeship, and times you've shown their values. Prepare one short story for each value, and two questions to ask them."},
    "assessment-centre": {"label": "Assessment centre practice",
                          "prep": "Usually a group task, an interview and sometimes a presentation. In the group task, bring quieter people in, keep an eye on the time and build on other people's ideas. Being the loudest doesn't score well."},
}


PRIVATE = {"notes"}


def _date(s):
    try:
        dt.date.fromisoformat(s)
        return True
    except (TypeError, ValueError):
        return False


def _url(s):
    return isinstance(s, str) and s.startswith("https://")


def problems(db):
    out, seen = [], set()
    for k in ("listing_source", "listing_checked", "tip", "employers"):
        if not db.get(k):
            out.append(f"top level: '{k}' is missing")
    for i, e in enumerate(db.get("employers", [])):
        who = e.get("id") or f"employer #{i + 1}"
        err = lambda msg: out.append(f"{who}: {msg}")
        if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", e.get("id", "")):
            err("'id' must be lowercase words joined by hyphens, e.g. 'british-airways'")
        if e.get("id") in seen:
            err("'id' is used twice")
        seen.add(e.get("id"))
        for k in ("name", "sector"):
            if not e.get(k):
                err(f"'{k}' is missing")
        al = e.get("aliases")
        if not al or any(a != a.lower() for a in al):
            err("'aliases' must be a list of lowercase names, as gov.uk writes the employer")
        li = e.get("listing")
        if li is not None:
            if li.get("group") not in ("employers", "law"):
                err("listing 'group' must be 'employers' or 'law'")
            for k in ("programme", "level", "locations", "closes"):
                if not li.get(k):
                    err(f"listing '{k}' is missing")
            if not _url(li.get("url")):
                err("listing 'url' must start with https://")
        p = e.get("profile")
        if p is None:
            if li is None:
                err("needs a 'listing', a 'profile' or both")
            continue
        for k in ("summary", "levels", "where", "closes"):
            if not p.get(k):
                err(f"profile '{k}' is missing")
        if not _url(p.get("apply_url")):
            err("profile 'apply_url' must start with https://")
        st = p.get("stages") or []
        if len(st) < 2:
            err("profile needs at least 2 'stages'")
        for n, s in enumerate(st, 1):
            if not s.get("name") or not s.get("what"):
                err(f"stage {n} needs a 'name' and a 'what'")
            if s.get("confirmed") is not True:
                err(f"stage {n} ('{s.get('name')}') isn't confirmed by the employer's own page or a mentee report: "
                    "move it to 'notes' until it is, and leave it off the site")
            if s.get("practice") and s["practice"] not in PRACTICE:
                err(f"stage {n}: practice '{s['practice']}' isn't one of {', '.join(PRACTICE)}")
        v = p.get("values")
        if v is not None:
            if not v.get("title") or not v.get("intro") or not _url(v.get("url")):
                err("values need a 'title', an 'intro' and an https 'url'")
            if not v.get("items") or any(not x.get("name") or not x.get("plain") for x in v["items"]):
                err("each value needs a 'name' and a 'plain' meaning")
        if not isinstance(p.get("tips"), list):
            err("profile 'tips' must be a list")
        src = p.get("sources") or []
        if not src or any(not s.get("label") or not _url(s.get("url")) for s in src):
            err("profile needs 'sources', each with a 'label' and an https 'url'")
        for q in p.get("reported_questions") or []:
            if not q.get("question") or not q.get("stage") or not q.get("year"):
                err("each reported question needs 'stage', 'question' and 'year'")
        if not _date(p.get("checked")):
            err("profile 'checked' must be a date like 2026-12-05")
        if p.get("mentor_checked") is not None and not _date(p["mentor_checked"]):
            err("'mentor_checked' must be null or a date like 2026-12-05")
    return out


def load(path=SOURCE):
    db = json.load(open(path, encoding="utf-8"))
    bad = problems(db)
    if bad:
        sys.exit("employers/employers.json has problems:\n  - " + "\n  - ".join(bad))
    return db


def match(employer_name, db):
    """The database id for a gov.uk employer name, or None. 'Amazon UK Services' -> 'amazon'."""
    n = (employer_name or "").lower().replace("’", "'").strip()
    for e in db["employers"]:
        for a in e["aliases"]:
            if re.match(re.escape(a.replace("’", "'")) + r"(?![a-z0-9])", n):
                return e["id"]
    return None


def profiles_live(db):
    """Whether the employer profiles are on the site. 'profiles_live': false in employers.json takes
    them all off (Kayes, 8 Dec 2026: off until each profile is checked line by line against the
    employer's own pages and approved by him). Profiles are still checked, and kept in the database,
    but published as null, so the site, the Weekly and the Sunday email show no profile links."""
    return db.get("profiles_live", True) is not False


def publish(db=None):
    db = db or load()
    live = profiles_live(db)
    public = {
        "generated": dt.date.today().isoformat(),
        "listing_source": db["listing_source"],
        "listing_checked": db["listing_checked"],
        "tip": db["tip"],
        "practice": PRACTICE,
        "employers": [{k: (v if live or k != "profile" else None) for k, v in e.items() if k not in PRIVATE}
                      for e in db["employers"]],
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(public, f, ensure_ascii=False, separators=(",", ":"))
    return public


if __name__ == "__main__":
    db = load()
    pub = publish(db)
    if not profiles_live(db):
        held = [e["name"] for e in db["employers"] if e.get("profile")]
        print(f"OK: {len(pub['employers'])} employers. Profiles are off the site ('profiles_live': false); "
              f"{len(held)} kept in the database: {', '.join(held)}")
        sys.exit(0)
    profiles = [e for e in pub["employers"] if e.get("profile")]
    waiting = [e["name"] for e in profiles if not e["profile"].get("mentor_checked")]
    print(f"OK: {len(pub['employers'])} employers, {len(profiles)} with profiles, every stage confirmed.")
    if waiting:
        print(f"Waiting for a mentor check: {', '.join(waiting)}")
