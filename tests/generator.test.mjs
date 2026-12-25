import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toLegacyCatalog } from '../js/normalizer/index.js';
import {
  matchesDayFilter, blocksOverlap, evaluateSchedule, buildCoursePools, sectionMatchesDayFilter,
  sortSolutions, paretoFrontier, generateSchedules, validateCatalog, describeConfig,
  lecSignature, selectDiverseSolutions, labConflictDays,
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
  shortestFriday: false,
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

test('multi-meeting sections are checked on every meeting', () => {
  const multi = section('MM', 'A', 'LEC', ['M'], 480, 540, {
    meetings: [
      { days: ['M'], start: 480, end: 540 },
      { days: ['W'], start: 600, end: 660 },
    ],
  });
  assert.equal(blocksOverlap([multi], [{ days: ['W'], start: 630, end: 700 }]), true);
  assert.equal(blocksOverlap([multi], [{ days: ['W'], start: 660, end: 700 }]), false);
  assert.equal(sectionMatchesDayFilter(multi, 'M'), false);
  const metrics = evaluateSchedule([multi]);
  assert.equal(metrics.daysUsed, 2);
  assert.equal(metrics.maxDayMins, 60);
});

test('evaluateSchedule: gaps, longest day, span, days used', () => {
  const metrics = evaluateSchedule([
    { days: ['M'], start: 480, end: 540 },
    { days: ['M'], start: 600, end: 660 },
    { days: ['W'], start: 540, end: 600 },
  ]);
  assert.deepEqual(metrics, {
    gapMins: 60, longestGapMins: 60, maxDayMins: 120, earliestStart: 480, latestEnd: 660,
    daysUsed: 2, busyDays: ['M', 'W'], fridayStart: 0, fridayEnd: 0, fridaySpan: 0, fridayMins: 0,
    totalUnits: 0, wantMisses: 0, roomMisses: 0, softMisses: 0, facultyPrefMisses: 0,
  });
});

test('buildCoursePools: pairs labs with parents and applies locks', () => {
  const { pools, errors } = buildCoursePools(COURSES, config({ checkedCodes: ['CCC'], locks: { CCC: 'PAIR:P|C2' } }));
  assert.deepEqual(errors, []);
  assert.equal(pools[0].length, 1);
  assert.deepEqual(pools[0][0].map((entry) => entry.id), ['C1', 'C2']);
});

test('buildCoursePools: full and consent-required sections are excluded by default', () => {
  const course = [{
    code: 'FILTER',
    sections: [
      section('FULL', 'A', 'LEC', ['M'], 480, 540, { slots: '30/30', slotsActive: 30, slotsMax: 30 }),
      section('OPEN', 'B', 'LEC', ['T'], 480, 540, { slots: '1/30', slotsActive: 1, slotsMax: 30 }),
      section('CONSENT', 'C', 'LEC', ['W'], 480, 540, { slots: '2/30', slotsActive: 2, slotsMax: 30, consent: 'I' }),
    ],
  }];
  const filtered = buildCoursePools(course, config({ checkedCodes: ['FILTER'] }));
  assert.deepEqual(filtered.pools[0].map((bundle) => bundle[0].id), ['OPEN']);
  assert.equal(filtered.diagnostics[0].afterCapacity, 2);
  assert.equal(filtered.diagnostics[0].afterConsent, 1);
  assert.equal(filtered.capacity.stale, false);

  const allowed = buildCoursePools(course, config({ checkedCodes: ['FILTER'], allowConsent: true }));
  assert.deepEqual(allowed.pools[0].map((bundle) => bundle[0].id), ['OPEN', 'CONSENT']);
});

test('buildCoursePools: active=0 everywhere reports stale capacity', () => {
  const course = [{
    code: 'STALE',
    sections: [
      section('S1', 'A', 'LEC', ['M'], 480, 540, { slots: '0/30', slotsActive: 0, slotsMax: 30 }),
      section('S2', 'B', 'LEC', ['T'], 480, 540, { slots: '0/20', slotsActive: 0, slotsMax: 20 }),
    ],
  }];
  const result = buildCoursePools(course, config({ checkedCodes: ['STALE'] }));
  assert.equal(result.capacity.stale, true);
  assert.equal(result.capacity.zero, 2);
  assert.ok(result.warnings.some((warning) => /capacity.*unavailable/i.test(warning)));
  assert.equal(result.pools[0].length, 2);
});

test('generateSchedules: generic faculty rules work outside SAS 1', () => {
  const course = [{
    code: 'GEN',
    sections: [
      section('G1', 'A', 'LEC', ['M'], 480, 540, { code: 'GEN', courseCode: 'GEN', faculty: 'ALAGAD, KRISTINE R.' }),
      section('G2', 'B', 'LEC', ['T'], 480, 540, { code: 'GEN', courseCode: 'GEN', faculty: 'DELA CRUZ, JUAN' }),
    ],
  }];
  const excluded = generateSchedules(course, config({
    checkedCodes: ['GEN'],
    facultyRules: { GEN: { exclude: ['ALAGAD, KRISTINE RELOVA'] } },
  }));
  assert.deepEqual(excluded.solutions.map((solution) => solution.sections[0].id), ['G2']);

  const preferred = generateSchedules(course, config({
    checkedCodes: ['GEN'],
    facultyRules: { GEN: { prefer: ['DELA CRUZ, JUAN'] } },
  }));
  assert.equal(preferred.solutions[0].sections[0].id, 'G2');
  assert.equal(preferred.solutions.find((solution) => solution.sections[0].id === 'G1').metrics.facultyPrefMisses, 1);

  const tradeoff = [{
    code: 'TRADE',
    sections: [
      section('SLOW', 'A', 'LEC', ['M'], 480, 600, { courseCode: 'TRADE', faculty: 'ALAGAD, KRISTINE R.' }),
      section('FAST', 'B', 'LEC', ['T'], 480, 540, { courseCode: 'TRADE', faculty: 'DELA CRUZ, JUAN' }),
    ],
  }];
  const preferredSlow = generateSchedules(tradeoff, config({
    checkedCodes: ['TRADE'],
    facultyRules: { TRADE: { prefer: ['ALAGAD, KRISTINE R.'] } },
  }));
  assert.equal(preferredSlow.solutions[0].sections[0].id, 'SLOW');
});

test('selectDiverseSolutions: caps variants per lecture signature', () => {
  const solutions = Array.from({ length: 8 }, (_, index) => ({
    sections: [{ id: 'L1', type: 'LEC' }, { id: `LAB${index}`, type: 'LAB' }],
    metrics: {},
  }));
  assert.equal(lecSignature(solutions[0]), 'L1');
  assert.deepEqual(
    selectDiverseSolutions(solutions, 5, 2).map((solution) => solution.sections[1].id),
    ['LAB0', 'LAB1'],
  );
});

test('generateSchedules: diverse results cap repeated lecture combinations', () => {
  const course = [{
    code: 'DIV',
    sections: [
      section('L1', 'A', 'LEC', ['M'], 480, 540),
      section('L2', 'B', 'LEC', ['T'], 480, 540),
      section('A1', 'A-1L', 'LAB', ['M'], 600, 630, { parent: 'A' }),
      section('A2', 'A-2L', 'LAB', ['M'], 630, 660, { parent: 'A' }),
      section('A3', 'A-3L', 'LAB', ['M'], 660, 690, { parent: 'A' }),
      section('A4', 'A-4L', 'LAB', ['M'], 690, 720, { parent: 'A' }),
      section('B1', 'B-1L', 'LAB', ['T'], 600, 630, { parent: 'B' }),
      section('B2', 'B-2L', 'LAB', ['T'], 630, 660, { parent: 'B' }),
      section('B3', 'B-3L', 'LAB', ['T'], 660, 690, { parent: 'B' }),
      section('B4', 'B-4L', 'LAB', ['T'], 690, 720, { parent: 'B' }),
    ],
  }];
  const base = config({ checkedCodes: ['DIV'], sortBy: 'min-gaps' });
  const all = generateSchedules(course, { ...base, diverseResults: false });
  assert.equal(all.solutions.length, 8);
  const diverse = generateSchedules(course, { ...base, diverseResults: true, maxPerLecSignature: 2 });
  assert.equal(diverse.solutions.length, 4);
  assert.equal(diverse.stats.diversity.limited, true);
  assert.equal(diverse.stats.candidates, 8);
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

test('generateSchedules: noTwoLabsPerDay rejects two labs on the same day', () => {
  const labCourses = [
    { code: 'LBA', sections: [
      section('LA', 'A', 'LEC', ['M'], 480, 540),
      section('LA1', 'A-1L', 'LAB', ['W'], 960, 1020, { parent: 'A' }),
    ] },
    { code: 'LBB', sections: [
      section('LB', 'B', 'LEC', ['T'], 480, 540),
      section('LB1', 'B-1L', 'LAB', ['W'], 1020, 1080, { parent: 'B' }),
      section('LB2', 'B-2L', 'LAB', ['Th'], 1020, 1080, { parent: 'B' }),
    ] },
  ];
  const base = config({ checkedCodes: ['LBA', 'LBB'] });
  assert.equal(generateSchedules(labCourses, base).solutions.length, 2);

  const filtered = generateSchedules(labCourses, { ...base, noTwoLabsPerDay: true });
  assert.equal(filtered.solutions.length, 1);
  assert.ok(filtered.solutions[0].sections.some((entry) => entry.id === 'LB2'));
});

test('shortestFriday: ranks the smallest Friday footprint first instead of excluding late Fridays', () => {
  const courses = [
    { code: 'FRY', sections: [
      section('F1', 'A', 'LEC', ['F'], 480, 540, { extraMeetings: [{ days: ['M'], start: 480, end: 1020 }] }),
      section('F2', 'B', 'LEC', ['F'], 480, 720),
      section('F3', 'C', 'LEC', ['F'], 840, 1080),
    ] },
  ];
  const shortest = generateSchedules(courses, config({ checkedCodes: ['FRY'], shortestFriday: true }));
  assert.equal(shortest.solutions.length, 3);
  assert.equal(shortest.solutions[0].sections[0].id, 'F1');
  assert.equal(shortest.solutions[0].metrics.fridaySpan, 60);
  assert.ok(shortest.solutions.some((solution) => solution.sections[0].id === 'F3'));

  const dayFirst = generateSchedules(courses, config({ checkedCodes: ['FRY'], shortestFriday: false }));
  assert.equal(dayFirst.solutions[0].sections[0].id, 'F2');

  const legacy = generateSchedules(courses, config({ checkedCodes: ['FRY'], shortestFriday: undefined, earlyFriday: true }));
  assert.equal(legacy.solutions[0].sections[0].id, 'F1');
});

test('labConflictDays: reports days with more than one lab block', () => {
  const labs = [
    section('X1', 'X-1L', 'LAB', ['F'], 600, 780),
    section('X2', 'X-2L', 'LAB', ['F'], 780, 960),
    section('X3', 'X-3L', 'LAB', ['Th'], 600, 780),
    section('L1', 'L', 'LEC', ['F'], 480, 540),
  ];
  const conflicts = labConflictDays(labs);
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0][0], 'F');
  assert.deepEqual(conflicts[0][1].map((entry) => entry.id), ['X1', 'X2']);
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
    noTwoLabsPerDay: true,
    shortestFriday: true,
    sasProf: 'PREFERRED',
    allowConsent: true,
    diverseResults: false,
    facultyRules: { AAA: { prefer: ['DELA CRUZ, JUAN'], exclude: ['ALAGAD, KRISTINE R.'] } },
  }), COURSES);
  assert.match(text, /AAA \(Lec A, prefer 1 prof, exclude 1 prof\)/);
  assert.match(text, /BBB \(WF\)/);
  assert.match(text, /no 7 AM/);
  assert.match(text, /one lab per day/);
  assert.match(text, /shortest Friday/);
  assert.match(text, /preferred profs/);
  assert.match(text, /consent sections ok/);
  assert.match(text, /all variants/);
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

test('validateCatalog flags duplicate meeting blocks', () => {
  const meeting = { days: ['M'], start: 480, end: 540 };
  const issues = validateCatalog([{
    code: 'DUP',
    sections: [section('D1', 'A', 'LEC', ['M'], 480, 540, { meetings: [meeting, { ...meeting }] })],
  }]);
  assert.ok(issues.some((issue) => /duplicate meeting block/i.test(issue.message)));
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

test('default preset reproduces the published schedule', () => {
  const catalog = JSON.parse(readFileSync(new URL('../data/catalog.1262.json', import.meta.url), 'utf8'));
  const presets = JSON.parse(readFileSync(new URL('../presets/smon.json', import.meta.url), 'utf8'));
  const published = JSON.parse(readFileSync(new URL('../data/published.json', import.meta.url), 'utf8'));
  const courses = toLegacyCatalog(catalog.sections || []);
  const result = generateSchedules(courses, presets.generator);
  const publishedSet = new Set(published.sectionIds);
  const match = result.solutions.find((solution) => (
    solution.sections.length === published.sectionIds.length
    && solution.sections.every((section) => publishedSet.has(section.id))
  ));
  assert.ok(match, 'published combination should be among preset-generated solutions');
});

test('evaluateSchedule: counts missing want courses', () => {
  const aaa = section('A1', 'A', 'LEC', ['M'], 480, 540, { courseCode: 'AAA' });
  const bbb = section('B1', 'C', 'LEC', ['M'], 540, 600, { courseCode: 'BBB' });
  assert.equal(evaluateSchedule([aaa], { wantCodes: ['BBB'] }).wantMisses, 1);
  assert.equal(evaluateSchedule([aaa, bbb], { wantCodes: ['BBB'] }).wantMisses, 0);
  assert.equal(evaluateSchedule([aaa], {}).wantMisses, 0);
});

test('generateSchedules: want courses are optional and rank below complete schedules', () => {
  const courses = [
    {
      code: 'AAA',
      sections: [
        section('A1', 'A', 'LEC', ['M'], 480, 540, { courseCode: 'AAA' }),
        section('A2', 'B', 'LEC', ['T'], 480, 540, { courseCode: 'AAA' }),
      ],
    },
    {
      code: 'BBB',
      sections: [section('B1', 'C', 'LEC', ['W'], 480, 540, { courseCode: 'BBB' })],
    },
  ];
  const result = generateSchedules(courses, config({ checkedCodes: ['AAA'], wantCodes: ['BBB'] }));
  assert.ok(result.solutions.length > 0);
  const withWant = result.solutions.filter((s) => s.metrics.wantMisses === 0);
  const withoutWant = result.solutions.filter((s) => s.metrics.wantMisses === 1);
  assert.ok(withWant.length > 0, 'complete schedules should exist');
  assert.ok(withoutWant.length > 0, 'schedules missing the want should still be offered');
  assert.equal(result.solutions[0].metrics.wantMisses, 0, 'complete schedules rank first');
});

test('generateSchedules: allowSoftViolations falls back to almost-valid schedules', () => {
  const courses = [
    { code: 'AAA', sections: [section('A1', 'A', 'LEC', ['M'], 480, 540, { courseCode: 'AAA' })] },
    { code: 'BBB', sections: [section('B1', 'B', 'LEC', ['M'], 480, 540, { courseCode: 'BBB' })] },
  ];
  const strict = generateSchedules(courses, config({ checkedCodes: ['AAA', 'BBB'] }));
  assert.equal(strict.solutions.length, 0);

  const relaxed = generateSchedules(courses, config({ checkedCodes: ['AAA', 'BBB'], allowSoftViolations: 1 }));
  assert.ok(relaxed.solutions.length > 0, 'almost-valid schedules should be offered');
  assert.ok(relaxed.solutions.every((sol) => (sol.metrics.softMisses || 0) >= 1));
  assert.equal(relaxed.stats.softFallback, true);

  const off = generateSchedules(courses, config({ checkedCodes: ['AAA', 'BBB'], allowSoftViolations: 0 }));
  assert.equal(off.solutions.length, 0);
});
