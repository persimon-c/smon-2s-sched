
    /*************************************************************************
     * 1. UPLB AMIS TERM 1262 COMPLETE COURSE CATALOG DATA
     *************************************************************************/
    let COURSES_CATALOG = [];

    const COLOR_STYLES = {
      blue:    { bg: "bg-sky-50/95 dark:bg-sky-950/65", border: "border-sky-200 border-l-sky-400 dark:border-sky-800 dark:border-l-sky-500", accent: "bg-sky-500", text: "text-planner-ink dark:text-sky-100", sub: "text-sky-800/80 dark:text-sky-300" },
      emerald: { bg: "bg-emerald-50/90 dark:bg-emerald-950/60", border: "border-emerald-200 border-l-emerald-400 dark:border-emerald-800 dark:border-l-emerald-500", accent: "bg-emerald-500", text: "text-planner-ink dark:text-emerald-100", sub: "text-emerald-800/80 dark:text-emerald-300" },
      purple:  { bg: "bg-planner-lavender dark:bg-purple-950/70", border: "border-planner-pastel border-l-planner-deep dark:border-purple-700 dark:border-l-planner-lilac", accent: "bg-planner-deep", text: "text-planner-ink dark:text-purple-100", sub: "text-planner-deep dark:text-purple-300" },
      amber:   { bg: "bg-amber-50/90 dark:bg-amber-950/60", border: "border-amber-200 border-l-amber-400 dark:border-amber-800 dark:border-l-amber-500", accent: "bg-amber-500", text: "text-planner-ink dark:text-amber-100", sub: "text-amber-800/80 dark:text-amber-300" },
      rose:    { bg: "bg-fuchsia-50/90 dark:bg-fuchsia-950/60", border: "border-fuchsia-200 border-l-fuchsia-400 dark:border-fuchsia-800 dark:border-l-fuchsia-500", accent: "bg-fuchsia-500", text: "text-planner-ink dark:text-fuchsia-100", sub: "text-fuchsia-800/80 dark:text-fuchsia-300" },
      teal:    { bg: "bg-teal-50/90 dark:bg-teal-950/60", border: "border-teal-200 border-l-teal-400 dark:border-teal-800 dark:border-l-teal-500", accent: "bg-teal-500", text: "text-planner-ink dark:text-teal-100", sub: "text-teal-800/80 dark:text-teal-300" },
      pink:    { bg: "bg-pink-50/90 dark:bg-pink-950/60", border: "border-pink-200 border-l-pink-400 dark:border-pink-800 dark:border-l-pink-500", accent: "bg-pink-500", text: "text-planner-ink dark:text-pink-100", sub: "text-pink-800/80 dark:text-pink-300" },
      indigo:  { bg: "bg-indigo-50/95 dark:bg-indigo-950/65", border: "border-indigo-200 border-l-indigo-400 dark:border-indigo-800 dark:border-l-indigo-500", accent: "bg-indigo-500", text: "text-planner-ink dark:text-indigo-100", sub: "text-indigo-800/80 dark:text-indigo-300" },
      cyan:    { bg: "bg-cyan-50/90 dark:bg-cyan-950/60", border: "border-cyan-200 border-l-cyan-400 dark:border-cyan-800 dark:border-l-cyan-500", accent: "bg-cyan-500", text: "text-planner-ink dark:text-cyan-100", sub: "text-cyan-800/80 dark:text-cyan-300" },
      slate:   { bg: "bg-planner-lavender/70 dark:bg-planner-plum-surface/90", border: "border-planner-dusty-deco border-l-planner-muted dark:border-planner-lilac/40 dark:border-l-planner-lilac", accent: "bg-planner-muted", text: "text-planner-ink dark:text-planner-paper", sub: "text-planner-deep/80 dark:text-planner-ink-soft" }
    };

    // Filled from the shared grid model in loadCatalog(). app.js is a classic
    // script, so it cannot import statically; nothing below runs before init().
    let DAYS = [];
    let DAY_NAMES = {};
    let GRID_START = 0;
    let GRID_END = 0;
    let SLOT_MINS = 0;
    const ROW_HEIGHT_PX = 24;

    let DEFAULT_GENERATOR_CONFIG = {
      checkedCodes: ["CMSC 128", "CMSC 137", "CMSC 142", "CMSC 180", "SAS 1", "JAP 10"],
      wantCodes: [],
      dayFilters: {},
      locks: {
        "CMSC 128": "ANY",
        "CMSC 137": "ANY",
        "CMSC 142": "LEC:ST",
        "CMSC 180": "LEC:CD",
        "CMSC 191": "ANY",
        "SAS 1": "ANY",
        "JAP 10": "ANY"
      },
      sasProf: "PREFERRED",
      no7am: true,
      no4to7pm: true,
      shortestFriday: true,
      noTwoLabsPerDay: false,
      sasPreferred: true,
      allowConsent: false,
      diverseResults: true,
      maxPerLecSignature: 3,
      facultyRules: {},
      respectCustom: true,
      sortBy: "min-max-day"
    };

    const STORAGE_KEY_SCHEDULE = "uplb_active_schedule_v2";
    const STORAGE_KEY_DRAFTS = "uplb_saved_drafts";
    const STORAGE_KEY_AUTOSAVE = "smon1262:autosave";
    let autosaveTimer = null;
    const STORAGE_KEY_GEN_CONFIG = "uplb_gen_active_config_v1";
    const STORAGE_KEY_GEN_DRAFTS = "uplb_saved_gen_choices_v1";
    const STORAGE_KEY_IMPORTED_CATALOG = "smon1262:imported-catalog";
    const STORAGE_KEY_HELP_DISMISSED = "smon1262:builder-help-dismissed";

    let NORMALIZER = null;
    let IMPORTED_CATALOG = null;
    let pendingImport = null;
    let CATALOG_STATUS = null;

    function updateCatalogStatus() {
      CATALOG_STATUS = NORMALIZER?.catalogStatus ? NORMALIZER.catalogStatus(CATALOG_SECTIONS) : null;
      const note = document.getElementById("capacity-stale-note");
      if (note) note.classList.toggle("hidden", !capacityStale());
    }

    function capacityStale() {
      const capacity = CATALOG_STATUS?.capacity;
      if (!capacity) return false;
      return capacity.stale || capacity.known === 0;
    }

    function slotsLabel(section) {
      return capacityStale() ? "capacity n/a" : (section.slots || "slots n/a");
    }

    function sectionFlags(section) {
      const flags = [];
      if (section.slotsMax != null && section.slotsActive != null
        && section.slotsMax > 0 && section.slotsActive >= section.slotsMax) flags.push("FULL");
      if (/^[DI]$/i.test(section.consent || "")) flags.push("consent");
      return flags;
    }

    /*************************************************************************
     * 2. APPLICATION STATE
     *************************************************************************/
    let state = {
      selectedSectionIds: new Set(),
      customBlocks: [],
      activeCourseFilter: "CMSC 128",
      paletteNo4to7Only: false,
      paletteEarlyFridayOnly: false,
      sasProfFilter: "ALL",
      draggedSectionId: null,
      generatedSchedules: [],
      generatedIndex: 0,
      pinnedSchedules: [],
      catalogIssues: []
    };

    const SECTION_MAP = new Map();
    function indexCatalog() {
      SECTION_MAP.clear();
      COURSES_CATALOG.forEach(course => {
        course.sections.forEach(sec => {
          SECTION_MAP.set(sec.id, {
            ...sec,
            courseCode: course.code,
            courseTitle: course.title,
            units: sec.units ?? course.units,
            consent: sec.consent ?? course.consent,
            color: course.color
          });
        });
      });
    }

    /*************************************************************************
     * 3. TIME & FILTER UTILITIES
     *************************************************************************/
    function minsToTime(mins) {
      const h24 = Math.floor(mins / 60);
      const m = mins % 60;
      const ampm = h24 >= 12 ? "PM" : "AM";
      const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
      return `${h12}:${m.toString().padStart(2, "0")} ${ampm}`;
    }

    function minsToCompact(mins) {
      const h24 = Math.floor(mins / 60);
      const m = mins % 60;
      const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
      return `${h12}:${m.toString().padStart(2, "0")}`;
    }

    function facultyDisplayName(name) {
      return NORMALIZER?.facultyInitials ? NORMALIZER.facultyInitials(name) : name;
    }

    function getCourseFacultyNames(course) {
      const names = new Set();
      (course?.sections || []).forEach(sec => {
        const list = Array.isArray(sec.facultyList) && sec.facultyList.length
          ? sec.facultyList
          : (typeof sec.faculty === "string" && sec.faculty !== "TBA" ? sec.faculty.split(" / ") : []);
        list.map(name => String(name).trim()).filter(Boolean).forEach(name => names.add(name));
      });
      return Array.from(names).sort((a, b) => a.localeCompare(b));
    }

    function getSas1Professors() {
      const sasCourse = COURSES_CATALOG.find(c => c.code === "SAS 1");
      if (!sasCourse) return [];
      const profMap = new Map();
      sasCourse.sections.forEach(sec => {
        if (sec.faculty && sec.faculty !== "TBA") {
          profMap.set(sec.faculty, Boolean(sec.preferred));
        }
      });
      return Array.from(profMap.entries())
        .map(([name, preferred]) => ({ name, preferred }))
        .sort((a, b) => (b.preferred - a.preferred) || a.name.localeCompare(b.name));
    }

    function matchesDayFilter(days, filterVal) {
      if (!filterVal || filterVal === "ALL" || filterVal === "ANY") return true;
      if (filterVal === "TTH") return days.length > 0 && days.every(d => d === "T" || d === "Th");
      if (filterVal === "WF") return days.length > 0 && days.every(d => d === "W" || d === "F");
      if (filterVal === "NO_FRI") return !days.includes("F");
      if (filterVal === "M") return days.includes("M");
      return true;
    }

    function populateSasProfSelect(selectEl, allLabel) {
      if (!selectEl) return;
      const profs = getSas1Professors();
      selectEl.innerHTML = [
        `<option value="ALL">${allLabel}</option>`,
        `<option value="PREFERRED">★ Preferred Profs Only (4)</option>`,
        ...profs.map(p => `<option value="${p.name}">${p.preferred ? "★ " : ""}${facultyDisplayName(p.name)}</option>`)
      ].join("");
    }

    const MODAL_IDS = ["custom-modal", "drafts-modal", "gen-drafts-modal", "import-modal", "help-modal"];
    const modalRestoreFocus = new Map();

    function modalFocusable(modal) {
      return [...modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
        .filter(el => !el.disabled && el.offsetParent !== null);
    }

    function closeVisibleModal(id) {
      if (id === "custom-modal") closeCustomModal();
      else if (id === "drafts-modal") closeDraftsModal();
      else if (id === "gen-drafts-modal") closeGenDraftsModal();
      else if (id === "import-modal") closeImportModal();
      else if (id === "help-modal") closeHelpModal();
    }

    function initModalA11y() {
      const modals = MODAL_IDS.map(id => document.getElementById(id)).filter(Boolean);
      if (!modals.length) return;

      const observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
          const modal = mutation.target;
          const visible = !modal.classList.contains("hidden");
          const hadFocus = modalRestoreFocus.has(modal.id);
          if (visible && !hadFocus) {
            modalRestoreFocus.set(modal.id, document.activeElement);
            requestAnimationFrame(() => {
              const first = modalFocusable(modal)[0];
              if (first) first.focus();
            });
          } else if (!visible && hadFocus) {
            const restore = modalRestoreFocus.get(modal.id);
            modalRestoreFocus.delete(modal.id);
            if (restore && typeof restore.focus === "function") restore.focus();
          }
        }
      });
      modals.forEach(modal => observer.observe(modal, { attributes: true, attributeFilter: ["class"] }));

      document.addEventListener("keydown", (event) => {
        const open = modals.filter(modal => !modal.classList.contains("hidden")).pop();
        if (!open) return;
        if (event.key === "Escape") {
          event.preventDefault();
          closeVisibleModal(open.id);
          return;
        }
        if (event.key !== "Tab") return;
        const focusable = modalFocusable(open);
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!open.contains(document.activeElement)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      });
    }

    /*************************************************************************
     * 3b. HEADER MENU & CATALOG IMPORT
     *************************************************************************/
    function toggleHeaderMenu(event) {
      if (event) event.stopPropagation();
      const panel = document.getElementById("header-secondary");
      const btn = document.getElementById("header-more-btn");
      if (!panel || !btn) return;
      const willOpen = panel.classList.contains("hidden");
      panel.classList.toggle("hidden", !willOpen);
      btn.setAttribute("aria-expanded", String(willOpen));
    }

    function closeHeaderMenu() {
      const panel = document.getElementById("header-secondary");
      const btn = document.getElementById("header-more-btn");
      if (panel) panel.classList.add("hidden");
      if (btn) btn.setAttribute("aria-expanded", "false");
    }

    document.addEventListener("click", (event) => {
      const panel = document.getElementById("header-secondary");
      const btn = document.getElementById("header-more-btn");
      if (!panel || panel.classList.contains("hidden")) return;
      if (!panel.contains(event.target) && !btn.contains(event.target)) closeHeaderMenu();
    });

    function escapeHtml(value) {
      return String(value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
    }

    function openImportModal() {
      pendingImport = null;
      const input = document.getElementById("import-files");
      if (input) input.value = "";
      const report = document.getElementById("import-report");
      if (report) report.innerHTML = "No files selected yet.";
      const applyBtn = document.getElementById("import-apply");
      if (applyBtn) applyBtn.disabled = true;
      const resetBtn = document.getElementById("import-reset");
      if (resetBtn) resetBtn.classList.toggle("hidden", !IMPORTED_CATALOG);
      document.getElementById("import-modal").classList.remove("hidden");
    }

    function closeImportModal() {
      document.getElementById("import-modal").classList.add("hidden");
    }

    /*************************************************************************
     * 3c. BUILDER INSTRUCTIONS MODAL
     *************************************************************************/
    function openHelpModal() {
      const modal = document.getElementById("help-modal");
      if (!modal) return;
      const skip = document.getElementById("help-dont-show");
      if (skip) {
        try { skip.checked = localStorage.getItem(STORAGE_KEY_HELP_DISMISSED) === "1"; } catch {}
      }
      modal.classList.remove("hidden");
    }

    function closeHelpModal() {
      const modal = document.getElementById("help-modal");
      if (!modal) return;
      const skip = document.getElementById("help-dont-show");
      try {
        if (skip && skip.checked) localStorage.setItem(STORAGE_KEY_HELP_DISMISSED, "1");
        else localStorage.removeItem(STORAGE_KEY_HELP_DISMISSED);
      } catch {}
      modal.classList.add("hidden");
    }

    function openHelpOnFirstVisit() {
      let dismissed = false;
      try { dismissed = localStorage.getItem(STORAGE_KEY_HELP_DISMISSED) === "1"; } catch {}
      if (!dismissed) openHelpModal();
    }

    async function handleImportFiles(event) {
      const input = event.target;
      const files = Array.from(input.files || []);
      const reportEl = document.getElementById("import-report");
      const applyBtn = document.getElementById("import-apply");
      pendingImport = null;
      applyBtn.disabled = true;

      if (!files.length) {
        reportEl.innerHTML = "No files selected yet.";
        return;
      }

      reportEl.innerHTML = `<span class="text-planner-muted dark:text-planner-ink-soft">Parsing ${files.length} file${files.length === 1 ? "" : "s"} locally…</span>`;

      const payloads = [];
      const readErrors = [];
      for (const file of files) {
        try {
          payloads.push({ name: file.name, json: JSON.parse(await file.text()) });
        } catch (err) {
          readErrors.push(`${file.name}: ${err.message}`);
        }
      }
      if (!payloads.length) {
        reportEl.innerHTML = `<div class="text-rose-600 dark:text-rose-400 font-semibold">Could not read any file.</div><ul class="mt-1 list-disc list-inside space-y-0.5">${readErrors.map(e => `<li>${escapeHtml(e)}</li>`).join("")}</ul>`;
        return;
      }

      try {
        if (!NORMALIZER) NORMALIZER = await import(assetUrl("../normalizer/index.js"));
        const unitsByCode = {};
        COURSES_CATALOG.forEach(course => { if (course.units != null) unitsByCode[course.code] = course.units; });
        const { sections, report } = NORMALIZER.normalizeMany(payloads, { facultyStyle: "initial", unitsByCode });
        const catalogIssues = GENERATOR ? GENERATOR.validateCatalog(NORMALIZER.toLegacyCatalog(sections)) : [];
        pendingImport = { file: NORMALIZER.toCatalogFile(sections, { termId: report.termId ?? 1262, sources: payloads.map(p => p.name) }), sections, report, catalogIssues };
        reportEl.innerHTML = renderImportReport(report, readErrors) + renderCatalogIssues(catalogIssues);
        applyBtn.disabled = !report.ok;
      } catch (err) {
        reportEl.innerHTML = `<div class="text-rose-600 dark:text-rose-400 font-semibold">Import failed: ${escapeHtml(err.message)}</div>`;
      }
    }

    function renderImportReport(report, readErrors = []) {
      const t = report.totals;
      const levelBadge = {
        error: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
        warn: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
        info: "bg-planner-lavender text-planner-ink/80 dark:bg-planner-plum-elevated dark:text-planner-ink-soft"
      };
      const counts = { error: 0, warn: 0, info: 0 };
      report.issues.forEach(i => { counts[i.level] = (counts[i.level] || 0) + 1; });
      const issueRows = report.issues.slice(0, 60).map(i => `
        <li class="flex items-start gap-1.5 py-1 border-t border-planner-lavender dark:border-planner-plum-elevated first:border-0">
          <span class="shrink-0 px-1.5 py-0.5 rounded-md text-2xs font-bold uppercase ${levelBadge[i.level] || levelBadge.info}">${i.level}</span>
          <span class="min-w-0 break-words">${escapeHtml(i.file ? `${i.file}: ` : "")}${escapeHtml(i.message)}${i.row ? ` <span class="font-mono text-planner-muted dark:text-planner-ink-soft">(${escapeHtml(i.row)})</span>` : ""}</span>
        </li>`).join("");
      const fileRows = report.files.map(f => `
        <tr class="border-t border-planner-lavender dark:border-planner-plum-elevated">
          <td class="py-1 pr-2 font-medium break-all">${escapeHtml(f.name)}</td>
          <td class="py-1 pr-2 font-mono">${escapeHtml(f.adapter || "—")}</td>
          <td class="py-1 pr-2 text-right">${f.rows}</td>
          <td class="py-1 pr-2 text-right">${f.sections}</td>
          <td class="py-1 text-right ${f.needsReview ? "text-amber-600 dark:text-amber-400 font-semibold" : ""}">${Math.round((f.confidence || 0) * 100)}%</td>
        </tr>`).join("");

      return `
        <div class="rounded-xl border ${report.ok ? "border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/40" : "border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/40"} px-3 py-2 font-semibold ${report.ok ? "text-emerald-800 dark:text-emerald-200" : "text-rose-700 dark:text-rose-300"}">
          ${report.ok ? "Looks good — nothing will be applied until you press Apply." : "Fix the errors below before applying."}
        </div>
        ${readErrors.length ? `<ul class="mt-2 list-disc list-inside text-rose-600 dark:text-rose-400">${readErrors.map(e => `<li>${escapeHtml(e)}</li>`).join("")}</ul>` : ""}
        <div class="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          <div class="rounded-lg border border-planner-lilac/50 dark:border-planner-plum-elevated px-2 py-1"><div class="text-planner-muted dark:text-planner-ink-soft">Courses</div><div class="font-bold text-planner-ink dark:text-planner-paper">${t.courses}</div></div>
          <div class="rounded-lg border border-planner-lilac/50 dark:border-planner-plum-elevated px-2 py-1"><div class="text-planner-muted dark:text-planner-ink-soft">Sections</div><div class="font-bold text-planner-ink dark:text-planner-paper">${t.sections}</div></div>
          <div class="rounded-lg border border-planner-lilac/50 dark:border-planner-plum-elevated px-2 py-1"><div class="text-planner-muted dark:text-planner-ink-soft">Rows read</div><div class="font-bold text-planner-ink dark:text-planner-paper">${t.rowsRead}</div></div>
          <div class="rounded-lg border border-planner-lilac/50 dark:border-planner-plum-elevated px-2 py-1"><div class="text-planner-muted dark:text-planner-ink-soft">Problems</div><div class="font-bold text-planner-ink dark:text-planner-paper">${counts.error} err · ${counts.warn} warn</div></div>
        </div>
        <div class="mt-2 rounded-xl border border-planner-lilac/50 dark:border-planner-plum-elevated overflow-hidden">
          <table class="w-full text-2xs">
            <thead class="bg-planner-lavender/50 dark:bg-planner-plum-elevated text-planner-muted dark:text-planner-ink-soft">
              <tr><th class="text-left px-2 py-1 font-semibold">File</th><th class="text-left px-2 py-1 font-semibold">Shape</th><th class="text-right px-2 py-1 font-semibold">Rows</th><th class="text-right px-2 py-1 font-semibold">Sections</th><th class="text-right px-2 py-1 font-semibold">Match</th></tr>
            </thead>
            <tbody>${fileRows}</tbody>
          </table>
        </div>
        ${report.issues.length ? `<ul class="mt-2 max-h-40 overflow-y-auto rounded-xl border border-planner-lilac/50 dark:border-planner-plum-elevated px-2 py-1">${issueRows}</ul>` : ""}
        ${report.issues.length > 60 ? `<div class="mt-1 text-planner-muted dark:text-planner-ink-soft">…and ${report.issues.length - 60} more issue(s).</div>` : ""}
        <div class="mt-2 text-planner-muted dark:text-planner-ink-soft">${t.excludedInactive} inactive and ${t.hiddenInAmis} hidden AMIS row(s) noted; ${t.labsWithoutLecture} lab(s) without a linked lecture.</div>
        <div class="mt-1 rounded-lg border border-planner-pastel dark:border-planner-plum-elevated px-2 py-1 text-planner-muted dark:text-planner-ink-soft">
          <div><strong class="text-planner-ink dark:text-planner-paper">Meetings:</strong> ${t.meetings ?? 0} total · ${t.multiMeetingSections ?? 0} multi-meeting · ${t.invalidMeetings ?? 0} invalid · ${t.duplicateMeetingSections ?? 0} duplicate-meeting section(s)</div>
          <div><strong class="text-planner-ink dark:text-planner-paper">Capacity:</strong> ${report.catalogStatus?.capacity?.positive
            ? `${report.catalogStatus.capacity.positive} section(s) report live counts`
            : report.catalogStatus?.capacity?.known
              ? "unavailable (all active = 0) — full-section filtering is disabled"
              : "not provided by this export"}</div>
        </div>
      `;
    }

    function renderCatalogIssues(issues) {
      if (!issues || !issues.length) return "";
      const errors = issues.filter(i => i.level === "error");
      const rows = issues.slice(0, 40).map(i => `
        <li class="${i.level === "error" ? "text-rose-600 dark:text-rose-400" : "text-amber-600 dark:text-amber-400"}">${escapeHtml(i.message)}</li>`).join("");
      return `
        <div class="mt-2 rounded-xl border ${errors.length ? "border-rose-200 dark:border-rose-900" : "border-amber-200 dark:border-amber-900"} px-2 py-1.5">
          <div class="font-semibold ${errors.length ? "text-rose-700 dark:text-rose-300" : "text-amber-700 dark:text-amber-300"}">Catalog check: ${errors.length} error(s), ${issues.length - errors.length} warning(s)</div>
          <ul class="mt-1 list-disc list-inside space-y-0.5 max-h-32 overflow-y-auto">${rows}</ul>
          ${issues.length > 40 ? `<div class="text-planner-muted dark:text-planner-ink-soft">...and ${issues.length - 40} more.</div>` : ""}
        </div>`;
    }

    function applyImport() {
      if (!pendingImport || !pendingImport.report.ok) return;
      applyImportedCatalog(pendingImport.file);
      closeImportModal();
      PlannerToast.push(`Imported ${pendingImport.report.totals.courses} courses. Saved in this browser.`, "success");
      pendingImport = null;
    }

    function applyImportedCatalog(file) {
      const prevCfg = readCurrentGeneratorConfig();
      const prevSelected = new Set(state.selectedSectionIds);
      IMPORTED_CATALOG = file;
      try { localStorage.setItem(STORAGE_KEY_IMPORTED_CATALOG, JSON.stringify(file)); } catch (err) { console.warn("Could not persist imported catalog", err); }
      CATALOG_SECTIONS = file.sections || [];
      COURSES_CATALOG = NORMALIZER.toLegacyCatalog(CATALOG_SECTIONS);
      updateCatalogStatus();
      const checkedCodes = new Set(prevCfg.checkedCodes || []);
      COURSES_CATALOG.forEach(course => { course.defaultChecked = checkedCodes.has(course.code); });
      indexCatalog();
      state.catalogIssues = GENERATOR ? GENERATOR.validateCatalog(COURSES_CATALOG) : [];
      if (state.catalogIssues.some(i => i.level === "error")) {
        PlannerToast.push(`Imported catalog has ${state.catalogIssues.filter(i => i.level === "error").length} validation error(s).`, "error");
      }
      state.selectedSectionIds = new Set([...prevSelected].filter(id => SECTION_MAP.has(id)));
      state.activeCourseFilter = COURSES_CATALOG[0] ? COURSES_CATALOG[0].code : null;
      state.generatedSchedules = [];
      state.generatedIndex = 0;
      const genList = document.getElementById("gen-list-container");
      if (genList) genList.innerHTML = "";
      const genTotal = document.getElementById("gen-total-count");
      if (genTotal) genTotal.textContent = "0";
      hideComboRail();
      populateSasProfSelect(document.getElementById("palette-sas-prof"), "All SAS 1 Profs");
      renderSubjectFilterPills();
      renderCompactPalette();
      renderGeneratorCourseList();
      const codes = new Set(COURSES_CATALOG.map(c => c.code));
      applyGeneratorConfig({
        ...prevCfg,
        checkedCodes: (prevCfg.checkedCodes || []).filter(code => codes.has(code)),
        dayFilters: Object.fromEntries(Object.entries(prevCfg.dayFilters || {}).filter(([code]) => codes.has(code))),
        locks: Object.fromEntries(Object.entries(prevCfg.locks || {}).filter(([code]) => codes.has(code)))
      });
      refreshAll();
    }

    function resetImportedCatalog() {
      if (!confirm("Switch back to the built-in term 1262 catalog? Your imported catalog is removed from this browser.")) return;
      localStorage.removeItem(STORAGE_KEY_IMPORTED_CATALOG);
      IMPORTED_CATALOG = null;
      location.reload();
    }

    /*************************************************************************
     * 4. INITIALIZATION & GRID SKELETON
     *************************************************************************/
    const APP_SCRIPT_URL = document.currentScript ? document.currentScript.src : location.href;
    const APP_ASSET_VERSION = new URL(APP_SCRIPT_URL, location.href).searchParams.get("v");
    function assetUrl(relative) {
      const url = new URL(relative, APP_SCRIPT_URL);
      if (APP_ASSET_VERSION) url.searchParams.set("v", APP_ASSET_VERSION);
      return url.href;
    }
    let CATALOG_SECTIONS = [];
    let PRESETS = null;
    let GENERATOR = null;
    let RHYTHM = null;

    async function loadCatalog() {
      const [remoteCatalog, presets] = await Promise.all([
        fetch("./data/catalog.1262.json").then(r => { if (!r.ok) throw new Error(`catalog ${r.status}`); return r.json(); }),
        fetch("./presets/smon.json").then(r => { if (!r.ok) throw new Error(`presets ${r.status}`); return r.json(); })
      ]);
      const [normalizer, generator, gridModel, rhythm] = await Promise.all([
        import(assetUrl("../normalizer/index.js")),
        import(assetUrl("./generator.js")),
        import(assetUrl("./grid-model.js")),
        import(assetUrl("./rhythm.js"))
      ]);
      RHYTHM = rhythm;
      ({ DAYS, DAY_NAMES, GRID_START, GRID_END, SLOT_MINS } = gridModel);
      NORMALIZER = normalizer;
      const { toLegacyCatalog } = normalizer;
      GENERATOR = generator;
      let catalogFile = remoteCatalog;
      try {
        const stored = JSON.parse(localStorage.getItem(STORAGE_KEY_IMPORTED_CATALOG) || "null");
        if (stored && Array.isArray(stored.sections) && stored.sections.length) {
          catalogFile = stored;
          IMPORTED_CATALOG = stored;
        }
      } catch (err) {
        console.warn("Ignoring unreadable imported catalog", err);
      }
      CATALOG_SECTIONS = catalogFile.sections || [];
      PRESETS = presets;
      COURSES_CATALOG = toLegacyCatalog(CATALOG_SECTIONS);
      updateCatalogStatus();
      const checked = presets.courseDefaults && presets.courseDefaults.checked || {};
      const locks = presets.courseDefaults && presets.courseDefaults.lock || {};
      for (const course of COURSES_CATALOG) {
        if (checked[course.code] != null) course.defaultChecked = checked[course.code];
        if (locks[course.code] != null) course.defaultLock = locks[course.code];
        if (course.code === "SAS 1") {
          const ids = new Set((presets.preferred && presets.preferred["SAS 1"] && presets.preferred["SAS 1"].sectionIds) || []);
          course.sections.forEach(sec => { sec.preferred = ids.has(sec.id); });
        }
      }
      if (presets.generator) {
        const presetGen = JSON.parse(JSON.stringify(presets.generator));
        DEFAULT_GENERATOR_CONFIG = {
          ...DEFAULT_GENERATOR_CONFIG,
          ...presetGen,
          weights: { ...(DEFAULT_GENERATOR_CONFIG.weights || {}), ...(presetGen.weights || {}) }
        };
      }
      state.activeCourseFilter = COURSES_CATALOG[0] ? COURSES_CATALOG[0].code : "CMSC 128";
      indexCatalog();
      state.catalogIssues = GENERATOR.validateCatalog(COURSES_CATALOG);
      const catalogErrors = state.catalogIssues.filter(i => i.level === "error");
      if (catalogErrors.length) {
        console.warn("Catalog validation errors", catalogErrors);
        PlannerToast.push(`Catalog check found ${catalogErrors.length} error(s) — see the import report.`, "error");
      }
    }

    /**
     * Hide the mobile action bar while the on-screen keyboard is up: any
     * text-entry focus plus a visualViewport height collapse counts.
     */
    function initMobileActionBar() {
      const bar = document.getElementById("mobile-action-bar");
      if (!bar) return;
      const textEntry = 'input:not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="range"]):not([type="color"]):not([type="button"]):not([type="submit"]):not([type="reset"]), select, textarea';
      const isEditing = (el) => !!el && (el.isContentEditable || (el.matches && el.matches(textEntry)));
      const sync = () => {
        const vv = window.visualViewport;
        const shrunk = vv ? (window.innerHeight - vv.height > 120) : false;
        bar.classList.toggle("is-keyboard-open", isEditing(document.activeElement) || shrunk);
      };
      document.addEventListener("focusin", sync);
      document.addEventListener("focusout", () => requestAnimationFrame(sync));
      if (window.visualViewport) {
        window.visualViewport.addEventListener("resize", sync);
        window.visualViewport.addEventListener("scroll", sync);
      }
      window.addEventListener("resize", sync);
      sync();
    }

    /**
     * The sticky mini-summary pins directly under the sticky header, so it needs
     * the header's rendered height. Kept in a custom property so it survives
     * header wrapping at narrow widths.
     */
    function syncStickyHeaderOffset() {
      const header = document.querySelector("header");
      if (!header) return;
      const height = Math.round(header.getBoundingClientRect().height);
      document.documentElement.style.setProperty("--builder-header-h", `${height}px`);
    }

    async function init() {
      try {
        await loadCatalog();
      } catch (err) {
        renderCatalogError(err);
        return;
      }
      syncStickyHeaderOffset();
      syncPreviewRailHeight();
      initMobileActionBar();
      const themeBtn = document.getElementById("theme-toggle");
      if (themeBtn) {
        themeBtn.setAttribute("aria-pressed", String(document.documentElement.classList.contains("dark")));
        themeBtn.addEventListener("click", toggleDarkMode);
      }
      window.addEventListener("resize", syncStickyHeaderOffset);
      window.addEventListener("resize", syncPreviewRailHeight);
      if (typeof ResizeObserver === "function") {
        const header = document.querySelector("header");
        if (header) new ResizeObserver(syncStickyHeaderOffset).observe(header);
        const timetable = document.getElementById("print-area");
        if (timetable) new ResizeObserver(syncPreviewRailHeight).observe(timetable);
      }
      const savedTheme = localStorage.getItem("smon1262:theme") || localStorage.getItem("uplb_theme");
      if (savedTheme === "dark" || (!savedTheme && window.matchMedia("(prefers-color-scheme: dark)").matches)) {
        document.documentElement.classList.add("dark");
      }

      buildGridSkeleton();
      document.getElementById("timetable-grid-body")?.addEventListener("pointerdown", handleGridPointerDown);
      initModalA11y();
      openHelpOnFirstVisit();
      populateTimeSelects();
      populateSasProfSelect(document.getElementById("palette-sas-prof"), "All SAS 1 Profs");
      renderSubjectFilterPills();
      renderCompactPalette();
      renderGeneratorCourseList();
      updateDraftBadge();
      updateGenDraftBadge();

      let initialGenCfg = DEFAULT_GENERATOR_CONFIG;
      try {
        const savedGen = JSON.parse(localStorage.getItem(STORAGE_KEY_GEN_CONFIG) || "null");
        if (savedGen && Array.isArray(savedGen.checkedCodes)) {
          initialGenCfg = savedGen;
        }
      } catch {}
      applyGeneratorConfig(initialGenCfg);
      setGeneratorMode(getGeneratorMode());
      scheduleLiveCount();

      switchWorkbenchTab("palette");

      let shareModule = null;
      try {
        shareModule = await import(assetUrl("../share.js"));
      } catch (err) {
        console.warn("Could not load share module", err);
      }

      let sharedConfig = null;
      try {
        sharedConfig = shareModule ? await shareModule.decodeConfig(location.hash) : null;
      } catch (err) {
        console.warn("Could not decode shared generator config", err);
      }
      if (sharedConfig) {
        applyGeneratorConfig(sharedConfig);
        persistActiveGeneratorConfig();
        runScheduleGenerator(true, true);
        PlannerToast.push("Loaded shared preferences. Tweak or build your own.", "success");
        return;
      }

      let shared = null;
      try {
        shared = shareModule ? await shareModule.decodeShare(location.hash) : null;
      } catch (err) {
        console.warn("Could not decode shared schedule", err);
      }

      if (shared) {
        state.selectedSectionIds = new Set((shared.sectionIds || []).filter(id => SECTION_MAP.has(id)));
        state.customBlocks = shared.customBlocks || [];
        refreshAll();
        if ((shared.sections || []).length) {
          PlannerToast.push("Custom sections from this link aren't supported in the builder yet.", "error");
        } else {
          PlannerToast.push("Loaded the shared schedule. Tweak it or save your own copy.", "success");
        }
        return;
      }

      const startFresh = new URLSearchParams(location.search).get("new") === "1";
      if (startFresh) {
        applyGeneratorConfig(DEFAULT_GENERATOR_CONFIG);
        runScheduleGenerator(true, true);
        return;
      }

      try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY_SCHEDULE) || "null") || getAutosave();
        if (saved && (Array.isArray(saved.sectionIds) || Array.isArray(saved.customBlocks))) {
          state.selectedSectionIds = new Set((saved.sectionIds || []).filter(id => SECTION_MAP.has(id)));
          state.customBlocks = saved.customBlocks || [];
          refreshAll();
          runScheduleGenerator(true, false);
          applyOneLabPerDayIfNeeded(true);
        } else {
          runScheduleGenerator(true, true);
        }
      } catch (err) {
        runScheduleGenerator(true, true);
      }
    }

    function buildGridSkeleton() {
      const body = document.getElementById("timetable-grid-body");
      if (!body) return;
      body.innerHTML = "";

      const numRows = (GRID_END - GRID_START) / SLOT_MINS;
      const totalHeightPx = numRows * ROW_HEIGHT_PX;

      const timeCol = document.createElement("div");
      timeCol.style.height = `${totalHeightPx}px`;
      timeCol.className = "relative border-r border-planner-pastel dark:border-planner-lilac/30 bg-planner-lavender/45 dark:bg-planner-plum-surface/55";

      for (let i = 0; i < numRows; i++) {
        const m = GRID_START + i * SLOT_MINS;
        const cell = document.createElement("div");
        cell.style.height = `${ROW_HEIGHT_PX}px`;
        cell.className = `px-1.5 flex items-start justify-end text-2xs font-mono leading-none pt-1 ${
          m % 60 === 0
            ? "border-t border-planner-pastel dark:border-planner-lilac/30 font-semibold text-planner-deep dark:text-planner-pastel"
            : "border-t border-dashed border-planner-pastel/45 dark:border-planner-lilac/15 text-transparent"
        }`;
        if (m % 60 === 0) cell.textContent = minsToTime(m);
        timeCol.appendChild(cell);
      }
      body.appendChild(timeCol);

      DAYS.forEach(day => {
        const dayCol = document.createElement("div");
        dayCol.style.height = `${totalHeightPx}px`;
        dayCol.className = "relative border-l border-planner-pastel dark:border-planner-lilac/30";

        for (let i = 0; i < numRows; i++) {
          const m = GRID_START + i * SLOT_MINS;
          const slot = document.createElement("div");
          slot.style.height = `${ROW_HEIGHT_PX}px`;
          slot.title = `Click to add custom block on ${DAY_NAMES[day]} at ${minsToTime(m)}`;
          slot.className = `cursor-pointer hover:bg-planner-lavender/70 dark:hover:bg-planner-plum-elevated/50 transition-colors ${
            m % 60 === 0
              ? "border-t border-planner-pastel dark:border-planner-lilac/30"
              : "border-t border-dashed border-planner-pastel/45 dark:border-planner-lilac/15"
          }`;
          slot.addEventListener("click", () => {
            // A drag on the empty grid opens the modal itself; swallow the click it leaves behind.
            if (suppressSlotClick) { suppressSlotClick = false; return; }
            openCustomModal(day, m);
          });
          dayCol.appendChild(slot);
        }

        const overlay = document.createElement("div");
        overlay.id = `grid-events-${day}`;
        overlay.className = "absolute inset-0 pointer-events-none";
        dayCol.appendChild(overlay);

        body.appendChild(dayCol);
      });
    }

    function populateTimeSelects() {
      const startSel = document.getElementById("cb-start");
      const endSel = document.getElementById("cb-end");
      startSel.innerHTML = "";
      endSel.innerHTML = "";

      for (let m = GRID_START; m <= GRID_END; m += 30) {
        if (m < GRID_END) startSel.add(new Option(minsToTime(m), m));
        if (m > GRID_START) endSel.add(new Option(minsToTime(m), m));
      }
      startSel.value = 12 * 60;
      endSel.value = 13 * 60;
    }

    /*************************************************************************
     * 5. COMPACT COURSE PALETTE & DRAG-AND-DROP ENGINE
     *************************************************************************/
    function setSubjectFilter(code) {
      state.activeCourseFilter = code;
      renderSubjectFilterPills();
      renderCompactPalette();
    }

    function togglePaletteNo4to7Filter() {
      state.paletteNo4to7Only = !state.paletteNo4to7Only;
      renderCompactPalette();
    }

    function togglePaletteEarlyFridayFilter() {
      state.paletteEarlyFridayOnly = !state.paletteEarlyFridayOnly;
      renderCompactPalette();
    }

    function toggleSasPreferredFilter() {
      state.sasProfFilter = state.sasProfFilter === "PREFERRED" ? "ALL" : "PREFERRED";
      renderCompactPalette();
    }

    function setSasProfFilter(profVal) {
      state.sasProfFilter = profVal || "ALL";
      renderCompactPalette();
    }

    /**
     * Clears every palette filter at once. Offered by the "no sections match"
     * state so an over-filtered palette is never a dead end.
     */
    function resetPaletteFilters() {
      state.paletteNo4to7Only = false;
      state.paletteEarlyFridayOnly = false;
      state.sasProfFilter = "ALL";
      state.activeCourseFilter = COURSES_CATALOG[0] ? COURSES_CATALOG[0].code : "CMSC 128";

      const search = document.getElementById("palette-search");
      if (search) search.value = "";
      const dayFilter = document.getElementById("palette-day-filter");
      if (dayFilter) dayFilter.value = "ALL";
      const sasSelect = document.getElementById("palette-sas-prof");
      if (sasSelect) sasSelect.value = "ALL";

      renderSubjectFilterPills();
      renderCompactPalette();
    }

    function renderSubjectFilterPills() {
      const container = document.getElementById("subject-filter-pills");
      const filters = ["ALL", ...COURSES_CATALOG.map(c => c.code)];

      container.innerHTML = filters.map(code => {
        const isActive = state.activeCourseFilter === code;
        const course = COURSES_CATALOG.find(c => c.code === code);
        const selectedCount = course
          ? course.sections.filter(s => state.selectedSectionIds.has(s.id)).length
          : state.selectedSectionIds.size;

        const style = course ? COLOR_STYLES[course.color] : null;
        const dotHtml = style ? `<span class="w-2 h-2 rounded-full ${style.accent}"></span>` : "";
        const badgeHtml = selectedCount > 0
          ? `<span class="px-1.5 py-0.2 rounded-full text-2xs font-extrabold ${isActive ? "bg-white/25 text-white" : "bg-planner-pastel/80 dark:bg-planner-plum-elevated text-planner-deep dark:text-planner-pastel"}">${selectedCount}</span>`
          : "";

        return `
          <button type="button" onclick="setSubjectFilter('${code}')" class="px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition ${isActive ? "bg-planner-deep text-white border-planner-deep dark:bg-planner-muted dark:text-planner-plum-deep dark:border-planner-muted shadow-2xs" : "bg-planner-paper dark:bg-planner-plum-surface text-planner-ink dark:text-planner-paper border-planner-pastel dark:border-planner-lilac/40 hover:bg-planner-lavender dark:hover:bg-planner-plum-elevated"}">
            ${dotHtml}
            <span>${code === "ALL" ? "All Subjects" : code}</span>
            ${badgeHtml}
          </button>
        `;
      }).join("");
    }

    function renderCompactPalette() {
      const grid = document.getElementById("compact-palette-grid");
      const searchQuery = (document.getElementById("palette-search")?.value || "").trim().toLowerCase();
      const dayFilter = document.getElementById("palette-day-filter")?.value || "ALL";

      const no4to7Btn = document.getElementById("palette-no-4to7-btn");
      if (no4to7Btn) {
        no4to7Btn.className = state.paletteNo4to7Only
          ? "px-2.5 py-1.5 rounded-xl text-xs font-bold border bg-planner-deep text-white border-planner-deep dark:bg-planner-muted dark:text-planner-plum-deep dark:border-planner-muted shadow-2xs transition flex items-center gap-1"
          : "px-2.5 py-1.5 rounded-xl text-xs font-bold border bg-planner-paper dark:bg-planner-plum-surface text-planner-ink dark:text-planner-paper border-planner-pastel dark:border-planner-lilac/40 hover:bg-planner-lavender dark:hover:bg-planner-plum-elevated transition flex items-center gap-1";
      }

      const earlyFriBtn = document.getElementById("palette-early-fri-btn");
      if (earlyFriBtn) {
        earlyFriBtn.className = state.paletteEarlyFridayOnly
          ? "px-2.5 py-1.5 rounded-xl text-xs font-bold border bg-planner-deep text-white border-planner-deep dark:bg-planner-muted dark:text-planner-plum-deep dark:border-planner-muted shadow-2xs transition flex items-center gap-1"
          : "px-2.5 py-1.5 rounded-xl text-xs font-bold border bg-planner-paper dark:bg-planner-plum-surface text-planner-ink dark:text-planner-paper border-planner-pastel dark:border-planner-lilac/40 hover:bg-planner-lavender dark:hover:bg-planner-plum-elevated transition flex items-center gap-1";
      }

      const sasWrap = document.getElementById("sas-pref-pill-wrap");
      const sasBtn = document.getElementById("sas-pref-btn");
      const sasSelect = document.getElementById("palette-sas-prof");
      if (state.activeCourseFilter === "SAS 1" || state.activeCourseFilter === "ALL") {
        sasWrap.classList.remove("hidden");
        const isPrefOnly = state.sasProfFilter === "PREFERRED";
        sasBtn.className = isPrefOnly
          ? "px-2.5 py-1.5 rounded-xl text-xs font-bold border bg-teal-600 text-white border-teal-600 shadow-2xs transition flex items-center gap-1"
          : "px-2.5 py-1.5 rounded-xl text-xs font-bold border bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800 transition flex items-center gap-1";
        if (sasSelect) sasSelect.value = state.sasProfFilter;
      } else {
        sasWrap.classList.add("hidden");
      }

      let sections = [];
      COURSES_CATALOG.forEach(course => {
        if (state.activeCourseFilter !== "ALL" && course.code !== state.activeCourseFilter) return;
        course.sections.forEach(sec => {
          if (!matchesDayFilter(sec.days, dayFilter)) return;
          if (state.paletteNo4to7Only && sec.start < 19 * 60 && sec.end > 16 * 60) return;
          if (state.paletteEarlyFridayOnly && sec.days.includes("F") && sec.end > 16 * 60) return;
          if (course.code === "SAS 1") {
            if (state.sasProfFilter === "PREFERRED" && !sec.preferred) return;
            if (state.sasProfFilter !== "ALL" && state.sasProfFilter !== "PREFERRED" && sec.faculty !== state.sasProfFilter) return;
          }
          const fullSec = SECTION_MAP.get(sec.id);
          if (searchQuery) {
            const hay = `${fullSec.courseCode} ${fullSec.section} ${fullSec.type} ${fullSec.days.join("")} ${fullSec.room} ${fullSec.faculty || ""} ${facultyDisplayName(fullSec.faculty) || ""} ${fullSec.topic || ""}`.toLowerCase();
            if (!hay.includes(searchQuery)) return;
          }
          sections.push(fullSec);
        });
      });

      if (sections.length === 0) {
        PlannerEmptyState.render(grid, {
          kind: "filter",
          title: "No sections match those filters",
          body: "Widen the day, time or search filters to see the available sections again.",
          className: "col-span-full",
          actions: [
            { label: "Clear filters", primary: true, onClick: () => resetPaletteFilters() }
          ]
        });
        return;
      }

      grid.innerHTML = sections.map(sec => {
        const style = COLOR_STYLES[sec.color];
        const isSelected = state.selectedSectionIds.has(sec.id);
        const timeStr = `${sec.days.join("")} ${minsToCompact(sec.start)}–${minsToCompact(sec.end)}`;
        const flags = sectionFlags(sec);
        const flagText = flags.length ? ` · ${flags.join(" · ")}` : "";
        const subLine = (sec.topic ? sec.topic : (sec.faculty && sec.faculty !== "TBA" ? facultyDisplayName(sec.faculty) : `${sec.room} · ${slotsLabel(sec)}`)) + flagText;

        return `
          <div draggable="true"
               ondragstart="handleCardDragStart(event, '${sec.id}')"
               ondragend="handleCardDragEnd(event)"
               onclick="toggleSectionSelection('${sec.id}')"
               title="Drag onto timetable above or click to toggle"
               class="draggable-card rounded-xl border p-2.5 transition-all flex flex-col justify-between gap-1.5 ${isSelected ? `${style.bg} ${style.border} ring-2 ring-planner-deep/60 dark:ring-planner-lilac/60 ${style.text}` : "bg-white dark:bg-planner-plum border-planner-pastel dark:border-planner-lilac/35 hover:border-planner-muted dark:hover:border-planner-lilac shadow-2xs"}">
            <div class="flex items-center justify-between gap-1">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="text-planner-muted text-xs leading-none" aria-hidden="true">⋮⋮</span>
                <span class="w-2 h-2 rounded-full ${style.accent} shrink-0"></span>
                <span class="text-xs font-extrabold truncate">${sec.courseCode}</span>
                <span class="font-mono text-xs font-bold px-1.5 py-0.2 rounded bg-planner-lavender/70 dark:bg-planner-plum-surface text-planner-ink dark:text-planner-paper">${sec.section}</span>
              </div>
              <span class="text-2xs font-bold px-1.5 py-0.5 rounded uppercase ${sec.type === "LAB" ? "bg-planner-pastel/70 text-planner-ink dark:bg-planner-plum-elevated dark:text-planner-pastel" : "bg-planner-lavender/70 text-planner-deep dark:bg-planner-plum-surface dark:text-planner-ink-soft"}">${sec.type}</span>
            </div>

            <div class="text-xs font-semibold text-planner-ink dark:text-planner-paper flex items-center justify-between">
              <span>${timeStr}</span>
              <span class="text-2xs font-normal text-planner-muted dark:text-planner-ink-soft">${sec.room}</span>
            </div>

            <div class="flex items-center justify-between gap-1 pt-1 border-t border-planner-pastel/60 dark:border-planner-lilac/25 text-2xs text-planner-ink/70 dark:text-planner-ink-soft">
              <span class="truncate">${subLine}</span>
              <button type="button" onclick="event.stopPropagation(); toggleSectionSelection('${sec.id}')" class="shrink-0 px-2 py-0.5 rounded-lg font-bold transition ${isSelected ? "bg-planner-deep text-white dark:bg-planner-muted dark:text-planner-plum-deep" : "bg-planner-lavender/70 dark:bg-planner-plum-surface text-planner-ink dark:text-planner-paper hover:bg-planner-pastel/80 dark:hover:bg-planner-plum-elevated"}">
                ${isSelected ? "✓ Added" : "+ Select"}
              </button>
            </div>
          </div>
        `;
      }).join("");
    }

    function getSectionsToApplyWithPairing(secId) {
      const sec = SECTION_MAP.get(secId);
      if (!sec) return [];
      const autoPair = document.getElementById("auto-pair-toggle").checked;
      const result = [sec];

      if (autoPair && sec.type === "LAB" && sec.parent) {
        const course = COURSES_CATALOG.find(c => c.code === sec.courseCode);
        const parentLec = course.sections.find(s => s.type === "LEC" && s.section === sec.parent);
        if (parentLec) {
          result.unshift(SECTION_MAP.get(parentLec.id));
        }
      }
      return result;
    }

    function handleCardDragStart(e, secId) {
      state.draggedSectionId = secId;
      e.dataTransfer.effectAllowed = "copy";
      e.dataTransfer.setData("text/plain", secId);
      e.currentTarget.classList.add("opacity-50", "scale-95");

      const ttCard = document.getElementById("timetable-card");
      ttCard.classList.add("border-emerald-600", "dark:border-emerald-500", "ring-2", "ring-emerald-600/20");
      document.getElementById("drop-status-pill").classList.remove("hidden");

      renderGhostPreviewOnTimetable(secId);
    }

    function handleCardDragEnd(e) {
      e.currentTarget.classList.remove("opacity-50", "scale-95");
      clearGhostPreview();
    }

    function handleTimetableDragOver(e) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    }

    function handleTimetableDragLeave(e) {}

    function handleTimetableDrop(e) {
      e.preventDefault();
      const secId = e.dataTransfer.getData("text/plain") || state.draggedSectionId;
      clearGhostPreview();
      if (!secId) return;

      const sec = SECTION_MAP.get(secId);
      if (!sec) return;

      // The ghost already paints rose for a clash; block the drop the same way.
      const blocked = conflictForDrop(secId);
      if (blocked) {
        PlannerToast.push(
          `Overlaps ${blocked.clash.code} ${blocked.clash.section} (${formatDaysShort(blocked.clash.days)} ${minsToCompact(blocked.clash.start)}–${minsToCompact(blocked.clash.end)}) — drop blocked`,
          "error"
        );
        return;
      }

      if (!state.selectedSectionIds.has(secId)) {
        toggleSectionSelection(secId);
        const bundle = getSectionsToApplyWithPairing(secId);
        const names = bundle.map(b => `${b.courseCode} ${b.section}`).join(" + ");
        PlannerToast.push(`Dropped ${names} onto timetable`, "success");
      } else {
        PlannerToast.push(`${sec.courseCode} ${sec.section} is already on your timetable`);
      }
    }

    /** "Mon Wed" style day list for short conflict messages. */
    function formatDaysShort(days) {
      return (days || []).map(d => DAY_NAMES[d] || d).join(" ");
    }

    /** First clash a pending drop bundle would cause, shared by ghost and drop. */
    function conflictForDrop(secId) {
      const bundle = getSectionsToApplyWithPairing(secId);
      if (bundle.length === 0) return null;
      const autoPair = document.getElementById("auto-pair-toggle").checked;
      const existingItems = getActiveItems().filter(it => {
        if (it.isCustom) return true;
        if (!autoPair) return it.uid !== secId;
        return it.code !== bundle[0].courseCode;
      });
      for (const sec of bundle) {
        const clash = existingItems.find(ex =>
          ex.start < sec.end && sec.start < ex.end && ex.days.some(d => sec.days.includes(d))
        );
        if (clash) return { sec, clash };
      }
      return null;
    }

    function renderGhostPreviewOnTimetable(secId) {
      document.querySelectorAll(".ghost-preview, .ghost-conflict-pill").forEach(el => el.remove());
      const bundle = getSectionsToApplyWithPairing(secId);
      if (bundle.length === 0) return;

      const autoPair = document.getElementById("auto-pair-toggle").checked;
      const existingItems = getActiveItems().filter(it => {
        if (it.isCustom) return true;
        if (!autoPair) return it.uid !== secId;
        return it.code !== bundle[0].courseCode;
      });

      bundle.forEach(sec => {
        const clash = existingItems.find(ex =>
          ex.start < sec.end && sec.start < ex.end && ex.days.some(d => sec.days.includes(d))
        );
        const hasConflict = Boolean(clash);

        sec.days.forEach(day => {
          const overlay = document.getElementById(`grid-events-${day}`);
          if (!overlay) return;

          const topPx = ((sec.start - GRID_START) / SLOT_MINS) * ROW_HEIGHT_PX;
          const heightPx = Math.max(((sec.end - sec.start) / SLOT_MINS) * ROW_HEIGHT_PX - 2, 20);

          const ghost = document.createElement("div");
          ghost.style.top = `${topPx + 1}px`;
          ghost.style.height = `${heightPx}px`;
          ghost.style.left = "3px";
          ghost.style.width = "calc(100% - 6px)";
          ghost.className = `ghost-preview pointer-events-none absolute z-30 rounded-xl border-2 border-dashed px-2 py-1 flex flex-col justify-center shadow-md ${
            hasConflict
              ? "bg-rose-500/25 border-rose-600 text-rose-950 dark:text-rose-100"
              : "bg-emerald-500/25 border-emerald-600 dark:border-emerald-400 text-emerald-950 dark:text-emerald-100"
          }`;

          ghost.innerHTML = `
            <div class="font-extrabold text-xs truncate">
              ${hasConflict ? "⚠ Conflict:" : "+ Drop:"} ${sec.courseCode} ${sec.section}
            </div>
            <div class="text-2xs font-semibold truncate">${minsToCompact(sec.start)}–${minsToCompact(sec.end)} · ${sec.room}</div>
          `;
          overlay.appendChild(ghost);

          if (hasConflict) {
            const pill = document.createElement("div");
            pill.className = "ghost-conflict-pill pointer-events-none absolute z-40 left-3 right-3 truncate rounded-md bg-rose-600 px-2 py-0.5 text-2xs font-bold text-white shadow";
            // Above the ghost normally; below it when there is no room at the top.
            pill.style.top = topPx >= 20 ? `${topPx - 18}px` : `${topPx + heightPx + 4}px`;
            pill.textContent = `Overlaps ${clash.code} ${clash.section} (${formatDaysShort(clash.days)} ${minsToCompact(clash.start)}–${minsToCompact(clash.end)})`;
            overlay.appendChild(pill);
          }
        });
      });
    }

    function clearGhostPreview() {
      state.draggedSectionId = null;
      document.querySelectorAll(".ghost-preview, .ghost-conflict-pill").forEach(el => el.remove());
      const ttCard = document.getElementById("timetable-card");
      ttCard.classList.remove("border-emerald-600", "dark:border-emerald-500", "ring-2", "ring-emerald-600/20");
      document.getElementById("drop-status-pill").classList.add("hidden");
    }

    function selectedLabConflictDays() {
      if (!GENERATOR || !GENERATOR.labConflictDays) return [];
      const sections = [...state.selectedSectionIds].map(id => SECTION_MAP.get(id)).filter(Boolean);
      return GENERATOR.labConflictDays(sections);
    }

    function describeLabConflicts(conflicts) {
      return conflicts.map(([day]) => DAY_NAMES[day] || day).join(", ");
    }

    function applyOneLabPerDayIfNeeded(announce = false) {
      if (!document.getElementById("gen-no-two-labs")?.checked) return false;
      const conflicts = selectedLabConflictDays();
      if (!conflicts.length) return false;
      const days = describeLabConflicts(conflicts);
      if (!state.generatedSchedules.length) {
        if (announce) PlannerToast.push(`One lab per day is on, but no compliant schedule was found (2 labs on ${days}).`, "error");
        return false;
      }
      applyGeneratedSchedule(0);
      if (announce) PlannerToast.push(`One lab per day is on — switched to a compliant schedule (no double labs on ${days}).`, "info");
      return true;
    }

    function toggleSectionSelection(secId, options = {}) {
      const sec = SECTION_MAP.get(secId);
      if (!sec) return;
      const record = options.record !== false;
      const priorSnapshot = record ? snapshotSchedule() : null;
      const autoPair = document.getElementById("auto-pair-toggle").checked;
      const adding = !state.selectedSectionIds.has(secId);
      const snapshot = new Set(state.selectedSectionIds);
      const beforeConflictDays = new Set(selectedLabConflictDays().map(([day]) => day));

      if (state.selectedSectionIds.has(secId)) {
        state.selectedSectionIds.delete(secId);
        if (autoPair && sec.type === "LEC") {
          COURSES_CATALOG.find(c => c.code === sec.courseCode).sections.forEach(s => {
            if (s.type === "LAB" && s.parent === sec.section) {
              state.selectedSectionIds.delete(s.id);
            }
          });
        }
      } else {
        if (autoPair) {
          const course = COURSES_CATALOG.find(c => c.code === sec.courseCode);
          if (sec.type === "LEC") {
            course.sections.forEach(s => {
              if (s.type === "LEC" && s.id !== sec.id) state.selectedSectionIds.delete(s.id);
              if (s.type === "LAB" && s.parent !== sec.section) state.selectedSectionIds.delete(s.id);
            });
          } else if (sec.type === "LAB") {
            course.sections.forEach(s => {
              if (s.type === "LAB" && s.id !== sec.id) state.selectedSectionIds.delete(s.id);
              if (s.type === "LEC" && s.section !== sec.parent) state.selectedSectionIds.delete(s.id);
              if (s.type === "LEC" && s.section === sec.parent) state.selectedSectionIds.add(s.id);
            });
          }
        }
        state.selectedSectionIds.add(secId);
      }

      if (adding && sec.type === "LAB") {
        const newConflicts = selectedLabConflictDays().filter(([day]) => !beforeConflictDays.has(day));
        if (newConflicts.length) {
          state.selectedSectionIds = snapshot;
          PlannerToast.push(`One lab per day is on — ${sec.courseCode} ${sec.section} would be a second lab on ${describeLabConflicts(newConflicts)}.`, "error");
          return;
        }
      }

      if (record) recordHistory(priorSnapshot);
      refreshAll();
    }

    /*************************************************************************
     * 6. TIMETABLE RENDERING, CONFLICT DETECTION & STATS
     *************************************************************************/
    function getActiveItems() {
      const items = [];
      state.selectedSectionIds.forEach(secId => {
        const sec = SECTION_MAP.get(secId);
        if (!sec) return;
        items.push({
          uid: sec.id,
          isCustom: false,
          code: sec.courseCode,
          title: sec.courseTitle,
          section: sec.section,
          type: sec.type,
          days: sec.days,
          start: sec.start,
          end: sec.end,
          room: sec.room,
          faculty: sec.topic ? `${sec.topic} (${facultyDisplayName(sec.faculty)})` : facultyDisplayName(sec.faculty),
          units: sec.units,
          color: sec.color
        });
      });

      state.customBlocks.forEach(cb => {
        items.push({
          uid: cb.id,
          isCustom: true,
          code: cb.title,
          title: cb.title,
          section: cb.section || "CUSTOM",
          type: "CUSTOM",
          days: cb.days,
          start: cb.start,
          end: cb.end,
          room: cb.room || "—",
          faculty: "Personal / Custom Block",
          units: Number(cb.units) || 0,
          color: cb.color || "slate"
        });
      });

      return items;
    }

    function detectConflicts(items) {
      const conflictingUids = new Set();
      const messages = [];
      // Structured twin of `messages`, so the banner rows can point at cards.
      const conflicts = [];

      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i];
          const b = items[j];
          const sharedDays = a.days.filter(d => b.days.includes(d));
          if (sharedDays.length > 0 && a.start < b.end && b.start < a.end) {
            conflictingUids.add(a.uid);
            conflictingUids.add(b.uid);
            const overlapStart = Math.max(a.start, b.start);
            const overlapEnd = Math.min(a.end, b.end);
            const text = `${a.code} (${a.section}) overlaps with ${b.code} (${b.section}) on ${sharedDays.join(", ")} (${minsToCompact(overlapStart)}–${minsToCompact(overlapEnd)})`;
            messages.push(text);
            conflicts.push({ text, uids: [a.uid, b.uid] });
          }
        }
      }
      return { conflictingUids, messages, conflicts };
    }

    /** Clicking a conflict row scrolls its cards into view and pulses them. */
    function focusConflict(button) {
      const uids = (button.dataset.uids || "").split(",").filter(Boolean);
      if (!uids.length) return;
      let first = null;
      uids.forEach(uid => {
        document.querySelectorAll(`[data-uid="${CSS.escape(uid)}"]`).forEach(card => {
          if (!first) first = card;
          card.classList.add("conflict-pulse");
          clearTimeout(card._conflictPulseTimer);
          card._conflictPulseTimer = setTimeout(() => card.classList.remove("conflict-pulse"), 2000);
        });
      });
      if (first) first.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
    }

    /*************************************************************************
     * 6c. DIRECT MANIPULATION — CUSTOM BLOCK DRAG / RESIZE
     *
     * Course sections stay fixed: they mirror AMIS and moving them would lie
     * about the real timetable. Only user-made blocks can be moved or resized.
     *************************************************************************/
    /** Snap to a quarter hour (SLOT_MINS / 2). Read lazily: SLOT_MINS is only
     *  assigned when loadCatalog() runs, after this module has evaluated. */
    function snapToQuarter(mins) {
      const step = SLOT_MINS / 2;
      return Math.round(mins / step) * step;
    }

    /** Day column under a pointer x position, or null when outside the grid. */
    function dayUnderPointer(clientX) {
      for (const day of DAYS) {
        const overlay = document.getElementById(`grid-events-${day}`);
        if (!overlay) continue;
        const rect = overlay.getBoundingClientRect();
        if (clientX >= rect.left && clientX <= rect.right) return day;
      }
      return null;
    }

    /** First course section clashing with a proposed span (custom blocks ignore each other). */
    function overlappingCourse(days, start, end, ignoreUid) {
      return getActiveItems().find(it => {
        if (it.uid === ignoreUid || it.isCustom) return false;
        if (!it.days.some(d => days.includes(d))) return false;
        return it.start < end && it.end > start;
      }) || null;
    }

    function startBlockDrag(event, block, mode) {
      event.preventDefault();
      const before = snapshotSchedule();
      const originY = event.clientY;
      const origStart = block.start;
      const origEnd = block.end;
      const origDays = [...block.days];
      const singleDay = origDays.length === 1 ? origDays[0] : null;
      const duration = origEnd - origStart;

      let ghost = null;
      let result = null;

      function paintGhost() {
        if (!result) return;
        const targetDay = result.days[0];
        const overlay = document.getElementById(`grid-events-${targetDay}`);
        if (!overlay) return;
        if (!ghost) {
          ghost = document.createElement("div");
          ghost.className = "cb-drag-ghost pointer-events-none absolute z-40 rounded-[10px] border-2 border-dashed px-2 py-1 text-2xs font-bold";
        }
        if (ghost.parentElement !== overlay) overlay.appendChild(ghost);
        ghost.style.top = `${((result.start - GRID_START) / SLOT_MINS) * ROW_HEIGHT_PX + 1}px`;
        ghost.style.height = `${Math.max(((result.end - result.start) / SLOT_MINS) * ROW_HEIGHT_PX - 2, 20)}px`;
        ghost.style.left = "2px";
        ghost.style.width = "calc(100% - 4px)";
        const clash = result.clash;
        ghost.className = `cb-drag-ghost pointer-events-none absolute z-40 rounded-[10px] border-2 border-dashed px-2 py-1 text-2xs font-bold ${clash ? "border-rose-500 bg-rose-500/25 text-rose-900 dark:text-rose-100" : "border-emerald-500 bg-emerald-500/25 text-emerald-900 dark:text-emerald-100"}`;
        ghost.textContent = clash
          ? `Overlaps ${clash.code} ${clash.section}`
          : `${minsToCompact(result.start)}–${minsToCompact(result.end)}`;
      }

      function onMove(moveEvent) {
        const dy = moveEvent.clientY - originY;
        const deltaMins = snapToQuarter((dy / ROW_HEIGHT_PX) * SLOT_MINS);
        let start = origStart;
        let end = origEnd;
        let days = origDays;

        if (mode === "resize") {
          end = Math.max(origStart + SLOT_MINS, Math.min(GRID_END, origEnd + deltaMins));
        } else {
          start = Math.max(GRID_START, Math.min(GRID_END - duration, origStart + deltaMins));
          end = start + duration;
          if (singleDay) {
            const day = dayUnderPointer(moveEvent.clientX);
            if (day) days = [day];
          }
        }

        result = {
          start,
          end,
          days,
          clash: overlappingCourse(days, start, end, block.id)
        };
        paintGhost();
      }

      function finish() {
        document.removeEventListener("pointermove", onMove);
        document.removeEventListener("pointerup", finish);
        if (ghost && ghost.isConnected) ghost.remove();
        if (!result) return;
        if (result.clash) {
          PlannerToast.push(`Overlaps ${result.clash.code} ${result.clash.section} — block not moved`, "error");
          return;
        }
        const changed = result.start !== origStart || result.end !== origEnd || result.days.join() !== origDays.join();
        if (!changed) return;
        recordHistory(before);
        block.start = result.start;
        block.end = result.end;
        block.days = result.days;
        refreshAll();
        PlannerToast.push(`Moved "${block.title}" to ${result.days.join(" ")} ${minsToCompact(result.start)}–${minsToCompact(result.end)}`, "success");
      }

      document.addEventListener("pointermove", onMove);
      document.addEventListener("pointerup", finish);
    }

    // Set while a draw-to-create drag is finishing, so the trailing slot click
    // does not open a second (default one-hour) modal.
    let suppressSlotClick = false;

    function snapToSlot(mins) {
      return Math.round(mins / SLOT_MINS) * SLOT_MINS;
    }

    /** Grid minutes under a pointer inside a day column. */
    function minutesAtPointer(day, clientY) {
      const overlay = document.getElementById(`grid-events-${day}`);
      if (!overlay) return null;
      const rect = overlay.getBoundingClientRect();
      const raw = GRID_START + ((clientY - rect.top) / ROW_HEIGHT_PX) * SLOT_MINS;
      return Math.max(GRID_START, Math.min(GRID_END, snapToSlot(raw)));
    }

    /**
     * Draw-to-create: press on empty grid, drag across a time range, release to
     * open the custom-block modal pre-filled with that day and range. A press
     * without movement is left alone so the plain slot click keeps working.
     */
    function startGridDraw(event, day) {
      const startMins = minutesAtPointer(day, event.clientY);
      if (startMins == null) return;
      const overlay = document.getElementById(`grid-events-${day}`);
      if (!overlay) return;

      const rect = document.createElement("div");
      rect.className = "cb-draw-rect pointer-events-none absolute z-30 rounded-[10px] border-2 border-dashed border-planner-deep bg-planner-lavender/50";
      rect.style.left = "2px";
      rect.style.width = "calc(100% - 4px)";
      rect.style.display = "none";
      overlay.appendChild(rect);

      let endMins = startMins;
      let moved = false;

      function paint() {
        const top = Math.min(startMins, endMins);
        const bottom = Math.max(startMins, endMins);
        const height = Math.max(bottom - top, SLOT_MINS);
        rect.style.display = bottom - top >= SLOT_MINS ? "block" : "none";
        rect.style.top = `${((top - GRID_START) / SLOT_MINS) * ROW_HEIGHT_PX + 1}px`;
        rect.style.height = `${(height / SLOT_MINS) * ROW_HEIGHT_PX - 2}px`;
      }

      function onMove(moveEvent) {
        const mins = minutesAtPointer(day, moveEvent.clientY);
        if (mins == null) return;
        if (mins !== startMins) moved = true;
        endMins = mins;
        paint();
      }

      function finish() {
        document.removeEventListener("pointermove", onMove);
        document.removeEventListener("pointerup", finish);
        rect.remove();
        if (!moved) return; // plain click: the slot's own handler opens a 1h block
        // Only the click that trails this pointerup should be swallowed; clear the
        // flag on the next tick in case the browser emits no click at all.
        suppressSlotClick = true;
        setTimeout(() => { suppressSlotClick = false; }, 0);
        const start = Math.min(startMins, endMins);
        const end = Math.max(Math.max(startMins, endMins), start + SLOT_MINS);
        openCustomModal(day, start, end);
      }

      document.addEventListener("pointermove", onMove);
      document.addEventListener("pointerup", finish);
    }

    function handleGridPointerDown(event) {
      if (event.button != null && event.button !== 0) return;
      const card = event.target.closest("[data-uid]");
      if (card) {
        // The remove button lives inside the card; let it click through.
        if (event.target.closest("button")) return;
        const block = state.customBlocks.find(cb => cb.id === card.dataset.uid);
        if (!block) return; // course sections are not draggable
        const mode = event.target.closest(".cb-resize-handle") ? "resize" : "move";
        startBlockDrag(event, block, mode);
        return;
      }
      const day = dayUnderPointer(event.clientX);
      if (!day) return;
      startGridDraw(event, day);
    }

    function computeScheduleMetrics(items) {
      const seenCourses = new Set();
      let totalUnits = 0;
      let totalMinutes = 0;

      items.forEach(it => {
        if (it.isCustom) {
          totalUnits += it.units;
        } else if (!seenCourses.has(it.code)) {
          seenCourses.add(it.code);
          totalUnits += it.units;
        }
        totalMinutes += (it.end - it.start) * it.days.length;
      });

      let longestDayMins = 0;
      let longestDayName = "";
      let totalGapMins = 0;

      DAYS.forEach(day => {
        const dayBlocks = items
          .filter(it => it.days.includes(day))
          .sort((a, b) => a.start - b.start);

        if (dayBlocks.length === 0) return;

        let dayClassMins = 0;
        dayBlocks.forEach(b => (dayClassMins += b.end - b.start));
        if (dayClassMins > longestDayMins) {
          longestDayMins = dayClassMins;
          longestDayName = `(${DAY_NAMES[day]})`;
        }

        for (let k = 1; k < dayBlocks.length; k++) {
          const gap = dayBlocks[k].start - dayBlocks[k - 1].end;
          if (gap > 0) totalGapMins += gap;
        }
      });

      return {
        totalUnits,
        weeklyHours: (totalMinutes / 60).toFixed(1),
        longestDayHours: longestDayMins > 0 ? `${(longestDayMins / 60).toFixed(1)}h` : "—",
        longestDayName,
        totalGapHours: (totalGapMins / 60).toFixed(1)
      };
    }

    /**
     * When the timetable is empty, offer the first three conflict-free solutions
     * as one-click starters instead of leaving a blank grid.
     */
    function renderStarterCoaching() {
      const panel = document.getElementById("starter-coaching");
      const list = document.getElementById("starter-coaching-list");
      if (!panel || !list) return;
      const empty = state.selectedSectionIds.size === 0 && (state.customBlocks || []).length === 0;
      const starters = (state.generatedSchedules || []).slice(0, 3);
      if (!empty || !starters.length) {
        panel.classList.add("hidden");
        list.innerHTML = "";
        return;
      }
      panel.classList.remove("hidden");
      list.innerHTML = starters.map((sol, idx) => {
        const m = sol.metrics || {};
        const units = m.totalUnits != null ? `${m.totalUnits}u` : "";
        const days = (m.busyDays || []).map(d => DAY_NAMES[d] || d).join(" ");
        const courses = (sol.sections || []).map(s => `${s.courseCode} ${s.section}`).join(", ");
        return `
          <div class="flex flex-col justify-between gap-2 rounded-xl border border-planner-pastel bg-planner-paper/70 p-2.5 dark:border-planner-lilac/35 dark:bg-planner-plum-surface/50">
            <div class="min-w-0">
              <div class="text-xs font-extrabold text-planner-ink dark:text-planner-paper">Starter ${idx + 1}${units ? ` · ${units}` : ""}</div>
              <div class="text-2xs font-semibold text-planner-ink-soft dark:text-planner-ink-soft">${escapeHtml(days)}</div>
              <div class="truncate text-2xs text-planner-ink/70 dark:text-planner-ink-soft" title="${escapeHtml(courses)}">${escapeHtml(courses)}</div>
            </div>
            <button type="button" onclick="applyGeneratedSchedule(${idx})" class="rounded-lg bg-planner-deep px-2.5 py-1 text-xs font-bold text-white transition hover:bg-planner-ink dark:bg-planner-muted dark:text-planner-plum-deep dark:hover:bg-planner-lilac">Use starter ${idx + 1}</button>
          </div>`;
      }).join("");
    }

    function renderTimetable() {
      const items = getActiveItems();
      const { conflictingUids, messages, conflicts } = detectConflicts(items);

      const banner = document.getElementById("conflict-banner");
      const details = document.getElementById("conflict-details");
      if (messages.length > 0) {
        banner.classList.remove("hidden");
        details.innerHTML = conflicts.map(c => `
          <li>
            <button type="button" data-uids="${escapeHtml(c.uids.join(","))}" onclick="focusConflict(this)" class="text-left underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none">${escapeHtml(c.text)}</button>
          </li>
        `).join("");
      } else {
        banner.classList.add("hidden");
        details.innerHTML = "";
      }

      DAYS.forEach(day => {
        const overlay = document.getElementById(`grid-events-${day}`);
        if (!overlay) return;
        overlay.innerHTML = "";

        const dayEvents = items
          .filter(it => it.days.includes(day))
          .sort((a, b) => a.start - b.start || b.end - a.end);

        const columns = [];
        const placements = dayEvents.map(ev => {
          let colIdx = 0;
          while (columns[colIdx] && columns[colIdx] > ev.start) colIdx++;
          columns[colIdx] = ev.end;
          return { ev, colIdx };
        });

        placements.forEach(({ ev, colIdx }) => {
          const concurrentCount = Math.max(
            1,
            placements.filter(p => p.ev.start < ev.end && ev.start < p.ev.end).reduce((max, p) => Math.max(max, p.colIdx + 1), 1)
          );

          const topPx = ((ev.start - GRID_START) / SLOT_MINS) * ROW_HEIGHT_PX;
          const heightPx = Math.max(((ev.end - ev.start) / SLOT_MINS) * ROW_HEIGHT_PX - 2, 20);
          const widthPct = 100 / concurrentCount;
          const leftPct = colIdx * widthPct;

          const style = COLOR_STYLES[ev.color] || COLOR_STYLES.slate;
          const isConflict = conflictingUids.has(ev.uid);

          const card = document.createElement("div");
          card.dataset.uid = ev.uid;
          card.style.top = `${topPx + 1}px`;
          card.style.height = `${heightPx}px`;
          card.style.left = `calc(${leftPct}% + 2px)`;
          card.style.width = `calc(${widthPct}% - 4px)`;
          card.className = `pointer-events-auto absolute rounded-[10px] border border-l-[3.5px] px-2 py-1 flex flex-col justify-between overflow-hidden shadow-2xs transition-all group ${
            style.bg
          } ${style.border} ${style.text} ${isConflict ? "conflict-card z-20" : "z-10"}`;

          const compact = heightPx < 42;
          card.innerHTML = `
            <div class="flex items-start justify-between gap-1 leading-tight">
              <div class="min-w-0">
                <div class="font-extrabold text-xs truncate">
                  ${ev.code} <span class="font-mono font-bold">${ev.section}</span>
                </div>
                ${!compact ? `<div class="text-2xs font-medium ${style.sub} truncate">${minsToCompact(ev.start)}–${minsToCompact(ev.end)} · ${ev.room}</div>` : ""}
              </div>
              <button type="button" onclick="event.stopPropagation(); removeItemByUid('${ev.uid}', ${ev.isCustom})" title="Remove from schedule" class="opacity-0 group-hover:opacity-100 focus:opacity-100 w-4 h-4 rounded-md bg-black/10 dark:bg-white/15 hover:bg-rose-600 hover:text-white flex items-center justify-center text-2xs font-bold shrink-0 transition">
                ✕
              </button>
            </div>
            ${heightPx >= 64 ? `<div class="text-2xs opacity-80 truncate">${ev.type} · ${ev.faculty}</div>` : ""}
            ${ev.isCustom ? `<span class="cb-resize-handle absolute inset-x-0 bottom-0 h-2 cursor-ns-resize" title="Drag to resize" aria-hidden="true"></span>` : ""}
          `;
          if (ev.isCustom) card.style.cursor = "grab";
          overlay.appendChild(card);
        });
      });

      updateSummaryStatsAndTable(items);
    }

    function removeItemByUid(uid, isCustom) {
      let label;
      if (isCustom) {
        const block = state.customBlocks.find(cb => cb.id === uid);
        label = block ? (block.title || "custom block") : "custom block";
      } else {
        const sec = SECTION_MAP.get(uid);
        label = sec ? `${sec.courseCode} ${sec.section}` : "section";
      }

      recordHistory();
      if (isCustom) {
        state.customBlocks = state.customBlocks.filter(cb => cb.id !== uid);
        refreshAll();
      } else {
        toggleSectionSelection(uid, { record: false });
      }
      PlannerToast.push(`Removed ${label}`, "info", { action: { label: "Undo", onClick: undoSchedule } });
    }

    function renderRhythmHeatmap(items) {
      const container = document.querySelector("[data-rhythm-heatmap]");
      if (!container || !RHYTHM) return;
      container.innerHTML = RHYTHM.renderHeatmap(RHYTHM.buildHeatmap(items), { idPrefix: "builder-rhythm" });
    }

    function updateSummaryStatsAndTable(items) {
      const metrics = computeScheduleMetrics(items);

      ["", "-top", "-bottom"].forEach(suffix => {
        const uEl = document.getElementById(`stat-units${suffix}`);
        const hEl = document.getElementById(`stat-hours${suffix}`);
        const lEl = document.getElementById(`stat-longest${suffix}`);
        const gEl = document.getElementById(`stat-gaps${suffix}`);
        if (uEl) uEl.textContent = metrics.totalUnits;
        if (hEl) hEl.textContent = metrics.weeklyHours;
        if (lEl) lEl.textContent = metrics.longestDayHours;
        // Units live in the markup for both strips, so the value stays a plain number.
        if (gEl) gEl.textContent = metrics.totalGapHours;
      });
      const ldEl = document.getElementById("stat-longest-day");
      if (ldEl) ldEl.textContent = metrics.longestDayName;

      const badge = document.getElementById("enlisted-count-badge");
      if (badge) badge.textContent = items.length;

      renderRhythmHeatmap(items);

      const tbody = document.getElementById("summary-table-body");
      if (items.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="py-5 text-center text-planner-muted dark:text-planner-ink-soft">No classes or custom blocks selected yet. Drag cards onto the top timetable or use the Auto Generator!</td></tr>`;
        return;
      }

      const sorted = [...items].sort((a, b) => a.code.localeCompare(b.code) || (a.type === "LEC" ? -1 : 1));
      const seenCourses = new Set();

      tbody.innerHTML = sorted.map(it => {
        const style = COLOR_STYLES[it.color] || COLOR_STYLES.slate;
        let unitDisplay = "—";
        if (it.isCustom) {
          unitDisplay = it.units > 0 ? `${it.units}u` : "0";
        } else if (!seenCourses.has(it.code)) {
          seenCourses.add(it.code);
          unitDisplay = `${it.units}u`;
        }

        return `
          <tr class="hover:bg-planner-lavender/50 dark:hover:bg-planner-plum-elevated/60 transition">
            <td class="py-2 px-3 font-bold flex items-center gap-2">
              <span class="w-2 h-2 rounded-full ${style.accent}"></span>
              <span>${it.code}</span>
            </td>
            <td class="py-2 px-3 font-mono font-semibold">${it.section}</td>
            <td class="py-2 px-3"><span class="px-1.5 py-0.5 rounded text-2xs font-bold bg-planner-lavender dark:bg-planner-plum-elevated text-planner-ink/80 dark:text-planner-ink-soft">${it.type}</span></td>
            <td class="py-2 px-3 font-medium">${it.days.join("")} ${minsToCompact(it.start)}–${minsToCompact(it.end)}</td>
            <td class="py-2 px-3 text-planner-ink/80 dark:text-planner-ink-soft">${it.room}</td>
            <td class="py-2 px-3 text-planner-muted dark:text-planner-ink-soft max-w-[220px] truncate">${it.faculty}</td>
            <td class="py-2 px-3 font-semibold">${unitDisplay}</td>
            <td class="no-print py-2 px-3 text-right">
              <button onclick="removeItemByUid('${it.uid}', ${it.isCustom})" class="text-rose-600 hover:underline font-semibold text-xs">Remove</button>
            </td>
          </tr>
        `;
      }).join("");
    }

    function refreshAll() {
      renderSubjectFilterPills();
      renderCompactPalette();
      renderTimetable();
      renderStarterCoaching();
      localStorage.setItem(STORAGE_KEY_SCHEDULE, JSON.stringify({
        sectionIds: Array.from(state.selectedSectionIds),
        customBlocks: state.customBlocks
      }));
      scheduleAutosave();
    }

    function scheduleAutosave() {
      clearTimeout(autosaveTimer);
      autosaveTimer = setTimeout(writeAutosave, 300);
    }

    function writeAutosave() {
      try {
        localStorage.setItem(STORAGE_KEY_AUTOSAVE, JSON.stringify({
          id: "autosave",
          name: "Autosave",
          savedAt: new Date().toLocaleString(),
          sectionIds: Array.from(state.selectedSectionIds),
          customBlocks: state.customBlocks
        }));
      } catch {}
      renderDraftSwitcher();
    }

    function getAutosave() {
      try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY_AUTOSAVE) || "null");
        if (raw && Array.isArray(raw.sectionIds)) return raw;
      } catch {}
      return null;
    }

    /*************************************************************************
     * 6b. UNDO / REDO
     *
     * Snapshots cover the schedule selection, custom blocks and the generator
     * config. Capped so a long session cannot grow memory without bound.
     *************************************************************************/
    const HISTORY_LIMIT = 30;
    const undoHistory = [];
    const redoHistory = [];

    function snapshotSchedule() {
      return {
        selectionIds: Array.from(state.selectedSectionIds),
        customBlocks: JSON.parse(JSON.stringify(state.customBlocks || [])),
        generatorConfig: readCurrentGeneratorConfig(),
      };
    }

    function recordHistory(snapshot) {
      undoHistory.push(snapshot || snapshotSchedule());
      if (undoHistory.length > HISTORY_LIMIT) undoHistory.shift();
      redoHistory.length = 0;
    }

    function restoreSnapshot(snapshot) {
      state.selectedSectionIds = new Set((snapshot.selectionIds || []).filter(id => SECTION_MAP.has(id)));
      state.customBlocks = JSON.parse(JSON.stringify(snapshot.customBlocks || []));
      if (snapshot.generatorConfig) applyGeneratorConfig(snapshot.generatorConfig);
      refreshAll();
    }

    function undoSchedule() {
      if (!undoHistory.length) {
        PlannerToast.push("Nothing to undo", "info");
        return;
      }
      const snapshot = undoHistory.pop();
      redoHistory.push(snapshotSchedule());
      restoreSnapshot(snapshot);
      PlannerToast.push("Undid the last change", "info");
    }

    function redoSchedule() {
      if (!redoHistory.length) {
        PlannerToast.push("Nothing to redo", "info");
        return;
      }
      const snapshot = redoHistory.pop();
      undoHistory.push(snapshotSchedule());
      restoreSnapshot(snapshot);
      PlannerToast.push("Redid the change", "info");
    }

    function isTypingTarget(target) {
      if (!target) return false;
      const tag = (target.tagName || "").toLowerCase();
      if (tag === "textarea" || tag === "select") return true;
      if (tag === "input") {
        const type = (target.getAttribute("type") || "").toLowerCase();
        return type !== "checkbox" && type !== "radio";
      }
      return target.isContentEditable === true;
    }

    document.addEventListener("keydown", (event) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      if ((event.key || "").toLowerCase() !== "z") return;
      if (isTypingTarget(event.target)) return;
      event.preventDefault();
      if (event.shiftKey) redoSchedule();
      else undoSchedule();
    });

    /*************************************************************************
     * 7. CUSTOM MANUAL BLOCKS
     *************************************************************************/
    function clearAllSchedule() {
      recordHistory();
      state.selectedSectionIds.clear();
      state.customBlocks = [];
      refreshAll();
      PlannerToast.push("Cleared schedule", "info", { action: { label: "Undo", onClick: undoSchedule } });
    }

    function openCustomModal(defaultDay = null, defaultStartMins = null, defaultEndMins = null) {
      const modal = document.getElementById("custom-modal");
      document.getElementById("custom-block-form").reset();
      document.querySelectorAll('input[name="cb-days"]').forEach(cb => {
        cb.checked = defaultDay ? cb.value === defaultDay : false;
      });
      if (defaultStartMins !== null) {
        document.getElementById("cb-start").value = defaultStartMins;
        document.getElementById("cb-end").value = defaultEndMins != null ? defaultEndMins : Math.min(defaultStartMins + 60, GRID_END);
      } else {
        document.getElementById("cb-start").value = 12 * 60;
        document.getElementById("cb-end").value = 13 * 60;
      }
      modal.classList.remove("hidden");
    }

    function closeCustomModal() {
      document.getElementById("custom-modal").classList.add("hidden");
    }

    function saveCustomBlock(e) {
      e.preventDefault();
      const title = document.getElementById("cb-title").value.trim();
      const section = document.getElementById("cb-section").value.trim();
      const room = document.getElementById("cb-room").value.trim();
      const start = Number(document.getElementById("cb-start").value);
      const end = Number(document.getElementById("cb-end").value);
      const units = Number(document.getElementById("cb-units").value) || 0;
      const color = document.querySelector('input[name="cb-color"]:checked')?.value || "slate";
      const days = Array.from(document.querySelectorAll('input[name="cb-days"]:checked')).map(cb => cb.value);

      if (!title) return;
      if (days.length === 0) {
        PlannerToast.push("Please select at least one day of the week.", "error");
        return;
      }
      if (end <= start) {
        PlannerToast.push("End time must be after start time.", "error");
        return;
      }

      recordHistory();
      state.customBlocks.push({
        id: `CUSTOM-${Date.now()}`,
        title,
        section,
        room,
        days,
        start,
        end,
        units,
        color
      });

      closeCustomModal();
      refreshAll();
      PlannerToast.push(`Added "${title}" to timetable`, "success");
    }

    /*************************************************************************
     * 8. CONFLICT-FREE SCHEDULE GENERATOR & SAVED CHOICES ENGINE
     *************************************************************************/
    function switchWorkbenchTab(tab) {
      const tabs = ["palette", "generator", "summary"];
      const activeClasses = ["bg-planner-deep", "text-white", "dark:bg-planner-muted", "dark:text-planner-plum-deep", "shadow-2xs"];
      const inactiveClasses = ["bg-white", "dark:bg-planner-plum", "text-planner-ink", "dark:text-planner-paper", "border", "border-b-0", "border-planner-pastel", "dark:border-planner-lilac/40"];

      tabs.forEach(t => {
        const btn = document.getElementById(`wb-tab-${t}`);
        const panel = document.getElementById(`wb-panel-${t}`);
        if (t === tab) {
          btn.classList.add(...activeClasses);
          btn.classList.remove(...inactiveClasses);
          panel.classList.remove("hidden");
        } else {
          btn.classList.remove(...activeClasses);
          btn.classList.add(...inactiveClasses);
          panel.classList.add("hidden");
        }
      });
    }

    function renderGeneratorCourseList() {
      const container = document.getElementById("generator-course-list");
      container.innerHTML = "";

      COURSES_CATALOG.forEach(course => {
        const row = document.createElement("div");
        row.className = "bg-white dark:bg-planner-plum p-2 rounded-xl border border-planner-pastel dark:border-planner-lilac/35 flex flex-col gap-1.5";

        const lecs = course.sections.filter(s => s.type === "LEC");
        const labs = course.sections.filter(s => s.type === "LAB");
        let optionsHtml = `<option value="ANY">Any Sec</option>`;

        if (labs.length === 0) {
          lecs.forEach(l => {
            optionsHtml += `<option value="SEC:${l.id}">${l.section} (${l.days.join("")})</option>`;
          });
        } else {
          lecs.forEach(l => {
            optionsHtml += `<option value="LEC:${l.section}">Lec ${l.section}</option>`;
          });
          labs.forEach(lb => {
            optionsHtml += `<option value="PAIR:${lb.parent}|${lb.id}">${lb.section}</option>`;
          });
        }

        const isSas = course.code === "SAS 1";
        const facultyNames = getCourseFacultyNames(course);
        const facultyOptions = facultyNames
          .map(name => `<option value="${escapeHtml(name)}">${escapeHtml(facultyDisplayName(name))}</option>`)
          .join("");
        row.innerHTML = `
          <div class="flex items-center justify-between gap-1">
            <div class="flex items-center gap-1.5 min-w-0">
              <select onchange="persistActiveGeneratorConfig()" class="gen-course-state text-2xs font-bold rounded-lg border border-planner-pastel dark:border-planner-lilac/40 bg-planner-paper dark:bg-planner-plum-surface px-1 py-0.5 outline-none" data-code="${course.code}" title="Must / Want / Skip ${course.code}" aria-label="${course.code} priority">
                <option value="must" ${course.defaultChecked ? "selected" : ""}>Must</option>
                <option value="want">Want</option>
                <option value="skip" ${course.defaultChecked ? "" : "selected"}>Skip</option>
              </select>
              <span class="truncate text-xs font-bold">${course.code}</span>
            </div>
            <select onchange="persistActiveGeneratorConfig()" class="gen-course-day text-2xs font-semibold rounded-lg border border-planner-pastel dark:border-planner-lilac/40 bg-planner-paper dark:bg-planner-plum-surface px-1.5 py-0.5 outline-none" data-code="${course.code}" title="Filter meeting days for ${course.code}">
              <option value="ANY">Any Days</option>
              <option value="TTH">TTh Only</option>
              <option value="WF">WF Only</option>
              <option value="NO_FRI">No Fri</option>
              <option value="M">Mon Only</option>
            </select>
          </div>
          <div class="flex items-center gap-1">
            <select onchange="persistActiveGeneratorConfig()" class="gen-course-lock flex-1 text-xs rounded-lg border border-planner-pastel dark:border-planner-lilac/40 bg-planner-paper dark:bg-planner-plum-surface px-1.5 py-1 outline-none min-w-0" data-code="${course.code}">
              ${optionsHtml}
            </select>
            ${isSas ? `
              <select id="gen-sas-prof" onchange="onGenSasProfSelectChange(this.value)" class="flex-1 text-2xs font-semibold rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/50 text-teal-900 dark:text-teal-200 px-1.5 py-1 outline-none min-w-0" title="Filter SAS 1 professor">
              </select>
            ` : ""}
          </div>
          ${facultyNames.length ? `
            <details class="gen-faculty-details" data-code="${escapeHtml(course.code)}">
              <summary class="text-2xs font-semibold text-planner-muted dark:text-planner-ink-soft cursor-pointer select-none">Prof rules (${facultyNames.length})</summary>
              <div class="mt-1 grid grid-cols-2 gap-1">
                <label class="block text-2xs font-semibold text-emerald-700 dark:text-emerald-400">Prefer
                  <select multiple size="3" onchange="persistActiveGeneratorConfig()" class="gen-faculty-prefer mt-0.5 w-full text-2xs rounded border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-planner-plum-surface px-1 py-0.5 outline-none">${facultyOptions}</select>
                </label>
                <label class="block text-2xs font-semibold text-rose-700 dark:text-rose-400">Exclude
                  <select multiple size="3" onchange="persistActiveGeneratorConfig()" class="gen-faculty-exclude mt-0.5 w-full text-2xs rounded border border-rose-200 dark:border-rose-800 bg-white dark:bg-planner-plum-surface px-1 py-0.5 outline-none">${facultyOptions}</select>
                </label>
              </div>
            </details>
          ` : ""}
        `;
        container.appendChild(row);
      });

      populateSasProfSelect(document.getElementById("gen-sas-prof"), "Any Prof");
    }

    function onGenSasPreferredCheckboxChange(isChecked) {
      const sasProfSel = document.getElementById("gen-sas-prof");
      if (sasProfSel) {
        if (isChecked) {
          sasProfSel.value = "PREFERRED";
        } else if (sasProfSel.value === "PREFERRED") {
          sasProfSel.value = "ALL";
        }
      }
      persistActiveGeneratorConfig();
    }

    function onGenSasProfSelectChange(val) {
      const cb = document.getElementById("gen-sas-preferred");
      if (cb) {
        cb.checked = val === "PREFERRED";
      }
      persistActiveGeneratorConfig();
    }

    function numberFromInput(id) {
      const el = document.getElementById(id);
      if (!el || el.value === "") return null;
      const n = Number(el.value);
      return Number.isFinite(n) ? n : null;
    }

    function textFromInput(id) {
      return (document.getElementById(id)?.value || "").trim();
    }

    function readCurrentGeneratorConfig() {
      const checkedCodes = [];
      const wantCodes = [];
      document.querySelectorAll(".gen-course-state").forEach(sel => {
        if (sel.value === "must") checkedCodes.push(sel.dataset.code);
        else if (sel.value === "want") wantCodes.push(sel.dataset.code);
      });
      const dayFilters = {};
      document.querySelectorAll(".gen-course-day").forEach(sel => {
        dayFilters[sel.dataset.code] = sel.value;
      });
      const locks = {};
      document.querySelectorAll(".gen-course-lock").forEach(sel => {
        locks[sel.dataset.code] = sel.value;
      });
      const facultyRules = {};
      document.querySelectorAll(".gen-faculty-details").forEach(details => {
        const code = details.dataset.code;
        const prefer = Array.from(details.querySelectorAll(".gen-faculty-prefer option:checked")).map(option => option.value).filter(Boolean);
        const exclude = Array.from(details.querySelectorAll(".gen-faculty-exclude option:checked")).map(option => option.value).filter(Boolean);
        if (prefer.length || exclude.length) facultyRules[code] = { prefer, exclude };
      });
      const sasProf = document.getElementById("gen-sas-prof")?.value || (document.getElementById("gen-sas-preferred")?.checked ? "PREFERRED" : "ALL");
      return {
        checkedCodes,
        wantCodes,
        dayFilters,
        locks,
        facultyRules,
        sasProf,
        no7am: Boolean(document.getElementById("gen-no-7am")?.checked),
        no4to7pm: Boolean(document.getElementById("gen-no-4to7pm")?.checked),
        shortestFriday: Boolean(document.getElementById("gen-shortest-friday")?.checked),
        noTwoLabsPerDay: Boolean(document.getElementById("gen-no-two-labs")?.checked),
        sasPreferred: sasProf === "PREFERRED" || Boolean(document.getElementById("gen-sas-preferred")?.checked),
        allowConsent: Boolean(document.getElementById("gen-allow-consent")?.checked),
        allowSoftViolations: document.getElementById("gen-allow-soft")?.checked ? 1 : 0,
        diverseResults: document.getElementById("gen-diverse-results") ? Boolean(document.getElementById("gen-diverse-results").checked) : true,
        maxPerLecSignature: 3,
        respectCustom: Boolean(document.getElementById("gen-respect-custom")?.checked),
        sortBy: document.getElementById("gen-sort-by")?.value || "min-max-day",
        minUnits: numberFromInput("gen-min-units"),
        maxUnits: numberFromInput("gen-max-units"),
        earliestStart: numberFromInput("gen-earliest"),
        latestEnd: numberFromInput("gen-latest"),
        maxClassDays: numberFromInput("gen-max-days"),
        freeDay: textFromInput("gen-free-day") || null,
        maxDailySpanMins: numberFromInput("gen-max-span"),
        lunchBlock: Boolean(document.getElementById("gen-lunch")?.checked),
        excludeRooms: textFromInput("gen-exclude-rooms"),
        preferRooms: textFromInput("gen-prefer-rooms"),
        weights: {
          gap: numberFromInput("gen-w-gap"),
          maxDay: numberFromInput("gen-w-day"),
          days: numberFromInput("gen-w-days"),
          startEnd: numberFromInput("gen-w-span"),
          room: numberFromInput("gen-w-room")
        }
      };
    }

    const STORAGE_KEY_GEN_MODE = "smon1262:gen-mode";
    const GEN_MODE_ACTIVE = "rounded-lg bg-planner-deep px-2 py-0.5 text-2xs font-bold text-white dark:bg-planner-muted dark:text-planner-plum-deep";
    const GEN_MODE_IDLE = "rounded-lg px-2 py-0.5 text-2xs font-bold text-planner-ink hover:bg-planner-lavender/70 dark:text-planner-paper dark:hover:bg-planner-plum-elevated";

    function getGeneratorMode() {
      try {
        return localStorage.getItem(STORAGE_KEY_GEN_MODE) === "advanced" ? "advanced" : "quick";
      } catch {
        return "quick";
      }
    }

    /**
     * Quick shows the handful of knobs most people touch; Advanced reveals the
     * units/time/rooms details and the score weights. The choice is remembered.
     */
    function setGeneratorMode(mode, options = {}) {
      const advanced = mode === "advanced";
      try {
        localStorage.setItem(STORAGE_KEY_GEN_MODE, advanced ? "advanced" : "quick");
      } catch {}
      document.querySelectorAll(".gen-advanced").forEach(el => el.classList.toggle("hidden", !advanced));
      if (advanced && options.openDetails !== false) {
        document.querySelectorAll("#wb-panel-generator details.gen-advanced").forEach(d => { d.open = true; });
      }
      ["quick", "advanced"].forEach(m => {
        const btn = document.getElementById(`gen-mode-${m}`);
        if (!btn) return;
        const active = m === mode;
        btn.className = active ? GEN_MODE_ACTIVE : GEN_MODE_IDLE;
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });
    }

    function applyGeneratorConfig(cfg) {
      if (!cfg) return;
      const checkedSet = new Set(cfg.checkedCodes || []);
      const wantSet = new Set(cfg.wantCodes || []);
      document.querySelectorAll(".gen-course-state").forEach(sel => {
        const code = sel.dataset.code;
        sel.value = wantSet.has(code) ? "want" : (checkedSet.has(code) ? "must" : "skip");
      });
      document.querySelectorAll(".gen-course-day").forEach(sel => {
        const val = cfg.dayFilters?.[sel.dataset.code] || "ANY";
        sel.value = Array.from(sel.options).some(o => o.value === val) ? val : "ANY";
      });
      document.querySelectorAll(".gen-course-lock").forEach(sel => {
        const val = cfg.locks?.[sel.dataset.code] || "ANY";
        sel.value = Array.from(sel.options).some(o => o.value === val) ? val : "ANY";
      });
      document.querySelectorAll(".gen-faculty-details").forEach(details => {
        const rules = cfg.facultyRules?.[details.dataset.code] || {};
        const prefer = new Set(rules.prefer || []);
        const exclude = new Set(rules.exclude || []);
        details.querySelectorAll(".gen-faculty-prefer option").forEach(option => { option.selected = prefer.has(option.value); });
        details.querySelectorAll(".gen-faculty-exclude option").forEach(option => { option.selected = exclude.has(option.value); });
      });
      const sasProfVal = cfg.sasProf || (cfg.sasPreferred ? "PREFERRED" : "ALL");
      const sasProfEl = document.getElementById("gen-sas-prof");
      if (sasProfEl) {
        sasProfEl.value = Array.from(sasProfEl.options).some(o => o.value === sasProfVal) ? sasProfVal : "ALL";
      }
      if (document.getElementById("gen-no-7am")) document.getElementById("gen-no-7am").checked = Boolean(cfg.no7am);
      if (document.getElementById("gen-no-4to7pm")) document.getElementById("gen-no-4to7pm").checked = Boolean(cfg.no4to7pm);
      if (document.getElementById("gen-shortest-friday")) document.getElementById("gen-shortest-friday").checked = Boolean(cfg.shortestFriday ?? cfg.earlyFriday);
      if (document.getElementById("gen-no-two-labs")) document.getElementById("gen-no-two-labs").checked = Boolean(cfg.noTwoLabsPerDay);
      if (document.getElementById("gen-sas-preferred")) document.getElementById("gen-sas-preferred").checked = sasProfVal === "PREFERRED";
      if (document.getElementById("gen-allow-consent")) document.getElementById("gen-allow-consent").checked = Boolean(cfg.allowConsent);
      if (document.getElementById("gen-allow-soft")) document.getElementById("gen-allow-soft").checked = Boolean(cfg.allowSoftViolations);
      if (document.getElementById("gen-diverse-results")) document.getElementById("gen-diverse-results").checked = cfg.diverseResults !== false;
      if (document.getElementById("gen-respect-custom")) document.getElementById("gen-respect-custom").checked = Boolean(cfg.respectCustom);
      if (document.getElementById("gen-sort-by") && cfg.sortBy) document.getElementById("gen-sort-by").value = cfg.sortBy;

      const setValue = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.value = value === null || value === undefined ? "" : String(value);
      };
      setValue("gen-min-units", cfg.minUnits);
      setValue("gen-max-units", cfg.maxUnits);
      setValue("gen-earliest", cfg.earliestStart);
      setValue("gen-latest", cfg.latestEnd);
      setValue("gen-max-days", cfg.maxClassDays);
      setValue("gen-free-day", cfg.freeDay);
      setValue("gen-max-span", cfg.maxDailySpanMins);
      setValue("gen-exclude-rooms", cfg.excludeRooms);
      setValue("gen-prefer-rooms", cfg.preferRooms);
      if (document.getElementById("gen-lunch")) document.getElementById("gen-lunch").checked = Boolean(cfg.lunchBlock);
      const weights = cfg.weights || {};
      setValue("gen-w-gap", weights.gap);
      setValue("gen-w-day", weights.maxDay);
      setValue("gen-w-days", weights.days);
      setValue("gen-w-span", weights.startEnd);
      setValue("gen-w-room", weights.room);
    }

    function persistActiveGeneratorConfig() {
      try {
        localStorage.setItem(STORAGE_KEY_GEN_CONFIG, JSON.stringify(readCurrentGeneratorConfig()));
      } catch {}
      scheduleLiveCount();
    }

    let liveCountTimer = null;

    /**
     * Cheap preview count while filters change: debounced, capped at 200
     * solutions / 20k nodes so it cannot block typing. The authoritative run
     * still only happens on an explicit click.
     */
    function scheduleLiveCount() {
      clearTimeout(liveCountTimer);
      const badge = document.getElementById("gen-live-count");
      if (badge) badge.textContent = "…";
      liveCountTimer = setTimeout(runLiveCount, 400);
    }

    function runLiveCount() {
      const badge = document.getElementById("gen-live-count");
      if (!badge) return;
      if (!GENERATOR || !COURSES_CATALOG.length) {
        badge.textContent = "";
        return;
      }
      const config = readCurrentGeneratorConfig();
      if (!config.checkedCodes.length) {
        badge.textContent = "";
        return;
      }
      try {
        // maxSolutions / maxNodes are the third options argument, not config fields.
        const result = GENERATOR.generateSchedules(COURSES_CATALOG, config, {
          maxSolutions: 200,
          maxNodes: 20000
        });
        const count = result.solutions.length;
        const capped = Boolean(result.stats?.capped || result.stats?.truncated);
        badge.textContent = count === 0 ? "0 valid" : `${capped ? "~" : ""}${count} valid`;
      } catch {
        badge.textContent = "";
      }
    }

    function onOneLabPerDayToggle(checked) {
      persistActiveGeneratorConfig();
      if (!checked) return;
      const conflicts = selectedLabConflictDays();
      if (!conflicts.length) return;
      const days = describeLabConflicts(conflicts);
      runScheduleGenerator(true, true);
      if (state.generatedSchedules.length) {
        PlannerToast.push(`One lab per day is on — replaced the extra lab on ${days} with a compliant schedule.`, "info");
      } else {
        PlannerToast.push(`One lab per day is on, but no compliant schedule was found (2 labs on ${days}).`, "error");
      }
    }

    function resetGeneratorToDefault() {
      applyGeneratorConfig(DEFAULT_GENERATOR_CONFIG);
      persistActiveGeneratorConfig();
      runScheduleGenerator(true, true);
      PlannerToast.push("Restored default Auto Generator choices", "success");
    }

    async function shareGeneratorConfig() {
      persistActiveGeneratorConfig();
      const config = readCurrentGeneratorConfig();
      try {
        const { encodeConfig } = await import(assetUrl("../share.js"));
        const hash = await encodeConfig(config);
        const url = `${location.origin}${location.pathname}#${hash}`;
        history.replaceState(null, "", `#${hash}`);
        try {
          await navigator.clipboard.writeText(url);
          PlannerToast.push("Share link copied — it restores these choices.", "success");
        } catch {
          PlannerToast.push("Share link is ready in the address bar.", "info");
        }
      } catch (err) {
        PlannerToast.push(`Could not build share link: ${err.message}`, "error");
      }
    }

    function getSavedGenChoices() {
      try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY_GEN_DRAFTS) || "[]");
      } catch {
        return [];
      }
    }

    function updateGenDraftBadge() {
      const el = document.getElementById("gen-draft-count");
      if (el) el.textContent = getSavedGenChoices().length;
    }

    function describeGenConfig(cfg) {
      const coursesStr = (cfg.checkedCodes || []).map(code => {
        const lock = cfg.locks?.[code];
        const dayF = cfg.dayFilters?.[code];
        const tags = [];
        if (dayF && dayF !== "ANY") tags.push(dayF);
        if (lock && lock !== "ANY") tags.push(lock.replace("LEC:", "Lec ").replace("SEC:", "").replace("PAIR:", ""));
        if (code === "SAS 1" && cfg.sasProf && cfg.sasProf !== "ALL") {
          tags.push(cfg.sasProf === "PREFERRED" ? "★Pref Profs" : facultyDisplayName(cfg.sasProf));
        }
        const rules = cfg.facultyRules?.[code];
        const plural = (count) => `${count} prof${count === 1 ? "" : "s"}`;
        if (rules?.prefer?.length) tags.push(`★${plural(rules.prefer.length)}`);
        if (rules?.exclude?.length) tags.push(`✕${plural(rules.exclude.length)}`);
        return tags.length > 0 ? `${code} (${tags.join(", ")})` : code;
      }).join(" · ");

      const flags = [];
      if (cfg.no7am) flags.push("No 7AM");
      if (cfg.no4to7pm) flags.push("No 4–7PM");
      if (cfg.shortestFriday ?? cfg.earlyFriday) flags.push("shortest Friday");
      if (cfg.noTwoLabsPerDay) flags.push("1 lab/day");
      if (cfg.allowConsent) flags.push("Consent OK");
      if (cfg.diverseResults === false) flags.push("All variants");
      if (cfg.respectCustom) flags.push("Respect Custom");
      if (cfg.minUnits != null || cfg.maxUnits != null) flags.push(cfg.minUnits != null && cfg.minUnits === cfg.maxUnits ? `Units ${cfg.minUnits}` : `Units ${cfg.minUnits ?? "0"}–${cfg.maxUnits ?? "∞"}`);
      if (cfg.freeDay) flags.push(`${cfg.freeDay} free`);
      if (cfg.maxClassDays != null) flags.push(`≤ ${cfg.maxClassDays} days`);
      if (cfg.lunchBlock) flags.push("Lunch free");
      if (cfg.excludeRooms) flags.push(`Avoid ${cfg.excludeRooms}`);
      return `${coursesStr || "No courses"} | ${flags.join(", ") || "No time filters"}`;
    }

    function openGenDraftsModal() {
      const cfg = readCurrentGeneratorConfig();
      const summaryBox = document.getElementById("gen-current-summary-box");
      if (summaryBox) {
        summaryBox.innerHTML = `<strong class="text-planner-ink dark:text-planner-paper">Current Setup:</strong> ${describeGenConfig(cfg)}`;
      }
      renderGenDraftsList();
      document.getElementById("gen-drafts-modal").classList.remove("hidden");
    }

    function closeGenDraftsModal() {
      document.getElementById("gen-drafts-modal").classList.add("hidden");
    }

    function saveCurrentGenChoice() {
      const nameInput = document.getElementById("gen-draft-name-input");
      const list = getSavedGenChoices();
      const name = nameInput.value.trim() || `Generator Choice ${list.length + 1}`;
      const config = readCurrentGeneratorConfig();

      list.unshift({
        id: Date.now(),
        name,
        savedAt: new Date().toLocaleString(),
        config
      });
      localStorage.setItem(STORAGE_KEY_GEN_DRAFTS, JSON.stringify(list));
      nameInput.value = "";
      updateGenDraftBadge();
      renderGenDraftsList();
      PlannerToast.push(`Saved generator choices "${name}"`, "success");
    }

    function loadGenChoice(id) {
      const item = getSavedGenChoices().find(d => d.id === id);
      if (!item || !item.config) return;
      applyGeneratorConfig(item.config);
      persistActiveGeneratorConfig();
      closeGenDraftsModal();
      runScheduleGenerator(true, true);
      PlannerToast.push(`Loaded "${item.name}"`, "success");
    }

    function deleteGenChoice(id) {
      const list = getSavedGenChoices().filter(d => d.id !== id);
      localStorage.setItem(STORAGE_KEY_GEN_DRAFTS, JSON.stringify(list));
      updateGenDraftBadge();
      renderGenDraftsList();
    }

    function renderGenDraftsList() {
      const listEl = document.getElementById("gen-drafts-list");
      const items = getSavedGenChoices();
      if (items.length === 0) {
        listEl.innerHTML = `<div class="p-4 text-center text-xs text-planner-muted dark:text-planner-ink-soft">No saved generator choices yet. Configure your courses &amp; filters above and click <strong>Save Choices</strong>.</div>`;
        return;
      }
      listEl.innerHTML = items.map(d => `
        <div class="p-2.5 flex items-center justify-between gap-2 text-xs">
          <div class="min-w-0">
            <div class="font-bold truncate">${d.name}</div>
            <div class="text-2xs text-planner-muted dark:text-planner-ink-soft truncate">${describeGenConfig(d.config)}</div>
            <div class="text-2xs text-planner-muted dark:text-planner-ink-soft">${d.savedAt}</div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button onclick="loadGenChoice(${d.id})" class="px-2.5 py-1 rounded-lg bg-planner-deep hover:bg-planner-ink dark:bg-planner-muted dark:text-planner-plum-deep text-white font-semibold text-xs transition">Apply</button>
            <button onclick="deleteGenChoice(${d.id})" class="px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950 font-semibold text-xs">Del</button>
          </div>
        </div>
      `).join("");
    }

    const GEN_FILTER_LABELS = {
      no7am: "No 7 AM",
      no4to7pm: "No 4–7 PM",
      earliestStart: "Earliest start",
      latestEnd: "Latest end",
      lunchBlock: "Lunch block",
      excludeRooms: "Excluded rooms",
      facultyExclude: "Excluded faculty",
      facultyPrefer: "Preferred faculty only",
      sasProf: "SAS 1 prof filter",
      fixedBlocks: "Custom blocks"
    };

    function renderGeneratorDiagnostics(result) {
      const wrapper = document.getElementById("gen-diagnostics");
      const el = document.getElementById("gen-diagnostics-body");
      if (!wrapper || !el) return;
      const diagnostics = result.diagnostics || [];
      const rows = [];
      diagnostics.forEach(d => {
        if (d.afterGlobal >= d.total && !d.orphanLabs.length) return;
        const steps = [`${d.total} bundle${d.total === 1 ? "" : "s"}`];
        if (d.afterDay !== d.total) steps.push(`${d.afterDay} after day filter`);
        if (d.afterLock !== d.afterDay) steps.push(`${d.afterLock} after lock`);
        if (d.afterCapacity != null && d.afterCapacity !== d.afterLock) steps.push(`${d.afterCapacity} after capacity`);
        if (d.afterConsent != null && d.afterConsent !== d.afterCapacity) steps.push(`${d.afterConsent} after consent`);
        const beforeGlobal = d.afterConsent ?? d.afterLock;
        if (d.afterGlobal !== beforeGlobal) {
          const drops = Object.entries(d.droppedBy || {});
          if (drops.length) {
            const named = drops.map(([key, n]) => `${GEN_FILTER_LABELS[key] || key} (removes ${n})`).join(", ");
            steps.push(`${d.afterGlobal} after ${named}`);
          } else {
            steps.push(`${d.afterGlobal} after global filters`);
          }
        }
        rows.push(`<div><strong>${escapeHtml(d.code)}</strong>: ${steps.join(" → ")}${d.orphanLabs.length ? ` · orphan lab(s): ${escapeHtml(d.orphanLabs.join(", "))}` : ""}</div>`);
      });
      (result.warnings || []).forEach(w => rows.push(`<div class="text-amber-600 dark:text-amber-400">${escapeHtml(w)}</div>`));
      (result.errors || []).forEach(e => rows.push(`<div class="text-rose-600 dark:text-rose-400">${escapeHtml(e)}</div>`));
      if (result.stats?.diversity?.enabled && result.stats.diversity.limited) {
        rows.push(`<div class="text-planner-muted dark:text-planner-ink-soft">Diverse results: at most ${result.stats.diversity.maxPerSignature} variants per LEC combination. Uncheck “Diverse results” to list every variant.</div>`);
      }
      if (result.stats?.truncated) {
        rows.push(`<div class="text-amber-600 dark:text-amber-400">Search stopped at ${result.stats.nodes.toLocaleString()} nodes; showing the best ${result.stats.kept.toLocaleString()} kept.</div>`);
      } else if (result.stats?.capped) {
        rows.push(`<div class="text-amber-600 dark:text-amber-400">More than ${result.stats.kept.toLocaleString()} valid schedules — showing only the best.</div>`);
      }
      if (!rows.length) {
        wrapper.classList.add("hidden");
        wrapper.open = false;
        el.innerHTML = "";
        return;
      }
      el.innerHTML = rows.join("");
      wrapper.classList.remove("hidden");
      // Expanded automatically only when there is nothing to show and the user needs a reason.
      wrapper.open = (result.solutions || []).length === 0;
    }

    let comboPreviewCollapsed = false;

    /**
     * On xl+ the preview rail is exactly as tall as the timetable card so the
     * two line up; the list scrolls inside the rail. Height comes from JS since
     * the timetable is content-sized.
     */
    function syncPreviewRailHeight() {
      const rail = document.getElementById("combo-preview-rail");
      const timetable = document.getElementById("print-area");
      if (!rail || !timetable) return;
      const wide = window.matchMedia("(min-width: 1280px)").matches;
      if (!wide || rail.hidden || rail.classList.contains("is-collapsed")) {
        rail.style.height = "";
        return;
      }
      rail.style.height = `${timetable.offsetHeight}px`;
    }

    function showComboRail() {
      const rail = document.getElementById("combo-preview-rail");
      if (rail) rail.hidden = false;
      syncPreviewRailHeight();
    }

    function hideComboRail() {
      const rail = document.getElementById("combo-preview-rail");
      if (rail) rail.hidden = true;
    }

    function setComboPreviewCollapsed(collapsed) {
      const rail = document.getElementById("combo-preview-rail");
      const toggle = document.getElementById("combo-preview-toggle");
      if (!rail) return;
      comboPreviewCollapsed = Boolean(collapsed);
      rail.classList.toggle("is-collapsed", comboPreviewCollapsed);
      syncPreviewRailHeight();
      if (toggle) {
        const label = comboPreviewCollapsed ? "Expand previews" : "Collapse previews";
        toggle.setAttribute("aria-expanded", String(!comboPreviewCollapsed));
        toggle.setAttribute("aria-label", label);
        toggle.setAttribute("title", label);
      }
    }

    function toggleComboPreviewRail() {
      setComboPreviewCollapsed(!comboPreviewCollapsed);
    }

    /** Slide-like list of generated combinations in the preview rail. */
    function renderComboPreviews(activeIdx) {
      const strip = document.getElementById("combo-preview-strip");
      if (!strip) return;
      const total = state.generatedSchedules.length;
      if (!total) {
        strip.innerHTML = "";
        return;
      }
      const count = Math.min(total, 30);
      strip.innerHTML = state.generatedSchedules.slice(0, count).map((sol, i) => `
        <button type="button" onclick="applyGeneratedSchedule(${i})" aria-label="Preview combination ${i + 1}" class="flex w-full items-center gap-2 rounded-xl border p-1.5 text-left transition ${
          i === activeIdx
            ? "border-planner-deep bg-planner-lavender/60 ring-2 ring-planner-deep/25 dark:border-planner-muted dark:bg-planner-plum-surface"
            : "border-planner-pastel bg-white hover:border-planner-deep dark:border-planner-lilac/35 dark:bg-planner-plum"
        }">
          <span class="w-5 shrink-0 text-center text-xs font-extrabold text-planner-ink dark:text-planner-paper">${i + 1}</span>
          ${thumbnailGridHTML(sol.sections, "lg")}
        </button>`).join("");
      const active = strip.children[activeIdx];
      if (active && typeof active.scrollIntoView === "function") {
        active.scrollIntoView({ block: "nearest" });
      }
    }

    function runScheduleGenerator(silent = false, autoApplyFirst = true) {
      persistActiveGeneratorConfig();
      const config = readCurrentGeneratorConfig();
      if (!config.checkedCodes.length) {
        if (!silent) PlannerToast.push("Select at least one course to generate schedules.", "error");
        return;
      }
      config.fixedBlocks = config.respectCustom
        ? state.customBlocks.map(cb => ({ days: cb.days, start: cb.start, end: cb.end }))
        : [];

      const result = GENERATOR.generateSchedules(COURSES_CATALOG, config);
      const { solutions, errors } = result;
      renderGeneratorDiagnostics(result);
      if (errors.length > 0) {
        clearGeneratedResults();
        if (!silent) PlannerToast.push(errors[0], "error");
        return;
      }
      if (solutions.length === 0) {
        clearGeneratedResults({ keepRail: true });
        renderGeneratorEmptyState();
        showComboRail();
        if (!silent) PlannerToast.push("0 conflict-free combinations found. Try relaxing filters or locks.", "error");
        return;
      }

      const enrichedSolutions = solutions.map(sol => ({
        ...sol,
        sections: sol.sections.map(section => SECTION_MAP.get(section.id) || section)
      }));
      state.generatedSchedules = enrichedSolutions;
      state.generatedIndex = 0;
      state.generatorTruncated = Boolean(result.stats?.truncated || result.stats?.capped);
      state.pinnedSchedules = [];
      renderPinnedCompare();
      document.getElementById("gen-empty-hint").classList.add("hidden");
      document.getElementById("gen-results-box").classList.remove("hidden");
      showComboRail();

      if (autoApplyFirst) {
        applyGeneratedSchedule(0);
      } else {
        renderGeneratedResultsUI(0);
      }
      if (!silent) {
        const count = enrichedSolutions.length.toLocaleString();
        if (result.stats?.truncated || result.stats?.capped) {
          PlannerToast.push(`Showing the best ${count} schedules from a larger space.`, "info");
        } else {
          PlannerToast.push(`Found ${count} conflict-free schedules!`, "success");
        }
      }
    }

    function clearGeneratedResults({ keepRail = false } = {}) {
      state.generatedSchedules = [];
      state.generatedIndex = 0;
      state.pinnedSchedules = [];
      renderPinnedCompare();
      renderComboPreviews(-1);
      document.getElementById("gen-results-box")?.classList.add("hidden");
      resetGenEmptyHint();
      document.getElementById("gen-empty-hint")?.classList.remove("hidden");
      if (!keepRail) hideComboRail();
    }

    /** Restore the stock "Ready to solve" hint after a failed run replaced it. */
    function resetGenEmptyHint() {
      const hint = document.getElementById("gen-empty-hint");
      if (!hint) return;
      hint.innerHTML =
        '<p class="font-semibold text-planner-ink dark:text-planner-paper">Ready to Solve Combinations (｡•̀ᴗ-)✧</p>' +
        '<p class="text-xs mt-1">Click <strong>Generate Schedules</strong> to find conflict-free timetables and apply them directly to the top grid.</p>';
    }

    /**
     * Shown when the generator proves there are zero valid timetables. Leaves the
     * previous results hidden and puts recovery actions where the hint was.
     */
    function renderGeneratorEmptyState() {
      const hint = document.getElementById("gen-empty-hint");
      if (!hint) return;
      PlannerEmptyState.render(hint, {
        kind: "generator",
        title: "No conflict-free combination exists",
        body: "Every combination of the checked courses clashes under the current filters. Loosen a constraint, unlock a section, or drop a course.",
        actions: [
          {
            label: "Relax time filters",
            primary: true,
            onClick: () => {
              resetGenEmptyHint();
              switchWorkbenchTab("generator");
              document.getElementById("wb-panel-generator")?.scrollIntoView({ behavior: "smooth", block: "start" });
              const noLate = document.getElementById("gen-no-4to7pm");
              if (noLate) noLate.checked = false;
              persistActiveGeneratorConfig();
            }
          },
          {
            label: "Back to filters",
            onClick: () => {
              resetGenEmptyHint();
              switchWorkbenchTab("generator");
              document.getElementById("wb-panel-generator")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }
          }
        ]
      });
      hint.classList.remove("hidden");
    }

    /**
     * The catalog never loaded, so there is no grid to draw. Replaces the old
     * behaviour of logging a toast and leaving the page permanently blank.
     */
    function renderCatalogError(err) {
      const body = document.getElementById("timetable-grid-body");
      if (!body) {
        PlannerToast.push(`Could not load catalog: ${err && err.message ? err.message : "unknown error"}`, "error");
        return;
      }
      PlannerEmptyState.render(body, {
        kind: "error",
        title: "The catalog did not load",
        body: `Could not fetch the course catalog (${err && err.message ? err.message : "unknown error"}). Check your connection, then try again.`,
        className: "col-span-full py-10",
        actions: [
          { label: "Try again", primary: true, onClick: () => location.reload() },
          { label: "Open the viewer", onClick: () => { location.href = "index.html"; } }
        ]
      });
    }

    function stepGeneratedSchedule(delta) {
      const total = state.generatedSchedules.length;
      if (total === 0) return;
      const nextIdx = (state.generatedIndex + delta + total) % total;
      applyGeneratedSchedule(nextIdx);
    }

    const SCHEDULE_PALETTE_HEX = {
      blue: "#5b8def", emerald: "#439a78", purple: "#704C96", amber: "#c98528",
      rose: "#b25bb5", teal: "#2e938a", pink: "#d16496", indigo: "#6a67ce",
      cyan: "#3a97b3", slate: "#7C5A9F"
    };

    /** Mini 6-day x 12-hour grid used by the result thumbnails. */
    function thumbnailGridHTML(sections, size = "sm") {
      const rows = 12; // 07:00–19:00
      const bars = [];
      (sections || []).forEach(sec => {
        (sec.days || []).forEach(day => {
          const dayIdx = DAYS.indexOf(day);
          if (dayIdx === -1) return;
          const top = Math.max(0, Math.min(100, ((sec.start - GRID_START) / (rows * 60)) * 100));
          const height = Math.max(2, ((sec.end - sec.start) / (rows * 60)) * 100);
          const left = (dayIdx / DAYS.length) * 100;
          const color = SCHEDULE_PALETTE_HEX[sec.color] || SCHEDULE_PALETTE_HEX.slate;
          bars.push(`<span style="position:absolute;top:${top}%;left:calc(${left}% + 0.5px);width:calc(${100 / DAYS.length}% - 1px);height:${height}%;background:${color}" class="rounded-[1px]"></span>`);
        });
      });
      const dims = size === "lg" ? "h-20 w-28" : "h-12 w-16";
      return `<span class="relative block ${dims} overflow-hidden rounded-md border border-planner-pastel bg-planner-paper dark:border-planner-lilac/30 dark:bg-planner-plum-deep" aria-hidden="true">${bars.join("")}</span>`;
    }

    function renderThumbStrip(activeIdx) {
      const strip = document.getElementById("gen-thumb-strip");
      if (!strip) return;
      const total = state.generatedSchedules.length;
      if (!total) {
        strip.innerHTML = "";
        return;
      }
      const count = Math.min(total, 40);
      strip.innerHTML = state.generatedSchedules.slice(0, count).map((sol, i) => `
        <button type="button" onclick="applyGeneratedSchedule(${i})" aria-label="Preview schedule ${i + 1}" class="shrink-0 rounded-lg border p-1 transition ${
          i === activeIdx
            ? "border-planner-deep ring-2 ring-planner-deep/30 dark:border-planner-muted dark:ring-planner-muted/30"
            : "border-planner-pastel hover:border-planner-deep dark:border-planner-lilac/40"
        }">
          ${thumbnailGridHTML(sol.sections)}
          <span class="mt-1 block text-2xs font-bold">#${i + 1}</span>
          <span class="block text-2xs text-planner-muted dark:text-planner-ink-soft">${(sol.metrics.gapMins / 60).toFixed(1)}h</span>
        </button>`).join("");
      const active = strip.children[activeIdx];
      if (active && typeof active.scrollIntoView === "function") {
        active.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    }

    function renderGeneratedResultsUI(idx) {
      const total = state.generatedSchedules.length;
      if (total === 0 || !state.generatedSchedules[idx]) return;
      state.generatedIndex = idx;
      const chosen = state.generatedSchedules[idx];

      document.getElementById("gen-total-count").textContent = `${total.toLocaleString()}${state.generatorTruncated ? "+" : ""}`;
      document.getElementById("gen-current-index").textContent = `${idx + 1} / ${total}`;
      renderThumbStrip(idx);
      renderComboPreviews(idx);

      const m = chosen.metrics;
      document.getElementById("gen-preview-metrics").innerHTML = `
        <div class="flex justify-between">
          <span>Units: <strong>${m.totalUnits}</strong></span>
          <span>Days: <strong>${m.daysUsed}</strong></span>
        </div>
        <div class="flex justify-between">
          <span>Idle Gaps: <strong>${(m.gapMins / 60).toFixed(1)}h</strong></span>
          <span>Max Day: <strong>${(m.maxDayMins / 60).toFixed(1)}h</strong></span>
        </div>
        <div class="flex justify-between text-2xs text-planner-muted dark:text-planner-ink-soft">
          <span>Earliest: ${m.earliestStart < 1440 ? minsToCompact(m.earliestStart) : "—"}</span>
          <span>Latest: ${m.latestEnd > 0 ? minsToCompact(m.latestEnd) : "—"}</span>
        </div>
        <div class="flex justify-between text-2xs text-planner-muted dark:text-planner-ink-soft">
          <span>Longest gap: ${(m.longestGapMins / 60).toFixed(1)}h</span>
          <span>Room misses: ${m.roomMisses || 0}</span>
        </div>
        ${m.softMisses ? `<div class="text-2xs font-bold text-amber-600 dark:text-amber-400">⚠ ${m.softMisses} soft miss${m.softMisses === 1 ? "" : "es"}</div>` : ""}
      `;

      const listContainer = document.getElementById("gen-list-container");
      const sliceEnd = Math.min(total, 30);
      listContainer.innerHTML = state.generatedSchedules.slice(0, sliceEnd).map((sol, i) => {
        const label = sol.sections
          .filter(s => s.type === "LAB" || !COURSES_CATALOG.find(c => c.code === s.courseCode).sections.some(x => x.type === "LAB"))
          .map(s => `${s.courseCode.replace("CMSC ", "")}:${s.section}`)
          .join(" · ");
        return `
          <button type="button" onclick="applyGeneratedSchedule(${i})" class="w-full text-left px-2 py-1 rounded-lg text-2xs font-mono truncate transition ${
            i === idx
              ? "bg-planner-deep text-white dark:bg-planner-muted dark:text-planner-plum-deep font-bold"
              : "bg-white dark:bg-planner-plum hover:bg-planner-lavender dark:hover:bg-planner-plum-elevated text-planner-ink dark:text-planner-paper border border-planner-pastel dark:border-planner-lilac/40"
          }">
            #${i + 1} (${(sol.metrics.gapMins / 60).toFixed(1)}h gap)${sol.metrics.softMisses ? ` ⚠ ${sol.metrics.softMisses} soft miss${sol.metrics.softMisses === 1 ? "" : "es"}` : ""} — ${label}
          </button>
        `;
      }).join("");
    }

    function applyGeneratedSchedule(idx) {
      const total = state.generatedSchedules.length;
      if (total === 0 || !state.generatedSchedules[idx]) return;
      const chosen = state.generatedSchedules[idx];

      state.selectedSectionIds = new Set(chosen.sections.map(s => s.id));
      refreshAll();
      renderGeneratedResultsUI(idx);
    }

    function scheduleLabel(sol) {
      return sol.sections
        .filter(s => s.type === "LAB" || !COURSES_CATALOG.find(c => c.code === s.courseCode).sections.some(x => x.type === "LAB"))
        .map(s => `${s.courseCode.replace("CMSC ", "")}:${s.section}`)
        .join(" · ");
    }

    function pinCurrentSchedule() {
      const chosen = state.generatedSchedules[state.generatedIndex];
      if (!chosen) return;
      const key = chosen.sections.map(s => s.id).sort().join("|");
      if (state.pinnedSchedules.some(p => p.key === key)) {
        PlannerToast.push("That schedule is already pinned.", "info");
        return;
      }
      if (state.pinnedSchedules.length >= 4) {
        PlannerToast.push("Unpin one first — up to 4 schedules can be compared.", "error");
        return;
      }
      state.pinnedSchedules.push({
        key,
        sectionIds: chosen.sections.map(s => s.id),
        metrics: { ...chosen.metrics },
        label: scheduleLabel(chosen)
      });
      renderPinnedCompare();
      PlannerToast.push("Pinned for comparison.", "success");
    }

    function clearPinnedSchedules() {
      state.pinnedSchedules = [];
      renderPinnedCompare();
    }

    function unpinPinnedSchedule(idx) {
      state.pinnedSchedules.splice(idx, 1);
      renderPinnedCompare();
    }

    function applyPinnedSchedule(idx) {
      const pinned = state.pinnedSchedules[idx];
      if (!pinned) return;
      const ids = pinned.sectionIds.filter(id => SECTION_MAP.has(id));
      if (document.getElementById("gen-no-two-labs")?.checked && GENERATOR?.labConflictDays) {
        const conflicts = GENERATOR.labConflictDays(ids.map(id => SECTION_MAP.get(id)).filter(Boolean));
        if (conflicts.length) {
          PlannerToast.push(`That pinned schedule has 2 labs on ${describeLabConflicts(conflicts)} — one lab per day is on.`, "error");
          return;
        }
      }
      state.selectedSectionIds = new Set(ids);
      refreshAll();
      PlannerToast.push("Applied pinned schedule.", "success");
    }

    /** Most lab blocks landing on any single day. */
    function maxLabsPerDay(sections) {
      const counts = {};
      (sections || []).forEach(s => {
        if (s.type !== "LAB") return;
        (s.days || []).forEach(day => { counts[day] = (counts[day] || 0) + 1; });
      });
      return Math.max(0, ...Object.values(counts));
    }

    function renderPinnedCompare() {
      const box = document.getElementById("gen-compare-box");
      if (!box) return;
      const pins = state.pinnedSchedules || [];
      if (!pins.length) {
        box.classList.add("hidden");
        box.innerHTML = "";
        return;
      }

      // Column = pinned schedule, row = metric. `better` decides which cell wins
      // the row; `diff` is how the delta against pin #1 is shown.
      const metricRows = [
        { label: "Units", value: p => p.metrics.totalUnits, format: v => `${v}`, better: null, diff: "plain" },
        { label: "Class days", value: p => p.metrics.daysUsed, format: v => `${v}`, better: "min", diff: "plain" },
        { label: "Gap hours", value: p => p.metrics.gapMins / 60, format: v => `${v.toFixed(1)}h`, better: "min", diff: "hours" },
        { label: "Longest day", value: p => p.metrics.maxDayMins / 60, format: v => `${v.toFixed(1)}h`, better: "min", diff: "hours" },
        { label: "Earliest", value: p => p.metrics.earliestStart, format: v => minsToCompact(v), better: "max", diff: "minutes" },
        { label: "Latest", value: p => p.metrics.latestEnd, format: v => minsToCompact(v), better: "min", diff: "minutes" },
        { label: "Friday end", value: p => p.metrics.fridayEnd || null, format: v => (v == null ? "—" : minsToCompact(v)), better: "min", diff: "minutes" },
        { label: "Labs/day", value: p => maxLabsPerDay((p.sectionIds || []).map(id => SECTION_MAP.get(id)).filter(Boolean)), format: v => `${v}`, better: "min", diff: "plain" }
      ];

      const formatDelta = (delta, kind) => {
        if (delta === 0) return "";
        const sign = delta > 0 ? "+" : "−";
        const size = Math.abs(delta);
        if (kind === "hours") return `${sign}${size.toFixed(1)}h`;
        if (kind === "minutes") return `${sign}${Math.round(size)}m`;
        return `${sign}${size}`;
      };

      const headerCells = pins.map((_, i) => `
        <th class="whitespace-nowrap py-0.5 pl-2 text-right font-semibold text-planner-ink dark:text-planner-paper">
          #${i + 1}
          <button type="button" onclick="applyPinnedSchedule(${i})" class="ml-1 rounded bg-planner-deep px-1.5 py-0.5 text-2xs font-bold text-white transition hover:bg-planner-ink dark:bg-planner-muted dark:text-planner-plum-deep">Apply</button>
          <button type="button" onclick="unpinPinnedSchedule(${i})" class="rounded px-1 py-0.5 text-2xs font-bold text-rose-600" aria-label="Unpin schedule ${i + 1}">✕</button>
        </th>`).join("");

      const bodyRows = metricRows.map(row => {
        const values = pins.map(row.value);
        const usable = values.filter(v => v != null);
        let best = null;
        if (row.better && usable.length > 1) {
          const target = row.better === "min" ? Math.min(...usable) : Math.max(...usable);
          // Only call it a winner when it actually differs from another pin.
          if (usable.some(v => v !== target)) best = target;
        }
        const cells = values.map((v, i) => {
          const isBest = best != null && v === best;
          const delta = i === 0 || v == null || values[0] == null ? 0 : v - values[0];
          const deltaText = formatDelta(delta, row.diff);
          return `
            <td class="whitespace-nowrap py-1 pl-2 text-right ${isBest ? "font-extrabold text-emerald-600 dark:text-emerald-400" : ""}">
              ${row.format(v)}${deltaText ? `<span class="ml-1 text-planner-muted dark:text-planner-ink-soft">${deltaText}</span>` : ""}
            </td>`;
        }).join("");
        return `
          <tr class="border-t border-planner-lavender dark:border-planner-plum-elevated">
            <td class="py-1 pr-2 font-semibold text-planner-ink/80 dark:text-planner-ink-soft">${row.label}</td>
            ${cells}
          </tr>`;
      }).join("");

      box.innerHTML = `
        <div class="text-2xs font-bold uppercase text-planner-muted dark:text-planner-ink-soft">Compare pinned</div>
        <div class="mt-1 overflow-x-auto">
          <table class="w-full text-2xs">
            <thead><tr><th class="text-left font-semibold py-0.5">Metric</th>${headerCells}</tr></thead>
            <tbody>${bodyRows}</tbody>
          </table>
        </div>`;
      box.classList.remove("hidden");
    }

    /*************************************************************************
     * 9. DRAFTS & EXPORTS (CLIPBOARD, CSV, JSON, ICS, PNG)
     *************************************************************************/
    function getSavedDrafts() {
      try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY_DRAFTS) || "[]");
      } catch {
        return [];
      }
    }

    function updateDraftBadge() {
      const el = document.getElementById("draft-count");
      if (el) el.textContent = getSavedDrafts().length;
      renderDraftSwitcher();
    }

    /**
     * Header switcher: Autosave, every saved draft, and a "New draft"
     * affordance that opens the modal where naming, renaming and deleting live.
     */
    function renderDraftSwitcher() {
      const select = document.getElementById("draft-switcher");
      if (!select) return;
      const previous = select.value || "autosave";
      const drafts = getSavedDrafts();
      select.innerHTML = "";
      select.add(new Option("Autosave", "autosave"));
      drafts.forEach(d => select.add(new Option(d.name, String(d.id))));
      select.add(new Option("＋ New draft…", "__new"));
      const values = Array.from(select.options).map(o => o.value);
      select.value = values.includes(previous) ? previous : "autosave";
    }

    function loadSavedSnapshot(entry, label) {
      recordHistory();
      state.selectedSectionIds = new Set((entry.sectionIds || []).filter(sid => SECTION_MAP.has(sid)));
      state.customBlocks = JSON.parse(JSON.stringify(entry.customBlocks || []));
      refreshAll();
      PlannerToast.push(`Loaded ${label}`, "success");
    }

    function onDraftSwitcherChange(event) {
      const value = event.target.value;
      if (value === "__new") {
        event.target.value = "autosave";
        openDraftsModal();
        return;
      }
      if (value === "autosave") {
        const autosave = getAutosave();
        if (!autosave) {
          PlannerToast.push("Nothing autosaved yet", "info");
          return;
        }
        loadSavedSnapshot(autosave, "autosave");
        return;
      }
      const draft = getSavedDrafts().find(d => String(d.id) === value);
      if (!draft) return;
      loadSavedSnapshot(draft, draft.name);
    }

    function renameDraft(id) {
      const drafts = getSavedDrafts();
      const draft = drafts.find(d => d.id === id);
      if (!draft) return;
      const next = window.prompt("Rename draft", draft.name);
      if (!next || !next.trim()) return;
      draft.name = next.trim();
      localStorage.setItem(STORAGE_KEY_DRAFTS, JSON.stringify(drafts));
      renderDraftsList();
      renderDraftSwitcher();
    }

    function openDraftsModal() {
      renderDraftsList();
      document.getElementById("drafts-modal").classList.remove("hidden");
    }

    function closeDraftsModal() {
      document.getElementById("drafts-modal").classList.add("hidden");
    }

    function saveCurrentDraft() {
      const nameInput = document.getElementById("draft-name-input");
      const name = nameInput.value.trim() || `Schedule Draft ${getSavedDrafts().length + 1}`;
      const drafts = getSavedDrafts();
      drafts.unshift({
        id: Date.now(),
        name,
        savedAt: new Date().toLocaleString(),
        sectionIds: Array.from(state.selectedSectionIds),
        customBlocks: state.customBlocks
      });
      localStorage.setItem(STORAGE_KEY_DRAFTS, JSON.stringify(drafts));
      nameInput.value = "";
      updateDraftBadge();
      renderDraftsList();
      const switcher = document.getElementById("draft-switcher");
      if (switcher) switcher.value = String(drafts[0].id);
      PlannerToast.push(`Saved draft "${name}"`, "success");
    }

    function loadDraft(id) {
      const draft = getSavedDrafts().find(d => d.id === id);
      if (!draft) return;
      loadSavedSnapshot(draft, draft.name);
      const select = document.getElementById("draft-switcher");
      if (select) select.value = String(draft.id);
      closeDraftsModal();
    }

    function deleteDraft(id) {
      const drafts = getSavedDrafts().filter(d => d.id !== id);
      localStorage.setItem(STORAGE_KEY_DRAFTS, JSON.stringify(drafts));
      updateDraftBadge();
      renderDraftsList();
    }

    function renderDraftsList() {
      const list = document.getElementById("drafts-list");
      const drafts = getSavedDrafts();
      if (drafts.length === 0) {
        list.innerHTML = `<div class="p-4 text-center text-xs text-planner-muted dark:text-planner-ink-soft">No saved drafts yet.</div>`;
        return;
      }
      list.innerHTML = drafts.map(d => `
        <div class="p-2.5 flex items-center justify-between gap-2 text-xs">
          <div class="min-w-0">
            <div class="font-bold truncate">${d.name}</div>
            <div class="text-2xs text-planner-muted dark:text-planner-ink-soft">${d.savedAt} · ${(d.sectionIds || []).length} classes</div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button onclick="loadDraft(${d.id})" class="px-2.5 py-1 rounded-lg bg-planner-deep hover:bg-planner-ink dark:bg-planner-muted dark:text-planner-plum-deep text-white font-semibold text-xs transition">Load</button>
            <button onclick="renameDraft(${d.id})" class="px-2 py-1 rounded-lg text-planner-ink hover:bg-planner-lavender dark:text-planner-paper dark:hover:bg-planner-plum-elevated font-semibold text-xs">Rename</button>
            <button onclick="deleteDraft(${d.id})" class="px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950 font-semibold text-xs">Del</button>
          </div>
        </div>
      `).join("");
    }

    function copySummaryText() {
      const items = getActiveItems();
      if (items.length === 0) {
        PlannerToast.push("Schedule is empty.", "error");
        return;
      }
      const lines = ["UPLB AMIS Term 1262 Schedule:"];
      items.forEach(it => {
        lines.push(`- ${it.code} ${it.section} (${it.type}) | ${it.days.join("")} ${minsToCompact(it.start)}-${minsToCompact(it.end)} | ${it.room}`);
      });
      const ta = document.createElement("textarea");
      ta.value = lines.join("\n");
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      PlannerToast.push("Copied schedule summary to clipboard!", "success");
    }

    function exportCSV() {
      const items = getActiveItems();
      if (items.length === 0) {
        PlannerToast.push("Nothing to export yet.", "error");
        return;
      }
      const headers = ["Course", "Section", "Type", "Days", "Start", "End", "Room", "Faculty/Topic", "Units"];
      const rows = items.map(it => [
        `"${it.code}"`,
        `"${it.section}"`,
        `"${it.type}"`,
        `"${it.days.join("")}"`,
        `"${minsToTime(it.start)}"`,
        `"${minsToTime(it.end)}"`,
        `"${it.room}"`,
        `"${it.faculty}"`,
        it.units
      ].join(","));

      const blob = new Blob([[headers.join(","), ...rows].join("\n")], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "UPLB_Term1262_Schedule.csv";
      a.click();
      URL.revokeObjectURL(url);
      PlannerToast.push("Exported CSV file!", "success");
    }

    function exportJSON() {
      const items = getActiveItems();
      const payload = {
        termId: 1262,
        semester: "2nd Sem AY 2026-2027",
        exportedAt: new Date().toISOString(),
        sectionIds: Array.from(state.selectedSectionIds),
        customBlocks: state.customBlocks,
        items
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "UPLB_Term1262_Schedule.json";
      a.click();
      URL.revokeObjectURL(url);
      PlannerToast.push("Exported JSON schedule!", "success");
    }

    function exportICS() {
      const items = getActiveItems();
      if (items.length === 0) {
        PlannerToast.push("Nothing to export yet.", "error");
        return;
      }
      const dayToRRule = { M: "MO", T: "TU", W: "WE", Th: "TH", F: "FR", S: "SA" };
      const dayToFirstDate = { M: "20261221", T: "20261215", W: "20261216", Th: "20261217", F: "20261218", S: "20261219" };

      const fmtICSDateTime = (dateStr, mins) => {
        const hh = Math.floor(mins / 60).toString().padStart(2, "0");
        const mm = (mins % 60).toString().padStart(2, "0");
        return `${dateStr}T${hh}${mm}00`;
      };

      const lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//UPLB AMIS 1262 Schedule Planner//EN",
        "CALSCALE:GREGORIAN"
      ];

      items.forEach((it, idx) => {
        const firstDay = it.days[0] || "M";
        const startDate = dayToFirstDate[firstDay];
        const byDay = it.days.map(d => dayToRRule[d]).join(",");

        lines.push(
          "BEGIN:VEVENT",
          `UID:uplb-1262-${it.uid}-${idx}@amis-planner`,
          `DTSTAMP:20261130T000000Z`,
          `SUMMARY:${it.code} ${it.section} (${it.type})`,
          `LOCATION:${it.room}`,
          `DESCRIPTION:${it.title} | ${it.faculty}`,
          `DTSTART;TZID=Asia/Manila:${fmtICSDateTime(startDate, it.start)}`,
          `DTEND;TZID=Asia/Manila:${fmtICSDateTime(startDate, it.end)}`,
          `RRULE:FREQ=WEEKLY;UNTIL=20270529T235959Z;BYDAY=${byDay}`,
          "END:VEVENT"
        );
      });

      lines.push("END:VCALENDAR");
      const blob = new Blob([lines.join("\r\n")], { type: "text/calendar" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "UPLB_Term1262_Schedule.ics";
      a.click();
      URL.revokeObjectURL(url);
      PlannerToast.push("Exported .ICS calendar file!", "success");
    }

    function exportSchedulePNG() {
      const items = getActiveItems();
      const scale = 2;
      const width = 1120;
      const height = 820;
      const canvas = document.createElement("canvas");
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext("2d");
      ctx.scale(scale, scale);

      const isDark = document.documentElement.classList.contains("dark");
      ctx.fillStyle = isDark ? "#231B2E" : "#ffffff";
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = "#704C96";
      ctx.fillRect(0, 0, width, 58);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 18px Inter, sans-serif";
      ctx.fillText("UPLB AMIS Term 1262 — Weekly Class Schedule (2nd Sem AY 2026–2027)", 24, 36);

      const marginLeft = 78;
      const marginTop = 94;
      const gridW = width - marginLeft - 24;
      const gridH = height - marginTop - 24;
      const colW = gridW / DAYS.length;
      const totalMins = GRID_END - GRID_START;

      ctx.fillStyle = isDark ? "#3A2E4B" : "#EDE4F8";
      ctx.fillRect(marginLeft, 64, gridW, 30);
      ctx.fillStyle = isDark ? "#F2EAF9" : "#49345F";
      ctx.font = "bold 12px Inter, sans-serif";
      DAYS.forEach((d, idx) => {
        ctx.fillText(DAY_NAMES[d].toUpperCase(), marginLeft + idx * colW + colW / 2 - 14, 83);
      });

      ctx.font = "11px monospace";
      for (let m = GRID_START; m <= GRID_END; m += 30) {
        const y = marginTop + ((m - GRID_START) / totalMins) * gridH;
        ctx.strokeStyle = isDark ? "#4E3E66" : (m % 60 === 0 ? "#D8C4EF" : "#EDE4F8");
        ctx.beginPath();
        ctx.moveTo(marginLeft, y);
        ctx.lineTo(marginLeft + gridW, y);
        ctx.stroke();

        if (m % 60 === 0 && m < GRID_END) {
          ctx.fillStyle = isDark ? "#C9B8D9" : "#6C5682";
          ctx.fillText(minsToTime(m), 12, y + 13);
        }
      }

      DAYS.forEach((_, idx) => {
        const x = marginLeft + idx * colW;
        ctx.strokeStyle = isDark ? "#4E3E66" : "#D8C4EF";
        ctx.beginPath();
        ctx.moveTo(x, 64);
        ctx.lineTo(x, marginTop + gridH);
        ctx.stroke();
      });

      const palette = {
        blue: "#5b8def", emerald: "#439a78", purple: "#704C96", amber: "#c98528",
        rose: "#b25bb5", teal: "#2e938a", pink: "#d16496", indigo: "#6a67ce",
        cyan: "#3a97b3", slate: "#7C5A9F"
      };

      items.forEach(it => {
        it.days.forEach(d => {
          const colIdx = DAYS.indexOf(d);
          if (colIdx === -1) return;
          const x = marginLeft + colIdx * colW + 3;
          const y = marginTop + ((it.start - GRID_START) / totalMins) * gridH + 2;
          const w = colW - 6;
          const h = ((it.end - it.start) / totalMins) * gridH - 4;

          ctx.fillStyle = palette[it.color] || "#7C5A9F";
          ctx.beginPath();
          ctx.roundRect(x, y, w, h, 8);
          ctx.fill();

          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 11px Inter, sans-serif";
          ctx.fillText(`${it.code} ${it.section}`, x + 8, y + 16);
          ctx.font = "10px Inter, sans-serif";
          ctx.fillText(`${minsToCompact(it.start)}-${minsToCompact(it.end)} · ${it.room}`, x + 8, y + 30);
        });
      });

      const link = document.createElement("a");
      link.download = "UPLB_Term1262_Timetable.png";
      link.href = canvas.toDataURL("image/png");
      link.click();
      PlannerToast.push("Downloaded PNG timetable!", "success");
    }

    function toggleDarkMode() {
      const isDark = document.documentElement.classList.toggle("dark");
      try {
        localStorage.setItem("smon1262:theme", isDark ? "dark" : "light");
        localStorage.setItem("uplb_theme", isDark ? "dark" : "light");
      } catch {}
      const button = document.getElementById("theme-toggle");
      if (button) button.setAttribute("aria-pressed", String(isDark));
    }

    window.addEventListener("DOMContentLoaded", init);
  