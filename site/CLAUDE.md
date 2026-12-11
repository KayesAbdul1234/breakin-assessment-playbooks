# CLAUDE.md: Website (`site/`)

Every page of the BreakIn site lives here: home (`index.html`), online test practice (`tests/`: numerical and situational judgement; content rules and the accuracy standard are in `assessments/CLAUDE.md`), the Arctic Shores practice games, mock and report planner (`practice/`, which sits under the Tests tab: there is no separate Games tab), BreakIn Roles (`roles/`, called BreakIn Weekly until Dec 2026; `weekly/` is now only a redirect to it, and its data still lives in `data/weekly/`). The employer profiles are off the site for now: `employers/` is only a redirect to home, and the real page is kept in `../employers/page/` (see `employers/CLAUDE.md`). Your progress (`account/`) and the privacy page (`privacy/`) belong to BreakIn accounts (`accounts/CLAUDE.md`); every page loads `assets/account.js` after `site.js` for the Sign in button and saving. Shared styles and scripts are in `assets/`. `data/` is generated, so don't hand-edit it: `weekly/` and `live.json` come from the daily Roles pipeline (`newsletter/CLAUDE.md`), and `employers.json` from `employers/employers.json` via `build.py` (`employers/CLAUDE.md`), and `tests/` from `assessments/sjt.json` (`assessments/CLAUDE.md`).

Run every command below from the project root (`/Users/kayes/Desktop/BreakIn`), not from inside `site/`.

## Always Do First
- **Invoke the `frontend-design` skill** before writing any frontend code, every session, no exceptions.

## Reference Images
- If a reference image is provided: match its layout, spacing, typography and colour exactly, built with BreakIn's tokens. Fill it with BreakIn's real content and data, never placeholder images or generic copy. Do not improve or add to the design.
- If no reference image: design from scratch with high craft (see guardrails below).
- Screenshot your output, compare against reference, fix mismatches, re-screenshot. Do at least 2 comparison rounds. Stop only when no visible differences remain or user says so.

## Local Server
- **Always serve on localhost**: never screenshot a `file:///` URL.
- Start the dev server: `python3 serve.py` (serves the project root at `http://localhost:3000`; the landing page is `http://localhost:3000/site/`)
- `serve.py` lives in the project root and needs only the Python standard library. Start it in the background before taking any screenshots.
- Pages written in Artifact format (no `<!doctype>`) are wrapped in the same skeleton the Artifact host adds, so local renders match the published page.
- If the server is already running, do not start a second instance. Check with `curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/site/` (200 = running).

## Screenshot Workflow
- `screenshot.py` (standard library only, no Node or Puppeteer needed) drives the installed Google Chrome (`/Applications/Google Chrome.app`) headless via the DevTools protocol.
- **Always screenshot from localhost:** `python3 screenshot.py http://localhost:3000/site/`
- Screenshots are saved automatically to `./temporary screenshots/screenshot-N.png` (auto-incremented, never overwritten). Captures are full-page by default. The folder is disposable and hidden in the editor; clear it out when it gets big.
- Optional label suffix: `python3 screenshot.py http://localhost:3000/site/ label` → saves as `screenshot-N-label.png`
- Options (combine freely):
  - `--mobile`: true 390px phone width with mobile emulation (don't rely on window size; headless Chrome won't go below ~500px)
  - `--dark`: `prefers-color-scheme: dark` (default is light, regardless of the Mac's system theme)
  - `--width N`: custom viewport width
  - `--top N`: capture only the first N CSS px (e.g. `--top 900` for the hero)
  - `--from Y`: start the capture at Y CSS px; use with `--top` to slice long pages (e.g. `--mobile --from 1400 --top 2600`)
  - `--eval JS`: run JavaScript in the page before capturing (promises are awaited, return value is printed). Use it to click through interactive states (e.g. play the hero game to its finished state) and screenshot the result.
- Each run prints the page height and flags horizontal overflow (`⚠ HORIZONTAL OVERFLOW`) with the elements wider than the viewport, plus any uncaught JavaScript exceptions or console errors (`⚠ N JS/console error(s)`). Treat either as a bug.
- The practice games live at `/site/practice/` and open in an on-page player via `#play-<id>` links (e.g. `http://localhost:3000/site/practice/#play-security`; old `/site/#play-…` links redirect there). Use `--eval` to click through a game and screenshot its play or results state.
- Check every change at desktop, `--mobile`, and `--dark`. Long mobile pages are easier to read in `--from`/`--top` slices.
- `screenshot.py` lives in the project root. Use it as-is.
- After screenshotting, read the PNG from `temporary screenshots/` with the Read tool. Claude can see and analyze the image directly.
- When comparing, be specific: "heading is 32px but reference shows ~24px", "card gap is 16px but should be 24px"
- Check: spacing/padding, font size/weight/line-height, colors (exact hex), alignment, border-radius, shadows, image sizing

## Output Defaults
- One `index.html` per page folder (`site/<page>/index.html`), in Artifact format: no `<!doctype>`/`<head>`; the page's own `<style>` comes first, because `build.py` puts everything up to the first `</style>` into `<head>`.
- Link the shared stylesheet and script (`assets/breakin.css`, `assets/site.js`, with `../` from a subfolder) and use its tokens: colours (`--plum`, `--magenta`, `--ink`, `--muted`, `--surface`, `--line`…), fonts (`--f-display`, `--f-body`, `--f-brand`), spacing (`--s-1`…`--s-8`), radii (`--r-sm/md/lg`), shadows (`--sh-1/2/3`), easing (`--spring`, `--ease-out`). Every token has a dark-mode value, so don't hard-code colours. Page-specific CSS goes in the page's `<style>`. (`practice/` predates the shared file and copies the same tokens inline.)
- **No Tailwind, no CSS frameworks, no build step.** Plain CSS and vanilla JS only.
- **No placeholder images or copy on a published page** (no `placehold.co`, no lorem ipsum). If there's no real asset, show real data (see the taste rules).
- Mobile-first responsive: works at 390px, in dark mode and with reduced motion.

## Brand Assets
- Always check the `Brand_assets/` folder (project root) before designing. It may contain logos, color guides, style guides, or images.
- If assets exist there, use them. Do not use placeholders where real assets are available.
- If a logo is present, use it. If a color palette is defined, use those exact values; do not invent brand colors.

## Anti-Generic Guardrails
- **Colors:** Only the brand tokens in `breakin.css` (plum and magenta, derived from `Brand_assets/`). Never generic framework blues and indigos.
- **Shadows:** Use `--sh-1/2/3` (layered, plum-tinted, low opacity), never a single flat drop shadow.
- **Typography:** Never use the same font for headings and body. Pair a display/serif with a clean sans. Apply tight tracking (`-0.03em`) on large headings, generous line-height (`1.7`) on body.
- **Gradients:** Layer multiple radial gradients. Add grain/texture via SVG noise filter for depth.
- **Animations:** Only animate `transform` and `opacity`. Never `transition-all`. Use spring-style easing.
- **Interactive states:** Every clickable element needs hover, focus-visible, and active states. No exceptions.
- **Images:** Real images only. If text sits on an image, add a gradient overlay so it stays readable (check contrast).
- **Spacing:** Use the `--s-1`…`--s-8` tokens, not one-off pixel values.
- **Depth:** Surfaces should have a layering system (base → elevated → floating), not all sit at the same z-plane.

## Taste rules (from scroll-craft)
Taken from Nate Herk's scroll-craft skill (MIT, `references/taste.md`). We use its design rules, not its scroll-video engine: BreakIn is a tool students use in a hurry, often on a phone.
- **No feature-card grids.** Never build a section as identical icon + heading + text cards, or three equal columns of selling points. Use an asymmetric layout, a list, or plain type. Lists of real data (roles, employer tiles, test stats) are fine as grids.
- **One BreakIn-only moment per page.** Every page gets one interaction that only BreakIn has, built on our own data or the mentor (e.g. the home stage picker, the stage-by-stage route on each employer profile). A restyled default doesn't count.
- **Real assets over generated ones. Never AI-generated people**: the site promises "Real people, not just AI". With no real photo, show real data instead.
- **No invented numbers.** Every count on a page comes from the data files.
- **Spacing and type:** more space above a heading than below it. `text-wrap: balance` on headings, `pretty` on body text. Body text 45 to 75 characters wide.
- **Motion:** hover motion only inside `@media (hover:hover) and (pointer:fine)` (taps fire false hovers on phones). Press feedback on everything pressable. Things enter from `scale(.95)` or a short slide, never `scale(0)`. Reduced motion means fewer, gentler animations, not none: keep fades that explain a change.
- **One label per action**, used everywhere (e.g. "Get BreakIn Roles" for the Roles sign-up).
- **No scroll cues, no `01 / 06` counters**, and at most one small label above a heading per three sections. Numbers only where the content really is a sequence (the five stages, an employer's steps).
- **Check contrast on the rendered page**, light and dark: 4.5:1 for body text, 3:1 for large text, controls and focus rings.

## Hard Rules
- Do not add sections, features, or content not in the reference
- Do not "improve" a reference design; match it
- Do not stop after one screenshot pass
- Do not use `transition-all`
- Do not use default Tailwind blue/indigo as primary color

## When done
Rebuild and publish from the project root as described in the root `CLAUDE.md` (Publishing). Never edit `docs/` by hand.
