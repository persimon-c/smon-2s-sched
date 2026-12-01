#!/usr/bin/env node
// Changelog between two catalogs (what the agent should report after a re-scrape).
//   node tools/diff-catalog.mjs data/catalog.1262.json new-catalog.json [--json]
import { readFileSync } from 'node:fs';
import { diffCatalogs } from '../js/normalizer/index.js';

const [a, b, ...rest] = process.argv.slice(2);
if (!a || !b) { console.error('Usage: node tools/diff-catalog.mjs <old.json> <new.json> [--json]'); process.exit(2); }
const d = diffCatalogs(JSON.parse(readFileSync(a, 'utf8')).sections, JSON.parse(readFileSync(b, 'utf8')).sections);
if (rest.includes('--json')) { console.log(JSON.stringify(d, null, 2)); process.exit(0); }
console.log(`Added ${d.added.length}, removed ${d.removed.length}, changed ${d.changed.length}`);
for (const id of d.added) console.log(`  + ${id}`);
for (const id of d.removed) console.log(`  - ${id}`);
for (const c of d.changed) console.log(`  ~ ${c.id}  (${c.fields.join(', ')})`);
process.exit(d.added.length + d.removed.length + d.changed.length ? 1 : 0);
