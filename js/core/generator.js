import { facultyMatchKey, facultyInitials } from '../normalizer/faculty.js?v=20261224b';
import { DAYS } from './grid-model.js?v=20261224g';

// Re-exported so existing `import { DAYS } from './generator.js'` keeps working;
// grid-model.js is the single source of truth.
export { DAYS };

const DAY_ALIASES = new Set(DAYS);
const LUNCH_START = 12 * 60;
const LUNCH_END = 13 * 60;
const DEFAULT_WEIGHTS = { gap: 1, maxDay: 1, days: 0.5, startEnd: 0.3, room: 0.5, faculty: 0.5 };

export function matchesDayFilter(days, filterVal) {
  if (!filterVal || filterVal === 'ALL' || filterVal === 'ANY') return true;
  if (filterVal === 'TTH') return days.length > 0 && days.every((day) => day === 'T' || day === 'Th');
  if (filterVal === 'WF') return days.length > 0 && days.every((day) => day === 'W' || day === 'F');
  if (filterVal === 'NO_FRI') return !days.includes('F');
  if (filterVal === 'M') return days.includes('M');
  return true;
}

function sectionMeetings(section) {
  if (Array.isArray(section?.meetings) && section.meetings.length) return section.meetings;
  const meetings = [{ days: section?.days || [], start: section?.start, end: section?.end }];
  if (Array.isArray(section?.extraMeetings)) meetings.push(...section.extraMeetings);
  return meetings;
}

export function sectionMatchesDayFilter(section, filterVal) {
  if (!filterVal || filterVal === 'ALL' || filterVal === 'ANY') return true;
  return sectionMeetings(section).every((meeting) => matchesDayFilter(meeting.days || [], filterVal));
}

export function labConflictDays(sections) {
  const labDays = new Map();
  for (const section of sections) {
    if (section.type !== 'LAB') continue;
    for (const meeting of sectionMeetings(section)) {
      for (const day of meeting.days || []) {
        if (!labDays.has(day)) labDays.set(day, []);
        labDays.get(day).push(section);
      }
    }
  }
  return [...labDays.entries()].filter(([, list]) => list.length > 1);
}

function twoLabsOnOneDay(sections) {
  return labConflictDays(sections).length > 0;
}

export function blocksOverlap(listA, listB) {
  for (const a of listA) {
    for (const meetingA of sectionMeetings(a)) {
      for (const b of listB) {
        for (const meetingB of sectionMeetings(b)) {
          if (meetingA.start < meetingB.end && meetingB.start < meetingA.end
            && meetingA.days.some((day) => meetingB.days.includes(day))) {
            return true;
          }
        }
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

function asNameList(value) {
  if (Array.isArray(value)) return value.map((name) => String(name).trim()).filter(Boolean);
  const single = String(value ?? '').trim();
  return single ? [single] : [];
}

function roomMatches(room, tokens) {
  if (!tokens.length) return false;
  const haystack = String(room || '').toLowerCase();
  return tokens.some((token) => haystack.includes(token));
}

function readSlots(section) {
  let max = asNumber(section?.slotsMax);
  let active = asNumber(section?.slotsActive);
  if (max === null || active === null) {
    const match = String(section?.slots ?? '').match(/^\s*(-?\d+)\s*\/\s*(-?\d+)\s*$/);
    if (match) {
      active = asNumber(match[1]);
      max = asNumber(match[2]);
    }
  }
  return { max, active };
}

export function isFullSection(section) {
  const { max, active } = readSlots(section);
  return max !== null && max > 0 && active !== null && active >= max;
}

function isConsentRestricted(section, course) {
  const consent = String(section?.consent ?? course?.consent ?? 'N').trim().toUpperCase();
  return consent === 'D' || consent === 'I';
}

function capacitySummary(sections) {
  let known = 0;
  let missing = 0;
  let zero = 0;
  let positive = 0;
  let full = 0;
  for (const section of sections || []) {
    const { max, active } = readSlots(section);
    if (max === null || active === null) { missing += 1; continue; }
    known += 1;
    if (active > 0) positive += 1;
    else zero += 1;
    if (max > 0 && active >= max) full += 1;
  }
  return { known, missing, zero, positive, full, stale: known > 0 && positive === 0 };
}

function sectionFacultyNames(section) {
  if (Array.isArray(section?.facultyList) && section.facultyList.length) return section.facultyList;
  if (Array.isArray(section?.faculty)) return section.faculty;
  const text = String(section?.faculty ?? '').trim();
  if (!text || /^tba$/i.test(text)) return [];
  return text.split(' / ').map((name) => name.trim()).filter(Boolean);
}

function facultyMatches(section, tokens) {
  const names = sectionFacultyNames(section);
  if (!names.length) return false;
  const keys = new Set(names.map((name) => facultyMatchKey(name)).filter(Boolean));
  return asNameList(tokens).some((token) => keys.has(facultyMatchKey(token)));
}

function facultyPrefMisses(sections, config) {
  const byCode = new Map();
  for (const section of sections) {
    const code = section.courseCode || section.code;
    if (!byCode.has(code)) byCode.set(code, []);
    byCode.get(code).push(section);
  }
  let misses = 0;
  for (const [code, courseSections] of byCode) {
    const prefer = asNameList(config?.facultyRules?.[code]?.prefer);
    if (!prefer.length) continue;
    const withFaculty = courseSections.filter((section) => sectionFacultyNames(section).length);
    if (withFaculty.length && !withFaculty.some((section) => facultyMatches(section, prefer))) misses += 1;
  }
  return misses;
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
  let fridayStart = 0;
  let fridayEnd = 0;
  let fridayMins = 0;
  const busyDays = new Set();
  const totalUnits = totalCourseUnits(sections);
  const blocks = sections.flatMap((section) => sectionMeetings(section).map((meeting) => ({
    days: meeting.days || [],
    start: meeting.start,
    end: meeting.end,
  })));

  for (const day of DAYS) {
    const dayBlocks = blocks.filter((block) => block.days.includes(day)).sort((a, b) => a.start - b.start);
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
    if (day === 'F') {
      fridayStart = dayBlocks[0].start;
      fridayEnd = dayBlocks.reduce((max, block) => Math.max(max, block.end), 0);
      fridayMins = daySum;
    }

    let dayGap = 0;
    for (let i = 1; i < dayBlocks.length; i += 1) {
      const gap = dayBlocks[i].start - dayBlocks[i - 1].end;
      if (gap > 0) dayGap += gap;
    }
    gapMins += dayGap;
    if (dayGap > longestGapMins) longestGapMins = dayGap;
  }

  const wantCodes = Array.isArray(config.wantCodes) ? config.wantCodes : [];
  let wantMisses = 0;
  if (wantCodes.length) {
    const present = new Set(sections.map((section) => section.courseCode || section.code));
    wantMisses = wantCodes.filter((code) => !present.has(code)).length;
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
    fridayStart,
    fridayEnd,
    fridaySpan: fridayEnd > fridayStart ? fridayEnd - fridayStart : 0,
    fridayMins,
    totalUnits,
    wantMisses,
    roomMisses,
    // Soft preferences the schedule fails (missing "want" or preferred room).
    softMisses: wantMisses + roomMisses,
    facultyPrefMisses: facultyPrefMisses(sections, config),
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

/**
 * Which global filter rejects this bundle, or null when it passes. The name is
 * surfaced verbatim in diagnostics so a zero-result run can say which rule
 * actually removed the candidates.
 */
function globalFilterRejection(bundle, code, config) {
  const meetings = bundle.flatMap((section) => sectionMeetings(section));
  if (config.no7am && meetings.some((meeting) => meeting.start < 8 * 60)) return 'no7am';
  if (config.no4to7pm && meetings.some((meeting) => meeting.start < 19 * 60 && meeting.end > 16 * 60)) return 'no4to7pm';

  const earliestStart = asNumber(config.earliestStart);
  if (earliestStart !== null && meetings.some((meeting) => meeting.start < earliestStart)) return 'earliestStart';
  const latestEnd = asNumber(config.latestEnd);
  if (latestEnd !== null && meetings.some((meeting) => meeting.end > latestEnd)) return 'latestEnd';
  if (config.lunchBlock && meetings.some(overlapsLunch)) return 'lunchBlock';

  const excludedRooms = asTokenList(config.excludeRooms);
  if (excludedRooms.length && bundle.some((section) => roomMatches(section.room, excludedRooms))) return 'excludeRooms';

  const rules = config.facultyRules?.[code];
  if (rules) {
    const exclude = asNameList(rules.exclude);
    if (exclude.length && bundle.some((section) => facultyMatches(section, exclude))) return 'facultyExclude';
    const preferOnly = asNameList(rules.prefer);
    if (rules.preferOnly && preferOnly.length && bundle.some((section) => !facultyMatches(section, preferOnly))) return 'facultyPrefer';
  }

  if (code === 'SAS 1') {
    if (config.sasProf === 'PREFERRED' && bundle.some((section) => !section.preferred)) return 'sasProf';
    if (config.sasProf && config.sasProf !== 'ALL' && config.sasProf !== 'PREFERRED'
      && bundle.some((section) => !facultyMatches(section, [config.sasProf]))) return 'sasProf';
  }
  if (config.fixedBlocks && config.fixedBlocks.length && blocksOverlap(bundle, config.fixedBlocks)) return 'fixedBlocks';
  return null;
}

function applyGlobalFilters(bundle, code, config) {
  return globalFilterRejection(bundle, code, config) === null;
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
      : rawBundles.filter((bundle) => bundle.every((section) => sectionMatchesDayFilter(section, dayFilter)));
    const afterLock = applyLock(afterDay, lock);
    const afterCapacity = afterLock.filter((bundle) => !bundle.some(isFullSection));
    const afterConsent = afterCapacity.filter((bundle) => config.allowConsent
      || !bundle.some((section) => isConsentRestricted(section, course)));
    // Count which global rule dropped each bundle, for the "why?" panel.
    const droppedBy = {};
    const bundles = afterConsent.filter((bundle) => {
      const reason = globalFilterRejection(bundle, code, config);
      if (reason) {
        droppedBy[reason] = (droppedBy[reason] || 0) + 1;
        return false;
      }
      return true;
    });

    if (orphanLabs.length) {
      warnings.push(`${code}: ${orphanLabs.length} lab section(s) have no matching lecture parent.`);
    }
    if (bundles.length === 0) {
      const detail = [];
      if (rawBundles.length === 0) detail.push('no lecture/lab bundles');
      if (rawBundles.length && afterDay.length === 0) detail.push(`day filter ${dayFilter}`);
      if (afterDay.length && afterLock.length === 0) detail.push(`section lock ${lock}`);
      if (afterLock.length && afterCapacity.length < afterLock.length) detail.push('full sections');
      if (afterCapacity.length && afterConsent.length < afterCapacity.length) detail.push('consent-required sections');
      if (afterConsent.length && bundles.length === 0) detail.push('global time/room/faculty filters');
      errors.push(`No valid sections match the constraints for ${code}${detail.length ? ` (${detail.join(', ')})` : ''}.`);
    }

    diagnostics.push({
      code,
      total: rawBundles.length,
      afterDay: afterDay.length,
      afterLock: afterLock.length,
      afterCapacity: afterCapacity.length,
      afterConsent: afterConsent.length,
      afterGlobal: bundles.length,
      droppedBy,
      dayFilter,
      lock,
      orphanLabs: orphanLabs.map((lab) => lab.section),
    });
    pools.push(bundles);
  }

  const checkedSections = checkedCodes
    .map((code) => courses.find((entry) => entry.code === code))
    .filter(Boolean)
    .flatMap((course) => course.sections || []);
  const capacity = capacitySummary(checkedSections);
  if (capacity.stale) {
    warnings.push('Capacity counts are unavailable for the selected courses (active = 0 everywhere); full sections cannot be detected until fresh AMIS data is imported.');
  }

  return { pools, errors, warnings, diagnostics, capacity };
}

function resolvedWeights(config = {}) {
  const weights = config.weights || {};
  return {
    gap: asNumber(weights.gap) ?? DEFAULT_WEIGHTS.gap,
    maxDay: asNumber(weights.maxDay) ?? DEFAULT_WEIGHTS.maxDay,
    days: asNumber(weights.days) ?? DEFAULT_WEIGHTS.days,
    startEnd: asNumber(weights.startEnd) ?? DEFAULT_WEIGHTS.startEnd,
    room: asNumber(weights.room) ?? DEFAULT_WEIGHTS.room,
    faculty: asNumber(weights.faculty) ?? DEFAULT_WEIGHTS.faculty,
    wantMissPenalty: asNumber(weights.wantMissPenalty) ?? 0.8,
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
    + (metrics.roomMisses || 0) * weights.room
    + (metrics.facultyPrefMisses || 0) * weights.faculty
    + (metrics.wantMisses || 0) * weights.wantMissPenalty;
}

function stableKey(solution) {
  return solution.sections.map((section) => section.id).sort().join('|');
}

export function compareSolutions(a, b, sortBy = 'min-max-day', config = {}) {
  const ma = a.metrics;
  const mb = b.metrics;
  // Schedules failing a soft preference always rank below complete ones.
  const softDiff = (ma.softMisses || 0) - (mb.softMisses || 0);
  if (softDiff !== 0) return softDiff;
  const shortestFriday = Boolean(config.shortestFriday ?? config.earlyFriday);
  let result = 0;
  if (shortestFriday) {
    result = (ma.fridaySpan || 0) - (mb.fridaySpan || 0)
      || (ma.fridayMins || 0) - (mb.fridayMins || 0)
      || (ma.fridayEnd || 0) - (mb.fridayEnd || 0);
  }
  if (result === 0) {
    if (sortBy === 'min-gaps') result = ma.gapMins - mb.gapMins || ma.maxDayMins - mb.maxDayMins;
    else if (sortBy === 'min-max-day') result = ma.maxDayMins - mb.maxDayMins || ma.gapMins - mb.gapMins;
    else if (sortBy === 'late-start') result = mb.earliestStart - ma.earliestStart || ma.gapMins - mb.gapMins;
    else if (sortBy === 'early-end') result = ma.latestEnd - mb.latestEnd || ma.gapMins - mb.gapMins;
    else if (sortBy === 'balanced') result = (ma.gapMins * 1.2 + ma.maxDayMins) - (mb.gapMins * 1.2 + mb.maxDayMins);
    else result = scoreSolution(ma, config) - scoreSolution(mb, config);
  }
  const facultyResult = (ma.facultyPrefMisses || 0) - (mb.facultyPrefMisses || 0);
  if (sortBy !== 'custom' && facultyResult !== 0) return facultyResult;
  if (result !== 0) return result;
  if (facultyResult !== 0) return facultyResult;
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

export function lecSignature(solution) {
  const sections = solution?.sections || [];
  const lectures = sections.filter((section) => section.type === 'LEC');
  const chosen = lectures.length ? lectures : sections;
  return chosen.map((section) => section.id).sort().join('|');
}

/**
 * Walk the already-sorted list and keep at most `maxPerSignature` variants per
 * LEC set. Nothing is mutated; this only decides what the result browser shows.
 */
export function selectDiverseSolutions(solutions, limit, maxPerSignature = 3) {
  const cap = Math.max(1, Math.floor(asNumber(maxPerSignature) ?? 3));
  const max = Math.max(0, Math.floor(asNumber(limit) ?? solutions.length));
  const counts = new Map();
  const selected = [];
  for (const solution of solutions) {
    if (selected.length >= max) break;
    const signature = lecSignature(solution);
    const count = counts.get(signature) || 0;
    if (count >= cap) continue;
    counts.set(signature, count + 1);
    selected.push(solution);
  }
  return selected;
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
    return { solutions: [], errors: ['Select at least one course to generate schedules.'], warnings: [], diagnostics: [], capacity: null, stats: { nodes: 0, truncated: false } };
  }

  const { pools: mustPools, errors, warnings, diagnostics, capacity } = buildCoursePools(courses, config);
  if (errors.length) {
    return { solutions: [], errors, warnings, diagnostics, capacity, stats: { nodes: 0, truncated: false } };
  }

  // "Want" courses are optional: each gets a pool that also offers an empty
  // choice so a schedule may omit it, at the cost of a wantMisses penalty.
  const wantCodes = (Array.isArray(config.wantCodes) ? config.wantCodes : [])
    .filter((code) => !(config.checkedCodes || []).includes(code));
  let pools = mustPools;
  if (wantCodes.length) {
    const wantResult = buildCoursePools(courses, { ...config, checkedCodes: wantCodes });
    pools = mustPools.concat(wantResult.pools.map((pool) => [...pool, []]));
  }

  const diverseEnabled = config.diverseResults !== false;
  const maxPerSignature = Math.max(1, Math.floor(asNumber(config.maxPerLecSignature) ?? 3));
  const candidateLimit = diverseEnabled ? Math.max(1, maxSolutions) * 4 : Math.max(1, maxSolutions);
  const collector = createTopK(candidateLimit, (a, b) => compareSolutions(a, b, config.sortBy, config));
  const seenKeys = new Set();
  let nodes = 0;
  let truncated = false;
  let capped = false;
  let deduped = 0;
  // Violation message -> how many complete combinations it rejected.
  const rejectionReasons = {};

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
      const violation = scheduleViolation(metrics, config, true);
      if (violation) {
        rejectionReasons[violation] = (rejectionReasons[violation] || 0) + 1;
        return;
      }
      const solution = { sections: chosenSections, metrics };
      const key = stableKey(solution);
      if (seenKeys.has(key)) { deduped += 1; return; }
      seenKeys.add(key);
      if (collector.push(solution)) capped = true;
      return;
    }

    for (const bundle of pools[index]) {
      if (blocksOverlap(bundle, chosenSections)) continue;
      const next = chosenSections.concat(bundle);
      if (config.noTwoLabsPerDay && twoLabsOnOneDay(next)) continue;
      backtrack(index + 1, next);
    }
  }

  backtrack(0, []);
  const candidates = sortSolutions(collector.values(), config.sortBy, config);
  let solutions = diverseEnabled
    ? selectDiverseSolutions(candidates, Math.max(1, maxSolutions), maxPerSignature)
    : candidates;
  let diversityLimited = diverseEnabled && solutions.length < candidates.length;

  // "Almost valid" fallback: strict rules produced nothing, so drop one must-have
  // at a time and keep the best results, each marked with one extra soft miss.
  let softFallback = false;
  if (!solutions.length && !truncated && (asNumber(config.allowSoftViolations) ?? 0) >= 1) {
    const seen = new Set();
    const relaxed = [];
    for (const dropped of config.checkedCodes || []) {
      const rest = (config.checkedCodes || []).filter((code) => code !== dropped);
      if (!rest.length) continue;
      const attempt = generateSchedules(courses, { ...config, checkedCodes: rest, allowSoftViolations: 0 }, { maxSolutions, maxNodes });
      for (const sol of attempt.solutions) {
        const key = stableKey(sol);
        if (seen.has(key)) continue;
        seen.add(key);
        relaxed.push({
          ...sol,
          metrics: { ...sol.metrics, softMisses: (sol.metrics.softMisses || 0) + 1, droppedMust: dropped }
        });
      }
    }
    if (relaxed.length) {
      relaxed.sort((a, b) => compareSolutions(a, b, config.sortBy, config));
      solutions = relaxed.slice(0, Math.max(1, maxSolutions));
      softFallback = true;
    }
  }

  // A zero-result run with no earlier course-pool error should name the rule
  // that did the rejecting, otherwise the panel only says "0 results".
  if (!solutions.length && !errors.length && !truncated) {
    const worst = Object.entries(rejectionReasons).sort((a, b) => b[1] - a[1])[0];
    if (worst) {
      errors.push(`No schedule satisfies every rule: ${worst[0]} (rejected ${worst[1]} combination${worst[1] === 1 ? '' : 's'}).`);
    } else {
      errors.push('No conflict-free combination found — try relaxing a filter or unlocking a section.');
    }
  }
  return {
    solutions,
    errors,
    warnings,
    diagnostics,
    capacity,
    stats: {
      nodes,
      truncated,
      capped: capped || diversityLimited,
      kept: solutions.length,
      candidates: candidates.length,
      deduped,
      diversity: { enabled: diverseEnabled, maxPerSignature, limited: diversityLimited },
      softFallback,
    },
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
      const seenMeetings = new Set();
      for (const meeting of sectionMeetings(section)) {
        const key = `${(meeting.days || []).join(',')}|${meeting.start}|${meeting.end}`;
        if (seenMeetings.has(key)) {
          issues.push({ level: 'warning', code: course.code, message: `${label} has a duplicate meeting block.` });
          break;
        }
        seenMeetings.add(key);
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
      tags.push(config.sasProf === 'PREFERRED' ? 'preferred profs' : facultyInitials(config.sasProf));
    }
    const facultyRules = config.facultyRules?.[code];
    const plural = (count) => `${count} prof${count === 1 ? '' : 's'}`;
    if (facultyRules?.prefer?.length) tags.push(`prefer ${plural(facultyRules.prefer.length)}`);
    if (facultyRules?.exclude?.length) tags.push(`exclude ${plural(facultyRules.exclude.length)}`);
    return tags.length ? `${courseLabel(code)} (${tags.join(', ')})` : courseLabel(code);
  }).join(' · ');

  const flags = [];
  if (config.no7am) flags.push('no 7 AM');
  if (config.no4to7pm) flags.push('no 4–7 PM');
  if (config.shortestFriday ?? config.earlyFriday) flags.push('shortest Friday');
  if (config.noTwoLabsPerDay) flags.push('one lab per day');
  if (config.lunchBlock) flags.push('lunch free');
  const minUnits = asNumber(config.minUnits);
  const maxUnits = asNumber(config.maxUnits);
  if (minUnits !== null && maxUnits !== null) flags.push(minUnits === maxUnits ? `${minUnits} units` : `${minUnits}–${maxUnits} units`);
  else if (maxUnits !== null) flags.push(`max ${maxUnits} units`);
  else if (minUnits !== null) flags.push(`min ${minUnits} units`);
  if (config.freeDay && config.freeDay !== 'ANY') flags.push(`${config.freeDay} free`);
  if (asNumber(config.maxClassDays) !== null) flags.push(`max ${config.maxClassDays} days`);
  if (asTokenList(config.excludeRooms).length) flags.push(`avoid ${asTokenList(config.excludeRooms).join('/')}`);
  if (config.allowConsent) flags.push('consent sections ok');
  if (config.diverseResults === false) flags.push('all variants');
  return `${coursesPart || 'No courses'}${flags.length ? ` · ${flags.join(', ')}` : ''}`;
}