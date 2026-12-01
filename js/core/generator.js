export const DAYS = ['M', 'T', 'W', 'Th', 'F', 'S'];

const DAY_ALIASES = new Set(DAYS);
const LUNCH_START = 12 * 60;
const LUNCH_END = 13 * 60;
const DEFAULT_WEIGHTS = { gap: 1, maxDay: 1, days: 0.5, startEnd: 0.3, room: 0.5 };

export function matchesDayFilter(days, filterVal) {
  if (!filterVal || filterVal === 'ALL' || filterVal === 'ANY') return true;
  if (filterVal === 'TTH') return days.length > 0 && days.every((day) => day === 'T' || day === 'Th');
  if (filterVal === 'WF') return days.length > 0 && days.every((day) => day === 'W' || day === 'F');
  if (filterVal === 'NO_FRI') return !days.includes('F');
  if (filterVal === 'M') return days.includes('M');
  return true;
}

export function blocksOverlap(listA, listB) {
  for (const a of listA) {
    for (const b of listB) {
      if (a.start < b.end && b.start < a.end && a.days.some((day) => b.days.includes(day))) {
        return true;
      }
    }
  }
  return false;
}

function asNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function asTokenList(value) {
  const raw = Array.isArray(value) ? value : String(value || '').split(',');
  return raw.map((token) => String(token).trim().toLowerCase()).filter(Boolean);
}

function roomMatches(room, tokens) {
  if (!tokens.length) return false;
  const haystack = String(room || '').toLowerCase();
  return tokens.some((token) => haystack.includes(token));
}

function sectionUnits(section) {
  const units = Number(section.units);
  return Number.isFinite(units) ? units : 0;
}

// A course's units are counted once even when its bundle has a lecture + lab row
// (AMIS repeats the course units on both rows).
function totalCourseUnits(sections) {
  const seen = new Set();
  let total = 0;
  for (const section of sections) {
    const key = section.courseCode || section.code || section.id;
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    total += sectionUnits(section);
  }
  return total;
}

export function evaluateSchedule(sections, config = {}) {
  let gapMins = 0;
  let longestGapMins = 0;
  let maxDayMins = 0;
  let earliestStart = 24 * 60;
  let latestEnd = 0;
  let daysUsed = 0;
  const busyDays = new Set();
  const totalUnits = totalCourseUnits(sections);

  for (const day of DAYS) {
    const dayBlocks = sections.filter((section) => section.days.includes(day)).sort((a, b) => a.start - b.start);
    if (dayBlocks.length === 0) continue;
    daysUsed += 1;
    busyDays.add(day);

    let daySum = 0;
    for (const block of dayBlocks) {
      daySum += block.end - block.start;
      if (block.start < earliestStart) earliestStart = block.start;
      if (block.end > latestEnd) latestEnd = block.end;
    }
    if (daySum > maxDayMins) maxDayMins = daySum;

    let dayGap = 0;
    for (let i = 1; i < dayBlocks.length; i += 1) {
      const gap = dayBlocks[i].start - dayBlocks[i - 1].end;
      if (gap > 0) dayGap += gap;
    }
    gapMins += dayGap;
    if (dayGap > longestGapMins) longestGapMins = dayGap;
  }

  const preferredRooms = asTokenList(config.preferRooms);
  let roomMisses = 0;
  if (preferredRooms.length) {
    for (const section of sections) {
      if (!roomMatches(section.room, preferredRooms)) roomMisses += 1;
    }
  }

  return {
    gapMins,
    longestGapMins,
    maxDayMins,
    earliestStart,
    latestEnd,
    daysUsed,
    busyDays: [...busyDays],
    totalUnits,
    roomMisses,
  };
}

function bundlesForCourse(course) {
  const lectures = course.sections.filter((section) => section.type === 'LEC');
  const labs = course.sections.filter((section) => section.type === 'LAB');
  if (labs.length === 0) return { bundles: lectures.map((lecture) => [lecture]), orphanLabs: [] };

  const bundles = [];
  const orphanLabs = [];
  for (const lab of labs) {
    const parent = lectures.find((lecture) => lecture.section === lab.parent);
    if (parent) bundles.push([parent, lab]);
    else orphanLabs.push(lab);
  }
  return { bundles, orphanLabs };
}

function applyLock(bundles, lockVal) {
  if (!lockVal || lockVal === 'ANY') return bundles;
  if (lockVal.startsWith('SEC:')) {
    const targetId = lockVal.slice(4);
    return bundles.filter((bundle) => bundle.some((section) => section.id === targetId));
  }
  if (lockVal.startsWith('LEC:')) {
    const targetLecture = lockVal.slice(4);
    return bundles.filter((bundle) => bundle[0] && bundle[0].section === targetLecture);
  }
  if (lockVal.startsWith('PAIR:')) {
    const [, targetLabId] = lockVal.slice(5).split('|');
    return bundles.filter((bundle) => bundle[1] && bundle[1].id === targetLabId);
  }
  return bundles;
}

function overlapsLunch(section) {
  return section.start < LUNCH_END && section.end > LUNCH_START;
}

function applyGlobalFilters(bundle, code, config) {
  if (config.no7am && bundle.some((section) => section.start < 8 * 60)) return false;
  if (config.no4to7pm && bundle.some((section) => section.start < 19 * 60 && section.end > 16 * 60)) return false;
  if (config.earlyFriday && bundle.some((section) => section.days.includes('F') && section.end > 16 * 60)) return false;

  const earliestStart = asNumber(config.earliestStart);
  if (earliestStart !== null && bundle.some((section) => section.start < earliestStart)) return false;
  const latestEnd = asNumber(config.latestEnd);
  if (latestEnd !== null && bundle.some((section) => section.end > latestEnd)) return false;
  if (config.lunchBlock && bundle.some(overlapsLunch)) return false;

  const excludedRooms = asTokenList(config.excludeRooms);
  if (excludedRooms.length && bundle.some((section) => roomMatches(section.room, excludedRooms))) return false;

  if (code === 'SAS 1') {
    if (config.sasProf === 'PREFERRED' && bundle.some((section) => !section.preferred)) return false;
    if (config.sasProf && config.sasProf !== 'ALL' && config.sasProf !== 'PREFERRED'
      && bundle.some((section) => section.faculty !== config.sasProf)) return false;
  }
  if (config.fixedBlocks && config.fixedBlocks.length && blocksOverlap(bundle, config.fixedBlocks)) return false;
  return true;
}

function scheduleViolation(metrics, config, final = false) {
  const minUnits = asNumber(config.minUnits);
  if (final && minUnits !== null && metrics.totalUnits < minUnits) {
    return `needs at least ${minUnits} units`;
  }
  const maxUnits = asNumber(config.maxUnits);
  if (maxUnits !== null && metrics.totalUnits > maxUnits) {
    return `exceeds ${maxUnits} units`;
  }
  const maxClassDays = asNumber(config.maxClassDays);
  if (maxClassDays !== null && metrics.daysUsed > maxClassDays) {
    return `uses ${metrics.daysUsed} class days`;
  }
  if (config.freeDay && config.freeDay !== 'ANY' && (metrics.busyDays || []).includes(config.freeDay)) {
    return `has ${config.freeDay} classes`;
  }
  const maxSpan = asNumber(config.maxDailySpanMins);
  if (maxSpan !== null && metrics.maxDayMins > maxSpan) {
    return `has a day longer than ${(maxSpan / 60).toFixed(0)}h`;
  }
  return null;
}

export function buildCoursePools(courses, config) {
  const errors = [];
  const warnings = [];
  const diagnostics = [];
  const pools = [];
  const checkedCodes = config.checkedCodes || [];

  for (const code of checkedCodes) {
    const course = courses.find((entry) => entry.code === code);
    if (!course) {
      errors.push(`Unknown course ${code}.`);
      continue;
    }

    const { bundles: rawBundles, orphanLabs } = bundlesForCourse(course);
    const dayFilter = config.dayFilters?.[code] || 'ANY';
    const lock = config.locks?.[code] || 'ANY';

    const afterDay = dayFilter === 'ANY'
      ? rawBundles
      : rawBundles.filter((bundle) => bundle.every((section) => matchesDayFilter(section.days, dayFilter)));
    const afterLock = applyLock(afterDay, lock);
    const bundles = afterLock.filter((bundle) => applyGlobalFilters(bundle, code, config));

    if (orphanLabs.length) {
      warnings.push(`${code}: ${orphanLabs.length} lab section(s) have no matching lecture parent.`);
    }
    if (bundles.length === 0) {
      const detail = [];
      if (rawBundles.length === 0) detail.push('no lecture/lab bundles');
      if (rawBundles.length && afterDay.length === 0) detail.push(`day filter ${dayFilter}`);
      if (afterDay.length && afterLock.length === 0) detail.push(`section lock ${lock}`);
      if (afterLock.length && bundles.length === 0) detail.push('global time/room filters');
      errors.push(`No valid sections match the constraints for ${code}${detail.length ? ` (${detail.join(', ')})` : ''}.`);
    }

    diagnostics.push({
      code,
      total: rawBundles.length,
      afterDay: afterDay.length,
      afterLock: afterLock.length,
      afterGlobal: bundles.length,
      dayFilter,
      lock,
      orphanLabs: orphanLabs.map((lab) => lab.section),
    });
    pools.push(bundles);
  }

  return { pools, errors, warnings, diagnostics };
}

function resolvedWeights(config = {}) {
  const weights = config.weights || {};
  return {
    gap: asNumber(weights.gap) ?? DEFAULT_WEIGHTS.gap,
    maxDay: asNumber(weights.maxDay) ?? DEFAULT_WEIGHTS.maxDay,
    days: asNumber(weights.days) ?? DEFAULT_WEIGHTS.days,
    startEnd: asNumber(weights.startEnd) ?? DEFAULT_WEIGHTS.startEnd,
    room: asNumber(weights.room) ?? DEFAULT_WEIGHTS.room,
  };
}

export function scoreSolution(metrics, config = {}) {
  const weights = resolvedWeights(config);
  const startPenalty = Math.max(0, metrics.earliestStart - 7 * 60) / 60;
  const endPenalty = Math.max(0, metrics.latestEnd - 16 * 60) / 60;
  return (metrics.gapMins / 60) * weights.gap
    + (metrics.maxDayMins / 60) * weights.maxDay
    + metrics.daysUsed * weights.days
    + (startPenalty + endPenalty) * weights.startEnd
    + (metrics.roomMisses || 0) * weights.room;
}

function stableKey(solution) {
  return solution.sections.map((section) => section.id).sort().join('|');
}

export function compareSolutions(a, b, sortBy = 'min-max-day', config = {}) {
  const ma = a.metrics;
  const mb = b.metrics;
  let result = 0;
  if (sortBy === 'min-gaps') result = ma.gapMins - mb.gapMins || ma.maxDayMins - mb.maxDayMins;
  else if (sortBy === 'min-max-day') result = ma.maxDayMins - mb.maxDayMins || ma.gapMins - mb.gapMins;
  else if (sortBy === 'late-start') result = mb.earliestStart - ma.earliestStart || ma.gapMins - mb.gapMins;
  else if (sortBy === 'early-end') result = ma.latestEnd - mb.latestEnd || ma.gapMins - mb.gapMins;
  else if (sortBy === 'balanced') result = (ma.gapMins * 1.2 + ma.maxDayMins) - (mb.gapMins * 1.2 + mb.maxDayMins);
  else result = scoreSolution(ma, config) - scoreSolution(mb, config);
  if (result !== 0) return result;
  return stableKey(a).localeCompare(stableKey(b));
}

function dominates(a, b) {
  const ma = a.metrics;
  const mb = b.metrics;
  const betterOrEqual = ma.gapMins <= mb.gapMins && ma.maxDayMins <= mb.maxDayMins && ma.daysUsed <= mb.daysUsed;
  const strictlyBetter = ma.gapMins < mb.gapMins || ma.maxDayMins < mb.maxDayMins || ma.daysUsed < mb.daysUsed;
  return betterOrEqual && strictlyBetter;
}

export function paretoFrontier(solutions) {
  const frontier = [];
  for (const candidate of solutions) {
    if (solutions.some((other) => other !== candidate && dominates(other, candidate))) continue;
    frontier.push(candidate);
  }
  return frontier;
}

export function sortSolutions(solutions, sortBy = 'min-max-day', config = {}) {
  const pool = sortBy === 'pareto' ? paretoFrontier(solutions) : solutions;
  return [...pool].sort((a, b) => compareSolutions(a, b, sortBy, config));
}

function createTopK(max, compare) {
  const heap = [];

  function swap(i, j) {
    const tmp = heap[i];
    heap[i] = heap[j];
    heap[j] = tmp;
  }
  function siftUp(index) {
    let i = index;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (compare(heap[i], heap[parent]) < 0) {
        swap(i, parent);
        i = parent;
      } else break;
    }
  }
  function siftDown(index) {
    let i = index;
    for (;;) {
      const left = i * 2 + 1;
      const right = left + 1;
      let worst = i;
      if (left < heap.length && compare(heap[left], heap[worst]) > 0) worst = left;
      if (right < heap.length && compare(heap[right], heap[worst]) > 0) worst = right;
      if (worst === i) break;
      swap(i, worst);
      i = worst;
    }
  }

  return {
    push(solution) {
      if (heap.length < max) {
        heap.push(solution);
        siftUp(heap.length - 1);
        return false;
      }
      if (max > 0 && compare(solution, heap[0]) < 0) {
        heap[0] = solution;
        siftDown(0);
        return true;
      }
      return max > 0;
    },
    values() {
      return [...heap];
    },
    get size() {
      return heap.length;
    },
  };
}

export function generateSchedules(courses, config, { maxSolutions = 2500, maxNodes = 400000 } = {}) {
  if (!config.checkedCodes || config.checkedCodes.length === 0) {
    return { solutions: [], errors: ['Select at least one course to generate schedules.'], warnings: [], diagnostics: [], stats: { nodes: 0, truncated: false } };
  }

  const { pools, errors, warnings, diagnostics } = buildCoursePools(courses, config);
  if (errors.length) {
    return { solutions: [], errors, warnings, diagnostics, stats: { nodes: 0, truncated: false } };
  }

  const collector = createTopK(maxSolutions, (a, b) => compareSolutions(a, b, config.sortBy, config));
  let nodes = 0;
  let truncated = false;
  let capped = false;

  const needsPartialChecks = Boolean(
    asNumber(config.maxUnits) !== null
    || asNumber(config.maxClassDays) !== null
    || (config.freeDay && config.freeDay !== 'ANY')
    || asNumber(config.maxDailySpanMins) !== null
  );

  function backtrack(index, chosenSections) {
    if (truncated) return;
    nodes += 1;
    if (nodes > maxNodes) {
      truncated = true;
      return;
    }

    if (needsPartialChecks) {
      const partial = evaluateSchedule(chosenSections, config);
      if (scheduleViolation(partial, config)) return;
    }

    if (index === pools.length) {
      const metrics = evaluateSchedule(chosenSections, config);
      if (scheduleViolation(metrics, config, true)) return;
      if (collector.push({ sections: chosenSections, metrics })) capped = true;
      return;
    }

    for (const bundle of pools[index]) {
      if (!blocksOverlap(bundle, chosenSections)) {
        backtrack(index + 1, chosenSections.concat(bundle));
      }
    }
  }

  backtrack(0, []);
  const solutions = sortSolutions(collector.values(), config.sortBy, config);
  return {
    solutions,
    errors: [],
    warnings,
    diagnostics,
    stats: { nodes, truncated, capped, kept: solutions.length },
  };
}

export function validateCatalog(courses) {
  const issues = [];
  const seenCourses = new Set();
  const seenSections = new Set();

  for (const course of courses || []) {
    if (!course || !course.code) {
      issues.push({ level: 'error', message: 'Course entry is missing a code.' });
      continue;
    }
    if (seenCourses.has(course.code)) {
      issues.push({ level: 'error', code: course.code, message: `Duplicate course code ${course.code}.` });
    }
    seenCourses.add(course.code);

    const sections = course.sections || [];
    if (!sections.length) {
      issues.push({ level: 'warning', code: course.code, message: `${course.code} has no sections.` });
    }
    for (const section of sections) {
      const label = `${course.code} ${section.section || section.id || '?'}`;
      if (!section.id) {
        issues.push({ level: 'error', code: course.code, message: `${label} is missing a section id.` });
      } else if (seenSections.has(section.id)) {
        issues.push({ level: 'error', code: course.code, message: `Duplicate section id ${section.id}.` });
      } else {
        seenSections.add(section.id);
      }
      if (!Number.isFinite(section.start) || !Number.isFinite(section.end)) {
        issues.push({ level: 'error', code: course.code, message: `${label} has an invalid time.` });
      } else if (section.end <= section.start) {
        issues.push({ level: 'error', code: course.code, message: `${label} ends before it starts.` });
      }
      if (!Array.isArray(section.days) || section.days.length === 0) {
        issues.push({ level: 'error', code: course.code, message: `${label} has no meeting days.` });
      } else if (section.days.some((day) => !DAY_ALIASES.has(day))) {
        issues.push({ level: 'error', code: course.code, message: `${label} has an unknown day code.` });
      }
    }

    const lectures = sections.filter((section) => section.type === 'LEC');
    for (const lab of sections.filter((section) => section.type === 'LAB')) {
      if (!lectures.some((lecture) => lecture.section === lab.parent)) {
        issues.push({ level: 'warning', code: course.code, message: `${course.code} lab ${lab.section} has no lecture parent ${lab.parent || '(none)'}.` });
      }
    }
  }

  return issues;
}

export function describeConfig(config, courses = []) {
  const courseLabel = (code) => courses.find((course) => course.code === code)?.code || code;
  const coursesPart = (config.checkedCodes || []).map((code) => {
    const tags = [];
    const dayFilter = config.dayFilters?.[code];
    const lock = config.locks?.[code];
    if (dayFilter && dayFilter !== 'ANY') tags.push(dayFilter);
    if (lock && lock !== 'ANY') {
      tags.push(lock.replace('LEC:', 'Lec ').replace('SEC:', '').replace('PAIR:', ''));
    }
    if (code === 'SAS 1' && config.sasProf && config.sasProf !== 'ALL') {
      tags.push(config.sasProf === 'PREFERRED' ? 'preferred profs' : config.sasProf.split(',')[0]);
    }
    return tags.length ? `${courseLabel(code)} (${tags.join(', ')})` : courseLabel(code);
  }).join(' · ');

  const flags = [];
  if (config.no7am) flags.push('no 7 AM');
  if (config.no4to7pm) flags.push('no 4–7 PM');
  if (config.earlyFriday) flags.push('Friday by 4 PM');
  if (config.lunchBlock) flags.push('lunch free');
  const minUnits = asNumber(config.minUnits);
  const maxUnits = asNumber(config.maxUnits);
  if (minUnits !== null && maxUnits !== null) flags.push(`${minUnits}–${maxUnits} units`);
  else if (maxUnits !== null) flags.push(`max ${maxUnits} units`);
  else if (minUnits !== null) flags.push(`min ${minUnits} units`);
  if (config.freeDay && config.freeDay !== 'ANY') flags.push(`${config.freeDay} free`);
  if (asNumber(config.maxClassDays) !== null) flags.push(`max ${config.maxClassDays} days`);
  if (asTokenList(config.excludeRooms).length) flags.push(`avoid ${asTokenList(config.excludeRooms).join('/')}`);
  return `${coursesPart || 'No courses'}${flags.length ? ` · ${flags.join(', ')}` : ''}`;
}