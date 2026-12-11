#!/usr/bin/env python3
"""Build the published site (docs/) from the page sources (site/).

Every file under site/ is mirrored into docs/ at the same path. HTML pages written
in Artifact format (no <!doctype>/<html>/<head>) are wrapped into complete standalone
documents; pages that already start with <!doctype> (e.g. the Weekly emails) are copied
as they are. GitHub Pages and Vercel both serve docs/. Run after every change:

    python3 build.py
"""
import os, shutil, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC_DIR = os.path.join(ROOT, "site")
OUT_DIR = os.path.join(ROOT, "docs")

# Sources that are never published: the og-card design source (root only) and the
# per-folder CLAUDE.md instructions (any depth).
SKIP = {"og-card.html"}
NEVER_PUBLISH = {"CLAUDE.md", "sjt-preview.json"}  # sjt-preview.json: unchecked SJT keys, localhost only

BASE_CSS = (":root{color-scheme:light;box-sizing:border-box;"
            "padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}"
            "html{scroll-padding-top:env(safe-area-inset-top,0px)}"
            "body{margin:0;padding:0;font:14px -apple-system,BlinkMacSystemFont,sans-serif;background:#fff;color:#000}"
            "img{max-width:100%}[hidden]:not([hidden=until-found i]){display:none!important}")

# Vercel Web Analytics (cookieless). Only loads where Vercel serves the site (breakin.uk, and *.vercel.app previews); GitHub Pages has no such endpoint.
ANALYTICS = ("<script>if(/(^|\\.)breakin\\.uk$|\\.vercel\\.app$/.test(location.hostname)){window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)};"
             "var s=document.createElement('script');s.defer=1;s.src='/_vercel/insights/script.js';document.head.appendChild(s)}</script>")


def wrap(src, depth):
    """Artifact-format page -> full HTML document. Everything up to the first </style> goes in <head>."""
    up = "../" * depth
    cut = src.index("</style>") + len("</style>")
    head, body = src[:cut], src[cut:]
    return ("<!doctype html>\n<html lang=\"en-GB\">\n<head>\n<meta charset=\"utf-8\">\n"
            "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1,viewport-fit=cover\">\n"
            f"<link rel=\"icon\" type=\"image/png\" href=\"{up}favicon.png\">\n"
            f"<style>{BASE_CSS}</style>\n{ANALYTICS}\n{head}\n</head>\n<body>\n{body.strip()}\n</body>\n</html>\n")


def build():
    # Employer database: check employers/employers.json and refresh site/data/employers.json.
    # Stops the build if the database has a problem, so a broken profile never goes live.
    sys.path.insert(0, os.path.join(ROOT, "employers"))
    import check_employers
    check_employers.publish()
    # Situational judgement bank: check assessments/sjt.json and refresh site/data/tests/.
    sys.path.insert(0, os.path.join(ROOT, "assessments"))
    import check_tests
    check_tests.publish()
    if os.path.isdir(OUT_DIR):
        shutil.rmtree(OUT_DIR)
    os.makedirs(OUT_DIR)
    pages = 0
    for dirpath, dirnames, filenames in os.walk(SRC_DIR):
        dirnames[:] = [d for d in dirnames if not d.startswith(".")]
        rel_dir = os.path.relpath(dirpath, SRC_DIR)
        depth = 0 if rel_dir == "." else rel_dir.count(os.sep) + 1
        os.makedirs(os.path.join(OUT_DIR, rel_dir), exist_ok=True)
        for name in filenames:
            if name.startswith(".") or name in NEVER_PUBLISH or (depth == 0 and name in SKIP):
                continue
            src_path = os.path.join(dirpath, name)
            out_path = os.path.join(OUT_DIR, rel_dir, name)
            if name.endswith(".html"):
                src = open(src_path, encoding="utf-8").read()
                if not src.lstrip()[:15].lower().startswith("<!doctype"):
                    src = wrap(src, depth)
                    pages += 1
                open(out_path, "w", encoding="utf-8").write(src)
            else:
                shutil.copyfile(src_path, out_path)
    shutil.copyfile(os.path.join(ROOT, "Brand_assets", "breakin-emblem.png"), os.path.join(OUT_DIR, "favicon.png"))
    open(os.path.join(OUT_DIR, ".nojekyll"), "w").close()
    print(f"Built docs/ ({pages} pages wrapped)")


if __name__ == "__main__":
    build()
