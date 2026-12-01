
    /*************************************************************************
     * 1. UPLB AMIS TERM 1262 COMPLETE COURSE CATALOG DATA
     *************************************************************************/
    let COURSES_CATALOG = [];

    const COLOR_STYLES = {
      blue:    { bg: "bg-blue-50 dark:bg-blue-950/75", border: "border-blue-300 dark:border-blue-700", accent: "bg-blue-600", text: "text-blue-950 dark:text-blue-100", sub: "text-blue-700 dark:text-blue-300" },
      emerald: { bg: "bg-emerald-50 dark:bg-emerald-950/75", border: "border-emerald-300 dark:border-emerald-700", accent: "bg-emerald-600", text: "text-emerald-950 dark:text-emerald-100", sub: "text-emerald-700 dark:text-emerald-300" },
      purple:  { bg: "bg-purple-50 dark:bg-purple-950/75", border: "border-purple-300 dark:border-purple-700", accent: "bg-purple-600", text: "text-purple-950 dark:text-purple-100", sub: "text-purple-700 dark:text-purple-300" },
      amber:   { bg: "bg-amber-50 dark:bg-amber-950/75", border: "border-amber-300 dark:border-amber-700", accent: "bg-amber-600", text: "text-amber-950 dark:text-amber-100", sub: "text-amber-700 dark:text-amber-300" },
      rose:    { bg: "bg-rose-50 dark:bg-rose-950/75", border: "border-rose-300 dark:border-rose-700", accent: "bg-rose-600", text: "text-rose-950 dark:text-rose-100", sub: "text-rose-700 dark:text-rose-300" },
      teal:    { bg: "bg-teal-50 dark:bg-teal-950/75", border: "border-teal-300 dark:border-teal-700", accent: "bg-teal-600", text: "text-teal-950 dark:text-teal-100", sub: "text-teal-700 dark:text-teal-300" },
      pink:    { bg: "bg-pink-50 dark:bg-pink-950/75", border: "border-pink-300 dark:border-pink-700", accent: "bg-pink-600", text: "text-pink-950 dark:text-pink-100", sub: "text-pink-700 dark:text-pink-300" },
      indigo:  { bg: "bg-indigo-50 dark:bg-indigo-950/75", border: "border-indigo-300 dark:border-indigo-700", accent: "bg-indigo-600", text: "text-indigo-950 dark:text-indigo-100", sub: "text-indigo-700 dark:text-indigo-300" },
      cyan:    { bg: "bg-cyan-50 dark:bg-cyan-950/75", border: "border-cyan-300 dark:border-cyan-700", accent: "bg-cyan-600", text: "text-cyan-950 dark:text-cyan-100", sub: "text-cyan-700 dark:text-cyan-300" },
      slate:   { bg: "bg-slate-100 dark:bg-slate-800/90", border: "border-slate-300 dark:border-slate-600", accent: "bg-slate-600", text: "text-slate-900 dark:text-slate-100", sub: "text-slate-600 dark:text-slate-300" }
    };

    const DAYS = ["M", "T", "W", "Th", "F", "S"];
    const DAY_NAMES = { M: "Mon", T: "Tue", W: "Wed", Th: "Thu", F: "Fri", S: "Sat" };
    const GRID_START = 7 * 60;       // 07:00 AM (420 mins)
    const GRID_END = 19 * 60 + 30;   // 07:30 PM (1170 mins)
    const SLOT_MINS = 30;
    const ROW_HEIGHT_PX = 24;

    let DEFAULT_GENERATOR_CONFIG = {
      checkedCodes: ["CMSC 128", "CMSC 137", "CMSC 142", "CMSC 180", "SAS 1", "JAP 10"],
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
      earlyFriday: true,
      sasPreferred: true,
      respectCustom: true,
      sortBy: "min-max-day"
    };

    const STORAGE_KEY_SCHEDULE = "uplb_active_schedule_v2";
    const STORAGE_KEY_DRAFTS = "uplb_saved_drafts";
    const STORAGE_KEY_GEN_CONFIG = "uplb_gen_active_config_v1";
    const STORAGE_KEY_GEN_DRAFTS = "uplb_saved_gen_choices_v1";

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
      generatedIndex: 0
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
            units: course.units,
            consent: course.consent,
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
        ...profs.map(p => `<option value="${p.name}">${p.preferred ? "★ " : ""}${p.name}</option>`)
      ].join("");
    }

    function showToast(msg, type = "info") {
      const container = document.getElementById("toast-container");
      if (!container) return;
      const el = document.createElement("div");
      const bg = type === "success"
        ? "bg-upforest-600 text-white"
        : type === "error"
          ? "bg-rose-600 text-white"
          : "bg-slate-900 dark:bg-slate-800 text-white border border-slate-700";
      el.className = `${bg} px-3.5 py-2 rounded-xl text-xs font-semibold shadow-lg transition-all duration-200 transform translate-y-2 opacity-0`;
      el.textContent = msg;
      container.appendChild(el);
      requestAnimationFrame(() => {
        el.classList.remove("translate-y-2", "opacity-0");
      });
      setTimeout(() => {
        el.classList.add("opacity-0", "translate-y-2");
        setTimeout(() => el.remove(), 220);
      }, 2800);
    }

    /*************************************************************************
     * 4. INITIALIZATION & GRID SKELETON
     *************************************************************************/
    const APP_SCRIPT_URL = document.currentScript ? document.currentScript.src : location.href;
    let CATALOG_SECTIONS = [];
    let PRESETS = null;

    async function loadCatalog() {
      const [catalogFile, presets] = await Promise.all([
        fetch("./data/catalog.1262.json").then(r => { if (!r.ok) throw new Error(`catalog ${r.status}`); return r.json(); }),
        fetch("./presets/smon.json").then(r => { if (!r.ok) throw new Error(`presets ${r.status}`); return r.json(); })
      ]);
      const { toLegacyCatalog } = await import(new URL("../normalizer/index.js", APP_SCRIPT_URL).href);
      CATALOG_SECTIONS = catalogFile.sections || [];
      PRESETS = presets;
      COURSES_CATALOG = toLegacyCatalog(CATALOG_SECTIONS);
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
      if (presets.generator) DEFAULT_GENERATOR_CONFIG = JSON.parse(JSON.stringify(presets.generator));
      state.activeCourseFilter = COURSES_CATALOG[0] ? COURSES_CATALOG[0].code : "CMSC 128";
      indexCatalog();
    }

    async function init() {
      try { await loadCatalog(); } catch (err) { showToast(`Could not load catalog: ${err.message}`, "error"); return; }
      const savedTheme = localStorage.getItem("uplb_theme");
      if (savedTheme === "dark" || (!savedTheme && window.matchMedia("(prefers-color-scheme: dark)").matches)) {
        document.documentElement.classList.add("dark");
      }

      buildGridSkeleton();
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

      switchWorkbenchTab("palette");

      let shared = null;
      try {
        const { decodeShare } = await import(new URL("../share.js", APP_SCRIPT_URL).href);
        shared = await decodeShare(location.hash);
      } catch (err) {
        console.warn("Could not decode shared schedule", err);
      }

      if (shared) {
        state.selectedSectionIds = new Set((shared.sectionIds || []).filter(id => SECTION_MAP.has(id)));
        state.customBlocks = shared.customBlocks || [];
        refreshAll();
        if ((shared.sections || []).length) {
          showToast("Custom sections from this link aren't supported in the builder yet.", "error");
        } else {
          showToast("Loaded the shared schedule. Tweak it or save your own copy.", "success");
        }
        return;
      }

      try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY_SCHEDULE) || "null");
        if (saved && (Array.isArray(saved.sectionIds) || Array.isArray(saved.customBlocks))) {
          state.selectedSectionIds = new Set((saved.sectionIds || []).filter(id => SECTION_MAP.has(id)));
          state.customBlocks = saved.customBlocks || [];
          refreshAll();
          runScheduleGenerator(true, false);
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
      timeCol.className = "relative border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70";

      for (let i = 0; i < numRows; i++) {
        const m = GRID_START + i * SLOT_MINS;
        const cell = document.createElement("div");
        cell.style.height = `${ROW_HEIGHT_PX}px`;
        cell.className = `px-1.5 flex items-start justify-end text-[10px] font-mono leading-none pt-1 ${
          m % 60 === 0
            ? "border-t border-slate-200 dark:border-slate-800 font-semibold text-slate-600 dark:text-slate-300"
            : "border-t border-dashed border-slate-100 dark:border-slate-800/50 text-transparent"
        }`;
        if (m % 60 === 0) cell.textContent = minsToTime(m);
        timeCol.appendChild(cell);
      }
      body.appendChild(timeCol);

      DAYS.forEach(day => {
        const dayCol = document.createElement("div");
        dayCol.style.height = `${totalHeightPx}px`;
        dayCol.className = "relative border-l border-slate-200 dark:border-slate-800";

        for (let i = 0; i < numRows; i++) {
          const m = GRID_START + i * SLOT_MINS;
          const slot = document.createElement("div");
          slot.style.height = `${ROW_HEIGHT_PX}px`;
          slot.title = `Click to add custom block on ${DAY_NAMES[day]} at ${minsToTime(m)}`;
          slot.className = `cursor-pointer hover:bg-upmaroon-50/60 dark:hover:bg-slate-800/50 transition-colors ${
            m % 60 === 0
              ? "border-t border-slate-200 dark:border-slate-800"
              : "border-t border-dashed border-slate-100 dark:border-slate-800/50"
          }`;
          slot.addEventListener("click", () => openCustomModal(day, m));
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
          ? `<span class="px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${isActive ? "bg-white/25 text-white" : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"}">${selectedCount}</span>`
          : "";

        return `
          <button type="button" onclick="setSubjectFilter('${code}')" class="px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition ${isActive ? "bg-upmaroon-700 text-white border-upmaroon-700 shadow-2xs" : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"}">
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
          ? "px-2.5 py-1.5 rounded-xl text-[11px] font-bold border bg-upmaroon-700 text-white border-upmaroon-700 shadow-2xs transition flex items-center gap-1"
          : "px-2.5 py-1.5 rounded-xl text-[11px] font-bold border bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition flex items-center gap-1";
      }

      const earlyFriBtn = document.getElementById("palette-early-fri-btn");
      if (earlyFriBtn) {
        earlyFriBtn.className = state.paletteEarlyFridayOnly
          ? "px-2.5 py-1.5 rounded-xl text-[11px] font-bold border bg-upmaroon-700 text-white border-upmaroon-700 shadow-2xs transition flex items-center gap-1"
          : "px-2.5 py-1.5 rounded-xl text-[11px] font-bold border bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition flex items-center gap-1";
      }

      const sasWrap = document.getElementById("sas-pref-pill-wrap");
      const sasBtn = document.getElementById("sas-pref-btn");
      const sasSelect = document.getElementById("palette-sas-prof");
      if (state.activeCourseFilter === "SAS 1" || state.activeCourseFilter === "ALL") {
        sasWrap.classList.remove("hidden");
        const isPrefOnly = state.sasProfFilter === "PREFERRED";
        sasBtn.className = isPrefOnly
          ? "px-2.5 py-1.5 rounded-xl text-[11px] font-bold border bg-teal-600 text-white border-teal-600 shadow-2xs transition flex items-center gap-1"
          : "px-2.5 py-1.5 rounded-xl text-[11px] font-bold border bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800 transition flex items-center gap-1";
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
            const hay = `${fullSec.courseCode} ${fullSec.section} ${fullSec.type} ${fullSec.days.join("")} ${fullSec.room} ${fullSec.faculty || ""} ${fullSec.topic || ""}`.toLowerCase();
            if (!hay.includes(searchQuery)) return;
          }
          sections.push(fullSec);
        });
      });

      if (sections.length === 0) {
        grid.innerHTML = `<div class="col-span-full py-6 text-center text-xs text-slate-400">No matching sections found. Try clearing your filter.</div>`;
        return;
      }

      grid.innerHTML = sections.map(sec => {
        const style = COLOR_STYLES[sec.color];
        const isSelected = state.selectedSectionIds.has(sec.id);
        const timeStr = `${sec.days.join("")} ${minsToCompact(sec.start)}–${minsToCompact(sec.end)}`;
        const subLine = sec.topic ? sec.topic : (sec.faculty && sec.faculty !== "TBA" ? sec.faculty : `${sec.room} · ${sec.slots}`);

        return `
          <div draggable="true"
               ondragstart="handleCardDragStart(event, '${sec.id}')"
               ondragend="handleCardDragEnd(event)"
               onclick="toggleSectionSelection('${sec.id}')"
               title="Drag onto timetable above or click to toggle"
               class="draggable-card rounded-xl border p-2.5 transition-all flex flex-col justify-between gap-1.5 ${isSelected ? `${style.bg} ${style.border} ring-2 ring-upmaroon-600/60 ${style.text}` : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-upmaroon-300 dark:hover:border-slate-600 shadow-2xs"}">
            <div class="flex items-center justify-between gap-1">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="text-slate-400 text-[11px] leading-none" aria-hidden="true">⋮⋮</span>
                <span class="w-2 h-2 rounded-full ${style.accent} shrink-0"></span>
                <span class="text-xs font-extrabold truncate">${sec.courseCode}</span>
                <span class="font-mono text-xs font-bold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200">${sec.section}</span>
              </div>
              <span class="text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${sec.type === "LAB" ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"}">${sec.type}</span>
            </div>

            <div class="text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-between">
              <span>${timeStr}</span>
              <span class="text-[10px] font-normal text-slate-500 dark:text-slate-400">${sec.room}</span>
            </div>

            <div class="flex items-center justify-between gap-1 pt-1 border-t border-slate-100 dark:border-slate-800/80 text-[10px] text-slate-500 dark:text-slate-400">
              <span class="truncate">${subLine}</span>
              <button type="button" onclick="event.stopPropagation(); toggleSectionSelection('${sec.id}')" class="shrink-0 px-2 py-0.5 rounded-lg font-bold transition ${isSelected ? "bg-upmaroon-700 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-upmaroon-50 dark:hover:bg-slate-700"}">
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
      ttCard.classList.add("border-upforest-600", "dark:border-emerald-500", "ring-2", "ring-upforest-600/20");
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

      if (!state.selectedSectionIds.has(secId)) {
        toggleSectionSelection(secId);
        const bundle = getSectionsToApplyWithPairing(secId);
        const names = bundle.map(b => `${b.courseCode} ${b.section}`).join(" + ");
        showToast(`Dropped ${names} onto timetable`, "success");
      } else {
        showToast(`${sec.courseCode} ${sec.section} is already on your timetable`);
      }
    }

    function renderGhostPreviewOnTimetable(secId) {
      document.querySelectorAll(".ghost-preview").forEach(el => el.remove());
      const bundle = getSectionsToApplyWithPairing(secId);
      if (bundle.length === 0) return;

      const autoPair = document.getElementById("auto-pair-toggle").checked;
      const existingItems = getActiveItems().filter(it => {
        if (it.isCustom) return true;
        if (!autoPair) return it.uid !== secId;
        return it.code !== bundle[0].courseCode;
      });

      bundle.forEach(sec => {
        const hasConflict = existingItems.some(ex =>
          ex.start < sec.end && sec.start < ex.end && ex.days.some(d => sec.days.includes(d))
        );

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
              : "bg-emerald-500/25 border-upforest-600 dark:border-emerald-400 text-emerald-950 dark:text-emerald-100"
          }`;

          ghost.innerHTML = `
            <div class="font-extrabold text-[11px] truncate">
              ${hasConflict ? "⚠ Conflict:" : "+ Drop:"} ${sec.courseCode} ${sec.section}
            </div>
            <div class="text-[10px] font-semibold truncate">${minsToCompact(sec.start)}–${minsToCompact(sec.end)} · ${sec.room}</div>
          `;
          overlay.appendChild(ghost);
        });
      });
    }

    function clearGhostPreview() {
      state.draggedSectionId = null;
      document.querySelectorAll(".ghost-preview").forEach(el => el.remove());
      const ttCard = document.getElementById("timetable-card");
      ttCard.classList.remove("border-upforest-600", "dark:border-emerald-500", "ring-2", "ring-upforest-600/20");
      document.getElementById("drop-status-pill").classList.add("hidden");
    }

    function toggleSectionSelection(secId) {
      const sec = SECTION_MAP.get(secId);
      if (!sec) return;
      const autoPair = document.getElementById("auto-pair-toggle").checked;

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
          faculty: sec.topic ? `${sec.topic} (${sec.faculty})` : sec.faculty,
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
            messages.push(
              `${a.code} (${a.section}) overlaps with ${b.code} (${b.section}) on ${sharedDays.join(", ")} (${minsToCompact(overlapStart)}–${minsToCompact(overlapEnd)})`
            );
          }
        }
      }
      return { conflictingUids, messages };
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

    function renderTimetable() {
      const items = getActiveItems();
      const { conflictingUids, messages } = detectConflicts(items);

      const banner = document.getElementById("conflict-banner");
      const details = document.getElementById("conflict-details");
      if (messages.length > 0) {
        banner.classList.remove("hidden");
        details.innerHTML = messages.map(m => `<li>${m}</li>`).join("");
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
          card.style.top = `${topPx + 1}px`;
          card.style.height = `${heightPx}px`;
          card.style.left = `calc(${leftPct}% + 2px)`;
          card.style.width = `calc(${widthPct}% - 4px)`;
          card.className = `pointer-events-auto absolute rounded-xl border px-2 py-1 flex flex-col justify-between overflow-hidden shadow-2xs transition-all group ${
            style.bg
          } ${style.border} ${style.text} ${isConflict ? "conflict-card z-20" : "z-10"}`;

          const compact = heightPx < 42;
          card.innerHTML = `
            <div class="flex items-start justify-between gap-1 leading-tight">
              <div class="min-w-0">
                <div class="font-extrabold text-[11px] truncate">
                  ${ev.code} <span class="font-mono font-bold">${ev.section}</span>
                </div>
                ${!compact ? `<div class="text-[10px] font-medium ${style.sub} truncate">${minsToCompact(ev.start)}–${minsToCompact(ev.end)} · ${ev.room}</div>` : ""}
              </div>
              <button type="button" onclick="event.stopPropagation(); removeItemByUid('${ev.uid}', ${ev.isCustom})" title="Remove from schedule" class="opacity-0 group-hover:opacity-100 focus:opacity-100 w-4 h-4 rounded-md bg-black/10 dark:bg-white/15 hover:bg-rose-600 hover:text-white flex items-center justify-center text-[10px] font-bold shrink-0 transition">
                ✕
              </button>
            </div>
            ${heightPx >= 64 ? `<div class="text-[9px] opacity-80 truncate">${ev.type} · ${ev.faculty}</div>` : ""}
          `;
          overlay.appendChild(card);
        });
      });

      updateSummaryStatsAndTable(items);
    }

    function removeItemByUid(uid, isCustom) {
      if (isCustom) {
        state.customBlocks = state.customBlocks.filter(cb => cb.id !== uid);
        refreshAll();
        showToast("Removed custom block");
      } else {
        toggleSectionSelection(uid);
      }
    }

    function updateSummaryStatsAndTable(items) {
      const metrics = computeScheduleMetrics(items);

      ["", "-top"].forEach(suffix => {
        const uEl = document.getElementById(`stat-units${suffix}`);
        const hEl = document.getElementById(`stat-hours${suffix}`);
        const lEl = document.getElementById(`stat-longest${suffix}`);
        const gEl = document.getElementById(`stat-gaps${suffix}`);
        if (uEl) uEl.textContent = metrics.totalUnits;
        if (hEl) hEl.textContent = metrics.weeklyHours;
        if (lEl) lEl.textContent = metrics.longestDayHours;
        if (gEl) gEl.textContent = suffix === "-top" ? `${metrics.totalGapHours}h` : metrics.totalGapHours;
      });
      const ldEl = document.getElementById("stat-longest-day");
      if (ldEl) ldEl.textContent = metrics.longestDayName;

      const badge = document.getElementById("enlisted-count-badge");
      if (badge) badge.textContent = items.length;

      const tbody = document.getElementById("summary-table-body");
      if (items.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="py-5 text-center text-slate-400">No classes or custom blocks selected yet. Drag cards onto the top timetable or use the Auto Generator!</td></tr>`;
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
          <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
            <td class="py-2 px-3 font-bold flex items-center gap-2">
              <span class="w-2 h-2 rounded-full ${style.accent}"></span>
              <span>${it.code}</span>
            </td>
            <td class="py-2 px-3 font-mono font-semibold">${it.section}</td>
            <td class="py-2 px-3"><span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${it.type}</span></td>
            <td class="py-2 px-3 font-medium">${it.days.join("")} ${minsToCompact(it.start)}–${minsToCompact(it.end)}</td>
            <td class="py-2 px-3 text-slate-600 dark:text-slate-300">${it.room}</td>
            <td class="py-2 px-3 text-slate-500 dark:text-slate-400 max-w-[220px] truncate">${it.faculty}</td>
            <td class="py-2 px-3 font-semibold">${unitDisplay}</td>
            <td class="no-print py-2 px-3 text-right">
              <button onclick="removeItemByUid('${it.uid}', ${it.isCustom})" class="text-rose-600 hover:underline font-semibold text-[11px]">Remove</button>
            </td>
          </tr>
        `;
      }).join("");
    }

    function refreshAll() {
      renderSubjectFilterPills();
      renderCompactPalette();
      renderTimetable();
      localStorage.setItem(STORAGE_KEY_SCHEDULE, JSON.stringify({
        sectionIds: Array.from(state.selectedSectionIds),
        customBlocks: state.customBlocks
      }));
    }

    /*************************************************************************
     * 7. CUSTOM MANUAL BLOCKS
     *************************************************************************/
    function clearAllSchedule() {
      state.selectedSectionIds.clear();
      state.customBlocks = [];
      refreshAll();
      showToast("Cleared schedule");
    }

    function openCustomModal(defaultDay = null, defaultStartMins = null) {
      const modal = document.getElementById("custom-modal");
      document.getElementById("custom-block-form").reset();
      document.querySelectorAll('input[name="cb-days"]').forEach(cb => {
        cb.checked = defaultDay ? cb.value === defaultDay : false;
      });
      if (defaultStartMins !== null) {
        document.getElementById("cb-start").value = defaultStartMins;
        document.getElementById("cb-end").value = Math.min(defaultStartMins + 60, GRID_END);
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
        showToast("Please select at least one day of the week.", "error");
        return;
      }
      if (end <= start) {
        showToast("End time must be after start time.", "error");
        return;
      }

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
      showToast(`Added "${title}" to timetable`, "success");
    }

    /*************************************************************************
     * 8. CONFLICT-FREE SCHEDULE GENERATOR & SAVED CHOICES ENGINE
     *************************************************************************/
    function switchWorkbenchTab(tab) {
      const tabs = ["palette", "generator", "summary"];
      const activeClasses = ["bg-upmaroon-700", "text-white", "shadow-2xs"];
      const inactiveClasses = ["bg-white", "dark:bg-slate-900", "text-slate-700", "dark:text-slate-300", "border", "border-slate-200", "dark:border-slate-700"];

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
        row.className = "bg-white dark:bg-slate-900 p-2 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col gap-1.5";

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
        row.innerHTML = `
          <div class="flex items-center justify-between gap-1">
            <label class="flex items-center gap-1.5 text-xs font-bold cursor-pointer select-none min-w-0">
              <input type="checkbox" onchange="persistActiveGeneratorConfig()" class="gen-course-cb rounded text-upmaroon-700 focus:ring-upmaroon-600" data-code="${course.code}" ${course.defaultChecked ? "checked" : ""} />
              <span class="truncate">${course.code}</span>
            </label>
            <select onchange="persistActiveGeneratorConfig()" class="gen-course-day text-[10px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 outline-none" data-code="${course.code}" title="Filter meeting days for ${course.code}">
              <option value="ANY">Any Days</option>
              <option value="TTH">TTh Only</option>
              <option value="WF">WF Only</option>
              <option value="NO_FRI">No Fri</option>
              <option value="M">Mon Only</option>
            </select>
          </div>
          <div class="flex items-center gap-1">
            <select onchange="persistActiveGeneratorConfig()" class="gen-course-lock flex-1 text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-1 outline-none min-w-0" data-code="${course.code}">
              ${optionsHtml}
            </select>
            ${isSas ? `
              <select id="gen-sas-prof" onchange="onGenSasProfSelectChange(this.value)" class="flex-1 text-[10px] font-semibold rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/50 text-teal-900 dark:text-teal-200 px-1.5 py-1 outline-none min-w-0" title="Filter SAS 1 professor">
              </select>
            ` : ""}
          </div>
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

    function readCurrentGeneratorConfig() {
      const checkedCodes = Array.from(document.querySelectorAll(".gen-course-cb:checked")).map(cb => cb.dataset.code);
      const dayFilters = {};
      document.querySelectorAll(".gen-course-day").forEach(sel => {
        dayFilters[sel.dataset.code] = sel.value;
      });
      const locks = {};
      document.querySelectorAll(".gen-course-lock").forEach(sel => {
        locks[sel.dataset.code] = sel.value;
      });
      const sasProf = document.getElementById("gen-sas-prof")?.value || (document.getElementById("gen-sas-preferred")?.checked ? "PREFERRED" : "ALL");
      return {
        checkedCodes,
        dayFilters,
        locks,
        sasProf,
        no7am: Boolean(document.getElementById("gen-no-7am")?.checked),
        no4to7pm: Boolean(document.getElementById("gen-no-4to7pm")?.checked),
        earlyFriday: Boolean(document.getElementById("gen-early-friday")?.checked),
        sasPreferred: sasProf === "PREFERRED" || Boolean(document.getElementById("gen-sas-preferred")?.checked),
        respectCustom: Boolean(document.getElementById("gen-respect-custom")?.checked),
        sortBy: document.getElementById("gen-sort-by")?.value || "min-max-day"
      };
    }

    function applyGeneratorConfig(cfg) {
      if (!cfg) return;
      const checkedSet = new Set(cfg.checkedCodes || []);
      document.querySelectorAll(".gen-course-cb").forEach(cb => {
        cb.checked = checkedSet.has(cb.dataset.code);
      });
      document.querySelectorAll(".gen-course-day").forEach(sel => {
        const val = cfg.dayFilters?.[sel.dataset.code] || "ANY";
        sel.value = Array.from(sel.options).some(o => o.value === val) ? val : "ANY";
      });
      document.querySelectorAll(".gen-course-lock").forEach(sel => {
        const val = cfg.locks?.[sel.dataset.code] || "ANY";
        sel.value = Array.from(sel.options).some(o => o.value === val) ? val : "ANY";
      });
      const sasProfVal = cfg.sasProf || (cfg.sasPreferred ? "PREFERRED" : "ALL");
      const sasProfEl = document.getElementById("gen-sas-prof");
      if (sasProfEl) {
        sasProfEl.value = Array.from(sasProfEl.options).some(o => o.value === sasProfVal) ? sasProfVal : "ALL";
      }
      if (document.getElementById("gen-no-7am")) document.getElementById("gen-no-7am").checked = Boolean(cfg.no7am);
      if (document.getElementById("gen-no-4to7pm")) document.getElementById("gen-no-4to7pm").checked = Boolean(cfg.no4to7pm);
      if (document.getElementById("gen-early-friday")) document.getElementById("gen-early-friday").checked = Boolean(cfg.earlyFriday);
      if (document.getElementById("gen-sas-preferred")) document.getElementById("gen-sas-preferred").checked = sasProfVal === "PREFERRED";
      if (document.getElementById("gen-respect-custom")) document.getElementById("gen-respect-custom").checked = Boolean(cfg.respectCustom);
      if (document.getElementById("gen-sort-by") && cfg.sortBy) document.getElementById("gen-sort-by").value = cfg.sortBy;
    }

    function persistActiveGeneratorConfig() {
      try {
        localStorage.setItem(STORAGE_KEY_GEN_CONFIG, JSON.stringify(readCurrentGeneratorConfig()));
      } catch {}
    }

    function resetGeneratorToDefault() {
      applyGeneratorConfig(DEFAULT_GENERATOR_CONFIG);
      persistActiveGeneratorConfig();
      runScheduleGenerator(true, true);
      showToast("Restored default Auto Generator choices", "success");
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
          tags.push(cfg.sasProf === "PREFERRED" ? "★Pref Profs" : cfg.sasProf.split(",")[0]);
        }
        return tags.length > 0 ? `${code} (${tags.join(", ")})` : code;
      }).join(" · ");

      const flags = [];
      if (cfg.no7am) flags.push("No 7AM");
      if (cfg.no4to7pm) flags.push("No 4–7PM");
      if (cfg.earlyFriday) flags.push("Fri ≤ 4PM");
      if (cfg.respectCustom) flags.push("Respect Custom");
      return `${coursesStr || "No courses"} | ${flags.join(", ") || "No time filters"}`;
    }

    function openGenDraftsModal() {
      const cfg = readCurrentGeneratorConfig();
      const summaryBox = document.getElementById("gen-current-summary-box");
      if (summaryBox) {
        summaryBox.innerHTML = `<strong class="text-slate-800 dark:text-slate-100">Current Setup:</strong> ${describeGenConfig(cfg)}`;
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
      showToast(`Saved generator choices "${name}"`, "success");
    }

    function loadGenChoice(id) {
      const item = getSavedGenChoices().find(d => d.id === id);
      if (!item || !item.config) return;
      applyGeneratorConfig(item.config);
      persistActiveGeneratorConfig();
      closeGenDraftsModal();
      runScheduleGenerator(true, true);
      showToast(`Loaded "${item.name}"`, "success");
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
        listEl.innerHTML = `<div class="p-4 text-center text-xs text-slate-400">No saved generator choices yet. Configure your courses &amp; filters above and click <strong>Save Choices</strong>.</div>`;
        return;
      }
      listEl.innerHTML = items.map(d => `
        <div class="p-2.5 flex items-center justify-between gap-2 text-xs">
          <div class="min-w-0">
            <div class="font-bold truncate">${d.name}</div>
            <div class="text-[10px] text-slate-500 dark:text-slate-400 truncate">${describeGenConfig(d.config)}</div>
            <div class="text-[9px] text-slate-400">${d.savedAt}</div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button onclick="loadGenChoice(${d.id})" class="px-2.5 py-1 rounded-lg bg-upforest-600 text-white font-semibold text-[11px]">Apply</button>
            <button onclick="deleteGenChoice(${d.id})" class="px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950 font-semibold text-[11px]">Del</button>
          </div>
        </div>
      `).join("");
    }

    function blocksOverlap(listA, listB) {
      for (const a of listA) {
        for (const b of listB) {
          if (a.start < b.end && b.start < a.end && a.days.some(d => b.days.includes(d))) {
            return true;
          }
        }
      }
      return false;
    }

    function runScheduleGenerator(silent = false, autoApplyFirst = true) {
      persistActiveGeneratorConfig();
      const checkedCodes = Array.from(document.querySelectorAll(".gen-course-cb:checked")).map(cb => cb.dataset.code);
      if (checkedCodes.length === 0) {
        if (!silent) showToast("Select at least one course to generate schedules.", "error");
        return;
      }

      const no7am = document.getElementById("gen-no-7am").checked;
      const no4to7pm = document.getElementById("gen-no-4to7pm").checked;
      const earlyFriday = document.getElementById("gen-early-friday").checked;
      const sasProfChoice = document.getElementById("gen-sas-prof")?.value || (document.getElementById("gen-sas-preferred").checked ? "PREFERRED" : "ALL");
      const respectCustom = document.getElementById("gen-respect-custom").checked;
      const sortBy = document.getElementById("gen-sort-by").value;

      const fixedBlocks = respectCustom
        ? state.customBlocks.map(cb => ({ days: cb.days, start: cb.start, end: cb.end }))
        : [];

      const courseOptionPools = [];
      for (const code of checkedCodes) {
        const course = COURSES_CATALOG.find(c => c.code === code);
        const dayFilterVal = document.querySelector(`.gen-course-day[data-code="${code}"]`)?.value || "ANY";
        const lockVal = document.querySelector(`.gen-course-lock[data-code="${code}"]`)?.value || "ANY";
        const lecs = course.sections.filter(s => s.type === "LEC").map(s => SECTION_MAP.get(s.id));
        const labs = course.sections.filter(s => s.type === "LAB").map(s => SECTION_MAP.get(s.id));

        let bundles = [];
        if (labs.length === 0) {
          bundles = lecs.map(l => [l]);
        } else {
          labs.forEach(lb => {
            const parentLec = lecs.find(l => l.section === lb.parent);
            if (parentLec) bundles.push([parentLec, lb]);
          });
        }

        if (dayFilterVal && dayFilterVal !== "ANY") {
          bundles = bundles.filter(b => b.every(s => matchesDayFilter(s.days, dayFilterVal)));
        }

        if (lockVal.startsWith("SEC:")) {
          const targetId = lockVal.slice(4);
          bundles = bundles.filter(b => b.some(s => s.id === targetId));
        } else if (lockVal.startsWith("LEC:")) {
          const targetLec = lockVal.slice(4);
          bundles = bundles.filter(b => b[0].section === targetLec);
        } else if (lockVal.startsWith("PAIR:")) {
          const [, targetLabId] = lockVal.slice(5).split("|");
          bundles = bundles.filter(b => b[1] && b[1].id === targetLabId);
        }

        bundles = bundles.filter(b => {
          if (no7am && b.some(s => s.start < 8 * 60)) return false;
          if (no4to7pm && b.some(s => s.start < 19 * 60 && s.end > 16 * 60)) return false;
          if (earlyFriday && b.some(s => s.days.includes("F") && s.end > 16 * 60)) return false;
          if (code === "SAS 1") {
            if (sasProfChoice === "PREFERRED" && b.some(s => !s.preferred)) return false;
            if (sasProfChoice !== "ALL" && sasProfChoice !== "PREFERRED" && b.some(s => s.faculty !== sasProfChoice)) return false;
          }
          if (fixedBlocks.length > 0 && blocksOverlap(b, fixedBlocks)) return false;
          return true;
        });

        if (bundles.length === 0) {
          if (!silent) showToast(`No valid sections match constraints for ${code}.`, "error");
          return;
        }
        courseOptionPools.push(bundles);
      }

      const validSolutions = [];
      const MAX_SOLUTIONS = 2500;

      function backtrack(idx, chosenSections) {
        if (validSolutions.length >= MAX_SOLUTIONS) return;
        if (idx === courseOptionPools.length) {
          validSolutions.push({
            sections: chosenSections,
            metrics: evaluateGeneratedSchedule(chosenSections)
          });
          return;
        }
        for (const bundle of courseOptionPools[idx]) {
          if (!blocksOverlap(bundle, chosenSections)) {
            backtrack(idx + 1, chosenSections.concat(bundle));
          }
        }
      }

      backtrack(0, []);

      if (validSolutions.length === 0) {
        if (!silent) showToast("0 conflict-free combinations found. Try relaxing filters or locks.", "error");
        return;
      }

      validSolutions.sort((a, b) => {
        const ma = a.metrics;
        const mb = b.metrics;
        if (sortBy === "min-gaps") return ma.gapMins - mb.gapMins || ma.maxDayMins - mb.maxDayMins;
        if (sortBy === "min-max-day") return ma.maxDayMins - mb.maxDayMins || ma.gapMins - mb.gapMins;
        if (sortBy === "late-start") return mb.earliestStart - ma.earliestStart || ma.gapMins - mb.gapMins;
        if (sortBy === "early-end") return ma.latestEnd - mb.latestEnd || ma.gapMins - mb.gapMins;
        const scoreA = ma.gapMins * 1.2 + ma.maxDayMins;
        const scoreB = mb.gapMins * 1.2 + mb.maxDayMins;
        return scoreA - scoreB;
      });

      state.generatedSchedules = validSolutions;
      state.generatedIndex = 0;
      document.getElementById("gen-empty-hint").classList.add("hidden");
      document.getElementById("gen-results-box").classList.remove("hidden");

      if (autoApplyFirst) {
        applyGeneratedSchedule(0);
      } else {
        renderGeneratedResultsUI(0);
      }
      if (!silent) showToast(`Found ${validSolutions.length.toLocaleString()} conflict-free schedules!`, "success");
    }

    function evaluateGeneratedSchedule(sections) {
      let gapMins = 0;
      let maxDayMins = 0;
      let earliestStart = 24 * 60;
      let latestEnd = 0;

      DAYS.forEach(day => {
        const dayBlocks = sections.filter(s => s.days.includes(day)).sort((a, b) => a.start - b.start);
        if (dayBlocks.length === 0) return;

        let daySum = 0;
        dayBlocks.forEach(b => {
          daySum += b.end - b.start;
          if (b.start < earliestStart) earliestStart = b.start;
          if (b.end > latestEnd) latestEnd = b.end;
        });
        if (daySum > maxDayMins) maxDayMins = daySum;

        for (let i = 1; i < dayBlocks.length; i++) {
          const g = dayBlocks[i].start - dayBlocks[i - 1].end;
          if (g > 0) gapMins += g;
        }
      });

      return { gapMins, maxDayMins, earliestStart, latestEnd };
    }

    function stepGeneratedSchedule(delta) {
      const total = state.generatedSchedules.length;
      if (total === 0) return;
      const nextIdx = (state.generatedIndex + delta + total) % total;
      applyGeneratedSchedule(nextIdx);
    }

    function renderGeneratedResultsUI(idx) {
      const total = state.generatedSchedules.length;
      if (total === 0 || !state.generatedSchedules[idx]) return;
      state.generatedIndex = idx;
      const chosen = state.generatedSchedules[idx];

      document.getElementById("gen-total-count").textContent = total.toLocaleString();
      document.getElementById("gen-current-index").textContent = `${idx + 1} / ${total}`;

      const m = chosen.metrics;
      document.getElementById("gen-preview-metrics").innerHTML = `
        <div class="flex justify-between">
          <span>Idle Gaps: <strong>${(m.gapMins / 60).toFixed(1)}h</strong></span>
          <span>Max Day: <strong>${(m.maxDayMins / 60).toFixed(1)}h</strong></span>
        </div>
        <div class="flex justify-between text-[10px] text-slate-500">
          <span>Earliest: ${m.earliestStart < 1440 ? minsToCompact(m.earliestStart) : "—"}</span>
          <span>Latest: ${m.latestEnd > 0 ? minsToCompact(m.latestEnd) : "—"}</span>
        </div>
      `;

      const listContainer = document.getElementById("gen-list-container");
      const sliceEnd = Math.min(total, 30);
      listContainer.innerHTML = state.generatedSchedules.slice(0, sliceEnd).map((sol, i) => {
        const label = sol.sections
          .filter(s => s.type === "LAB" || !COURSES_CATALOG.find(c => c.code === s.courseCode).sections.some(x => x.type === "LAB"))
          .map(s => `${s.courseCode.replace("CMSC ", "")}:${s.section}`)
          .join(" · ");
        return `
          <button type="button" onclick="applyGeneratedSchedule(${i})" class="w-full text-left px-2 py-1 rounded-lg text-[10px] font-mono truncate transition ${
            i === idx
              ? "bg-upmaroon-700 text-white font-bold"
              : "bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
          }">
            #${i + 1} (${(sol.metrics.gapMins / 60).toFixed(1)}h gap) — ${label}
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
      showToast(`Saved draft "${name}"`, "success");
    }

    function loadDraft(id) {
      const draft = getSavedDrafts().find(d => d.id === id);
      if (!draft) return;
      state.selectedSectionIds = new Set((draft.sectionIds || []).filter(sid => SECTION_MAP.has(sid)));
      state.customBlocks = draft.customBlocks || [];
      refreshAll();
      closeDraftsModal();
      showToast(`Loaded "${draft.name}"`, "success");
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
        list.innerHTML = `<div class="p-4 text-center text-xs text-slate-400">No saved drafts yet.</div>`;
        return;
      }
      list.innerHTML = drafts.map(d => `
        <div class="p-2.5 flex items-center justify-between gap-2 text-xs">
          <div class="min-w-0">
            <div class="font-bold truncate">${d.name}</div>
            <div class="text-[10px] text-slate-400">${d.savedAt} · ${(d.sectionIds || []).length} classes</div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button onclick="loadDraft(${d.id})" class="px-2.5 py-1 rounded-lg bg-upforest-600 text-white font-semibold text-[11px]">Load</button>
            <button onclick="deleteDraft(${d.id})" class="px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950 font-semibold text-[11px]">Del</button>
          </div>
        </div>
      `).join("");
    }

    function copySummaryText() {
      const items = getActiveItems();
      if (items.length === 0) {
        showToast("Schedule is empty.", "error");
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
      showToast("Copied schedule summary to clipboard!", "success");
    }

    function exportCSV() {
      const items = getActiveItems();
      if (items.length === 0) {
        showToast("Nothing to export yet.", "error");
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
      showToast("Exported CSV file!", "success");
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
      showToast("Exported JSON schedule!", "success");
    }

    function exportICS() {
      const items = getActiveItems();
      if (items.length === 0) {
        showToast("Nothing to export yet.", "error");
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
      showToast("Exported .ICS calendar file!", "success");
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
      ctx.fillStyle = isDark ? "#0f172a" : "#ffffff";
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = "#7b1113";
      ctx.fillRect(0, 0, width, 58);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 18px Inter, sans-serif";
      ctx.fillText("UPLB AMIS Term 1262 — Weekly Class Schedule (2nd Sem AY 2026–2027)", 24, 36);

      const marginLeft = 78;
      const marginTop = 94;
      const gridW = width - marginLeft - 24;
      const gridH = height - marginTop - 24;
      const colW = gridW / 6;
      const totalMins = GRID_END - GRID_START;

      ctx.fillStyle = isDark ? "#1e293b" : "#f1f5f9";
      ctx.fillRect(marginLeft, 64, gridW, 30);
      ctx.fillStyle = isDark ? "#f8fafc" : "#1e293b";
      ctx.font = "bold 12px Inter, sans-serif";
      DAYS.forEach((d, idx) => {
        ctx.fillText(DAY_NAMES[d].toUpperCase(), marginLeft + idx * colW + colW / 2 - 14, 83);
      });

      ctx.font = "11px monospace";
      for (let m = GRID_START; m <= GRID_END; m += 30) {
        const y = marginTop + ((m - GRID_START) / totalMins) * gridH;
        ctx.strokeStyle = isDark ? "#1e293b" : (m % 60 === 0 ? "#cbd5e1" : "#f1f5f9");
        ctx.beginPath();
        ctx.moveTo(marginLeft, y);
        ctx.lineTo(marginLeft + gridW, y);
        ctx.stroke();

        if (m % 60 === 0 && m < GRID_END) {
          ctx.fillStyle = isDark ? "#94a3b8" : "#475569";
          ctx.fillText(minsToTime(m), 12, y + 13);
        }
      }

      DAYS.forEach((_, idx) => {
        const x = marginLeft + idx * colW;
        ctx.strokeStyle = isDark ? "#1e293b" : "#cbd5e1";
        ctx.beginPath();
        ctx.moveTo(x, 64);
        ctx.lineTo(x, marginTop + gridH);
        ctx.stroke();
      });

      const palette = {
        blue: "#2563eb", emerald: "#059669", purple: "#7c3aed", amber: "#d97706",
        rose: "#e11d48", teal: "#0d9488", pink: "#db2777", indigo: "#4f46e5",
        cyan: "#0891b2", slate: "#475569"
      };

      items.forEach(it => {
        it.days.forEach(d => {
          const colIdx = DAYS.indexOf(d);
          if (colIdx === -1) return;
          const x = marginLeft + colIdx * colW + 3;
          const y = marginTop + ((it.start - GRID_START) / totalMins) * gridH + 2;
          const w = colW - 6;
          const h = ((it.end - it.start) / totalMins) * gridH - 4;

          ctx.fillStyle = palette[it.color] || "#475569";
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
      showToast("Downloaded PNG timetable!", "success");
    }

    function toggleDarkMode() {
      const isDark = document.documentElement.classList.toggle("dark");
      localStorage.setItem("uplb_theme", isDark ? "dark" : "light");
    }

    window.addEventListener("DOMContentLoaded", init);
  