// Day and time parsing. Pure functions, no dependencies (runs in browser and Node).

export const DAY_ORDER = ['M', 'T', 'W', 'Th', 'F', 'S'];

const COMPACT_TOKEN = { M: 'M', T: 'T', W: 'W', TH: 'Th', H: 'Th', F: 'F', S: 'S' };
const NAME_PREFIX = { MON: 'M', TUE: 'T', WED: 'W', THU: 'Th', FRI: 'F', SAT: 'S' };
const TBA_RE = /^\s*(tba|tbd|tbc|n\/?a|none|-+|—|–)?\s*$/i;

export function isTba(v) {
  return v == null || (typeof v === 'string' && TBA_RE.test(v));
}

/** "07:00 AM" | "7:00pm" | "13:30" | 420 -> { mins, assumed } or null. */
export function parseTime(input) {
  if (typeof input === 'number') {
    return Number.isFinite(input) && input >= 0 && input <= 1440
      ? { mins: Math.round(input), assumed: false }
      : null;
  }
  if (input == null) return null;
  const m = String(input).trim().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*([AaPp])?\.?\s*[Mm]?\.?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] || 0);
  const mer = m[3] ? m[3].toUpperCase() : null;
  if (min > 59 || h > 24) return null;
  if (mer) {
    if (h < 1 || h > 12) return null;
    h = mer === 'A' ? (h === 12 ? 0 : h) : (h === 12 ? 12 : h + 12);
    return { mins: h * 60 + min, assumed: false };
  }
  // No AM/PM: 13+ is 24-hour; 7-12 is read as morning/noon; below 7 is read as afternoon.
  if (h >= 13) return { mins: h * 60 + min, assumed: false };
  if (h >= 7) return { mins: h * 60 + min, assumed: true };
  return { mins: (h + 12) * 60 + min, assumed: true };
}

const TIME_SRC = '\\d{1,2}(?:[:.]\\d{2})?\\s*(?:[AaPp]\\.?\\s*[Mm]?\\.?)?';
const RANGE_SRC = `(${TIME_SRC})\\s*(?:-|–|—|to|TO)\\s*(${TIME_SRC})`;
const RANGE_RE = new RegExp(`^\\s*${RANGE_SRC}\\s*$`);
const SEGMENT_RE = new RegExp(`^\\s*([A-Za-z][A-Za-z,/ .&]*?)\\s*[,:]?\\s+${RANGE_SRC}\\s*$`);

/** "07:00 AM-08:30 AM" -> { start, end, assumed } or null. */
export function parseTimeRange(str) {
  const m = String(str ?? '').match(RANGE_RE);
  if (!m) return null;
  return resolveRange(m[1], m[2]);
}

function resolveRange(a, b) {
  let s = parseTime(a);
  const e = parseTime(b);
  if (!s || !e) return null;
  // "7-8 PM": borrow the end's AM/PM for a bare start when that keeps start < end.
  if (s.assumed && !e.assumed) {
    const mer = /[Pp]/.test(b) ? 'PM' : 'AM';
    const s2 = parseTime(`${String(a).trim()} ${mer}`);
    if (s2 && s2.mins < e.mins) s = s2;
  }
  return { start: s.mins, end: e.mins, assumed: s.assumed || e.assumed };
}

/** "TTH", "WF", "MWF", "Mon/Wed", ["W","F"] -> { days: ['T','Th'], unknown: [] } (sorted M..S). */
export function parseDays(input) {
  const set = new Set();
  const unknown = [];
  const parts = (Array.isArray(input) ? input : [input])
    .flatMap((x) => String(x ?? '').split(/[^A-Za-z]+/))
    .filter(Boolean);
  for (const part of parts) {
    const up = part.toUpperCase();
    if (/^(TH|M|T|W|H|F|S)+$/.test(up)) {
      for (const tok of up.match(/TH|M|T|W|H|F|S/g)) set.add(COMPACT_TOKEN[tok]);
    } else if (NAME_PREFIX[up.slice(0, 3)]) {
      set.add(NAME_PREFIX[up.slice(0, 3)]);
    } else {
      unknown.push(part);
    }
  }
  return { days: DAY_ORDER.filter((d) => set.has(d)), unknown };
}

const ASSUMED_NOTE = 'AM/PM missing, assumed';

function buildMeeting(daysVal, startVal, endVal) {
  const problems = [];
  const { days, unknown } = parseDays(daysVal);
  if (unknown.length) problems.push(`unknown day token(s): ${unknown.join(', ')}`);
  if (!days.length) problems.push('no recognizable days');
  let s = null;
  let e = null;
  if (startVal != null && endVal != null) {
    s = parseTime(startVal);
    e = parseTime(endVal);
    if (s && e && s.assumed && !e.assumed && typeof endVal === 'string') {
      const r = resolveRange(String(startVal), endVal);
      if (r) s = { mins: r.start, assumed: r.assumed };
    }
  }
  if (!s || !e) problems.push('unparseable start/end time');
  else if (e.mins <= s.mins) problems.push('end time is not after start time');
  if (problems.length) return { meeting: null, problems, assumed: false };
  return { meeting: { days, start: s.mins, end: e.mins }, problems: [], assumed: s.assumed || e.assumed };
}

function fromSegmentString(seg) {
  const m = seg.match(SEGMENT_RE);
  if (!m) return { meeting: null, problems: [`unparseable schedule text "${seg.trim()}"`], assumed: false };
  const r = resolveRange(m[2], m[3]);
  if (!r) return { meeting: null, problems: [`unparseable time in "${seg.trim()}"`], assumed: false };
  const out = buildMeeting(m[1], r.start, r.end);
  return { ...out, assumed: r.assumed };
}

function fromObject(o) {
  const daysVal = o.days ?? o.day ?? o.date ?? o.d;
  let startVal = o.start ?? o.start_time ?? o.startTime ?? o.from ?? o.begin;
  let endVal = o.end ?? o.end_time ?? o.endTime ?? o.to ?? o.finish;
  let assumedFromRange = false;
  if (startVal == null && endVal == null && (o.time ?? o.times) != null) {
    const r = parseTimeRange(o.time ?? o.times);
    if (!r) return { meeting: null, problems: [`unparseable time "${o.time ?? o.times}"`], assumed: false };
    startVal = r.start;
    endVal = r.end;
    assumedFromRange = r.assumed;
  }
  const out = buildMeeting(daysVal, startVal, endVal);
  return { ...out, assumed: out.assumed || assumedFromRange };
}

/**
 * Accepts every meeting encoding seen so far:
 *   "WF 07:00 AM-08:30 AM" | ["WF 07:00 AM-08:30 AM", ...] | [{day, start, end}] | {days:[..], start:420, end:480}
 * Returns { meetings: [{days,start,end}], problems: [string], tba: boolean }.
 */
export function parseMeetings(value) {
  const meetings = [];
  const problems = [];
  if (isTba(value) || (Array.isArray(value) && value.every(isTba))) {
    return { meetings, problems, tba: true };
  }
  const items = Array.isArray(value) ? value : [value];
  let assumedAny = false;
  for (const item of items) {
    if (isTba(item)) continue;
    const segs = typeof item === 'string' ? item.split(/\s*[;|]\s*/).filter(Boolean) : [item];
    for (const seg of segs) {
      const r = typeof seg === 'string' ? fromSegmentString(seg)
        : seg && typeof seg === 'object' ? fromObject(seg)
        : { meeting: null, problems: ['unsupported schedule entry'], assumed: false };
      if (r.meeting) { meetings.push(r.meeting); if (r.assumed) assumedAny = true; }
      problems.push(...r.problems);
    }
  }
  if (assumedAny) problems.push(ASSUMED_NOTE);
  return { meetings, problems, tba: false };
}

export function formatMins(mins) {
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const h12 = ((h24 + 11) % 12) + 1;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${h24 >= 12 ? 'PM' : 'AM'}`;
}
