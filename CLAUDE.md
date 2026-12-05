# CLAUDE.md: BreakIn project map

Free help for students applying to higher and degree apprenticeships. This root file holds only the map and the publishing steps. Each work area has its own `CLAUDE.md` with its rules: **read the one for the area you're working in before you start**, and stay inside that folder unless the task needs another.

| Folder | What lives there | Rules |
|---|---|---|
| `site/` | The website: home, online test practice (`site/tests/`, the one Tests tab), the Arctic Shores practice games / mock / report planner (`site/practice/`, reached from Tests), BreakIn Weekly page (`site/weekly/`), employer profiles (`site/employers/`), shared CSS/JS (`site/assets/`) | `site/CLAUDE.md` (design rules, local server, screenshots) |
| `assessments/` | Online test practice (numerical, situational judgement; verbal, abstract, logical next): the accuracy standard, format specs with sources, the SJT scenario bank and its checker | `assessments/CLAUDE.md` |
| `employers/` | The employer database (`employers.json`): each employer's stages, test, values, tips and Weekly listing, plus the checker that publishes it | `employers/CLAUDE.md` |
| `newsletter/` | BreakIn Weekly: gov.uk pipeline and the Apps Script that runs sign-ups, experience reports and the Sunday email | `newsletter/CLAUDE.md` |
| `private/` | Business plan, old drafts, raw video. Git-ignored, never published | `private/CLAUDE.md` |
| `.claude/skills/` | Project skills Claude Code loads by name: `mentee-test` (the message asking mentees to test a new feature) | each skill's `SKILL.md` |
| `Brand_assets/` | Logo/emblem and brand images. `build.py` takes the favicon from here | (use from `site/`) |
| `docs/` | **Generated** copy of `site/` that GitHub Pages and Vercel serve. Never edit by hand; hidden in the editor sidebar | n/a |
| `.github/workflows/` | Sunday Weekly automation | `newsletter/CLAUDE.md` |
| `temporary screenshots/` | Output of `screenshot.py`. Disposable, git-ignored, hidden in the sidebar | n/a |

Root files: `build.py` (builds `docs/` from `site/`), `serve.py` + `screenshot.py` (local preview tools), `vercel.json`, `README.md`.

## Keeping it tidy
- New work goes into the folder it belongs to. Nothing new loose in the root.
- A new work area gets its own folder **with its own `CLAUDE.md`**, a row in the table above, and a row in `README.md` if it's public.
- Private or unpublished material goes in `private/`.
- `docs/` and `temporary screenshots/` are hidden in VS Code (`.vscode/settings.json`). They still exist, so use the terminal to look inside them.

## Publishing (GitHub Pages + Vercel)
- Repo: https://github.com/KayesAbdul1234/breakin-assessment-playbooks (branch `main`). Live site: https://kayesabdul1234.github.io/breakin-assessment-playbooks/
- Pages serves the `docs/` folder, which must stay at the repo root (Pages can only publish from `/` or `/docs`). Edit `site/`, then run `python3 build.py`, which mirrors `site/` into `docs/` and wraps each page. `CLAUDE.md` files are never copied into `docs/`.
- Vercel deploys every push to `main` (https://breakin-practice.vercel.app/; the old breakin-assessment-playbooks.vercel.app redirects there). `vercel.json` serves the prebuilt `docs/` with no build step, so always commit the rebuilt `docs/`.
- Publish: `python3 build.py && git add -A && git commit -m "..." && git push`. This folder's git uses a repo-scoped deploy key (`~/.ssh/breakin_deploy_ed25519`, set via `core.sshCommand`). Pages rebuilds in about a minute.
