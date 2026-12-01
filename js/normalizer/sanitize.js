// Privacy guard. The normalizer builds sections field-by-field (allow-list), and this scan is the second lock:
// if anything that looks like an internal id, user id or timestamp reaches the output, the import is blocked.

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const KEY_RE = /"(user_id|faculty_id|class_id|created_at|updated_at|is_encoder|is_approver|is_poster)"/;
const ISO_TS_RE = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/** Returns a list of human-readable findings; empty means clean. */
export function scanForLeaks(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  const findings = [];
  if (UUID_RE.test(text)) findings.push('UUID-like value found');
  const k = text.match(KEY_RE);
  if (k) findings.push(`private field name found: ${k[1]}`);
  if (ISO_TS_RE.test(text)) findings.push('ISO timestamp found');
  return findings;
}

/** Used by tools/make-fixtures.mjs: shrink a raw AMIS file to what the tests need, without private ids. */
export function scrubRawForFixture(json) {
  const scrubFacItem = (item) => {
    let obj = item;
    let wasString = false;
    if (typeof item === 'string') {
      try { obj = JSON.parse(item); wasString = true; } catch { return item; }
    }
    const user = obj?.faculty?.user;
    if (!user) return item;
    const slim = { faculty: { user: {
      first_name: user.first_name, middle_name: user.middle_name, last_name: user.last_name, formatted_name: user.formatted_name,
    } } };
    if (obj.type) slim.type = obj.type;
    if (obj.status) slim.status = obj.status;
    return wasString ? JSON.stringify(slim) : slim;
  };
  const walk = (node) => {
    if (Array.isArray(node)) return node.map(walk);
    if (node && typeof node === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(node)) {
        out[k] = (k === 'fac' || k === 'faculties') && Array.isArray(v) ? v.map(scrubFacItem) : walk(v);
      }
      return out;
    }
    return node;
  };
  return walk(json);
}
