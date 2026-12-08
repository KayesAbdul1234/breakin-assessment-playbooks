#!/usr/bin/env python3
"""Build this week's BreakIn Weekly from the gov.uk Find an Apprenticeship API.

    FAA_API_KEY=... python3 newsletter/build_weekly.py            # edition dated today
    FAA_API_KEY=... python3 newsletter/build_weekly.py --date 2026-12-06

Writes (all inside site/, so build.py publishes them):
  site/data/weekly/<date>.json     this edition: new L4+ roles, closing soon, big-name employers
  site/data/weekly/latest.json     copy of the newest edition (read by the homepage and Weekly page)
  site/data/weekly/index.json      list of every edition (the archive)
  site/data/live.json              every open L4+ role (for the jobs board)

The Sunday email is sent by newsletter/weekly-signup.gs (Google Apps Script), which reads
latest.json from the live site. There is no separate email page.

Big-name employers come from the employer database (employers/employers.json): each one's
'listing' block. Every gov.uk role whose employer is in the database gets an 'eid' (the
employer's id), so the site and the email can link it to that employer's BreakIn profile.

    python3 newsletter/build_weekly.py --relink    # re-apply the employer database to the
                                                   # current edition without calling the API

The API key is read from the FAA_API_KEY environment variable only. Never commit it.
Standard library only, like serve.py and screenshot.py.
"""
import argparse, datetime as dt, json, os, re, sys, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = "https://api.apprenticeships.education.gov.uk/vacancies/vacancy"
DATA_DIR = os.path.join(ROOT, "site", "data", "weekly")
LIVE = os.path.join(ROOT, "site", "data", "live.json")
sys.path.insert(0, os.path.join(ROOT, "employers"))
import check_employers  # noqa: E402  (the employer database: load() and match())
NOT_TOWNS = {"united kingdom", "uk", "gb", "great britain", "england", "scotland", "wales", "northern ireland"}


# ---------- Fetch ----------

def fetch_all(key):
    """Every live vacancy, all levels (the API has no level filter), 100 per page."""
    out, page, pages = [], 1, 1
    while page <= pages:
        url = API + "?" + urllib.parse.urlencode({"PageSize": 100, "PageNumber": page})
        req = urllib.request.Request(url, headers={"X-Version": "2", "Ocp-Apim-Subscription-Key": key,
                                                   "User-Agent": "breakin-weekly"})
        for attempt in range(4):
            try:
                with urllib.request.urlopen(req, timeout=60) as r:
                    d = json.load(r)
                break
            except Exception as e:  # network blip or rate limit: back off and retry
                if attempt == 3:
                    raise SystemExit(f"API page {page} failed: {e}")
                time.sleep(2 * (attempt + 1))
        out += d.get("vacancies", [])
        pages = d.get("totalPages") or 1
        page += 1
        time.sleep(0.25)
    return out


# ---------- Normalise ----------

def town(a):
    for k in ("addressLine4", "addressLine3", "addressLine2", "addressLine1"):
        v = re.sub(r",\s*(GB|UK|United Kingdom|England)$", "", (a.get(k) or "").strip().rstrip(","), flags=re.I)
        if v and v.lower() not in NOT_TOWNS and not re.search(r"\d", v):
            return v
    return (a.get("postcode") or "").split(" ")[0]


def location(v):
    if v.get("isNationalVacancy"):
        return "National"
    towns = []
    for a in v.get("addresses") or []:
        t = town(a)
        if t and t not in towns:
            towns.append(t)
    if not towns:
        return ""
    towns = [tidy_caps(t) for t in towns]
    return towns[0] if len(towns) == 1 else f"{towns[0]} and {len(towns) - 1} more"


def day(s):
    return (s or "")[:10] or None


def normalise(v):
    c = v.get("course") or {}
    a = (v.get("addresses") or [{}])[0]
    wage = (v.get("wage") or {})
    pay = (wage.get("wageAdditionalInformation") or "").strip()
    if not pay and wage.get("wageType") == "ApprenticeshipMinimum":
        pay = "Apprentice minimum wage"
    return {
        "ref": v.get("vacancyReference"),
        "title": re.sub(r"\s+", " ", (v.get("title") or "").strip())[:110],
        "employer": tidy_employer(v.get("employerName") or ""),
        "standard": re.sub(r"\s*\(level \d\)\s*$", "", c.get("title") or "", flags=re.I),
        "level": int(c.get("level") or 0),
        "route": c.get("route") or "Other",
        "location": location(v),
        "lat": a.get("latitude"), "lon": a.get("longitude"),
        "pay": pay[:60],
        "posted": day(v.get("postedDate")),
        "closes": day(v.get("closingDate")),
        "openings": int(v.get("numberOfPositions") or 1),
        "dc": bool(v.get("isDisabilityConfident")),
        "url": v.get("vacancyUrl") or f"https://www.findapprenticeship.service.gov.uk/apprenticeship/reference/{v.get('vacancyReference')}",
    }


KEEP_UPPER = {"UK", "LLP", "PLC", "NHS", "BBC", "BT", "IT", "HR", "AI", "UKI", "EDF", "SSE", "GSK", "HMRC", "DWP", "MOD", "TFL", "UCL", "KPMG", "EY", "PWC", "IBM", "ITV", "M&E", "UK&I"}

SMALL_WORDS = {"THE", "AND", "FOR", "OF", "CO", "&", "LTD", "OUR", "NEW", "ONE", "TOP", "BIG", "ST", "ON", "AT", "IN", "BY"}


def tidy_caps(s):
    """CAPULA LIMITED -> Capula; leave names that already use mixed case alone."""
    s = s.strip()
    if s and s == s.upper() and re.search(r"[A-Z]{3}", s):
        keep = lambda w: w.strip("().,") in KEEP_UPPER or (len(w.strip("().,")) <= 3 and w.strip("().,") not in SMALL_WORDS)
        s = " ".join(w if keep(w) else w.capitalize() for w in s.split())
    return s


def tidy_employer(s):
    s = tidy_caps(s)
    return re.sub(r"[\s,]+(limited|ltd\.?)$", "", s, flags=re.I).strip()


def dedupe(roles):
    seen, out = set(), []
    for r in roles:
        k = (r["employer"].lower(), r["title"].lower(), r["closes"], r["location"].lower())
        if k not in seen:
            seen.add(k)
            out.append(r)
    return out


# ---------- Edition ----------

def listings(db):
    """The Weekly's big-name cards, from each employer's 'listing' in the database."""
    out = {"employers": [], "law": []}
    for e in db["employers"]:
        li = e.get("listing")
        if li:
            out[li["group"]].append({"id": e["id"], "name": e["name"], "profile": bool(e.get("profile")) and check_employers.profiles_live(db),
                                     **{k: li[k] for k in ("programme", "level", "locations", "closes", "url")}})
    return out


def link_roles(roles, db):
    """Tag each role from a database employer with that employer's id ('eid')."""
    for r in roles:
        eid = check_employers.match(r["employer"], db)
        if eid:
            r["eid"] = eid
        else:
            r.pop("eid", None)
    return roles


def apply_db(ed, db):
    """Put the database's big-name employers, source line and tip into an edition."""
    ed.update(listings(db))
    ed["listing_checked"] = db.get("listing_checked", "")
    ed["listing_source"] = db.get("listing_source", "")
    ed["tip"] = db.get("tip", "")
    return ed


def build_edition(roles, today, db):
    t = today.isoformat()
    week_ago = (today - dt.timedelta(days=7)).isoformat()
    soon = (today + dt.timedelta(days=14)).isoformat()
    live = [r for r in roles if r["closes"] and r["closes"] >= t]
    new = [r for r in live if r["posted"] and r["posted"] > week_ago]
    by_size = lambda r: (-r["openings"], r["closes"], r["employer"])
    degree = sorted([r for r in new if r["level"] >= 6], key=by_size)
    higher = [r for r in new if 4 <= r["level"] <= 5]
    groups = {}
    for r in sorted(higher, key=by_size):
        groups.setdefault(r["route"], []).append(r)
    closing = sorted([r for r in live if t < r["closes"] <= soon], key=lambda r: (r["closes"], -r["openings"]))
    return apply_db({
        "date": t,
        "generated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "counts": {"live": len(live), "new_degree": len(degree), "new_higher": len(higher), "closing_soon": len(closing)},
        "closing_soon": closing,
        "new_degree": degree,
        "new_higher": [{"route": k, "roles": v} for k, v in sorted(groups.items(), key=lambda kv: (-len(kv[1]), kv[0]))],
    }, db), live


# ---------- Main ----------

def write_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--date", help="edition date, YYYY-MM-DD (default: today)")
    ap.add_argument("--raw", help="read vacancies from this saved JSON file instead of the API (for testing)")
    ap.add_argument("--save-raw", help="also save the raw API vacancies to this file")
    ap.add_argument("--relink", action="store_true",
                    help="re-apply the employer database to the newest edition and live.json, without the API")
    a = ap.parse_args()
    db = check_employers.load()

    if a.relink:
        return relink(db)
    today = dt.date.fromisoformat(a.date) if a.date else dt.date.today()

    if a.raw:
        vacancies = json.load(open(a.raw, encoding="utf-8"))
    else:
        key = os.environ.get("FAA_API_KEY")
        if not key:
            sys.exit("Set FAA_API_KEY to your Find an apprenticeship API key.")
        vacancies = fetch_all(key)
        if a.save_raw:
            write_json(a.save_raw, vacancies)

    roles = link_roles(dedupe([normalise(v) for v in vacancies if ((v.get("course") or {}).get("level") or 0) >= 4]), db)
    ed, live = build_edition(roles, today, db)

    write_json(os.path.join(DATA_DIR, f"{ed['date']}.json"), ed)
    write_json(os.path.join(DATA_DIR, "latest.json"), ed)
    write_json(LIVE,
               {"date": ed["date"], "roles": sorted(live, key=lambda r: (r["closes"], r["employer"]))})
    idx_path = os.path.join(DATA_DIR, "index.json")
    idx = json.load(open(idx_path, encoding="utf-8")) if os.path.exists(idx_path) else {"editions": []}
    idx["editions"] = [x for x in idx["editions"] if x["date"] != ed["date"]] + [{"date": ed["date"], **ed["counts"]}]
    idx["editions"].sort(key=lambda x: x["date"], reverse=True)
    write_json(idx_path, idx)

    c = ed["counts"]
    print(f"Edition {ed['date']}: {len(vacancies)} vacancies fetched, {c['live']} live L4+, "
          f"{c['new_degree']} new degree, {c['new_higher']} new higher, {c['closing_soon']} closing soon")


def relink(db):
    """Refresh the newest edition and live.json from the employer database (no API call)."""
    latest = json.load(open(os.path.join(DATA_DIR, "latest.json"), encoding="utf-8"))
    for r in latest["closing_soon"] + latest["new_degree"]:
        link_roles([r], db)
    for g in latest["new_higher"]:
        link_roles(g["roles"], db)
    apply_db(latest, db)
    write_json(os.path.join(DATA_DIR, "latest.json"), latest)
    write_json(os.path.join(DATA_DIR, f"{latest['date']}.json"), latest)
    live = json.load(open(LIVE, encoding="utf-8"))
    link_roles(live["roles"], db)
    write_json(LIVE, live)
    n = sum(1 for r in live["roles"] if r.get("eid"))
    print(f"Relinked edition {latest['date']}: {len(latest['employers'])} big-name employers, "
          f"{len(latest['law'])} law firms, {n} live gov.uk roles linked to an employer profile")


if __name__ == "__main__":
    main()
