/**
 * Shared toast component for the viewer and the builder.
 *
 * Loaded as a blocking classic script because js/viewer.js is an ES module
 * while js/core/app.js is a deferred classic script; a global is the only
 * thing both can consume without a bundler.
 *
 * Markup contract (see index.html / build.html):
 *   #toast-live-polite     role="status" aria-live="polite"   (sr-only)
 *   #toast-live-assertive  role="alert"  aria-live="assertive" (sr-only)
 *   #toast-container       visible stack, aria-hidden so the sighted message
 *                          is not announced twice
 *
 * Behaviour:
 *  - errors are announced assertively and linger 6.5s, everything else 3.2s
 *  - auto-dismiss pauses while an item is hovered or focused
 *  - items are dismissible by click or Delete/Backspace
 *  - identical messages refresh in place instead of stacking
 *  - no motion under prefers-reduced-motion
 *
 * Usage: PlannerToast.push("Share link copied", "success");
 */
(function (global) {
  "use strict";

  var MAX_VISIBLE = 3;
  var DURATION = { info: 3200, success: 3200, error: 6500 };
  var TONE = {
    info: "bg-planner-ink text-white dark:bg-planner-plum-elevated dark:border dark:border-planner-lilac/40",
    success: "bg-emerald-700 text-white",
    error: "bg-rose-700 text-white",
  };

  /** Element -> { timer, remaining, pausedAt }. */
  var timers = new WeakMap();

  function reducedMotion() {
    return !!(global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function normaliseTone(type) {
    return type === "success" || type === "error" ? type : "info";
  }

  /**
   * Announce through a dedicated sr-only region. `aria-atomic` means the whole
   * string is re-read, which is what we want for a single short message.
   */
  function announce(text, tone) {
    var id = tone === "error" ? "toast-live-assertive" : "toast-live-polite";
    var region = document.getElementById(id);
    if (!region) return;
    // Clearing first guarantees a repeat of the same message is re-announced.
    region.textContent = "";
    global.setTimeout(function () {
      region.textContent = text;
    }, 30);
  }

  function stack() {
    return document.getElementById("toast-container");
  }

  function stopTimer(el) {
    var state = timers.get(el);
    if (!state) return;
    if (state.timer) {
      global.clearTimeout(state.timer);
      state.timer = null;
    }
    if (state.startedAt) {
      state.remaining -= Date.now() - state.startedAt;
      state.startedAt = 0;
    }
  }

  function startTimer(el, duration) {
    var state = timers.get(el);
    if (!state) return;
    if (state.timer) global.clearTimeout(state.timer);
    if (duration != null) state.remaining = duration;
    state.startedAt = Date.now();
    state.timer = global.setTimeout(function () {
      dismiss(el);
    }, Math.max(400, state.remaining));
  }

  function dismiss(el) {
    if (!el || !el.isConnected) return;
    var state = timers.get(el);
    if (state) {
      stopTimer(el);
      timers.delete(el);
    }
    if (reducedMotion()) {
      el.remove();
      return;
    }
    el.classList.add("opacity-0", "translate-y-2");
    global.setTimeout(function () {
      el.remove();
    }, 220);
  }

  function push(message, type) {
    var text = String(message == null ? "" : message).trim();
    if (!text) return;
    var tone = normaliseTone(type);
    var container = stack();

    announce(text, tone);
    if (!container) return;

    // Refresh in place when the same message is already on screen.
    var children = Array.prototype.slice.call(container.children);
    for (var i = 0; i < children.length; i++) {
      if (children[i].dataset.message === text) {
        children[i].dataset.tone = tone;
        startTimer(children[i], DURATION[tone]);
        return;
      }
    }

    // Cap the stack: drop the oldest before adding another.
    while (container.children.length >= MAX_VISIBLE) {
      dismiss(container.firstElementChild);
      if (container.children.length >= MAX_VISIBLE) container.firstElementChild.remove();
    }

    var el = document.createElement("div");
    el.dataset.message = text;
    el.dataset.tone = tone;
    el.tabIndex = 0;
    el.className =
      TONE[tone] +
      " pointer-events-auto max-w-[min(22rem,calc(100vw-2rem))] rounded-xl px-3.5 py-2 text-xs font-semibold shadow-lg transition-all duration-200";
    if (!reducedMotion()) el.className += " translate-y-2 opacity-0";
    el.textContent = text;

    el.addEventListener("mouseenter", function () {
      stopTimer(el);
    });
    el.addEventListener("focus", function () {
      stopTimer(el);
    });
    el.addEventListener("mouseleave", function () {
      startTimer(el);
    });
    el.addEventListener("blur", function () {
      startTimer(el);
    });
    el.addEventListener("keydown", function (event) {
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        dismiss(el);
      }
    });
    el.addEventListener("click", function () {
      dismiss(el);
    });

    container.appendChild(el);
    timers.set(el, { timer: null, remaining: DURATION[tone], startedAt: 0 });

    if (!reducedMotion()) {
      global.requestAnimationFrame(function () {
        el.classList.remove("translate-y-2", "opacity-0");
      });
    }

    startTimer(el, DURATION[tone]);
  }

  global.PlannerToast = { push: push, dismiss: dismiss };
})(window);
