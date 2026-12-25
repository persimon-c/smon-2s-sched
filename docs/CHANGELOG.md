# Changelog

Notable changes to smon's 2nd sem sched. Dates are in Asia/Manila time.

## 2026-12-25 — UI upgrade, Phase 7

- Shared header injected on both the viewer and builder (`js/chrome.js`) with a working theme toggle and View/Build switch.
- One Share menu on each page: copy link, download PNG, download `.ics`, copy summary as text, and CSV/JSON exports.
- Shared links now open a summary preview card (title, units, days, day pattern chips, Open / Edit in builder) before loading the timetable. Invalid hashes show a recovery state.
- Deep links: `?day=F` (jump to/highlight a day), `#course=CMSC 128` (scroll to and open a course card), `#i=7` (open a generated combination).
- Social link previews with `og:` / `twitter:` meta tags and a 1200×630 preview image (`assets/social-preview.png`).
- Shared footer with published date, data-source tooltips, changelog link, and a prefilled bug-report mailto.

## 2026-12-25 — UI upgrade, Phase 6

- Mobile detail sheet can be swiped down to dismiss.
- Mobile day pager with swipe navigation and per-day class counts.
- Compact touch controls have 44px hit areas on coarse pointers.
- Sticky mobile action bar in the builder (auto-hides while the keyboard is open).

## 2026-12-24 — UI upgrade, Phases 1–5 and 8.1/8.3

- New type scale and WCAG AA text contrast with an automated contrast guard.
- Shared toast system, keyboard shortcuts overlay, and actionable empty/error/invalid states.
- Shared grid model: row density toggle, auto-hide empty days, richer/compact timetable cards.
- Builder direct manipulation (drag custom blocks, draw ranges, resize, undo/redo, autosave drafts, starter combinations).
- Generator improvements including lock/reset controls, constraint diagnostics, and combination preview navigation.
