import test from 'node:test';
import assert from 'node:assert/strict';
import {
  matchesDayFilter, blocksOverlap, evaluateSchedule, buildCoursePools,
  sortSolutions, generateSchedules, describeConfig,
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
  assert.deepEqual(metrics, { gapMins: 60, maxDayMins: 120, earliestStart: 480, latestEnd: 660, daysUsed: 2 });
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
