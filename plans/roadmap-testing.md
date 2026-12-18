# Roadmap: testing — end to end, every browser, screenshots

Written 2026-12-18. Status: nothing built. A note so it is not forgotten; each phase decides its
details when it starts.

## Why

Today (`CLAUDE.md` → Commands):

- `pnpm test:browser`: Vitest browser mode, **Chromium only**, against the built `dist/index.html`;
  one test file per example (`tests/*.test.ts`), each loading the page in an iframe.
- `pnpm test:e2e`: Playwright, only the two Wikiwijs pages against the recorded official player.
- **CI does not run the tests** (`.github/workflows/publish.yml` builds and deploys only).
- No screenshots, so a change in how a page looks is not caught.

qti-components moved its cross-browser testing here: its `plans/roadmap-browsers.md` phases
**B6–B8** are PRs in this repo. T1–T3 below are those three; the rest are ours.

The browser floors are qti-components' (its `roadmap-browsers.md`, decided 2026-12-11): Chrome and
Edge current or two back (needs 125), **Safari and iPadOS from 17.5**, **Firefox from 147**. Older
browsers are not supported, but they must get the red `<test-feature-support-check>` banner
instead of a broken page.

## Phases

| #   | Phase                                                         | Needs  | Status |
| --- | ------------------------------------------------------------- | ------ | ------ |
| T0  | CI runs the tests we have                                     | none   | todo   |
| T1  | Every test in Chromium, Firefox and WebKit (qti-components B6) | T0     | todo   |
| T2  | Test the qti-components about to ship (qti-components B7)     | T1     | todo   |
| T3  | Screenshot regression per browser (qti-components B8)         | T1     | todo   |
| T4  | Better end-to-end flows for every example                     | T0     | todo   |
| T5  | Older browsers: the banner, and real Safari / iPad by hand    | T1     | todo   |

```mermaid
flowchart LR
  T0["T0 tests in CI"] --> T1["T1 Chromium, Firefox, WebKit"]
  T1 --> T2["T2 @next and PR builds"]
  T1 --> T3["T3 screenshots per browser"]
  T1 --> T5["T5 older browsers"]
  T0 --> T4["T4 better e2e flows"]
```

### T0 — CI runs the tests we have

- [ ] A `test` job in `publish.yml` on push and pull request: `pnpm test:browser` and
      `pnpm test:e2e` (recorded, no network). Deploy needs it and stays on `main` only.
- [ ] Playwright pinned exactly, so a browser build changes only with a commit.
- [ ] The HTML report and traces uploaded as artifacts on failure.

### T1 — Chromium, Firefox and WebKit (qti-components B6)

- [ ] Vitest browser `instances` for `chromium`, `firefox` and `webkit` (`vitest.workspace.js`);
      the Playwright `e2e/` projects too, where it makes sense (the live Wikiwijs comparison can
      stay Chromium).
- [ ] A test that cannot run in one browser says why and names an issue; no browser is skipped as
      a whole.
- [ ] WebKit is Playwright's WebKit, not Safari: close, not the same. Real Safari is T5.

### T2 — the qti-components about to ship (qti-components B7)

- [ ] The pinned prerelease stays what the deployed site runs. A job installs
      `@citolab/qti-components@next` over the pin and runs the tests: nightly and by hand.
- [ ] The same job takes a pkg.pr.new URL as a `workflow_dispatch` input, to try a qti-components
      PR before it merges.
- [ ] A failure there is a qti-components issue or a cookbook PR here, never a skipped test.

### T3 — screenshot regression (qti-components B8)

- [ ] `toMatchScreenshot` (Vitest browser) or `toHaveScreenshot` (Playwright): pick one at the
      start.
- [ ] Baselines **per browser** (Chromium, Firefox, WebKit), rendered in the Playwright Docker
      image of the pinned version, locally and in CI alike. Never a baseline made on a Mac: macOS
      and Linux render fonts differently.
- [ ] A few stable screens, not every example. Proposed: `minimal` (no theme), one themed
      example's first item, `wikiwijs-formative` after Nakijken (the marks), `examenkompas` in the
      scorer view, a mobile viewport of one page.
- [ ] qti-components' kennisnet VRT keeps guarding the theme in Chromium; here we guard what a
      browser renders differently and the host pages. The same item is not screenshotted in both.
- [ ] Re-blessing is a claim: every changed PNG is opened and the change named in the PR.

### T4 — better end-to-end flows

What the current tests miss, to check per example at the start:

- [ ] Every example has one test that plays it from start to end as a candidate: answer, check,
      navigate, hand in, see the result.
- [ ] Reload in the middle and after hand-in: the session comes back (where the page saves one).
- [ ] Keyboard only: the flow can be done without a mouse; focus is visible.
- [ ] A phone and a tablet viewport, and touch (drag-and-drop interactions).
- [ ] The shell: every `#/<example>/<item>` deep link opens where it says.
- [ ] Decide where each kind of test lives: Vitest browser (`tests/`, fast, iframes) for page
      behaviour, Playwright (`e2e/`) for whole-page flows across browsers and the Wikiwijs
      comparison. Not the same flow in both.

### T5 — older browsers

- [ ] An old-Chrome run (qti-components' `legacy-chrome.mjs`): Chrome for Testing at 125 shows the
      orange banner, 120 the red one, on every example. By hand and nightly, not on every PR.
- [ ] Safari 17.5 and 18 and a real iPad: the flows of T4 by hand (qti-components B2) or on a
      device cloud (BrowserStack or similar: decide, it costs money and sends our pages out).
- [ ] Firefox 147 (the floor, includes ESR 153) pinned once as a run of its own, if T1's current
      Firefox drifts too far from it.
