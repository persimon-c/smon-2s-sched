# Smon's 2nd Sem Schedule
 
note: this will not show my actual sched, this is only for viewing potential combinations, given some custom constraints  
note 2: this is mostly for personal use :3, so it is limited to courses that im planning to take.

A public, read-only schedule viewer and personal timetable builder for UPLB AY 2026–2027, second semester (term 1262). The viewer at `/` shows the published schedule and any schedule shared through a link. The builder at `/build.html` opens with Smon's presets and works entirely in the browser.

## Pages

- `index.html` — published schedule viewer with week grid, course list, unit/hour stats, PNG and ICS export, and share links.
- `build.html` — the AMIS schedule planner and conflict-free generator, preloaded with the term 1262 catalog and Smon's course presets.
- `js/normalizer/` — shared AMIS JSON normalizer used by the builder, tools, and tests.
- `data/catalog.1262.json` — sanitized catalog of all sections for the term.
- `data/published.json` — the schedule currently published on the viewer.
- `presets/smon.json` — course defaults, section locks, SAS 1 preferences, and generator defaults.

## Local development

```sh
npm run serve
```

Then open `http://localhost:8000/` for the viewer and `http://localhost:8000/build.html` for the builder. There is no build step; both pages are static.

## Tests

```sh
npm test
```

The normalizer suite covers AMIS field mapping, lab parent expansion, SAS 1 units, malformed rows, and a full round-trip against the legacy term 1262 catalog fixture.

## Data privacy

Raw AMIS exports contain faculty user identifiers and internal timestamps. They live only in `data/raw/`, which is git-ignored, and must never be committed. Only sanitized catalog and schedule data belong in this repository.

## Deployment

The site is designed for GitHub Pages from the repository root. All asset paths are relative so it works under a project subpath.

## Status

Phase 1 is offline and static: viewer, builder, share links, exports, and presets. Firebase Authentication and Firestore owner mode will be added later so the owner can publish updates without editing `data/published.json` by hand.
