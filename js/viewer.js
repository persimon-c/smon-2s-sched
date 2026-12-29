import { loadSiteData, resolveSectionMap } from './core/catalog.js?v=20261201i';
import { facultyInitials } from './normalizer/faculty.js?v=20261224b';
import { generateSchedules, describeConfig } from './core/generator.js?v=20261225b';
import { encodeShare, decodeShare, decodeConfig } from './share.js?v=20261201i';
import { buildHeatmap, renderHeatmap } from './core/rhythm.js?v=20261225a';
import {
  DAYS, DAY_NAMES, GRID_START, GRID_END, SLOT_MINS,
  ROW_SCALES, defaultRowScale, storedRowScale, loadRowScale, saveRowScale,
  pxPerMinute, gridRows,
  loadDayVisibility, saveDayVisibility, visibleDaysFor,
} from './core/grid-model.js?v=20261224g';

const COLOR_STYLES = {
  blue: { bg: 'bg-sky-50/95 dark:bg-sky-950/65', border: 'border-sky-200 border-l-sky-400 dark:border-sky-800 dark:border-l-sky-500', text: 'text-planner-ink dark:text-sky-100', sub: 'text-sky-800/80 dark:text-sky-300' },
  emerald: { bg: 'bg-emerald-50/90 dark:bg-emerald-950/60', border: 'border-emerald-200 border-l-emerald-400 dark:border-emerald-800 dark:border-l-emerald-500', text: 'text-planner-ink dark:text-emerald-100', sub: 'text-emerald-800/80 dark:text-emerald-300' },
  purple: { bg: 'bg-planner-lavender dark:bg-purple-950/70', border: 'border-planner-pastel border-l-planner-deep dark:border-purple-700 dark:border-l-planner-lilac', text: 'text-planner-ink dark:text-purple-100', sub: 'text-planner-deep dark:text-purple-300' },
  amber: { bg: 'bg-amber-50/90 dark:bg-amber-950/60', border: 'border-amber-200 border-l-amber-400 dark:border-amber-800 dark:border-l-amber-500', text: 'text-planner-ink dark:text-amber-100', sub: 'text-amber-800/80 dark:text-amber-300' },
  rose: { bg: 'bg-fuchsia-50/90 dark:bg-fuchsia-950/60', border: 'border-fuchsia-200 border-l-fuchsia-400 dark:border-fuchsia-800 dark:border-l-fuchsia-500', text: 'text-planner-ink dark:text-fuchsia-100', sub: 'text-fuchsia-800/80 dark:text-fuchsia-300' },
  teal: { bg: 'bg-teal-50/90 dark:bg-teal-950/60', border: 'border-teal-200 border-l-teal-400 dark:border-teal-800 dark:border-l-teal-500', text: 'text-planner-ink dark:text-teal-100', sub: 'text-teal-800/80 dark:text-teal-300' },
  pink: { bg: 'bg-pink-50/90 dark:bg-pink-950/60', border: 'border-pink-200 border-l-pink-400 dark:border-pink-800 dark:border-l-pink-500', text: 'text-planner-ink dark:text-pink-100', sub: 'text-pink-800/80 dark:text-pink-300' },
  indigo: { bg: 'bg-indigo-50/95 dark:bg-indigo-950/65', border: 'border-indigo-200 border-l-indigo-400 dark:border-indigo-800 dark:border-l-indigo-500', text: 'text-planner-ink dark:text-indigo-100', sub: 'text-indigo-800/80 dark:text-indigo-300' },
  cyan: { bg: 'bg-cyan-50/90 dark:bg-cyan-950/60', border: 'border-cyan-200 border-l-cyan-400 dark:border-cyan-800 dark:border-l-cyan-500', text: 'text-planner-ink dark:text-cyan-100', sub: 'text-cyan-800/80 dark:text-cyan-300' },
  slate: { bg: 'bg-planner-lavender/70 dark:bg-planner-plum-surface/90', border: 'border-planner-dusty-deco border-l-planner-muted dark:border-planner-lilac/40 dark:border-l-planner-lilac', text: 'text-planner-ink dark:text-planner-paper', sub: 'text-planner-deep/80 dark:text-planner-ink-soft' },
};

const PALETTE = {
  blue: '#5b8def', emerald: '#439a78', purple: '#704C96', amber: '#c98528',
  rose: '#b25bb5', teal: '#2e938a', pink: '#d16496', indigo: '#6a67ce',
  cyan: '#3a97b3', slate: '#7C5A9F',
};

const state = {
  data: null,
  items: [],
  selection: { sectionIds: [], customBlocks: [], sections: [] },
  active: 'published',
  colorByCode: new Map(),
  plannerConfig: null,
  plannerSolutions: [],
  plannerIndex: 0,
  // 30 = half-hour rows, 60 = hour rows. Persisted by grid-model.
  rowScale: loadRowScale(),
  // { auto, days } — auto hides days with nothing on them.
  dayVisibility: loadDayVisibility(),
  // Day code shown by the phone pager; null means "first visible day".
  mobileDay: null,
  // Guards initEvents() so a catalog retry cannot double-bind listeners.
  eventsBound: false,
  // Decoded share payload waiting for the user to press Open.
  pendingShare: null,
  // Deep-link params (day/course/combo) deferred until a shared preview opens.
  pendingDeep: null,
};

const PLANNER_STORAGE = 'smon1262:planner-config';
const THEME_STORAGE = 'smon1262:theme';

const $ = (id) => document.getElementById(id);


function minsToTime(mins) {
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

function minsToCompact(mins) {
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')}`;
}

function minsToHourShort(mins) {
  const h24 = Math.floor(mins / 60);
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}${h24 >= 12 ? 'p' : 'a'}`;
}

function isMobile() {
  return window.matchMedia('(max-width: 639px)').matches;
}

function formatDays(days) {
  const order = { M: 0, T: 1, W: 2, Th: 3, F: 4, S: 5 };
  return [...days].sort((a, b) => (order[a] ?? 9) - (order[b] ?? 9)).join(' ');
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));
}

function colorFor(code) {
  return state.colorByCode.get(code) || 'slate';
}

function sectionToItems(section) {
  const meetings = (section.meetings || []).filter((m) => Array.isArray(m.days) && Number.isFinite(m.start) && Number.isFinite(m.end));
  return meetings.map((meeting, index) => ({
    uid: index === 0 ? section.id : `${section.id}:${index}`,
    isCustom: false,
    code: section.code,
    title: section.title || '',
    section: section.section,
    type: section.type || 'LEC',
    days: meeting.days,
    start: meeting.start,
    end: meeting.end,
    room: section.room || 'TBA',
    faculty: facultyInitials(Array.isArray(section.faculty) && section.faculty.length ? section.faculty.join(' / ') : 'TBA'),
    units: Number(section.units) || 0,
    color: colorFor(section.code),
    topic: section.topic || '',
  }));
}

function resolveItems(sectionIds, customBlocks = [], embeddedSections = []) {
  const byId = resolveSectionMap(state.data, embeddedSections);
  const items = [];
  for (const id of sectionIds || []) {
    const section = byId.get(id);
    if (!section) continue;
    items.push(...sectionToItems(section));
  }
  for (const block of customBlocks || []) {
    if (!Array.isArray(block.days) || !Number.isFinite(block.start) || !Number.isFinite(block.end)) continue;
    items.push({
      uid: block.id || `custom-${items.length}`,
      isCustom: true,
      code: block.title || block.code || 'Custom',
      title: block.title || 'Custom block',
      section: block.section || 'CUSTOM',
      type: 'CUSTOM',
      days: block.days,
      start: block.start,
      end: block.end,
      room: block.room || '—',
      faculty: 'Personal / Custom Block',
      units: Number(block.units) || 0,
      color: block.color || 'slate',
      topic: '',
    });
  }
  return items;
}

function computeMetrics(items) {
  const seenCourses = new Set();
  let totalUnits = 0;
  let totalMinutes = 0;

  for (const item of items) {
    if (item.isCustom) {
      totalUnits += item.units;
    } else if (!seenCourses.has(item.code)) {
      seenCourses.add(item.code);
      totalUnits += item.units;
    }
    totalMinutes += (item.end - item.start) * item.days.length;
  }

  let longestDayMins = 0;
  let longestDayName = '';
  let totalGapMins = 0;

  for (const day of DAYS) {
    const blocks = items.filter((item) => item.days.includes(day)).sort((a, b) => a.start - b.start);
    if (!blocks.length) continue;
    const dayMins = blocks.reduce((sum, block) => sum + (block.end - block.start), 0);
    if (dayMins > longestDayMins) {
      longestDayMins = dayMins;
      longestDayName = `(${DAY_NAMES[day]})`;
    }
    for (let i = 1; i < blocks.length; i++) {
      const gap = blocks[i].start - blocks[i - 1].end;
      if (gap > 0) totalGapMins += gap;
    }
  }

  return {
    totalUnits,
    weeklyHours: (totalMinutes / 60).toFixed(1),
    longestDayHours: longestDayMins > 0 ? `${(longestDayMins / 60).toFixed(1)}h` : '—',
    longestDayName,
    totalGapHours: (totalGapMins / 60).toFixed(1),
  };
}

function initTheme() {
  let stored = null;
  try { stored = localStorage.getItem(THEME_STORAGE) || localStorage.getItem('uplb_theme'); } catch {}
  const dark = stored === 'dark' || (!stored && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  const button = $('theme-toggle');
  if (button) button.setAttribute('aria-pressed', String(dark));
}

function toggleTheme() {
  const dark = !document.documentElement.classList.contains('dark');
  document.documentElement.classList.toggle('dark', dark);
  try { localStorage.setItem(THEME_STORAGE, dark ? 'dark' : 'light'); } catch {}
  const button = $('theme-toggle');
  if (button) button.setAttribute('aria-pressed', String(dark));
}

function defaultPlannerConfig() {
  const generator = state.data?.presets?.generator || {};
  return {
    checkedCodes: [...(generator.checkedCodes || [])],
    dayFilters: { ...(generator.dayFilters || {}) },
    locks: { ...(generator.locks || {}) },
    sasProf: generator.sasProf || 'ALL',
    no7am: Boolean(generator.no7am),
    no4to7pm: Boolean(generator.no4to7pm),
    shortestFriday: Boolean(generator.shortestFriday ?? generator.earlyFriday),
    noTwoLabsPerDay: Boolean(generator.noTwoLabsPerDay),
    diverseResults: generator.diverseResults !== false,
    maxPerLecSignature: generator.maxPerLecSignature ?? 3,
    sortBy: generator.sortBy || 'min-max-day',
    minUnits: generator.minUnits ?? null,
    maxUnits: generator.maxUnits ?? null,
    earliestStart: generator.earliestStart ?? null,
    latestEnd: generator.latestEnd ?? null,
    maxClassDays: generator.maxClassDays ?? null,
    freeDay: generator.freeDay ?? null,
    maxDailySpanMins: generator.maxDailySpanMins ?? null,
    lunchBlock: Boolean(generator.lunchBlock),
    excludeRooms: generator.excludeRooms || '',
    preferRooms: generator.preferRooms || '',
    weights: { ...(generator.weights || {}) },
  };
}

function plannerNumber(id) {
  const value = $(id)?.value;
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function plannerText(id) {
  return String($(id)?.value || '').trim();
}

function plannerCourseRow(course) {
  const labs = course.sections.filter((section) => section.type === 'LAB');
  const lectures = course.sections.filter((section) => section.type === 'LEC');
  let lockOptions = '<option value="ANY">Any section</option>';
  if (labs.length) {
    for (const lecture of lectures) {
      lockOptions += `<option value="LEC:${escapeHtml(lecture.section)}">Lec ${escapeHtml(lecture.section)}</option>`;
    }
    for (const lab of labs) {
      lockOptions += `<option value="PAIR:${escapeHtml(lab.parent || '')}|${escapeHtml(lab.id)}">${escapeHtml(lab.section)}</option>`;
    }
  } else {
    for (const lecture of lectures) {
      lockOptions += `<option value="SEC:${escapeHtml(lecture.id)}">${escapeHtml(lecture.section)}</option>`;
    }
  }

  return `
    <div class="rounded-xl border border-planner-pastel bg-planner-paper/45 p-2.5 dark:border-planner-lilac/35 dark:bg-planner-plum-surface/50">
      <label class="flex items-center justify-between gap-2">
        <span class="flex min-w-0 items-center gap-1.5 text-xs font-bold text-planner-ink dark:text-planner-paper">
          <input type="checkbox" class="planner-course-cb rounded border-planner-lilac text-planner-deep focus:ring-planner-muted" data-code="${escapeHtml(course.code)}" />
          <span class="truncate">${escapeHtml(course.code)}</span>
        </span>
        <span class="shrink-0 text-2xs font-semibold text-planner-muted dark:text-planner-ink-soft">${course.units || 0}u</span>
      </label>
      <div class="mt-1.5 grid grid-cols-2 gap-1.5">
        <select class="planner-lock w-full min-w-0 rounded-lg border border-planner-pastel bg-white px-1.5 py-1 text-2xs font-semibold text-planner-ink outline-none focus:border-planner-deep dark:border-planner-lilac/40 dark:bg-planner-plum dark:text-planner-paper" data-code="${escapeHtml(course.code)}" aria-label="Lock section for ${escapeHtml(course.code)}">${lockOptions}</select>
        <select class="planner-day w-full min-w-0 rounded-lg border border-planner-pastel bg-white px-1.5 py-1 text-2xs font-semibold text-planner-ink outline-none focus:border-planner-deep dark:border-planner-lilac/40 dark:bg-planner-plum dark:text-planner-paper" data-code="${escapeHtml(course.code)}" aria-label="Day filter for ${escapeHtml(course.code)}">
          <option value="ANY">Any days</option>
          <option value="TTH">TTh only</option>
          <option value="WF">WF only</option>
          <option value="NO_FRI">No Friday</option>
          <option value="M">Monday only</option>
        </select>
      </div>
    </div>
  `;
}

function renderPlannerCourses() {
  $('planner-course-list').innerHTML = (state.data?.courses || []).map(plannerCourseRow).join('');

  const sasSelect = $('planner-sas-prof');
  const sasCourse = state.data?.courses.find((course) => course.code === 'SAS 1');
  const professors = [...new Set((sasCourse?.sections || []).map((section) => section.faculty).filter((name) => name && name !== 'TBA'))].sort();
  sasSelect.innerHTML = [
    '<option value="ALL">Any professor</option>',
    '<option value="PREFERRED">★ Preferred professors</option>',
    ...professors.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(facultyInitials(name))}</option>`),
  ].join('');
}

function readPlannerConfig() {
  const checkedCodes = [...document.querySelectorAll('.planner-course-cb:checked')].map((cb) => cb.dataset.code);
  const dayFilters = {};
  const locks = {};
  document.querySelectorAll('.planner-day').forEach((select) => { dayFilters[select.dataset.code] = select.value; });
  document.querySelectorAll('.planner-lock').forEach((select) => { locks[select.dataset.code] = select.value; });
  return {
    checkedCodes,
    dayFilters,
    locks,
    sasProf: $('planner-sas-prof').value,
    no7am: $('planner-no-7am').checked,
    no4to7pm: $('planner-no-4to7pm').checked,
    shortestFriday: $('planner-shortest-friday').checked,
    sortBy: $('planner-sort').value,
    minUnits: plannerNumber('planner-min-units'),
    maxUnits: plannerNumber('planner-max-units'),
    earliestStart: plannerNumber('planner-earliest'),
    latestEnd: plannerNumber('planner-latest'),
    maxClassDays: plannerNumber('planner-max-days'),
    freeDay: plannerText('planner-free-day') || null,
    maxDailySpanMins: plannerNumber('planner-max-span'),
    lunchBlock: $('planner-lunch').checked,
    excludeRooms: plannerText('planner-exclude-rooms'),
    preferRooms: plannerText('planner-prefer-rooms'),
    weights: {
      gap: plannerNumber('planner-w-gap'),
      maxDay: plannerNumber('planner-w-day'),
      days: plannerNumber('planner-w-days'),
      startEnd: plannerNumber('planner-w-span'),
      room: plannerNumber('planner-w-room'),
    },
  };
}

function writePlannerConfig(config) {
  const incoming = config || {};
  const cfg = { ...defaultPlannerConfig(), ...incoming };
  if (incoming.shortestFriday === undefined && incoming.earlyFriday !== undefined) cfg.shortestFriday = incoming.earlyFriday;
  state.plannerConfig = cfg;
  const checked = new Set(cfg.checkedCodes || []);
  document.querySelectorAll('.planner-course-cb').forEach((cb) => { cb.checked = checked.has(cb.dataset.code); });
  document.querySelectorAll('.planner-lock').forEach((select) => {
    const value = cfg.locks?.[select.dataset.code] || 'ANY';
    select.value = [...select.options].some((option) => option.value === value) ? value : 'ANY';
  });
  document.querySelectorAll('.planner-day').forEach((select) => {
    const value = cfg.dayFilters?.[select.dataset.code] || 'ANY';
    select.value = [...select.options].some((option) => option.value === value) ? value : 'ANY';
  });
  $('planner-no-7am').checked = Boolean(cfg.no7am);
  $('planner-no-4to7pm').checked = Boolean(cfg.no4to7pm);
  $('planner-shortest-friday').checked = Boolean(cfg.shortestFriday ?? cfg.earlyFriday);
  $('planner-sort').value = [...$('planner-sort').options].some((option) => option.value === cfg.sortBy) ? cfg.sortBy : 'min-max-day';
  const setValue = (id, value) => {
    const el = $(id);
    if (el) el.value = value === null || value === undefined ? '' : String(value);
  };
  setValue('planner-min-units', cfg.minUnits);
  setValue('planner-max-units', cfg.maxUnits);
  setValue('planner-earliest', cfg.earliestStart);
  setValue('planner-latest', cfg.latestEnd);
  setValue('planner-max-days', cfg.maxClassDays);
  setValue('planner-free-day', cfg.freeDay);
  setValue('planner-max-span', cfg.maxDailySpanMins);
  setValue('planner-exclude-rooms', cfg.excludeRooms);
  setValue('planner-prefer-rooms', cfg.preferRooms);
  setValue('planner-w-gap', cfg.weights?.gap);
  setValue('planner-w-day', cfg.weights?.maxDay);
  setValue('planner-w-days', cfg.weights?.days);
  setValue('planner-w-span', cfg.weights?.startEnd);
  setValue('planner-w-room', cfg.weights?.room);
  $('planner-lunch').checked = Boolean(cfg.lunchBlock);
  const sasSelect = $('planner-sas-prof');
  sasSelect.value = [...sasSelect.options].some((option) => option.value === cfg.sasProf) ? cfg.sasProf : 'ALL';
  renderPlannerSummary();
}

function renderPlannerSummary() {
  const summary = $('planner-summary');
  if (!summary || !state.plannerConfig) return;
  const ranking = $('planner-sort')?.selectedOptions?.[0]?.textContent || '';
  summary.textContent = `${describeConfig(state.plannerConfig, state.data?.courses || [])} · ${ranking}`;
}

function persistPlannerConfig() {
  try {
    const config = { ...state.plannerConfig, ...readPlannerConfig() };
    localStorage.setItem(PLANNER_STORAGE, JSON.stringify(config));
  } catch {}
}

function setPlannerOpen(open) {
  $('planner-panel').classList.toggle('hidden', !open);
  $('planner-toggle').setAttribute('aria-expanded', String(open));
  $('planner-chevron').classList.toggle('rotate-180', open);
}

function previewPlannerSolution(index) {
  const total = state.plannerSolutions.length;
  if (!total) return;
  const next = ((index % total) + total) % total;
  state.plannerIndex = next;
  const solution = state.plannerSolutions[next];
  state.active = 'custom';
  state.selection = {
    sectionIds: solution.sections.map((section) => section.id),
    customBlocks: [],
    sections: [],
  };
  state.items = resolveItems(state.selection.sectionIds, state.selection.customBlocks);
  renderAll();
  renderPlannerResults();
}

function renderTimetableNav() {
  const nav = $('timetable-nav');
  const visible = state.active === 'custom' && state.plannerSolutions.length > 0;
  nav.classList.toggle('hidden', !visible);
  nav.classList.toggle('flex', visible);
}

let previewRailCollapsed = false;

/** Mini 6-day x 12-hour grid used by the combination preview rail. */
function thumbnailGridHTML(sections) {
  const rows = 12; // 07:00–19:00
  const bars = [];
  (sections || []).forEach((sec) => {
    const meetings = Array.isArray(sec.meetings) && sec.meetings.length
      ? sec.meetings
      : [{ days: sec.days, start: sec.start, end: sec.end }];
    const color = PALETTE[colorFor(sec.courseCode || sec.code)] || PALETTE.slate;
    meetings.forEach((meeting) => {
      (meeting.days || []).forEach((day) => {
        const dayIdx = DAYS.indexOf(day);
        if (dayIdx === -1) return;
        const top = Math.max(0, Math.min(100, ((meeting.start - GRID_START) / (rows * 60)) * 100));
        const height = Math.max(2, ((meeting.end - meeting.start) / (rows * 60)) * 100);
        const left = (dayIdx / DAYS.length) * 100;
        bars.push(`<span style="position:absolute;top:${top}%;left:calc(${left}% + 0.5px);width:calc(${100 / DAYS.length}% - 1px);height:${height}%;background:${color}" class="rounded-[1px]"></span>`);
      });
    });
  });
  return `<span class="relative block h-20 w-28 overflow-hidden rounded-md border border-planner-pastel bg-planner-paper dark:border-planner-lilac/30 dark:bg-planner-plum-deep" aria-hidden="true">${bars.join('')}</span>`;
}

/** Match the rail's height to the timetable card on xl+; it scrolls inside. */
function syncPreviewRailHeight() {
  const rail = $('viewer-preview-rail');
  const timetable = $('timetable-section');
  if (!rail || !timetable) return;
  const wide = window.matchMedia('(min-width: 1280px)').matches;
  if (!wide || rail.hidden || rail.classList.contains('is-collapsed')) {
    rail.style.height = '';
    return;
  }
  rail.style.height = `${timetable.offsetHeight}px`;
}

function setPreviewRailCollapsed(collapsed) {
  const rail = $('viewer-preview-rail');
  const toggle = $('viewer-preview-toggle');
  if (!rail) return;
  previewRailCollapsed = Boolean(collapsed);
  rail.classList.toggle('is-collapsed', previewRailCollapsed);
  if (toggle) {
    const label = previewRailCollapsed ? 'Expand previews' : 'Collapse previews';
    toggle.setAttribute('aria-expanded', String(!previewRailCollapsed));
    toggle.setAttribute('aria-label', label);
    toggle.setAttribute('title', label);
  }
  syncPreviewRailHeight();
}

function renderPreviewRail() {
  const rail = $('viewer-preview-rail');
  const strip = $('viewer-preview-strip');
  if (!rail || !strip) return;
  const visible = state.active === 'custom' && state.plannerSolutions.length > 0;
  rail.hidden = !visible;
  if (!visible) {
    strip.innerHTML = '';
    syncPreviewRailHeight();
    return;
  }
  const count = Math.min(state.plannerSolutions.length, 30);
  strip.innerHTML = state.plannerSolutions.slice(0, count).map((sol, i) => `
    <button type="button" data-preview-index="${i}" aria-label="Preview combination ${i + 1}" class="flex w-full items-center gap-2 rounded-xl border p-1.5 text-left transition ${
      i === state.plannerIndex
        ? 'border-planner-deep bg-planner-lavender/60 ring-2 ring-planner-deep/25 dark:border-planner-muted dark:bg-planner-plum-surface'
        : 'border-planner-pastel bg-white hover:border-planner-deep dark:border-planner-lilac/35 dark:bg-planner-plum'
    }">
      <span class="w-5 shrink-0 text-center text-xs font-extrabold text-planner-ink dark:text-planner-paper">${i + 1}</span>
      ${thumbnailGridHTML(sol.sections)}
    </button>`).join('');
  syncPreviewRailHeight();
  const active = strip.children[state.plannerIndex];
  if (active && typeof active.scrollIntoView === 'function') {
    active.scrollIntoView({ block: 'nearest' });
  }
}

function renderPlannerResults() {
  const total = state.plannerSolutions.length;
  const label = total ? `${state.plannerIndex + 1} / ${total.toLocaleString()}` : '0 / 0';
  $('planner-count').textContent = total.toLocaleString();
  $('planner-index').textContent = label;
  $('timetable-index').textContent = label;
  $('planner-prev').disabled = total < 2;
  $('planner-next').disabled = total < 2;
  $('timetable-prev').disabled = total < 2;
  $('timetable-next').disabled = total < 2;
  const solution = state.plannerSolutions[state.plannerIndex];
  if (!solution) {
    $('planner-metrics').textContent = '';
    return;
  }
  const m = solution.metrics;
  const roomText = m.roomMisses ? ` · ${m.roomMisses} room miss${m.roomMisses === 1 ? '' : 'es'}` : '';
  $('planner-metrics').textContent = `${m.totalUnits} units · ${m.daysUsed} days · gaps ${(m.gapMins / 60).toFixed(1)}h · longest day ${(m.maxDayMins / 60).toFixed(1)}h · ${minsToCompact(m.earliestStart)}–${minsToCompact(m.latestEnd)}${roomText}`;
}

function renderPlannerDiagnostics(result) {
  const el = $('planner-diagnostics');
  if (!el) return;
  const rows = [];
  (result.diagnostics || []).forEach((diagnostic) => {
    if (diagnostic.afterGlobal >= diagnostic.total && !diagnostic.orphanLabs.length) return;
    const steps = [`${diagnostic.total} bundle${diagnostic.total === 1 ? '' : 's'}`];
    if (diagnostic.afterDay !== diagnostic.total) steps.push(`${diagnostic.afterDay} after day filter`);
    if (diagnostic.afterLock !== diagnostic.afterDay) steps.push(`${diagnostic.afterLock} after lock`);
    if (diagnostic.afterGlobal !== diagnostic.afterLock) steps.push(`${diagnostic.afterGlobal} after global filters`);
    rows.push(`<div><strong>${escapeHtml(diagnostic.code)}</strong>: ${steps.join(' → ')}${diagnostic.orphanLabs.length ? ` · orphan lab(s): ${escapeHtml(diagnostic.orphanLabs.join(', '))}` : ''}</div>`);
  });
  (result.warnings || []).forEach((warning) => rows.push(`<div class="text-amber-600 dark:text-amber-400">${escapeHtml(warning)}</div>`));
  (result.errors || []).forEach((error) => rows.push(`<div class="text-rose-600 dark:text-rose-400">${escapeHtml(error)}</div>`));
  if (result.stats?.truncated) {
    rows.push(`<div class="text-amber-600 dark:text-amber-400">Search stopped at ${result.stats.nodes.toLocaleString()} nodes; showing the best ${result.stats.kept.toLocaleString()} kept.</div>`);
  } else if (result.stats?.capped) {
    rows.push(`<div class="text-amber-600 dark:text-amber-400">More than ${result.stats.kept.toLocaleString()} valid schedules — showing only the best.</div>`);
  }
  if (!rows.length) {
    el.classList.add('hidden');
    el.innerHTML = '';
    return;
  }
  el.innerHTML = rows.join('');
  el.classList.remove('hidden');
}

function clearPlannerResults() {
  state.plannerSolutions = [];
  state.plannerIndex = 0;
  $('planner-count').textContent = '0';
  $('planner-index').textContent = '0 / 0';
  $('timetable-index').textContent = '0 / 0';
  $('planner-metrics').textContent = '';
  ['planner-prev', 'planner-next', 'timetable-prev', 'timetable-next'].forEach((id) => { $(id).disabled = true; });
  renderPreviewRail();
}

function runPlanner() {
  const config = { ...state.plannerConfig, ...readPlannerConfig() };
  state.plannerConfig = config;
  persistPlannerConfig();
  renderPlannerSummary();

  if (!config.checkedCodes.length) {
    $('planner-error').textContent = 'Select at least one course to generate schedules.';
    $('planner-error').classList.remove('hidden');
    $('planner-results').classList.add('hidden');
    clearPlannerResults();
    return;
  }

  const result = generateSchedules(state.data.courses, config);
  renderPlannerDiagnostics(result);
  const { solutions, errors } = result;
  const errorEl = $('planner-error');
  if (errors.length) {
    errorEl.textContent = errors[0];
    errorEl.classList.remove('hidden');
    $('planner-results').classList.add('hidden');
    clearPlannerResults();
    return;
  }
  if (!solutions.length) {
    errorEl.textContent = 'No conflict-free combinations found. Try relaxing filters or locks.';
    errorEl.classList.remove('hidden');
    $('planner-results').classList.add('hidden');
    clearPlannerResults();
    return;
  }

  errorEl.textContent = '';
  errorEl.classList.add('hidden');
  state.plannerSolutions = solutions;
  state.plannerIndex = 0;
  $('planner-results').classList.remove('hidden');
  previewPlannerSolution(0);
  const capped = result.stats?.capped || result.stats?.truncated;
  PlannerToast.push(`Found ${solutions.length.toLocaleString()}${capped ? '+' : ''} conflict-free combinations`, 'success');
}

function resetPlanner() {
  writePlannerConfig(defaultPlannerConfig());
  runPlanner();
  PlannerToast.push("Loaded Smon's default choices", 'success');
}

function detectConflicts(items) {
  const conflictingUids = new Set();
  const messages = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      const sharedDays = a.days.filter((day) => b.days.includes(day));
      if (sharedDays.length && a.start < b.end && b.start < a.end) {
        conflictingUids.add(a.uid);
        conflictingUids.add(b.uid);
        messages.push(`${a.code} (${a.section}) overlaps ${b.code} (${b.section}) on ${sharedDays.join(', ')}`);
      }
    }
  }
  return { conflictingUids, messages };
}

function renderStats() {
  const metrics = computeMetrics(state.items);
  $('stat-units').textContent = metrics.totalUnits;
  $('stat-hours').textContent = metrics.weeklyHours;
  $('stat-longest').textContent = metrics.longestDayHours;
  $('stat-longest-day').textContent = metrics.longestDayName;
  $('stat-gaps').textContent = metrics.totalGapHours;
}

function renderConflictNote(conflictingUids, messages) {
  const note = $('conflict-note');
  if (!note) return;
  const has = conflictingUids.size > 0;
  note.classList.toggle('hidden', !has);
  note.classList.toggle('flex', has);
  if (!has) return;
  const text = $('conflict-note-text');
  if (text) {
    const count = messages.length;
    text.textContent = `${count} schedule conflict${count === 1 ? '' : 's'}: ${messages.slice(0, 2).join('; ')}${count > 2 ? '; …' : ''}`;
  }
}

/** Days currently drawn, from the shared auto/manual rule. */
function visibleDays() {
  return visibleDaysFor(state.items, state.dayVisibility);
}

function displayedDays() {
  const days = visibleDays();
  if (!isMobile()) return days;
  const current = days.includes(state.mobileDay) ? state.mobileDay : days[0];
  state.mobileDay = current;
  return [current];
}

function renderDayStrip() {
  const strip = $('viewer-day-strip');
  if (!strip) return;
  const days = visibleDays();
  const current = days.includes(state.mobileDay) ? state.mobileDay : days[0];
  state.mobileDay = current;
  strip.innerHTML = '';
  for (const day of days) {
    const count = state.items.filter((item) => item.days.includes(day)).length;
    const active = day === current;
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.day = day;
    button.className = `flex min-h-11 flex-1 items-center justify-center gap-1 rounded-xl border px-1.5 py-1 text-2xs font-bold transition ${active
      ? 'border-planner-deep bg-planner-deep text-white dark:border-planner-muted dark:bg-planner-muted dark:text-planner-plum-deep'
      : 'border-planner-pastel bg-white text-planner-ink hover:bg-planner-lavender dark:border-planner-lilac/40 dark:bg-planner-plum dark:text-planner-paper dark:hover:bg-planner-plum-elevated'}`;
    button.setAttribute('aria-pressed', active ? 'true' : 'false');
    button.setAttribute('aria-label', `${DAY_NAMES[day]}, ${count} class${count === 1 ? '' : 'es'}`);
    button.innerHTML = `<span>${DAY_NAMES[day]}</span><span class="opacity-70">${count}</span>`;
    button.addEventListener('click', () => setMobileDay(day));
    strip.appendChild(button);
  }
}

function setMobileDay(day) {
  if (!visibleDays().includes(day) || state.mobileDay === day) return;
  state.mobileDay = day;
  renderDayStrip();
  renderDayHeaders();
  renderGrid();
}

function stepMobileDay(step) {
  const days = visibleDays();
  const current = days.includes(state.mobileDay) ? state.mobileDay : days[0];
  const index = days.indexOf(current);
  const next = (index + step + days.length) % days.length;
  setMobileDay(days[next]);
}

function renderDayHeaders() {
  const container = $('viewer-day-headers');
  container.innerHTML = '';
  const days = displayedDays();
  // Both the header and the grid read --viewer-cols so they cannot disagree.
  const scroller = document.querySelector('.viewer-scroll');
  if (scroller) scroller.style.setProperty('--viewer-cols', String(days.length));
  const time = document.createElement('div');
  time.className = 'viewer-day-header py-2 px-2 text-center font-mono text-2xs text-planner-muted dark:text-planner-ink-soft';
  time.textContent = 'TIME';
  container.appendChild(time);
  for (const day of days) {
    const cell = document.createElement('div');
    cell.className = 'viewer-day-header border-l border-planner-pastel py-2 px-2 text-center dark:border-planner-lilac/30';
    cell.textContent = DAY_NAMES[day].toUpperCase();
    container.appendChild(cell);
  }
  renderDaysMenu();
}

const ROW_SCALE_ACTIVE = 'rounded-md bg-planner-deep px-2 py-1 text-2xs font-bold text-white transition dark:bg-planner-muted dark:text-planner-plum-deep';
const ROW_SCALE_IDLE = 'rounded-md px-2 py-1 text-2xs font-bold text-planner-ink transition hover:bg-planner-lavender/70 dark:text-planner-paper dark:hover:bg-planner-plum-elevated';

function renderRowScaleToggle() {
  for (const scale of ROW_SCALES) {
    const btn = $(`row-scale-${scale}`);
    if (!btn) continue;
    const active = state.rowScale === scale;
    btn.className = active ? ROW_SCALE_ACTIVE : ROW_SCALE_IDLE;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }
}

function setRowScale(scale) {
  if (!ROW_SCALES.includes(scale)) return;
  state.rowScale = scale;
  saveRowScale(scale);
  renderGrid();
}

/** Reflect day-visibility prefs in the Days popover. */
function renderDaysMenu() {
  const auto = $('days-auto');
  const list = $('days-list');
  if (!auto || !list) return;
  auto.checked = state.dayVisibility.auto;
  const shown = new Set(visibleDays());
  list.innerHTML = '';
  for (const day of DAYS) {
    const label = document.createElement('label');
    label.className = 'flex items-center gap-2 text-xs text-planner-ink dark:text-planner-paper';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'rounded border-planner-lilac text-planner-deep focus:ring-planner-muted';
    box.checked = state.dayVisibility.auto ? shown.has(day) : state.dayVisibility.days[day] !== false;
    box.addEventListener('change', () => setDayVisible(day, box.checked));
    const text = document.createElement('span');
    text.textContent = DAY_NAMES[day];
    label.appendChild(box);
    label.appendChild(text);
    list.appendChild(label);
  }
}

/**
 * Ticking a day while auto mode is on switches to manual, seeded from what is
 * currently on screen, so forcing Saturday back is a single click.
 */
function setDayVisible(day, visible) {
  if (state.dayVisibility.auto) {
    const shown = new Set(visibleDays());
    const days = {};
    for (const key of DAYS) days[key] = shown.has(key);
    days[day] = visible;
    state.dayVisibility = { auto: false, days };
  } else {
    state.dayVisibility = {
      ...state.dayVisibility,
      days: { ...state.dayVisibility.days, [day]: visible },
    };
  }
  saveDayVisibility(state.dayVisibility);
  renderAll();
}

function setAutoHideDays(auto) {
  state.dayVisibility = { ...state.dayVisibility, auto };
  saveDayVisibility(state.dayVisibility);
  renderAll();
}

function setDaysMenuOpen(open) {
  const menu = $('days-menu');
  const toggle = $('days-toggle');
  if (!menu || !toggle) return;
  menu.classList.toggle('hidden', !open);
  toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
}

function renderGrid() {
  const grid = $('viewer-grid');
  grid.innerHTML = '';
  const scale = state.rowScale;
  const rows = gridRows(scale);
  const perMin = pxPerMinute(scale);
  const totalHeight = (GRID_END - GRID_START) * perMin;
  // Drives the compact-scale min-width rule in css/viewer.css.
  const scroll = document.querySelector('.viewer-scroll');
  if (scroll) scroll.dataset.rowScale = String(scale);
  renderRowScaleToggle();
  const { conflictingUids, messages } = detectConflicts(state.items);
  const compactLabels = isMobile();
  renderConflictNote(conflictingUids, messages);

  const timeColumn = document.createElement('div');
  timeColumn.className = 'viewer-time';
  timeColumn.style.height = `${totalHeight}px`;
  for (const row of rows) {
    const mins = row.start;
    const cell = document.createElement('div');
    cell.className = `viewer-time-cell ${mins % 60 === 0
      ? 'flex items-start justify-end border-t border-planner-pastel px-1.5 pt-1 font-mono text-2xs font-semibold leading-none text-planner-deep dark:border-planner-lilac/30 dark:text-planner-pastel'
      : 'flex items-start justify-end border-t border-dashed border-planner-pastel/45 px-1.5 pt-1 font-mono text-2xs leading-none text-transparent dark:border-planner-lilac/15'}`;
    cell.style.height = `${row.minutes * perMin}px`;
    cell.textContent = mins % 60 === 0 ? (compactLabels ? minsToHourShort(mins) : minsToTime(mins)) : '';
    timeColumn.appendChild(cell);
  }
  grid.appendChild(timeColumn);

  for (const day of displayedDays()) {
    const column = document.createElement('div');
    column.className = 'viewer-day';
    column.style.height = `${totalHeight}px`;

    for (const row of rows) {
      const mins = row.start;
      const slot = document.createElement('div');
      slot.className = `viewer-slot${mins % 60 === 0 ? ' hour' : ''}`;
      slot.style.height = `${row.minutes * perMin}px`;
      column.appendChild(slot);
    }

    const overlay = document.createElement('div');
    overlay.className = 'viewer-overlay';

    const events = state.items
      .filter((item) => item.days.includes(day))
      .sort((a, b) => a.start - b.start || b.end - a.end);

    const columns = [];
    const placements = events.map((event) => {
      let columnIndex = 0;
      while (columns[columnIndex] && columns[columnIndex] > event.start) columnIndex++;
      columns[columnIndex] = event.end;
      return { event, columnIndex };
    });

    for (const { event, columnIndex } of placements) {
      const concurrent = Math.max(1, placements
        .filter((other) => other.event.start < event.end && event.start < other.event.end)
        .reduce((max, other) => Math.max(max, other.columnIndex + 1), 1));
      const top = (event.start - GRID_START) * perMin;
      const height = Math.max((event.end - event.start) * perMin - 2, 20);
      const widthPercent = 100 / concurrent;
      const leftPercent = columnIndex * widthPercent;
      const style = COLOR_STYLES[event.color] || COLOR_STYLES.slate;

      const isConflict = conflictingUids.has(event.uid);
      // Three tiers, driven by the card's own height: a 30-minute block has room
      // for code and section, an hour adds time + room, taller still adds faculty.
      const showDetails = height >= 34;
      const showFaculty = height >= 58;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `viewer-card ${style.bg} ${style.border} ${style.text}${showDetails ? '' : ' compact'}${isConflict ? ' viewer-card-conflict' : ''}`;
      card.style.top = `${top + 1}px`;
      card.style.height = `${height}px`;
      card.style.left = `calc(${leftPercent}% + 2px)`;
      card.style.width = `calc(${widthPercent}% - 4px)`;
      const label = `${event.code} ${event.section}, ${formatDays(event.days)} ${minsToTime(event.start)} to ${minsToTime(event.end)}, ${event.room}${isConflict ? ', scheduling conflict' : ''}`;
      card.setAttribute('aria-label', label);
      // Native tooltip mirrors the accessible name, so clipped cards explain themselves.
      card.title = label;
      card.innerHTML = `
        <span class="viewer-card-head">
          <span class="viewer-card-code">${escapeHtml(event.code)} <span>${escapeHtml(event.section)}</span></span>
          ${showDetails ? `<span class="viewer-card-details ${style.sub}">${minsToCompact(event.start)}–${minsToCompact(event.end)} · ${escapeHtml(event.room)}</span>` : ''}
        </span>
        ${showFaculty ? `<span class="viewer-card-faculty">${escapeHtml(event.type)} · ${escapeHtml(event.faculty)}</span>` : ''}
        ${isConflict ? '<span class="viewer-card-flag" aria-hidden="true">!</span>' : ''}
      `;
      card.addEventListener('click', () => openSheet(event));
      overlay.appendChild(card);
    }

    column.appendChild(overlay);
    grid.appendChild(column);
  }
}

function renderCourseList() {
  const container = $('course-list');
  container.innerHTML = '';
  const grouped = new Map();
  for (const item of state.items) {
    if (item.isCustom) continue;
    if (!grouped.has(item.code)) grouped.set(item.code, []);
    grouped.get(item.code).push(item);
  }

  if (!grouped.size) {
    PlannerEmptyState.render(container, {
      kind: 'empty',
      title: 'No courses on this schedule yet',
      body: 'Open the planner to pick your subjects, or start from a preset combination.',
      className: 'sm:col-span-2',
      actions: [
        {
          label: 'Choose courses',
          primary: true,
          onClick: () => {
            setPlannerOpen(true);
            $('planner-panel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
        },
        {
          label: 'Load defaults',
          onClick: () => {
            writePlannerConfig(defaultPlannerConfig());
            state.plannerConfig = defaultPlannerConfig();
            renderPlannerSummary();
            runPlanner();
          }
        }
      ]
    });
    return;
  }

  const order = new Map((state.data?.courses || []).map((course, index) => [course.code, index]));
  const codes = [...grouped.keys()].sort((a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99));

  for (const code of codes) {
    const items = grouped.get(code);
    const course = state.data?.courses.find((entry) => entry.code === code);
    const color = colorFor(code);
    const sectionMap = new Map();
    for (const item of items) {
      if (!sectionMap.has(item.section)) sectionMap.set(item.section, []);
      sectionMap.get(item.section).push(item);
    }

    const article = document.createElement('article');
    article.dataset.courseCode = code;
    article.className = 'rounded-2xl border border-planner-pastel bg-white p-3 dark:border-planner-lilac/35 dark:bg-planner-plum';
    const sectionRows = [...sectionMap.entries()].map(([section, meetings]) => {
      const first = meetings[0];
      return `
        <li class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span class="font-mono text-xs font-bold text-planner-ink dark:text-planner-paper">${escapeHtml(section)}</span>
          <span class="text-xs text-planner-muted dark:text-planner-ink-soft">${escapeHtml(first.type)}</span>
          ${meetings.map((meeting) => `
            <span class="text-xs text-planner-ink/80 dark:text-planner-paper/90">${escapeHtml(formatDays(meeting.days))} · ${minsToCompact(meeting.start)}–${minsToCompact(meeting.end)}</span>
            <span class="text-xs text-planner-muted dark:text-planner-ink-soft">${escapeHtml(meeting.room)}</span>
            <span class="w-full text-2xs text-planner-ink/65 dark:text-planner-ink-soft">${escapeHtml(meeting.faculty)}</span>
          `).join('')}
        </li>
      `;
    }).join('');

    article.innerHTML = `
      <div class="flex items-start gap-2.5">
        <span class="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style="background:${PALETTE[color] || PALETTE.slate}"></span>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h3 class="text-sm font-extrabold text-planner-ink dark:text-planner-paper">${escapeHtml(code)}</h3>
            <span class="text-xs font-semibold text-planner-muted dark:text-planner-ink-soft">${course?.units ?? items[0]?.units ?? 0} units</span>
          </div>
          <p class="text-xs text-planner-ink/65 dark:text-planner-ink-soft">${escapeHtml(course?.title || items[0]?.title || '')}</p>
          <ul class="mt-2 space-y-1.5">${sectionRows}</ul>
        </div>
      </div>
    `;
    container.appendChild(article);
  }
}

function renderPreviewBanner() {
  const banner = $('preview-banner');
  const text = $('preview-banner-text');
  let message = '';
  if (state.active === 'shared') {
    message = 'Viewing a shared schedule. Save it as your own in the builder.';
  } else if (state.active === 'custom') {
    message = 'Viewing your custom combination. Share it or open it in the builder.';
  }

  if (message) {
    banner.classList.remove('hidden');
    banner.classList.add('flex');
    text.textContent = message;
  } else {
    banner.classList.add('hidden');
    banner.classList.remove('flex');
    text.textContent = '';
  }
}

function renderUpdatedAt() {
  const el = $('updated-at');
  if (state.active === 'published' && state.data?.published?.updatedAt) {
    const date = new Date(state.data.published.updatedAt);
    el.textContent = Number.isNaN(date.getTime())
      ? ''
      : `Last updated ${date.toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })}`;
  } else {
    el.textContent = '';
  }
}

async function updateShareLinks() {
  if (!state.selection) return;
  const hash = await encodeShare(state.selection);
  $('open-builder').href = `build.html#${hash}`;
}

function renderTimetable() {
  renderDayStrip();
  renderDayHeaders();
  renderGrid();
}

function renderRhythm() {
  const container = document.querySelector('[data-rhythm-heatmap]');
  if (!container) return;
  container.innerHTML = renderHeatmap(buildHeatmap(state.items), { idPrefix: 'viewer-rhythm' });
}

function renderAll() {
  renderStats();
  renderTimetable();
  renderCourseList();
  renderRhythm();
  renderPreviewBanner();
  renderTimetableNav();
  renderPreviewRail();
  renderUpdatedAt();
  updateShareLinks();
}

function showPublished() {
  state.active = 'published';
  state.selection = {
    sectionIds: state.data?.published?.sectionIds || [],
    customBlocks: state.data?.published?.customBlocks || [],
    sections: [],
  };
  state.items = resolveItems(state.selection.sectionIds, state.selection.customBlocks);
  renderAll();
}

function showShared(shared) {
  state.active = 'shared';
  state.pendingShare = null;
  state.selection = {
    sectionIds: shared.sectionIds || [],
    customBlocks: shared.customBlocks || [],
    sections: shared.sections || [],
  };
  state.items = resolveItems(state.selection.sectionIds, state.selection.customBlocks, state.selection.sections);
  renderAll();
}

async function showSharePreview(shared, deep = null) {
  const items = resolveItems(shared.sectionIds || [], shared.customBlocks || [], shared.sections || []);
  const metrics = computeMetrics(items);
  const daysUsed = DAYS.filter((day) => items.some((item) => item.days.includes(day)));
  state.pendingShare = shared;
  state.pendingDeep = deep;
  const panel = $('share-preview');
  if (!panel) {
    showShared(shared);
    return;
  }
  panel.classList.remove('hidden');
  $('share-preview-title').textContent = state.data?.published?.title || 'Shared schedule';
  $('share-preview-metrics').textContent = `${metrics.totalUnits} units · ${daysUsed.length} day${daysUsed.length === 1 ? '' : 's'} · ${metrics.weeklyHours}h/wk · gaps ${metrics.totalGapHours}h`;
  const chips = $('share-preview-days');
  chips.innerHTML = '';
  for (const day of DAYS) {
    const count = items.filter((item) => item.days.includes(day)).length;
    const chip = document.createElement('span');
    chip.setAttribute('role', 'listitem');
    chip.className = count
      ? 'rounded-full bg-planner-deep px-2 py-0.5 text-2xs font-bold text-white dark:bg-planner-muted dark:text-planner-plum-deep'
      : 'rounded-full border border-planner-pastel px-2 py-0.5 text-2xs font-semibold text-planner-muted dark:border-planner-lilac/40 dark:text-planner-ink-soft';
    chip.textContent = `${DAY_NAMES[day]}${count ? ` · ${count}` : ''}`;
    chips.appendChild(chip);
  }
  try {
    const hash = await encodeShare({
      sectionIds: shared.sectionIds || [],
      customBlocks: shared.customBlocks || [],
      sections: shared.sections || [],
    });
    if (state.pendingShare === shared) $('share-preview-edit').href = `build.html#${hash}`;
  } catch {}
}

function openPendingShare() {
  if (!state.pendingShare) return;
  const shared = state.pendingShare;
  const deep = state.pendingDeep;
  const panel = $('share-preview');
  if (panel) panel.classList.add('hidden');
  state.pendingDeep = null;
  showShared(shared);
  if (deep) applyDeepLinks(deep);
  $('timetable-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
  PlannerToast.push('Shared schedule opened', 'success');
}

function parseDeepLinks() {
  const query = new URLSearchParams(location.search);
  const hash = String(location.hash || '').replace(/^#/, '');
  const hashParams = new URLSearchParams(hash);
  const get = (key) => (hashParams.has(key) ? hashParams.get(key) : query.get(key));
  const rawDay = (get('day') || '').trim();
  let day = null;
  if (rawDay) {
    const lower = rawDay.toLowerCase();
    day = DAYS.find((code) => code.toLowerCase() === lower)
      || DAYS.find((code) => DAY_NAMES[code].toLowerCase().startsWith(lower) || lower.startsWith(DAY_NAMES[code].toLowerCase()))
      || null;
  }
  const course = (get('course') || '').trim();
  const rawIndex = get('i');
  const comboIndex = rawIndex != null && /^\d+$/.test(String(rawIndex).trim()) ? Number(String(rawIndex).trim()) : null;
  return { day, course, comboIndex };
}

function isDeepOnlyHash(hash) {
  const raw = String(hash || '').replace(/^#/, '');
  if (!raw) return false;
  const params = new URLSearchParams(raw);
  const keys = [...params.keys()];
  return keys.length > 0 && keys.every((key) => key === 'day' || key === 'course' || key === 'i');
}

function highlightDay(day) {
  const days = displayedDays();
  const index = days.indexOf(day);
  if (index < 0) return;
  const headers = [...($('viewer-day-headers')?.children || [])].slice(1);
  const columns = [...($('viewer-grid')?.children || [])].slice(1);
  const targets = [headers[index], columns[index]].filter(Boolean);
  for (const el of targets) {
    el.style.boxShadow = 'inset 0 0 0 2px #704C96';
    el.style.borderRadius = '12px';
    setTimeout(() => {
      el.style.boxShadow = '';
      el.style.borderRadius = '';
    }, 2400);
  }
  const stripButton = $('viewer-day-strip')?.querySelector(`[data-day="${day}"]`);
  (stripButton || headers[index])?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
}

function applyDayDeepLink(day) {
  if (!day) return;
  let changed = false;
  if (!visibleDays().includes(day)) {
    if (state.dayVisibility.auto) {
      const shown = new Set(visibleDays());
      const days = {};
      for (const key of DAYS) days[key] = shown.has(key);
      days[day] = true;
      state.dayVisibility = { auto: false, days };
    } else {
      state.dayVisibility = {
        ...state.dayVisibility,
        days: { ...state.dayVisibility.days, [day]: true },
      };
    }
    saveDayVisibility(state.dayVisibility);
    changed = true;
  }
  state.mobileDay = day;
  if (changed) renderAll();
  else if (isMobile()) renderTimetable();
  highlightDay(day);
}

function applyComboDeepLink(index) {
  if (index == null) return;
  if (!state.plannerSolutions.length) {
    setPlannerOpen(true);
    runPlanner();
  }
  const total = state.plannerSolutions.length;
  if (!total) return;
  if (index < 0 || index >= total) {
    PlannerToast.push(`Combination index ${index} is out of range`, 'info');
    return;
  }
  setPlannerOpen(true);
  previewPlannerSolution(index);
  $('timetable-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function applyCourseDeepLink(rawCode) {
  const wanted = String(rawCode || '').trim().toLowerCase().replace(/\s+/g, '');
  if (!wanted) return;
  const codes = [...new Set(state.items.filter((item) => !item.isCustom).map((item) => item.code))];
  const code = codes.find((entry) => entry.toLowerCase().replace(/\s+/g, '') === wanted)
    || codes.find((entry) => entry.toLowerCase().replace(/\s+/g, '').includes(wanted));
  if (!code) {
    PlannerToast.push(`Course "${rawCode}" is not on this schedule`, 'info');
    return;
  }
  const card = [...document.querySelectorAll('#course-list [data-course-code]')]
    .find((el) => el.dataset.courseCode === code);
  if (card) {
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    card.style.outline = '2px solid #704C96';
    card.style.outlineOffset = '2px';
    setTimeout(() => {
      card.style.outline = '';
      card.style.outlineOffset = '';
    }, 2400);
  }
  const item = state.items.find((entry) => entry.code === code);
  if (item) openSheet(item);
}

function applyDeepLinks(deep) {
  if (!deep) return;
  applyComboDeepLink(deep.comboIndex);
  applyDayDeepLink(deep.day);
  applyCourseDeepLink(deep.course);
}

function renderInvalidHash() {
  const grid = $('viewer-grid');
  const headers = $('viewer-day-headers');
  if (headers) headers.innerHTML = '';
  if (!grid) return;
  const node = PlannerEmptyState.render(grid, {
    kind: 'error',
    title: 'This link is broken or from an older version.',
    body: 'The shared link could not be decoded. View the published schedule or open the builder to start your own.',
    actions: [
      { label: 'View published schedule', primary: true, onClick: () => {
        history.replaceState(null, '', location.pathname + location.search);
        showPublished();
      } },
      { label: 'Open builder', onClick: () => { location.href = 'build.html'; } }
    ]
  });
  if (node) node.style.gridColumn = '1 / -1';
}

async function copyShareLink() {
  try {
    const hash = await encodeShare(state.selection);
    const url = new URL('./', location.href);
    url.hash = hash;
    await navigator.clipboard.writeText(url.href);
    PlannerToast.push('Share link copied', 'success');
  } catch (err) {
    PlannerToast.push(`Could not copy link: ${err.message}`, 'error');
  }
}

async function copySummaryText() {
  if (!state.items.length) {
    PlannerToast.push('Nothing to copy yet.', 'error');
    return;
  }
  const lines = ["smon's 2nd sem sched — 2nd Sem AY 2026–2027:"];
  state.items.forEach((item) => {
    lines.push(`- ${item.code} ${item.section} (${item.type}) | ${formatDays(item.days)} ${minsToCompact(item.start)}-${minsToCompact(item.end)} | ${item.room}`);
  });
  try {
    await navigator.clipboard.writeText(lines.join('\n'));
    PlannerToast.push('Schedule summary copied', 'success');
  } catch (err) {
    PlannerToast.push(`Could not copy summary: ${err.message}`, 'error');
  }
}

function icsEscape(value) {
  return String(value ?? '').replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\n/g, '\\n');
}

function downloadICS() {
  if (!state.items.length) {
    PlannerToast.push('Nothing to export yet.', 'error');
    return;
  }
  const dayToRRule = { M: 'MO', T: 'TU', W: 'WE', Th: 'TH', F: 'FR', S: 'SA' };
  const dayToFirstDate = { M: '20261221', T: '20261215', W: '20261216', Th: '20261217', F: '20261218', S: '20261219' };
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const fmt = (date, mins) => `${date}T${String(Math.floor(mins / 60)).padStart(2, '0')}${String(mins % 60).padStart(2, '0')}00`;

  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SMON 2S Schedule//EN', 'CALSCALE:GREGORIAN'];
  state.items.forEach((item, index) => {
    const firstDay = item.days[0] || 'M';
    const startDate = dayToFirstDate[firstDay] || dayToFirstDate.M;
    const byDay = item.days.map((day) => dayToRRule[day]).filter(Boolean).join(',');
    if (!byDay) return;
    lines.push(
      'BEGIN:VEVENT',
      `UID:smon-1262-${item.uid}-${index}@smon-2s-sched`,
      `DTSTAMP:${stamp}`,
      `SUMMARY:${icsEscape(`${item.code} ${item.section} (${item.type})`)}`,
      `LOCATION:${icsEscape(item.room)}`,
      `DESCRIPTION:${icsEscape(`${item.title} | ${item.faculty}`)}`,
      `DTSTART;TZID=Asia/Manila:${fmt(startDate, item.start)}`,
      `DTEND;TZID=Asia/Manila:${fmt(startDate, item.end)}`,
      `RRULE:FREQ=WEEKLY;UNTIL=20270529T235959Z;BYDAY=${byDay}`,
      'END:VEVENT',
    );
  });
  lines.push('END:VCALENDAR');

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'smon_2nd_sem_sched.ics';
  link.click();
  URL.revokeObjectURL(url);
  PlannerToast.push('Exported .ics calendar file', 'success');
}

function downloadPNG() {
  if (!state.items.length) {
    PlannerToast.push('Nothing to export yet.', 'error');
    return;
  }
  const scale = 2;
  const width = 1120;
  const height = 820;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#704C96';
  ctx.fillRect(0, 0, width, 58);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px Inter, sans-serif';
  ctx.fillText("smon's 2nd sem sched — 2nd Sem AY 2026–2027", 24, 36);

  const marginLeft = 78;
  const marginTop = 94;
  const gridWidth = width - marginLeft - 24;
  const gridHeight = height - marginTop - 24;
  // The export must match what is on screen, including hidden days.
  const days = visibleDays();
  const columnWidth = gridWidth / days.length;
  const totalMins = GRID_END - GRID_START;

  ctx.fillStyle = '#EDE4F8';
  ctx.fillRect(marginLeft, 64, gridWidth, 30);
  ctx.fillStyle = '#49345F';
  ctx.font = 'bold 12px Inter, sans-serif';
  days.forEach((day, index) => {
    ctx.fillText(DAY_NAMES[day].toUpperCase(), marginLeft + index * columnWidth + columnWidth / 2 - 14, 83);
  });

  ctx.font = '11px monospace';
  for (let mins = GRID_START; mins <= GRID_END; mins += SLOT_MINS) {
    const y = marginTop + ((mins - GRID_START) / totalMins) * gridHeight;
    ctx.strokeStyle = mins % 60 === 0 ? '#D8C4EF' : '#EDE4F8';
    ctx.beginPath();
    ctx.moveTo(marginLeft, y);
    ctx.lineTo(marginLeft + gridWidth, y);
    ctx.stroke();
    if (mins % 60 === 0 && mins < GRID_END) {
      ctx.fillStyle = '#6C5682';
      ctx.fillText(minsToTime(mins), 12, y + 13);
    }
  }

  days.forEach((_, index) => {
    const x = marginLeft + index * columnWidth;
    ctx.strokeStyle = '#D8C4EF';
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x, marginTop + gridHeight);
    ctx.stroke();
  });

  for (const item of state.items) {
    for (const day of item.days) {
      const index = days.indexOf(day);
      if (index === -1) continue;
      const x = marginLeft + index * columnWidth + 3;
      const y = marginTop + ((item.start - GRID_START) / totalMins) * gridHeight + 2;
      const w = columnWidth - 6;
      const h = Math.max(((item.end - item.start) / totalMins) * gridHeight - 4, 18);
      ctx.fillStyle = PALETTE[item.color] || PALETTE.slate;
      if (typeof ctx.roundRect === 'function') {
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 8);
        ctx.fill();
      } else {
        ctx.fillRect(x, y, w, h);
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px Inter, sans-serif';
      ctx.fillText(`${item.code} ${item.section}`, x + 8, y + 16);
      if (h >= 34) {
        ctx.font = '10px Inter, sans-serif';
        ctx.fillText(`${minsToCompact(item.start)}-${minsToCompact(item.end)} · ${item.room}`, x + 8, y + 30);
      }
    }
  }

  const link = document.createElement('a');
  link.download = 'smon_2nd_sem_sched.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
  PlannerToast.push('Downloaded PNG timetable', 'success');
}

let sheetOpen = false;
let lastFocused = null;

function openSheet(item) {
  lastFocused = document.activeElement;
  $('sheet-title').textContent = `${item.code} ${item.section}`;
  $('sheet-subtitle').textContent = item.title || '';
  $('sheet-body').innerHTML = `
    <dl class="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
      <div><dt class="font-semibold text-planner-muted dark:text-planner-ink-soft">Type</dt><dd class="mt-0.5 font-medium">${escapeHtml(item.type)}</dd></div>
      <div><dt class="font-semibold text-planner-muted dark:text-planner-ink-soft">Units</dt><dd class="mt-0.5 font-medium">${item.units}</dd></div>
      <div><dt class="font-semibold text-planner-muted dark:text-planner-ink-soft">Days</dt><dd class="mt-0.5 font-medium">${escapeHtml(formatDays(item.days))}</dd></div>
      <div><dt class="font-semibold text-planner-muted dark:text-planner-ink-soft">Time</dt><dd class="mt-0.5 font-medium">${minsToTime(item.start)} – ${minsToTime(item.end)}</dd></div>
      <div><dt class="font-semibold text-planner-muted dark:text-planner-ink-soft">Room</dt><dd class="mt-0.5 font-medium">${escapeHtml(item.room)}</dd></div>
      <div class="col-span-2"><dt class="font-semibold text-planner-muted dark:text-planner-ink-soft">Faculty</dt><dd class="mt-0.5 font-medium">${escapeHtml(item.faculty)}</dd></div>
    </dl>
    ${item.topic ? `<p class="rounded-xl bg-planner-lavender/60 px-3 py-2 text-xs text-planner-ink dark:bg-planner-plum-surface dark:text-planner-paper">${escapeHtml(item.topic)}</p>` : ''}
  `;
  $('sheet-backdrop').classList.remove('hidden');
  $('detail-sheet').classList.remove('hidden');
  sheetOpen = true;
  $('sheet-close').focus();
}

function closeSheet() {
  if (!sheetOpen) return;
  $('sheet-backdrop').classList.add('hidden');
  $('detail-sheet').classList.add('hidden');
  sheetOpen = false;
  if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
}

function trapFocus(event) {
  if (event.key !== 'Tab' || !sheetOpen) return;
  const focusable = [...$('detail-sheet').querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter((element) => !element.disabled && element.offsetParent !== null);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function debounce(fn, wait) {
  let timer = 0;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

function autoOpenCombinations() {
  showPublished();
  setPlannerOpen(true);
  runPlanner();
  const publishedIds = state.data?.published?.sectionIds || [];
  const publishedSet = new Set(publishedIds);
  const index = publishedIds.length
    ? state.plannerSolutions.findIndex((solution) => (
      solution.sections.length === publishedIds.length
      && solution.sections.every((section) => publishedSet.has(section.id))
    ))
    : -1;
  if (index > 0) previewPlannerSolution(index);
  else if (index < 0) showPublished();
}

async function loadFromHash() {
  const hash = location.hash;
  const deep = parseDeepLinks();
  const config = await decodeConfig(hash);
  if (config) {
    writePlannerConfig(config);
    setPlannerOpen(true);
    runPlanner();
    PlannerToast.push('Loaded shared generator settings', 'success');
    applyDeepLinks(deep);
    return;
  }
  const shared = await decodeShare(hash);
  if (shared) {
    showPublished();
    await showSharePreview(shared, deep);
    applyDayDeepLink(deep.day);
    return;
  }
  if (hash && hash.length > 1 && !isDeepOnlyHash(hash)) {
    showPublished();
    renderInvalidHash();
    return;
  }
  autoOpenCombinations();
  applyDeepLinks(deep);
}

/**
 * Data/bootstrap half of startup. Safe to re-run: the retry action on the
 * catalog-error state calls exactly this, and nothing below re-binds listeners.
 */
async function initBootstrap() {
  try {
    state.data = await loadSiteData();
  } catch (err) {
    renderCatalogError(err);
    return;
  }
  state.colorByCode = new Map((state.data.courses || []).map((course) => [course.code, course.color]));

  initTheme();
  renderPlannerCourses();
  let savedConfig = null;
  try { savedConfig = JSON.parse(localStorage.getItem(PLANNER_STORAGE) || 'null'); } catch {}
  writePlannerConfig(savedConfig && Array.isArray(savedConfig.checkedCodes) ? savedConfig : defaultPlannerConfig());

  await loadFromHash();
}

/**
 * Raised when the catalog cannot be fetched. Without this the page was simply
 * blank: one toast, then nothing. The retry path re-runs only the bootstrap half
 * so listeners are never bound twice.
 */
function renderCatalogError(err) {
  const grid = $('viewer-grid');
  if (!grid) return;
  const headers = $('viewer-day-headers');
  if (headers) headers.innerHTML = '';

  const node = PlannerEmptyState.render(grid, {
    kind: 'error',
    title: 'The schedule data did not load',
    body: `The catalog could not be fetched (${err && err.message ? err.message : 'unknown error'}). This is usually a network hiccup or a stale cached copy.`,
    actions: [
      { label: 'Try again', primary: true, onClick: () => { grid.innerHTML = ''; initBootstrap(); } },
      { label: 'Reload page', onClick: () => location.reload() }
    ]
  });
  if (node) node.style.gridColumn = '1 / -1';
}

function initSheetSwipe() {
  const sheet = $('detail-sheet');
  const header = $('sheet-header');
  if (!sheet || !header) return;
  const narrow = window.matchMedia('(max-width: 639px)');
  let drag = null;

  sheet.addEventListener('pointerdown', (event) => {
    if (!narrow.matches || !sheetOpen) return;
    if (!event.target.closest('#sheet-header, .sheet-grab')) return;
    if (event.target.closest('button, a, input, select, textarea')) return;
    drag = { id: event.pointerId, startY: event.clientY, startT: performance.now(), moved: 0 };
    sheet.style.transition = 'none';
    try { header.setPointerCapture(event.pointerId); } catch (_) {}
  });

  sheet.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    drag.moved = Math.max(0, event.clientY - drag.startY);
    if (drag.moved > 0) sheet.style.transform = `translateY(${drag.moved}px)`;
  });

  const endDrag = (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const elapsed = Math.max(1, performance.now() - drag.startT);
    const velocity = drag.moved / elapsed;
    const dismiss = drag.moved > 80 || (drag.moved > 24 && velocity > 0.5);
    drag = null;
    sheet.style.transition = '';
    sheet.style.transform = '';
    if (dismiss) closeSheet();
  };

  sheet.addEventListener('pointerup', endDrag);
  sheet.addEventListener('pointercancel', endDrag);
}

function initDaySwipe() {
  const surface = document.querySelector('.viewer-scroll');
  if (!surface) return;
  let drag = null;
  let suppressClick = 0;

  surface.addEventListener('pointerdown', (event) => {
    if (!isMobile()) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });

  window.addEventListener('pointerup', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag = null;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    suppressClick = performance.now() + 350;
    stepMobileDay(dx < 0 ? 1 : -1);
  });

  surface.addEventListener('pointercancel', () => { drag = null; });

  surface.addEventListener('click', (event) => {
    if (performance.now() < suppressClick) {
      event.preventDefault();
      event.stopPropagation();
      suppressClick = 0;
    }
  }, true);
}

function initEvents() {
  if (state.eventsBound) return;
  state.eventsBound = true;

  $('copy-share').addEventListener('click', copyShareLink);
  $('download-png').addEventListener('click', downloadPNG);
  $('download-ics').addEventListener('click', downloadICS);
  $('copy-summary')?.addEventListener('click', copySummaryText);
  $('share-preview-open')?.addEventListener('click', openPendingShare);
  $('back-to-published').addEventListener('click', showPublished);
  $('theme-toggle').addEventListener('click', toggleTheme);
  for (const scale of ROW_SCALES) {
    const btn = $(`row-scale-${scale}`);
    if (btn) btn.addEventListener('click', () => setRowScale(scale));
  }
  $('days-toggle')?.addEventListener('click', (event) => {
    event.stopPropagation();
    const menu = $('days-menu');
    setDaysMenuOpen(menu.classList.contains('hidden'));
  });
  $('days-auto')?.addEventListener('change', (event) => setAutoHideDays(event.target.checked));
  document.addEventListener('click', (event) => {
    const menu = $('days-menu');
    if (!menu || menu.classList.contains('hidden')) return;
    if (menu.contains(event.target) || event.target.closest?.('#days-toggle')) return;
    setDaysMenuOpen(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const menu = $('days-menu');
    if (menu && !menu.classList.contains('hidden')) setDaysMenuOpen(false);
  });
  // Crossing `md` flips the default scale, unless the user chose one explicitly.
  window.matchMedia('(min-width: 768px)').addEventListener('change', () => {
    if (storedRowScale() != null) {
      renderGrid();
      return;
    }
    state.rowScale = defaultRowScale();
    renderGrid();
  });
  $('planner-toggle').addEventListener('click', () => setPlannerOpen($('planner-panel').classList.contains('hidden')));
  $('planner-run').addEventListener('click', runPlanner);
  $('planner-reset').addEventListener('click', resetPlanner);
  $('planner-prev').addEventListener('click', () => previewPlannerSolution(state.plannerIndex - 1));
  $('planner-next').addEventListener('click', () => previewPlannerSolution(state.plannerIndex + 1));
  $('timetable-prev').addEventListener('click', () => previewPlannerSolution(state.plannerIndex - 1));
  $('timetable-next').addEventListener('click', () => previewPlannerSolution(state.plannerIndex + 1));
  $('viewer-preview-toggle')?.addEventListener('click', () => setPreviewRailCollapsed(!previewRailCollapsed));
  $('viewer-preview-strip')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-preview-index]');
    if (!button) return;
    previewPlannerSolution(Number(button.dataset.previewIndex));
  });
  window.addEventListener('resize', syncPreviewRailHeight);
  if (typeof ResizeObserver === 'function') {
    const timetable = $('timetable-section');
    if (timetable) new ResizeObserver(syncPreviewRailHeight).observe(timetable);
  }
  $('planner-apply').addEventListener('click', () => {
    previewPlannerSolution(state.plannerIndex);
    setPlannerOpen(false);
    $('timetable-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
    PlannerToast.push('Combination applied', 'success');
  });
  $('planner-panel').addEventListener('change', () => {
    persistPlannerConfig();
    state.plannerConfig = { ...state.plannerConfig, ...readPlannerConfig() };
    renderPlannerSummary();
  });
  $('sheet-close').addEventListener('click', closeSheet);
  $('sheet-backdrop').addEventListener('click', closeSheet);
  initSheetSwipe();
  initDaySwipe();
  $('owner-signin')?.addEventListener('click', (event) => {
    event.preventDefault();
    PlannerToast.push('Owner sign-in will be enabled after Firebase setup.', 'info');
  });
  document.addEventListener('keydown', (event) => {
    if (!sheetOpen) return;
    if (event.key === 'Escape') closeSheet();
    trapFocus(event);
  });
  window.addEventListener('resize', debounce(renderTimetable, 150));
  window.addEventListener('hashchange', loadFromHash);
}

async function init() {
  await initBootstrap();
  initEvents();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
