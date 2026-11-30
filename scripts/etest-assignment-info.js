(() => {
  "use strict";
  if (window.top !== window) return;
  const key = "eeEtestAssignmentInfoEnabled";
  const selector = ".hwDetails .etest-results-testAssignations";
  const panelClass = "ee-etest-assignment-info";
  const responseEvent = "ee-etest-assignment-info-response";
  const onRoute = () => /^\/elearning(?:\/|$)/.test(location.pathname);
  let enabled = false;
  let observer;
  let deadline;
  let frame;
  let tooltipId = 0;
  let activeHelp;
  let helpCloseTimer;

  function closeHelp() {
    clearTimeout(helpCloseTimer);
    if (!activeHelp) return;
    const { tooltip } = activeHelp;
    activeHelp.pinned = false;
    activeHelp = undefined;
    if (tooltip.hidePopover) {
      if (tooltip.isConnected) tooltip.hidePopover();
    } else {
      tooltip.hidden = true;
    }
  }

  function positionHelp() {
    if (!activeHelp) return;
    const { button, tooltip } = activeHelp;
    const anchor = button.getBoundingClientRect();
    const { clientWidth, clientHeight } = document.documentElement;
    if (!button.isConnected || !anchor.width || anchor.bottom <= 0 || anchor.top >= clientHeight) {
      closeHelp();
      return;
    }
    const gap = 6;
    const labelEdge = button.parentElement.getBoundingClientRect().right;
    const spaceBeside = clientWidth - labelEdge - gap * 2;
    const beside = spaceBeside >= 144;
    tooltip.style.maxWidth = beside ? `min(36ch, ${spaceBeside}px)` : "";
    const { offsetWidth: width, offsetHeight: height } = tooltip;
    const left = beside ? labelEdge + gap : anchor.left;
    let top = anchor.top;
    if (!beside) top = anchor.bottom + height + gap * 2 <= clientHeight ? anchor.bottom + gap : anchor.top - height - gap;
    tooltip.style.left = `${Math.max(gap, Math.min(left, clientWidth - width - gap))}px`;
    tooltip.style.top = `${Math.max(gap, Math.min(top, clientHeight - height - gap))}px`;
  }

  function openHelp(help) {
    clearTimeout(helpCloseTimer);
    if (activeHelp === help) return;
    closeHelp();
    activeHelp = help;
    if (help.tooltip.showPopover) help.tooltip.showPopover();
    else help.tooltip.hidden = false;
    positionHelp();
  }

  function addHelp(term, label, explanation) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ee-etest-assignment-help";
    button.textContent = label;

    const tooltip = document.createElement("span");
    tooltip.className = "ee-etest-assignment-tooltip";
    tooltip.id = `ee-etest-assignment-tooltip-${++tooltipId}`;
    tooltip.setAttribute("role", "tooltip");
    tooltip.textContent = explanation;
    if (tooltip.showPopover) tooltip.setAttribute("popover", "manual");
    else tooltip.hidden = true;
    button.setAttribute("aria-describedby", tooltip.id);

    const help = { button, tooltip, pinned: false };
    const leave = () => {
      if (activeHelp === help && !help.pinned && !button.matches(":focus-visible")) {
        helpCloseTimer = setTimeout(closeHelp, 150);
      }
    };
    button.addEventListener("pointerenter", event => {
      if (event.pointerType === "mouse") openHelp(help);
    });
    button.addEventListener("pointerleave", leave);
    tooltip.addEventListener("pointerenter", () => clearTimeout(helpCloseTimer));
    tooltip.addEventListener("pointerleave", leave);
    button.addEventListener("focus", () => {
      if (button.matches(":focus-visible")) openHelp(help);
    });
    button.addEventListener("click", () => {
      if (activeHelp === help && help.pinned) closeHelp();
      else {
        openHelp(help);
        help.pinned = true;
      }
    });
    button.addEventListener("blur", () => { if (activeHelp === help) closeHelp(); });
    term.append(button, tooltip);
  }

  function render() {
    frame = undefined;
    const mounts = new Set(enabled && document.body && onRoute() ? document.querySelectorAll(selector) : []);
    document.querySelectorAll("." + panelClass).forEach(panel => {
      if (!mounts.has(panel.nextElementSibling)) panel.remove();
    });
    const t = EE.getMessage;
    const status = value => t(value === "yes" ? "etestAssignmentYes" : value === "no" ? "etestAssignmentNo" : "etestAssignmentUnknown");
    const staged = values => {
      const [submitted, graded] = Array.isArray(values) ? values : [];
      const phases = [];
      for (const [value, phase] of [[submitted, "Submitted"], [graded, "Graded"]]) {
        if (value === "yes" || value === "no") {
          phases.push([t(`etestAssignment${phase}`), value === "yes" ? "✓" : "✕", status(value)]);
        }
      }
      return phases.length ? phases : status(null);
    };
    for (const mount of mounts) {
      let info;
      const receive = event => {
        try { info = JSON.parse(event.detail); } catch (_) { /* Unsupported payload. */ }
      };
      mount.addEventListener(responseEvent, receive);
      mount.dispatchEvent(new Event("ee-etest-assignment-info-request"));
      mount.removeEventListener(responseEvent, receive);
      let panel = mount.previousElementSibling;
      if (!panel?.classList.contains(panelClass)) panel = null;
      if (!info || !mount.parentElement.getClientRects().length) {
        panel?.remove();
        continue;
      }
      const title = t("etestAssignmentInfo");
      const rows = [
        [t("etestAssignmentQuestions"), Number.isSafeInteger(info.questions) && info.questions >= 0
          ? new Intl.NumberFormat(EE.getUILanguage()).format(info.questions) : status(null)],
        [t("etestAssignmentSecured"), status(info.secured), t("etestAssignmentSecuredHelp")],
        [t("etestAssignmentOwnAnswers"), status(info.ownAnswers), t("etestAssignmentOwnAnswersHelp")],
        [t("etestAssignmentCorrectAnswers"), staged(info.correctAnswers), t("etestAssignmentCorrectAnswersHelp")],
        [t("etestAssignmentResults"), staged(info.results), t("etestAssignmentResultsHelp")],
      ];
      const signature = JSON.stringify([title, rows]);
      if (panel?.dataset.eeSignature === signature) continue;
      if (!panel) {
        panel = document.createElement("section");
        panel.className = panelClass;
        mount.before(panel);
      }
      panel.dataset.eeSignature = signature;
      panel.setAttribute("aria-label", title);
      const heading = document.createElement("strong");
      heading.textContent = title;
      const list = document.createElement("dl");
      for (const [label, value, explanation] of rows) {
        const row = document.createElement("div");
        const term = document.createElement("dt");
        const detail = document.createElement("dd");
        if (explanation) addHelp(term, label, explanation);
        else term.textContent = label;
        if (Array.isArray(value)) {
          detail.className = "ee-etest-assignment-phases";
          for (const [phase, symbol, accessibleStatus] of value) {
            const item = document.createElement("span");
            const icon = document.createElement("span");
            icon.setAttribute("role", "img");
            icon.setAttribute("aria-label", accessibleStatus);
            icon.textContent = symbol;
            item.append(`${phase} `, icon);
            detail.append(item);
          }
        } else {
          detail.textContent = value;
        }
        row.append(term, detail);
        list.append(row);
      }
      panel.replaceChildren(heading, list);
    }
    if (activeHelp && !activeHelp.button.isConnected) closeHelp();
  }

  function schedule() {
    if (frame === undefined) frame = requestAnimationFrame(render);
  }

  function stopWatching() {
    observer?.disconnect();
    observer = undefined;
    clearTimeout(deadline);
  }

  function watch() {
    schedule();
    clearTimeout(deadline);
    if (!enabled || !document.body || !onRoute()) {
      stopWatching();
      return;
    }
    if (!observer) {
      observer = new MutationObserver(schedule);
      observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "hidden"] });
    }
    deadline = setTimeout(stopWatching, 15000);
  }

  document.addEventListener("DOMContentLoaded", watch, { once: true });
  document.addEventListener("click", () => { if (enabled) watch(); }, true);
  document.addEventListener("pointerdown", event => {
    if (activeHelp && !activeHelp.button.contains(event.target) && !activeHelp.tooltip.contains(event.target)) closeHelp();
  }, true);
  document.addEventListener("keydown", event => {
    if (!enabled) return;
    if (event.key === "Enter" || event.key === " ") watch();
    if (event.key === "Escape") closeHelp();
  }, true);
  window.addEventListener("scroll", positionHelp, true);
  window.addEventListener("resize", positionHelp);
  window.addEventListener("popstate", watch);
  window.addEventListener("pageshow", watch);
  window.addEventListener("pagehide", () => {
    closeHelp();
    stopWatching();
  });
  EE.i18n?.subscribe(schedule);
  let changed = false;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes[key]) return;
    changed = true;
    enabled = changes[key].newValue === true;
    watch();
  });
  chrome.storage.local.get({ [key]: false }, result => {
    if (changed || chrome.runtime.lastError) return;
    enabled = result[key] === true;
    watch();
  });
})();
