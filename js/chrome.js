/**
 * Shared site header injected into both pages so the viewer and builder
 * cannot drift. Page-specific overflow items are marked data-page-only and
 * hidden with CSS based on <body data-page="...">.
 */
(function () {
  "use strict";

  var host = document.getElementById("chrome-header");
  if (!host) return;

  host.innerHTML = `
    <header class="no-print sticky top-0 z-30 border-b border-planner-pastel/80 bg-white/90 backdrop-blur transition-colors duration-200 dark:border-planner-lilac/30 dark:bg-planner-plum/95">
      <div class="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-5">
        <a href="./" class="flex min-w-0 items-center gap-2 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-planner-deep" title="View the published schedule">
          <span class="planner-stamp flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-planner-lilac bg-planner-lavender text-planner-deep dark:border-planner-lilac/50 dark:bg-planner-plum-surface dark:text-planner-pastel" aria-hidden="true">
            <svg class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3" /><path stroke-linecap="round" d="M8 3v4m8-4v4M3 10h18" /><path stroke-linecap="round" d="M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01" /></svg>
          </span>
          <span class="min-w-0">
            <span class="block truncate text-sm font-bold leading-none tracking-tight text-planner-ink dark:text-planner-paper sm:text-base">UPLB AMIS Schedule Planner</span>
            <span class="mt-1 block truncate text-2xs text-planner-ink/65 dark:text-planner-ink-soft sm:text-xs">smon's 2nd sem sched · weekly timetable &amp; builder</span>
          </span>
        </a>

        <div class="flex flex-wrap items-center gap-1.5">
          <nav aria-label="Primary" class="flex items-center gap-0.5 rounded-xl border border-planner-pastel bg-white p-0.5 dark:border-planner-lilac/40 dark:bg-planner-plum">
            <a href="./" class="nav-link nav-view rounded-lg px-2.5 py-1.5 text-xs font-bold text-planner-ink transition hover:bg-planner-lavender/70 dark:text-planner-paper dark:hover:bg-planner-plum-elevated">View</a>
            <a href="build.html" class="nav-link nav-build rounded-lg px-2.5 py-1.5 text-xs font-bold text-planner-ink transition hover:bg-planner-lavender/70 dark:text-planner-paper dark:hover:bg-planner-plum-elevated">Build</a>
          </nav>

          <button id="shortcuts-trigger" type="button" class="rounded-xl border border-planner-pastel bg-white p-1.5 text-planner-muted transition hover:bg-planner-lavender/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-planner-deep dark:border-planner-lilac/40 dark:bg-planner-plum-surface dark:text-planner-lilac dark:hover:bg-planner-plum-elevated" aria-label="Keyboard shortcuts" aria-haspopup="dialog" aria-keyshortcuts="?" title="Keyboard shortcuts (?)">
            <svg class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="6" width="19" height="12" rx="2.5" /><path stroke-linecap="round" d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M8 14h8" /></svg>
          </button>

          <button id="theme-toggle" type="button" class="rounded-xl border border-planner-pastel bg-white p-1.5 text-planner-deep transition hover:bg-planner-lavender/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-planner-deep dark:border-planner-lilac/40 dark:bg-planner-plum-surface dark:text-planner-pastel dark:hover:bg-planner-plum-elevated" aria-label="Toggle dark mode" aria-pressed="false" aria-keyshortcuts="d">
            <svg class="h-4 w-4 dark:hidden" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /></svg>
            <svg class="hidden h-4 w-4 dark:block" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path stroke-linecap="round" d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
          </button>

          <div class="relative" data-page-only="builder">
            <button id="header-more-btn" type="button" aria-haspopup="true" aria-expanded="false" aria-controls="header-secondary" aria-label="More actions" class="inline-flex items-center gap-1 rounded-xl border border-planner-pastel bg-white px-2.5 py-1.5 text-xs font-semibold text-planner-deep transition hover:bg-planner-lavender/70 dark:border-planner-lilac/40 dark:bg-planner-plum-surface dark:text-planner-pastel dark:hover:bg-planner-plum-elevated">
              <svg class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6.75a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5ZM12 12.75a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5ZM12 18.75a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5Z" /></svg>
              <span class="sr-only sm:not-sr-only">More</span>
            </button>
            <div id="header-secondary" class="absolute right-0 top-[calc(100%+6px)] z-40 hidden w-60 space-y-1 rounded-xl border border-planner-pastel bg-white p-1.5 shadow-lg dark:border-planner-lilac/40 dark:bg-planner-plum">
              <div data-page-only="builder" class="contents">
                <label class="block px-1 pt-0.5 text-2xs font-semibold text-planner-muted dark:text-planner-ink-soft">Schedule draft
                  <select id="draft-switcher" onchange="onDraftSwitcherChange(event)" aria-label="Schedule draft" title="Switch draft" class="mt-1 w-full rounded-lg border border-planner-pastel bg-white px-2 py-1.5 text-xs font-semibold text-planner-ink outline-none focus:border-planner-deep dark:border-planner-lilac/40 dark:bg-planner-plum-surface dark:text-planner-paper"></select>
                </label>
                <button type="button" onclick="closeHeaderMenu(); openCustomModal()" class="inline-flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-planner-ink transition hover:bg-planner-lavender/70 dark:text-planner-paper dark:hover:bg-planner-plum-elevated">
                  <svg class="h-3.5 w-3.5 text-planner-muted dark:text-planner-lilac" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>
                  <span>Custom Block</span>
                </button>
                <button type="button" onclick="closeHeaderMenu(); openImportModal()" class="inline-flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-planner-ink transition hover:bg-planner-lavender/70 dark:text-planner-paper dark:hover:bg-planner-plum-elevated">
                  <svg class="h-3.5 w-3.5 text-planner-muted dark:text-planner-lilac" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M12 16V4m0 0 4 4m-4-4L8 8M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>
                  <span>Import JSON</span>
                </button>
                <button type="button" onclick="closeHeaderMenu(); exportSchedulePNG()" class="inline-flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-planner-ink transition hover:bg-planner-lavender/70 dark:text-planner-paper dark:hover:bg-planner-plum-elevated">
                  <svg class="h-3.5 w-3.5 text-planner-muted dark:text-planner-lilac" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M4 16l4.586-4.586a2 2 0 0 1 2.828 0L16 16m-2-2 1.586-1.586a2 2 0 0 1 2.828 0L20 14M4 20h16M4 4h16v12H4z"/></svg>
                  <span>Download PNG</span>
                </button>
                <button type="button" onclick="closeHeaderMenu(); openHelpModal()" class="inline-flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-planner-ink transition hover:bg-planner-lavender/70 dark:text-planner-paper dark:hover:bg-planner-plum-elevated">
                  <svg class="h-3.5 w-3.5 text-planner-muted dark:text-planner-lilac" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path stroke-linecap="round" stroke-linejoin="round" d="M9.75 9a2.25 2.25 0 1 1 3.5 1.87c-.72.48-1.25.98-1.25 1.88m.04 3h.01"/></svg>
                  <span>Builder help</span>
                </button>
                <button type="button" onclick="closeHeaderMenu(); clearAllSchedule()" class="inline-flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50">
                  <svg class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M6 7h12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-9 0 .8 12.2a1 1 0 0 0 1 .8h6.4a1 1 0 0 0 1-.8L15 7"/></svg>
                  <span>Clear schedule</span>
                </button>
              </div>
              <button type="button" data-menu-shortcuts class="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-planner-ink transition hover:bg-planner-lavender/70 dark:text-planner-paper dark:hover:bg-planner-plum-elevated">
                <svg class="h-3.5 w-3.5 text-planner-muted dark:text-planner-lilac" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path stroke-linecap="round" d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M8 14h8"/></svg>
                <span>Keyboard shortcuts</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  `;

  var page = document.body.getAttribute("data-page") || "viewer";
  var activeLink = host.querySelector(page === "builder" ? ".nav-build" : ".nav-view");
  if (activeLink) activeLink.setAttribute("aria-current", "page");

  var more = host.querySelector("#header-more-btn");
  var menu = host.querySelector("#header-secondary");
  function setMenuOpen(open) {
    if (!menu || !more) return;
    menu.classList.toggle("hidden", !open);
    more.setAttribute("aria-expanded", String(open));
  }
  if (more && menu) {
    more.addEventListener("click", function (event) {
      event.stopPropagation();
      setMenuOpen(menu.classList.contains("hidden"));
    });
    document.addEventListener("click", function (event) {
      if (menu.classList.contains("hidden")) return;
      if (!menu.contains(event.target) && !more.contains(event.target)) setMenuOpen(false);
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") setMenuOpen(false);
    });
  }
  var shortcutsItem = host.querySelector("[data-menu-shortcuts]");
  if (shortcutsItem) {
    shortcutsItem.addEventListener("click", function () {
      setMenuOpen(false);
      var trigger = document.getElementById("shortcuts-trigger");
      if (trigger) trigger.click();
    });
  }

  function initPopovers() {
    var triggers = document.querySelectorAll("[data-popover-trigger]");
    Array.prototype.forEach.call(triggers, function (btn) {
      var menu = document.getElementById(btn.getAttribute("aria-controls"));
      if (!menu) return;
      function setOpen(open) {
        menu.classList.toggle("hidden", !open);
        btn.setAttribute("aria-expanded", String(open));
      }
      btn.addEventListener("click", function (event) {
        event.stopPropagation();
        setOpen(menu.classList.contains("hidden"));
      });
      menu.addEventListener("click", function (event) {
        if (event.target.closest('[role="menuitem"]')) setOpen(false);
      });
      document.addEventListener("click", function (event) {
        if (menu.classList.contains("hidden")) return;
        if (!menu.contains(event.target) && !btn.contains(event.target)) setOpen(false);
      });
      document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") setOpen(false);
      });
    });
  }
  function initFooter() {
    var footer = document.getElementById("site-footer");
    if (!footer || footer.dataset.ready === "true") return;
    footer.dataset.ready = "true";
    footer.innerHTML = `
      <div class="mx-auto flex max-w-[1600px] flex-col items-center justify-between gap-2 text-xs text-planner-ink/65 dark:text-planner-ink-soft sm:flex-row">
        <p>Schedules shown here are public. Anything you build stays in your own browser.</p>
        <div class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <span id="footer-last-updated" class="cursor-help underline decoration-dotted underline-offset-2" title="Loading data timestamps…"></span>
          <a href="docs/CHANGELOG.md" class="font-semibold text-planner-deep underline-offset-2 hover:underline dark:text-planner-pastel">Changelog</a>
          <a id="footer-report-bug" href="mailto:?subject=Bug%20report" class="font-semibold text-planner-deep underline-offset-2 hover:underline dark:text-planner-pastel">Report a bug</a>
          <a id="owner-signin" href="#" data-page-only="viewer" class="font-semibold text-planner-deep underline-offset-2 hover:underline dark:text-planner-pastel">Owner sign-in</a>
        </div>
      </div>
    `;

    function updateReportLink() {
      var link = document.getElementById("footer-report-bug");
      if (!link) return;
      var subject = "Bug report: " + document.title;
      var body = [
        "Page: " + location.href,
        "User agent: " + navigator.userAgent,
        "",
        "What happened:"
      ].join("\n");
      link.href = "mailto:?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
    }
    updateReportLink();
    window.addEventListener("hashchange", updateReportLink);

    function formatDate(iso) {
      var date = new Date(iso);
      if (Number.isNaN(date.getTime())) return "";
      return date.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
    }
    var getJson = function (path) {
      return fetch(path, { cache: "no-store" })
        .then(function (res) { return res.ok ? res.json() : null; })
        .catch(function () { return null; });
    };
    Promise.all([getJson("data/published.json"), getJson("data/sources.json")]).then(function (results) {
      var published = results[0];
      var sources = results[1];
      var el = document.getElementById("footer-last-updated");
      if (!el) return;
      var publishedAt = published && published.updatedAt ? formatDate(published.updatedAt) : "";
      el.textContent = publishedAt ? "Last updated " + publishedAt : "Last updated unavailable";
      var tips = [];
      if (publishedAt) tips.push("Published schedule: " + publishedAt);
      if (sources) {
        if (sources.catalogUpdatedAt) tips.push("Catalog updated: " + formatDate(sources.catalogUpdatedAt));
        (sources.sources || []).forEach(function (source) {
          if (!source || !source.name) return;
          tips.push(source.name + ": " + (source.updatedAt ? formatDate(source.updatedAt) : "unknown"));
        });
      }
      if (tips.length) el.title = tips.join("\n");
    });
  }

  function initChrome() {
    initPopovers();
    initFooter();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initChrome);
  else initChrome();
})();
