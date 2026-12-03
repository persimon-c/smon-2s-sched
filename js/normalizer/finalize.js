// Shared pipeline stages applied to every adapter's rows.
//
// Canonical section (the ONLY thing that leaves the normalizer; built field-by-field, so nothing private can leak):
// { id, code, title, units, section, type, parentSection, meetings:[{days,start,end}], room, faculty:[names],
//   slots:{max,active}, consent, status, topic?, hiddenInAmis?, source }

import { mapRow } from './fields.js';
import { parseMeetings, isTba } from './time.js';
import { extractFacultyNames } from './faculty.js';

export class IssueLog {
  constructor() { this.items = []; }
  add(level, code, file, message, row = null) { this.items.push({ level, code, file, row, message }); }
  get errors() { return this.items.filter((i) => i.level === 'error'); }
  get warnings() { return this.items.filter((i) => i.level === 'warn'); }
}

const str = (v) => (v == null ? '' : String(v).trim());

export function normalizeCode(value) {
  const t = str(value).replace(/\+/g, ' ').replace(/\s+/g, ' ');
  const m = t.match(/^([A-Za-z]+)\s*(\d[\w.]*)$/);
  return m ? `${m[1].toUpperCase()} ${m[2]}` : t;
}

export function makeId(code, section) {
  const c = code.replace(/[^A-Za-z0-9]+/g, '');
  const s = section.replace(/[^A-Za-z0-9_-]+/g, '_');
  return `${c}-${s}`;
}

function toNumber(v) {
  if (v == null || v === '') return null;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

function normalizeType(v) {
  const t = str(v).toUpperCase();
  if (!t) return { type: 'LEC', raw: null };
  if (/^LEC/.test(t)) return { type: 'LEC', raw: t };
  if (/^LAB/.test(t)) return { type: 'LAB', raw: t };
  return { type: 'OTHER', raw: t };
}

function truthy(v) {
  if (typeof v === 'string') return /^(true|yes|y|1)$/i.test(v.trim());
  return Boolean(v);
}

/**
 * One adapter row -> { section, internal } or null (row skipped).
 * `internal` carries values needed only for parent linking (class ids); they are not copied to the output.
 */
export function buildEntry({ row, codeFallback }, mapping, file, opts, issues) {
  const raw = mapRow(row, mapping);
  const code = normalizeCode(raw.code ?? codeFallback);
  const sectionName = str(raw.section);
  const label = `${code || '?'} ${sectionName || '?'}`.trim();

  if (!code) { issues.add('error', 'MISSING_CODE', file, 'Row has no course code', label); return null; }
  if (!sectionName) { issues.add('warn', 'MISSING_SECTION', file, 'Row skipped: no section name', label); return null; }

  const status = str(raw.status) || 'Active';
  if (!/^active$/i.test(status) && !opts.includeInactive) {
    issues.add('info', 'EXCLUDED_INACTIVE', file, `Skipped: status is "${status}"`, label);
    return { skipped: 'inactive' };
  }
  const hidden = truthy(raw.hide);
  if (hidden && opts.dropHidden) {
    issues.add('info', 'EXCLUDED_HIDDEN', file, 'Skipped: hidden in AMIS', label);
    return { skipped: 'hidden' };
  }

  // Meetings: a single field (string / array / objects) or separate day + time fields.
  let meetingSource = raw.meetings;
  if (meetingSource === undefined || meetingSource === null) {
    meetingSource = raw.day !== undefined || raw.start !== undefined || raw.time !== undefined
      ? { day: raw.day, start: raw.start, end: raw.end, time: raw.time }
      : null;
  }
  const mt = parseMeetings(meetingSource);
  for (const p of mt.problems) {
    issues.add(p.startsWith('AM/PM') ? 'info' : 'warn', p.startsWith('AM/PM') ? 'ASSUMED_MERIDIEM' : 'BAD_SCHEDULE', file, p, label);
  }
  if (!mt.meetings.length) {
    issues.add('warn', 'NO_SCHEDULE', file, mt.tba ? 'No schedule (TBA); kept but cannot be placed on the grid' : 'No usable schedule; kept but cannot be placed on the grid', label);
  }
  const seenMeetings = new Set();
  const meetings = [];
  let duplicateMeetings = 0;
  for (const meeting of mt.meetings) {
    const key = `${meeting.days.join(',')}|${meeting.start}|${meeting.end}`;
    if (seenMeetings.has(key)) { duplicateMeetings += 1; continue; }
    seenMeetings.add(key);
    meetings.push(meeting);
  }
  if (duplicateMeetings) {
    issues.add('warn', 'DUPLICATE_MEETING', file, `${duplicateMeetings} duplicate meeting(s) removed`, label);
  }

  const { type, raw: rawType } = normalizeType(raw.type);
  const roomVal = Array.isArray(raw.room) ? raw.room.filter((x) => !isTba(x)).join(', ') : str(raw.room);
  const topic = str(raw.topic);

  const section = {
    id: makeId(code, sectionName),
    code,
    title: str(raw.title),
    units: toNumber(raw.units),
    section: sectionName,
    type,
    parentSection: null,
    meetings,
    room: isTba(roomVal) ? '' : roomVal,
    faculty: extractFacultyNames(raw.faculty, { style: opts.facultyStyle }),
    slots: { max: toNumber(raw.max), active: toNumber(raw.active) },
    consent: str(raw.consent) || 'N',
    status,
    source: file,
  };
  if (type === 'OTHER' && rawType) section.rawType = rawType;
  if (topic) section.topic = topic;
  if (hidden) section.hiddenInAmis = true;

  const internal = {
    classId: str(raw.classId),
    parentClassId: str(raw.parentClassId),
    parentRaw: str(raw.parentSection),
  };
  return { section, internal };
}

/** Merge entries by id. Identical repeats are dropped; conflicting ones follow opts.onConflict. */
export function dedupe(entries, opts, issues) {
  const byId = new Map();
  const out = [];
  let duplicatesRemoved = 0;
  let conflicts = 0;
  for (const entry of entries) {
    const key = entry.section.id;
    if (!byId.has(key)) { byId.set(key, out.length); out.push(entry); continue; }
    const idx = byId.get(key);
    const prev = out[idx];
    // compare on pre-parent-resolution content (parentRaw), which is what the files actually disagree on
    const same = JSON.stringify([prev.section.type, prev.section.meetings, prev.section.room, prev.section.slots.max, prev.internal.parentRaw, prev.internal.parentClassId])
      === JSON.stringify([entry.section.type, entry.section.meetings, entry.section.room, entry.section.slots.max, entry.internal.parentRaw, entry.internal.parentClassId]);
    if (same) { duplicatesRemoved++; continue; }
    conflicts++;
    const label = `${entry.section.code} ${entry.section.section}`;
    if (opts.onConflict === 'keep-first') {
      issues.add('warn', 'CONFLICT', entry.section.source, `Same section appears twice with different data; kept the first (${prev.section.source})`, label);
    } else {
      out[idx] = entry;
      issues.add('warn', 'CONFLICT', entry.section.source, `Same section appears twice with different data; kept the later one (replaced ${prev.section.source})`, label);
    }
  }
  return { entries: out, duplicatesRemoved, conflicts };
}

/** Link labs/others to their lecture via class id, explicit section name, numeric id, or the "A-1L" naming pattern. */
export function resolveParents(entries, issues) {
  const byClassId = new Map();
  const byCourseSection = new Map();
  for (const { section, internal } of entries) {
    if (internal.classId) byClassId.set(internal.classId, section);
    byCourseSection.set(`${section.code}|${section.section.toUpperCase()}`, section);
  }
  let inferred = 0;
  let unresolved = 0;
  for (const { section, internal } of entries) {
    const label = `${section.code} ${section.section}`;
    let parent = null;
    if (internal.parentClassId && byClassId.has(internal.parentClassId)) {
      parent = byClassId.get(internal.parentClassId);
    } else if (internal.parentRaw) {
      parent = byCourseSection.get(`${section.code}|${internal.parentRaw.toUpperCase()}`)
        || (byClassId.has(internal.parentRaw) ? byClassId.get(internal.parentRaw) : null);
      if (!parent) issues.add('warn', 'PARENT_NOT_FOUND', section.source, `Parent "${internal.parentRaw}" is not a section of ${section.code}`, label);
    }
    if (!parent && section.type === 'LAB') {
      const guess = section.section.match(/^(.+?)[-_ ]?\d+[A-Za-z]?L?$/);
      const cand = guess ? byCourseSection.get(`${section.code}|${guess[1].toUpperCase()}`) : null;
      if (cand && cand !== section && cand.type !== 'LAB') {
        parent = cand;
        inferred++;
        issues.add('info', 'PARENT_INFERRED', section.source, `Lecture inferred from the section name (${cand.section})`, label);
      } else if (!internal.parentRaw && !internal.parentClassId) {
        unresolved++;
        issues.add('warn', 'LAB_WITHOUT_LECTURE', section.source, 'Lab has no linked lecture; auto-pairing will not work for it', label);
      }
    }
    section.parentSection = parent && parent !== section ? parent.section : null;
  }
  return { inferred, unresolved };
}
