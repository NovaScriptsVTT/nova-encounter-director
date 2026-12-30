/**
 * The rules of an encounter, as plain data in and plain data out. Nothing in this file knows Foundry.
 * A recipe is data: states, what each state listens to, what the GM can choose, what everybody sees.
 * An encounter (instance) is one placed recipe: {id, recipe, bind, opt, cfg, st, vars, trig, cue, rev, hist}.
 */
import {holds, cut, center, bounds, step, sweep} from "./geo.mjs";

export const SCHEMA = 1, LIMIT = {hist: 20, states: 24, items: 60, depth: 8, zones: 24, loops: 24, bytes: 400000, points: 400};
export const KINDS = ["zone", "zones", "point", "points", "path", "door"];
export const FX = ["crack", "gap", "danger", "safe", "water", "gas", "fire", "ember", "void", "rune", "beam", "light", "dark", "root", "gold", "sound", "spark", "steel", "stone", "decoy"];
export const ICONS = ["cart", "alarm", "beacon", "gate", "valve", "portal", "rescue", "chase", "mirror", "goal", "hunter", "eye", "bell", "relay", "boss", "anchor", "voice", "brazier", "switch", "lock", "cannon", "weight", "symbol", "clue"];
export const SOUNDS = ["crack", "crash", "click", "alarm", "bell", "water", "hiss", "fire", "spark", "gate", "rumble", "choir", "chime", "thud", "wheel"];
const EVENTS = ["enter", "exit"], TONES = ["idle", "warn", "done", "safe"], CUTS = ["band", "half", "disc", "ring", "cone"];
const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
const fail = m => { throw new Error(m); };

/** A small random source with a seed, so a test gives the same result every time. */
export const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* ---------- looking things up ---------- */
const list = (inst, slot) => { const b = inst.bind[slot]; return b == null ? [] : Array.isArray(b) ? b : [b]; };
const size = (inst, slot) => { const b = inst.bind[slot]; return b == null ? 0 : b.path ? b.path.length / 2 : Array.isArray(b) ? b.length : 1; };
function env(recipe, inst, ctx, it) {
  const e = {recipe, inst, ctx: ctx ?? {tokens: [], grid: 100}, it, fuel: {left: 5000}};
  e.with = i => ({...e, it: i});
  return e;
}
export function value(x, e) {
  if (--e.fuel.left < 0) fail("This recipe takes too many steps.");
  if (x === null || typeof x !== "object") return x;
  if (Array.isArray(x)) return x.map(v => value(v, e));
  const [[k, a]] = Object.entries(x), two = () => a.map(v => value(v, e)), {vars} = e.inst;
  switch (k) {
    case "v": { const v = vars[a]; return "i" in x ? v?.[value(x.i, e)] : v; }
    case "opt": return e.inst.opt[a];
    case "it": return e.it;
    case "n": return size(e.inst, a);
    case "occ": return tokensIn(e, a).length;
    case "len": return (vars[a] ?? []).length;
    case "count": return (vars[a[0]] ?? []).filter(v => v === value(a[1], e)).length;
    case "sum": return (vars[a] ?? []).reduce((s, v) => s + Number(v), 0);
    case "same": { const [p, q] = a.map(n => vars[n] ?? []); return p.length === q.length && p.every((v, i) => v === q[i]); }
    case "begins": { const [p, q] = a.map(n => vars[n] ?? []); return p.every((v, i) => v === q[i]); }
    case "has": return (vars[a[0]] ?? []).includes(value(a[1], e));
    case "+": return two().reduce((p, q) => p + q);
    case "-": { const [p, q] = two(); return p - q; }
    case "*": return two().reduce((p, q) => p * q);
    case "%": { const [p, q] = two(); return q ? ((p % q) + q) % q : 0; }
    case "/": { const [p, q] = two(); return q ? Math.floor(p / q) : 0; }
    case "min": return Math.min(...two());
    case "max": return Math.max(...two());
    case "abs": return Math.abs(value(a, e));
    case "==": { const [p, q] = two(); return p === q; }
    case "!=": { const [p, q] = two(); return p !== q; }
    case "<": { const [p, q] = two(); return p < q; }
    case "<=": { const [p, q] = two(); return p <= q; }
    case ">": { const [p, q] = two(); return p > q; }
    case ">=": { const [p, q] = two(); return p >= q; }
    case "and": return a.every(v => value(v, e));
    case "or": return a.some(v => value(v, e));
    case "not": return !value(a, e);
    case "if": return value(value(a[0], e) ? a[1] : a[2], e);
    case "list": return String(value(a, e) ?? "").split(/[^0-9]+/).filter(Boolean).map(n => Number(n) - 1).slice(0, 24);
    case "match": { const [p, q] = a.map(n => vars[n] ?? []); let i = 0; while (i < q.length && p[i] === q[i]) i++; return i; }
    case "grow": return grow(e, a);
    case "apart": return apart(a.map(z => tokensIn(e, z).map(t => t.id)));
    case "steps": return steps(vars[a[0]] ?? [], value(a[1], e), a[2] ? vars[a[2]] ?? [] : []);
  }
  return fail(`Unknown word in a recipe: ${k}`);
}
/** Can every zone have a token of its own? */
function apart(groups, used = new Set()) {
  if (!groups.length) return true;
  const [first, ...rest] = groups;
  return first.some(id => !used.has(id) && apart(rest, new Set([...used, id])));
}
/** One step of spreading: every free place next to a set one becomes set. [row, zones, blocked, reach in squares] */
function grow(e, [row, slot, blocked, reach]) {
  const {vars} = e.inst, on = vars[row] ?? [], shut = vars[blocked] ?? [], bs = list(e.inst, slot).map(z => bounds(z.polys)), far = value(reach, e) * e.ctx.grid;
  const gap = (a, b) => Math.hypot(Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w), Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h));
  return bs.map((b, i) => !!on[i] || (!shut[i] && bs.some((c, j) => on[j] && gap(b, c) <= far + 1e-6)));
}
/** Distance along a row of numbered places from i to the nearest one that is set, not going through blocked places. */
function steps(row, i, blocked) {
  for (let d = 0; d < Math.max(row.length, 1); d++) for (const s of [-1, 1]) {
    const j = i + s * d; if (!row[j]) continue;
    let open = true; for (let k = i; k !== j; k += Math.sign(j - i)) if (blocked[k]) open = false;
    if (open) return d;
  }
  return 99;
}
const place = (e, slot, i) => { const b = e.inst.bind[slot]; if (!b) return null; if (b.path) return step(b.path, i ?? 0); if (Array.isArray(b)) { const q = b[i ?? 0]; return q ? q.polys ? center(q.polys) : q : null; } return b.polys ? center(b.polys) : b; };
const aim = (e, c, o) => { if (!c.to) return 0; const q = place(e, c.to, c.ti === undefined ? undefined : value(c.ti, e)); return q ? Math.atan2(q.y - o.y, q.x - o.x) * 180 / Math.PI : 0; };
/** Turn a zone word into real outlines. "span", {in:"rooms", i:…}, or a piece cut out of a zone. */
export function zone(e, z) {
  if (typeof z === "string") z = {in: z};
  const b = e.inst.bind[z.in]; if (!b) return null;
  const base = Array.isArray(b) ? b["i" in z ? value(z.i, e) : e.it ?? 0] : b;
  if (!base?.polys || !z.cut) return base?.polys ? base : null;
  const g = e.ctx.grid, c = z.cut, num = k => c[k] === undefined ? undefined : value(c[k], e), px = k => c[k] === undefined ? undefined : num(k) * g;
  const o = c.at ? place(e, c.at, c.ai === undefined ? undefined : num("ai")) ?? center(base.polys) : center(base.polys), B = bounds(base.polys), unit = Math.max(B.w, B.h) / 100;
  // lengths ending in "p" are per cent of the zone, so a boss pattern fits an arena of any size
  const len = k => c[k + "p"] === undefined ? px(k) : num(k + "p") * unit;
  return {...base, polys: cut(base.polys, {t: c.t, a: aim(e, c, o) + (num("a") ?? 0), spread: num("spread"), one: c.one, w: len("w"), off: len("off"), r: len("r"), r0: len("r0")}, o)};
}
export function tokensIn(e, z, all = false) { const q = zone(e, z); return q ? e.ctx.tokens.filter(t => (all || t.ok) && holds(q, t)) : []; }

const slotOf = z => typeof z === "string" ? z : z?.in;
/* ---------- making and moving ---------- */
export function create(recipe, {id, bind = {}, opt = {}, cfg = {}, name, seed = 1, scene = null}) {
  const o = Object.fromEntries((recipe.opts ?? []).map(q => [q.key, opt[q.key] ?? clone(q.def)]));
  return {id, v: SCHEMA, recipe: recipe.id, rr: recipe.rev, scene, name: name || recipe.name, bind: clone(bind), opt: o, seed, st: "draft", vars: {}, trig: null, cue: null, cues: 0, said: "", shown: false, paused: false, due: null, rev: 0, hist: [], links: [],
    cfg: {filter: "party", vol: .6, audience: "players", again: false, rounds: false, alpha: 1, size: 1, angle: 0, contrast: 1, warning: recipe.warning ?? "", ...cfg}};
}
/** What is still missing before this can be armed. */
export function missing(recipe, inst) {
  const out = [];
  for (const s of recipe.slots) {
    const n = size(inst, s.key), min = s.min ?? (s.optional ? 0 : 1);
    if (n < min || (s.max && n > s.max)) out.push({key: s.key, label: s.label, need: min, have: n});
  }
  return out;
}
const snap = (inst, label) => ({label, st: inst.st, vars: clone(inst.vars), trig: clone(inst.trig), shown: inst.shown, said: inst.said});
const push = (inst, label) => { inst.hist = [...inst.hist, snap(inst, label)].slice(-LIMIT.hist); };
const state = (recipe, inst) => recipe.states[inst.st];
const live = inst => !["draft"].includes(inst.st);

const say = (text, e) => String(text).replace(/\{(n|name|v:\w+|t:\w+)\}/g, (_, k) => k.startsWith("t:") ? e.ctx.tokens.find(t => t.id === e.inst.vars[k.slice(2)]?.[e.it])?.name ?? "?" : k === "n" ? (e.it ?? 0) + 1 : k === "name" ? e.inst.name : e.inst.vars[k.slice(2)] ?? "");
function act(actions, e, depth = 0) {
  if (depth > LIMIT.depth) fail("This recipe is nested too deeply.");
  const {inst} = e, {vars} = inst;
  for (const a of actions ?? []) {
    if (--e.fuel.left < 0) fail("This recipe takes too many steps.");
    if (a.if !== undefined && !value(a.if, e)) continue;
    if (a.set) for (const [k, x] of Object.entries(a.set)) vars[k] = clone(value(x, e));
    if (a.put) { const [k, i, x] = a.put; vars[k] = [...(vars[k] ?? [])]; const at = value(i, e); if (Number.isInteger(at) && at >= 0 && at < 200) vars[k][at] = value(x, e); }
    if (a.push) { const [k, x] = a.push; vars[k] = [...(vars[k] ?? []), value(x, e)].slice(-60); }
    if (a.drop) vars[a.drop] = (vars[a.drop] ?? []).slice(1);
    if (a.take) { const [k, x] = a.take, v = value(x, e); vars[k] = (vars[k] ?? []).filter(q => q !== v); }
    if (a.spin) { const q = vars[a.spin] ?? []; vars[a.spin] = [...q.slice(1), ...q.slice(0, 1)]; }
    if (a.fill) { const [k, n, x] = a.fill; vars[k] = Array.from({length: Math.min(200, value(n, e))}, () => value(x, e)); }
    if (a.mix) { const r = random(inst.seed + inst.rev * 7919 + (vars[a.mix[0]]?.length ?? 0)), n = value(a.mix[1], e), row = Array.from({length: n}, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [row[i], row[j]] = [row[j], row[i]]; } vars[a.mix[0]] = row.slice(0, a.mix[2] === undefined ? n : value(a.mix[2], e)); }
    if (a.pick) { const r = random(inst.seed + inst.rev * 104729 + 13); vars[a.pick[0]] = Array.from({length: value(a.pick[1], e)}, () => Math.floor(r() * value(a.pick[2], e))); }
    if (a.chain) vars[a.chain.into] = chain(e, a.chain);
    if (a.cue !== undefined) { const t = say(a.cue === "$warning" ? inst.cfg.warning : a.cue, e); if (t) inst.said = t; if (t) inst.cue = {n: ++inst.cues, text: t, snd: a.snd ?? null}; }
    else if (a.snd) inst.cue = {n: ++inst.cues, text: "", snd: a.snd};
    if (a.each !== undefined) { const n = Math.min(LIMIT.loops, typeof a.each === "string" ? size(inst, a.each) : value(a.each, e)); for (let i = 0; i < n; i++) act(a.do, e.with(i), depth + 1); }
    else if (a.do) act(a.do, e, depth + 1);
    if (a.go) inst.st = a.go;
  }
}
/** Lightning: from a point to the nearest visible token in range, then on to the next one. */
function chain(e, c) {
  const from = place(e, c.from), range = value(c.range, e) * e.ctx.grid, max = Math.min(12, value(c.max, e)), out = []; let p = from;
  const free = new Map(e.ctx.tokens.filter(t => t.ok && !t.hidden).map(t => [t.id, {x: t.x + t.w / 2, y: t.y + t.h / 2}]));
  while (p && out.length < max) {
    let best = null; for (const [id, q] of free) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d <= range && (!best || d < best.d - 1e-6 || (Math.abs(d - best.d) <= 1e-6 && id < best.id))) best = {id, d, q}; }
    if (!best) break; out.push(best.id); free.delete(best.id); p = best.q;
  }
  return out;
}
const change = (inst, label) => { const n = clone(inst); push(n, label); n.cue = null; n.rev++; n.due = null; return n; };

export function arm(recipe, inst, ctx) {
  const m = missing(recipe, inst); if (m.length) fail(`Still missing: ${m.map(x => x.label).join(", ")}`);
  if (inst.st !== "draft") fail("This encounter is armed already.");
  const n = change(inst, "Armed"); n.vars = clone(recipe.vars ?? {}); n.shown = n.cfg.audience === "players"; n.st = recipe.start; n.paused = false;
  act(recipe.setup, env(recipe, n, ctx)); n.cue = null; n.said = ""; return n;
}
/** Feed one event: {type, key, i, token: {id, name, hidden}}. Returns the new encounter, or null when nothing listens. */
export function fire(recipe, inst, ev, ctx) {
  if (inst.paused || !live(inst)) return null;
  for (const r of state(recipe, inst)?.on ?? []) {
    if (r.on !== ev.type || (ev.key && JSON.stringify(r.in) !== ev.key)) continue;
    const e = env(recipe, inst, ctx, ev.i); if (r.i !== undefined && value(r.i, e) !== ev.i) continue;
    if (r.if !== undefined && !value(r.if, e)) continue;
    const n = change(inst, r.label ?? (ev.type === "enter" ? "Someone entered" : "Someone left"));
    if (ev.token) n.trig = {id: ev.token.id, name: ev.token.name, hidden: !!ev.token.hidden};
    if (r.go) n.st = r.go; act(r.do, env(recipe, n, ctx, ev.i));
    return n;
  }
  return null;
}
/** What this encounter listens to right now: [{key, slot, i, zone}] */
export function ears(recipe, inst, ctx) {
  if (inst.paused || !live(inst)) return [];
  const out = [], seen = new Set();
  for (const r of state(recipe, inst)?.on ?? []) {
    const slot = slotOf(r.in), one = typeof r.in === "object" && "i" in r.in, many = Array.isArray(inst.bind[slot]) && !one, n = many ? inst.bind[slot].length : 1, key = JSON.stringify(r.in);
    for (let i = 0; i < n; i++) { if (seen.has(key + i)) continue; seen.add(key + i); const e = env(recipe, inst, ctx, i), z = zone(e, r.in); if (z?.polys.length) out.push({key, slot, i: one ? value(r.in.i, e) : i, zone: z}); }
  }
  return out;
}
/** One finished movement of one token. Everything it touched happens in the order it was touched. ctx already holds the token where it ended. */
export function move(recipe, inst, {token, size: box, path}, ctx, stride) {
  let now = inst, t = 0; const label = [];
  for (let guard = 0; guard < 40; guard++) {
    let first = null;
    for (const ear of ears(recipe, now, ctx)) for (const hit of sweep(ear.zone, box, path, stride)) {
      if (hit.at <= t + 1e-9 || first && hit.at >= first.at) continue;
      const next = fire(recipe, now, {type: hit.type, key: ear.key, i: ear.i, token}, ctx); if (next) first = {at: hit.at, next};
    }
    if (!first) break;
    const cue = first.next.cue ?? now.cue; label.push(first.next.hist.at(-1)?.label); now = first.next; if (now !== inst && cue) now.cue = cue; t = first.at;
  }
  if (now === inst) return null;
  // one movement is one step back
  now.hist = [...inst.hist, {...snap(inst, label[0])}].slice(-LIMIT.hist); now.rev = inst.rev + 1; return now;
}
/** The buttons the GM has now. */
export function choices(recipe, inst, ctx) {
  if (!live(inst)) return [];
  const out = [];
  for (const [ci, c] of (state(recipe, inst)?.choices ?? []).entries()) {
    const n = c.each === undefined ? 1 : typeof c.each === "string" ? size(inst, c.each) : value(c.each, env(recipe, inst, ctx));
    for (let i = 0; i < Math.min(n, LIMIT.loops); i++) {
      const e = env(recipe, inst, ctx, c.each === undefined ? undefined : i); if (c.if !== undefined && !value(c.if, e)) continue;
      const hit = c.risk ? c.risk.flatMap(z => (c.riskEach ? Array.from({length: size(inst, slotOf(z))}, (_, k) => k) : [e.it]).flatMap(k => tokensIn(e.with(k), z, true))) : [];
      out.push({id: c.id, i: c.each === undefined ? null : i, label: say(c.label, e), hint: c.hint ? say(c.hint, e) : "", main: !!c.main, beat: !!c.beat, risk: !!c.risk, hit: uniq(hit)});
    }
  }
  return out;
}
const uniq = ts => [...new Map(ts.map(t => [t.id, t])).values()];
export function choose(recipe, inst, id, i, ctx) {
  if (inst.paused) fail("This encounter is paused.");
  const open = choices(recipe, inst, ctx).find(c => c.id === id && (c.i ?? null) === (i ?? null)); if (!open) fail("This choice is not open any more. Look again.");
  const c = state(recipe, inst).choices.find(q => q.id === id && (q.if === undefined || value(q.if, env(recipe, inst, ctx, i ?? undefined)))), n = change(inst, open.label), e = env(recipe, n, ctx, i ?? undefined);
  if (c.go) n.st = c.go; act(c.do, e); if (c.fresh) n.trig = null;
  return n;
}
/** One step back. Sounds that were heard and words that were read cannot be taken back. */
export function undo(inst) {
  const last = inst.hist.at(-1); if (!last) fail("There is nothing to undo.");
  return {...clone(inst), st: last.st, vars: clone(last.vars), trig: clone(last.trig), shown: last.shown, said: last.said, hist: clone(inst.hist.slice(0, -1)), cue: null, due: null, rev: inst.rev + 1, paused: false};
}
/** Back to the setup, not armed. The setup itself stays. */
export const reset = inst => ({...clone(inst), st: "draft", vars: {}, trig: null, cue: null, due: null, shown: false, said: "", paused: false, hist: [], rev: inst.rev + 1});
export const again = (recipe, inst, ctx) => { if (!inst.cfg.again || state(recipe, inst)?.tone !== "done" && state(recipe, inst)?.tone !== "safe") fail("This encounter cannot be armed again yet."); const n = arm(recipe, {...reset(inst), hist: clone(inst.hist)}, ctx); n.hist = [...inst.hist, snap(inst, "Armed again")].slice(-LIMIT.hist); return n; };
export const show = inst => { const n = change(inst, "Shown to players"); n.shown = true; if (inst.said) n.cue = {n: ++n.cues, text: inst.said, snd: null}; return n; };
export const setPaused = (inst, on) => ({...clone(inst), paused: on, rev: inst.rev + 1});

/* ---------- what there is to see ---------- */
/** Everything the players may see in this state, as plain shapes with stable keys. */
export function present(recipe, inst, ctx) {
  if (!live(inst)) return [];
  const out = [];
  for (const [k, s] of (state(recipe, inst)?.show ?? []).entries()) {
    const n = s.each === undefined ? 1 : typeof s.each === "string" ? size(inst, s.each) : value(s.each, env(recipe, inst, ctx));
    for (let i = 0; i < Math.min(n, LIMIT.loops); i++) {
      const e = env(recipe, inst, ctx, s.each === undefined ? undefined : i); if (s.if !== undefined && !value(s.if, e)) continue;
      const key = `${s.key ?? `${s.fx ?? s.icon}${k}`}${s.each === undefined ? "" : `.${i}`}`;
      if (s.z) { const z = zone(e, s.z); if (z?.polys.length) out.push({key, type: "area", fx: s.fx, polys: z.polys, ring: s.z.cut?.t === "ring" && z.polys.length === 2, alpha: s.alpha ?? 1, bottom: z.bottom ?? null, slot: slotOf(s.z), i: e.it ?? 0, danger: !!s.danger, gm: !!s.gm}); }
      else if (s.at) { const p = place(e, s.at, s.i === undefined ? e.it : value(s.i, e)); if (p) out.push({key, type: "mark", icon: s.icon, x: p.x + (s.dx ?? 0) * e.ctx.grid, y: p.y + (s.dy ?? 0) * e.ctx.grid, size: s.size ?? 1, alpha: s.alpha ?? 1, gm: !!s.gm}); }
      else if (s.path) { const p = inst.bind[s.path]?.path; if (p) { const a = Math.max(0, s.from === undefined ? 0 : value(s.from, e)), b = Math.min(p.length / 2 - 1, s.to === undefined ? 99 : value(s.to, e)); if (b > a) out.push({key, type: "line", fx: s.fx, pts: p.slice(a * 2, b * 2 + 2), alpha: s.alpha ?? 1, gm: !!s.gm}); } }
      else if (s.bolt) { const a = place(e, s.from), pts = [a.x, a.y]; for (const id of (inst.vars[s.bolt] ?? []).slice(0, s.upto === undefined ? 99 : value(s.upto, e))) { const t = e.ctx.tokens.find(q => q.id === id); if (t) pts.push(t.x + t.w / 2, t.y + t.h / 2); } if (pts.length > 2) out.push({key, type: "line", fx: s.fx, pts, alpha: s.alpha ?? 1, gm: !!s.gm}); }
    }
  }
  return out;
}
/** What should be held on the map in this state: doors {id, to} and temporary barriers {pts}. clear is the zone that must be empty first. */
export function wants(recipe, inst, ctx) {
  if (!live(inst)) return [];
  const s = state(recipe, inst), e = env(recipe, inst, ctx), out = [], zoneOf = z => z ? zone(e, z) : null;
  for (const d of s?.doors ?? []) if (inst.bind[d.door]?.wall && (d.if === undefined || value(d.if, e))) out.push({key: `d.${inst.bind[d.door].wall}`, kind: "door", id: inst.bind[d.door].wall, to: d.to, clear: zoneOf(d.clear)});
  for (const w of s?.walls ?? []) if (inst.bind[w.path]?.path && (w.if === undefined || value(w.if, e))) out.push({key: `w.${w.path}`, kind: "wall", pts: inst.bind[w.path].path, clear: zoneOf(w.clear)});
  for (const [i, l] of (inst.links ?? []).entries()) if (l.in.includes(inst.st)) out.push(l.kind === "door" ? {key: `d.${l.wall}`, kind: "door", id: l.wall, to: l.to, clear: l.zone ? zone(e, l.zone) : null} : {key: `l.${i}`, kind: "wall", pts: l.path, clear: null});
  return out;
}
/** Tokens in the marked danger, for the GM only. */
export function affected(recipe, inst, ctx) {
  if (!live(inst)) return [];
  return uniq((state(recipe, inst)?.show ?? []).filter(s => s.z && s.danger).flatMap(s => {
    const n = s.each === undefined ? 1 : typeof s.each === "string" ? size(inst, s.each) : value(s.each, env(recipe, inst, ctx));
    return Array.from({length: Math.min(n, LIMIT.loops)}, (_, i) => env(recipe, inst, ctx, s.each === undefined ? undefined : i)).filter(e => s.if === undefined || value(s.if, e)).flatMap(e => { const out = s.but ? new Set(tokensIn(e, s.but, true).map(t => t.id)) : null; return tokensIn(e, s.z, true).filter(t => !out?.has(t.id)); });
  }));
}
export function status(recipe, inst, ctx = null) {
  if (inst.st === "draft") return {label: "Ready to arm", tone: "idle", note: "", prompt: ""};
  const s = state(recipe, inst), e = env(recipe, inst, ctx);
  return {label: s.label, tone: s.tone ?? "idle", note: s.note ? say(s.note, e) : "", prompt: s.prompt ? say(s.prompt, e) : "", read: (s.read ?? []).map(r => ({label: r[0], value: fmt(value(r[1], e))}))};
}
const fmt = v => Array.isArray(v) ? v.map(x => typeof x === "number" ? x + 1 : x === true ? "yes" : x === false ? "no" : x).join(", ") || "none" : v === true ? "yes" : v === false ? "no" : String(v ?? "");

/* ---------- checking data from outside ---------- */
const BAD = new Set(["__proto__", "constructor", "prototype"]), WORDS = new Set(["v", "opt", "it", "n", "occ", "len", "count", "sum", "same", "begins", "has", "+", "-", "*", "%", "/", "min", "max", "abs", "==", "!=", "<", "<=", ">", ">=", "and", "or", "not", "if", "apart", "steps", "list", "match", "grow"]);
const ACTS = new Set(["if", "set", "put", "push", "fill", "mix", "pick", "drop", "take", "spin", "chain", "cue", "snd", "each", "do", "go"]);
/** Throws with a readable reason when a recipe is not safe or not complete. */
export function check(r) {
  if (!r || typeof r !== "object" || Array.isArray(r)) fail("This is not a recipe.");
  if (JSON.stringify(r).length > LIMIT.bytes) fail("This recipe is too large.");
  const walk = (v, d = 0) => { if (d > 24) fail("This recipe is nested too deeply."); if (typeof v === "string") { if (v.length > 2000) fail("A text in this recipe is too long."); return; } if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { if (BAD.has(k)) fail(`The word "${k}" is not allowed in a recipe.`); walk(x, d + 1); } else if (typeof v === "number" && !Number.isFinite(v)) fail("A number in this recipe is not valid."); };
  walk(r);
  const only = (o, keys, where) => { for (const k of Object.keys(o)) if (!keys.includes(k)) fail(`Unknown field "${k}" in ${where}.`); };
  only(r, ["schema", "id", "rev", "name", "cat", "pitch", "warning", "slots", "opts", "vars", "setup", "start", "states", "guide", "look", "base", "tier"], "the recipe");
  if (r.schema !== SCHEMA) fail(`This recipe uses format ${r.schema}, but this version reads format ${SCHEMA}.`);
  if (!/^[A-Za-z0-9][\w-]{0,40}$/.test(r.id ?? "")) fail("The recipe needs a valid ID."); if (!Number.isInteger(r.rev)) fail("The recipe needs a revision number."); if (!r.name) fail("The recipe needs a name.");
  const slots = new Map(); if (!Array.isArray(r.slots) || r.slots.length > 16) fail("The recipe needs a list of places to mark.");
  for (const s of r.slots) { only(s, ["key", "label", "kind", "optional", "min", "max", "hint"], "a place"); if (!KINDS.includes(s.kind)) fail(`"${s.kind}" is not a kind of place.`); if (!/^\w{1,30}$/.test(s.key) || slots.has(s.key)) fail(`The place "${s.key}" needs its own short key.`); if ((s.max ?? 0) > LIMIT.zones) fail("Too many zones."); slots.set(s.key, s); }
  for (const o of r.opts ?? []) { only(o, ["key", "label", "type", "def", "min", "max", "choices", "hint"], "an option"); if (!["number", "text", "choice", "yes"].includes(o.type)) fail("An option has an unknown type."); }
  const names = Object.keys(r.states ?? {}); if (!names.length || names.length > LIMIT.states) fail("The recipe needs between 1 and 24 states."); if (!r.states[r.start]) fail("The start state does not exist.");
  const slot = (k, where) => { if (!slots.has(k)) fail(`${where} uses the place "${k}", which does not exist.`); };
  const ex = (x, d = 0) => { if (d > 14) fail("A condition is nested too deeply."); if (x === null || typeof x !== "object") return; if (Array.isArray(x)) return x.forEach(v => ex(v, d + 1)); const ks = Object.keys(x), k = ks[0]; if (!WORDS.has(k) || ks.some((q, i) => i && !(k === "v" && q === "i"))) fail(`Unknown word in a recipe: ${ks.find(q => !WORDS.has(q)) ?? k}`); if (k === "n") return slot(x.n, "A count"); if (k === "occ") return zn(x.occ); if (k === "apart") return x.apart.forEach(zn); if (["v", "opt", "len", "sum", "same", "begins", "match"].includes(k)) { if (k === "v" && "i" in x) ex(x.i, d + 1); return; } if (["count", "has"].includes(k)) return ex(x[k][1], d + 1); if (k === "steps") return ex(x.steps[1], d + 1); if (k === "grow") { slot(x.grow[1], "Spreading"); return ex(x.grow[3], d + 1); } ex(x[k], d + 1); };
  const zn = z => { if (typeof z === "string") return slot(z, "A zone"); only(z, ["in", "i", "cut"], "a zone"); slot(z.in, "A zone"); if ("i" in z) ex(z.i); if (z.cut) { only(z.cut, ["t", "at", "ai", "to", "ti", "a", "spread", "one", "w", "wp", "off", "offp", "r", "rp", "r0", "r0p"], "a cut"); if (!CUTS.includes(z.cut.t)) fail("Unknown cut."); if (z.cut.at) slot(z.cut.at, "A cut"); if (z.cut.to) slot(z.cut.to, "A cut"); for (const [k, v] of Object.entries(z.cut)) if (!["t", "at", "to", "one"].includes(k)) ex(v); } };
  const go = (g, w) => { if (g !== undefined && !r.states[g]) fail(`${w} leads to the state "${g}", which does not exist.`); };
  const ac = (as, d = 0) => { if (d > LIMIT.depth) fail("Actions are nested too deeply."); if (as === undefined) return; if (!Array.isArray(as) || as.length > LIMIT.items) fail("Too many actions."); for (const a of as) { for (const k of Object.keys(a)) if (!ACTS.has(k)) fail(`Unknown action: ${k}`); if ("if" in a) ex(a.if); if (a.set) Object.values(a.set).forEach(v => ex(v)); if (a.put) { ex(a.put[1]); ex(a.put[2]); } if (a.push) ex(a.push[1]); if (a.snd && !SOUNDS.includes(a.snd)) fail(`Unknown sound: ${a.snd}`); if (a.chain) { slot(a.chain.from, "Lightning"); ex(a.chain.range); ex(a.chain.max); } if (typeof a.each === "string") slot(a.each, "A loop"); go(a.go, "An action"); if ("do" in a) ac(a.do, d + 1); } };
  ac(r.setup);
  const goes = new Set([r.start]);
  for (const [n, s] of Object.entries(r.states)) {
    only(s, ["label", "tone", "note", "prompt", "on", "choices", "show", "doors", "walls", "read"], `the state "${n}"`); if (s.tone && !TONES.includes(s.tone)) fail(`Unknown tone: ${s.tone}`); if (!s.label) fail(`The state "${n}" needs a name.`);
    for (const l of [s.on, s.choices, s.show]) if (l && (!Array.isArray(l) || l.length > LIMIT.items)) fail("Too many entries in a state.");
    for (const q of s.on ?? []) { only(q, ["on", "in", "i", "if", "do", "go", "label", "manual"], "a trigger"); if (!EVENTS.includes(q.on)) fail(`Unknown trigger: ${q.on}`); zn(q.in); if ("if" in q) ex(q.if); ac(q.do); go(q.go, "A trigger"); if (q.go) goes.add(q.go); }
    const ids = new Set(); for (const c of s.choices ?? []) { only(c, ["id", "label", "hint", "each", "if", "do", "go", "main", "risk", "riskEach", "fresh", "beat"], "a choice"); if (ids.has(c.id) && c.if === undefined) fail(`Two choices share the ID "${c.id}".`); ids.add(c.id); if (!c.label) fail("A choice needs a label."); if ("if" in c) ex(c.if); if (typeof c.each === "string") slot(c.each, "A choice"); (c.risk ?? []).forEach(zn); ac(c.do); go(c.go, "A choice"); if (c.go) goes.add(c.go); }
    for (const v of s.show ?? []) { only(v, ["fx", "z", "at", "icon", "i", "path", "from", "to", "bolt", "upto", "each", "if", "alpha", "size", "dx", "dy", "danger", "key", "gm", "but"], "a picture"); if (v.fx && !FX.includes(v.fx)) fail(`Unknown look: ${v.fx}`); if (v.icon && !ICONS.includes(v.icon)) fail(`Unknown marker: ${v.icon}`); if (v.z) zn(v.z); if (v.but) zn(v.but); if (v.at) slot(v.at, "A marker"); if (v.path) slot(v.path, "A line"); if ("if" in v) ex(v.if); if (!v.z && !v.at && !v.path && !v.bolt) fail("A picture needs a place."); }
    for (const d of s.doors ?? []) { only(d, ["door", "to", "if", "clear"], "a door"); slot(d.door, "A door"); if (!["open", "closed", "locked"].includes(d.to)) fail("Unknown door state."); if (d.clear) zn(d.clear); if (d.if) ex(d.if); } for (const w of s.walls ?? []) { only(w, ["path", "if", "clear"], "a barrier"); slot(w.path, "A barrier"); if (w.clear) zn(w.clear); }
    const inner = as => as?.forEach(a => { if (a.go) goes.add(a.go); inner(a.do); }); [...(s.on ?? []), ...(s.choices ?? [])].forEach(q => inner(q.do));
  }
  const lost = names.filter(n => !goes.has(n)); if (lost.length) fail(`No step leads to: ${lost.join(", ")}`);
  return r;
}
/** Check places that came from a file or a drawing. */
export function checkBind(recipe, bind) {
  const num = v => Number.isFinite(v) && Math.abs(v) < 1e6 || fail("A point is not valid."), zn = z => { if (!Array.isArray(z?.polys) || !z.polys.length) fail("A zone has no outline."); for (const p of z.polys) { if (p.length < 6 || p.length > LIMIT.points * 2 || p.length % 2) fail("A zone needs three or more corners."); p.forEach(num); } }, pt = p => { num(p?.x); num(p?.y); };
  const known = Object.fromEntries(recipe.slots.map(s => [s.key, s]));
  for (const [k, b] of Object.entries(bind)) { const s = known[k]; if (!s) fail(`This recipe has no place called "${k}".`); if (b == null) continue; if (s.kind === "zone") zn(b); else if (s.kind === "zones") { if (!Array.isArray(b) || b.length > LIMIT.zones) fail("Too many zones."); b.forEach(zn); } else if (s.kind === "point") pt(b); else if (s.kind === "points") b.forEach(pt); else if (s.kind === "path") { if (!Array.isArray(b.path) || b.path.length < 4 || b.path.length > LIMIT.points * 2) fail("A path needs two or more points."); b.path.forEach(num); } }
  return bind;
}
