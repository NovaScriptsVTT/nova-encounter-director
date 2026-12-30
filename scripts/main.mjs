/** Starts the module. Players only get the cue banner. The rest loads for GMs. */
import {ID, API, VERSION, t} from "./const.mjs";
import * as cues from "./cues.mjs";

let gm = null; const waiting = [];
Hooks.once("init", () => {
  cues.settings();
  game.keybindings.register(ID, "open", {name: "NED.open", editable: [{key: "KeyE", modifiers: ["Shift"]}], restricted: true, onDown: () => { gm?.panel.DirectorPanel.toggle(); return true; }});
  game.settings.registerMenu(ID, "open", {name: "NED.title", label: "NED.open", hint: "NED.openHint", icon: "fa-solid fa-clapperboard", restricted: true, type: class extends foundry.applications.api.ApplicationV2 { async render() { gm?.panel.DirectorPanel.instance.open(); return this; } }});
  /** For other modules: game.modules.get("nova-encounter-director").api.ready(core => …). GM only. */
  game.modules.get(ID).api = Object.freeze({version: API, ready: fn => { if (gm) fn(gm.core); else waiting.push(fn); }});
});
Hooks.on("getSceneControlButtons", c => { if (game.user?.isGM && c.tokens) c.tokens.tools[ID] = {name: ID, title: t("title"), icon: "fa-solid fa-clapperboard", order: 90, button: true, visible: true, onChange: () => gm?.panel.DirectorPanel.toggle()}; });
Hooks.on("canvasReady", () => { cues.look(); cues.update(canvas.scene, {silent: true}); });
Hooks.on("canvasTearDown", () => { cues.clear(); drawn.clear(); });
Hooks.on("updateScene", (s, d) => { if (d.flags?.[ID]) cues.update(s); });
/** Foundry draws a mark only after its picture has loaded. If the mark is deleted before that, the picture would stay on this screen for good. */
const drawn = new Map();
for (const [type, gone] of [["Tile", "removeTile"], ["Drawing", "removeDrawing"]]) {
  Hooks.on(`create${type}`, d => { if (d.flags[ID]?.key && d.object) drawn.set(d.uuid, d.object); });
  Hooks.on(`delete${type}`, d => { const o = drawn.get(d.uuid), home = canvas; if (!o) return; drawn.delete(d.uuid); o.draw().catch(() => {}).then(() => { if (!o.destroyed) return; for (const g of [home.primary, home.interface]) if (g && !g.destroyed) g[gone]?.(o); }); });
}
/** High contrast: an extra bright edge around revealed marks, on this screen only. */
Hooks.on("refreshDrawing", d => { if (!d.document.flags[ID]?.key || !d.shape || d.document.shape.type !== "p") return; const g = d.shape; g.nedEdge?.destroy(); g.nedEdge = null; if (!cues.opt("strong") || !d.document.strokeWidth) return; const e = g.nedEdge = g.addChild(new PIXI.Graphics()); e.lineStyle(d.document.strokeWidth * 2.4, 0x000000, 1).drawPolygon(d.document.shape.points).lineStyle(d.document.strokeWidth * 1.2, 0xffffff, 1).drawPolygon(d.document.shape.points); });

Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  const [engine, geo, registry, store, director, panel, overlay, demo, marks, constants, pane] = await Promise.all(["engine", "geo", "registry", "store", "director", "panel", "overlay", "demo", "marks", "const", "pane"].map(n => import(`./${n}.mjs`)));
  const json = p => fetch(foundry.utils.getRoute(`modules/${ID}/data/${p}`)).then(r => { if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json(); });
  store.load(); registry.add({id: "core", title: t("title")}, await json("presets.json")); demo.add(await json("last-plank.json"));
  gm = {panel, core: Object.freeze({version: API, module: VERSION, engine, geo, registry, store, director, overlay, demo, marks, cues, constants, extras: panel.extras, Pane: pane.Pane, icon: pane.icon, panel: panel.DirectorPanel, sample: panel.sample, fromRegion: panel.fromRegion, pickFile: panel.pickFile})};
  const P = panel.DirectorPanel.instance, fresh = () => P.refresh();
  store.onChange(fresh); store.listen(() => director.reconcile(canvas.scene)); // newer records from another GM: the scene has to follow
  P.away = store.items().some(i => i.st !== "draft" && !i.paused);
  let led = director.leads(); const lead = () => { const now = director.leads(); if (now && !led) { store.greet(); director.reconcile(canvas.scene); P.away = true; } led = now; fresh(); };
  Hooks.on("userConnected", (u, on) => { if (on && u.isGM) setTimeout(() => store.greet(), 500); setTimeout(lead, 100); });
  Hooks.on("moveToken", (d, m) => director.onMove(d, m)); Hooks.on("updateCombat", director.onRound);
  Hooks.on("canvasReady", () => { P.drawn = []; overlay.clear(); if (P.draft && P.draft.scene !== canvas.scene?.id) P.endPreview(); fresh(); director.reconcile(canvas.scene); }); Hooks.on("canvasTearDown", () => { overlay.stop(); overlay.clear(); });
  Hooks.on("deleteScene", director.onSceneGone);
  const near = d => { if (d.parent === canvas.scene) fresh(); }; for (const a of ["create", "update", "delete"]) Hooks.on(`${a}Token`, near); Hooks.on("updateActor", fresh);
  const bound = (kind, key) => d => { if (!director.leads()) return; for (const i of director.boundTo(kind, d.id)) store.put({...i, stale: t(key), rev: i.rev}); };
  Hooks.on("deleteRegion", bound("region", "Map.regionGone")); Hooks.on("updateRegion", (d, c) => { if (c.shapes || c.elevation || c.levels) bound("region", "Map.regionEdited")(d); }); Hooks.on("deleteWall", bound("wall", "Map.doorGone"));
  for (const fn of waiting.splice(0)) try { await fn(gm.core); } catch (e) { console.error(`${ID} |`, e); store.note("extension", e.message); }
  Hooks.callAll(`${ID}.ready`, gm.core);
  if (canvas.ready) { await director.reconcile(canvas.scene); fresh(); }
});
