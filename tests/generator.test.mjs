import test from 'node:test';
import assert from 'node:assert/strict';
import {
  matchesDayFilter, blocksOverlap, evaluateSchedule, buildCoursePools,
  sortSolutions, paretoFrontier, generateSchedules, validateCatalog, describeConfig,
} from '../js/core/generator.js';

const section = (id, sectionName, type, days, start, end, extra = {}) => ({
  id, section: sectionName, type, days, start, end, faculty: 'TBA', preferred: false, parent: null, ...extra,
});

const COURSES = [
  {
    code: 'AAA',
    sections: [
      section('A1', 'A', 'LEC', ['M'], 480, 540),
      section('A2', 'B', 'LEC', ['T'], 480, 540),
    ],
  },
  {
    code: 'BBB',
    sections: [
      section('B1', 'C', 'LEC', ['M'], 540, 600),
      section('B2', 'D', 'LEC', ['W'], 480, 540),
    ],
  },
  {
    code: 'CCC',
    sections: [
      section('C1', 'P', 'LEC', ['M'], 480, 540),
      section('C2', 'P-1L', 'LAB', ['M'], 600, 660, { parent: 'P' }),
      section('C3', 'Q', 'LEC', ['T'], 480, 540),
      section('C4', 'Q-1L', 'LAB', ['T'], 600, 660, { parent: 'Q' }),
    ],
  },
  {
    code: 'SAS 1',
    sections: [section('S1', 'E', 'LEC', ['M'], 480, 540, { faculty: 'DAYAO, JOYCE O.', preferred: true })],
  },
];

const config = (overrides = {}) => ({
  checkedCodes: ['AAA', 'BBB'],
  dayFilters: {},
  locks: {},
  sasProf: 'ALL',
  no7am: false,
  no4to7pm: false,
  earlyFriday: false,
  sortBy: 'min-max-day',
  ...overrides,
});

test('matchesDayFilter: ANY, TTh, WF, NO_FRI, M', () => {
  assert.equal(matchesDayFilter(['M'], 'ANY'), true);
  assert.equal(matchesDayFilter(['T', 'Th'], 'TTH'), true);
  assert.equal(matchesDayFilter(['T'], 'TTH'), true);
  assert.equal(matchesDayFilter(['T', 'F'], 'TTH'), false);
  assert.equal(matchesDayFilter(['W', 'F'], 'WF'), true);
  assert.equal(matchesDayFilter(['W'], 'NO_FRI'), true);
  assert.equal(matchesDayFilter(['F'], 'NO_FRI'), false);
  assert.equal(matchesDayFilter(['M'], 'M'), true);
  assert.equal(matchesDayFilter(['T'], 'M'), false);
});

test('blocksOverlap: same-day time overlap only', () => {
  const a = [{ days: ['M'], start: 480, end: 540 }];
  assert.equal(blocksOverlap(a, [{ days: ['M'], start: 530, end: 600 }]), true);
  assert.equal(blocksOverlap(a, [{ days: ['T'], start: 480, end: 540 }]), false);
  assert.equal(blocksOverlap(a, [{ days: ['M'], start: 540, end: 600 }]), false);
});

test('evaluateSchedule: gaps, longest day, span, days used', () => {
  const metrics = evaluateSchedule([
    { days: ['M'], start: 480, end: 540 },
    { days: ['M'], start: 600, end: 660 },
    { days: ['W'], start: 540, end: 600 },
  ]);
  assert.deepEqual(metrics, {
    gapMins: 60, longestGapMins: 60, maxDayMins: 120, earliestStart: 480, latestEnd: 660,
    daysUsed: 2, busyDays: ['M', 'W'], totalUnits: 0, roomMisses: 0,
  });
});

test('buildCoursePools: pairs labs with parents and applies locks', () => {
  const { pools, errors } = buildCoursePools(COURSES, config({ checkedCodes: ['CCC'], locks: { CCC: 'PAIR:P|C2' } }));
  assert.deepEqual(errors, []);
  assert.equal(pools[0].length, 1);
  assert.deepEqual(pools[0][0].map((entry) => entry.id), ['C1', 'C2']);
});

test('generateSchedules: all conflict-free combinations', () => {
  const { solutions, errors } = generateSchedules(COURSES, config());
  assert.deepEqual(errors, []);
  assert.equal(solutions.length, 4);
  for (const solution of solutions) {
    assert.equal(solution.sections.length, 2);
    const [first, second] = solution.sections;
    assert.equal(blocksOverlap([first], [second]), false);
  }
});

test('generateSchedules: section lock narrows combinations', () => {
  const { solutions } = generateSchedules(COURSES, config({ locks: { BBB: 'SEC:B2' } }));
  assert.equal(solutions.length, 2);
  assert.ok(solutions.every((solution) => solution.sections.some((entry) => entry.id === 'B2')));
});

test('generateSchedules: day filter and global filters', () => {
  const { solutions } = generateSchedules(COURSES, config({ dayFilters: { BBB: 'WF' } }));
  assert.equal(solutions.length, 2);
  assert.ok(solutions.every((solution) => solution.sections.some((entry) => entry.id === 'B2')));
});

test('generateSchedules: reports impossible constraints', () => {
  const noMatch = generateSchedules(COURSES, config({ dayFilters: { BBB: 'TTH' } }));
  assert.equal(noMatch.solutions.length, 0);
  assert.match(noMatch.errors[0], /No valid sections/);

  const empty = generateSchedules(COURSES, config({ checkedCodes: [] }));
  assert.equal(empty.solutions.length, 0);
  assert.match(empty.errors[0], /at least one course/);
});

test('sortSolutions: ranking keys order metrics differently', () => {
  const solutions = [
    { metrics: { gapMins: 0, maxDayMins: 300, earliestStart: 480, latestEnd: 840 } },
    { metrics: { gapMins: 120, maxDayMins: 180, earliestStart: 540, latestEnd: 720 } },
  ];
  assert.equal(sortSolutions(solutions, 'min-max-day')[0].metrics.maxDayMins, 180);
  assert.equal(sortSolutions(solutions, 'min-gaps')[0].metrics.gapMins, 0);
  assert.equal(sortSolutions(solutions, 'late-start')[0].metrics.earliestStart, 540);
  assert.equal(sortSolutions(solutions, 'early-end')[0].metrics.latestEnd, 720);
});

test('describeConfig: includes locks, day filters, flags, and SAS preference', () => {
  const text = describeConfig(config({
    checkedCodes: ['AAA', 'BBB', 'SAS 1'],
    locks: { AAA: 'LEC:A' },
    dayFilters: { BBB: 'WF' },
    no7am: true,
    sasProf: 'PREFERRED',
  }), COURSES);
  assert.match(text, /AAA \(Lec A\)/);
  assert.match(text, /BBB \(WF\)/);
  assert.match(text, /no 7 AM/);
  assert.match(text, /preferred profs/);
});


test('evaluateSchedule: units counted once per course across lecture + lab rows', () => {
  const metrics = evaluateSchedule([
    { id: 'U1', code: 'UUU', days: ['M'], start: 480, end: 540, units: 3 },
    { id: 'U2', code: 'UUU', days: ['M'], start: 540, end: 600, units: 3 },
    { id: 'V1', code: 'VVV', days: ['T'], start: 480, end: 540, units: 4 },
  ]);
  assert.equal(metrics.totalUnits, 7);
});

test('generateSchedules: units, room, and time constraints', () => {
  const rooms = [
    section('R1', 'A', 'LEC', ['M'], 480, 540, { room: 'IB 101' }),
    section('R2', 'B', 'LEC', ['M'], 600, 660, { room: 'ICS 1' }),
  ];
  const course = [{ code: 'RRR', sections: rooms }];

  const avoided = generateSchedules(course, config({ checkedCodes: ['RRR'], excludeRooms: 'IB' }));
  assert.deepEqual(avoided.solutions.map((sol) => sol.sections[0].id), ['R2']);

  const preferred = generateSchedules(course, config({ checkedCodes: ['RRR'], preferRooms: 'ICS' }));
  const byId = Object.fromEntries(preferred.solutions.map((sol) => [sol.sections[0].id, sol.metrics.roomMisses]));
  assert.equal(byId.R1, 1);
  assert.equal(byId.R2, 0);

  const late = generateSchedules(course, config({ checkedCodes: ['RRR'], earliestStart: 540 }));
  assert.deepEqual(late.solutions.map((sol) => sol.sections[0].id), ['R2']);
});

test('generateSchedules: free day, max units, and max class days', () => {
  const course = [{
    code: 'DDD',
    sections: [
      section('D1', 'A', 'LEC', ['M'], 480, 540, { code: 'DDD', units: 3 }),
      section('D2', 'B', 'LEC', ['W'], 480, 540, { code: 'DDD', units: 3 }),
    ],
  }];
  const free = generateSchedules(course, config({ checkedCodes: ['DDD'], freeDay: 'W' }));
  assert.deepEqual(free.solutions.map((sol) => sol.sections[0].id), ['D1']);

  const tooMany = generateSchedules(course, config({ checkedCodes: ['DDD'], maxUnits: 2 }));
  assert.equal(tooMany.solutions.length, 0);
  const fewDays = generateSchedules(course, config({ checkedCodes: ['DDD'], maxClassDays: 0 }));
  assert.equal(fewDays.solutions.length, 0);
  const minUnits = generateSchedules(course, config({ checkedCodes: ['DDD'], minUnits: 3 }));
  assert.equal(minUnits.solutions.length, 2);
});

test('generateSchedules: top-K keeps the best while reporting truncation', () => {
  const kept = generateSchedules(COURSES, config(), { maxSolutions: 1 });
  assert.equal(kept.solutions.length, 1);
  assert.equal(kept.stats.kept, 1);
  assert.equal(kept.stats.truncated, false);
  assert.equal(kept.stats.capped, true);

  const cut = generateSchedules(COURSES, config(), { maxNodes: 1 });
  assert.equal(cut.stats.truncated, true);
  assert.equal(cut.stats.kept, 0);
});

test('paretoFrontier and custom weights rank trade-offs', () => {
  const solutions = [
    { sections: [{ id: 'a' }], metrics: { gapMins: 0, maxDayMins: 300, daysUsed: 4, earliestStart: 480, latestEnd: 840 } },
    { sections: [{ id: 'b' }], metrics: { gapMins: 120, maxDayMins: 180, daysUsed: 4, earliestStart: 540, latestEnd: 720 } },
    { sections: [{ id: 'c' }], metrics: { gapMins: 200, maxDayMins: 400, daysUsed: 5, earliestStart: 480, latestEnd: 800 } },
  ];
  assert.deepEqual(paretoFrontier(solutions).map((sol) => sol.sections[0].id), ['a', 'b']);
  const custom = config({ sortBy: 'custom', weights: { gap: 0, maxDay: 10, days: 0, startEnd: 0, room: 0 } });
  assert.equal(sortSolutions(solutions, 'custom', custom)[0].sections[0].id, 'b');
});

test('buildCoursePools reports diagnostics and orphan lab warnings', () => {
  const orphan = [{
    code: 'OOO',
    sections: [section('O1', 'A-1L', 'LAB', ['M'], 480, 540, { parent: 'Z' })],
  }];
  const result = buildCoursePools(orphan, config({ checkedCodes: ['OOO'] }));
  assert.match(result.warnings[0], /orphan|no matching lecture/i);
  assert.equal(result.diagnostics[0].code, 'OOO');
  assert.deepEqual(result.diagnostics[0].orphanLabs, ['A-1L']);
});

test('validateCatalog flags duplicate ids, bad times, and orphan labs', () => {
  const issues = validateCatalog([
    { code: 'BAD', sections: [
      section('X1', 'A', 'LEC', ['M'], 540, 480),
      section('X1', 'B', 'LEC', ['Q'], 480, 540),
      section('X2', 'C-1L', 'LAB', ['M'], 480, 540, { parent: 'nope' }),
    ] },
    { code: 'BAD', sections: [] },
  ]);
  assert.ok(issues.some((i) => /Duplicate section id/.test(i.message)));
  assert.ok(issues.some((i) => /ends before it starts/.test(i.message)));
  assert.ok(issues.some((i) => /unknown day/.test(i.message)));
  assert.ok(issues.some((i) => /no lecture parent/.test(i.message)));
  assert.ok(issues.some((i) => /Duplicate course code/.test(i.message)));
});
