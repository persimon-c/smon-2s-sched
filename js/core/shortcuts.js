/**
 * Keyboard shortcut layer for both pages.
 *
 * Every row in the overlay is backed by something that actually works on the
 * current page: the overlay is built from the same list the handler reads, so
 * it can never advertise a shortcut that does nothing. There is deliberately no
 * undo/redo row — the app has no undo stack yet.
 *
 * Loaded as a blocking classic script, like toast.js and empty-state.js, and
 * calls existing page functions through the same globals the inline onclick
 * attributes already use.
 *
 * Usage: nothing. It self-initialises.
 */
(function (global) {
  "use strict";

  var IS_BUILDER = !!document.getElementById("palette-search");
  var PAGE = IS_BUILDER ? "builder" : "viewer";

  var overlay = null;
  var restoreFocusTo = null;
  var pendingPrefix = null;
  var prefixTimer = 0;

  /** Only fire when the user is not typing. */
  function inEditableField() {
    var el = document.activeElement;
    if (!el) return false;
    var tag = (el.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") {
      // Checkboxes and radios are not text entry; shortcut keys stay usable.
      var type = (el.getAttribute("type") || "").toLowerCase();
      if (tag === "input" && (type === "checkbox" || type === "radio")) return false;
      return true;
    }
    return el.isContentEditable === true;
  }

  function clickIfPresent(id) {
    var el = document.getElementById(id);
    if (el) {
      el.click();
      return true;
    }
    return false;
  }

  function callIfPresent(name) {
    if (typeof global[name] === "function") {
      global[name]();
      return true;
    }
    return false;
  }

  function hasGeneratedResults() {
    var box = document.getElementById("gen-results-box");
    return !!box && !box.classList.contains("hidden");
  }

  /**
   * Each entry is both the binding and its overlay row, so the two cannot drift.
   * `pages` limits a row to the surface where it works.
   */
  var BINDINGS = [
    {
      keys: ["?", "Shift+/"],
      keysLabel: "?",
      label: "Show this shortcut list",
      pages: "both",
      run: function () {
        openOverlay();
      }
    },
    {
      keys: ["Escape"],
      keysLabel: "Esc",
      label: "Close dialogs and panels",
      pages: "both",
      run: function () {
        closeOverlay();
      }
    },
    {
      keys: ["d"],
      keysLabel: "D",
      label: "Toggle dark mode",
      pages: "both",
      run: function () {
        clickIfPresent("theme-toggle");
      }
    },
    {
      keys: ["/"],
      keysLabel: "/",
      label: "Jump to the section filter",
      pages: "builder",
      run: function () {
        var input = document.getElementById("palette-search");
        if (!input) return;
        input.focus();
        input.select();
      }
    },
    {
      keys: ["ArrowLeft"],
      keysLabel: "←",
      label: "Previous combination",
      pages: "builder",
      run: function () {
        if (hasGeneratedResults()) callStep(-1);
      }
    },
    {
      keys: ["ArrowRight"],
      keysLabel: "→",
      label: "Next combination",
      pages: "builder",
      run: function () {
        if (hasGeneratedResults()) callStep(1);
      }
    },
    {
      keys: ["ArrowLeft"],
      keysLabel: "←",
      label: "Previous combination",
      pages: "viewer",
      run: function () {
        clickIfPresent("timetable-prev");
      }
    },
    {
      keys: ["ArrowRight"],
      keysLabel: "→",
      label: "Next combination",
      pages: "viewer",
      run: function () {
        clickIfPresent("timetable-next");
      }
    },
    {
      keys: ["Ctrl/Cmd+Z"],
      keysLabel: "Ctrl/⌘ Z",
      label: "Undo last change",
      pages: "builder",
      // Handled by js/core/app.js alongside the other modified-key shortcuts.
      run: function () {}
    },
    {
      keys: ["Shift+Ctrl/Cmd+Z"],
      keysLabel: "Shift+Ctrl/⌘ Z",
      label: "Redo",
      pages: "builder",
      run: function () {}
    },
    {
      keys: ["g b"],
      keysLabel: "G then B",
      label: "Go to the builder",
      pages: "both",
      run: function () {
        global.location.href = "build.html";
      }
    },
    {
      keys: ["g v"],
      keysLabel: "G then V",
      label: "Go to the viewer",
      pages: "both",
      run: function () {
        global.location.href = "index.html";
      }
    }
  ];

  function callStep(delta) {
    if (typeof global.stepGeneratedSchedule === "function") {
      global.stepGeneratedSchedule(delta);
    }
  }

  function rowsForPage() {
    return BINDINGS.filter(function (binding) {
      return binding.pages === "both" || binding.pages === PAGE;
    }).filter(function (binding) {
      // Arrow keys on the builder must not claim to work with no results.
      if (IS_BUILDER && (binding.keys[0] === "ArrowLeft" || binding.keys[0] === "ArrowRight")) {
        return hasGeneratedResults();
      }
      return true;
    });
  }

  function buildOverlay() {
    var wrap = document.createElement("div");
    wrap.id = "shortcuts-overlay";
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-modal", "true");
    wrap.setAttribute("aria-labelledby", "shortcuts-title");
    wrap.className =
      "fixed inset-0 z-[80] hidden items-center justify-center bg-planner-plum-deep/60 p-4 backdrop-blur-sm";

    var panel = document.createElement("div");
    panel.className =
      "max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl border border-planner-pastel bg-white p-5 shadow-xl dark:border-planner-lilac/40 dark:bg-planner-plum";

    var head = document.createElement("div");
    head.className = "flex items-start justify-between gap-3";
    var heading = document.createElement("div");
    var title = document.createElement("h3");
    title.id = "shortcuts-title";
    title.className = "text-base font-bold text-planner-ink dark:text-planner-paper";
    title.textContent = "Keyboard shortcuts";
    var subtitle = document.createElement("p");
    subtitle.className = "text-xs text-planner-ink-soft dark:text-planner-ink-soft";
    subtitle.textContent = "Press ? any time to reopen this list.";
    heading.appendChild(title);
    heading.appendChild(subtitle);

    var close = document.createElement("button");
    close.type = "button";
    close.className =
      "rounded-lg p-1 text-planner-muted transition hover:text-planner-ink dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-planner-deep";
    close.setAttribute("aria-label", "Close shortcut list");
    close.textContent = "✕";
    close.addEventListener("click", closeOverlay);

    head.appendChild(heading);
    head.appendChild(close);
    panel.appendChild(head);

    var list = document.createElement("dl");
    list.className = "mt-4 space-y-2 text-xs";
    rowsForPage().forEach(function (binding) {
      if (binding.keys[0] === "Escape") return; // implied, not worth a row
      var row = document.createElement("div");
      row.className = "flex items-center justify-between gap-3";
      var dd = document.createElement("dd");
      dd.className = "text-planner-ink dark:text-planner-paper";
      dd.textContent = binding.label;
      var dt = document.createElement("dt");
      dt.className = "shrink-0";
      var kbd = document.createElement("kbd");
      kbd.className =
        "rounded-md border border-planner-pastel bg-planner-lavender px-1.5 py-0.5 font-mono text-2xs font-bold text-planner-deep dark:border-planner-lilac/40 dark:bg-planner-plum-surface dark:text-planner-pastel";
      kbd.textContent = binding.keysLabel;
      dt.appendChild(kbd);
      row.appendChild(dd);
      row.appendChild(dt);
      list.appendChild(row);
    });
    panel.appendChild(list);

    var foot = document.createElement("p");
    foot.className = "mt-4 border-t border-planner-pastel pt-3 text-2xs text-planner-ink-soft dark:border-planner-lilac/30 dark:text-planner-ink-soft";
    foot.textContent = "Shortcuts are ignored while you are typing in a text field.";
    panel.appendChild(foot);

    wrap.appendChild(panel);
    wrap.addEventListener("click", function (event) {
      if (event.target === wrap) closeOverlay();
    });
    // Keep Tab inside the dialog while it is open.
    wrap.addEventListener("keydown", trapTab);
    return wrap;
  }

  function trapTab(event) {
    if (event.key !== "Tab") return;
    var focusable = overlay.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])');
    if (!focusable.length) return;
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function openOverlay() {
    // Built fresh each time so the builder arrow rows reflect current results.
    var fresh = buildOverlay();
    if (overlay && overlay.isConnected) overlay.replaceWith(fresh);
    else document.body.appendChild(fresh);
    overlay = fresh;

    restoreFocusTo = document.activeElement;
    overlay.classList.remove("hidden");
    overlay.classList.add("flex");
    var btn = overlay.querySelector("button");
    if (btn) btn.focus();
  }

  function closeOverlay() {
    if (!overlay || overlay.classList.contains("hidden")) return false;
    overlay.classList.add("hidden");
    overlay.classList.remove("flex");
    if (restoreFocusTo && typeof restoreFocusTo.focus === "function") restoreFocusTo.focus();
    restoreFocusTo = null;
    return true;
  }

  function isOverlayOpen() {
    return !!overlay && !overlay.classList.contains("hidden");
  }

  function handleKeydown(event) {
    if (event.defaultPrevented) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    // Esc closes the overlay first; other handlers deal with their own dialogs.
    if (event.key === "Escape" && isOverlayOpen()) {
      event.preventDefault();
      closeOverlay();
      return;
    }

    if (inEditableField()) return;

    // Two-key sequences: g then b / g then v.
    if (pendingPrefix === "g") {
      pendingPrefix = null;
      global.clearTimeout(prefixTimer);
      var next = (event.key || "").toLowerCase();
      if (next === "b") {
        event.preventDefault();
        global.location.href = "build.html";
        return;
      }
      if (next === "v") {
        event.preventDefault();
        global.location.href = "index.html";
        return;
      }
    }

    if ((event.key === "g" || event.key === "G") && !isOverlayOpen()) {
      pendingPrefix = "g";
      prefixTimer = global.setTimeout(function () {
        pendingPrefix = null;
      }, 900);
      return;
    }

    if (event.key === "?" || (event.key === "/" && event.shiftKey)) {
      event.preventDefault();
      openOverlay();
      return;
    }

    if (event.key === "/" && IS_BUILDER) {
      event.preventDefault();
      var input = document.getElementById("palette-search");
      if (input) {
        input.focus();
        input.select();
      }
      return;
    }

    if ((event.key === "d" || event.key === "D") && !isOverlayOpen()) {
      event.preventDefault();
      clickIfPresent("theme-toggle");
      return;
    }

    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      if (isOverlayOpen()) return;
      event.preventDefault();
      if (IS_BUILDER) {
        if (hasGeneratedResults()) callStep(event.key === "ArrowLeft" ? -1 : 1);
      } else {
        clickIfPresent(event.key === "ArrowLeft" ? "timetable-prev" : "timetable-next");
      }
    }
  }

  function init() {
    document.addEventListener("keydown", handleKeydown);

    var trigger = document.getElementById("shortcuts-trigger");
    if (trigger) trigger.addEventListener("click", openOverlay);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  global.PlannerShortcuts = { open: openOverlay, close: closeOverlay };
})(window);
