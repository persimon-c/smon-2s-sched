/**
 * Shared timetable grid model.
 *
 * The day list, the 07:00–19:30 bounds and the 30-minute slot size used to be
 * declared in `js/viewer.js`, `js/core/app.js` and `js/core/generator.js`, so a
 * change in one place could silently drift from the others. They live here and
 * everything reads them from the same place.
 *
 * Row scale
 * ---------
 * `30` is a half-hour row (the desktop default); `60` is an hour row, which is
 * the narrow-viewport default because it halves the grid's line count and lets
 * the timetable fit a phone without a horizontal scrollbar. The user's override
 * persists under `viewer:row-scale`.
 */

export const DAYS = ['M', 'T', 'W', 'Th', 'F', 'S'];
export const DAY_NAMES = { M: 'Mon', T: 'Tue', W: 'Wed', Th: 'Thu', F: 'Fri', S: 'Sat' };

export const GRID_START = 7 * 60;
export const GRID_END = 19 * 60 + 30;
export const SLOT_MINS = 30;

export const ROW_SCALES = [30, 60];
const ROW_SCALE_KEY = 'viewer:row-scale';
const DAY_VISIBILITY_KEY = 'viewer:day-visibility';

/** Tailwind's `md` breakpoint: half-hour rows only have room here and above. */
const WIDE_QUERY = '(min-width: 768px)';

export function isWideViewport() {
  return typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia(WIDE_QUERY).matches
    : true;
}

/** Half-hour rows from `md` up, hour rows below it. */
export function defaultRowScale() {
  return isWideViewport() ? 30 : 60;
}

/** The persisted override, or `null` when the default is in force. */
export function storedRowScale() {
  try {
    const value = Number(localStorage.getItem(ROW_SCALE_KEY));
    return ROW_SCALES.includes(value) ? value : null;
  } catch (err) {
    return null;
  }
}

export function loadRowScale() {
  const stored = storedRowScale();
  return stored == null ? defaultRowScale() : stored;
}

export function saveRowScale(scale) {
  if (!ROW_SCALES.includes(scale)) return;
  try {
    localStorage.setItem(ROW_SCALE_KEY, String(scale));
  } catch (err) {
    /* storage can be disabled; the choice simply will not persist */
  }
}

/** Pixel height of one row of `scale` minutes. */
export function rowHeight(scale) {
  const wide = isWideViewport();
  if (scale === 60) return wide ? 36 : 44;
  return wide ? 24 : 28;
}

/** Vertical pixels per minute — the single conversion used by layout maths. */
export function pxPerMinute(scale) {
  return rowHeight(scale) / scale;
}

/**
 * Rows for the visible grid as `{ start, minutes }`. The last row may be
 * shorter than `scale`: 07:00–19:30 is 750 minutes, which is 12.5 hour rows.
 */
export function gridRows(scale) {
  const rows = [];
  for (let mins = GRID_START; mins < GRID_END; mins += scale) {
    rows.push({ start: mins, minutes: Math.min(scale, GRID_END - mins) });
  }
  return rows;
}

/* ------------------------------------------------------------------ *
 * Day visibility
 * ------------------------------------------------------------------ */

/** `auto: true` hides days with nothing on them; `days` is the manual override. */
export function defaultDayVisibility() {
  const days = {};
  for (const day of DAYS) days[day] = true;
  return { auto: true, days };
}

export function loadDayVisibility() {
  const fallback = defaultDayVisibility();
  try {
    const stored = JSON.parse(localStorage.getItem(DAY_VISIBILITY_KEY) || 'null');
    if (!stored || typeof stored !== 'object') return fallback;
    return {
      auto: stored.auto !== false,
      days: { ...fallback.days, ...(stored.days || {}) },
    };
  } catch (err) {
    return fallback;
  }
}

export function saveDayVisibility(prefs) {
  try {
    localStorage.setItem(DAY_VISIBILITY_KEY, JSON.stringify(prefs));
  } catch (err) {
    /* storage can be disabled; the choice simply will not persist */
  }
}

/**
 * The days to draw. In auto mode a day only shows when something is scheduled
 * on it (so an unused Saturday is not dead space). Manual mode shows whatever
 * the user ticked. Either way an empty result falls back to all six days so the
 * timetable never collapses to zero columns.
 */
export function visibleDaysFor(items, prefs) {
  const safe = prefs || defaultDayVisibility();
  const list = Array.isArray(items) ? items : [];

  if (safe.auto) {
    const used = DAYS.filter((day) => list.some((item) => (item.days || []).includes(day)));
    return used.length ? used : DAYS.slice();
  }

  const chosen = DAYS.filter((day) => safe.days[day] !== false);
  return chosen.length ? chosen : DAYS.slice();
}
