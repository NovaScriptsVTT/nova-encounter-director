export const ID = "nova-encounter-director", PLUS = `${ID}-plus`, VERSION = "0.9.0", API = 1;
export const file = p => `modules/${ID}/${p}`;
/** Text in the user's language. Every piece of the interface goes through here. */
export const t = (key, data) => data ? game.i18n.format(`NED.${key}`, data) : game.i18n.localize(`NED.${key}`);
/** Texts inside a recipe, in a fixed order. The language file holds them as NED.R.<id>.<number>. */
export function textsOf(r) {
  const out = [], add = v => { if (typeof v === "string" && v && !v.startsWith("$") && !out.includes(v)) out.push(v); };
  add(r.name); add(r.pitch); add(r.warning); add(r.cat); r.guide?.forEach(add); for (const s of r.slots) { add(s.label); add(s.hint); } for (const o of r.opts ?? []) { add(o.label); add(o.hint); add(o.def); }
  const acts = as => as?.forEach(a => { add(a.cue); acts(a.do); }); acts(r.setup);
  for (const s of Object.values(r.states)) { add(s.label); add(s.note); add(s.prompt); s.read?.forEach(q => add(q[0])); for (const q of s.on ?? []) { add(q.label); acts(q.do); } for (const c of s.choices ?? []) { add(c.label); add(c.hint); acts(c.do); } }
  return out;
}
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
