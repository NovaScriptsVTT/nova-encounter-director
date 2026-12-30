/** The GM's window: Library, Prepare and Run. Players never load this file. */
import {ID, VERSION, file, t, el} from "./const.mjs";
import * as E from "./engine.mjs";
import * as D from "./director.mjs";
import * as registry from "./registry.mjs";
import * as store from "./store.mjs";
import * as overlay from "./overlay.mjs";
import * as demo from "./demo.mjs";
import {sound} from "./cues.mjs";
import {Pane, icon} from "./pane.mjs";
import {center, bounds} from "./geo.mjs";

/** What other modules add to this window. Each is a function that returns [{label, icon, run, hint}]. */
export const extras = {library: [], recipe: [], instance: [], draft: [], note: []};
const collect = (k, ...a) => extras[k].flatMap(f => { try { return f(...a) ?? []; } catch (e) { store.note("extra", e.message); return []; } });
export const pictureOf = (r, source) => r.id.startsWith("own-") && !r.look?.picture ? file("data/pictures/custom.webp") : `${source?.pictures ?? file("data/pictures")}/${r.look?.picture ?? r.id}.webp`;

export class DirectorPanel extends Pane {
  static DEFAULT_OPTIONS = {id: `${ID}-panel`, classes: ["ned"], position: {width: 400, height: 640, left: 110, top: 60}, window: {title: "NED.title", icon: "fa-solid fa-clapperboard", minimizable: true, resizable: true}};
  static #one = null;
  static get instance() { return this.#one ??= new DirectorPanel(); }
  static toggle() { const p = this.instance; return p.rendered && !p.minimized ? p.close() : p.open(); }
  tab = "library"; find = ""; cat = "all"; draft = null; previewing = false; sim = null; pick = null; ask = null; diag = false; away = false; more = false;
  open(tab) { if (tab) this.tab = tab; else if (!this.rendered && store.items(canvas.scene?.id).some(i => i.st !== "draft")) this.tab = "run"; this.maximize?.(); return this.render({force: true}); }

  after() { this.sketch(); }
  _onClose(o) { super._onClose(o); overlay.stop(); this.endPreview(); overlay.clear("hit"); }

  async _renderHTML() {
    const root = el("div", "ned-root"), tabs = root.appendChild(el("nav", "ned-tabs")); tabs.setAttribute("role", "tablist");
    for (const [k, i] of [["library", "fa-book-open"], ["prepare", "fa-pen-ruler"], ["run", "fa-play"]]) { const b = this.button(tabs, "", () => { this.tab = k; this.error = this.good = ""; this.ask = null; this.render(); this.sketch(); }, {key: `tab-${k}`, cls: this.tab === k ? "ned-on" : ""}); b.append(icon(i), el("span", "", t(`Tab.${k}`))); b.setAttribute("role", "tab"); b.setAttribute("aria-selected", this.tab === k); if (k === "run") { const n = store.items(canvas.scene?.id).filter(x => E.status && x.st !== "draft" && this.tone(x) === "warn").length; if (n) b.append(el("b", "ned-count", n)); } b.addEventListener("keydown", e => { const l = [...tabs.children], j = l.indexOf(b) + (e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0); if (l[j] && l[j] !== b) { l[j].click(); setTimeout(() => this.element.querySelector(`[data-k="${l[j].dataset.k}"]`)?.focus(), 60); } }); }
    if (!D.leads()) root.append(this.box("ned-note", t(game.users.activeGM ? "Error.otherGM" : "Error.noGM", {name: game.users.activeGM?.name ?? ""})));
    if (store.isFull()) root.append(this.box("ned-bad", t("Error.full")));
    if (this.error) root.append(Object.assign(this.box("ned-bad", this.error), {role: "alert"})); if (this.good) root.append(Object.assign(this.box("ned-good", this.good), {role: "status"}));
    const body = root.appendChild(el("div", `ned-body ned-${this.tab}`)); this[this.tab](body); return root;
  }
  /* ---------- small pieces ---------- */
  acts(to, list) { for (const a of list) this.button(to, a.label, () => a.quiet ? a.run(this) : this.run(() => a.run(this)), {key: `x-${a.key ?? a.label}`, ic: a.icon, hint: a.hint, off: a.off}); }
  tone(i) { const r = registry.get(i.recipe); return r && D.awake(i) ? E.status(r, i).tone : "idle"; }

  /* ---------- library ---------- */
  library(body) {
    const all = registry.all(), cats = [...new Set(all.map(x => x.r.cat))].sort(), top = body.appendChild(el("div", "ned-row"));
    const s = this.input(top, t("Lib.search"), this.find, () => {}, {key: "find", type: "search", placeholder: t("Lib.search")}); s.addEventListener("input", () => { this.find = s.value; this.refresh(); });
    this.select(top, t("Lib.show"), this.cat, [["all", t("Lib.all")], ["fav", t("Lib.fav")], ["recent", t("Lib.recent")], ...cats.map(c => [`c:${c}`, c])], v => { this.cat = v; this.render(); }, {key: "cat"});
    const q = this.find.trim().toLowerCase(), hit = all.filter(({r}) => (this.cat === "all" || this.cat === "fav" && store.liked().includes(r.id) || this.cat === "recent" && store.recent().includes(r.id) || this.cat === `c:${r.cat}`) && (!q || `${r.id} ${r.name} ${r.pitch} ${r.cat}`.toLowerCase().includes(q)));
    if (this.cat === "recent") hit.sort((a, b) => store.recent().indexOf(a.r.id) - store.recent().indexOf(b.r.id));
    body.append(el("p", "ned-small", t("Lib.count", {n: hit.length, all: all.length}))); const list = body.appendChild(el("div", "ned-cards"));
    for (const {r, source} of hit) {
      const c = list.appendChild(el("article", "ned-card")), img = c.appendChild(el("img")); img.src = pictureOf(r, source); img.alt = ""; img.loading = "lazy"; img.addEventListener("error", () => { if (!img.dataset.b) { img.dataset.b = 1; img.src = file("data/pictures/custom.webp"); } });
      const m = c.appendChild(el("div", "ned-grow")), h = m.appendChild(el("h4", "", r.name)); h.append(el("span", "ned-cat", r.cat)); m.append(el("p", "", r.pitch)); const row = m.appendChild(el("div", "ned-row"));
      this.button(row, t("Lib.use"), () => this.use(r.id), {key: `use-${r.id}`, cls: "ned-main", off: !canvas.scene || !D.leads()}); const f = store.liked().includes(r.id); this.button(row, "", () => { store.like(r.id); this.render(); }, {key: `fav-${r.id}`, ic: f ? "fa-star ned-lit" : "fa-star", hint: t(f ? "Lib.unlike" : "Lib.like")});
      this.acts(row, collect("recipe", r, source));
    }
    if (!hit.length) list.append(this.box("", t("Lib.none")));
    const more = collect("library"); if (more.length) { const row = body.appendChild(el("div", "ned-row ned-line")); this.acts(row, more); }
    if (demo.list().length) { const s2 = body.appendChild(el("section", "ned-line")); s2.append(el("h4", "", t("Demo.head"))); for (const d of demo.list()) this.demo(s2, d); }
    const foot = body.appendChild(el("details", "ned-line")); foot.open = this.diag; foot.addEventListener("toggle", () => { this.diag = foot.open; }); foot.append(el("summary", "", t("Diag.head"))); this.diagnostics(foot);
  }
  demo(to, d) {
    const have = demo.copies(d.id), p = to.appendChild(el("div", "ned-demo")); p.append(el("strong", "", d.name), el("p", "", d.pitch)); const row = p.appendChild(el("div", "ned-row"));
    if (have.length) this.button(row, t("Demo.open"), () => this.run(async () => { await have.at(-1).view(); this.tab = "run"; }), {key: `do-${d.id}`, cls: "ned-main"});
    this.button(row, t(have.length ? "Demo.copy" : "Demo.create"), () => this.run(async () => { const s = await demo.create(d.id); await s.view(); this.tab = "run"; return t("Demo.made", {name: s.name}); }), {key: `dc-${d.id}`, cls: have.length ? "" : "ned-main", off: !D.leads() || this.busy > 0});
  }
  diagnostics(to) {
    const its = store.items(), lines = [`Encounter Director ${VERSION} · Foundry ${game.version} · ${game.system.id} ${game.system.version}`, `${t("Diag.gm")}: ${D.leads() ? t("Diag.you") : game.users.activeGM ? t("Diag.other") : t("Diag.none")}`, `${t("Diag.count")}: ${its.length} (${its.filter(i => i.st !== "draft").length} ${t("Diag.live")})`, `${t("Diag.presets")}: ${registry.all().length}`, ...store.notes().slice(-15).map(n => `${n.at} ${n.what} ${n.x}`)];
    to.append(el("pre", "ned-log", lines.join("\n"))); const row = to.appendChild(el("div", "ned-row"));
    this.button(row, t("Diag.copy"), () => game.clipboard.copyPlainText(lines.join("\n")), {key: "d-copy"}); this.button(row, t("Diag.backup"), () => foundry.utils.saveDataToFile(JSON.stringify(store.backup(), null, 1), "application/json", `encounter-director-${game.world.id}.json`), {key: "d-save", hint: t("Diag.backupHint")});
    this.button(row, t("Diag.restore"), () => this.run(async () => { const f = await pickFile(); if (!f) return; store.restore(JSON.parse(await f.text())); if (canvas.scene) await D.reconcile(canvas.scene); return t("Diag.restored"); }), {key: "d-load"});
  }

  /* ---------- prepare ---------- */
  use(id, x = {}) { const r = registry.get(id); this.endPreview(); this.draft = E.create(r, {id: foundry.utils.randomID(), scene: canvas.scene.id, seed: Math.floor(Math.random() * 2 ** 31), cfg: {audience: canvas.scene.tokenVision ? "review" : "players"}, ...x}); this.turn = {size: 1, angle: 0}; this.raw = null; this.began = performance.now(); store.used(id); this.tab = "prepare"; this.error = this.good = ""; this.render({force: true}); this.sketch(); this.guided(); }
  edit(inst) { this.endPreview(); this.draft = foundry.utils.deepClone(inst); this.turn = {size: 1, angle: 0}; this.raw = null; this.tab = "prepare"; this.render(); this.sketch(); }
  /** Goes through the places that must be marked, one after the other. Escape stops it at any time. */
  async guided() { const d = this.draft, r = registry.get(d?.recipe); for (const s of r?.slots ?? []) while (this.draft === d && E.missing(r, d).some(m => m.key === s.key)) if (!await this.mark(s, s.kind === "path" ? "path" : s.kind.startsWith("point") ? "point" : "rect")) return; }
  async mark(s, mode) {
    const d = this.draft, scene = canvas.scene; if (!d || d.scene !== scene?.id) { ui.notifications.warn(t("Prep.wrongScene")); return false; }
    const many = s.kind === "zones" || s.kind === "points", n = many ? (d.bind[s.key] ?? []).length + 1 : 0; this.minimizeSoft();
    const p = await overlay.draw(mode, `${s.label}${many ? ` ${n}` : ""}`); if (!p || this.draft !== d) { this.refresh(); return false; }
    const lv = scene.levels?.size > 1 && canvas.level ? {levels: [canvas.level.id]} : {};
    this.put(s, mode === "point" ? s.kind === "door" ? this.nearest(p) : {x: p[0], y: p[1]} : mode === "path" ? {path: p} : {polys: [p], ...lv}); return true;
  }
  minimizeSoft() { /* the window stays open: the map is visible next to it */ }
  nearest([x, y]) { let best = null; for (const w of canvas.scene.walls) if (w.door) { const [a, b, c, e] = w.c, l = (c - a) ** 2 + (e - b) ** 2, k = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (e - b)) / (l || 1))), q = Math.hypot(x - a - k * (c - a), y - b - k * (e - b)); if (!best || q < best.q) best = {q, id: w.id}; } if (!best || best.q > canvas.grid.size * 1.5) { ui.notifications.warn(t("Prep.noDoor")); return null; } return {wall: best.id}; }
  put(s, v) { if (!v) return; const d = this.draft, many = s.kind === "zones" || s.kind === "points"; if (many) { const l = [...(d.bind[s.key] ?? [])]; if (l.length >= (s.max ?? E.LIMIT.zones)) { ui.notifications.warn(t("Prep.enough")); return; } l.push(v); d.bind[s.key] = l; } else d.bind[s.key] = v; this.raw = null; this.turn = {size: 1, angle: 0}; this.fresh(); }
  fresh() { if (this.previewing) this.preview(); this.sketch(); this.refresh(); }
  /** Size and turn work on all marks together, around their middle. */
  shape(k, v) {
    const d = this.draft; this.raw ??= foundry.utils.deepClone(d.bind); this.turn[k] = v; const ps = Object.values(this.raw).flat().filter(Boolean).flatMap(b => b.polys ?? (b.path ? [b.path] : "x" in b ? [[b.x, b.y, b.x, b.y]] : [])); if (!ps.length) return; const c = center(ps), a = this.turn.angle * Math.PI / 180, f = this.turn.size, X = (x, y) => [c.x + ((x - c.x) * Math.cos(a) - (y - c.y) * Math.sin(a)) * f, c.y + ((x - c.x) * Math.sin(a) + (y - c.y) * Math.cos(a)) * f].map(q => Math.round(q * 10) / 10), P = p => { const o = []; for (let i = 0; i < p.length; i += 2) o.push(...X(p[i], p[i + 1])); return o; };
    const M = b => Array.isArray(b) ? b.map(M) : !b ? b : b.polys ? {...b, polys: b.polys.map(P)} : b.path ? {path: P(b.path)} : "x" in b ? {x: X(b.x, b.y)[0], y: X(b.x, b.y)[1]} : b; d.bind = Object.fromEntries(Object.entries(this.raw).map(([q, b]) => [q, M(b)])); this.fresh();
  }
  prepare(body) {
    const d = this.draft, r = registry.get(d?.recipe);
    if (!d || !r) { body.append(this.box("", t("Prep.empty"))); this.button(body, t("Prep.choose"), () => { this.tab = "library"; this.render(); }, {key: "p-lib", cls: "ned-main"}); this.drafts(body); return; }
    if (this.sim) return this.simulate(body, r);
    const miss = E.missing(r, d), steps = body.appendChild(el("ol", "ned-steps")); [["choose", true], ["mark", !miss.length], ["preview", !miss.length && this.previewing], ["arm", false]].forEach(([k, on]) => steps.append(el("li", on ? "ned-done" : "", t(`Step.${k}`))));
    body.append(el("h3", "", r.name)); if (d.scene !== canvas.scene?.id) body.append(this.box("ned-bad", t("Prep.wrongScene")));
    for (const x of collect("note", d, r)) { const p = body.appendChild(el("div", "ned-box ned-note")); p.append(el("span", "", x.text)); this.acts(p, x.acts ?? []); }
    if (canvas.scene?.grid.isHexagonal) body.append(this.box("ned-note", t("Prep.hex")));
    const marks = body.appendChild(el("section", "ned-slots")); for (const s of r.slots) this.slot(marks, s, d, miss.find(m => m.key === s.key));
    const go = body.appendChild(el("div", "ned-row ned-big"));
    this.button(go, t(this.previewing ? "Prep.previewOff" : "Prep.preview"), () => this.previewing ? (this.endPreview(), this.render(), this.sketch()) : this.preview().then(() => this.render()), {key: "p-prev", ic: "fa-eye", off: miss.length > 0});
    this.button(go, t("Prep.arm"), () => this.arm(), {key: "p-arm", cls: "ned-main", ic: "fa-bolt", off: miss.length > 0 || !D.leads() || this.busy > 0 || d.scene !== canvas.scene?.id});
    if (miss.length) body.append(el("p", "ned-small", t("Prep.missing", {list: miss.map(m => m.label).join(", ")})));
    if (this.previewing) this.report(body, r, d);
    const f = body.appendChild(el("section", "ned-form")); this.select(f, t("Prep.audience"), d.cfg.audience, [["players", t("Prep.aud.players")], ["review", t("Prep.aud.review")]], v => { d.cfg.audience = v; this.refresh(); }, {key: "p-aud", hint: t(canvas.scene?.tokenVision ? "Prep.audFog" : "Prep.audHint")});
    this.input(f, t("Prep.name"), d.name, v => { d.name = v.slice(0, 80) || r.name; this.refresh(); }, {key: "p-name", maxLength: 80}); if (r.warning) this.input(f, t("Prep.warning"), d.cfg.warning, v => { d.cfg.warning = v.slice(0, 300); this.refresh(); }, {key: "p-warn", maxLength: 300});
    this.select(f, t("Prep.filter"), d.cfg.filter, ["party", "friends", "foes", "all", "chosen"].map(k => [k, t(`Prep.fil.${k}`)]), v => { d.cfg.filter = v; if (v === "chosen") d.cfg.tokens = canvas.tokens.controlled.map(q => q.id); if (v === "all") d.cfg.audience = "review"; this.fresh(); }, {key: "p-fil", hint: d.cfg.filter === "chosen" ? t("Prep.chosen", {n: d.cfg.tokens?.length ?? 0}) : ""});
    for (const o of r.opts ?? []) o.type === "number" ? this.input(f, o.label, d.opt[o.key], v => { d.opt[o.key] = Number.isFinite(v) ? Math.max(o.min ?? -1e4, Math.min(o.max ?? 1e4, v)) : o.def; this.fresh(); }, {key: `o-${o.key}`, type: "number", min: o.min, max: o.max, step: "any", hint: o.hint}) : o.type === "choice" ? this.select(f, o.label, d.opt[o.key], o.choices.map(c => [c, c]), v => { d.opt[o.key] = v; this.fresh(); }, {key: `o-${o.key}`, hint: o.hint}) : o.type === "yes" ? this.input(f, o.label, d.opt[o.key], v => { d.opt[o.key] = v; this.fresh(); }, {key: `o-${o.key}`, type: "checkbox", hint: o.hint}) : this.input(f, o.label, d.opt[o.key], v => { d.opt[o.key] = v.slice(0, 500); }, {key: `o-${o.key}`, hint: o.hint, maxLength: 500});
    const m = body.appendChild(el("details", "ned-line")); m.open = this.more; m.addEventListener("toggle", () => { this.more = m.open; }); m.append(el("summary", "", t("Prep.more"))); const g = m.appendChild(el("div", "ned-form"));
    const slide = (label, v, lo, hi, st, on, key) => { const i = this.input(g, `${label}`, v, x => { on(x); i.nextElementSibling && (i.nextElementSibling.textContent = x); }, {key, type: "range", min: lo, max: hi, step: st, hint: String(v)}); };
    slide(t("Prep.size"), this.turn.size, .25, 3, .05, v => this.shape("size", v), "p-size"); slide(t("Prep.angle"), this.turn.angle, -180, 180, 1, v => this.shape("angle", v), "p-angle"); slide(t("Prep.alpha"), d.cfg.alpha, .2, 1, .05, v => { d.cfg.alpha = v; this.fresh(); }, "p-alpha"); slide(t("Prep.contrast"), d.cfg.contrast, .5, 3, .25, v => { d.cfg.contrast = v; this.fresh(); }, "p-con"); slide(t("Prep.volume"), d.cfg.vol, 0, 1, .05, v => { d.cfg.vol = v; }, "p-vol");
    const z = Object.values(d.bind).flat().filter(b => b?.polys), hgt = k => z[0]?.[k] ?? ""; for (const k of ["bottom", "top"]) this.input(g, t(`Prep.${k}`), hgt(k), v => { const n = v === "" || !Number.isFinite(Number(v)) ? null : Number(v); for (const q of Object.values(d.bind).flat()) if (q?.polys) { if (n === null) delete q[k]; else q[k] = n; } this.fresh(); }, {key: `p-${k}`, hint: t(`Prep.${k}Hint`)});
    this.input(g, t("Prep.again"), d.cfg.again, v => { d.cfg.again = v; }, {key: "p-again", type: "checkbox", hint: t("Prep.againHint")}); this.input(g, t("Prep.rounds"), d.cfg.rounds, v => { d.cfg.rounds = v; }, {key: "p-rounds", type: "checkbox", hint: t("Prep.roundsHint")});
    const end = body.appendChild(el("div", "ned-row ned-line")); this.acts(end, collect("draft", d, r)); this.button(end, t("Prep.save"), () => this.run(async () => { await D.save(d); this.draft = null; this.endPreview(); this.tab = "run"; return t("Prep.saved"); }), {key: "p-save", off: !D.leads()}); this.button(end, t("Prep.discard"), () => { this.draft = null; this.endPreview(); this.sketch(); this.render(); }, {key: "p-drop"}); body.append(el("p", "ned-small", t("Prep.visual")));
  }
  slot(to, s, d, miss) {
    const v = d.bind[s.key], many = s.kind === "zones" || s.kind === "points", n = many ? v?.length ?? 0 : v ? 1 : 0, p = to.appendChild(el("div", `ned-slot${miss ? " ned-need" : n ? " ned-has" : ""}`)), h = p.appendChild(el("div", "ned-slothead"));
    h.append(icon(n && !miss ? "fa-check" : miss ? "fa-circle-exclamation" : "fa-circle"), el("strong", "", s.label), el("span", "ned-small", many ? t("Prep.of", {n, max: s.max ?? "∞"}) : s.optional && !n ? t("Prep.optional") : "")); if (s.hint) p.append(el("p", "ned-small", s.hint)); const row = p.appendChild(el("div", "ned-row"));
    const b = (k, ic, fn) => this.button(row, t(`Prep.${k}`), fn, {key: `m-${s.key}-${k}`, ic});
    if (s.kind.startsWith("zone")) { b("box", "fa-vector-square", () => this.mark(s, "rect")); b("poly", "fa-draw-polygon", () => this.mark(s, "poly")); const rs = canvas.scene?.regions.contents ?? []; if (rs.length) { const q = el("select"); q.append(new Option(t("Prep.region"), "")); rs.forEach(x => q.append(new Option(x.name, x.id))); q.dataset.k = `m-${s.key}-region`; q.setAttribute("aria-label", t("Prep.region")); q.addEventListener("change", () => { const x = canvas.scene.regions.get(q.value); if (x) this.put(s, fromRegion(x)); }); row.append(q); } }
    else if (s.kind === "path") b("path", "fa-route", () => this.mark(s, "path")); else b(s.kind === "door" ? "door" : "spot", s.kind === "door" ? "fa-door-open" : "fa-location-dot", () => this.mark(s, "point"));
    if (n) this.button(row, "", () => { if (many) d.bind[s.key] = v.slice(0, -1); else delete d.bind[s.key]; this.raw = null; this.fresh(); }, {key: `m-${s.key}-del`, ic: "fa-delete-left", hint: t(many ? "Prep.dropLast" : "Prep.drop")});
  }
  /** Draws the loudest moment of the preset on the GM's own screen. Nothing is saved or sent. */
  async preview() { const d = this.draft, r = registry.get(d.recipe); this.previewing = true; const s = sample(r, d, D.context(d)); await overlay.paint("preview", E.present(r, s, D.context(d)).filter(i => !i.gm), {note: t("Prep.only"), art: d.art}); }
  endPreview() { this.previewing = false; this.sim = null; overlay.clear("preview"); }
  report(to, r, d) {
    const p = to.appendChild(el("section", "ned-report")), c = D.context(d), s = sample(r, d, c), hit = E.affected(r, s, c); p.append(el("h4", "", t("Prep.report")), el("p", "", t("Prep.nothing")));
    const line = r.warning ? d.cfg.warning : ""; if (line) p.append(el("p", "ned-quote", `“${line}”`)); p.append(el("p", "", hit.length ? t("Prep.inside", {n: hit.length, names: hit.map(x => x.name).join(", ")}) : t("Prep.insideNone")));
    const w = D.plan({...s, id: d.id, scene: d.scene, shown: false}); for (const x of w.trouble) p.append(this.box("ned-bad", x.text)); const doors = Object.entries(d.bind).filter(([, b]) => b?.wall).length + (r.slots.some(q => q.key === "barrier" && d.bind.barrier) ? 1 : 0) + (d.links?.length ?? 0); p.append(el("p", "", doors ? t("Prep.solid", {n: doors}) : t("Prep.soft")));
    const row = p.appendChild(el("div", "ned-row")), snd = r.states[r.look?.show]?.on ? null : null; this.button(row, t("Prep.listen"), () => sound(firstSound(r), d.cfg.vol), {key: "p-listen", ic: "fa-volume-high"}); this.button(row, t("Prep.simulate"), () => { try { this.sim = {inst: E.arm(r, foundry.utils.deepClone(d), D.context(d))}; this.simPaint(); } catch (e) { this.error = e.message; } this.render(); }, {key: "p-sim", ic: "fa-flask", hint: t("Prep.simHint")});
  }
  async arm() { const d = this.draft; await this.run(async () => { const ctx = D.context(d); E.missing(registry.get(d.recipe), d).length && 0; await D.save(d); await D.arm(d.id); this.armedIn = this.began ? Math.round((performance.now() - this.began) / 100) / 10 : null; this.draft = null; this.endPreview(); this.pick = d.id; this.tab = "run"; return t("Prep.armed", {name: d.name}); }); this.sketch(); }
  drafts(to) { const l = store.items(canvas.scene?.id).filter(i => i.st === "draft"); if (!l.length) return; to.append(el("h4", "ned-line", t("Prep.drafts"))); for (const i of l) this.button(to, i.name, () => this.edit(i), {key: `e-${i.id}`, ic: "fa-pen"}); }

  /* ---------- simulation: the same rules on a copy, painted only here ---------- */
  simPaint() { const {inst} = this.sim, r = registry.get(inst.recipe); overlay.paint("preview", E.present(r, inst, D.context(inst)), {note: t("Sim.tag"), art: inst.art}); }
  simulate(body, r) {
    const {inst} = this.sim, c = D.context(inst), st = E.status(r, inst, c), step = fn => { try { this.error = ""; this.sim = {inst: fn()}; if (this.sim.inst.cue?.snd) sound(this.sim.inst.cue.snd, inst.cfg.vol * .7); this.simPaint(); } catch (e) { this.error = e.message; } this.render(); };
    body.append(this.box("ned-sim", t("Sim.head")), el("h3", "", r.name)); this.stateLine(body, st, inst); if (inst.said) body.append(el("p", "ned-quote", `“${inst.said}”`));
    const walk = E.ears(r, inst, c); if (walk.length) { const row = body.appendChild(el("div", "ned-row")); for (const type of ["enter", "exit"]) { const l = (r.states[inst.st].on ?? []).filter(q => q.on === type); if (l.length) for (const e of walk.filter(w => l.some(q => JSON.stringify(q.in) === w.key)).slice(0, 8)) this.button(row, t(`Sim.${type}`, {place: `${r.slots.find(s => s.key === e.slot)?.label ?? ""}${Array.isArray(inst.bind[e.slot]) ? ` ${e.i + 1}` : ""}`}), () => step(() => E.fire(r, inst, {type, key: e.key, i: e.i, token: {id: "sim", name: t("Sim.walker")}}, c) ?? inst), {key: `s-${type}-${e.key}-${e.i}`, ic: "fa-shoe-prints"}); } }
    this.buttons(body, r, inst, c, (o) => step(() => E.choose(r, inst, o.id, o.i, c)), "s"); const row = body.appendChild(el("div", "ned-row ned-line")); this.button(row, t("Run.undo"), () => step(() => E.undo(inst)), {key: "s-undo", ic: "fa-rotate-left", off: inst.hist.length < 2}); this.button(row, t("Sim.end"), () => { this.endPreview(); this.render(); this.sketch(); }, {key: "s-end", cls: "ned-main"});
  }

  /* ---------- run ---------- */
  stateLine(to, st, inst) { const p = to.appendChild(el("p", `ned-state ned-t-${inst.paused ? "paused" : st.tone}`)); p.append(icon({idle: "fa-eye", warn: "fa-triangle-exclamation", done: "fa-flag-checkered", safe: "fa-shield-halved"}[st.tone]), el("strong", "", st.label)); if (inst.paused) p.append(el("em", "", t("Run.paused"))); if (st.note) to.append(el("p", "ned-small", st.note)); if (st.prompt) to.append(el("p", "ned-prompt", st.prompt)); if (st.read?.length) { const dl = to.appendChild(el("dl", "ned-read")); for (const q of st.read) dl.append(el("dt", "", q.label), el("dd", "", q.value)); } }
  /** Buttons for every open choice. Choices with many places get one line with a list. */
  buttons(to, r, inst, c, fn, pre) {
    const open = E.choices(r, inst, c), groups = new Map(); for (const o of open) groups.set(o.id, [...(groups.get(o.id) ?? []), o]); const wrap = to.appendChild(el("div", "ned-choices"));
    for (const [id, l] of groups) { const def = r.states[inst.st].choices.find(q => q.id === id);
      if (l.length > 4) { const row = wrap.appendChild(el("div", "ned-row")), s = el("select"); l.forEach(o => s.append(new Option(o.label, o.i))); s.dataset.k = `${pre}-${id}-pick`; s.value = this[`#${pre}${id}`] ?? s.options[0].value; if (s.selectedIndex < 0) s.selectedIndex = 0; s.setAttribute("aria-label", l[0].label); s.addEventListener("change", () => { this[`#${pre}${id}`] = s.value; }); row.append(s); this.button(row, t("Run.go"), () => fn(l.find(o => String(o.i) === s.value)), {key: `${pre}-${id}`, cls: def.main ? "ned-main" : "", off: this.busy > 0, hint: l[0].hint}); continue; }
      for (const o of l) { const b = this.button(wrap, o.label, () => fn(o), {key: `${pre}-${id}${o.i === null ? "" : `-${o.i}`}`, cls: `ned-choice${o.main ? " ned-main" : ""}${o.beat && inst.due ? " ned-due" : ""}`, off: this.busy > 0 || pre === "r" && (!D.leads() || inst.paused)}); if (o.hint) b.append(el("small", "", o.hint)); if (o.hit.length && pre === "r") b.append(el("small", "ned-hit", t("Run.hit", {n: o.hit.length}))); } }
  }
  run_(body) { /* kept apart from run(), which executes things */
    const scene = canvas.scene; if (!scene) return body.append(this.box("", t("Run.noScene"))); const its = store.items(scene.id), live = its.filter(i => i.st !== "draft"), lead = D.leads();
    const h = body.appendChild(el("div", "ned-row")); h.append(el("h3", "ned-grow", scene.name)); if (live.length) { const on = live.some(i => !i.paused); this.button(h, t(on ? "Run.pauseAll" : "Run.resumeAll"), () => this.run(() => D.pauseAll(scene.id, on)), {key: "r-all", ic: on ? "fa-pause" : "fa-play", off: !lead}); }
    if (this.away && live.length) { const p = body.appendChild(el("div", "ned-box ned-note")); p.append(el("span", "", t("Run.away"))); this.button(p, t("Run.ok"), () => { this.away = false; this.render(); }, {key: "r-away"}); }
    const lost = D.strays(scene); if (lost.length) { const p = body.appendChild(el("div", "ned-box ned-note")); p.append(el("span", "", t("Run.strays", {n: lost.length}))); this.button(p, t("Run.sweep"), () => this.run(() => D.sweepUp(scene)), {key: "r-sweep", off: !lead}); }
    const d = demo.list().find(x => x.id === scene.flags[ID]?.demo); if (d?.sheet) { const s = body.appendChild(el("details", "ned-sheet")); s.append(el("summary", "", t("Demo.sheet"))); s.open = this.sheet ?? !live.length; s.firstChild.addEventListener("click", () => { this.sheet = !s.open; }); const ol = s.appendChild(el("ol")); d.sheet.forEach(x => ol.append(el("li", "", x))); }
    if (!its.length) body.append(this.box("", t("Run.empty"))); if (!its.some(i => i.id === this.pick)) this.pick = (its.find(i => this.tone(i) === "warn") ?? live[0] ?? its[0])?.id ?? null;
    for (const i of its) this.encounter(body, i, i.id === this.pick, lead);
    const far = store.items().filter(i => i.scene !== scene.id && i.st !== "draft"); if (far.length) { const s = body.appendChild(el("details", "ned-line")); s.append(el("summary", "", t("Run.elsewhere", {n: far.length}))); for (const i of far) this.button(s, `${game.scenes.get(i.scene)?.name ?? "?"}: ${i.name}`, () => this.run(async () => { this.pick = i.id; await game.scenes.get(i.scene)?.view(); }), {key: `far-${i.id}`}); }
  }
  encounter(body, i, open, lead) {
    const r = registry.get(i.recipe), ok = D.awake(i), st = ok ? E.status(r, i, open ? D.context(i) : null) : {label: t("Run.asleep"), tone: "idle"}, c = body.appendChild(el("article", `ned-enc ned-t-${st.tone}${open ? " ned-open" : ""}`)), h = this.button(c, "", () => { this.pick = open ? null : i.id; if (open) this.pick = "none"; this.ask = null; this.render(); this.sketch(); }, {key: `i-${i.id}`, cls: "ned-enchead"}); h.append(icon(open ? "fa-chevron-down" : "fa-chevron-right"), el("strong", "ned-grow", i.name), el("span", "ned-chip", i.paused ? t("Run.paused") : st.label)); h.setAttribute("aria-expanded", open); if (!open) return;
    const b = c.appendChild(el("div", "ned-encbody"));
    if (!ok) { b.append(this.box("ned-note", t("Run.needs"))); const row = b.appendChild(el("div", "ned-row")); this.button(row, t("Run.release"), () => this.run(() => D.sleep(i.id, {force: "keep"})), {key: "r-release", off: !lead || i.asleep, hint: t("Run.releaseHint")}); this.removal(b, i, lead); return; }
    if (i.asleep) { b.append(this.box("ned-note", t("Run.released"))); this.button(b, t("Run.wake"), () => this.run(() => D.wake(i.id)), {key: "r-wake", cls: "ned-main", off: !lead}); this.removal(b, i, lead); return; }
    if (i.problem) b.append(this.box("ned-bad", i.problem)); if (i.stale) b.append(this.box("ned-note", i.stale)); if (i.due) b.append(this.box("ned-note", t("Run.due", {n: i.due})));
    if (i.st === "draft") { b.append(el("p", "ned-small", t("Run.draft"))); const row = b.appendChild(el("div", "ned-row")); this.button(row, t("Prep.arm"), () => this.run(() => D.arm(i.id)), {key: "r-arm", cls: "ned-main", ic: "fa-bolt", off: !lead || E.missing(r, i).length > 0 || this.busy > 0}); this.button(row, t("Run.edit"), () => this.edit(i), {key: "r-edit", ic: "fa-pen"}); this.acts(row, collect("instance", i, r)); this.removal(b, i, lead); return; }
    this.stateLine(b, st, i); if (i.trig) b.append(el("p", "ned-small", t(i.trig.hidden ? "Run.byHidden" : "Run.by", {name: i.trig.name})));
    const ctx = D.context(i), hit = E.affected(r, i, ctx); if (hit.length || st.tone === "warn") b.append(el("p", "ned-in", hit.length ? t("Run.inside", {n: hit.length, names: hit.map(x => x.hidden ? t("Run.hidden", {name: x.name}) : x.name).join(", ")}) : t("Run.insideNone")));
    if (!i.shown) { const p = b.appendChild(el("div", "ned-box ned-note")); p.append(el("span", "", t("Run.private"))); this.button(p, t("Run.show"), () => this.run(() => D.show(i.id)), {key: "r-show", cls: "ned-main", off: !lead || this.busy > 0}); }
    if (this.ask?.id === i.id) this.confirm(b, i, r, ctx, lead); else this.buttons(b, r, i, ctx, o => this.tryIt(i, o), "r");
    const row = b.appendChild(el("div", "ned-row ned-line")); this.button(row, t(i.paused ? "Run.resume" : "Run.pause"), () => this.run(() => D.pause(i.id, !i.paused)), {key: "r-pause", ic: i.paused ? "fa-play" : "fa-pause", off: !lead}); this.button(row, t("Run.undo"), () => this.guarded(i, "undo"), {key: "r-undo", ic: "fa-rotate-left", off: !lead || !i.hist.length || this.busy > 0, hint: i.hist.length ? t("Run.undoHint", {what: i.hist.at(-1).label}) : ""}); this.button(row, t("Run.reset"), () => this.guarded(i, "reset"), {key: "r-reset", ic: "fa-backward-fast", off: !lead || this.busy > 0, hint: t("Run.resetHint")});
    if (i.cfg.again && ["done", "safe"].includes(st.tone)) this.button(row, t("Run.again"), () => this.run(() => D.again(i.id)), {key: "r-again", ic: "fa-bolt", off: !lead}); this.button(row, "", () => { const q = D.box(i); if (q) canvas.animatePan({x: q.x + q.w / 2, y: q.y + q.h / 2}); }, {key: "r-pan", ic: "fa-crosshairs", hint: t("Run.find")}); this.acts(row, collect("instance", i, r)); this.removal(b, i, lead);
  }
  removal(b, i, lead) {
    if (this.ask?.kind === "remove" && this.ask.id === i.id) { const s = game.scenes.get(i.scene), n = s ? ["drawings", "tiles", "walls"].reduce((k, c) => k + s[c].filter(d => d.flags[ID]?.iid === i.id && d.flags[ID].key).length, 0) : 0, held = s ? s.walls.filter(w => w.flags[ID]?.hold?.iid === i.id).length : 0, p = b.appendChild(el("div", "ned-box ned-bad")); p.append(el("p", "", t("Run.removeAsk", {name: i.name, n, held}))); const row = p.appendChild(el("div", "ned-row")); this.button(row, t("Run.removeYes"), () => this.guarded(i, "remove"), {key: "r-rm-yes", cls: "ned-main", off: !lead || this.busy > 0}); this.button(row, t("Run.keep"), () => { this.ask = null; this.render(); }, {key: "r-rm-no"}); }
    else this.button(b, t("Run.remove"), () => { this.ask = {kind: "remove", id: i.id}; this.render(); }, {key: "r-rm", ic: "fa-trash", cls: "ned-quiet", off: !lead});
  }
  /** Undo, reset and remove. A door that somebody else changed is never overwritten without asking. */
  guarded(i, what, force = false) { return this.run(async () => { try { await D[what](i.id, {force}); if (what === "remove") this.pick = null; } catch (e) { if (!(e instanceof D.Conflict)) throw e; this.ask = {kind: "conflict", id: i.id, what, text: e.message}; } }); }
  /** A choice that hits somebody or changes the map asks first. */
  tryIt(i, o) {
    let f; try { f = D.foresee(i, o.id, o.i); } catch (e) { this.error = e.message; return this.render(); }
    if (o.hit.length || f.solid || f.trouble.length) { this.ask = {kind: "choice", id: i.id, cid: o.id, i: o.i, label: o.label, rev: i.rev, hit: o.hit.map(x => x.id).sort().join()}; overlay.rings("hit", o.hit); this.error = ""; return this.render(); }
    return this.run(() => D.choose(i.id, o.id, o.i, {rev: i.rev}));
  }
  confirm(b, i, r, ctx, lead) {
    const a = this.ask, p = b.appendChild(el("section", "ned-confirm")), row = () => p.appendChild(el("div", "ned-row"));
    if (a.kind === "conflict") { p.append(el("h4", "", t("Ask.conflict")), el("p", "", a.text)); const w = row(); this.button(w, t("Ask.mine"), () => this.guarded(i, a.what, true), {key: "c-force", off: !lead}); this.button(w, t("Ask.leave"), () => { this.ask = null; this.render(); }, {key: "c-no", cls: "ned-main"}); return; }
    if (a.kind !== "choice") { this.buttons(b, r, i, ctx, o => this.tryIt(i, o), "r"); return; }
    let f = null; try { f = D.foresee(i, a.cid, a.i); } catch (e) { this.ask = null; b.append(this.box("ned-bad", e.message)); return; }
    const hit = f.open.hit, now = hit.map(x => x.id).sort().join(); p.append(el("h4", "", a.label)); if (now !== a.hit) p.append(this.box("ned-note", t("Ask.changed")));
    if (hit.length) { p.append(el("p", "", t("Ask.hit", {n: hit.length}))); const ul = p.appendChild(el("ul")); hit.forEach(x => ul.append(el("li", "", x.hidden ? t("Run.hidden", {name: x.name}) : x.name))); p.append(el("p", "ned-small", t("Ask.nobody"))); }
    if (f.says.length) { p.append(el("p", "", t("Ask.map"))); const ul = p.appendChild(el("ul")); f.says.forEach(x => ul.append(el("li", "", x))); if (f.solid) p.append(this.box("ned-note", t("Ask.escape"))); } for (const x of f.trouble) p.append(this.box("ned-bad", x.text));
    const go = free => { overlay.clear("hit"); this.run(() => D.choose(i.id, a.cid, a.i, {rev: i.rev, hit: now, free})); }, w = row(); this.button(w, t("Ask.wait"), () => { overlay.clear("hit"); this.ask = null; this.render(); }, {key: "c-wait", cls: "ned-main"});
    if (f.trouble.length) this.button(w, t("Ask.visual"), () => go(true), {key: "c-free", hint: t("Ask.visualHint"), off: !lead}); else this.button(w, t(a.cid === "collapse" ? "Ask.collapse" : "Ask.yes"), () => go(false), {key: "c-yes", off: !lead || this.busy > 0});
    if (r.states[i.st].choices.some(c => c.id === "cancel")) this.button(w, t("Ask.cancel"), () => { overlay.clear("hit"); this.run(() => D.choose(i.id, "cancel", null, {rev: i.rev})); }, {key: "c-cancel", off: !lead});
  }
  /** Quiet outlines on the GM's own map. */
  sketch() {
    if (!canvas.ready || !canvas.scene) return; for (const k of [...(this.drawn ?? [])]) overlay.clear(k); this.drawn = [];
    const show = (k, ...a) => { this.drawn.push(k); overlay.outline(k, ...a); };
    if (this.tab === "prepare" && this.draft?.scene === canvas.scene.id && this.rendered) { const r = registry.get(this.draft.recipe); show("draft", this.draft.bind, Object.fromEntries(r.slots.map(s => [s.key, s.label])), {tint: 0xffe45c, alpha: this.previewing ? .5 : 1}); }
    for (const i of store.items(canvas.scene.id)) { const r = registry.get(i.recipe); if (!r || !D.awake(i) || i.id === this.draft?.id) continue; const st = E.status(r, i), sel = this.rendered && this.tab === "run" && i.id === this.pick; show(`o-${i.id}`, i.bind, sel ? Object.fromEntries(r.slots.map(s => [s.key, s.label])) : null, {tint: st.tone === "warn" ? 0xffb347 : st.tone === "idle" ? 0x8fe3ff : 0x9aa4b8, alpha: i.st === "draft" ? .35 : sel ? .9 : .5, title: `${i.name} · ${i.paused ? t("Run.paused") : st.label}`});
      const gm = i.st === "draft" || i.asleep ? [] : E.present(r, i, D.context(i)).filter(x => x.gm || !i.shown); if (gm.length) { this.drawn.push(`g-${i.id}`); overlay.paint(`g-${i.id}`, gm.map(x => ({...x, gm: true})), {art: i.art}); } }
  }
}
// "run" is both a tab and the helper that runs an action, so the tab gets its own way in
const plain = DirectorPanel.prototype.run; DirectorPanel.prototype.run = function (a, o) { return a instanceof HTMLElement ? this.run_(a) : plain.call(this, a, o); };

/** The preset in the state its picture shows, with the GM's own marks. */
export function sample(r, d, ctx) { let i; try { i = E.arm(r, {...foundry.utils.deepClone(d), st: "draft"}, ctx); } catch { i = {...foundry.utils.deepClone(d), vars: foundry.utils.deepClone(r.vars ?? {})}; } return {...i, st: r.look?.show ?? r.start, vars: {...i.vars, ...Object.fromEntries(Object.entries(r.look?.vars ?? {}).filter(([, v]) => !Array.isArray(v)))}, shown: true}; }
const firstSound = r => { let s = null; const f = as => as?.forEach(a => { s ??= a.snd ?? null; f(a.do); }); for (const st of Object.values(r.states)) for (const q of [...(st.on ?? []), ...(st.choices ?? [])]) f(q.do); return s; };
export function fromRegion(x) { const e = x.elevation ?? {}, z = {polys: x.polygons.map(p => [...(p.points ?? p)]), region: x.id}; if (Number.isFinite(e.bottom)) z.bottom = e.bottom; if (Number.isFinite(e.top)) z.top = e.top; if (x.levels?.size) z.levels = [...x.levels]; return z.polys.length ? z : null; }
export function pickFile(accept = ".json") { return new Promise(done => { const i = Object.assign(document.createElement("input"), {type: "file", accept}); i.addEventListener("change", () => done(i.files[0] ?? null)); i.addEventListener("cancel", () => done(null)); i.click(); }); }
