/** Plain geometry. No Foundry in here, so the rules can be tested without it. A zone is {polys: [[x,y,x,y…]], bottom, top}; overlapping outlines cut holes. */
const EPS = 1e-6;
export const bounds = polys => {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const p of polys) for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); }
  return {x: a, y: b, w: c - a, h: d - b};
};
export const center = polys => { const b = bounds(polys); return {x: b.x + b.w / 2, y: b.y + b.h / 2}; };
export function inside(polys, x, y) {
  let hit = false;
  for (const p of polys) for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const yi = p[i + 1], yj = p[j + 1];
    if ((yi > y) !== (yj > y) && x < (p[j] - p[i]) * (y - yi) / (yj - yi) + p[i]) hit = !hit;
  }
  return hit;
}
/** Does the line from a to b touch the inside of the rectangle? */
function cuts(ax, ay, bx, by, r) {
  let t0 = 0, t1 = 1; const dx = bx - ax, dy = by - ay;
  for (const [p, q] of [[-dx, ax - r.x], [dx, r.x + r.w - ax], [-dy, ay - r.y], [dy, r.y + r.h - ay]]) {
    if (Math.abs(p) < EPS) { if (q <= EPS) return false; continue; }
    const t = q / p; if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    if (t0 >= t1 - EPS) return false;
  }
  return true;
}
/** A footprint counts as inside when it overlaps the zone. The footprint is drawn in a little, so touching an edge is not enough. */
export function overlaps(polys, r, inset = .12) {
  const m = Math.min(r.w, r.h) * inset, q = {x: r.x + m, y: r.y + m, w: r.w - 2 * m, h: r.h - 2 * m};
  if (inside(polys, q.x + q.w / 2, q.y + q.h / 2)) return true;
  for (const p of polys) for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (cuts(p[j], p[j + 1], p[i], p[i + 1], q)) return true;
  return false;
}
export const reaches = (zone, elevation) => elevation >= (zone.bottom ?? -Infinity) - EPS && elevation <= (zone.top ?? Infinity) + EPS;
/** One token as {x, y, w, h, elevation, level} against a zone. */
export const holds = (zone, t) => reaches(zone, t.elevation ?? 0) && (!zone.levels?.length || t.level == null || zone.levels.includes(t.level)) && overlaps(zone.polys, t);
/**
 * Follow a footprint along its path. Returns [{type: "enter"|"exit", at}] with at from 0 to the number of steps.
 * path: [{x, y, elevation, level, jump}]. A jump moves without touching anything on the way and never counts as walking in.
 */
export function sweep(zone, size, path, step) {
  const out = [], at = p => holds(zone, {...size, x: p.x, y: p.y, elevation: p.elevation, level: p.level});
  let was = at(path[0]);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    if (b.jump) { was = at(b); continue; }
    const n = Math.max(1, Math.min(4000, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step)));
    for (let k = 1; k <= n; k++) {
      const t = k / n, now = at({x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, elevation: (a.elevation ?? 0) + ((b.elevation ?? 0) - (a.elevation ?? 0)) * t, level: k < n ? a.level : b.level});
      if (now !== was) out.push({type: now ? "enter" : "exit", at: i - 1 + t});
      was = now;
    }
  }
  return out;
}
/** Keep only what lies inside a convex outline (Sutherland and Hodgman). */
export function clip(poly, convex) {
  let out = poly, area = 0;
  for (let i = 0, j = convex.length - 2; i < convex.length; j = i, i += 2) area += convex[j] * convex[i + 1] - convex[i] * convex[j + 1];
  const s = Math.sign(area) || 1;
  for (let i = 0, j = convex.length - 2; i < convex.length && out.length; j = i, i += 2) {
    const ax = convex[j], ay = convex[j + 1], bx = convex[i], by = convex[i + 1], side = (x, y) => s * ((bx - ax) * (y - ay) - (by - ay) * (x - ax)), src = out; out = [];
    for (let k = 0, l = src.length - 2; k < src.length; l = k, k += 2) {
      const x = src[k], y = src[k + 1], u = src[l], v = src[l + 1], d = side(x, y), e = side(u, v);
      if ((d >= 0) !== (e >= 0)) { const t = e / (e - d); out.push(u + (x - u) * t, v + (y - v) * t); }
      if (d >= 0) out.push(x, y);
    }
  }
  return out;
}
export const circle = (x, y, r, n = 40) => Array.from({length: n * 2}, (_, i) => i % 2 ? y + r * Math.sin((i >> 1) / n * 2 * Math.PI) : x + r * Math.cos((i >> 1) / n * 2 * Math.PI));
const rad = a => a * Math.PI / 180;
/** Cut a shape out of a zone: band, half, disc, ring or cone. Angles in degrees, 0 is right, clockwise. Lengths in pixels. */
export function cut(polys, c, o) {
  const b = bounds(polys), far = b.w + b.h + 10 + Math.hypot(o.x - b.x, o.y - b.y), ux = Math.cos(rad(c.a ?? 0)), uy = Math.sin(rad(c.a ?? 0)), vx = -uy, vy = ux;
  const quad = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].flatMap(([u, v]) => [o.x + ux * u + vx * v, o.y + uy * u + vy * v]);
  const all = shape => polys.map(p => clip(p, shape)).filter(p => p.length >= 6);
  switch (c.t) {
    case "band": return all(quad(c.one ? 0 : -far, far, (c.off ?? 0) - c.w / 2, (c.off ?? 0) + c.w / 2));
    case "half": return all(quad(-far, far, 0, far));
    case "disc": return all(circle(o.x, o.y, c.r));
    case "ring": return [...all(circle(o.x, o.y, c.r)), ...(c.r0 > 0 ? all(circle(o.x, o.y, c.r0)) : [])];
    case "cone": {
      const s = c.spread / 2, L = c.r ?? far, pts = [o.x, o.y];
      for (let i = 0; i <= 12; i++) { const q = rad((c.a ?? 0) - s + c.spread * i / 12); pts.push(o.x + L * Math.cos(q), o.y + L * Math.sin(q)); }
      return all(pts);
    }
  }
  return polys;
}
export const scale = (polys, k) => { if (k === 1) return polys; const c = center(polys); return polys.map(p => p.map((v, i) => i % 2 ? c.y + (v - c.y) * k : c.x + (v - c.x) * k)); };
/** Along a line of points, the point at step i. */
export const step = (path, i) => { const n = Math.max(0, Math.min(path.length / 2 - 1, i)) * 2; return {x: path[n], y: path[n + 1]}; };
