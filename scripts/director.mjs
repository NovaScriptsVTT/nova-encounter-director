/** Connects the rules to Foundry: one ordered queue per scene, one GM who writes, and every write planned before it happens. */
import {ID, t} from "./const.mjs";
import * as E from "./engine.mjs";
import * as registry from "./registry.mjs";
import * as store from "./store.mjs";
import {specs, ownDocs} from "./marks.mjs";
import {overlaps, bounds} from "./geo.mjs";

/** Only one GM writes: the one Foundry itself names as the active GM. */
export const leads = () => !!game.user.isGM && game.users.activeGM === game.user;
export class Conflict extends Error { constructor(message, list) { super(message); this.list = list; } }
const recipeOf = inst => registry.get(inst.recipe) ?? null;
export const awake = inst => { const r = recipeOf(inst); return !!r && (inst.st === "draft" || !!r.states[inst.st]); };
export {recipeOf};

/* ---------- tokens ---------- */
const party = d => !!d.actor ? d.actor.hasPlayerOwner : game.users.some(u => !u.isGM && d.testUserPermission?.(u, "OWNER"));
export function eligible(inst, d) { switch (inst.cfg.filter) { case "party": return !d.hidden && party(d); case "friends": return !d.hidden && (party(d) || d.disposition === CONST.TOKEN_DISPOSITIONS.FRIENDLY); case "foes": return !d.hidden && !party(d) && d.disposition !== CONST.TOKEN_DISPOSITIONS.FRIENDLY; case "chosen": return !!inst.cfg.tokens?.includes(d.id); } return !d.hidden || inst.cfg.filter === "all"; }
const foot = (scene, d, at = d._source ?? d) => ({w: (at.width ?? d.width) * (scene.grid.sizeX ?? scene.grid.size), h: (at.height ?? d.height) * (scene.grid.sizeY ?? scene.grid.size)});
export function context(inst, moved = null) {
  const scene = game.scenes.get(inst.scene);
  return {grid: scene?.grid.size ?? 100, tokens: scene ? scene.tokens.map(d => { const s = moved?.id === d.id ? {...d._source, ...moved.at} : d._source, l = scene.levels?.size > 1 ? s.level : null; return {id: d.id, name: d.name, hidden: d.hidden, x: s.x, y: s.y, ...foot(scene, d, s), elevation: s.elevation ?? 0, level: l, ok: eligible(inst, d)}; }) : []};
}

/* ---------- planning a write ---------- */
const nameOf = w => t("Map.doorName", {n: w.id.slice(0, 4)});
/** force: true puts a door back even if somebody edited it, "keep" lets go of it and leaves the edit alone. */
/** Everything that has to change so that the scene shows this encounter. Nothing is written here. */
export function plan(inst, {force = false, clear = false} = {}) {
  const scene = game.scenes.get(inst.scene), out = {scene, make: {Drawing: [], Tile: [], Wall: []}, change: {Drawing: [], Tile: [], Wall: []}, cut: {Drawing: [], Tile: [], Wall: []}, pub: undefined, trouble: [], says: []};
  if (!scene) return out;
  const r = recipeOf(inst), ctx = context(inst), on = !clear && !inst.asleep && r && awake(inst), want = on && inst.shown ? specs(scene, inst, E.present(r, inst, ctx).filter(i => !i.gm)) : new Map();
  const holds = on && !inst.free ? E.wants(r, inst, ctx) : [];
  for (const h of holds.filter(h => h.kind === "wall")) for (let i = 0; i + 3 < h.pts.length; i += 2) { const c = h.pts.slice(i, i + 4).map(Math.round); if (c[0] === c[2] && c[1] === c[3]) continue; const key = `${h.key}.${i / 2}`; want.set(key, {type: "Wall", sig: c.join(), clear: h, data: {c, light: 0, sight: 0, sound: 0, move: CONST.WALL_MOVEMENT_TYPES.NORMAL, levels: inst.levels ?? [], flags: {[ID]: {iid: inst.id, key, sig: c.join()}}}}); }
  const blockers = h => ctx.tokens.filter(q => h.clear && overlaps(h.clear.polys, q, .02) || (h.pts ? crosses(h.pts, q) : false));
  const seen = new Set();
  for (const d of ownDocs(scene, inst.id)) {
    const f = d.flags[ID], w = want.get(f.key);
    if (!w || w.type !== d.documentName || seen.has(f.key)) { out.cut[d.documentName].push(d.id); continue; }
    seen.add(f.key); if (w.sig !== f.sig) out.change[d.documentName].push({_id: d.id, ...w.data});
  }
  for (const [key, w] of want) if (!seen.has(key)) {
    if (w.type === "Wall") { const who = blockers(w.clear); if (who.length) { if (!out.trouble.some(x => x.kind === "blocked")) out.trouble.push({kind: "blocked", text: t("Map.blocked", {names: who.map(x => x.name).join(", ")})}); continue; } if (!out.says.includes(t("Map.barrier"))) out.says.push(t("Map.barrier")); }
    out.make[w.type].push(w.data);
  }
  if (out.cut.Wall.length) out.says.push(t("Map.barrierGone"));
  // doors that belong to the GM's own map: remember what was there, change one field, put it back
  const doors = new Map(holds.filter(h => h.kind === "door").map(h => [h.id, h])), DS = {open: CONST.WALL_DOOR_STATES.OPEN, closed: CONST.WALL_DOOR_STATES.CLOSED, locked: CONST.WALL_DOOR_STATES.LOCKED};
  for (const d of scene.walls) {
    const hold = d.flags[ID]?.hold, w = doors.get(d.id);
    if (hold?.iid === inst.id && !w) {
      if (d.ds !== hold.to && !force && d.ds !== hold.was) out.trouble.push({kind: "door", id: d.id, text: t("Map.doorEdited", {door: nameOf(d)})});
      else { const ds = d.ds === hold.to || force === true ? hold.was : d.ds; out.change.Wall.push({_id: d.id, ds, flags: {[ID]: {hold: _del}}}); if (d.ds !== ds) out.says.push(t("Map.doorBack", {door: nameOf(d)})); }
    }
    if (!w) continue;
    doors.delete(d.id); const to = DS[w.to];
    if (hold && hold.iid !== inst.id) { out.trouble.push({kind: "taken", text: t("Map.doorTaken", {door: nameOf(d)})}); continue; }
    if (!d.door) { out.trouble.push({kind: "gone", text: t("Map.doorGone")}); continue; }
    if (hold?.to === to && d.ds === to) continue;
    if (hold && d.ds !== hold.to && !force) { if (hold.to !== to) out.trouble.push({kind: "door", id: d.id, text: t("Map.doorEdited", {door: nameOf(d)})}); continue; }
    if (to !== DS.open) { const who = ctx.tokens.filter(q => w.clear && overlaps(w.clear.polys, q, .02) || crosses(d.c, q)); if (who.length) { out.trouble.push({kind: "blocked", text: t("Map.blocked", {names: who.map(x => x.name).join(", ")})}); continue; } }
    out.change.Wall.push({_id: d.id, ds: to, flags: {[ID]: {hold: {iid: inst.id, was: hold?.was ?? d.ds, to}}}}); out.says.push(t(`Map.door.${w.to}`, {door: nameOf(d)}));
  }
  if (doors.size) out.trouble.push({kind: "gone", text: t("Map.doorGone")});
  // what every player's screen may announce
  const old = scene.flags[ID]?.pub?.[inst.id] ?? null, tone = on && inst.shown ? E.status(r, inst).tone : null, next = on && inst.shown && inst.st !== "draft" && (inst.said || inst.cue || want.size) ? {n: inst.cues, text: inst.said || "", snd: inst.cue?.snd ?? old?.snd ?? null, vol: inst.cfg.vol, hold: tone === "warn"} : null;
  if (JSON.stringify(old) !== JSON.stringify(next)) out.pub = next;
  return out;
}
function crosses(c, q) { for (let i = 0; i + 3 < c.length; i += 2) { const b = [c[i], c[i + 1], c[i + 2], c[i + 3]], n = Math.hypot(b[2] - b[0], b[3] - b[1]) || 1, nx = -(b[3] - b[1]) / n * 2, ny = (b[2] - b[0]) / n * 2; if (overlaps([[b[0] + nx, b[1] + ny, b[2] + nx, b[3] + ny, b[2] - nx, b[3] - ny, b[0] - nx, b[1] - ny]], q, .04)) return true; } return false; }

function operations(p, iid) {
  const ops = [], {scene} = p;
  if (p.pub !== undefined) ops.push({action: "update", documentName: "Scene", updates: [{_id: scene.id, flags: {[ID]: {pub: {[iid]: p.pub ? _replace(p.pub) : _del}}}}]});
  for (const type of ["Wall", "Tile", "Drawing"]) {
    if (p.cut[type].length) ops.push({action: "delete", documentName: type, ids: p.cut[type], parent: scene});
    if (p.change[type].length) ops.push({action: "update", documentName: type, updates: p.change[type], parent: scene});
    if (p.make[type].length) ops.push({action: "create", documentName: type, data: p.make[type], parent: scene});
  }
  return ops;
}

/* ---------- writing ---------- */
const queues = new Map(); let busy = 0;
export const working = () => busy > 0;
export function queue(scene, fn) {
  busy++; const run = (queues.get(scene) ?? Promise.resolve()).then(fn, fn).finally(() => { busy--; });
  queues.set(scene, run.catch(() => {})); return run;
}
const guard = () => { if (!leads()) throw new Error(game.users.activeGM ? t("Error.otherGM", {name: game.users.activeGM.name}) : t("Error.noGM")); };
/** For tests: throw after the plan, before or after the write. */
export const faults = {before: null, after: null};
async function write(next, opts = {}) {
  guard(); const p = plan(next, opts);
  if (p.trouble.length && !opts.anyway) throw new Conflict(p.trouble.map(x => x.text).join(" "), p.trouble);
  const ops = operations(p, next.id);
  if (ops.length) { faults.before?.(); await foundry.documents.modifyBatch(ops); faults.after?.(); }
  return p;
}
/** Take one encounter from what it is to what it should be. Either everything lands or the old picture comes back. */
async function commit(old, next, opts) {
  guard(); store.intend(next);
  try { await write(next, opts); }
  catch (e) {
    store.intend(null); if (e instanceof Conflict) throw e;
    store.note("write failed", e.message);
    try { if (old) await write(old, {anyway: true}); else await write(next, {clear: true, anyway: true}); } catch (x) { store.note("roll back failed", x.message); if (old) store.put({...old, problem: t("Error.rollback")}); }
    throw new Error(t("Error.write", {why: e.message}));
  }
  store.put(next); store.note("saved", `${next.recipe} ${next.st} r${next.rev}`); return next;
}
const must = id => { const i = store.get(id); if (!i) throw new Error(t("Error.gone")); return i; };
const ready = i => { if (!awake(i)) throw new Error(t("Error.asleep")); return recipeOf(i); };
/** fn gets the newest record inside the queue, so two quick clicks can never act on the same old state. */
export function change(id, fn, {rev, ...opts} = {}) {
  const scene = store.get(id)?.scene;
  return queue(scene, async () => { guard(); const old = must(id); if (rev !== undefined && old.rev !== rev) throw new Error(t("Error.stale")); const next = fn(old, awake(old) ? recipeOf(old) : null, context(old)); if (!next || next === old) return old; delete next.problem; return commit(old, next, opts); });
}
/** A hidden visitor must not give itself away, and a cautious GM wants to look first. */
const discreet = (old, n) => { if (n.trig?.hidden && !old.trig && n.cfg.audience === "players") n.shown = false; return n; };

export const save = inst => queue(inst.scene, async () => { guard(); if (inst.st !== "draft" && !store.get(inst.id)) throw new Error(t("Error.gone")); store.put({...inst, rev: (store.get(inst.id)?.rev ?? inst.rev) + 1}); });
export const arm = id => change(id, (i, r, c) => { ready(i); return E.arm(r, {...i, seed: i.seed || Math.floor(Math.random() * 2 ** 31)}, c); });
export function choose(id, cid, i, {rev, hit, free = false, force = false} = {}) {
  return change(id, (old, r, c) => {
    ready(old); const open = E.choices(r, old, c).find(q => q.id === cid && (q.i ?? null) === (i ?? null));
    if (hit !== undefined && open && open.hit.map(x => x.id).sort().join() !== hit) throw new Error(t("Error.moved"));
    const n = E.choose(r, old, cid, i, c); if (free) n.free = true; return n;
  }, {rev, force});
}
/** What pressing a button would do, without doing it. */
export function foresee(inst, cid, i) { const r = recipeOf(inst), c = context(inst), open = E.choices(r, inst, c).find(q => q.id === cid && (q.i ?? null) === (i ?? null)), next = E.choose(r, inst, cid, i, c), p = plan(next); return {open, next, says: p.says, trouble: p.trouble, solid: p.make.Wall.length > 0 || p.change.Wall.some(w => w.ds !== undefined && w.ds !== CONST.WALL_DOOR_STATES.OPEN)}; }
export const undo = (id, o = {}) => change(id, i => ({...E.undo(i), free: false}), o);
export const reset = (id, o = {}) => change(id, i => ({...E.reset(i), free: false}), o);
export const again = id => change(id, (i, r, c) => { ready(i); return E.again(r, i, c); });
export const show = id => change(id, i => E.show(i));
export const pause = (id, on) => change(id, i => i.paused === on ? i : E.setPaused(i, on));
export async function pauseAll(scene, on) { for (const i of store.items(scene)) if (i.st !== "draft" && i.paused !== on) await pause(i.id, on); }
/** Let go of everything on the map but keep the record. Works without the preset, so Core can always clean up. */
export const sleep = (id, o = {}) => change(id, i => ({...i, asleep: true, rev: i.rev + 1}), o);
export const wake = id => change(id, i => { ready(i); return {...i, asleep: false, rev: i.rev + 1}; });
export function remove(id, {force = false} = {}) {
  const scene = must(id).scene;
  return queue(scene, async () => { guard(); const i = must(id); if (game.scenes.has(scene)) await write(i, {clear: true, force}); store.remove(id); store.note("removed", i.recipe); });
}
/** Marks on the scene whose record this browser does not have. */
export const strays = scene => scene ? [...new Set([...ownDocs(scene).map(d => d.flags[ID].iid), ...scene.walls.filter(w => w.flags[ID]?.hold).map(w => w.flags[ID].hold.iid), ...Object.keys(scene.flags[ID]?.pub ?? {})])].filter(id => !store.get(id)) : [];
export const sweepUp = scene => queue(scene.id, async () => { guard(); for (const id of strays(scene)) await write({id, scene: scene.id, recipe: "", st: "draft", cfg: {}, bind: {}}, {clear: true, force: true}); });

/* ---------- listening ---------- */
const done = new Set();
/** A finished, real movement. Foundry can report it more than once, so each one counts once. */
export function onMove(doc, movement) {
  if (!leads()) return;
  const scene = doc.parent, live = store.items(scene.id).filter(i => i.st !== "draft" && !i.paused && !i.asleep && awake(i)); if (!live.length) return;
  const key = `${doc.id}.${movement.id}`; if (done.has(key)) return; done.add(key); if (done.size > 400) done.delete(done.values().next().value);
  const pts = [movement.origin, ...(movement.passed?.waypoints ?? [])], A = CONFIG.Token.movement.actions, end = pts.at(-1);
  const path = pts.map((p, i) => ({x: p.x, y: p.y, elevation: p.elevation ?? 0, level: scene.levels?.size > 1 ? p.level : null, jump: i > 0 && (!!A[p.action]?.teleport || p.width !== pts[i - 1].width || p.height !== pts[i - 1].height)}));
  if (path.length < 2) return;
  const at = {x: end.x, y: end.y, elevation: end.elevation, level: end.level, width: end.width, height: end.height};
  for (const i of live) if (eligible(i, doc)) {
    const step = Math.max(2, scene.grid.size / 10);
    change(i.id, (old, r) => { if (old.st === "draft" || old.paused || old.asleep || !r) return null; const n = E.move(r, old, {token: {id: doc.id, name: doc.name, hidden: doc.hidden}, size: foot(scene, doc, end), path}, context(old, {id: doc.id, at}), step); return n && discreet(old, n); }).catch(e => { store.note("move", e.message); ui.notifications.warn(e.message); });
  }
  Hooks.callAll(`${ID}.tokens`, scene.id);
}
export function onRound(combat, changed) {
  if (!leads() || !("round" in changed)) return;
  const top = store.rounds()[combat.id] ?? 0; if (combat.round <= top) { if (combat.round < 1) store.round(combat.id, combat.round); return; }
  store.round(combat.id, combat.round); if (combat.round < 2) return;
  const scene = combat.scene?.id ?? canvas.scene?.id;
  // a round only asks. The GM's click makes it happen
  for (const i of store.items(scene)) if (i.cfg.rounds && i.st !== "draft" && !i.paused && i.due !== combat.round) queue(scene, async () => { const now = store.get(i.id); if (now) store.put({...now, due: combat.round}); });
}
/** Bring the scene back in line with the records, for example after a crash or when another GM takes over. */
export async function reconcile(scene) {
  if (!leads() || !scene) return;
  const p = store.pending();
  await queue(scene.id, async () => {
    if (p?.next?.scene === scene.id) { const now = plan(p.next); if (!operations(now, p.id).length && !now.trouble.length) { store.put(p.next); store.note("finished an interrupted save"); } else store.intend(null); }
    for (const i of store.items(scene.id)) { try { if (awake(i) || i.st === "draft" || i.asleep) await write(i, {anyway: true}); } catch (e) { store.note("reconcile", e.message); } }
  });
}
export function onSceneGone(scene) { if (leads()) for (const i of store.items(scene.id)) store.remove(i.id); }
export function boundTo(kind, id) { return store.items().filter(i => Object.values(i.bind).flat().some(b => b?.[kind] === id) || (i.links ?? []).some(l => l[kind] === id)); }
export const box = inst => { const ps = Object.values(inst.bind).flat().filter(Boolean).flatMap(b => b.polys ?? (b.path ? [b.path] : "x" in b ? [[b.x - 50, b.y - 50, b.x + 50, b.y + 50]] : [])); return ps.length ? bounds(ps) : null; };
