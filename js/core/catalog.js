import { toLegacyCatalog } from '../normalizer/index.js';

const PATHS = {
  catalog: './data/catalog.1262.json',
  presets: './presets/smon.json',
  published: './data/published.json',
  drafts: './data/drafts.json',
  savedChoices: './data/saved-choices.json',
};

async function fetchJson(path, fallback = undefined) {
  try {
    const res = await fetch(path, { cache: 'no-store' });
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    if (fallback !== undefined) return fallback;
    throw err;
  }
}

export function applyPresets(courses, presets) {
  const checked = presets?.courseDefaults?.checked || {};
  const locks = presets?.courseDefaults?.lock || {};
  const preferredSas = new Set(presets?.preferred?.['SAS 1']?.sectionIds || []);
  for (const course of courses) {
    if (checked[course.code] != null) course.defaultChecked = checked[course.code];
    if (locks[course.code] != null) course.defaultLock = locks[course.code];
    if (course.code === 'SAS 1') {
      course.sections.forEach((sec) => { sec.preferred = preferredSas.has(sec.id); });
    }
  }
  return courses;
}

export async function loadSiteData() {
  const [catalog, presets, published, drafts, savedChoices] = await Promise.all([
    fetchJson(PATHS.catalog),
    fetchJson(PATHS.presets),
    fetchJson(PATHS.published, { schema: 1, title: 'My 2nd Sem Schedule', termId: 1262, sectionIds: [], customBlocks: [] }),
    fetchJson(PATHS.drafts, { schema: 1, drafts: [] }),
    fetchJson(PATHS.savedChoices, { schema: 1, choices: [] }),
  ]);
  const sections = catalog.sections || [];
  const byId = new Map(sections.map((s) => [s.id, s]));
  const courses = applyPresets(toLegacyCatalog(sections), presets);
  return { catalog, sections, byId, courses, presets, published, drafts, savedChoices };
}

export function resolveSectionMap(data, embeddedSections = []) {
  const byId = new Map(data.byId);
  for (const section of embeddedSections) {
    if (section && section.id) byId.set(section.id, section);
  }
  return byId;
}
