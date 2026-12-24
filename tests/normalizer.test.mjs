import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  normalizeMany, normalizeAmis, toLegacyCatalog, toCatalogFile, diffCatalogs, catalogStatus,
  parseDays, parseTime, parseTimeRange, parseMeetings, extractFacultyNames, scanForLeaks,
  normalizeFacultyName, facultyMatchKey, facultyInitials,
} from '../js/normalizer/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const load = (rel) => JSON.parse(readFileSync(join(here, rel), 'utf8'));
const fx = (name) => ({ name: `${name}.json`, json: load(`fixtures/AmisTerm1262_${name}.json`) });
// Same order as the planner's catalog, so first-appearance colors line up (CMSC, SAS 1, JAP 10).
const THREE = () => [fx('CMSC'), fx('SAS1'), fx('JAP10')];
const API_PAIR = () => [fx('COMA150'), fx('ENG10')];
const OPTS = { unitsByCode: { 'SAS 1': 3 } };
const legacyRef = load('reference/legacy-catalog.1262.json');

// ---------- parsing ----------
test('parseDays: AMIS compact tokens, names, arrays', () => {
  assert.deepEqual(parseDays('WF').days, ['W', 'F']);
  assert.deepEqual(parseDays('TTH').days, ['T', 'Th']);
  assert.deepEqual(parseDays('TH').days, ['Th']);
  assert.deepEqual(parseDays('MWF').days, ['M', 'W', 'F']);
  assert.deepEqual(parseDays('TTHS').days, ['T', 'Th', 'S']);
  assert.deepEqual(parseDays('Mon/Wed').days, ['M', 'W']);
  assert.deepEqual(parseDays('Thu').days, ['Th']);
  assert.deepEqual(parseDays(['W', 'F']).days, ['W', 'F']);
  assert.deepEqual(parseDays('SUN').unknown, ['SUN']);
});

test('parseTime / parseTimeRange', () => {
  assert.equal(parseTime('07:00 AM').mins, 420);
  assert.equal(parseTime('12:00 PM').mins, 720);
  assert.equal(parseTime('12:30 AM').mins, 30);
  assert.equal(parseTime('01:00 PM').mins, 780);
  assert.equal(parseTime('7:30pm').mins, 1170);
  assert.equal(parseTime('13:30').mins, 810);
  assert.equal(parseTime('9').assumed, true);
  assert.equal(parseTime('25:00'), null);
  assert.deepEqual(parseTimeRange('07:00 AM-08:30 AM'), { start: 420, end: 510, assumed: false });
  assert.equal(parseTimeRange('1:00 - 2:30 PM').start, 780);
  assert.equal(parseTimeRange('11:30 AM – 01:00 PM').end, 780);
});

test('parseMeetings: string, array, object, multi-segment, TBA, bad input', () => {
  assert.deepEqual(parseMeetings('WF 07:00 AM-08:30 AM').meetings, [{ days: ['W', 'F'], start: 420, end: 510 }]);
  assert.deepEqual(parseMeetings([{ day: 'TTH', start: '10:00 AM', end: '11:30 AM' }]).meetings, [{ days: ['T', 'Th'], start: 600, end: 690 }]);
  assert.equal(parseMeetings('M 01:00 PM-02:00 PM; F 10:00 AM-11:00 AM').meetings.length, 2);
  assert.deepEqual(parseMeetings({ days: ['W'], start: 420, end: 480 }).meetings, [{ days: ['W'], start: 420, end: 480 }]);
  assert.equal(parseMeetings('TBA').tba, true);
  assert.equal(parseMeetings([]).tba, true);
  const bad = parseMeetings('whenever');
  assert.equal(bad.meetings.length, 0);
  assert.ok(bad.problems.length > 0);
  assert.ok(parseMeetings('W 03:00 PM-02:00 PM').problems.some((p) => /not after/.test(p)));
});

test('extractFacultyNames: stringified AMIS blob, plain strings, TBA, dedupe, no private fields', () => {
  const blob = JSON.stringify({ id: 1, faculty_id: 9, created_at: '2026-11-27T03:06:34Z', status: 'ACTIVE',
    faculty: { user_id: 'x', user: { first_name: 'STEPHANIE ROSE', middle_name: 'TOLENTINO', last_name: 'DIZON-LUNA', formatted_name: 'DIZON-LUNA, STEPHANIE ROSE TOLENTINO' } } });
  assert.deepEqual(extractFacultyNames([blob]), ['DIZON-LUNA, STEPHANIE ROSE T.']);
  assert.deepEqual(extractFacultyNames([blob], { style: 'full' }), ['DIZON-LUNA, STEPHANIE ROSE TOLENTINO']);
  assert.deepEqual(extractFacultyNames(['TBA']), []);
  assert.deepEqual(extractFacultyNames('DELA CRUZ, JUAN'), ['DELA CRUZ, JUAN']);
  assert.deepEqual(extractFacultyNames(['A, B', 'A, B']), ['A, B']);
  assert.deepEqual(scanForLeaks(extractFacultyNames([blob])), []);
});

test('normalizeFacultyName / facultyMatchKey: canonical display and initials-safe keys', () => {
  assert.equal(normalizeFacultyName('  dela   cruz ,  juan  '), 'DELA CRUZ, JUAN');
  assert.equal(facultyMatchKey('ALAGAD, KRISTINE R.'), 'ALAGAD|KRISTINE');
  assert.equal(facultyMatchKey('ALAGAD, KRISTINE RELOVA'), 'ALAGAD|KRISTINE');
  assert.equal(facultyMatchKey('TBA'), '');
});

test('facultyInitials: first-middle-last display initials, keeping TBA and multiple names', () => {
  assert.equal(facultyInitials('ALAGAD, KRISTINE RELOVA'), 'K.R.A.');
  assert.equal(facultyInitials('ALAGAD, KRISTINE R.'), 'K.R.A.');
  assert.equal(facultyInitials('BANDOY, LAARNI LEE V.'), 'L.L.V.B.');
  assert.equal(facultyInitials('TBA'), 'TBA');
  assert.equal(facultyInitials('ALAGAD, KRISTINE R. / DAYAO, JOYCE O.'), 'K.R.A. / J.O.D.');
  assert.equal(facultyInitials(''), '');
});

// ---------- shape detection on the three real exports ----------
test('detects all three AMIS shapes', () => {
  const { report } = normalizeMany(THREE(), OPTS);
  const by = Object.fromEntries(report.files.map((f) => [f.name, f]));
  assert.equal(by['CMSC.json'].adapter, 'courseMap');
  assert.equal(by['SAS1.json'].adapter, 'keyedArrays');
  assert.equal(by['JAP10.json'].adapter, 'flatRows');
  assert.equal(report.termId, 1262);
  assert.equal(report.ok, true);
});

// ---------- AMIS student classes API shape ----------
test('normalizes the AMIS student classes API shape (classes.data)', () => {
  const { sections, report } = normalizeMany(API_PAIR());
  const by = Object.fromEntries(report.files.map((f) => [f.name, f]));
  assert.equal(by['COMA150.json'].adapter, 'amisClasses');
  assert.equal(by['ENG10.json'].adapter, 'amisClasses');
  assert.equal(by['COMA150.json'].needsReview, false);
  assert.equal(by['ENG10.json'].needsReview, false);
  assert.equal(report.termId, 1262);
  assert.equal(report.ok, true);
  assert.equal(report.perCourse['COMA 150'].sections, 11);
  assert.equal(report.perCourse['ENG 10'].sections, 17);
  assert.equal(report.totals.hiddenInAmis, 0, 'hide_faculty is not a hidden-section flag');

  const coma = sections.find((s) => s.id === 'COMA150-D1');
  assert.equal(coma.title, 'Workplace Communication');
  assert.equal(coma.units, 3);
  assert.equal(coma.room, 'CAS B04');
  assert.deepEqual(coma.meetings, [{ days: ['W', 'F'], start: 690, end: 780 }]);
  assert.deepEqual(coma.slots, { max: 25, active: 0 });
  assert.equal(coma.consent, 'N');

  const eng = sections.find((s) => s.id === 'ENG10-Z2');
  assert.deepEqual(eng.meetings, [{ days: ['T', 'Th'], start: 1050, end: 1140 }]);
  assert.equal(eng.title, 'Writing of Scientific Papers');
  assert.equal(report.catalogStatus.capacity.stale, true);
  assert.deepEqual(scanForLeaks(toCatalogFile(sections)), []);
});

test('SAS1: the repeated "sas" key is removed (20 exact duplicates)', () => {
  const { report } = normalizeMany(THREE(), OPTS);
  assert.equal(report.totals.duplicatesRemoved, 20);
  assert.equal(report.perCourse['SAS 1'].sections, 20);
});

test('JAP 10: hide:true rows are kept and flagged, or dropped on request', () => {
  const kept = normalizeMany(THREE(), OPTS);
  assert.equal(kept.report.perCourse['JAP 10'].sections, 5);
  assert.equal(kept.report.totals.hiddenInAmis, 5);
  const dropped = normalizeMany(THREE(), { ...OPTS, dropHidden: true });
  assert.equal(dropped.report.perCourse['JAP 10'], undefined);
  assert.equal(dropped.report.totals.excludedHidden, 5);
});

test('SAS1 has no units in the export: warns, then fills from unitsByCode', () => {
  const warned = normalizeMany(THREE());
  assert.ok(warned.report.issues.some((i) => i.code === 'MISSING_UNITS' && /SAS 1/.test(i.message)));
  const filled = normalizeMany(THREE(), OPTS);
  assert.ok(!filled.report.issues.some((i) => i.code === 'MISSING_UNITS'));
  assert.equal(filled.sections.find((s) => s.code === 'SAS 1').units, 3);
});

test('catalogStatus: reports stale capacity, meetings, and faculty coverage', () => {
  const { sections, report } = normalizeMany(THREE(), OPTS);
  assert.equal(report.catalogStatus.capacity.known, sections.length);
  assert.equal(report.catalogStatus.capacity.positive, 0);
  assert.equal(report.catalogStatus.capacity.stale, true);
  assert.equal(report.catalogStatus.meetings.total, report.totals.meetings);
  assert.ok(report.catalogStatus.faculty.sections > 0);
  assert.equal(catalogStatus(sections).capacity.trustworthy, false);
});

test('toLegacyCatalog exposes capacity, consent, canonical faculty, and meetings', () => {
  const { sections } = normalizeMany(THREE(), OPTS);
  const out = toLegacyCatalog(sections);
  const cmsc = out.find((course) => course.code === 'CMSC 128').sections[0];
  assert.equal(cmsc.consent, 'N');
  assert.equal(cmsc.slotsActive, 0);
  assert.equal(cmsc.slotsMax, 100);
  assert.deepEqual(cmsc.meetings, [{ days: ['W', 'F'], start: 420, end: 480 }]);
  assert.deepEqual(cmsc.extraMeetings, undefined);

  const sas = out.find((course) => course.code === 'SAS 1').sections[0];
  assert.ok(sas.facultyList.length > 0);
  assert.equal(sas.faculty, sas.facultyList.join(' / '));
  assert.ok(sas.meetings.every((meeting) => meeting.days.length > 0));
});

// ---------- round trip against the planner's hardcoded catalog ----------
const loose = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const facKey = (s) => {
  if (!s || /^tba$/i.test(s)) return 'TBA';
  return String(s).split(' / ').map((n) => {
    const [last, rest = ''] = n.toUpperCase().replace(/\./g, '').split(',');
    return `${last.trim()}|${rest.trim().split(/\s+/)[0]}`;
  }).join('/');
};

test('ROUND TRIP: normalized output equals the hardcoded COURSES_CATALOG', () => {
  const { sections, report } = normalizeMany(THREE(), OPTS);
  assert.equal(report.ok, true);
  const out = toLegacyCatalog(sections);
  assert.equal(out.length, legacyRef.length, 'course count');
  const diffs = [];
  for (const ref of legacyRef) {
    const got = out.find((c) => c.code === ref.code);
    if (!got) { diffs.push(`missing course ${ref.code}`); continue; }
    for (const k of ['units', 'consent', 'color']) if (got[k] !== ref[k]) diffs.push(`${ref.code}.${k}: ${got[k]} != ${ref[k]}`);
    if (loose(got.title) !== loose(ref.title)) diffs.push(`${ref.code}.title: ${got.title} != ${ref.title}`);
    if (got.sections.length !== ref.sections.length) diffs.push(`${ref.code}: ${got.sections.length} sections != ${ref.sections.length}`);
    for (const rs of ref.sections) {
      const gs = got.sections.find((x) => x.id === rs.id);
      if (!gs) { diffs.push(`missing section ${rs.id}`); continue; }
      for (const k of ['section', 'type', 'parent', 'start', 'end', 'room', 'slots']) {
        if (gs[k] !== rs[k]) diffs.push(`${rs.id}.${k}: ${JSON.stringify(gs[k])} != ${JSON.stringify(rs[k])}`);
      }
      if (JSON.stringify(gs.days) !== JSON.stringify(rs.days)) diffs.push(`${rs.id}.days: ${gs.days} != ${rs.days}`);
      if ((gs.topic || null) !== (rs.topic || null)) diffs.push(`${rs.id}.topic: ${gs.topic} != ${rs.topic}`);
      if (facKey(gs.faculty) !== facKey(rs.faculty)) diffs.push(`${rs.id}.faculty: ${gs.faculty} != ${rs.faculty}`);
    }
  }
  assert.deepEqual(diffs, []);
});

test('toLegacyCatalog exposes per-section courseCode and units', () => {
  const { sections } = normalizeMany(THREE(), OPTS);
  const out = toLegacyCatalog(sections);
  for (const course of out) {
    for (const sec of course.sections) {
      assert.equal(sec.courseCode, course.code);
      assert.equal(sec.units, course.units);
    }
  }
});

test('presets/smon.json holds the personal choices removed from the catalog', () => {
  const p = load('../presets/smon.json');
  const refIds = new Set(legacyRef.flatMap((c) => c.sections.filter((s) => s.preferred).map((s) => s.id)));
  assert.deepEqual(new Set(p.preferred['SAS 1'].sectionIds), refIds);
  const { sections } = normalizeMany(THREE(), OPTS);
  const ids = new Set(sections.map((s) => s.id));
  for (const id of refIds) assert.ok(ids.has(id), `preferred id ${id} exists in the catalog`);
  assert.equal(p.generator.locks['CMSC 142'], 'LEC:ST');
});

// ---------- privacy ----------
test('output contains no private fields (UUIDs, user/faculty ids, timestamps)', () => {
  const { sections } = normalizeMany(THREE(), OPTS);
  assert.deepEqual(scanForLeaks(sections), []);
  assert.deepEqual(scanForLeaks(toCatalogFile(sections)), []);
});

test('fixtures committed to the repo are free of private data', () => {
  for (const n of ['CMSC', 'SAS1', 'JAP10', 'COMA150', 'ENG10']) {
    const text = readFileSync(join(here, `fixtures/AmisTerm1262_${n}.json`), 'utf8').replace(/"(parent_)?class_id"/g, '"cid"');
    assert.deepEqual(scanForLeaks(text), [], `${n} fixture`);
  }
});

test('a leak in the output blocks the import', () => {
  const leaky = { out: [{ code: 'ABC 1', section: 'A', type: 'LEC', dates: ['M 07:00 AM-08:00 AM'], room: '4a5b6c7d-1111-2222-3333-444455556666', max: 1 }] };
  const { report } = normalizeAmis(leaky);
  assert.equal(report.ok, false);
  assert.ok(report.issues.some((i) => i.code === 'PRIVATE_DATA_LEAK'));
});

// ---------- robustness: never a silent blank ----------
test('unknown shape -> clear error, not an empty success', () => {
  const { sections, report } = normalizeAmis({ hello: 'world', n: [1, 2, 3] });
  assert.equal(sections.length, 0);
  assert.equal(report.ok, false);
  assert.ok(report.issues.some((i) => i.code === 'UNRECOGNIZED_SHAPE'));
});

test('empty / non-object input does not throw', () => {
  for (const json of [null, [], {}, 'text', 42]) {
    const { report } = normalizeAmis(json);
    assert.equal(report.ok, false);
  }
});

test('generic fallback guesses an unseen shape and flags it for review', () => {
  const weird = { meta: { v: 2 }, payload: { listing: [
    { Course: 'MATH 17', Sec: 'A', Day: 'MWF', Time: '1:00 PM - 2:00 PM', Venue: 'PS 101', Instructor: 'DELA CRUZ, JUAN', Capacity: 40, Units: '5' },
    { Course: 'MATH 17', Sec: 'B', Day: 'TTH', Time: '10:00 AM - 11:30 AM', Venue: 'PS 102', Instructor: 'REYES, ANA', Capacity: 35, Units: '5' },
  ] } };
  const { sections, report } = normalizeAmis(weird, { name: 'weird.json' });
  assert.equal(report.files[0].adapter, 'generic');
  assert.equal(report.files[0].needsReview, true);
  assert.equal(report.files[0].arrayPath, 'payload.listing');
  assert.ok(report.issues.some((i) => i.code === 'NEEDS_REVIEW'));
  assert.equal(sections.length, 2);
  const a = sections.find((s) => s.section === 'A');
  assert.equal(a.code, 'MATH 17');
  assert.deepEqual(a.meetings, [{ days: ['M', 'W', 'F'], start: 780, end: 840 }]);
  assert.equal(a.room, 'PS 101');
  assert.equal(a.units, 5);
  assert.deepEqual(a.faculty, ['DELA CRUZ, JUAN']);
});

test('manual mapping overrides detection', () => {
  const json = { weird: [{ k1: 'PHYS 1', k2: 'Z', k3: 'WF', k4: '3:00 PM-4:30 PM', k5: 'R1' }] };
  const mappings = { 'x.json': { arrayPath: 'weird', fields: { code: 'k1', section: 'k2', day: 'k3', time: 'k4', room: 'k5' } } };
  const { sections, report } = normalizeMany([{ name: 'x.json', json }], { mappings });
  assert.equal(report.files[0].adapter, 'manual');
  assert.equal(sections[0].id, 'PHYS1-Z');
  assert.deepEqual(sections[0].meetings, [{ days: ['W', 'F'], start: 900, end: 990 }]);
});

test('duplicate meeting blocks are removed and reported', () => {
  const json = { out: [{
    code: 'DUP 1', section: 'A', type: 'LEC',
    dates: ['M 07:00 AM-08:00 AM', 'M 07:00 AM-08:00 AM'], room: 'R1', max: 30,
  }] };
  const { sections, report } = normalizeAmis(json);
  assert.equal(sections[0].meetings.length, 1);
  assert.equal(report.totals.duplicateMeetingSections, 1);
  assert.equal(report.catalogStatus.meetings.duplicate, 1);
  assert.ok(report.issues.some((issue) => issue.code === 'DUPLICATE_MEETING'));
});

test('TBA schedule is kept, warned, and left off the grid', () => {
  const { sections, report } = normalizeAmis({ out: [{ code: 'PE 2', section: 'A', type: 'LEC', dates: [], room: null, max: 30 }] });
  assert.equal(sections.length, 1);
  assert.ok(report.issues.some((i) => i.code === 'NO_SCHEDULE'));
  assert.equal(toLegacyCatalog(sections)[0].sections.length, 0);
});

test('inactive rows are skipped unless includeInactive', () => {
  const json = { out: [
    { code: 'A 1', section: 'A', type: 'LEC', dates: ['M 07:00 AM-08:00 AM'], status: 'Active' },
    { code: 'A 1', section: 'B', type: 'LEC', dates: ['M 08:00 AM-09:00 AM'], status: 'Cancelled' },
  ] };
  assert.equal(normalizeAmis(json).sections.length, 1);
  assert.equal(normalizeAmis(json).report.totals.excludedInactive, 1);
  assert.equal(normalizeAmis(json, { includeInactive: true }).sections.length, 2);
});

test('lab with no explicit lecture gets it inferred from the section name', () => {
  const json = { out: [
    { code: 'B 1', section: 'A', type: 'LEC', dates: ['M 07:00 AM-08:00 AM'] },
    { code: 'B 1', section: 'A-1L', type: 'LAB', dates: ['T 07:00 AM-10:00 AM'] },
    { code: 'B 1', section: 'Q-9L', type: 'LAB', dates: ['T 10:00 AM-01:00 PM'] },
  ] };
  const { sections, report } = normalizeAmis(json);
  assert.equal(sections.find((s) => s.section === 'A-1L').parentSection, 'A');
  assert.equal(sections.find((s) => s.section === 'Q-9L').parentSection, null);
  assert.equal(report.totals.parentsInferred, 1);
  assert.equal(report.totals.labsWithoutLecture, 1);
});

test('conflicting duplicates across files: keep-last by default, keep-first on request', () => {
  const a = { name: 'a.json', json: { out: [{ code: 'C 1', section: 'A', type: 'LEC', dates: ['M 07:00 AM-08:00 AM'], room: 'OLD' }] } };
  const b = { name: 'b.json', json: { out: [{ code: 'C 1', section: 'A', type: 'LEC', dates: ['M 09:00 AM-10:00 AM'], room: 'NEW' }] } };
  assert.equal(normalizeMany([a, b]).sections[0].room, 'NEW');
  assert.equal(normalizeMany([a, b], { onConflict: 'keep-first' }).sections[0].room, 'OLD');
  assert.equal(normalizeMany([a, b]).report.totals.conflicts, 1);
});

// ---------- idempotence & tooling ----------
test('re-importing a normalized catalog file reproduces it exactly', () => {
  const first = normalizeMany(THREE(), OPTS);
  const file = toCatalogFile(first.sections, { termId: 1262, sources: ['x'] });
  const second = normalizeMany([{ name: 'catalog.1262.json', json: file }]);
  assert.equal(second.report.files[0].adapter, 'canonical');
  const strip = (arr) => arr.map(({ source, ...rest }) => rest);
  assert.deepEqual(strip(second.sections), strip(first.sections));
});

test('diffCatalogs reports added / removed / changed sections', () => {
  const base = normalizeMany(THREE(), OPTS).sections;
  const next = structuredClone(base).filter((s) => s.id !== 'JAP10-H');
  next.find((s) => s.id === 'SAS1-A').room = 'NEW ROOM';
  next.push({ ...structuredClone(base[0]), id: 'NEW1-A', code: 'NEW 1' });
  const d = diffCatalogs(base, next);
  assert.deepEqual(d.removed, ['JAP10-H']);
  assert.deepEqual(d.added, ['NEW1-A']);
  assert.deepEqual(d.changed, [{ id: 'SAS1-A', fields: ['room'] }]);
});

test('section ids are deterministic and URL/hash safe', () => {
  const { sections } = normalizeMany(THREE(), OPTS);
  for (const s of sections) assert.match(s.id, /^[A-Za-z0-9]+-[A-Za-z0-9_-]+$/);
  assert.equal(new Set(sections.map((s) => s.id)).size, sections.length);
});
