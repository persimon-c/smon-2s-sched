# Changelog

What's new in smon's 2nd sem sched. Dates are in Asia/Manila time.

## 2026-12-29 — Weekly rhythm, combination previews, frosted glass

- **Weekly rhythm** — a small heatmap showing how packed your week is, with your busiest stretch and a short verdict. Find it under the timetable in the viewer and in the builder's summary tab.
- **Combination previews** — a strip of tiny timetable thumbnails beside the timetable, so you can see all your generated schedules at a glance and click one to preview it. Now in the viewer too.
- **Frosted glass look** — the top bar, menus, pop-ups, modals, toasts and sticky bits now have a soft blurred glass effect.
- **Simpler header** — a cleaner top bar on both pages.
- **Changelog page** — this changelog has its own page now, with a back button to the viewer.
- **Small fixes** — timetable image downloads and highlight colours now match the purple theme.

## 2026-12-25 — Sharing and navigation

- The same header is used on the viewer and builder, with a dark mode switch and a View/Build switch.
- Each page has one Share menu: copy link, download PNG or `.ics`, copy the list as text, and export CSV or JSON.
- Opening a shared link shows a small preview card (title, units, days) before the timetable loads, and broken links show a helpful message instead of a blank page.
- Deep links: link straight to a day, a course, or a specific combination.
- Social links show a proper preview image.
- Shared footer with the last updated date, a changelog link, and a "Report a bug" email link.

## 2026-12-25 — Mobile improvements

- Swipe the course details sheet down to close it on mobile.
- One day at a time on phones, with a day strip that shows class counts and swipe left/right to change days.
- Bigger, easier-to-tap buttons on touch screens.
- In the builder on mobile, a sticky bottom bar shows your units, hours and gaps plus a Generate button.

## 2026-12-24 — First batch of UI upgrades

- New text sizes, better contrast, and a check so contrast can't slip.
- Pop-up messages, a keyboard shortcuts sheet (press `?`), and helpful empty or error screens.
- Timetable: switch between 30-minute and 1-hour rows, hide empty days automatically, and cleaner course cards.
- Builder: drag, resize and draw custom blocks, undo/redo, autosave, a draft switcher, and starter combinations when the timetable is empty.
- Generator: clearer diagnostics, easier comparison of pinned schedules, and quick/advanced filters.

## 2026-12-14 — New courses, one lab per day, shortest Friday

- **More courses** — added COMA 150 and ENG 10 sections from AMIS, with fixtures and tests for the newer AMIS data shape.
- **One lab per day** — a new "At most one lab per day" option stops labs from piling up on the same day, both in the generator and manual picks.
- **Shortest Friday** — the old "Friday by 4 PM" cap became "Shortest Friday": schedules are ranked by least time on Friday, then earliest dismissal.
- **New default** — the published schedule is now the COMA 150 V combination, and presets default to an 18-unit range with all variants.
- **Small fix** — when the minimum and maximum units are equal, the generator summary shows one number instead of a range.

## 2026-12-03 — Guidance and stricter rules

- **First-visit help** — a short instructions pop-up explains how to build a schedule (issue #14).
- **Stricter rules** — the generator now respects slot capacity, consent-required sections, faculty preferences and exclusions, and diverse results.

## 2026-12-01 — First release

- **Sanitized data** — term 1262 catalog from AMIS with a normalizer, CLI, diff tool, fixtures and tests; raw AMIS exports are never committed.
- **Viewer** — weekly timetable, course detail sheet, stats, dark mode, share links, and PNG / `.ics` / CSV exports.
- **Builder** — drag-and-drop timetable, course palette, custom blocks, AMIS JSON import with a validation report, modal focus trap and Escape to close.
- **Generator** — unit limits, day/time filters, room and faculty preferences, slot capacity and consent, weighted ranking, Pareto mode, diverse results, top-K cap, and infeasibility diagnostics with catalog validation (issues #1–#12).
- **Sharing and comparing** — share generator choices via a link, and compare pinned schedules side by side.
- **Lavender stationery theme** — the first maroon/forest palette was replaced with the lavender planner look (PR #13), with new colour tokens and contrast fixes.
