/**
 * The GM's private records. Foundry sends every world document and every user setting to every connected player,
 * so nothing secret goes there. Records live in this GM's own browser and are copied to other GMs who are online.
 */
import {ID, VERSION} from "./const.mjs";
const FORMAT = 1, KEY = () => `${ID}.${game.world.id}`, NOTE = `module.${ID}`;
const empty = () => ({format: FORMAT, items: {}, gone: {}, shelf: {}, fav: [], recent: [], rounds: {}, pending: null});
let data = null, listeners = new Set(), log = [], full = false;

/** Short technical notes without names or texts, for the diagnostics view. */
export function note(what, x = "") { log = [...log, {at: new Date().toISOString().slice(11, 19), what, x: String(x).slice(0, 160)}].slice(-60); }
export const notes = () => log;
export const onChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const tell = () => { for (const f of listeners) f(); };

export function load() {
  let raw = null; try { raw = localStorage.getItem(KEY()); data = raw ? JSON.parse(raw) : empty(); }
  catch (e) { try { localStorage.setItem(`${KEY()}.broken`, raw ?? ""); } catch { /* full */ } data = empty(); note("records unreadable, kept aside"); }
  if (data.format > FORMAT) { try { localStorage.setItem(`${KEY()}.newer`, raw); } catch { /* full */ } data = empty(); note("records from a newer version, kept aside"); }
  data = {...empty(), ...data}; return data;
}
function save() { try { localStorage.setItem(KEY(), JSON.stringify(data)); full = false; } catch (e) { full = true; note("storage full"); throw new Error("Your browser has no room left for the records. Remove an encounter or export a backup."); } }
export const isFull = () => full;
export const items = scene => Object.values(data.items).filter(i => !scene || i.scene === scene);
export const get = id => data.items[id] ?? null;
export const pending = () => data.pending;

const others = () => game.users.filter(u => u.isGM && u.active && !u.isSelf).map(u => u.id);
/** Only ever to named GMs. The server hands it to them and nobody else. */
function send(msg) { const to = others(); if (to.length) game.socket.emit(NOTE, {...msg, v: VERSION}, {recipients: to}); }

export function intend(next) { data.pending = next ? {id: next.id, next} : null; save(); }
export function put(inst, {quiet = false} = {}) { data.items[inst.id] = inst; delete data.gone[inst.id]; if (data.pending?.id === inst.id) data.pending = null; save(); if (!quiet) send({k: "put", item: inst}); tell(); }
export function remove(id) { const old = data.items[id]; delete data.items[id]; data.gone[id] = (old?.rev ?? 0) + 1; if (data.pending?.id === id) data.pending = null; save(); send({k: "gone", id, rev: data.gone[id]}); tell(); }
export const shelf = () => data.shelf;
export function shelve(id, value) { data.shelf[id] = {rev: (data.shelf[id]?.rev ?? 0) + 1, value}; save(); send({k: "shelf", id, entry: data.shelf[id]}); tell(); }
export const liked = () => data.fav, recent = () => data.recent, rounds = () => data.rounds;
export function like(id) { data.fav = data.fav.includes(id) ? data.fav.filter(x => x !== id) : [...data.fav, id]; save(); tell(); }
export function used(id) { data.recent = [id, ...data.recent.filter(x => x !== id)].slice(0, 6); save(); }
export function round(id, n) { data.rounds[id] = n; save(); }

/** Newer records win. A removed encounter stays removed unless it was changed later. */
function merge(d) {
  let hit = false;
  for (const [id, i] of Object.entries(d.items ?? {})) if ((data.items[id]?.rev ?? -1) < i.rev && (data.gone[id] ?? -1) < i.rev) { data.items[id] = i; hit = true; }
  for (const [id, r] of Object.entries(d.gone ?? {})) if ((data.gone[id] ?? -1) < r && (data.items[id]?.rev ?? -1) < r) { data.gone[id] = r; if (data.items[id]) { delete data.items[id]; hit = true; } }
  for (const [id, s] of Object.entries(d.shelf ?? {})) if ((data.shelf[id]?.rev ?? 0) < s.rev) { data.shelf[id] = s; hit = true; }
  if (hit) { save(); tell(); }
  return hit;
}
const whole = () => ({items: data.items, gone: data.gone, shelf: data.shelf});
/** The sender is the one the server names, never the one the message claims. */
export function listen(onMerge) {
  game.socket.on(NOTE, (msg, sender) => {
    if (!msg || !game.users.get(sender)?.isGM) return;
    let hit = false;
    if (msg.k === "hello") { hit = merge(msg); game.socket.emit(NOTE, {k: "all", ...whole()}, {recipients: [sender]}); }
    else if (msg.k === "all") hit = merge(msg); else if (msg.k === "put") hit = merge({items: {[msg.item.id]: msg.item}}); else if (msg.k === "gone") hit = merge({gone: {[msg.id]: msg.rev}}); else if (msg.k === "shelf") hit = merge({shelf: {[msg.id]: msg.entry}});
    else if (msg.k === "ask") Hooks.callAll(`${ID}.ask`, msg, sender);
    if (hit) onMerge?.(msg.k);
  });
  send({k: "hello", ...whole()});
}
export const greet = () => send({k: "hello", ...whole()});
export const backup = () => ({kind: `${ID}/backup`, format: FORMAT, version: VERSION, world: game.world.id, ...whole()});
export function restore(d) { if (d?.kind !== `${ID}/backup` || d.format !== FORMAT) throw new Error("This is not a backup of the Encounter Director."); if (d.world !== game.world.id) throw new Error("This backup belongs to another world."); for (const [id, i] of Object.entries(d.items)) if ((data.items[id]?.rev ?? -1) < i.rev) delete data.gone[id]; return merge({items: d.items, shelf: d.shelf}); }
