/** The GM's private layer: outlines, previews, simulations and the drawing tool. It exists on this screen only. */
import {ID, file, t, el} from "./const.mjs";
import {STROKE, lineArea, spark, keyholes} from "./marks.mjs";
import {bounds, center} from "./geo.mjs";
let layer = null; const parts = {};
const root = () => { if (layer && !layer.destroyed && layer.parent) return layer; layer = canvas.interface.addChild(new PIXI.Container()); layer.eventMode = "none"; layer.zIndex = 900; for (const k of Object.keys(parts)) delete parts[k]; return layer; };
export function clear(name) { if (name) { parts[name]?.destroy({children: true}); delete parts[name]; } else { layer?.destroy({children: true}); layer = null; for (const k of Object.keys(parts)) delete parts[k]; } }
const box = name => { clear(name); return parts[name] = root().addChild(new PIXI.Container()); };
const color = c => Number.parseInt(c.slice(1), 16);
function label(to, text, x, y, size, fill = "#ffffff") {
  const T = foundry.canvas.containers.PreciseText, s = to.addChild(new T(text, T.getTextStyle({fontSize: size, fill, strokeThickness: 0}))); s.anchor.set(.5); s.position.set(x, y);
  const b = new PIXI.Graphics(); b.beginFill(0x0b0d14, .86).drawRoundedRect(x - s.width / 2 - size * .3, y - s.height / 2 - size * .08, s.width + size * .6, s.height + size * .16, size * .25).endFill(); to.addChildAt(b, to.children.length - 1);
}
function dashes(g, p, w, c, a, on, off, close = true) {
  for (const [lw, lc, la] of [[w * 2.1, 0x000000, .6 * a], [w, c, a]]) { g.lineStyle({width: lw, color: lc, alpha: la}); let left = on, draw = true; const n = p.length / 2;
    for (let i = 0; i < (close ? n : n - 1); i++) { let x = p[i * 2], y = p[i * 2 + 1]; const X = p[(i + 1) % n * 2], Y = p[(i + 1) % n * 2 + 1]; let d = Math.hypot(X - x, Y - y); const ux = (X - x) / (d || 1), uy = (Y - y) / (d || 1); while (d > .01) { const s = Math.min(d, left); if (draw) g.moveTo(x, y).lineTo(x + ux * s, y + uy * s); x += ux * s; y += uy * s; d -= s; left -= s; if (left <= .01) { draw = !draw; left = draw ? on : off; } } } }
}
const px = () => canvas.scene.grid.size < 75 ? "s" : canvas.scene.grid.size > 150 ? "l" : "m";
let ticket = {};
/** Paint effects the way the players will see them, but only here. */
export async function paint(name, items, {note = "", art = null} = {}) {
  const my = ticket[name] = {}, g = canvas.scene?.grid.size; if (!canvas.ready) return;
  const srcs = new Set(items.map(i => i.type === "mark" ? file(`icons/${i.icon}.webp`) : art?.[i.slot]?.[i.fx]?.src ?? file(`fx/${i.fx}-${px()}.webp`))), tex = Object.fromEntries(await Promise.all([...srcs].map(async s => [s, await foundry.canvas.loadTexture(s).catch(() => null)])));
  if (ticket[name] !== my || !canvas.ready) return; const c = box(name);
  for (const it of items) {
    if (it.type === "mark") { const s = c.addChild(new PIXI.Sprite(tex[file(`icons/${it.icon}.webp`)] ?? PIXI.Texture.WHITE)); s.anchor.set(.5); s.position.set(it.x, it.y); s.width = s.height = g * .95 * it.size; s.alpha = it.alpha * (it.gm ? .75 : 1); if (it.gm) { const r = c.addChild(new PIXI.Graphics()); dashes(r, square(it, g * .55 * it.size), g * .04, 0xffffff, .9, g * .15, g * .1); } continue; }
    const a = art?.[it.slot]?.[it.fx]; if (a) { const s = c.addChild(new PIXI.Sprite(tex[a.src])); s.position.set(a.x, a.y); s.width = a.w; s.height = a.h; s.alpha = it.alpha; continue; }
    const k = color(STROKE[it.fx]), m = c.addChild(new PIXI.Graphics()), T = tex[file(`fx/${it.fx}-${px()}.webp`)], polys = it.type === "line" ? [lineArea(it.fx === "spark" ? spark(it.pts, g) : it.pts, g * .3)] : keyholes(it.polys).map(q => q.path), edge = it.type === "line" ? polys : it.polys;
    for (const p of polys) { const b = bounds([p]); m.beginTextureFill({texture: T ?? PIXI.Texture.WHITE, alpha: (it.gm ? .45 : .95) * it.alpha, matrix: new PIXI.Matrix(1, 0, 0, 1, b.x, b.y)}).drawPolygon(p).endFill(); }
    for (const p of edge) it.gm ? dashes(m, p, g * .04, k, .9, g * .18, g * .12) : m.lineStyle(g * .045, k, .95).drawPolygon(p);
  }
  if (note) { const b = items.length ? bounds(items.flatMap(i => i.polys ?? (i.pts ? [i.pts] : [[i.x, i.y, i.x + 1, i.y + 1]]))) : null; if (b) label(c, note, b.x + b.w / 2, b.y - g * .4, g * .3, "#ffe45c"); }
}
const square = (p, r) => [p.x - r, p.y - r, p.x + r, p.y - r, p.x + r, p.y + r, p.x - r, p.y + r];
/** Quiet dashed outlines of marked places with their names. */
export function outline(name, binds, labels, {tint = 0x8fe3ff, alpha = .9, title = ""} = {}) {
  if (!canvas.ready) return; const c = box(name), g = canvas.scene.grid.size, m = c.addChild(new PIXI.Graphics()), w = Math.max(1.5, g * .03);
  for (const [k, b] of Object.entries(binds)) { const many = Array.isArray(b); (many ? b : [b]).forEach((q, i) => { if (!q) return; const text = labels ? `${labels[k] ?? k}${many ? ` ${i + 1}` : ""}` : "", s = Math.max(12, g * .2);
    if (q.polys) { q.polys.forEach(p => dashes(m, p, w, tint, alpha, g * .2, g * .13)); const o = center(q.polys); if (text) label(c, many && text.length * s * .5 > bounds(q.polys).w ? String(i + 1) : text, o.x, o.y, s); }
    else if (q.path) { dashes(m, q.path, w * 1.6, tint, alpha, g * .3, g * .1, false); for (let j = 0; j < q.path.length; j += 2) m.lineStyle(w, 0x000000, .8).beginFill(tint, 1).drawCircle(q.path[j], q.path[j + 1], g * .09).endFill(); if (text) label(c, text, q.path[0], q.path[1] - g * .3, s); }
    else if (q.wall) { const d = canvas.scene.walls.get(q.wall); if (d) { m.lineStyle(g * .12, tint, .8).moveTo(d.c[0], d.c[1]).lineTo(d.c[2], d.c[3]); if (text) label(c, text, (d.c[0] + d.c[2]) / 2, (d.c[1] + d.c[3]) / 2, s); } }
    else { m.lineStyle(w * 1.4, tint, alpha).drawCircle(q.x, q.y, g * .3).moveTo(q.x - g * .42, q.y).lineTo(q.x + g * .42, q.y).moveTo(q.x, q.y - g * .42).lineTo(q.x, q.y + g * .42); if (text) label(c, text, q.x, q.y - g * .5, s); } }); }
  if (title) { const all = Object.values(binds).flat().filter(Boolean).flatMap(q => q.polys ?? (q.path ? [q.path] : "x" in q ? [square(q, 1)] : [])); if (all.length) { const b = bounds(all); label(c, title, b.x + b.w / 2, b.y - g * .28, Math.max(12, g * .2), "#bfe9ff"); } }
}
export function rings(name, tokens) { if (!canvas.ready) return; const c = box(name), m = c.addChild(new PIXI.Graphics()), g = canvas.scene.grid.size; for (const q of tokens) m.lineStyle(g * .13, 0x000000, .8).drawRoundedRect(q.x - 2, q.y - 2, q.w + 4, q.h + 4, g * .1).lineStyle(g * .06, 0xffb347, 1).drawRoundedRect(q.x - 2, q.y - 2, q.w + 4, q.h + 4, g * .1); }

/* ---------- drawing ---------- */
let tool = null;
export const drawing = () => !!tool;
export const stop = () => tool?.(null);
/** Let the GM draw. mode: rect, poly, point, path. Resolves with points, or null when cancelled. Pan and zoom keep working. */
export function draw(mode, title) {
  stop(); if (!canvas.ready) return Promise.resolve(null);
  return new Promise(done => {
    const ends = new AbortController(), o = {capture: true, signal: ends.signal}, view = document.getElementById("board"), pts = []; let hover = null, down = null;
    const bar = document.body.appendChild(el("div", "ned-bar")); bar.setAttribute("role", "toolbar"); bar.setAttribute("aria-label", title);
    bar.append(el("strong", "", title), el("span", "", t(`Draw.${mode}`))); const button = (k, fn) => { const b = bar.appendChild(el("button", "", t(`Draw.${k}`))); b.type = "button"; b.dataset.draw = k; b.addEventListener("click", fn); return b; };
    const finish = v => { if (tool !== finish) return; tool = null; ends.abort(); bar.remove(); clear("tool"); document.body.classList.remove("ned-drawing"); done(v); };
    tool = finish; document.body.classList.add("ned-drawing");
    const full = () => { const out = [...pts]; for (let i = out.length - 2; i >= 2; i -= 2) if (Math.hypot(out[i] - out[i - 2], out[i + 1] - out[i - 1]) < 1) out.splice(i, 2); return out; };
    const end = () => { const p = full(); if (mode === "poly" && p.length >= 6 || mode === "path" && p.length >= 4) finish(p); else ui.notifications.warn(t(mode === "path" ? "Draw.needTwo" : "Draw.needThree")); };
    const back = () => { pts.splice(-2); show(); };
    if (mode === "poly" || mode === "path") { button("finish", end); button("back", back); } button("cancel", () => finish(null));
    const spot = e => { const p = canvas.canvasCoordinatesFromClient({x: e.clientX, y: e.clientY}); if (e.shiftKey || canvas.grid.isGridless) return {x: Math.round(p.x), y: Math.round(p.y)}; const M = CONST.GRID_SNAPPING_MODES, q = canvas.grid.getSnappedPoint(p, {mode: mode === "point" || mode === "path" ? M.CENTER | M.VERTEX | M.EDGE_MIDPOINT : M.VERTEX | M.EDGE_MIDPOINT | M.CENTER, resolution: 1}); return {x: Math.round(q.x), y: Math.round(q.y)}; };
    const corners = (a, b) => [a[0], a[1], b.x, a[1], b.x, b.y, a[0], b.y];
    function show() { const c = box("tool"), g = canvas.scene.grid.size, m = c.addChild(new PIXI.Graphics()), z = 1 / canvas.stage.scale.x, live = mode === "rect" && pts.length && hover ? corners(pts, hover) : [...pts, ...(hover ? [hover.x, hover.y] : [])];
      if (live.length >= 4) { if (mode === "rect" || mode === "poly") m.beginFill(0x8fe3ff, .18).drawPolygon(live).endFill(); dashes(m, live, 2.5 * z, 0x8fe3ff, 1, 12 * z, 6 * z, mode !== "path"); }
      for (let i = 0; i < live.length; i += 2) m.lineStyle(2 * z, 0x000000, .9).beginFill(i / 2 < pts.length / 2 ? 0xffe45c : 0xffffff, 1).drawCircle(live[i], live[i + 1], 6 * z).endFill();
      if (mode === "path") for (let i = 0; i < pts.length; i += 2) label(c, String(i / 2 + 1), pts[i], pts[i + 1] - 18 * z, Math.max(12 * z, g * .16)); }
    const mine = e => e.target === view && e.button === 0, eat = e => { e.stopImmediatePropagation(); e.preventDefault(); };
    window.addEventListener("pointermove", e => { if (e.target !== view && !down) return; hover = spot(e); show(); }, o);
    window.addEventListener("pointerdown", e => { if (!mine(e)) return; eat(e); hover = spot(e); down = {x: e.clientX, y: e.clientY}; if (mode === "rect") { if (!pts.length) pts.push(hover.x, hover.y); else down.second = true; } show(); }, o);
    window.addEventListener("pointerup", e => {
      if (e.button !== 0 || !down) return; eat(e); const far = Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8, p = spot(e), second = down.second; down = null; hover = p;
      if (mode === "rect") { if (!far && !second) return show(); if (Math.abs(p.x - pts[0]) < 4 || Math.abs(p.y - pts[1]) < 4) { ui.notifications.warn(t("Draw.tooSmall")); if (second) return; pts.length = 0; return show(); } return finish(corners(pts, p)); }
      if (mode === "point") return finish([p.x, p.y]);
      if (mode === "poly" && pts.length >= 6 && Math.hypot(p.x - pts[0], p.y - pts[1]) < 10 / canvas.stage.scale.x) return end();
      if (pts.length >= 400) return; pts.push(p.x, p.y); show();
    }, o);
    for (const k of ["click", "dblclick", "mousedown", "mouseup"]) window.addEventListener(k, e => { if (e.target === view && e.button === 0) eat(e); }, o);
    window.addEventListener("keydown", e => { if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; if (e.key === "Escape") { eat(e); finish(null); } else if (e.key === "Enter" && !e.target.closest?.(".ned-bar")) { eat(e); if (mode === "poly" || mode === "path") end(); } else if (e.key === "Backspace") { eat(e); back(); } }, o);
  });
}
