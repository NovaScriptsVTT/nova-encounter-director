/** What a player's screen does with a revealed cue: a banner and a short sound, once. This is the only part that runs for players. */
import {ID, file, t, el} from "./const.mjs";
export const opt = k => game.settings.get(ID, k);
export const calm = () => opt("calm") || matchMedia("(prefers-reduced-motion: reduce)").matches || game.settings.get("core", "photosensitiveMode");
export function settings() {
  const make = (k, def) => game.settings.register(ID, k, {name: `NED.Set.${k}`, hint: `NED.Set.${k}Hint`, scope: "client", config: true, type: Boolean, default: def, onChange: () => { look(); draw(canvas.scene); canvas.drawings?.placeables.forEach(d => d.renderFlags.set({refreshShape: true})); }});
  make("mute", false); make("calm", false); make("strong", false);
}
export function look() { document.body.classList.toggle("ned-strong", opt("strong")); document.body.classList.toggle("ned-calm", calm()); }
let heard = new Map(), sceneId = null, box = null, timer = 0;
export function sound(name, volume = .6) { if (name && !opt("mute")) return foundry.audio.AudioHelper.play({src: file(`sounds/${name}.ogg`), volume, autoplay: true, loop: false, channel: "interface"}, false); }
/** Cues this screen has not announced yet. After a reload or a scene change everything counts as heard. */
export function update(scene, {silent = false} = {}) {
  if (!scene || scene !== canvas.scene) return;
  const pub = scene.flags[ID]?.pub ?? {}; if (sceneId !== scene.id) { heard = new Map(); sceneId = scene.id; silent = true; }
  let fresh = null;
  for (const [id, p] of Object.entries(pub)) { if (p.n > (heard.get(id) ?? 0) && !silent) { if (p.snd) sound(p.snd, p.vol); if (p.text) fresh = id; } heard.set(id, Math.max(p.n, heard.get(id) ?? 0)); }
  draw(scene, fresh);
}
/** The newest cue comes in large for a few seconds. Open warnings stay as a small line. */
export function draw(scene, fresh = null) {
  const pub = scene?.flags[ID]?.pub ?? {}, open = Object.entries(pub).filter(([, p]) => p.hold && p.text); clearTimeout(timer);
  box ??= document.body.appendChild(Object.assign(el("div", "ned-cues"), {id: "ned-cues"})); box.setAttribute("aria-live", "polite"); box.replaceChildren();
  if (fresh && pub[fresh]) { const b = box.appendChild(el("div", `ned-cue ned-big${pub[fresh].hold ? " ned-warn" : ""}`)); b.append(el("span", "ned-text", pub[fresh].text)); timer = setTimeout(() => draw(canvas.scene), 5500); }
  // a crowded scene must not hide the map: the newest three stay readable, the rest is only counted
  const rest = open.filter(([id]) => id !== fresh), few = rest.length > 4 ? rest.slice(-3) : rest;
  for (const [, p] of few) { const b = box.appendChild(el("div", "ned-cue ned-minor ned-warn")); b.append(el("span", "ned-tag", t("Cue.warning")), el("span", "ned-text", p.text)); }
  if (few.length < rest.length) box.appendChild(el("div", "ned-cue ned-minor ned-warn")).append(el("span", "ned-text", t("Cue.more", {n: rest.length - few.length})));
}
export function clear() { clearTimeout(timer); box?.replaceChildren(); }
