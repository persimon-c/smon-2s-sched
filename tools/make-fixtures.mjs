#!/usr/bin/env node
// Usage: node tools/make-fixtures.mjs <rawDir> [outDir=tests/fixtures]
// Copies raw AMIS exports into a repo-safe form: keeps the exact SHAPE (including stringified `fac` blobs)
// but removes faculty user ids, internal ids and timestamps. Never commit the raw files themselves.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { scrubRawForFixture, scanForLeaks } from '../js/normalizer/index.js';

const [rawDir, outDir = 'tests/fixtures'] = process.argv.slice(2);
if (!rawDir) { console.error('Usage: node tools/make-fixtures.mjs <rawDir> [outDir]'); process.exit(2); }
mkdirSync(outDir, { recursive: true });
let bad = 0;

// Real AMIS class ids -> 1..n. Lab-to-lecture links (parent_class_id -> class_id) keep working.
function anonymizeClassIds(json) {
  const map = new Map();
  const next = (v) => { if (v == null) return v; if (!map.has(v)) map.set(v, map.size + 1); return map.get(v); };
  const walk = (node) => {
    if (Array.isArray(node)) return node.map(walk);
    if (node && typeof node === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(node)) out[k] = (k === 'class_id' || k === 'parent_class_id') ? next(v) : walk(v);
      return out;
    }
    return node;
  };
  return walk(json);
}
for (const file of readdirSync(rawDir).filter((f) => f.endsWith('.json'))) {
  const clean = anonymizeClassIds(scrubRawForFixture(JSON.parse(readFileSync(join(rawDir, file), 'utf8'))));
  const text = JSON.stringify(clean);
  // class ids were remapped to small sequential numbers above, so their key names are allowed here;
  // everything else (user ids, UUIDs, timestamps) must be gone.
  const findings = scanForLeaks(text.replace(/"(parent_)?class_id"/g, '"cid"'));
  if (findings.length) { console.error(`✗ ${file}: ${findings.join('; ')}`); bad++; continue; }
  writeFileSync(join(outDir, file), JSON.stringify(clean));
  console.log(`✓ ${file} -> ${join(outDir, file)} (${text.length} bytes)`);
}
process.exit(bad ? 1 : 0);
