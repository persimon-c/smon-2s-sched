# UI Upgrade Plan — smon's 2nd sem sched

Status: **complete** — Phase 1, Phase 2, Phase 3, Phase 4 (except 4.1, rejected), Phase 5, Phase 6, Phase 7, Phase 8.1, Phase 8.2, Phase 8.3
Branch: `ui-upgrade` (do **not** push to `main`)
Surfaces in scope: `index.html` (viewer), `build.html` (builder), `js/viewer.js`, `js/core/app.js`, `js/core/generator.js`, `js/share.js`, `styles/tailwind.css`, `tailwind.config.cjs`, `css/app.css`, `css/viewer.css`

Legend: `[S]` small (<½ day) · `[M]` medium (~1 day) · `[L]` large (multi-day)

Shipped, in merge order:

1. **Phase 1** — type scale (`2xs`/`xs`/`sm`), WCAG AA text tokens + `tools/check-contrast.mjs` guard, sticky day header/time column, pre-paint theme script in `build.html`.
2. **Phase 6.1** — `js/core/toast.js`: polite/assertive live regions, dismissible toasts, 6.5 s errors, reduced-motion guard. Both `showToast` implementations deleted.
3. **Phase 8.1** — `js/core/empty-state.js`: four state kinds with real actions; viewer `init()` split into `initBootstrap()`/`initEvents()` so a catalog retry cannot double-bind listeners.
4. **Phase 8.3** — `js/core/shortcuts.js`: overlay built from the same list the handler reads, so it cannot advertise a dead shortcut. Undo/redo rows added once Phase 4.3 landed.
5. **Phase 2** — `js/core/grid-model.js` holds the day list, grid bounds and slot size; viewer row scale (30m/1h toggle, `viewer:row-scale`), auto-hide empty days with a Days popover (`viewer:day-visibility`), three card information tiers by height, card `title` tooltips. Column template and grid min-width derive from `--viewer-cols`; the viewer PNG export uses the same visible-day list. The builder keeps all six columns (it is an editor and needs every drop target) and its PNG export now divides by `DAYS.length` instead of a literal 6.

6. **Phase 4** (4.2–4.6; 4.1 rejected) — sticky mini-summary bar; undo/redo (30-entry history, Ctrl/Cmd+Z, undo toasts); debounced autosave (`smon1262:autosave`) plus a header draft switcher with rename/delete; three clickable starter combos when the timetable is empty; conflict banner rows that jump to and pulse their cards.

7. **Phase 3** — direct manipulation in the builder: custom blocks can be dragged (pointer events, 15-minute snap, live ghost, clamped to the grid, overlap refused) and resized from a bottom handle (30-minute minimum), each move pushing an undo entry; drag on empty grid draws a range that pre-fills the custom-block modal; clashing drops show an "Overlaps …" pill and are blocked.

8. **Phase 5** — generator UX: Quick/Advanced filter disclosure (`smon1262:gen-mode`); debounced live result count beside Generate (capped at 200 solutions / 20k nodes); always-present collapsible "Why these results?" diagnostics that name the dropping filter and expand on zero results; per-metric pinned compare table with winners and deltas; Must/Want/Skip course control with `wantCodes` soft scoring; "Allow almost-valid schedules" fallback that drops one must-have and badges `⚠ N soft miss`; thumbnail result cards with a mini timetable scroller.

9. **Phase 6** — accessibility, mobile & touch: detail sheet swipes down to dismiss on mobile; below `sm` the timetable shows one day at a time with a day strip (counts + tap) and horizontal swipe (monkey-patched swipe guard keeps card taps working), grid fits 390px with no horizontal scroll; 44px touch hit areas on compact controls (chips, prev/next arrows, checkboxes, palette-card buttons); builder sticky bottom action bar on `<sm` with units/hours/gaps + Generate, safe-area padding, keyboard auto-hide, and matching bottom padding on `<main>` so no content hides behind it.
10. **Phase 7** — navigation, sharing & discovery: shared header injected from `js/chrome.js` with active View/Build switch; one Share popover per page; shared-link preview card before the timetable loads plus an invalid-hash recovery state; `?day=` / `#course=` / `#i=` deep links; OG/Twitter metadata with `assets/social-preview.png`; shared footer with published timestamp, data-source tooltip, changelog and prefilled bug-report mailto.
11. **Phase 8.2** — `js/core/rhythm.js`: pure `buildHeatmap(items)` (`6 × 25` half-hour grid, row/column/hour totals, concentration, busiest stretch, verdict) shared by the viewer `<details>` panel under the timetable and the builder summary tab via `renderHeatmap()`; `tests/rhythm.test.mjs` covers empty, placed/overlapping, fixture-published and accessible markup cases.

Remaining: none (4.1 rejected).

---

## 0. Working rules

1. One branch: `git switch -c ui-upgrade`. Never commit to `main`, never `git push origin main`.
2. Bump cache-busting versions (`?v=YYYYMMDDx`) in `index.html` / `build.html` whenever a JS or CSS file changes — this repo already does this per commit.
3. After every phase: `npm test` (normalizer + generator suites must stay green) and `npm run build:css` (Tailwind JIT must only grow, never reset style).
4. No new runtime dependencies. Everything below is achievable with the existing vanilla-JS + Tailwind setup.
5. `prefers-reduced-motion` must be honoured by every new animation.

---

## Phase 1 — Design tokens, legibility, contrast

### 1.1 Type scale floor `[M]`
- **Problem**: ~170 occurrences of `text-[9px]`, `text-[10px]`, `text-[11px]` across `index.html`, `build.html`, `js/viewer.js`, `js/core/app.js`. Body-ish copy at 10px is unreadable.
- **Change**: add to `tailwind.config.cjs` → `theme.extend.fontSize`:
  - `2xs: ['11px', { lineHeight: '1.35' }]` (metadata only)
  - `xs:   ['12px', { lineHeight: '1.45' }]` (body floor)
  - `sm:   ['13px', { lineHeight: '1.45' }]`
- **Migration**: replace arbitrary sizes —
  - `text-[9px]` → `text-2xs` (max 10 occurrences; only in mono timestamps)
  - `text-[10px]` → `text-2xs` for labels, `text-xs` for anything that reads as a sentence
  - `text-[11px]` → `text-xs`
- **Acceptance**: no `text-[9px|10px|11px]` remains except ≤10 documented metadata spots; a course card, a stat label, and a form label all render ≥12px in the default browser zoom.
- **Files**: `tailwind.config.cjs`, `index.html`, `build.html`, `js/viewer.js`, `js/core/app.js`, `css/viewer.css` (card font sizes).

### 1.2 Contrast pass `[M]`

Measured WCAG ratios (computed, not estimated):

| Token | On | Ratio | Verdict |
|---|---|---|---|
| `--planner-dusty #C9B8D9` | paper `#F7F3FC` | **1.69** | fail badly |
| `--planner-dusty #C9B8D9` | white | **1.85** | fail |
| `--planner-muted #7C5A9F` | paper | 5.02 | pass |
| `--planner-muted #7C5A9F` | lavender `#EDE4F8` | **4.46** | marginal fail |
| `--planner-muted #B99AD9` (dark) | plum `#30263D` | 5.91 | pass |
| `--planner-muted #B99AD9` (dark) | surface `#3A2E4B` | 5.19 | pass |
| `--planner-dusty #866EA6` (dark) | plum | **3.26** | fail |
| `--planner-dusty #866EA6` (dark) | surface | **2.87** | fail |
| `--planner-lilac #6D568C` (dark) | plum | **2.29** | never use as text |

The dark `--planner-muted` is fine; **the dark-mode failure is `--planner-dusty`, not `--planner-muted`** (an earlier version of this plan had that backwards).

- **Change** in `styles/tailwind.css`:
  - Light `--planner-dusty: #755C86` → paper 5.28 / white 5.78 / lavender 4.70 (all pass).
  - Light `--planner-muted: #7A5899` → paper 5.21 / lavender 4.63 / white 5.70 (fixes the lavender miss).
  - Dark `--planner-dusty: #B097CE` → surface 4.88 / plum 5.55 / plum-deep 6.44.
  - Keep the pastel hexes **only** for non-text decoration (borders, `border-l-*`, dots). If a decorative tone must stay visually light, introduce `--planner-dusty-deco` instead of reusing the text token.
  - Never use `--planner-lilac` as a text colour on dark; it is a border/ring token.
- **Verify**: paste the table above as a comment block in `styles/tailwind.css` so future edits can re-check the same numbers.
- **Acceptance**: every text-on-background pair ≥4.5:1 (normal) / ≥3:1 (≥18.66px bold) across paper, white, lavender, plum, plum-surface, plum-deep.

### 1.3 Sticky day header + sticky time column `[M]`
- **Problem**: after scrolling ~8 rows, you lose the weekday label; horizontally you lose the hour ruler.
- **Change** (`css/viewer.css` + `js/viewer.js#renderGrid`, `#renderDayHeaders`):
  - `.viewer-day-headers { position: sticky; top: var(--header-h); z-index: 20; }` and give the section `background` so cards don't bleed through.
  - `.viewer-time { position: sticky; left: 0; z-index: 15; background: … }` inside `.viewer-grid` (grid already uses fixed first column).
  - Raise `.viewer-card` z-index handling so a scrolled card doesn't paint over the sticky time column (clip with `overflow: hidden` on `.viewer-day`).
- **Acceptance**: scroll to Friday at 18:00 on desktop — day labels and hour ruler both still visible; no card overlaps the ruler.

---

## Phase 2 — Timetable anatomy

### 2.1 Scale-aware rows `[M]`
- **Problem**: 30-minute rows are 28px on mobile, 24px on desktop; on phones the grid becomes 640px wide and unreadable while tinted cells clip.
- **Change** (`js/viewer.js`):
  - Replace `ROW_HEIGHT` / `getRowHeight()` with a viewport-aware scale: `--compact` (60-min rows) below `md`, `--normal` (30-min rows) at `md+`.
  - Add a persisted toggle `viewer:row-scale` (`31 | 60`) surfaced as a small segmented control in the timetable header: `30m | 1h`.
  - Media query change must re-render (already wired via `resize` → `renderGrid`, keep it, add `matchMedia('(min-width: 768px)')` listener and persist user override).
- **Acceptance**: on a 375px-wide phone the grid fits without horizontal scroll at 60-min scale; toggling to `30m` scrolls horizontally but keeps sticky ruler.

### 2.2 Hide empty days / auto-hide Saturday `[L]`
- **Problem**: with no Saturday class the Saturday column is dead space; same for any empty weekday.
- **Change**:
  - Compute `activeDays = DAYS.filter(day => items.some(i => i.days.includes(day)))`.
  - Weekend rule: `S` hidden unless used **unless** the user forces it via the day-visibility menu.
  - Add a `Days` popover in the timetable header: checkboxes Mon–Sat, plus `Auto (hide empty)` default ON.
  - Persist under `viewer:day-visibility`.
  - `renderGrid` / `renderDayHeaders` / `viewer-day-headers` / `.viewer-grid` must both derive `grid-template-columns` from the same `visibleDays` array (currently hard-coded `64px repeat(6, 1fr)`).
- **Acceptance**: schedule with M/T/W/Th/F only → 5 columns, no horizontal scroll on tablet; forcing Saturday back restores 6 columns.
- **Risk**: `build.html` has its own `grid-cols-[64px_repeat(6,1fr)]` skeleton in `buildGridSkeleton()` and the PNG export hard-codes columns in `exportSchedulePNG()` — both must read the same helper.

### 2.3 Card information hierarchy by height `[S]`
- **Problem**: `.viewer-card.compact` only hides the details line; a 30-minute card still tries to show code + section + time + room.
- **Change** (`js/viewer.js#renderGrid`, `css/viewer.css`):
  - `h < 34` → code + section only (no details line, no faculty).
  - `34 ≤ h < 58` → code + section + `start–end · room` (single line).
  - `h ≥ 58` → add faculty/type line.
  - Replace the `height >= 64` inline check with these three tiers.
- **Acceptance**: no ellipsis-clipped card text at 30-min scale; a 3-hour block shows all four fields.

### 2.4 Truncation tooltips `[S]`
- **Change**: add `title` attributes matching the `aria-label` already computed in `renderGrid` (it already includes code, section, days, time, room). One-line change; also add `data-tooltip` styling optional in `css/viewer.css` if native tooltips feel slow.
- **Acceptance**: hovering a clipped card shows the full "CODE SEC, M W 10:00–11:30, ROOM" string.

---

## Phase 3 — Direct manipulation (builder)

### 3.1 Drag-to-move / drag-to-resize custom blocks `[L]`
- **Scope**: `build.html` only (custom blocks; course sections stay fixed — they mirror AMIS).
- **Change** (`js/core/app.js`):
  - Add `makeBlockDraggable(el, block)`: pointer events, 15-min grid snap (`SLOT_MINS / 2`), clamp to `GRID_START..GRID_END`, live `start–end` chip while dragging.
  - Add bottom-edge resize handle (8px, `cursor: ns-resize`), min duration 30 min.
  - Persist to `state.customBlocks` on pointerup; push an undo entry (see 4.3).
  - Drop indicator: ghost outline at snapped position; refuse drop if it overlaps a course section (flash rose + "overlaps CMSC 128 A").
- **Acceptance**: drag a custom block from Mon 10:00 to Tue 14:30; it snaps to :00/:15/:30/:45, persists after reload, and lands in the drafts store.

### 3.2 Draw-to-create on empty grid `[M]`
- **Change**: pointerdown on empty grid → pointermove draws a selection rectangle → pointerup opens the custom-block modal pre-filled with the drawn day/time range. A click (no drag) keeps today's behaviour (default 1-hour block).
- **Acceptance**: drag from 13:00 to 15:30 on Wednesday opens the modal with `W`, `13:00`, `15:30` prefilled.

### 3.3 Ghost preview + pre-drop collision warning `[M]`
- **Problem**: `renderGhostPreviewOnTimetable()` exists but conflicts are only detected after the drop.
- **Change**: in `handleTimetableDragOver`, compute overlapping sections for the hovered slot and:
  - paint the ghost in emerald when free, rose when clashing;
  - render a single-line pill near the ghost: `Overlaps CS 101 A (M W 10:00–11:30)`;
  - block `drop` when clashing (or allow it and immediately mark the pair as conflict — pick "block" for the builder).
- **Acceptance**: hovering a clashing slot shows the overlap warning before mouse-up.

---

## Phase 4 — Builder layout & state

### 4.1 Left rail (palette) + right inspector (filters) `[L]` — **rejected**
- **Decision (user)**: the three-column layout was built and then rejected — the old full-width timetable on top with the tab switcher below is preferred. Do not retry this item; leave the `palette | generator | summary` tabs as they are.
- Original notes kept for reference:
- **Problem**: three top tabs (`palette | generator | summary`) hide work behind navigation; on desktop there is 1600px of width unused.
- **Change** (`build.html`):
  - `≥lg`: 3-column CSS grid — `280px palette | timetable (flex) | 340px inspector`. Tabs stay as section *headers*, not switchers.
  - `<lg`: keep existing tab switcher unchanged (mobile must not regress).
  - Sticky `top-0` rail/inspector with own scroll (`overscroll-contain`).
  - Palette gets the search field + filter chips permanently visible (currently inside the palette tab).
- **Acceptance**: at 1440px the timetable is centred; dragging from the rail into the grid works without tab switching; at 390px the app behaves exactly as today.
- **Risk**: `handleTimetableDrop` and the ghost preview use `getBoundingClientRect()` on `#timetable-card` — verify positions after the layout change.

### 4.2 Sticky mini-summary bar `[S]`
- **Change**: reuse the existing `xl:flex` metric pill strip, but make it `position: sticky; top: var(--header-h)` and visible at all breakpoints in condensed form: `12u · 4.5h/wk · max 5.0h · 2 gaps · [Generate]`. `Generate` triggers `runScheduleGenerator()`.
- **Acceptance**: metrics + Generate button stay on screen while scrolling a 25-row grid.

### 4.3 Undo/redo + undo toasts `[M]`
- **Change** (`js/core/app.js`):
  - `history = []`, `future = []`, capped at 30 entries; snapshot `{selectionIds, customBlocks, generatorConfig}`.
  - `Cmd/Ctrl+Z` / `Shift+Cmd/Ctrl+Z`.
  - Toasts gain an action slot: `Removed CMSC 128 A · Undo` (needs `showToast(msg, type, { action: {label, onClick} })`).
  - `clearAllSchedule()` and `removeItemByUid()` push history (currently destructive with no confirm).
- **Acceptance**: delete two courses, hit Ctrl+Z twice, exact prior state restored.

### 4.4 Autosaved named drafts + header switcher `[M]`
- **Change**: on every mutation, debounce-300ms write `smon1262:autosave` (single slot). Replace the "Saved drafts" modal entry point with a header `<select>`: `Autosave · Draft A · Draft B · + New`. Keep the modal for rename/delete.
- **Acceptance**: reload the tab → schedule restored; switching drafts swaps the grid without a page reload.

### 4.5 Empty-state coaching `[S]`
- **Change**: when `state.selectedSectionIds.size === 0`, render 3 clickable starter combos from `data/presets` under the empty timetable: title, units, day pattern, one-click apply.
- **Acceptance**: fresh visit shows 3 starters, not an empty grid.

### 4.6 Clickable conflict panel `[S]`
- **Change**: each row in the conflict note becomes a button with `data-uid`; clicking scrolls the card into view + applies a 2s pulse class (reuse `conflict-card` animation).
- **Acceptance**: clicking "CMSC 180 B overlaps SAS 1 X" scrolls both cards into view and pulses them.

---

## Phase 5 — Generator UX

### 5.1 Quick / Advanced disclosure `[M]`
- **Change**: segmented switch above the filters.
  - **Quick**: no-7am, no-4–7pm, shortest Friday, one-lab-per-day, ranking select, SAS prof.
  - **Advanced**: everything currently in the two `<details>` blocks (units, earliest/latest, max days, free day, span, lunch, room include/exclude, weights).
  - Persist the choice; `Advanced` opens `<details>` expanded on first use.

### 5.2 Live result count `[M]`
- **Change**: debounce-400ms re-run with `{ maxSolutions: 200, maxNodes: 20000 }` while filters are toggled; show `~128 valid` badge next to the Run button. Full run only on explicit click.
- **Acceptance**: toggling "No 4–7 PM" updates the badge in <500ms on the 105-section catalog without blocking input.

### 5.3 Explain rejects `[M]`
- **Problem**: `renderPlannerDiagnostics` / `renderGeneratorDiagnostics` already compute per-course funnel counts (`total → afterDay → afterLock → afterGlobal`), but only render them as raw text when a run returns 0.
- **Change**: always show a collapsed "Why these results?" details section; expand automatically on 0 results; format as: `COMA 150: 4 sections → 1 after No 4–7 PM (removes 3)`. Requires the generator to record which *filter* dropped each bundle — extend `generateSchedules` in `js/core/generator.js` to return `diagnostics[].droppedBy: { no4to7pm: 3 }` (additive, tests unaffected).
- **Acceptance**: zero-result run names the specific constraint responsible.

### 5.4 Pinned compare table `[M]`
- **Change**: `renderPinnedCompare()` gains a real diff table: columns = pinned schedules, rows = units / class days / gap hours / longest day / earliest / latest / Friday end / labs per day; best value per row highlighted; diff vs first pin shown as `+1.0h`.
- **Acceptance**: pin 2–4 schedules and see per-metric winners.

### 5.5 Must-have vs nice-to-have `[L]`
- **Change**: replace per-course checkbox with a 3-state control (`Must · Want · Skip`) in the palette.
  - `Must` → hard filter (today's checkbox).
  - `Want` → soft: participates in scoring, and a schedule missing it is still a solution but loses `wantMissPenalty` (new weight, default 0.8).
  - `Skip` → excluded.
  - Config shape: keep `checkedCodes` for back-compat (`Must`), add `wantCodes: []`; `encodeShare`/`decodeShare` in `js/share.js` must round-trip it.
- **Acceptance**: with 2 must + 2 want, a schedule missing one want still appears, ranked below complete ones; share links round-trip.

### 5.6 "Almost valid" mode `[M]`
- **Change**: generator option `allowSoftViolations: 1` — permits exactly one soft violation (one `Want` course missing, or one soft room miss), badges those results `⚠ 1 soft miss` and sorts them last.
- **Acceptance**: a constraint set that yields 0 results with strict rules yields >0 badged results with the toggle on.

### 5.7 Thumbnail result cards `[M]`
- **Change**: replace/augment Prev/Next stepping with a horizontal scroller of result cards. Each card renders a 7×12 mini-grid (CSS grid, absolutely positioned 4px bars per meeting, colour from `PALETTE`) + metrics line. Click = preview.
- **Acceptance**: 20 results scroll horizontally; click a thumbnail and the main timetable updates.

---

## Phase 6 — Accessibility, mobile & touch

### 6.1 Live regions + toast queue `[S]`
- `#toast-container` → `role="status" aria-live="polite"`; conflict note keeps `role="status"`; `#planner-count` gets `aria-live="polite"`.
- Toast component: ✓/!/i icon, dismiss ×, max 3 stacked, dedupe identical text within 5s, 4s timeout, bottom-centre below `sm`.
- **Acceptance**: VoiceOver/NVDA announces "Found 128 conflict-free combinations" and "Share link copied".

### 6.2 Swipe-to-dismiss bottom sheet `[S]`
- Pointer events on `#detail-sheet` header: drag down >80px or velocity >0.5 px/ms → `closeSheet()`. Keep the existing backdrop click + Esc.

### 6.3 Mobile day pager `[L]`
- **Change** below `sm`: replace the horizontally scrolling 6-column grid with one day at a time + a day strip (Mon…Sat with class counts). Swipe left/right or tap to change day. Reuse the sticky ruler (single column).
- **Acceptance**: 390px viewport shows a full day without horizontal scroll; counts visible on the strip.

### 6.4 Tap targets ≥44px `[S]`
- Audit chips, `←/→` nav, checkboxes, palette cards: min `h-11` (44px) hit area on touch (use padding + `-m-*` so visual density is unchanged).

### 6.5 Sticky mobile action bar `[S]`
- `<sm`: fixed bottom bar `12u · 4.5h/wk · gaps 1.0h · [Generate]`, `pb-safe` padding, auto-hides when the on-screen keyboard is open.
- **Acceptance**: no content is permanently hidden behind the bar (footer gets matching `padding-bottom`).

---

## Phase 7 — Navigation, sharing & discovery

### 7.1 Unified header `[M]`
- **Change**: extract the header markup into a single shape used by both pages: logo/`1262` stamp · title · term badge · theme toggle · `Build`/`View` switch · overflow menu.
- **Implementation note**: this is a static site with no build step for HTML; to avoid duplicating, keep the markup in each file but add a comment marker `<!-- header:start -->` / `<!-- header:end -->` and a tiny `tools/sync-header.mjs` script run manually (no CI needed). Alternative (preferred if it grows): inject the header from `js/chrome.js` on both pages.
- **Acceptance**: identical header DOM on both pages; the View/Build switch is highlighted correctly.

### 7.2 Share sheet `[M]`
- **Change**: replace 4 loose buttons with one `Share` button opening a sheet/menu: `Copy link` · `Download PNG` · `Download .ics` · `Copy summary as text` (viewer) / `Export CSV/JSON` (builder). Reuse existing handlers (`copyShareLink`, `downloadPNG`, `downloadICS`, `copySummaryText`).
- **Acceptance**: all four actions reachable from one menu on both desktop and mobile.

### 7.3 Shared-link preview card `[M]`
- **Change**: before `renderAll()` on a decoded hash, render a summary banner: schedule title, `14 units · 5 days`, day pattern chips, `Open` / `Edit in builder`. If the hash fails to decode, show the invalid-hash error state (see 8.1).
- **Acceptance**: a shared link loads into the banner state, and only opens the timetable after "Open".

### 7.4 OG/Twitter meta + preview image `[S]`
- **Change**: add `og:title`, `og:description`, `og:image`, `og:type=website`, `twitter:card=summary_large_image` to both pages. Ship `assets/social-preview.png` (1200×630) generated once from the PNG export path; reference with an absolute URL (GitHub Pages base).
- **Acceptance**: link preview renders in a card validator with title + image.

### 7.5 Deep links `[M]`
- **Change** (`js/viewer.js#loadFromHash` + shared parser):
  - `#course=CMSC 128` → scrolls to the course card, opens the detail sheet.
  - `?day=F` → filters/highlights Friday (or jumps the mobile pager to Friday).
  - `#i=7` → opens combo index 7.
  - Keep the existing compressed `z=`/`c=` share hash as the primary format; these are additive query params parsed before it.
- **Acceptance**: each param works standalone and combined with a share hash.

### 7.6 Footer `[S]`
- **Change**: `Last updated: <date>` from `data/published.json` (already exposed via `renderUpdatedAt`), per-source timestamps in a tooltip, `Changelog` link (new `docs/CHANGELOG.md`), `Report a bug` → `mailto:` prefilled with the current hash + user agent.
- **Acceptance**: footer shows the published date and a working mailto with the share URL embedded.

---

## Phase 8 — New surfaces

### 8.1 Empty / error / invalid states `[M]`
Four distinct states, all with actionable copy:
| State | Trigger | Copy + action |
|---|---|---|
| Catalog load failure | `loadSiteData()` throws / 404 | "Couldn't load the 1262 catalog." → `Retry` + `Open builder` + collapsible error detail |
| Invalid share hash | `decodeShare()` returns null/throws | "This link is broken or from an older version." → `View published schedule` (clears hash) |
| Empty schedule | 0 sections selected | "Your week is empty ✿" → 3 starter combos (Phase 4.5) + "Browse courses" |
| No results | generator returns 0 | "No combo fits all your rules." → `Relax: No 4–7 PM` `Relax: Shortest Friday` buttons that toggle that single constraint and re-run + "Why?" (Phase 5.3) |
- Add a shared `renderState({ kind, title, body, actions })` helper used by both pages so the states look identical.
- **Acceptance**: each state reachable via a manual trigger (temporarily break the URL / catalog path) and renders with a working primary action.

### 8.2 Weekly rhythm heatmap `[M]`
- **Where**: `index.html` under the timetable, collapsible `<details>`; also in `build.html` summary tab.
- **What**: 7×24 grid (Mon–Sat × 07:00–19:00 to match the grid, so `6 × 13 = 78` cells at 26 half-hour rows → use half-hour cells = 6×25, matching `SLOT_MINS`). Cell shading = minutes of class in that slot (0 / 30 / 60+). Reads as "how concentrated is my week".
- **Extra signals**: per-day row total (`4.5h`), per-hour column intensity bar, "busiest stretch" callout, and a concentration score (`occupied slots / total slots`) with a one-line verdict ("2 dense days + 3 free-ish days").
- **Implementation**: pure function `buildHeatmap(items)` → `{ grid, rowTotals, colTotals, concentration, verdict }` in `js/viewer.js`; shared with the builder via a small module `js/core/rhythm.js` (new file, no deps, unit-testable).
- **Acceptance**: unit test for `buildHeatmap` with the fixture catalog; the table renders and updates on every schedule change; keyboard/screen-reader accessible via a text summary (`<caption>` + `aria-describedby`).

### 8.3 Keyboard shortcuts overlay `[M]`
- **Trigger**: `?` (and `Shift+/`), plus a `⌨` header button. `Esc` closes. Rendered as a modal dialog reusing `initModalA11y()` focus trap.
- **Bindings to document and implement**:
  | Key | Action |
  |---|---|
  | `?` / `Shift+/` | Open shortcuts |
  | `Esc` | Close modal / sheet / menu |
  | `←` `→` | Prev / next combination (when results exist) |
  | `Shift+←` `Shift+→` | Prev / next day (mobile pager) |
  | `/` | Focus palette search (builder) or course filter (viewer) |
  | `g` then `b` | Go to builder (`build.html`) |
  | `Ctrl/Cmd+Z` / `Shift+Ctrl/Cmd+Z` | Undo / redo |
  | `Ctrl/Cmd+K` | Open command palette (optional stretch) |
  | `d` | Toggle dark mode |
- Suppress all bindings while focus is in an `input`, `select`, `textarea`, or `contenteditable`.
- `aria-keyshortcuts` attributes on the corresponding buttons.
- **Acceptance**: overlay lists every shortcut that actually works; nothing fires while typing in the search box.

---

## Phase 9 — Verification & release

1. `npm test` green (normalizer + generator; add `tests/rhythm.test.mjs` for 8.2 and one for `wantCodes` in 5.5).
2. `npm run build:css` and confirm `css/tailwind.css` grew (new tokens/classes) — never commit a shrunken bundle.
3. Manual matrix: 390 / 768 / 1280 / 1600 px × light/dark, on `index.html` and `build.html`; plus `prefers-reduced-motion: reduce`.
4. Keyboard-only pass: tab order through header → timetable → panels; `?` overlay reachable; focus visible everywhere.
5. Screen-reader smoke test: toasts, generator count, heatmap summary.
6. Print check: `Ctrl+P` on the viewer shows a clean timetable (washi tape hidden) — sticky positioning must not break paging.
7. Update cache-busting `?v=` strings in both HTML files, then commit with scoped messages per phase.
8. Merge order suggestion: **Phase 1 → 6.1 → 8.1 → 8.3 → 2 → 4 → 3 → 5 → 6.2–6.5 → 7 → 8.2** (cheap, low-risk wins first; the heatmap last since it depends on the settled grid model).

---

## Known risks

- ~~**`DAYS` is declared three times**~~ — **resolved**: `js/core/grid-model.js` is now the single source. `js/viewer.js` imports it statically, `js/core/generator.js` imports and re-exports it, and `js/core/app.js` (a classic script) assigns `DAYS`, `DAY_NAMES`, `GRID_START`, `GRID_END`, `SLOT_MINS` from a dynamic import inside `loadCatalog()`, which `init()` awaits before any grid code runs.
- **`build.html` is not DRY** with `index.html` (duplicated header, stats, grid skeleton). Phase 7.1 may require a shared `js/chrome.js`; keep it opt-in so the pages still work with JS partially disabled.
- **PNG export exists twice**: `downloadPNG` (`js/viewer.js`) and `exportSchedulePNG` (`js/core/app.js`), each building its own 1120×820 canvas (the viewer one still paints the old `#7b1113` maroon banner, not the plum theme). Both now derive their column count from the shared day list — the viewer from its visible days, the builder from all six — so neither hard-codes 6 any more. The maroon banner is still outstanding.
- **Sticky + `overflow-x: auto`**: a sticky first column inside a horizontally scrolling container requires the scroll container to be the *parent* of both the sticky column and the day columns (grid does support `position: sticky` on a grid item, but z-index/backgrounds must be set). Test early in Phase 1.3.
- **Generator perf** with live counts (5.2): `maxNodes` must be low enough that a 4-course × 4-section cartesian won't block the main thread; consider `requestIdleCallback` batching.
- **Share format change** (5.5 `wantCodes`): keep `decodeShare` tolerant of old payloads (missing `wantCodes` → `[]`), otherwise existing links break.
