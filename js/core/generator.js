export const DAYS = ['M', 'T', 'W', 'Th', 'F', 'S'];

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

export function evaluateSchedule(sections) {
  let gapMins = 0;
  let maxDayMins = 0;
  let earliestStart = 24 * 60;
  let latestEnd = 0;
  let daysUsed = 0;

  for (const day of DAYS) {
    const dayBlocks = sections.filter((section) => section.days.includes(day)).sort((a, b) => a.start - b.start);
    if (dayBlocks.length === 0) continue;
    daysUsed += 1;

    let daySum = 0;
    for (const block of dayBlocks) {
      daySum += block.end - block.start;
      if (block.start < earliestStart) earliestStart = block.start;
      if (block.end > latestEnd) latestEnd = block.end;
    }
    if (daySum > maxDayMins) maxDayMins = daySum;

    for (let i = 1; i < dayBlocks.length; i += 1) {
      const gap = dayBlocks[i].start - dayBlocks[i - 1].end;
      if (gap > 0) gapMins += gap;
    }
  }

  return { gapMins, maxDayMins, earliestStart, latestEnd, daysUsed };
}

function bundlesForCourse(course) {
  const lectures = course.sections.filter((section) => section.type === 'LEC');
  const labs = course.sections.filter((section) => section.type === 'LAB');
  if (labs.length === 0) return lectures.map((lecture) => [lecture]);
  const bundles = [];
  for (const lab of labs) {
    const parent = lectures.find((lecture) => lecture.section === lab.parent);
    if (parent) bundles.push([parent, lab]);
  }
  return bundles;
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

function applyGlobalFilters(bundle, code, config) {
  if (config.no7am && bundle.some((section) => section.start < 8 * 60)) return false;
  if (config.no4to7pm && bundle.some((section) => section.start < 19 * 60 && section.end > 16 * 60)) return false;
  if (config.earlyFriday && bundle.some((section) => section.days.includes('F') && section.end > 16 * 60)) return false;
  if (code === 'SAS 1') {
    if (config.sasProf === 'PREFERRED' && bundle.some((section) => !section.preferred)) return false;
    if (config.sasProf && config.sasProf !== 'ALL' && config.sasProf !== 'PREFERRED'
      && bundle.some((section) => section.faculty !== config.sasProf)) return false;
  }
  if (config.fixedBlocks && config.fixedBlocks.length && blocksOverlap(bundle, config.fixedBlocks)) return false;
  return true;
}

export function buildCoursePools(courses, config) {
  const errors = [];
  const pools = [];
  const checkedCodes = config.checkedCodes || [];

  for (const code of checkedCodes) {
    const course = courses.find((entry) => entry.code === code);
    if (!course) {
      errors.push(`Unknown course ${code}.`);
      continue;
    }

    let bundles = bundlesForCourse(course);
    const dayFilter = config.dayFilters?.[code] || 'ANY';
    if (dayFilter !== 'ANY') {
      bundles = bundles.filter((bundle) => bundle.every((section) => matchesDayFilter(section.days, dayFilter)));
    }
    bundles = applyLock(bundles, config.locks?.[code] || 'ANY');
    bundles = bundles.filter((bundle) => applyGlobalFilters(bundle, code, config));

    if (bundles.length === 0) {
      errors.push(`No valid sections match the constraints for ${code}.`);
    }
    pools.push(bundles);
  }

  return { pools, errors };
}

export function sortSolutions(solutions, sortBy = 'min-max-day') {
  const compare = (a, b) => {
    const ma = a.metrics;
    const mb = b.metrics;
    if (sortBy === 'min-gaps') return ma.gapMins - mb.gapMins || ma.maxDayMins - mb.maxDayMins;
    if (sortBy === 'min-max-day') return ma.maxDayMins - mb.maxDayMins || ma.gapMins - mb.gapMins;
    if (sortBy === 'late-start') return mb.earliestStart - ma.earliestStart || ma.gapMins - mb.gapMins;
    if (sortBy === 'early-end') return ma.latestEnd - mb.latestEnd || ma.gapMins - mb.gapMins;
    const scoreA = ma.gapMins * 1.2 + ma.maxDayMins;
    const scoreB = mb.gapMins * 1.2 + mb.maxDayMins;
    return scoreA - scoreB;
  };
  return [...solutions].sort(compare);
}

export function generateSchedules(courses, config, { maxSolutions = 2500 } = {}) {
  if (!config.checkedCodes || config.checkedCodes.length === 0) {
    return { solutions: [], errors: ['Select at least one course to generate schedules.'] };
  }

  const { pools, errors } = buildCoursePools(courses, config);
  if (errors.length) return { solutions: [], errors };

  const solutions = [];

  function backtrack(index, chosenSections) {
    if (solutions.length >= maxSolutions) return;
    if (index === pools.length) {
      solutions.push({
        sections: chosenSections,
        metrics: evaluateSchedule(chosenSections),
      });
      return;
    }
    for (const bundle of pools[index]) {
      if (!blocksOverlap(bundle, chosenSections)) {
        backtrack(index + 1, chosenSections.concat(bundle));
      }
    }
  }

  backtrack(0, []);
  return { solutions: sortSolutions(solutions, config.sortBy), errors: [] };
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
  return `${coursesPart || 'No courses'}${flags.length ? ` · ${flags.join(', ')}` : ''}`;
}
