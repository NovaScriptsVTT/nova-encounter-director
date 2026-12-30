/** Ready-made scenes. A demo is data: {id, name, w, h, map, walls, lights, encounters}. All lengths in squares. */
import {ID, t} from "./const.mjs";
import * as E from "./engine.mjs";
import * as registry from "./registry.mjs";
import * as store from "./store.mjs";
import * as D from "./director.mjs";
const demos = new Map();
export const add = d => demos.set(d.id, d), drop = id => demos.delete(id), list = () => [...demos.values()];
export const copies = id => game.scenes.filter(s => s.flags[ID]?.demo === id);
const place = (b, X, Y, g) => Array.isArray(b) ? b.map(q => place(q, X, Y, g)) : b.polys ? {...b, polys: b.polys.map(p => p.map((v, i) => i % 2 ? Y + v * g : X + v * g))} : b.path ? {path: b.path.map((v, i) => i % 2 ? Y + v * g : X + v * g)} : "x" in b ? {x: X + b.x * g, y: Y + b.y * g} : b;
/** Makes a fresh scene. Never activates it: players only come when the GM brings them. */
export async function create(id) {
  if (!D.leads()) throw new Error(t("Error.lead")); const d = demos.get(id), g = 100, n = copies(id).length, tag = foundry.utils.randomID(6);
  const scene = await Scene.create({name: n ? `${d.name} (${n + 1})` : d.name, active: false, navigation: false, width: d.w * g, height: d.h * g, padding: .1, grid: {type: 1, size: g, alpha: .18, color: "#000000", distance: 5, units: "ft"}, tokenVision: false, levels: [{_id: "defaultLevel0000", name: t("Demo.ground"), elevation: {bottom: 0, top: 20}, background: {src: d.map, color: "#0b0d14"}}], environment: {darknessLevel: d.dark ?? 0, globalLight: {enabled: true}}, initial: {x: d.w * g / 2 * 1.2, y: d.h * g / 2 * 1.2, scale: .5}, flags: {[ID]: {demo: id, tag}}});
  try {
    const {sceneX: X, sceneY: Y} = scene.dimensions, P = (x, y) => [Math.round(X + x * g), Math.round(Y + y * g)];
    if (d.walls?.length) await scene.createEmbeddedDocuments("Wall", d.walls.map(([a, b, c, e, x = {}]) => ({c: [...P(a, b), ...P(c, e)], ...x})));
    if (d.lights?.length) await scene.createEmbeddedDocuments("AmbientLight", d.lights.map(([x, y, bright, dim, color]) => ({x: P(x, y)[0], y: P(x, y)[1], config: {bright, dim, color, alpha: .28, animation: {type: "torch", speed: 2, intensity: 2}}})));
    for (const q of d.encounters) {
      const r = registry.get(q.recipe), bind = {...q.bind}, art = q.art && Object.fromEntries(Object.entries(q.art).map(([s, fx]) => [s, Object.fromEntries(Object.entries(fx).map(([f, a]) => [f, {src: a.src, x: X + a.x * g, y: Y + a.y * g, w: a.w * g, h: a.h * g}]))]));
      for (const k of Object.keys(bind)) { bind[k] = place(q.bind[k], X, Y, g); if (q.bind[k].door !== undefined) { const [a, b, c, e] = d.walls[q.bind[k].door], at = [...P(a, b), ...P(c, e)].join(); bind[k] = {wall: scene.walls.find(w => w.door && w.c.join() === at).id}; } }
      const i = E.create(r, {id: foundry.utils.randomID(), bind, opt: q.opt, cfg: q.cfg, name: q.name, scene: scene.id, seed: Math.floor(Math.random() * 2 ** 31)}); if (art) i.art = art; if (q.note) i.note = q.note; await D.save(i);
    }
  } catch (e) { for (const i of store.items(scene.id)) store.remove(i.id); await scene.delete(); throw e; }
  return scene;
}
