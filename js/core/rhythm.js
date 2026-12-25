import { DAYS, DAY_NAMES, GRID_START, GRID_END, SLOT_MINS } from './grid-model.js';

const SLOT_COUNT = Math.ceil((GRID_END - GRID_START) / SLOT_MINS);
const DENSE_DAY_MINS = 180;
const HOURS = [];
for (let mins = GRID_START; mins < GRID_END; mins += 60) HOURS.push(mins);

function hoursLabel(mins) {
  if (!mins) return '—';
  const hours = mins / 60;
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`;
}

function clockLabel(mins) {
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

function hourTick(mins) {
  const h = Math.floor(mins / 60);
  const suffix = h >= 12 ? 'p' : 'a';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${suffix}`;
}

function cellTone(mins) {
  if (mins <= 0) return 'bg-planner-pastel/35 dark:bg-planner-lilac/10';
  if (mins <= SLOT_MINS) return 'bg-planner-lilac/70 dark:bg-planner-lilac/50';
  return 'bg-planner-deep dark:bg-planner-muted';
}

export function buildHeatmap(items = []) {
  const grid = DAYS.map(() => new Array(SLOT_COUNT).fill(0));
  const dayIndex = new Map(DAYS.map((day, index) => [day, index]));

  for (const item of Array.isArray(items) ? items : []) {
    if (!item || !Array.isArray(item.days) || !Number.isFinite(item.start) || !Number.isFinite(item.end)) continue;
    const start = Math.max(item.start, GRID_START);
    const end = Math.min(item.end, GRID_END);
    if (end <= start) continue;
    for (const day of item.days) {
      const row = dayIndex.get(day);
      if (row == null) continue;
      for (let slot = 0; slot < SLOT_COUNT; slot++) {
        const slotStart = GRID_START + slot * SLOT_MINS;
        const slotEnd = Math.min(slotStart + SLOT_MINS, GRID_END);
        const overlap = Math.min(end, slotEnd) - Math.max(start, slotStart);
        if (overlap > 0) grid[row][slot] += overlap;
      }
    }
  }

  const rowTotals = grid.map((row) => row.reduce((sum, mins) => sum + mins, 0));
  const colTotals = Array.from({ length: SLOT_COUNT }, (_, slot) => (
    grid.reduce((sum, row) => sum + row[slot], 0)
  ));
  const hourTotals = HOURS.map(() => 0);
  colTotals.forEach((mins, slot) => {
    const hourIndex = Math.min(HOURS.length - 1, Math.floor((slot * SLOT_MINS) / 60));
    hourTotals[hourIndex] += mins;
  });

  const occupiedSlots = grid.reduce((count, row) => count + row.filter((mins) => mins > 0).length, 0);
  const totalSlots = DAYS.length * SLOT_COUNT;
  const concentration = totalSlots ? occupiedSlots / totalSlots : 0;
  const totalMins = rowTotals.reduce((sum, mins) => sum + mins, 0);

  let busiestStretch = null;
  for (let d = 0; d < DAYS.length; d++) {
    let runStart = -1;
    let runMins = 0;
    for (let slot = 0; slot <= SLOT_COUNT; slot++) {
      const mins = slot < SLOT_COUNT ? grid[d][slot] : 0;
      if (mins > 0) {
        if (runStart < 0) runStart = slot;
        runMins += mins;
      } else if (runStart >= 0) {
        const start = GRID_START + runStart * SLOT_MINS;
        if (!busiestStretch || runMins > busiestStretch.minutes) {
          busiestStretch = {
            day: DAYS[d],
            dayName: DAY_NAMES[DAYS[d]],
            start,
            end: start + runMins,
            minutes: runMins,
          };
        }
        runStart = -1;
        runMins = 0;
      }
    }
  }

  const denseDays = rowTotals.filter((mins) => mins >= DENSE_DAY_MINS).length;
  const freeishDays = rowTotals.length - denseDays;
  const verdict = totalMins === 0
    ? 'Nothing scheduled yet — add courses to see the shape of your week.'
    : `${denseDays} dense day${denseDays === 1 ? '' : 's'} + ${freeishDays} free-ish day${freeishDays === 1 ? '' : 's'} · ${Math.round(concentration * 100)}% of half-hour slots occupied`;

  return {
    grid,
    rowTotals,
    colTotals,
    hourTotals,
    hours: HOURS,
    concentration,
    busiestStretch,
    verdict,
    slotCount: SLOT_COUNT,
    totalSlots,
  };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

export function renderHeatmap(heatmap, options = {}) {
  const idPrefix = options.idPrefix || 'rhythm';
  const verdictId = `${idPrefix}-verdict`;
  const maxHour = Math.max(1, ...heatmap.hourTotals);
  const hourBars = heatmap.hourTotals.map((mins, index) => {
    const height = Math.max(2, Math.round((mins / maxHour) * 28));
    const label = `${clockLabel(heatmap.hours[index])} hour: ${mins} class minutes`;
    return `<span class="inline-block w-2.5 rounded-t bg-planner-lilac dark:bg-planner-lilac/70" style="height:${height}px" title="${escapeHtml(label)}" aria-hidden="true"></span>`;
  }).join('');

  const headCells = Array.from({ length: heatmap.slotCount }, (_, slot) => {
    const mins = GRID_START + slot * SLOT_MINS;
    const visible = slot % 2 === 0 ? hourTick(mins) : '';
    return `<th scope="col" class="px-0.5 pb-1 text-center font-mono text-[10px] font-normal text-planner-ink/60 dark:text-planner-ink-soft" aria-label="${escapeHtml(clockLabel(mins))}">${visible}</th>`;
  }).join('');

  const rows = DAYS.map((day, dayIndex) => {
    const cells = heatmap.grid[dayIndex].map((mins, slot) => {
      const start = GRID_START + slot * SLOT_MINS;
      const end = Math.min(start + SLOT_MINS, GRID_END);
      const label = `${DAY_NAMES[day]} ${clockLabel(start)}–${clockLabel(end)}: ${mins} class minute${mins === 1 ? '' : 's'}`;
      return `<td class="p-[1.5px]"><span class="block h-3.5 w-3.5 rounded-[3px] border border-planner-pastel/50 dark:border-planner-lilac/15 ${cellTone(mins)}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}"></span></td>`;
    }).join('');
    const total = heatmap.rowTotals[dayIndex];
    return `<tr>
      <th scope="row" class="pr-1.5 text-left text-2xs font-bold text-planner-ink dark:text-planner-paper">${DAY_NAMES[day]}</th>
      ${cells}
      <td class="pl-2 text-right font-mono text-2xs font-semibold ${total ? 'text-planner-deep dark:text-planner-pastel' : 'text-planner-ink/40 dark:text-planner-ink-soft'}">${hoursLabel(total)}</td>
    </tr>`;
  }).join('');

  const busiest = heatmap.busiestStretch
    ? `<span class="font-semibold text-planner-deep dark:text-planner-pastel">Busiest stretch:</span> ${escapeHtml(heatmap.busiestStretch.dayName)} ${escapeHtml(clockLabel(heatmap.busiestStretch.start))}–${escapeHtml(clockLabel(heatmap.busiestStretch.end))} (${hoursLabel(heatmap.busiestStretch.minutes)})`
    : '<span class="text-planner-ink/60 dark:text-planner-ink-soft">No class blocks yet.</span>';

  return `
    <p id="${verdictId}" class="text-xs font-semibold text-planner-ink dark:text-planner-paper">${escapeHtml(heatmap.verdict)}</p>
    <div class="mt-2 flex items-center gap-2" aria-hidden="true">
      <span class="text-[10px] font-semibold uppercase tracking-wider text-planner-muted dark:text-planner-ink-soft">Hour load</span>
      <span class="flex h-8 items-end gap-0.5">${hourBars}</span>
    </div>
    <div class="mt-2 overflow-x-auto pb-1">
      <table class="rhythm-table w-max border-separate border-spacing-0 text-left" aria-describedby="${verdictId}">
        <caption class="sr-only">Weekly rhythm heatmap: class minutes per half-hour slot, Monday to Saturday, ${clockLabel(GRID_START)} to ${clockLabel(GRID_END)}. Darker cells mean more class time.</caption>
        <thead><tr><th scope="col" class="pr-1.5 pb-1 text-left text-2xs font-bold text-planner-muted dark:text-planner-ink-soft">Day</th>${headCells}<th scope="col" class="pb-1 pl-2 text-right text-2xs font-bold text-planner-muted dark:text-planner-ink-soft">Total</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <p class="mt-1.5 text-2xs text-planner-ink/65 dark:text-planner-ink-soft">${busiest}</p>
  `;
}
