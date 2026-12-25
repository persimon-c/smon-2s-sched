import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildHeatmap, renderHeatmap } from '../js/core/rhythm.js';
import { DAYS, GRID_START, SLOT_MINS } from '../js/core/grid-model.js';

test('buildHeatmap: empty schedule has zero totals and a gentle verdict', () => {
  const heatmap = buildHeatmap([]);
  assert.equal(heatmap.grid.length, DAYS.length);
  assert.equal(heatmap.grid[0].length, heatmap.slotCount);
  assert.equal(heatmap.grid.flat().reduce((sum, mins) => sum + mins, 0), 0);
  assert.equal(heatmap.concentration, 0);
  assert.equal(heatmap.busiestStretch, null);
  assert.match(heatmap.verdict, /Nothing scheduled yet/);
});

test('buildHeatmap: places minutes in half-hour slots and finds the busiest stretch', () => {
  const items = [
    { days: ['M'], start: 8 * 60, end: 10 * 60 },
    { days: ['T'], start: 13 * 60, end: 14 * 60 },
  ];
  const heatmap = buildHeatmap(items);
  const monday = heatmap.grid[DAYS.indexOf('M')];
  const slot8 = (8 * 60 - GRID_START) / SLOT_MINS;
  assert.equal(monday[slot8], 30);
  assert.equal(monday[slot8 + 1], 30);
  assert.equal(monday[slot8 + 3], 30);
  assert.equal(heatmap.rowTotals[DAYS.indexOf('M')], 120);
  assert.equal(heatmap.rowTotals[DAYS.indexOf('T')], 60);
  assert.equal(heatmap.busiestStretch.day, 'M');
  assert.equal(heatmap.busiestStretch.start, 8 * 60);
  assert.equal(heatmap.busiestStretch.end, 10 * 60);
  assert.equal(heatmap.busiestStretch.minutes, 120);
  assert.equal(heatmap.concentration, 6 / heatmap.totalSlots);
  assert.match(heatmap.verdict, /dense day/);
  assert.match(heatmap.verdict, /free-ish day/);
});

test('buildHeatmap: overlapping classes sum in a slot and clamp to grid bounds', () => {
  const heatmap = buildHeatmap([
    { days: ['W'], start: 9 * 60, end: 10 * 60 },
    { days: ['W'], start: 9 * 60 + 30, end: 10 * 60 + 30 },
    { days: ['W'], start: 6 * 60, end: 7 * 60 + 30 },
    { days: ['W'], start: 19 * 60, end: 21 * 60 },
  ]);
  const wed = heatmap.grid[DAYS.indexOf('W')];
  const slot9 = (9 * 60 - GRID_START) / SLOT_MINS;
  assert.equal(wed[slot9], 30);
  assert.equal(wed[slot9 + 1], 60);
  assert.equal(wed[slot9 + 2], 30);
  assert.equal(wed[0], 30);
  assert.equal(wed[heatmap.slotCount - 1], 30);
  assert.equal(heatmap.rowTotals[DAYS.indexOf('W')], 180);
});

test('buildHeatmap: works with the published fixture schedule', () => {
  const catalog = JSON.parse(readFileSync(new URL('../data/catalog.1262.json', import.meta.url), 'utf8'));
  const published = JSON.parse(readFileSync(new URL('../data/published.json', import.meta.url), 'utf8'));
  const byId = new Map(catalog.sections.map((section) => [section.id, section]));
  const items = published.sectionIds.flatMap((id) => (byId.get(id)?.meetings || []));
  const heatmap = buildHeatmap(items);
  assert.equal(heatmap.grid.length, 6);
  assert.equal(heatmap.grid.every((row) => row.length === 25), true);
  assert.ok(heatmap.rowTotals.reduce((sum, mins) => sum + mins, 0) > 0);
  assert.ok(heatmap.concentration > 0 && heatmap.concentration <= 1);
  assert.ok(heatmap.busiestStretch && heatmap.busiestStretch.minutes > 0);
  assert.match(heatmap.verdict, /slots occupied/);
  assert.ok(heatmap.hourTotals.length === 13);
});

test('renderHeatmap: accessible table with caption, described-by and totals', () => {
  const heatmap = buildHeatmap([
    { days: ['M'], start: 8 * 60, end: 10 * 60 },
    { days: ['F'], start: 9 * 60, end: 11 * 60 },
  ]);
  const html = renderHeatmap(heatmap, { idPrefix: 'test-rhythm' });
  assert.match(html, /id="test-rhythm-verdict"/);
  assert.match(html, /<table[^>]*aria-describedby="test-rhythm-verdict"/);
  assert.match(html, /<caption/);
  assert.match(html, /Weekly rhythm heatmap/);
  assert.match(html, /Busiest stretch:/);
  assert.match(html, />2h</);
  assert.match(html, /Mon 8:00 AM–8:30 AM: 30 class minutes/);
});
