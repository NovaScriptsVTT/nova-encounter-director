/** What every window of this module shares: safe redraws, focus that stays put, and small form pieces. */
import {el} from "./const.mjs";
import * as store from "./store.mjs";
export const icon = c => el("i", `fa-solid ${c}`);
export class Pane extends foundry.applications.api.ApplicationV2 {
  busy = 0; error = ""; good = "";
  /* a redraw between press and release would swallow the click, so it waits until the button is let go */
  #held = false; #late = false; #root = null; #timer = 0;
  _onRender(c, o) {
    super._onRender(c, o); if (this.#root === this.element) return; this.#root = this.element; this.#held = this.#late = false;
    this.element.addEventListener("pointerdown", () => { this.#held = true; const once = new AbortController(), free = () => { once.abort(); setTimeout(() => { this.#held = false; if (this.#late) { this.#late = false; this.render(); } }); }; for (const e of ["pointerup", "pointercancel", "blur"]) window.addEventListener(e, free, {capture: true, signal: once.signal}); }, true);
  }
  /** Runs after a redraw that data asked for. */
  after() {}
  refresh() { clearTimeout(this.#timer); this.#timer = setTimeout(() => { if (this.#held) { this.#late = true; return; } if (this.rendered) this.render(); this.after(); }, 40); }
  async run(fn, {keep = false} = {}) { this.error = ""; this.good = ""; if (!keep) this.ask = null; this.busy++; this.render(); try { const r = await fn(); if (typeof r === "string") this.good = r; } catch (e) { this.error = e.message; store.note("shown", e.message); } finally { this.busy--; this.refresh(); } }
  _replaceHTML(next, content) {
    const a = document.activeElement, k = content.contains(a) ? a.dataset?.k : null, sel = k && "selectionStart" in a ? [a.selectionStart, a.selectionEnd] : null, top = content.querySelector(".ned-body")?.scrollTop ?? 0, was = content.querySelector(".ned-body")?.className;
    content.replaceChildren(next); const b = content.querySelector(".ned-body"); if (b && b.className === was) b.scrollTop = top;
    if (k) { const n = content.querySelector(`[data-k="${CSS.escape(k)}"]`); n?.focus({preventScroll: true}); if (sel && n && sel[0] !== null) try { n.setSelectionRange(...sel); } catch { /* not a text field */ } }
  }
  button(to, label, fn, {key, cls = "", off = false, hint = "", ic} = {}) { const b = to.appendChild(el("button", cls)); if (ic) b.append(icon(ic)); if (label) b.append(el("span", "", label)); b.type = "button"; if (key) b.dataset.k = key; b.disabled = off; if (hint) { b.dataset.tooltip = hint; b.setAttribute("aria-label", label || hint); } b.addEventListener("click", fn); return b; }
  box(cls, text) { return el("p", `ned-box ${cls}`, text); }
  field(to, label, node, key, hint) { const l = to.appendChild(el("label", "ned-field")); l.append(el("span", "", label), node); node.dataset.k = key; if (hint) l.append(el("small", "", hint)); return node; }
  input(to, label, value, on, {key, type = "text", hint, ...x} = {}) { const i = Object.assign(document.createElement("input"), {type, ...x}); if (type === "checkbox") i.checked = !!value; else i.value = value; i.addEventListener(type === "range" ? "input" : "change", () => on(type === "checkbox" ? i.checked : type === "number" || type === "range" ? Number(i.value) : i.value)); return this.field(to, label, i, key, hint); }
  select(to, label, value, list, on, {key, hint} = {}) { const s = document.createElement("select"); for (const [v, n] of list) s.append(new Option(n, v, false, v === value)); s.addEventListener("change", () => on(s.value)); return this.field(to, label, s, key, hint); }
}
