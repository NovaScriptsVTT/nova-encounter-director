/** What a revealed effect looks like as Foundry documents. Every document carries the ID of the encounter it belongs to. */
import {ID, file} from "./const.mjs";
import {bounds, inside} from "./geo.mjs";
export const STROKE = {crack: "#ffb347", gap: "#ff7a4d", danger: "#ff4d3d", safe: "#6dffa8", water: "#7fdcff", gas: "#c6ff5e", fire: "#ffd34d", ember: "#ff9a3d", void: "#c79bff", rune: "#8fe3ff", beam: "#fff3a0", light: "#ffe9a8", dark: "#8f9bb8", root: "#b6e06a", gold: "#ffd95e", sound: "#ffd0f0", spark: "#bfe9ff", steel: "#dfe8f2", stone: "#cdbfa8", decoy: "#ff8ad0"};
const px = scene => scene.grid.size < 75 ? "s" : scene.grid.size > 150 ? "l" : "m";
const round = v => Math.round(v * 10) / 10;
/** Foundry polygons cannot have holes, so a hole is joined to its outline by a hair-thin cut. */
export function keyholes(polys) {
  const size = p => { const b = bounds([p]); return b.w * b.h; }, sorted = [...polys].sort((a, b) => size(b) - size(a)), out = [];
  const signed = p => { let a = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1]; return a; };
  for (const p of sorted) {
    const host = out.find(o => inside([o.outer], p[0], p[1]));
    if (!host) { out.push({outer: p, path: [...p]}); continue; }
    let hole = [...p]; if (Math.sign(signed(p)) === Math.sign(signed(host.outer))) { hole = []; for (let i = p.length - 2; i >= 0; i -= 2) hole.push(p[i], p[i + 1]); }
    let best = [0, 0, Infinity]; for (let i = 0; i < host.path.length; i += 2) for (let j = 0; j < hole.length; j += 2) { const d = Math.hypot(host.path[i] - hole[j], host.path[i + 1] - hole[j + 1]); if (d < best[2]) best = [i, j, d]; }
    const [i, j] = best, turn = [...hole.slice(j), ...hole.slice(0, j), hole[j], hole[j + 1]]; host.path = [...host.path.slice(0, i + 2), ...turn, host.path[i], host.path[i + 1], ...host.path.slice(i + 2)];
  }
  return out;
}
/** The arrow heads of a line, so its direction reads without colour. */
function band(pts, w) {
  const l = [], r = [];
  for (let i = 0; i < pts.length; i += 2) {
    const dir = (a, b) => { const dx = pts[b] - pts[a], dy = pts[b + 1] - pts[a + 1], n = Math.hypot(dx, dy) || 1; return [dx / n, dy / n]; }, a = i > 0 ? dir(i - 2, i) : dir(i, i + 2), b = i < pts.length - 2 ? dir(i, i + 2) : a;
    let nx = -(a[1] + b[1]), ny = a[0] + b[0]; const n = Math.hypot(nx, ny) || 1; nx /= n; ny /= n; const k = w / 2 / Math.max(.4, nx * -a[1] + ny * a[0]);
    l.push(pts[i] + nx * k, pts[i + 1] + ny * k); r.unshift(pts[i] - nx * k, pts[i + 1] - ny * k);
  }
  return [...l, ...r];
}
export const lineArea = band;
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
export const spark = (pts, g) => { const out = []; for (let i = 0; i + 3 < pts.length; i += 2) { const [a, b, c, d] = pts.slice(i, i + 4), n = Math.max(2, Math.round(Math.hypot(c - a, d - b) / g * 2.5)), l = Math.hypot(c - a, d - b) || 1; for (let k = 0; k < n; k++) { const t = k / n, w = k ? g * .22 * (k % 2 ? 1 : -1) : 0; out.push(a + (c - a) * t - (d - b) / l * w, b + (d - b) * t + (c - a) / l * w); } } out.push(pts.at(-2), pts.at(-1)); return out; };

/** items: what the engine wants to show. Returns wanted documents, keyed. */
export function specs(scene, inst, items) {
  const out = new Map(), g = scene.grid.size, {alpha = 1, contrast = 1} = inst.cfg, add = (key, type, d) => { const sig = hash(JSON.stringify(d)); out.set(key, {type, sig, data: {...d, flags: {[ID]: {iid: inst.id, key, sig}}}}); };
  for (const it of items) {
    const levels = it.slot ? levelsOf(inst, it) : inst.levels ?? [], a = Math.min(1, it.alpha * alpha), art = it.slot && inst.art?.[it.slot]?.[it.fx];
    if (art) { add(it.key, "Tile", {texture: {src: art.src, anchorX: .5, anchorY: .5}, x: Math.round(art.x + art.w / 2), y: Math.round(art.y + art.h / 2), width: Math.round(art.w), height: Math.round(art.h), alpha: a, sort: 900, locked: true, elevation: it.bottom ?? 0, levels}); continue; }
    if (it.type === "mark") { const s = Math.round(g * .95 * it.size); add(it.key, "Tile", {texture: {src: file(`icons/${it.icon}.webp`), anchorX: .5, anchorY: .5}, x: Math.round(it.x), y: Math.round(it.y), width: s, height: s, alpha: a, sort: 950, locked: true, elevation: 0, levels}); continue; }
    const poly = (key, pts, x) => { const b = bounds([pts]); if (b.w < 1 || b.h < 1) return; add(key, "Drawing", {shape: {type: "p", width: round(b.w), height: round(b.h), points: pts.map((v, i) => round(i % 2 ? v - b.y : v - b.x))}, x: round(b.x), y: round(b.y), sort: 900, locked: true, elevation: it.bottom ?? 0, levels, ...x}); };
    const line = {strokeWidth: Math.max(2, Math.round(g * .045 * contrast)), strokeColor: STROKE[it.fx], strokeAlpha: Math.min(1, a * .95)}, fill = {fillType: 2, texture: file(`fx/${it.fx}-${px(scene)}.webp`), fillColor: "#ffffff", fillAlpha: Math.min(1, a * (contrast < 1 ? .75 : 1))};
    if (it.type === "line") { const pts = it.fx === "spark" ? spark(it.pts, g) : it.pts, w = g * ({beam: .22, spark: .2, steel: .4}[it.fx] ?? .3); poly(it.key, band(pts, w), {...fill, ...line, strokeWidth: Math.max(2, Math.round(g * .03))}); continue; }
    const ks = keyholes(it.polys);
    ks.forEach((k, i) => { const plain = k.path.length === k.outer.length; poly(`${it.key}#${i}`, k.path, {...fill, ...(plain ? line : {strokeWidth: 0})}); });
    if (ks.some(k => k.path.length !== k.outer.length)) it.polys.forEach((p, i) => poly(`${it.key}~${i}`, p, {fillType: 0, ...line}));
  }
  return out;
}
const levelsOf = (inst, it) => { const b = inst.bind[it.slot], z = Array.isArray(b) ? b[it.i] ?? b[0] : b; return z?.levels ?? inst.levels ?? []; };
export const ownDocs = (scene, iid) => ["drawings", "tiles", "walls"].flatMap(c => scene[c].filter(d => { const f = d.flags[ID]; return f?.key && (iid === undefined || f.iid === iid); }));
