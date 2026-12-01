// Maps arbitrary AMIS-ish row objects onto canonical field names.
// Known shapes resolve through exact aliases; unknown shapes use the fuzzy patterns and are flagged for review.

export const FIELD_ALIASES = {
  code: ['code', 'course_code', 'courseCode', 'course', 'subject_code', 'catalog_no', 'catalog_number'],
  title: ['title', 'course_title', 'courseTitle', 'course_name', 'name'],
  units: ['units', 'unit', 'credit', 'credits'],
  section: ['section', 'section_code', 'sectionCode', 'sec', 'class_section'],
  type: ['type', 'class_type', 'classType', 'component'],
  parentSection: ['lecture_section', 'parent', 'parent_section', 'parentSection', 'lec_section'],
  parentClassId: ['parent_class_id', 'parentClassId'],
  classId: ['class_id', 'classId'],
  meetings: ['dates', 'schedule', 'meetings', 'sched', 'days_times', 'meeting_times'],
  day: ['day', 'days'],
  start: ['start', 'start_time', 'startTime'],
  end: ['end', 'end_time', 'endTime'],
  time: ['time', 'times', 'time_range', 'hours'],
  room: ['room', 'rooms', 'venue', 'location'],
  faculty: ['fac', 'faculties', 'faculty', 'instructor', 'instructors', 'prof', 'professor'],
  max: ['max', 'capacity', 'max_slots', 'maxSlots', 'slots_total'],
  active: ['active', 'enrolled', 'enlisted', 'taken'],
  consent: ['consent'],
  status: ['status'],
  hide: ['hide', 'hidden', 'hiddenInAmis'],
  topic: ['activity', 'topic'],
};

// Only used by the generic adapter (unknown shapes). Order = priority.
const FUZZY = {
  code: [/^course.*(code|id|no)$/i, /^subj/i, /^course$/i],
  title: [/title/i, /course.*name/i, /descr/i],
  units: [/unit|credit/i],
  section: [/^sec(tion)?(\b|_|$)/i, /section/i],
  type: [/type|component|kind/i],
  parentSection: [/lec.*sec|parent|lecture/i],
  classId: [/class.*id/i],
  meetings: [/sched|meeting|dates?$/i],
  day: [/^days?$/i, /day/i],
  start: [/start|begin|from/i],
  end: [/end|finish|until/i],
  time: [/time|hours?/i],
  room: [/room|venue|loc|place/i],
  faculty: [/fac|instruct|prof|teach/i],
  max: [/max|cap|limit|total.*slot/i],
  active: [/active|enrol|taken/i],
  consent: [/consent/i],
  status: [/status/i],
  hide: [/hid/i],
  topic: [/topic|activity/i],
};

/** Read "a.b.c" (or a plain key) from an object. */
export function getPath(obj, path) {
  if (obj == null || path == null) return undefined;
  if (Object.prototype.hasOwnProperty.call(obj, path)) return obj[path];
  return String(path).split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

export function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** Choose a source key for each canonical field by looking at the keys present across rows. */
export function inferMapping(rows, { fuzzy = false } = {}) {
  const sample = rows.slice(0, 200).filter(isPlainObject);
  const keyCount = new Map();
  for (const r of sample) for (const k of Object.keys(r)) keyCount.set(k, (keyCount.get(k) || 0) + 1);
  const lower = new Map();
  for (const k of keyCount.keys()) if (!lower.has(k.toLowerCase())) lower.set(k.toLowerCase(), k);
  const used = new Set();
  const mapping = {};
  for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
    for (const a of aliases) {
      const k = lower.get(a.toLowerCase());
      if (k && !used.has(k)) { mapping[field] = k; used.add(k); break; }
    }
  }
  if (fuzzy) {
    for (const field of Object.keys(FIELD_ALIASES)) {
      if (mapping[field]) continue;
      for (const re of FUZZY[field] || []) {
        const k = [...keyCount.keys()].find((key) => !used.has(key) && re.test(key));
        if (k) { mapping[field] = k; used.add(k); break; }
      }
    }
  }
  return mapping;
}

/** row + mapping -> raw intermediate object keyed by canonical field names. */
export function mapRow(row, mapping) {
  const raw = {};
  for (const [field, key] of Object.entries(mapping)) raw[field] = getPath(row, key);
  return raw;
}

/** Fraction of rows that have a non-empty value under mapping.section. */
export function sectionCoverage(rows, mapping) {
  if (!mapping.section || !rows.length) return 0;
  const ok = rows.filter((r) => {
    const v = getPath(r, mapping.section);
    return v !== undefined && v !== null && String(v).trim() !== '';
  }).length;
  return ok / rows.length;
}
