#!/usr/bin/env node
// Normalize raw AMIS JSON exports into data/catalog.1262.json (+ a machine-readable report).
//
//   node tools/normalize.mjs data/raw/*.json \
//        --out data/catalog.1262.json --report data/report.json --overrides data/overrides.json
//
// Options
//   --out <file>          catalog output (default data/catalog.1262.json)
//   --report <file>       write the full validation report as JSON
//   --overrides <file>    { "units": { "SAS 1": 3 }, "mappings": { "file.json": { arrayPath, fields } } }
//   --map <name>=<file>   manual field mapping for one input file (same shape as overrides.mappings entries)
//   --term <n>            term id when the inputs do not carry one (default 1262)
//   --faculty initial|full
//   --include-inactive    keep AMIS rows whose status is not Active
//   --drop-hidden         drop AMIS rows with hide:true (default: keep and flag)
//   --on-conflict keep-last|keep-first
//   --strict              exit 1 on warnings too (default: only on errors)
//   --dry-run             analyse and print only; write nothing
//
// Exit codes: 0 ok, 1 blocked (errors, or warnings under --strict), 2 bad usage.
// Raw inputs are never copied into the output: only the sanitized canonical sections are written.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { normalizeMany, toCatalogFile, formatMins } from '../js/normalizer/index.js';

const argv = process.argv.slice(2);
const inputs = [];
const o = { out: 'data/catalog.1262.json', term: 1262, faculty: 'initial', maps: {} };
const flags = new Set();
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  const val = () => { if (i + 1 >= argv.length) { console.error(`Missing value for ${a}`); process.exit(2); } return argv[++i]; };
  if (a === '--out') o.out = val();
  else if (a === '--report') o.report = val();
  else if (a === '--overrides') o.overrides = val();
  else if (a === '--term') o.term = Number(val());
  else if (a === '--faculty') o.faculty = val();
  else if (a === '--on-conflict') o.onConflict = val();
  else if (a === '--map') { const [n, f] = val().split('='); o.maps[n] = f; }
  else if (['--include-inactive', '--drop-hidden', '--strict', '--dry-run'].includes(a)) flags.add(a);
  else if (a.startsWith('--')) { console.error(`Unknown option ${a}`); process.exit(2); }
  else inputs.push(a);
}
if (!inputs.length) { console.error('Usage: node tools/normalize.mjs <files...> [options]  (see header of this file)'); process.exit(2); }

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const overrides = o.overrides ? readJson(o.overrides) : {};
const mappings = { ...(overrides.mappings || {}) };
for (const [name, file] of Object.entries(o.maps)) mappings[name] = readJson(file);

const files = [];
for (const p of inputs) {
  try { files.push({ name: basename(p), json: readJson(p) }); }
  catch (err) { console.error(`✗ ${p}: ${err.message}`); process.exit(1); }
}

const { sections, report } = normalizeMany(files, {
  facultyStyle: o.faculty,
  includeInactive: flags.has('--include-inactive'),
  dropHidden: flags.has('--drop-hidden'),
  ...(o.onConflict ? { onConflict: o.onConflict } : {}),
  unitsByCode: overrides.units || {},
  mappings,
});

// ---- human summary ----
console.log('\nFiles');
for (const f of report.files) {
  const flag = f.needsReview ? '  ⚠ needs review' : '';
  console.log(`  ${f.name.padEnd(28)} ${String(f.adapter ?? 'UNRECOGNIZED').padEnd(12)} conf ${String(f.confidence).padEnd(4)}  rows ${String(f.rows).padStart(3)} → sections ${String(f.sections).padStart(3)}${flag}`);
  if (f.needsReview && f.mapping) console.log(`    guessed mapping: ${JSON.stringify(f.mapping)}${f.arrayPath ? `  (array: ${f.arrayPath})` : ''}`);
}
console.log('\nCourses');
for (const [code, c] of Object.entries(report.perCourse)) {
  console.log(`  ${code.padEnd(10)} ${String(c.sections).padStart(3)} sections  (${c.lec} lec, ${c.lab} lab${c.other ? `, ${c.other} other` : ''}${c.noSchedule ? `, ${c.noSchedule} without schedule` : ''})`);
}
const t = report.totals;
console.log(`\nTotals: ${t.rowsRead} rows read → ${t.sections} sections in ${t.courses} courses; ${t.duplicatesRemoved} duplicate(s) removed, ${t.conflicts} conflict(s), ${t.hiddenInAmis} flagged hidden-in-AMIS, ${t.noSchedule} without schedule`);

const cs = report.catalogStatus;
const capacityText = cs.capacity.known === 0
  ? 'not provided'
  : cs.capacity.stale
    ? `unavailable (active = 0 on all ${cs.capacity.known})`
    : `${cs.capacity.positive}/${cs.capacity.known} with live counts${cs.capacity.full ? `, ${cs.capacity.full} full` : ''}`;
console.log(`Data: capacity ${capacityText}; meetings ${cs.meetings.total} (${cs.meetings.multi} multi, ${cs.meetings.invalid} invalid, ${cs.meetings.duplicate} duplicate-section); faculty on ${cs.faculty.sections} section(s), ${cs.faculty.names} name(s)`);

const shown = report.issues.filter((i) => i.level !== 'info');
if (shown.length) {
  console.log('\nIssues');
  for (const i of shown) console.log(`  ${i.level === 'error' ? '✗' : '⚠'} [${i.code}]${i.file ? ` ${i.file}` : ''}${i.row ? ` · ${i.row}` : ''}: ${i.message}`);
}
const infoCount = report.issues.length - shown.length;
if (infoCount) console.log(`  (+${infoCount} informational notes in the report)`);

const hasWarn = report.issues.some((i) => i.level === 'warn');
const blocked = !report.ok || (flags.has('--strict') && hasWarn);

if (flags.has('--dry-run')) { console.log('\nDry run: nothing written.'); process.exit(blocked ? 1 : 0); }
if (o.report) {
  mkdirSync(dirname(o.report), { recursive: true });
  writeFileSync(o.report, JSON.stringify({ generatedAt: new Date().toISOString(), ...report }, null, 2));
  console.log(`\nReport  → ${o.report}`);
}
if (blocked) { console.error('\nBlocked: catalog NOT written. Fix the issues above (or supply --overrides / --map).'); process.exit(1); }

mkdirSync(dirname(o.out), { recursive: true });
const catalog = toCatalogFile(sections, { termId: report.termId ?? o.term, sources: files.map((f) => f.name) });
writeFileSync(o.out, JSON.stringify(catalog, null, 1) + '\n');
console.log(`Catalog → ${o.out}  (${sections.length} sections; earliest ${formatMins(Math.min(...sections.flatMap((s) => s.meetings.map((m) => m.start))))}, latest ${formatMins(Math.max(...sections.flatMap((s) => s.meetings.map((m) => m.end))))})`);
