"use strict";
var FormMindContent = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/content/content.ts
  var content_exports = {};
  function getLabel(input) {
    if (input.id) {
      const label = document.querySelector(`label[for="${input.id}"]`);
      if (label) return label.textContent?.trim() || "";
    }
    const closest = input.closest("label");
    if (closest) return closest.textContent?.replace(input.value, "").trim() || "";
    const parent = input.parentElement;
    if (parent) {
      const label = parent.querySelector("label");
      if (label) return label.textContent?.trim() || "";
      const span = parent.querySelector("span, p");
      if (span) return span.textContent?.trim() || "";
    }
    return input.placeholder || input.name || input.id || "";
  }
  function generateSelector(el) {
    if (el.id) return `#${CSS.escape(el.id)}`;
    if (el.getAttribute("name")) return `[name="${el.getAttribute("name")}"]`;
    const tag = el.tagName.toLowerCase();
    const classes = Array.from(el.classList).filter((c) => !c.match(/^(active|focus|hover|visible|hidden)$/)).slice(0, 2).map((c) => `.${CSS.escape(c)}`).join("");
    if (classes) return `${tag}${classes}`;
    return tag;
  }
  function detectFormType(fields, title, url) {
    const text = [title, url, ...fields.map((f) => f.label + f.name)].join(" ").toLowerCase();
    if (text.match(/job|career|position|resume|cv|apply|application|hire/)) return "job";
    if (text.match(/college|university|admission|enroll|student|school/)) return "college";
    if (text.match(/government|gov|permit|license|tax|federal|state/)) return "government";
    if (text.match(/sign.?up|register|create.?account|join/)) return "signup";
    if (text.match(/login|sign.?in|password/)) return "login";
    if (text.match(/checkout|payment|billing|order|shipping/)) return "checkout";
    if (text.match(/contact|message|inquiry|support|feedback/)) return "contact";
    if (text.match(/survey|questionnaire|poll|feedback/)) return "survey";
    return "general";
  }
  function scanForms() {
    const inputs = Array.from(
      document.querySelectorAll(
        'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]), select, textarea'
      )
    );
    if (inputs.length === 0) return null;
    const fields = inputs.filter((input) => {
      const rect = input.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    }).map((input) => ({
      name: input.name || input.id || "",
      label: getLabel(input),
      type: input.type || input.tagName.toLowerCase(),
      placeholder: input.placeholder || "",
      required: input.required || false,
      selector: generateSelector(input)
    })).slice(0, 30);
    if (fields.length === 0) return null;
    const formType = detectFormType(fields, document.title, window.location.href);
    return {
      url: window.location.href,
      title: document.title,
      fields,
      formType
    };
  }
  async function injectTooltip() {
    if (document.getElementById("formmind-tooltip-root")) return;
    document.addEventListener("focusin", handleFieldFocus);
    document.addEventListener("mouseover", handleFieldHover);
  }
  var tooltipEl = null;
  var hideTimeout = null;
  function createTooltip() {
    if (tooltipEl) return tooltipEl;
    tooltipEl = document.createElement("div");
    tooltipEl.id = "formmind-tooltip";
    tooltipEl.style.cssText = `
    position: fixed;
    z-index: 2147483647;
    background: #1e293b;
    color: #f8fafc;
    border-radius: 10px;
    padding: 10px 14px;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    font-size: 13px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.35), 0 0 0 1px rgba(99,102,241,0.4);
    min-width: 200px;
    max-width: 320px;
    display: none;
    pointer-events: auto;
    transition: opacity 0.15s ease;
  `;
    document.body.appendChild(tooltipEl);
    return tooltipEl;
  }
  function isContextValid() {
    try {
      return !!chrome.runtime?.id;
    } catch {
      return false;
    }
  }
  function cleanupListeners() {
    document.removeEventListener("focusin", handleFieldFocus);
    document.removeEventListener("mouseover", handleFieldHover);
    document.removeEventListener("click", handleDocClick);
    if (tooltipEl) {
      tooltipEl.remove();
      tooltipEl = null;
    }
  }
  async function getFieldAnswer(selector) {
    try {
      const result = await chrome.storage.local.get(["currentTabAnswers"]);
      const answers = result.currentTabAnswers || {};
      return answers[selector] || null;
    } catch {
      return null;
    }
  }
  async function showTooltipForField(field, selector) {
    const answer = await getFieldAnswer(selector);
    if (!answer) return;
    const tooltip = createTooltip();
    const rect = field.getBoundingClientRect();
    tooltip.innerHTML = `
    <div style="display:flex;align-items:center;gap:6px;margin-bottom:8px;">
      <span style="width:8px;height:8px;border-radius:50%;background:#6366f1;display:inline-block;"></span>
      <span style="color:#94a3b8;font-size:11px;font-weight:500;letter-spacing:0.05em;text-transform:uppercase;">FormMind</span>
    </div>
    <div style="color:#e2e8f0;font-size:13px;margin-bottom:10px;line-height:1.4;">${escapeHtml(answer)}</div>
    <div style="display:flex;gap:8px;">
      <button id="fm-fill-btn" style="
        flex:1;background:#6366f1;color:white;border:none;border-radius:6px;
        padding:6px 12px;font-size:12px;font-weight:500;cursor:pointer;
        transition:background 0.15s;
      ">Fill</button>
      <button id="fm-manual-btn" style="
        flex:1;background:transparent;color:#94a3b8;border:1px solid #334155;border-radius:6px;
        padding:6px 12px;font-size:12px;cursor:pointer;
        transition:all 0.15s;
      ">Type manually</button>
    </div>
  `;
    const top = rect.bottom + window.scrollY + 6;
    const left = rect.left + window.scrollX;
    tooltip.style.display = "block";
    tooltip.style.top = `${Math.min(top, window.innerHeight - 120)}px`;
    tooltip.style.left = `${Math.min(left, window.innerWidth - 340)}px`;
    document.getElementById("fm-fill-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      fillField(field, answer);
      tooltip.style.display = "none";
    });
    document.getElementById("fm-manual-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      field.focus();
      tooltip.style.display = "none";
    });
  }
  function fillField(field, value) {
    const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value"
    )?.set;
    if (nativeInputValueSetter) {
      nativeInputValueSetter.call(field, value);
    } else {
      field.value = value;
    }
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function escapeHtml(text) {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  var lastHoveredSelector = "";
  async function handleFieldHover(e) {
    if (!isContextValid()) {
      cleanupListeners();
      return;
    }
    const target = e.target;
    if (!target.matches("input, select, textarea")) return;
    const field = target;
    const selector = generateSelector(field);
    if (selector === lastHoveredSelector) return;
    lastHoveredSelector = selector;
    if (hideTimeout) clearTimeout(hideTimeout);
    await showTooltipForField(field, selector);
  }
  async function handleFieldFocus(e) {
    if (!isContextValid()) {
      cleanupListeners();
      return;
    }
    const target = e.target;
    if (!target.matches("input, select, textarea")) return;
    const field = target;
    const selector = generateSelector(field);
    await showTooltipForField(field, selector);
  }
  function handleDocClick(e) {
    const tooltip = document.getElementById("formmind-tooltip");
    if (tooltip && !tooltip.contains(e.target)) {
      tooltip.style.display = "none";
      lastHoveredSelector = "";
    }
  }
  document.addEventListener("click", handleDocClick);
  async function init() {
    await new Promise((resolve) => {
      if (document.readyState === "complete") resolve(void 0);
      else window.addEventListener("load", () => resolve(void 0));
    });
    const scanned = scanForms();
    if (!scanned) return;
    chrome.runtime.sendMessage({
      type: "PAGE_SCANNED",
      payload: scanned
    }).catch(() => {
    });
    const pageCtx = {
      url: scanned.url,
      title: scanned.title,
      formType: scanned.formType,
      fields: scanned.fields,
      scannedAt: Date.now()
    };
    try {
      await chrome.storage.local.set({ currentPageCtx: pageCtx });
    } catch {
      return;
    }
    await injectTooltip();
    const observer = new MutationObserver(() => {
      const newScanned = scanForms();
      if (newScanned && newScanned.fields.length > scanned.fields.length) {
        chrome.storage.local.set({ currentPageCtx: { ...pageCtx, fields: newScanned.fields } }).catch(() => {
        });
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }
  init().catch(() => {
  });
  return __toCommonJS(content_exports);
})();
//# sourceMappingURL=content.js.map
