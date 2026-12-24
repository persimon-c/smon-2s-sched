// Faculty extraction. Output is DISPLAY NAMES ONLY: no user ids, no timestamps, no role flags.

const NONE_RE = /^(tba|tbd|n\/?a|none|-+)$/i;

/** Canonical display text: uppercase, single spaces, no space before commas. */
export function normalizeFacultyName(value) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  return text.toUpperCase().replace(/\s*,\s*/g, ', ');
}

/**
 * Display-only initials: "ALAGAD, KRISTINE RELOVA" -> "K.R.A.".
 * Multiple names separated by " / " are formatted individually; TBA passes through.
 */
export function facultyInitials(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  if (NONE_RE.test(text)) return text;
  return text
    .split(/\s+\/\s+/)
    .map((part) => {
      const raw = part.trim();
      if (!raw) return '';
      if (NONE_RE.test(raw)) return raw;
      const hasComma = raw.includes(',');
      const [lastPart, givenPart = ''] = hasComma ? raw.split(/\s*,\s*/, 2) : ['', raw];
      const ordered = hasComma ? `${givenPart} ${lastPart}` : givenPart;
      return ordered
        .split(/[^\p{L}]+/u)
        .filter(Boolean)
        .map((token) => `${token[0].toUpperCase()}.`)
        .join('');
    })
    .filter(Boolean)
    .join(' / ');
}

/**
 * Match key that survives "LAST, FIRST M." vs "LAST, FIRST MIDDLE" differences.
 * "ALAGAD, KRISTINE R." and "ALAGAD, KRISTINE RELOVA" -> "ALAGAD|KRISTINE".
 */
export function facultyMatchKey(value) {
  const display = normalizeFacultyName(value);
  if (!display || NONE_RE.test(display)) return '';
  const name = display.replace(/\./g, '');
  const [last, rest = ''] = name.split(',');
  const first = rest.trim().split(/\s+/)[0] || '';
  return `${last.trim()}|${first}`;
}

/**
 * value may be: [] | ["{\"id\":..., \"faculty\":{\"user\":{...}}}"] (stringified JSON, as in SAS1) |
 * [{...}] | "DELA CRUZ, JUAN" | { first_name, last_name } ...
 * style: 'initial' -> "LAST, FIRST M."   'full' -> "LAST, FIRST MIDDLE"
 */
export function extractFacultyNames(value, { style = 'initial' } = {}) {
  const out = [];
  const visit = (item) => {
    if (item == null) return;
    if (Array.isArray(item)) { item.forEach(visit); return; }
    if (typeof item === 'string') {
      const t = item.trim();
      if (!t) return;
      if (t[0] === '{' || t[0] === '[') {
        try { visit(JSON.parse(t)); return; } catch { /* not JSON: treat as plain text */ }
      }
      if (NONE_RE.test(t)) return;
      const name = normalizeFacultyName(t);
      if (name) out.push(name);
      return;
    }
    if (typeof item === 'object') {
      if (item.status && !/^active$/i.test(String(item.status))) return;
      const n = nameFromObject(item, style, 0);
      if (n) out.push(n);
    }
  };
  visit(value);
  return [...new Set(out)];
}

function nameFromObject(o, style, depth) {
  if (!o || typeof o !== 'object' || depth > 5) return null;
  if (o.first_name || o.last_name) return formatName(o, style);
  if (typeof o.formatted_name === 'string' && o.formatted_name.trim()) return normalizeFacultyName(o.formatted_name);
  for (const k of ['name', 'full_name', 'fullName', 'faculty_name', 'instructor']) {
    if (typeof o[k] === 'string' && o[k].trim()) return normalizeFacultyName(o[k]);
  }
  for (const v of Object.values(o)) {
    if (v && typeof v === 'object') {
      const n = nameFromObject(v, style, depth + 1);
      if (n) return n;
    }
  }
  return null;
}

function formatName(o, style) {
  const last = String(o.last_name || '').trim();
  const first = String(o.first_name || '').trim();
  const mid = String(o.middle_name || '').trim();
  const midPart = !mid ? '' : style === 'full' ? ` ${mid}` : ` ${mid[0].toUpperCase()}.`;
  const given = `${first}${midPart}`.trim();
  return normalizeFacultyName(last ? `${last}, ${given}` : given);
}
