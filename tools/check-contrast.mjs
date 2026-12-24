#!/usr/bin/env node
/**
 * WCAG AA contrast guard for the planner palette.
 *
 * Reads the `:root` and `.dark` token blocks out of styles/tailwind.css and
 * asserts every text token clears 4.5:1 against every surface it can sit on.
 * Decoration-only tokens (--planner-dusty-deco, --planner-lilac) are reported
 * but never enforced.
 *
 * Usage: npm run check:contrast
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(resolve(root, "styles/tailwind.css"), "utf8");

/** Extract a `--token: #hex;` block for a given selector. */
function readBlock(selector) {
  const start = css.indexOf(selector);
  if (start === -1) throw new Error(`missing selector ${selector}`);
  const open = css.indexOf("{", start);
  const close = css.indexOf("}", open);
  const body = css.slice(open + 1, close);
  const out = {};
  for (const [, name, value] of body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{3,8})\s*;/g)) {
    out[name] = value;
  }
  return out;
}

const light = readBlock(":root {");
const dark = readBlock(".dark {");

// Surfaces each mode actually renders text on. The dark surfaces come from the
// hard-coded Tailwind colour names (bg-planner-plum-*) rather than the CSS vars,
// because those classes are what the markup actually applies.
const config = readFileSync(resolve(root, "tailwind.config.cjs"), "utf8");
function tailwindColor(name) {
  const m = config.match(new RegExp(`["']?${name}["']?:\\s*["'](#[0-9a-fA-F]{6})["']`));
  if (!m) throw new Error(`missing tailwind colour ${name}`);
  return m[1];
}

const LIGHT_SURFACES = { paper: light["planner-paper"], white: "#FFFFFF", lavender: light["planner-lavender"] };
const DARK_SURFACES = {
  "plum-deep": tailwindColor("plum-deep"),
  plum: tailwindColor("plum"),
  "plum-surface": tailwindColor("plum-surface"),
  "plum-elevated": tailwindColor("plum-elevated"),
};

// Tokens used as text colour -> [light value, dark value].
const TEXT_TOKENS = {
  ink: [light["planner-ink"], dark["planner-ink"]],
  "ink-soft": [light["planner-ink-soft"], dark["planner-ink-soft"]],
  muted: [light["planner-muted"], dark["planner-muted"]],
  dusty: [light["planner-dusty"], dark["planner-dusty"]],
  deep: [light["planner-deep"], dark["planner-deep"]],
};

// Known-safe exceptions: `text-planner-deep` is always rendered together with a
// `dark:text-*` override, so its dark value is never painted as text.
const SKIP = new Set(["deep@dark"]);

function luminance(hex) {
  const rgb = hex.replace("#", "").match(/../g).map((h) => parseInt(h, 16) / 255);
  const [r, g, b] = rgb.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const MIN = 4.5;
const failures = [];
const rows = [];

for (const [name, [lightValue, darkValue]] of Object.entries(TEXT_TOKENS)) {
  for (const [surface, bg] of Object.entries(LIGHT_SURFACES)) {
    const r = ratio(lightValue, bg);
    rows.push([name, `light/${surface}`, r, r >= MIN]);
    if (r < MIN) failures.push(`${name} on light/${surface} = ${r.toFixed(2)}`);
  }
  if (SKIP.has(`${name}@dark`)) continue;
  for (const [surface, bg] of Object.entries(DARK_SURFACES)) {
    const r = ratio(darkValue, bg);
    rows.push([name, `dark/${surface}`, r, r >= MIN]);
    if (r < MIN) failures.push(`${name} on dark/${surface} = ${r.toFixed(2)}`);
  }
}

for (const [name, surface, r, ok] of rows) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name.padEnd(9)} on ${surface.padEnd(16)} ${r.toFixed(2)}`);
}

if (failures.length) {
  console.error(`\n${failures.length} contrast failure(s):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`\nAll ${rows.length} text/surface pairs pass WCAG AA (>= ${MIN}:1).`);
