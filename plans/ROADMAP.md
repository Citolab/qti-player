# The main roadmap

What we build in qti-player, in which order. Planned work lives here and in the roadmaps it lists;
GitHub issues only for bugs and outside requests (as in qti-components' `plans/ROADMAP.md`).
Updated 2026-12-18.

## TL;DR

**Now**

1. **Testing** ([roadmap-testing.md](roadmap-testing.md)): CI runs the tests (T0), then every test
   in Chromium, Firefox and WebKit (T1), screenshot regression per browser (T3), better
   end-to-end flows for every example (T4), and older browsers (T5). T1–T3 are qti-components'
   `roadmap-browsers.md` B6–B8, built here.

**Later**

- A full report page (`CLAUDE.md` → Architecture: "A full report page comes later").
- Backend scoring through a hook, once qti-components roadmap 5 phase 21 lands (the Wikiwijs
  pages have its place commented).

## Roadmaps

| Roadmap                                | What                                                  | Status         |
| -------------------------------------- | ----------------------------------------------------- | -------------- |
| [roadmap-testing.md](roadmap-testing.md) | e2e, Chromium/Firefox/WebKit, screenshots, old browsers | todo (T0 next) |
