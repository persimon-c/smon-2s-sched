# Changelog

Notable changes to smon's 2nd sem sched. Dates are in Asia/Manila time.

## 2026-12-29 — Weekly rhythm, combination previews, frosted glass

- Weekly rhythm heatmap (`js/core/rhythm.js`): a 6 × 25 half-hour grid with row/column totals, concentration, busiest stretch and a plain-language verdict — shown under the viewer timetable and in the builder summary tab.
- Combination previews: a rail of numbered mini timetables beside the timetable in both the builder and the viewer, with click-to-preview, active highlight, collapse-to-header, content-driven width and the same height as the timetable. In the builder the results browser (metrics, thumbnails, list, pins, compare) moved into the generator tab as a third column.
- Header cleanup: the term stamp is now a calendar mark, the old term badge and the viewer's More button are gone, and the sticky header stays in flow on both pages.
- Frosted glass chrome: new `.glass` / `.glass-strong` tokens (blur + saturation, translucent borders, inset highlight, light and dark variants, `@supports` fallback). Applied to the top bar, More/Share/Days popovers, builder mini-summary, mobile action bar, preview rails, modal panels, shortcuts overlay, viewer detail sheet, sticky day header / time column and toasts.
- Changelog page: `changelog.html` renders this file in a frosted-glass card with a back button to the viewer; the footer link now points there.
- Fixes: PNG exports (viewer and builder) now use the plum palette instead of the old maroon banner and slate greys, deep-link highlight rings follow suit, and modal/popover backdrops use a Tailwind 3.4 blur utility that actually renders.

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
