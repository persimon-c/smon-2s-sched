// Adapters answer one question: "where are the section rows in this JSON, and how confident am I?"
// Everything after that (time parsing, parents, dedupe, ids) is shared in finalize.js.
//
// detect(json) -> null | { adapter, confidence, rows: [{ row, codeFallback, group }], mapping, needsReview, notes[] }

import { inferMapping, isPlainObject, sectionCoverage, getPath } from './fields.js';

const FLAT_KEYS = ['out', 'data', 'results', 'items', 'rows', 'classes', 'sections', 'courses'];

function decodeKeyAsCode(key) {
  // keys like "sas+1" or "CMSC 128" -> "sas 1" / "CMSC 128"
  return String(key).replace(/\+/g, ' ').trim();
}

function rowsOf(arr, extra = {}) {
  return arr.filter(isPlainObject).map((row) => ({ row, ...extra }));
}

/** Does this array look like section rows? Returns a mapping or null. */
function sectionMapping(arr, { codeFallback = null, fuzzy = false } = {}) {
  const objs = arr.filter(isPlainObject);
  if (!objs.length || objs.length < arr.length * 0.8) return null;
  const mapping = inferMapping(objs, { fuzzy });
  if (!mapping.section) return null;
  if (!mapping.code && !codeFallback) return null;
  if (sectionCoverage(objs, mapping) < 0.7) return null;
  return mapping;
}

/** Already-normalized catalog from this project ({ schema, sections: [...] }). */
const canonicalAdapter = {
  name: 'canonical',
  detect(json) {
    if (!isPlainObject(json) || !Array.isArray(json.sections) || json.schema == null) return null;
    const rows = json.sections.filter((s) => isPlainObject(s) && Array.isArray(s.meetings));
    if (!rows.length) return null;
    const mapping = { ...inferMapping(rows), max: 'slots.max', active: 'slots.active' };
    return { adapter: 'canonical', confidence: 1, rows: rowsOf(rows), mapping, needsReview: false, notes: [], termId: json.termId };
  },
};

/** CMSC-style: { termId, courses: { "CMSC 128": [rows...], ... } }; the course code is the object key. */
const courseMapAdapter = {
  name: 'courseMap',
  detect(json) {
    if (!isPlainObject(json) || !isPlainObject(json.courses)) return null;
    const entries = Object.entries(json.courses).filter(([, v]) => Array.isArray(v));
    if (!entries.length) return null;
    const rows = [];
    let mapping = null;
    for (const [key, arr] of entries) {
      const m = sectionMapping(arr, { codeFallback: key });
      if (!m) return null;
      mapping = mapping || m;
      rows.push(...rowsOf(arr, { codeFallback: decodeKeyAsCode(key), group: key }));
    }
    return { adapter: 'courseMap', confidence: 0.95, rows, mapping, needsReview: false, notes: [], termId: json.termId };
  },
};

/** JAP-style: { count, out: [rows...] }, also a bare array or { data|results|items|rows: [...] }. */
const flatRowsAdapter = {
  name: 'flatRows',
  detect(json) {
    if (Array.isArray(json)) {
      const m = sectionMapping(json);
      return m ? { adapter: 'flatRows', confidence: 0.8, rows: rowsOf(json), mapping: m, needsReview: false, notes: [] } : null;
    }
    if (!isPlainObject(json)) return null;
    for (const k of FLAT_KEYS) {
      if (Array.isArray(json[k])) {
        const m = sectionMapping(json[k]);
        if (m) {
          return { adapter: 'flatRows', confidence: k === 'out' ? 0.92 : 0.88, rows: rowsOf(json[k], { group: k }), mapping: m, needsReview: false, notes: [], termId: json.termId };
        }
      }
    }
    return null;
  },
};

/** AMIS student classes API: { classes: { data: [rows...] } } (Laravel paginator; exact course via course_id). */
const amisClassesAdapter = {
  name: 'amisClasses',
  detect(json) {
    const arr = json && json.classes && json.classes.data;
    if (!Array.isArray(arr) || !arr.length) return null;
    const mapping = {
      code: 'course_code',
      title: 'course.title',
      units: 'credit',
      section: 'section',
      type: 'type',
      classId: 'id',
      parentClassId: 'parent_class_id',
      meetings: 'class_dates',
      room: 'facility_id',
      faculty: 'faculties',
      max: 'max_class_size',
      active: 'active_class_size',
      consent: 'consent',
      status: 'status',
      topic: 'activity',
    };
    const termId = arr.find((r) => r && r.term_id != null)?.term_id ?? null;
    return { adapter: 'amisClasses', confidence: 0.96, rows: rowsOf(arr, { group: 'classes.data' }), mapping, needsReview: false, notes: [], termId };
  },
};

/** SAS-style: { "sas+1": [rows...], "sas": [rows...] }, arbitrary keys holding row arrays (often duplicates). */
const keyedArraysAdapter = {
  name: 'keyedArrays',
  detect(json) {
    if (!isPlainObject(json)) return null;
    const rows = [];
    const keys = [];
    let mapping = null;
    for (const [key, arr] of Object.entries(json)) {
      if (!Array.isArray(arr) || !arr.length) continue;
      const m = sectionMapping(arr, { codeFallback: key });
      if (!m) continue;
      mapping = mapping || m;
      keys.push(key);
      rows.push(...rowsOf(arr, { codeFallback: decodeKeyAsCode(key), group: key }));
    }
    if (!rows.length) return null;
    const notes = keys.length > 1 ? [`rows found under ${keys.length} keys (${keys.join(', ')}); exact repeats are removed`] : [];
    return { adapter: 'keyedArrays', confidence: 0.85, rows, mapping, needsReview: false, notes };
  },
};

/** Last resort: walk the JSON, find the best array of section-like objects, guess field names. Always needs review. */
const genericAdapter = {
  name: 'generic',
  detect(json) {
    let best = null;
    const walk = (node, path, depth) => {
      if (depth > 5 || node == null || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        const last = [...path].reverse().find((p) => typeof p === 'string') || null;
        const mapping = sectionMapping(node, { codeFallback: last, fuzzy: true });
        if (mapping) {
          const score = Object.keys(mapping).length;
          if (!best || score > best.score || (score === best.score && node.length > best.len)) {
            best = { path: path.join('.'), mapping, score, len: node.length, arr: node, last };
          }
        }
        // arrays of arrays/objects can still contain nested sections
        node.slice(0, 50).forEach((child, i) => walk(child, [...path, i], depth + 1));
        return;
      }
      for (const [k, v] of Object.entries(node)) walk(v, [...path, k], depth + 1);
    };
    walk(json, [], 0);
    if (!best) return null;
    const confidence = Math.min(0.75, 0.3 + best.score * 0.035);
    const notes = [`best guess: array at "${best.path || '(root)'}" with ${best.len} rows`];
    if (!best.mapping.code) notes.push(`no course-code field found; using "${best.last}" as the code`);
    return {
      adapter: 'generic',
      confidence,
      rows: rowsOf(best.arr, { codeFallback: best.mapping.code ? null : decodeKeyAsCode(best.last || 'UNKNOWN'), group: best.path }),
      mapping: best.mapping,
      arrayPath: best.path,
      needsReview: true,
      notes,
    };
  },
};

export const ADAPTERS = [canonicalAdapter, courseMapAdapter, flatRowsAdapter, amisClassesAdapter, keyedArraysAdapter, genericAdapter];

/**
 * Pick the adapter for one file. If the caller supplies a manual mapping
 * ({ arrayPath, fields: { section: 'Sec', code: 'Course', ... } }) it wins over detection.
 */
export function identify(json, { manualMapping = null } = {}) {
  if (manualMapping) {
    const arr = manualMapping.arrayPath ? getPath(json, manualMapping.arrayPath) : json;
    if (!Array.isArray(arr)) return null;
    return {
      adapter: 'manual',
      confidence: 1,
      rows: rowsOf(arr, { group: manualMapping.arrayPath || '' }),
      mapping: manualMapping.fields,
      needsReview: false,
      notes: ['using manual field mapping'],
    };
  }
  let best = null;
  for (const a of ADAPTERS) {
    const hit = a.detect(json);
    if (hit && (!best || hit.confidence > best.confidence)) best = hit;
  }
  return best;
}
