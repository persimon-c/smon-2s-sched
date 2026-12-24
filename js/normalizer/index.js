// UPLB AMIS normalizer: public API. Pure ES module; works unchanged in the browser (Import JSON) and in Node (agent tools).
//
//   const { sections, report } = normalizeMany([{ name: 'CMSC.json', json }, ...], { facultyStyle: 'initial' });
//   if (!report.ok) show(report.issues);          // hard errors block the import
//   const legacy = toLegacyCatalog(sections);     // shape the current planner (COURSES_CATALOG) expects

import { identify } from './adapters.js';
import { IssueLog, buildEntry, dedupe, resolveParents } from './finalize.js';
import { scanForLeaks } from './sanitize.js';

export { parseTime, parseDays, parseMeetings, parseTimeRange, formatMins, DAY_ORDER } from './time.js';
export { extractFacultyNames, normalizeFacultyName, facultyMatchKey, facultyInitials } from './faculty.js?v=20261224b';
export { scanForLeaks, scrubRawForFixture } from './sanitize.js';
export { inferMapping, FIELD_ALIASES } from './fields.js';
export { makeId, normalizeCode } from './finalize.js';

export const SCHEMA_VERSION = 1;

/**
 * Trust summary for a canonical section list.
 * capacity.stale means every section reports active = 0: treat the counts as unavailable.
 */
export function catalogStatus(sections = [], issues = []) {
  let known = 0;
  let missing = 0;
  let zero = 0;
  let positive = 0;
  let full = 0;
  let meetingTotal = 0;
  let multiMeeting = 0;
  let facultySections = 0;
  const facultyNames = new Set();

  for (const section of sections || []) {
    const max = section?.slots?.max;
    const active = section?.slots?.active;
    if (max == null || active == null) {
      missing += 1;
    } else {
      known += 1;
      if (active > 0) positive += 1;
      else zero += 1;
      if (max > 0 && active >= max) full += 1;
    }
    const meetings = Array.isArray(section?.meetings) ? section.meetings : [];
    meetingTotal += meetings.length;
    if (meetings.length > 1) multiMeeting += 1;
    if (Array.isArray(section?.faculty) && section.faculty.length) {
      facultySections += 1;
      section.faculty.forEach((name) => facultyNames.add(name));
    }
  }

  const invalidMeetings = (issues || []).filter((issue) => issue.code === 'BAD_SCHEDULE').length;
  const duplicateMeetings = (issues || []).filter((issue) => issue.code === 'DUPLICATE_MEETING').length;
  const stale = known > 0 && positive === 0;

  return {
    capacity: {
      known,
      missing,
      zero,
      positive,
      full,
      stale,
      trustworthy: known > 0 && !stale,
    },
    meetings: {
      total: meetingTotal,
      multi: multiMeeting,
      invalid: invalidMeetings,
      duplicate: duplicateMeetings,
    },
    faculty: {
      sections: facultySections,
      names: facultyNames.size,
    },
  };
}

const DEFAULTS = {
  facultyStyle: 'initial',   // 'initial' -> "LAST, FIRST M."   'full' -> "LAST, FIRST MIDDLE"
  includeInactive: false,    // AMIS status other than Active is skipped unless true
  dropHidden: false,         // AMIS hide:true rows are KEPT and flagged (hiddenInAmis) unless true
  onConflict: 'keep-last',   // same section id, different data: 'keep-last' | 'keep-first'
  minConfidence: 0.5,        // below this, a file is refused and the caller should supply a manual mapping
  mappings: {},              // { [fileName]: { arrayPath, fields: { section: 'Sec', ... } } }
  unitsByCode: {},           // { 'SAS 1': 3 } fills units for courses whose export has none (some AMIS exports omit it)
};

/**
 * files: [{ name, json }]. Returns { sections, report }.
 * report.ok is false when there is any hard error or no sections at all (never a silent blank import).
 */
export function normalizeMany(files, options = {}) {
  const opts = { ...DEFAULTS, ...options };
  const issues = new IssueLog();
  const fileReports = [];
  const allEntries = [];
  let rowsRead = 0;
  let excludedInactive = 0;
  let excludedHidden = 0;
  let termId = null;

  for (const f of files) {
    const name = f.name || 'input.json';
    const manual = opts.mappings?.[name] || null;
    let hit = null;
    try { hit = identify(f.json, { manualMapping: manual }); } catch (err) {
      issues.add('error', 'PARSE_FAILURE', name, `Could not analyse this file: ${err.message}`);
    }
    if (!hit || (hit.confidence < opts.minConfidence && !manual)) {
      issues.add('error', 'UNRECOGNIZED_SHAPE', name,
        hit
          ? `Could not confidently find section rows (best guess "${hit.adapter}", confidence ${hit.confidence.toFixed(2)}). Provide a field mapping.`
          : 'No section rows found in this file. Provide a field mapping or add an adapter.');
      fileReports.push({ name, adapter: hit?.adapter ?? null, confidence: hit?.confidence ?? 0, rows: 0, sections: 0, needsReview: true, mapping: hit?.mapping ?? null, notes: hit?.notes ?? [] });
      continue;
    }
    if (hit.termId != null && termId == null) termId = hit.termId;
    if (hit.needsReview) {
      issues.add('warn', 'NEEDS_REVIEW', name, `Fields were guessed (confidence ${hit.confidence.toFixed(2)}). Check the mapping preview before relying on this import.`);
    }
    for (const n of hit.notes) issues.add('info', 'ADAPTER_NOTE', name, n);

    let kept = 0;
    for (const item of hit.rows) {
      rowsRead++;
      const entry = buildEntry(item, hit.mapping, name, opts, issues);
      if (!entry) continue;
      if (entry.skipped === 'inactive') { excludedInactive++; continue; }
      if (entry.skipped === 'hidden') { excludedHidden++; continue; }
      allEntries.push(entry);
      kept++;
    }
    fileReports.push({
      name, adapter: hit.adapter, confidence: Number(hit.confidence.toFixed(2)), rows: hit.rows.length, sections: kept,
      needsReview: hit.needsReview, mapping: hit.mapping, arrayPath: hit.arrayPath ?? null, notes: hit.notes,
    });
  }

  const dd = dedupe(allEntries, opts, issues);
  if (dd.duplicatesRemoved) {
    issues.add('info', 'DUPLICATES_REMOVED', null, `${dd.duplicatesRemoved} exact duplicate row(s) removed`);
  }
  const links = resolveParents(dd.entries, issues);
  const sections = dd.entries.map((e) => e.section);

  // Units: some exports (e.g. SAS 1) carry no units at all. Fill from the override map or warn once per course.
  const missingUnits = new Set();
  for (const s of sections) {
    if (s.units != null) continue;
    const fill = opts.unitsByCode?.[s.code];
    if (fill != null) s.units = Number(fill);
    else missingUnits.add(s.code);
  }
  for (const code of missingUnits) {
    issues.add('warn', 'MISSING_UNITS', null, `${code}: this export has no units. Unit totals will count it as 0 until you set units (option unitsByCode, e.g. { "${code}": 3 }).`);
  }

  const leaks = scanForLeaks(sections);
  for (const l of leaks) issues.add('error', 'PRIVATE_DATA_LEAK', null, `Output blocked: ${l}`);
  if (!sections.length && !issues.errors.length) {
    issues.add('error', 'EMPTY_RESULT', null, 'No sections were produced from the provided files.');
  }

  const perCourse = {};
  for (const s of sections) {
    const c = (perCourse[s.code] ||= { sections: 0, lec: 0, lab: 0, other: 0, noSchedule: 0 });
    c.sections++;
    if (s.type === 'LEC') c.lec++; else if (s.type === 'LAB') c.lab++; else c.other++;
    if (!s.meetings.length) c.noSchedule++;
  }

  const status = catalogStatus(sections, issues.items);
  const report = {
    ok: issues.errors.length === 0 && sections.length > 0,
    termId,
    files: fileReports,
    totals: {
      rowsRead,
      sections: sections.length,
      courses: Object.keys(perCourse).length,
      duplicatesRemoved: dd.duplicatesRemoved,
      conflicts: dd.conflicts,
      excludedInactive,
      excludedHidden,
      hiddenInAmis: sections.filter((s) => s.hiddenInAmis).length,
      noSchedule: sections.filter((s) => !s.meetings.length).length,
      parentsInferred: links.inferred,
      labsWithoutLecture: links.unresolved,
      meetings: status.meetings.total,
      multiMeetingSections: status.meetings.multi,
      invalidMeetings: status.meetings.invalid,
      duplicateMeetingSections: status.meetings.duplicate,
    },
    catalogStatus: status,
    perCourse,
    issues: issues.items,
  };
  return { sections, report };
}

/** Convenience for a single JSON object. */
export function normalizeAmis(json, options = {}) {
  return normalizeMany([{ name: options.name || 'input.json', json }], options);
}

/** What gets written to data/catalog.1262.json. Deterministic (no timestamps) so git diffs stay meaningful. */
export function toCatalogFile(sections, { termId = 1262, sources = [] } = {}) {
  return { schema: SCHEMA_VERSION, termId, sources, sections };
}

const DEFAULT_PALETTE = ['blue', 'emerald', 'purple', 'amber', 'rose', 'teal', 'pink', 'indigo', 'cyan'];

/**
 * Canonical sections -> the COURSES_CATALOG shape the current planner uses.
 * Colors follow first-appearance order unless overridden. defaultChecked/defaultLock are neutral here;
 * personal preferences live in presets/smon.json, not in the catalog.
 * Sections without a usable schedule are left out (they cannot be placed on a grid); all meetings are kept in
 * `meetings`, with later blocks duplicated in `extraMeetings` for older callers.
 */
export function toLegacyCatalog(sections, { colors = {}, palette = DEFAULT_PALETTE } = {}) {
  const byCode = new Map();
  for (const s of sections) {
    if (!byCode.has(s.code)) byCode.set(s.code, []);
    byCode.get(s.code).push(s);
  }
  let i = 0;
  const courses = [];
  for (const [code, secs] of byCode) {
    const lead = secs.find((s) => s.type === 'LEC') || secs[0];
    const color = colors[code] || palette[i % palette.length];
    i++;
    courses.push({
      code,
      title: lead.title,
      units: lead.units ?? 0,
      consent: lead.consent || 'N',
      color,
      defaultChecked: true,
      defaultLock: 'ANY',
      sections: secs.filter((s) => s.meetings.length).map((s) => {
        const m = s.meetings[0];
        const out = {
          id: s.id,
          courseCode: code,
          units: s.units ?? lead.units ?? 0,
          section: s.section,
          type: s.type,
          parent: s.parentSection,
          days: m.days,
          start: m.start,
          end: m.end,
          room: s.room || 'TBA',
          slots: `${s.slots.active ?? 0}/${s.slots.max ?? '?'}`,
          slotsActive: s.slots.active ?? null,
          slotsMax: s.slots.max ?? null,
          consent: s.consent || 'N',
          faculty: s.faculty.length ? s.faculty.join(' / ') : 'TBA',
          facultyList: [...s.faculty],
          meetings: s.meetings.map((meeting) => ({ days: [...meeting.days], start: meeting.start, end: meeting.end })),
        };
        if (s.topic) out.topic = s.topic;
        if (s.meetings.length > 1) out.extraMeetings = s.meetings.slice(1);
        if (s.hiddenInAmis) out.hiddenInAmis = true;
        return out;
      }),
    });
  }
  return courses;
}

/** Added / removed / changed sections between two canonical section lists (for the agent's changelog). */
export function diffCatalogs(oldSections, newSections) {
  const oldMap = new Map(oldSections.map((s) => [s.id, s]));
  const newMap = new Map(newSections.map((s) => [s.id, s]));
  const added = newSections.filter((s) => !oldMap.has(s.id)).map((s) => s.id);
  const removed = oldSections.filter((s) => !newMap.has(s.id)).map((s) => s.id);
  const changed = [];
  for (const [id, n] of newMap) {
    const o = oldMap.get(id);
    if (!o) continue;
    const fields = [];
    if (JSON.stringify(o.meetings) !== JSON.stringify(n.meetings)) fields.push('meetings');
    if (o.room !== n.room) fields.push('room');
    if (o.slots.max !== n.slots.max) fields.push('slots.max');
    if (o.slots.active !== n.slots.active) fields.push('slots.active');
    if ((o.consent || 'N') !== (n.consent || 'N')) fields.push('consent');
    if (JSON.stringify(o.faculty) !== JSON.stringify(n.faculty)) fields.push('faculty');
    if (o.parentSection !== n.parentSection) fields.push('parentSection');
    if (fields.length) changed.push({ id, fields });
  }
  return { added, removed, changed };
}
