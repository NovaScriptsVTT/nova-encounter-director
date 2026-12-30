/** Which presets exist. Core brings three. Other modules add theirs through the API. */
import {check} from "./engine.mjs";
import {textsOf} from "./const.mjs";
const sets = new Map();
/** Swap the English texts of a recipe for the ones in the active language. */
function localize(r) {
  if (!game.i18n || game.i18n.lang === "en") return r;
  const map = new Map(textsOf(r).map((s, i) => [s, `NED.R.${r.id}.${i}`]).filter(([, k]) => game.i18n.has(k, false)).map(([s, k]) => [s, game.i18n.localize(k)]));
  const TEXT = new Set(["name", "pitch", "warning", "cat", "guide", "label", "hint", "def", "note", "prompt", "cue", "read"]);
  const walk = (v, on) => typeof v === "string" ? on && map.get(v) || v : Array.isArray(v) ? v.map(x => walk(x, on)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, TEXT.has(k))])) : v;
  return map.size ? walk(r, false) : r;
}
/** source: {id, title, base}. base is the folder of the preview pictures. */
export function add(source, recipes) {
  const good = recipes.map(r => localize(check(r))), taken = good.find(r => get(r.id) && !sets.get(source.id)?.recipes.has(r.id));
  if (taken) throw new Error(`The preset ID ${taken.id} is in use already.`);
  sets.set(source.id, {...source, recipes: new Map(good.map(r => [r.id, r]))});
}
export const drop = id => sets.delete(id);
export const get = id => { for (const s of sets.values()) if (s.recipes.has(id)) return s.recipes.get(id); return null; };
export const all = () => [...sets.values()].flatMap(s => [...s.recipes.values()].map(r => ({r, source: s})));
