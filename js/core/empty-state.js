/**
 * Shared empty / error state renderer.
 *
 * Both surfaces hit the same four dead ends: the catalog fails to load, nothing
 * is selected yet, a filter matches nothing, or the generator finds zero valid
 * schedules. Previously each was a different ad-hoc string, and three of the
 * four offered no way out.
 *
 * Loaded as a blocking classic script for the same reason as toast.js: the
 * viewer is an ES module and the builder is a deferred classic script.
 *
 * Usage:
 *   PlannerEmptyState.render(el, {
 *     kind: "empty" | "error" | "filter" | "generator",
 *     title: "Nothing here yet",
 *     body: "Pick a few courses to get started.",
 *     actions: [{ label: "Load defaults", onClick: fn, primary: true }],
 *   });
 *
 * The renderer owns no application state: actions are plain callbacks, so
 * callers stay in control and nothing here can re-enter the app's data flow.
 */
(function (global) {
  "use strict";

  var ICONS = {
    empty:
      '<path stroke-linecap="round" stroke-linejoin="round" d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9Z" /><path stroke-linecap="round" stroke-linejoin="round" d="M3 7.5 12 12l9-4.5M12 12v9" />',
    error:
      '<path stroke-linecap="round" stroke-linejoin="round" d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />',
    filter:
      '<path stroke-linecap="round" stroke-linejoin="round" d="M3 4.5h18l-7 8.2V20l-4-2v-5.3L3 4.5Z" />',
    generator:
      '<path stroke-linecap="round" stroke-linejoin="round" d="M12 3v2.5M12 18.5V21M4.2 4.2l1.8 1.8M18 18l1.8 1.8M3 12h2.5M18.5 12H21M4.2 19.8 6 18M18 6l1.8-1.8" /><circle cx="12" cy="12" r="3.2" />',
  };

  // Tone per kind: error is the only one that should look alarming.
  var TONE = {
    empty: {
      frame: "border-planner-pastel dark:border-planner-lilac/35",
      chip: "bg-planner-lavender text-planner-deep dark:bg-planner-plum-surface dark:text-planner-pastel",
    },
    filter: {
      frame: "border-planner-pastel dark:border-planner-lilac/35",
      chip: "bg-planner-lavender text-planner-deep dark:bg-planner-plum-surface dark:text-planner-pastel",
    },
    generator: {
      frame: "border-planner-pastel dark:border-planner-lilac/35",
      chip: "bg-planner-lavender text-planner-deep dark:bg-planner-plum-surface dark:text-planner-pastel",
    },
    error: {
      frame: "border-rose-200 dark:border-rose-900",
      chip: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-200",
    },
  };

  var PRIMARY =
    "rounded-xl bg-planner-deep px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-planner-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-planner-deep focus-visible:ring-offset-1 dark:bg-planner-muted dark:text-planner-plum-deep dark:hover:bg-planner-lilac";
  var SECONDARY =
    "rounded-xl border border-planner-lilac/70 bg-white px-3.5 py-2 text-xs font-semibold text-planner-ink transition hover:bg-planner-lavender/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-planner-deep dark:border-planner-lilac/40 dark:bg-planner-plum-surface dark:text-planner-paper dark:hover:bg-planner-plum-elevated";

  function element(tag, className) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    return node;
  }

  /**
   * Build (but do not insert) the state node, so callers can place it inside
   * grids with a custom span class.
   */
  function build(options) {
    var opts = options || {};
    var kind = TONE[opts.kind] ? opts.kind : "empty";
    var tone = TONE[kind];

    var wrap = element(
      "div",
      "rounded-2xl border border-dashed bg-white px-5 py-8 text-center dark:bg-planner-plum " + tone.frame
    );
    // Errors interrupt; empty states are just informative.
    wrap.setAttribute("role", kind === "error" ? "alert" : "status");

    var chip = element(
      "span",
      "mx-auto flex h-10 w-10 items-center justify-center rounded-xl " + tone.chip
    );
    chip.setAttribute("aria-hidden", "true");
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "h-5 w-5");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.innerHTML = ICONS[kind];
    chip.appendChild(svg);
    wrap.appendChild(chip);

    var title = element(
      "p",
      "mt-3 text-sm font-extrabold text-planner-ink dark:text-planner-paper"
    );
    title.textContent = opts.title || "Nothing here yet";
    wrap.appendChild(title);

    if (opts.body) {
      var body = element(
        "p",
        "mx-auto mt-1.5 max-w-[42ch] text-xs leading-relaxed text-planner-ink-soft dark:text-planner-ink-soft"
      );
      body.textContent = opts.body;
      wrap.appendChild(body);
    }

    var actions = Array.isArray(opts.actions) ? opts.actions.filter(Boolean) : [];
    if (actions.length) {
      var row = element("div", "mt-4 flex flex-wrap items-center justify-center gap-2");
      actions.forEach(function (action) {
        var btn = element("button", action.primary ? PRIMARY : SECONDARY);
        btn.type = "button";
        btn.textContent = action.label || "Continue";
        if (typeof action.onClick === "function") {
          btn.addEventListener("click", function (event) {
            action.onClick(event);
          });
        }
        row.appendChild(btn);
      });
      wrap.appendChild(row);
    }

    return wrap;
  }

  function render(target, options) {
    if (!target) return null;
    var node = build(options);
    if (options && options.className) node.className += " " + options.className;
    target.innerHTML = "";
    target.appendChild(node);
    return node;
  }

  global.PlannerEmptyState = { build: build, render: render };
})(window);
