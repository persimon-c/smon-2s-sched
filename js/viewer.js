import { loadSiteData, resolveSectionMap } from './core/catalog.js';
import { generateSchedules, describeConfig } from './core/generator.js';
import { encodeShare, decodeShare } from './share.js';

const DAYS = ['M', 'T', 'W', 'Th', 'F', 'S'];
const DAY_NAMES = { M: 'Mon', T: 'Tue', W: 'Wed', Th: 'Thu', F: 'Fri', S: 'Sat' };
const GRID_START = 7 * 60;
const GRID_END = 19 * 60 + 30;
const SLOT_MINS = 30;

const COLOR_STYLES = {
  blue: { bg: 'bg-blue-50 dark:bg-blue-950/75', border: 'border-blue-300 dark:border-blue-700', text: 'text-blue-950 dark:text-blue-100' },
  emerald: { bg: 'bg-emerald-50 dark:bg-emerald-950/75', border: 'border-emerald-300 dark:border-emerald-700', text: 'text-emerald-950 dark:text-emerald-100' },
  purple: { bg: 'bg-purple-50 dark:bg-purple-950/75', border: 'border-purple-300 dark:border-purple-700', text: 'text-purple-950 dark:text-purple-100' },
  amber: { bg: 'bg-amber-50 dark:bg-amber-950/75', border: 'border-amber-300 dark:border-amber-700', text: 'text-amber-950 dark:text-amber-100' },
  rose: { bg: 'bg-rose-50 dark:bg-rose-950/75', border: 'border-rose-300 dark:border-rose-700', text: 'text-rose-950 dark:text-rose-100' },
  teal: { bg: 'bg-teal-50 dark:bg-teal-950/75', border: 'border-teal-300 dark:border-teal-700', text: 'text-teal-950 dark:text-teal-100' },
  pink: { bg: 'bg-pink-50 dark:bg-pink-950/75', border: 'border-pink-300 dark:border-pink-700', text: 'text-pink-950 dark:text-pink-100' },
  indigo: { bg: 'bg-indigo-50 dark:bg-indigo-950/75', border: 'border-indigo-300 dark:border-indigo-700', text: 'text-indigo-950 dark:text-indigo-100' },
  cyan: { bg: 'bg-cyan-50 dark:bg-cyan-950/75', border: 'border-cyan-300 dark:border-cyan-700', text: 'text-cyan-950 dark:text-cyan-100' },
  slate: { bg: 'bg-slate-100 dark:bg-slate-800/90', border: 'border-slate-300 dark:border-slate-600', text: 'text-slate-900 dark:text-slate-100' },
};

const PALETTE = {
  blue: '#2563eb', emerald: '#059669', purple: '#7c3aed', amber: '#d97706',
  rose: '#e11d48', teal: '#0d9488', pink: '#db2777', indigo: '#4f46e5',
  cyan: '#0891b2', slate: '#475569',
};

const state = {
  data: null,
  items: [],
  selection: { sectionIds: [], customBlocks: [], sections: [] },
  active: 'published',
  activeDraftName: '',
  colorByCode: new Map(),
  plannerConfig: null,
  plannerSolutions: [],
  plannerIndex: 0,
};

const PLANNER_STORAGE = 'smon1262:planner-config';
const THEME_STORAGE = 'smon1262:theme';

const $ = (id) => document.getElementById(id);

function getRowHeight() {
  return window.matchMedia('(max-width: 639px)').matches ? 28 : 24;
}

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
    faculty: Array.isArray(section.faculty) && section.faculty.length ? section.faculty.join(' / ') : 'TBA',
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
    earlyFriday: Boolean(generator.earlyFriday),
    sortBy: generator.sortBy || 'min-max-day',
  };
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
    <div class="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700">
      <label class="flex items-center justify-between gap-2">
        <span class="flex min-w-0 items-center gap-1.5 text-xs font-bold">
          <input type="checkbox" class="planner-course-cb rounded text-upmaroon-700 focus:ring-upmaroon-600" data-code="${escapeHtml(course.code)}" />
          <span class="truncate">${escapeHtml(course.code)}</span>
        </span>
        <span class="shrink-0 text-[10px] font-semibold text-slate-400">${course.units || 0}u</span>
      </label>
      <div class="mt-1.5 grid grid-cols-2 gap-1.5">
        <select class="planner-lock w-full min-w-0 rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-[10px] font-semibold text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200" data-code="${escapeHtml(course.code)}" aria-label="Lock section for ${escapeHtml(course.code)}">${lockOptions}</select>
        <select class="planner-day w-full min-w-0 rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-[10px] font-semibold text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200" data-code="${escapeHtml(course.code)}" aria-label="Day filter for ${escapeHtml(course.code)}">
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
    ...professors.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`),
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
    earlyFriday: $('planner-early-friday').checked,
    sortBy: $('planner-sort').value,
  };
}

function writePlannerConfig(config) {
  const cfg = { ...defaultPlannerConfig(), ...(config || {}) };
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
  $('planner-early-friday').checked = Boolean(cfg.earlyFriday);
  $('planner-sort').value = cfg.sortBy || 'min-max-day';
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
  try { localStorage.setItem(PLANNER_STORAGE, JSON.stringify(readPlannerConfig())); } catch {}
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
  state.activeDraftName = '';
  state.selection = {
    sectionIds: solution.sections.map((section) => section.id),
    customBlocks: [],
    sections: [],
  };
  state.items = resolveItems(state.selection.sectionIds, state.selection.customBlocks);
  renderAll();
  renderPlannerResults();
}

function renderPlannerResults() {
  const total = state.plannerSolutions.length;
  $('planner-count').textContent = total.toLocaleString();
  $('planner-index').textContent = total ? `${state.plannerIndex + 1} / ${total.toLocaleString()}` : '0 / 0';
  $('planner-prev').disabled = total < 2;
  $('planner-next').disabled = total < 2;
  const solution = state.plannerSolutions[state.plannerIndex];
  if (!solution) {
    $('planner-metrics').textContent = '';
    return;
  }
  const m = solution.metrics;
  $('planner-metrics').textContent = `Gaps ${(m.gapMins / 60).toFixed(1)}h · longest day ${(m.maxDayMins / 60).toFixed(1)}h · ${minsToCompact(m.earliestStart)}–${minsToCompact(m.latestEnd)} · ${m.daysUsed} days used`;
}

function runPlanner() {
  const config = readPlannerConfig();
  state.plannerConfig = config;
  persistPlannerConfig();
  renderPlannerSummary();

  const { solutions, errors } = generateSchedules(state.data.courses, config);
  const errorEl = $('planner-error');
  if (errors.length) {
    errorEl.textContent = errors[0];
    errorEl.classList.remove('hidden');
    $('planner-results').classList.add('hidden');
    return;
  }
  if (!solutions.length) {
    errorEl.textContent = 'No conflict-free combinations found. Try relaxing filters or locks.';
    errorEl.classList.remove('hidden');
    $('planner-results').classList.add('hidden');
    return;
  }

  errorEl.classList.add('hidden');
  state.plannerSolutions = solutions;
  state.plannerIndex = 0;
  $('planner-results').classList.remove('hidden');
  previewPlannerSolution(0);
  showToast(`Found ${solutions.length.toLocaleString()} conflict-free combinations`, 'success');
}

function resetPlanner() {
  writePlannerConfig(defaultPlannerConfig());
  runPlanner();
  showToast("Loaded Smon's default choices", 'success');
}

function previewDraft(id) {
  const draft = (state.data?.drafts?.drafts || []).find((item) => item.id === id);
  if (!draft) return;
  state.active = 'draft';
  state.activeDraftName = draft.name;
  state.selection = {
    sectionIds: draft.sectionIds || [],
    customBlocks: draft.customBlocks || [],
    sections: [],
  };
  state.items = resolveItems(state.selection.sectionIds, state.selection.customBlocks);
  renderAll();
  $('timetable-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
  showToast(`Previewing "${draft.name}"`, 'success');
}

function applySavedChoice(id) {
  const choice = (state.data?.savedChoices?.choices || []).find((item) => item.id === id);
  if (!choice) return;
  writePlannerConfig(choice.config);
  setPlannerOpen(true);
  runPlanner();
  showToast(`Loaded "${choice.name}"`, 'success');
}

function renderDraftsAndChoices() {
  const drafts = (state.data?.drafts?.drafts || []).filter((draft) => draft.visibility === 'public' && (draft.sectionIds || []).length);
  const choices = state.data?.savedChoices?.choices || [];
  const section = $('drafts-section');
  if (!drafts.length && !choices.length) {
    section.classList.add('hidden');
    return;
  }
  section.classList.remove('hidden');

  const draftsList = $('drafts-list');
  draftsList.innerHTML = drafts.map((draft) => {
    const items = resolveItems(draft.sectionIds, draft.customBlocks || []);
    const metrics = computeMetrics(items);
    return `
      <article class="flex flex-col rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <div class="flex items-start justify-between gap-2">
          <h3 class="text-sm font-extrabold">${escapeHtml(draft.name)}</h3>
          <span class="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">${metrics.totalUnits}u</span>
        </div>
        <p class="mt-1 text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(draft.description || '')}</p>
        <p class="mt-1.5 text-[10px] font-semibold text-slate-400">${metrics.weeklyHours}h/wk · longest ${metrics.longestDayHours} · gaps ${metrics.totalGapHours}h</p>
        <button type="button" data-draft-id="${escapeHtml(draft.id)}" class="draft-preview mt-2.5 w-full rounded-xl bg-upmaroon-700 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-upmaroon-800">Preview draft</button>
      </article>
    `;
  }).join('');

  draftsList.querySelectorAll('[data-draft-id]').forEach((button) => {
    button.addEventListener('click', () => previewDraft(button.dataset.draftId));
  });

  const choicesList = $('choices-list');
  choicesList.innerHTML = choices.map((choice) => `
    <button type="button" data-choice-id="${escapeHtml(choice.id)}" class="choice-apply rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-left text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700" title="${escapeHtml(choice.description || '')}">
      ${escapeHtml(choice.name)}
    </button>
  `).join('');

  choicesList.querySelectorAll('[data-choice-id]').forEach((button) => {
    button.addEventListener('click', () => applySavedChoice(button.dataset.choiceId));
  });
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

function renderDayHeaders() {
  const container = $('viewer-day-headers');
  container.innerHTML = '';
  const time = document.createElement('div');
  time.className = 'py-2 px-1 text-center font-mono text-[9px] text-slate-400';
  time.textContent = 'TIME';
  container.appendChild(time);
  for (const day of DAYS) {
    const cell = document.createElement('div');
    cell.className = 'viewer-day-header border-l border-slate-200 py-2 text-center dark:border-slate-800';
    cell.textContent = DAY_NAMES[day].toUpperCase();
    container.appendChild(cell);
  }
}

function renderGrid() {
  const grid = $('viewer-grid');
  grid.innerHTML = '';
  const rowHeight = getRowHeight();
  const isMobile = window.matchMedia('(max-width: 639px)').matches;
  const rowCount = (GRID_END - GRID_START) / SLOT_MINS;
  const totalHeight = rowCount * rowHeight;
  const { conflictingUids } = detectConflicts(state.items);

  const timeColumn = document.createElement('div');
  timeColumn.className = 'viewer-time';
  timeColumn.style.height = `${totalHeight}px`;
  for (let i = 0; i < rowCount; i++) {
    const mins = GRID_START + i * SLOT_MINS;
    const cell = document.createElement('div');
    cell.className = `viewer-time-label${mins % 60 === 0 ? ' hour' : ''}`;
    cell.style.height = `${rowHeight}px`;
    cell.textContent = mins % 60 === 0 ? (isMobile ? minsToHourShort(mins) : minsToTime(mins)) : '';
    timeColumn.appendChild(cell);
  }
  grid.appendChild(timeColumn);

  for (const day of DAYS) {
    const column = document.createElement('div');
    column.className = 'viewer-day';
    column.style.height = `${totalHeight}px`;

    for (let i = 0; i < rowCount; i++) {
      const mins = GRID_START + i * SLOT_MINS;
      const slot = document.createElement('div');
      slot.className = `viewer-slot${mins % 60 === 0 ? ' hour' : ''}`;
      slot.style.height = `${rowHeight}px`;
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
      const top = ((event.start - GRID_START) / SLOT_MINS) * rowHeight;
      const height = Math.max(((event.end - event.start) / SLOT_MINS) * rowHeight - 2, 18);
      const widthPercent = 100 / concurrent;
      const leftPercent = columnIndex * widthPercent;
      const style = COLOR_STYLES[event.color] || COLOR_STYLES.slate;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `viewer-card ${style.bg} ${style.border} ${style.text}${height < 40 ? ' compact' : ''}${conflictingUids.has(event.uid) ? ' viewer-card-conflict' : ''}`;
      card.style.top = `${top + 1}px`;
      card.style.height = `${height}px`;
      card.style.left = `calc(${leftPercent}% + 2px)`;
      card.style.width = `calc(${widthPercent}% - 4px)`;
      card.setAttribute('aria-label', `${event.code} ${event.section}, ${formatDays(event.days)} ${minsToTime(event.start)} to ${minsToTime(event.end)}, ${event.room}`);
      card.innerHTML = `
        <span class="viewer-card-code">${escapeHtml(event.code)} <span>${escapeHtml(event.section)}</span></span>
        <span class="viewer-card-details">${minsToCompact(event.start)}–${minsToCompact(event.end)} · ${escapeHtml(event.room)}</span>
        ${height >= 64 ? `<span class="viewer-card-details">${escapeHtml(event.faculty)}</span>` : ''}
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
    const empty = document.createElement('div');
    empty.className = 'rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400';
    empty.textContent = 'No courses on this schedule yet.';
    container.appendChild(empty);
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
    article.className = 'rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900';
    const sectionRows = [...sectionMap.entries()].map(([section, meetings]) => {
      const first = meetings[0];
      return `
        <li class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span class="font-mono text-[11px] font-bold">${escapeHtml(section)}</span>
          <span class="text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(first.type)}</span>
          ${meetings.map((meeting) => `
            <span class="text-[11px] text-slate-600 dark:text-slate-300">${escapeHtml(formatDays(meeting.days))} · ${minsToCompact(meeting.start)}–${minsToCompact(meeting.end)}</span>
            <span class="text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(meeting.room)}</span>
            <span class="w-full text-[10px] text-slate-500 dark:text-slate-400">${escapeHtml(meeting.faculty)}</span>
          `).join('')}
        </li>
      `;
    }).join('');

    article.innerHTML = `
      <div class="flex items-start gap-2.5">
        <span class="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style="background:${PALETTE[color] || PALETTE.slate}"></span>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h3 class="text-sm font-extrabold">${escapeHtml(code)}</h3>
            <span class="text-[11px] font-semibold text-slate-500 dark:text-slate-400">${course?.units ?? items[0]?.units ?? 0} units</span>
          </div>
          <p class="text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(course?.title || items[0]?.title || '')}</p>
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
  } else if (state.active === 'draft') {
    message = `Viewing Smon's draft: ${state.activeDraftName || 'draft'}.`;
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

function renderAll() {
  renderStats();
  renderDayHeaders();
  renderGrid();
  renderCourseList();
  renderPreviewBanner();
  renderUpdatedAt();
  updateShareLinks();
}

function showPublished() {
  state.active = 'published';
  state.activeDraftName = '';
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
  state.activeDraftName = '';
  state.selection = {
    sectionIds: shared.sectionIds || [],
    customBlocks: shared.customBlocks || [],
    sections: shared.sections || [],
  };
  state.items = resolveItems(state.selection.sectionIds, state.selection.customBlocks, state.selection.sections);
  renderAll();
}

function showToast(message, type = 'info') {
  const container = $('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  const tone = type === 'success'
    ? 'bg-upforest-600 text-white'
    : type === 'error'
      ? 'bg-rose-600 text-white'
      : 'bg-slate-900 text-white dark:bg-slate-800 dark:border dark:border-slate-700';
  toast.className = `${tone} px-3.5 py-2 rounded-xl text-xs font-semibold shadow-lg transition-all duration-200`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3200);
}

async function copyShareLink() {
  try {
    const hash = await encodeShare(state.selection);
    const url = new URL('./', location.href);
    url.hash = hash;
    await navigator.clipboard.writeText(url.href);
    showToast('Share link copied', 'success');
  } catch (err) {
    showToast(`Could not copy link: ${err.message}`, 'error');
  }
}

function icsEscape(value) {
  return String(value ?? '').replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\n/g, '\\n');
}

function downloadICS() {
  if (!state.items.length) {
    showToast('Nothing to export yet.', 'error');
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
  link.download = 'My_2nd_Sem_Schedule.ics';
  link.click();
  URL.revokeObjectURL(url);
  showToast('Exported .ics calendar file', 'success');
}

function downloadPNG() {
  if (!state.items.length) {
    showToast('Nothing to export yet.', 'error');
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
  ctx.fillStyle = '#7b1113';
  ctx.fillRect(0, 0, width, 58);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px Inter, sans-serif';
  ctx.fillText('My 2nd Sem Schedule — 2nd Sem AY 2026–2027', 24, 36);

  const marginLeft = 78;
  const marginTop = 94;
  const gridWidth = width - marginLeft - 24;
  const gridHeight = height - marginTop - 24;
  const columnWidth = gridWidth / 6;
  const totalMins = GRID_END - GRID_START;

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(marginLeft, 64, gridWidth, 30);
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 12px Inter, sans-serif';
  DAYS.forEach((day, index) => {
    ctx.fillText(DAY_NAMES[day].toUpperCase(), marginLeft + index * columnWidth + columnWidth / 2 - 14, 83);
  });

  ctx.font = '11px monospace';
  for (let mins = GRID_START; mins <= GRID_END; mins += SLOT_MINS) {
    const y = marginTop + ((mins - GRID_START) / totalMins) * gridHeight;
    ctx.strokeStyle = mins % 60 === 0 ? '#cbd5e1' : '#f1f5f9';
    ctx.beginPath();
    ctx.moveTo(marginLeft, y);
    ctx.lineTo(marginLeft + gridWidth, y);
    ctx.stroke();
    if (mins % 60 === 0 && mins < GRID_END) {
      ctx.fillStyle = '#475569';
      ctx.fillText(minsToTime(mins), 12, y + 13);
    }
  }

  DAYS.forEach((_, index) => {
    const x = marginLeft + index * columnWidth;
    ctx.strokeStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x, marginTop + gridHeight);
    ctx.stroke();
  });

  for (const item of state.items) {
    for (const day of item.days) {
      const index = DAYS.indexOf(day);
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
  link.download = 'My_2nd_Sem_Schedule.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
  showToast('Downloaded PNG timetable', 'success');
}

let sheetOpen = false;
let lastFocused = null;

function openSheet(item) {
  lastFocused = document.activeElement;
  $('sheet-title').textContent = `${item.code} ${item.section}`;
  $('sheet-subtitle').textContent = item.title || '';
  $('sheet-body').innerHTML = `
    <dl class="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
      <div><dt class="font-semibold text-slate-500 dark:text-slate-400">Type</dt><dd class="mt-0.5 font-medium">${escapeHtml(item.type)}</dd></div>
      <div><dt class="font-semibold text-slate-500 dark:text-slate-400">Units</dt><dd class="mt-0.5 font-medium">${item.units}</dd></div>
      <div><dt class="font-semibold text-slate-500 dark:text-slate-400">Days</dt><dd class="mt-0.5 font-medium">${escapeHtml(formatDays(item.days))}</dd></div>
      <div><dt class="font-semibold text-slate-500 dark:text-slate-400">Time</dt><dd class="mt-0.5 font-medium">${minsToTime(item.start)} – ${minsToTime(item.end)}</dd></div>
      <div><dt class="font-semibold text-slate-500 dark:text-slate-400">Room</dt><dd class="mt-0.5 font-medium">${escapeHtml(item.room)}</dd></div>
      <div class="col-span-2"><dt class="font-semibold text-slate-500 dark:text-slate-400">Faculty</dt><dd class="mt-0.5 font-medium">${escapeHtml(item.faculty)}</dd></div>
    </dl>
    ${item.topic ? `<p class="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">${escapeHtml(item.topic)}</p>` : ''}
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

async function init() {
  try {
    state.data = await loadSiteData();
  } catch (err) {
    $('viewer-subtitle').textContent = `Could not load the schedule data: ${err.message}`;
    return;
  }
  state.colorByCode = new Map((state.data.courses || []).map((course) => [course.code, course.color]));

  initTheme();
  renderPlannerCourses();
  let savedConfig = null;
  try { savedConfig = JSON.parse(localStorage.getItem(PLANNER_STORAGE) || 'null'); } catch {}
  writePlannerConfig(savedConfig && Array.isArray(savedConfig.checkedCodes) ? savedConfig : defaultPlannerConfig());
  renderDraftsAndChoices();

  const shared = await decodeShare(location.hash);
  if (shared) {
    showShared(shared);
  } else {
    showPublished();
  }

  $('copy-share').addEventListener('click', copyShareLink);
  $('download-png').addEventListener('click', downloadPNG);
  $('download-ics').addEventListener('click', downloadICS);
  $('back-to-published').addEventListener('click', showPublished);
  $('theme-toggle').addEventListener('click', toggleTheme);
  $('planner-toggle').addEventListener('click', () => setPlannerOpen($('planner-panel').classList.contains('hidden')));
  $('planner-run').addEventListener('click', runPlanner);
  $('planner-reset').addEventListener('click', resetPlanner);
  $('planner-prev').addEventListener('click', () => previewPlannerSolution(state.plannerIndex - 1));
  $('planner-next').addEventListener('click', () => previewPlannerSolution(state.plannerIndex + 1));
  $('planner-apply').addEventListener('click', () => {
    previewPlannerSolution(state.plannerIndex);
    setPlannerOpen(false);
    $('timetable-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast('Combination applied', 'success');
  });
  $('planner-panel').addEventListener('change', () => {
    persistPlannerConfig();
    state.plannerConfig = readPlannerConfig();
    renderPlannerSummary();
  });
  $('sheet-close').addEventListener('click', closeSheet);
  $('sheet-backdrop').addEventListener('click', closeSheet);
  $('owner-signin').addEventListener('click', (event) => {
    event.preventDefault();
    showToast('Owner sign-in will be enabled after Firebase setup.', 'info');
  });
  document.addEventListener('keydown', (event) => {
    if (!sheetOpen) return;
    if (event.key === 'Escape') closeSheet();
    trapFocus(event);
  });
  window.addEventListener('resize', debounce(renderGrid, 150));
  window.addEventListener('hashchange', async () => {
    const shared = await decodeShare(location.hash);
    if (shared) showShared(shared);
    else showPublished();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
