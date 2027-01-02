#!/usr/bin/env node
/* Runtime check for the Watchtower Protocol engine (app.js) against the 100-issue campaign.
   Boots the real app.js in a VM with a tiny DOM stub, then drives it through the DOM:
   prologue flow, 2A/2B branches and the Scene 2B penalty, legacy migration, patch-up, conditions,
   ring lock (Issue 49), endgames + ledger (Issues 99-100), beat cards, Counter-Offers,
   archetype copy, achievements, flowchart, and a full scan of every option button. */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_FILES = ["prologues.js", ...fs.readdirSync(path.join(ROOT, "data")).filter((f) => /^ch\d+_\d+\.js$/.test(f)).sort(), "flags.js"];
const DATA_SRC = DATA_FILES.map((f) => fs.readFileSync(path.join(ROOT, "data", f), "utf8"));
const APP_SRC = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
const SAVE = "dc_rpg_polarity_v1";
const TROPHY = "dc_rpg_polarity_trophyLog_v1";

// ---------- tiny DOM stub (only what app.js uses) ----------
const stripTags = (html) => String(html == null ? "" : html).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

class El {
  constructor(tag, id) {
    this.tagName = String(tag || "div").toUpperCase();
    this.id = id || "";
    this.children = [];
    this.parentNode = null;
    this.listeners = {};
    this.className = "";
    this._text = "";
    this._html = "";
    this.hidden = false;
    this.disabled = false;
    this.value = "";
    this.type = "";
    this.attrs = {};
    this.style = {};
    const self = this;
    this.classList = {
      add(c) { const s = new Set(self._classes()); s.add(c); self.className = [...s].join(" "); },
      remove(c) { self.className = self._classes().filter((x) => x !== c).join(" "); },
      contains(c) { return self._classes().includes(c); },
      toggle(c, force) { const want = force === undefined ? !this.contains(c) : !!force; if (want) this.add(c); else this.remove(c); return want; }
    };
  }
  _classes() { return this.className.split(/\s+/).filter(Boolean); }
  get textContent() { return this.children.length ? this.children.map((c) => c.textContent || "").join("") : this._text; }
  set textContent(v) { this.children = []; this._text = v == null ? "" : String(v); }
  get innerHTML() { return this._html; }
  set innerHTML(v) { this._html = String(v == null ? "" : v); this.children = []; this._text = stripTags(this._html); }
  get firstChild() { return this.children[0] || null; }
  appendChild(child) { child.parentNode = this; this.children.push(child); return child; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  insertAdjacentHTML(_pos, html) { this.appendChild({ textContent: stripTags(html), children: [], parentNode: this }); }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  fire(type) { const ev = { target: this, preventDefault() {} }; (this.listeners[type] || []).forEach((fn) => fn(ev)); }
  click() { if (!this.disabled) this.fire("click"); }
}

function boot(initialStore) {
  const byId = new Map();
  const store = Object.assign({}, initialStore || {});
  const textNode = (t) => ({ textContent: String(t), children: [], parentNode: null });
  const document = {
    getElementById(id) { if (!byId.has(id)) byId.set(id, new El("div", id)); return byId.get(id); },
    createElement(tag) { return new El(tag); },
    createTextNode(t) { return textNode(t); }
  };
  const localStorage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem(k, v) { store[k] = String(v); },
    removeItem(k) { delete store[k]; },
    clear() { for (const k of Object.keys(store)) delete store[k]; }
  };
  const window = { WP_DATA: { chapters: [], prologues: [] }, localStorage, scrollTo() {}, confirm() { return true; } };
  let rand = () => 0.5;
  const sandbox = { window, document, localStorage, console, __rand: () => rand(), setTimeout: () => 0, clearTimeout: () => {} };
  const ctx = vm.createContext(sandbox);
  vm.runInContext("Math.random = function () { return __rand(); };", ctx);
  for (const src of DATA_SRC) vm.runInContext(src, ctx);
  vm.runInContext(APP_SRC, ctx);
  return {
    ctx, store,
    el: (id) => document.getElementById(id),
    state: () => JSON.parse(localStorage.getItem(SAVE) || "null"),
    trophy: () => JSON.parse(localStorage.getItem(TROPHY) || "null"),
    setRandom(fn) { rand = fn; }
  };
}

// ---------- helpers ----------
function walk(node, out = []) {
  if (!node) return out;
  out.push(node);
  for (const c of node.children || []) walk(c, out);
  return out;
}
function buttons(root) { return walk(root).filter((n) => n.tagName === "BUTTON" && !n.disabled); }
function rawButtons(root) { return walk(root).filter((n) => n.tagName === "BUTTON"); }
function findButton(root, text) { return buttons(root).find((b) => b.textContent.includes(text)) || null; }
function countClass(root, cls) { return walk(root).filter((n) => typeof n.className === "string" && n._classes && n._classes().includes(cls)).length; }
function occurrences(text, needle) { return text.split(needle).length - 1; }
function clickText(root, text) {
  const b = findButton(root, text);
  if (!b) throw new Error(`button not found: "${text}" (have: ${buttons(root).map((x) => x.textContent.slice(0, 40)).join(" | ")})`);
  b.click();
  return b;
}
function continueBeat(b) { return clickText(b.el("beatWrap"), "Continue"); }
const J = (x) => JSON.stringify(x);

// ---------- reporting ----------
let passes = 0, failures = 0;
const out = [];
function check(group, name, cond, detail) {
  if (cond) { passes++; out.push(`  PASS  ${group}: ${name}`); }
  else { failures++; out.push(`  FAIL  ${group}: ${name}${detail ? "  -> " + detail : ""}`); }
}
function group(name, fn) {
  try { fn(); }
  catch (e) { failures++; out.push(`  FAIL  ${name}: threw ${e && e.stack ? e.stack.split("\n").slice(0, 2).join(" | ") : e}`); }
}

const WP = boot({}).ctx.window.WP_DATA;
const getSc = (id) => { for (const ch of WP.chapters) if (ch.scenes[id]) return ch.scenes[id]; for (const p of WP.prologues) if (p.scenes[id]) return p.scenes[id]; return null; };

// ---------- creation + boot ----------
let base = null;
group("boot", () => {
  const fresh = boot({});
  check("boot", "creation screen shows on an empty save", fresh.el("creationScreen").hidden === false && fresh.el("hud").style.display === "none");
  check("boot", "3 origins and 8 archetypes render", fresh.el("originList").children.length === 3 && fresh.el("archetypeList").children.length === 8);
  check("boot", "Start is disabled before names are set", fresh.el("btnStart").disabled === true);
  const h = fresh.el("inHero"); h.value = "Harness"; h.fire("input");
  check("boot", "hero name alone does not enable Start", fresh.el("btnStart").disabled === true);
  const c = fresh.el("inCivilian"); c.value = "Rae Holt"; c.fire("input");
  check("boot", "Start enables once both names are set", fresh.el("btnStart").disabled === false);
  fresh.el("originList").children[0].click(); // Alien Relic
  fresh.el("archetypeList").children[1].click(); // Magnetism
  fresh.el("btnStart").click();
  const s = fresh.state();
  check("boot", "campaign opens in the chosen Origin Prologue", s && s.created === true && s.sceneId === "pro_relic_1" && s.chapterNum === 0, J(s && { sceneId: s.sceneId, chapterNum: s.chapterNum }));
  check("boot", "state carries the new keys (secrets, suppressB2, pendingBeat)", s && !!s.secrets && typeof s.secrets === "object" && s.suppressB2 === false && s.pendingBeat === null && Array.isArray(s.activeMods) && Array.isArray(s.hpDelay) && Array.isArray(s.requireSurge));
  check("boot", "derived stats: HP 14, Surges 2, Clout flaw, Impact +3", s && s.hp === 14 && s.maxHp === 14 && s.surges === 2 && s.stats.Clout === -1 && s.stats.Impact === 3 && s.stats.Tactics === 2, J({ hp: s && s.hp, stats: s && s.stats }));
  check("boot", "creation screen hides, game screen shows", fresh.el("creationScreen").hidden === true && fresh.el("gameScreen").hidden === false);
  check("boot", "prologue header and art labels", fresh.el("sceneChapter").textContent === "Origin Prologue · Alien Relic" && fresh.el("splashKicker").textContent.includes("ORIGIN PROLOGUE") && fresh.el("artNote").textContent.includes("Alien Relic Prologue"), fresh.el("sceneChapter").textContent);
  check("boot", "Issue count derives from the data (100 issues, Issues 2-100 + prologues)", WP.chapters.length === 99 && WP.chapters[0].num === 2 && WP.chapters[WP.chapters.length - 1].num === 100, `${WP.chapters.length} chapters`);
  base = s;

  const pick = (oi, ai) => {
    const b = boot({});
    const hh = b.el("inHero"); hh.value = "Harness"; hh.fire("input");
    const cc = b.el("inCivilian"); cc.value = "Rae Holt"; cc.fire("input");
    b.el("originList").children[oi].click();
    b.el("archetypeList").children[ai].click();
    b.el("btnStart").click();
    return b.state();
  };
  const lab = pick(1, 0), meta = pick(2, 0);
  check("boot", "Lab Accident origin opens pro_lab_1 with origin flag lab", lab && lab.sceneId === "pro_lab_1" && lab.flags.origin === "lab", J(lab && { s: lab.sceneId, o: lab.flags }));
  check("boot", "Metagene origin opens pro_metagene_1 with origin flag metagene", meta && meta.sceneId === "pro_metagene_1" && meta.flags.origin === "metagene", J(meta && { s: meta.sceneId, o: meta.flags }));
});

function mk(overrides) {
  const s = JSON.parse(JSON.stringify(base));
  Object.assign(s, {
    entered: {}, activeMods: [], hpDelay: [], requireSurge: [], suppressB2: false,
    improvUsed: {}, pendingOffer: null, tierNotice: null, patchNotice: null, ending: null, ledger: null,
    lockedRing: null, ringOverride: false, ringInfo: null, ringAccepted: false,
    surges: 2, maxSurges: 2, hp: s.maxHp, leagueTrust: 50, nightwingBond: 50, powerTier: 1,
    flags: { origin: "relic" }, secrets: {},
    temperament: { Paragon: 0, Pragmatist: 0, Ruthless: 0 },
    lantern: { Green: 0, Blue: 0, Yellow: 0, Red: 0, Indigo: 0, Orange: 0, Violet: 0 }, log: [],
    achievements: {}, flowchart: { visited: {}, choices: [], endings: {} }, pendingBeat: null
  }, overrides);
  return s;
}
const bootState = (s) => boot({ [SAVE]: JSON.stringify(s) });
const stat = (b) => b.state();

// ---------- Origin Prologue flow ----------
group("prologue", () => {
  const b = bootState(mk({ sceneId: "pro_relic_1", chapterNum: 0, entered: {} }));
  const btns = buttons(b.el("choices"));
  check("prologue", "prologue offers the 2 checks plus the sigil-free improv slot", btns.length === 2 && !!findButton(b.el("improvWrap"), "Table-Talk / Improv Slot"));
  const t0 = btns[0].textContent;
  check("prologue", "Pry It Free shows the concrete Magnetism clause, not generic wording", t0.includes("Pry It Free Before They Reach It") && t0.includes("Magnetism — Every loose bolt on the pier snaps into a rattling ring around your boots before dropping flat.") && !/archetype/i.test(t0), t0.slice(0, 220));
  b.setRandom(() => 0.5); // d20 10 + Impact 3 = 13 >= DC 11
  btns[0].click();
  const s = stat(b);
  const bt = b.el("beatWrap").textContent;
  check("prologue", "a passed prologue check shows a beat card and stays on the scene", s.sceneId === "pro_relic_1" && s.pendingBeat && s.pendingBeat.kind === "option" && s.pendingBeat.result === "pass" && buttons(b.el("choices")).length === 0, J({ scene: s.sceneId, res: s.pendingBeat && s.pendingBeat.result }));
  check("prologue", "beat card shows SUCCESS, dice math and the Magnetism reply line", bt.includes("SUCCESS · Impact Check (14 vs DC 11)") && bt.includes("d20 (11) + Impact (+3) = 14 vs DC 11.") && bt.includes("Magnetism Every loose bolt on the pier snaps into a rattling ring around your boots before dropping flat."), bt.slice(0, 260));
  check("prologue", "beat card lists meter deltas (+1 Green) and the origin flag survives as state", bt.includes("METER DELTAS") && bt.includes("+1 Green") && s.flags.origin === "relic" && s.flags.ch1_relic_fused === true && s.lantern.Green === 1, J({ bt: bt.slice(0, 200), flags: s.flags }));
  check("prologue", "Continue button names Scene 2", !!findButton(b.el("beatWrap"), "Continue — Scene 2"));
  continueBeat(b);
  check("prologue", "Continue advances to pro_relic_2", stat(b).sceneId === "pro_relic_2");
  const p2 = buttons(b.el("choices"));
  check("prologue", "pro_relic_2 offers the three dialogue replies (Blunt, Dry, Guarded)", p2.length === 3 && p2[0].textContent.includes("Blunt") && p2[1].textContent.includes("Dry") && p2[2].textContent.includes("Guarded"), p2.map((x) => x.textContent.slice(0, 24)).join(" | "));
  check("prologue", "story-only prologue scene hides the improv slot", buttons(b.el("improvWrap")).length === 0);
  clickText(b.el("choices"), "Blunt");
  const s2 = stat(b);
  const bt2 = b.el("beatWrap").textContent;
  check("prologue", "a dialogue pick shows a DIALOG PICK beat with speaker and reply, no dice", bt2.includes("DIALOG PICK · Blunt") && bt2.includes("CHOICE LOGGED") && bt2.includes("Nightwing") && bt2.includes("Shipping manifests don't") && !bt2.includes("DICE / DC BREAKDOWN"), bt2.slice(0, 240));
  check("prologue", "dialogue pick applies its deltas (+5% Bond, +1 Green)", s2.nightwingBond === 55 && s2.lantern.Green === 2 && s2.pendingBeat && s2.pendingBeat.result === "story", J({ bond: s2.nightwingBond, green: s2.lantern.Green }));
  continueBeat(b);
  check("prologue", "Continue advances to pro_relic_3, which has no choices besides Continue", stat(b).sceneId === "pro_relic_3" && !!findButton(b.el("choices"), "Continue — Issue 2: Day One at the Loft"), buttons(b.el("choices")).map((x) => x.textContent).join("|"));
  clickText(b.el("choices"), "Continue — Issue 2");
  const s3 = stat(b);
  check("prologue", "prologue ends at Issue 2 Scene 1 with question 2 of 100 in the header", s3.sceneId === "ch2_s1" && s3.chapterNum === 2 && b.el("sceneChapter").textContent === "Issue 2 of 100 · Day One at the Loft", b.el("sceneChapter").textContent);
  check("prologue", "Origin Story unlocks and mirrors into the Trophy Log", !!s3.achievements.origin_story && !!b.trophy().achievements.origin_story, J(Object.keys(s3.achievements || {})));
  check("prologue", "prologue character counts as visited in the Story Flowchart", s3.flowchart.visited.pro_relic_1 === true && s3.flowchart.visited.pro_relic_2 === true && s3.flowchart.visited.pro_relic_3 === true && s3.flowchart.visited.ch2_s1 === true, J(Object.keys(s3.flowchart.visited || {})));
  const body2 = b.el("sceneBody").textContent;
  check("prologue", "Issue 2 Scene 1 opens with the ORIGIN CALLBACK block for Alien Relic", body2.includes("Hardware quiet") && body2.includes("ORIGIN CALLBACK · Alien Relic"), body2.slice(0, 140));

  // Surge-spent prologue improv
  const im = bootState(mk({ sceneId: "pro_relic_1", chapterNum: 0, entered: {} }));
  clickText(im.el("improvWrap"), "Table-Talk / Improv Slot");
  check("prologue", "improv prompt shows Spend 1 Surge, Roll, Cancel", !!findButton(im.el("improvWrap"), "Spend 1 Heroic Surge — Automatic Success") && !!findButton(im.el("improvWrap"), "Roll the Check") && !!findButton(im.el("improvWrap"), "Cancel"));
  clickText(im.el("improvWrap"), "Spend 1 Heroic Surge");
  const is = stat(im);
  check("prologue", "spending a Surge on improv shows a beat, spends 1 Surge and marks the slot used", is.surges === 1 && is.pendingBeat && is.pendingBeat.kind === "improv" && is.pendingBeat.result === "pass" && im.el("beatWrap").textContent.includes("SURGE SPENT (1 SURGE)") && !!is.achievements.table_talk, im.el("beatWrap").textContent.slice(0, 160));
  continueBeat(im);
  check("prologue", "Continue after an improv beat returns to the choices with the slot marked used", stat(im).pendingBeat === null && buttons(im.el("choices")).length === 2 && im.el("improvWrap").textContent.includes("slot used"));
});

// ---------- legacy save migration ----------
group("migration", () => {
  const legacySlice = { sceneId: "ch1_intro", hp: 9, maxHp: 14, surges: 1, maxSurges: 2, leagueTrust: 33, nightwingBond: 44, powerTier: 2, stats: { Impact: 3, Reflex: 1, Resilience: 1, Tactics: 2, Composure: 0, Clout: -1 }, lantern: { Green: 2, Blue: 1, Yellow: 0, Red: 0, Indigo: 0, Orange: 0, Violet: 0 }, log: ["old slice entry"] };
  const b = bootState(legacySlice);
  const s = stat(b);
  check("migration", "old vertical-slice save keeps HP/maxHP/meters/profile; Surges refill at mission start", s.created === true && s.hp === 9 && s.surges === 2 && s.maxHp === 14 && s.leagueTrust === 33 && s.nightwingBond === 44 && s.powerTier === 2 && s.lantern.Green === 2 && s.log.includes("old slice entry") && s.profile.heroName === "Polarity" && s.flags.origin === "relic", J({ scene: s.sceneId, hp: s.hp, prof: s.profile }));
  check("migration", "missing old scene ch1_s1 falls back to the matching Origin Prologue", s.sceneId === "pro_relic_1" && s.chapterNum === 0 && !!s.secrets && s.suppressB2 === false, J({ scene: s.sceneId, ch: s.chapterNum }));
  const w = bootState(Object.assign({}, legacySlice, { sceneId: "ch2_watchtower", hp: 6 }));
  const ws = stat(w);
  check("migration", "old ch2_watchtower maps to ch2_s1, keeps HP 6 and shows the new Issue header", ws.sceneId === "ch2_s1" && ws.chapterNum === 2 && ws.hp === 6 && ws.surges === 1 && w.el("sceneChapter").textContent.startsWith("Issue 2 of 100 · "), w.el("sceneChapter").textContent);
  const mid = bootState({ created: true, sceneId: "ch20_s3a", chapterNum: 20, hp: 7, maxHp: 14, surges: 2, maxSurges: 2, leagueTrust: 50, nightwingBond: 50, powerTier: 3, stats: { Impact: 3, Reflex: 1, Resilience: 1, Tactics: 2, Composure: 0, Clout: -1 }, lantern: {}, log: [], profile: { heroName: "Old", civilianName: "Save", origin: "Alien Relic", archetype: "Magnetism", originFlag: "relic" }, flags: { origin: "relic" }, achievements: {}, flowchart: { visited: {}, choices: [], endings: {} } });
  const ms = stat(mid);
  check("migration", "old-campaign scene id remaps to its issue start (ch20_s3a -> ch20_s1)", ms.sceneId === "ch20_s1" && ms.chapterNum === 20 && mid.el("sceneChapter").textContent.startsWith("Issue 20 of 100 · "), mid.el("sceneChapter").textContent);
  check("migration", "migrated save gets default secrets and suppressB2 keys", !!ms.secrets && ms.suppressB2 === false);
  const noCh = bootState({ created: true, sceneId: "pro_gone_9", chapterNum: 0, profile: { heroName: "Old", civilianName: "Save", origin: "Metagene", archetype: "Magnetism", originFlag: "metagene" }, flags: { origin: "metagene" } });
  check("migration", "unknown prologue scene remaps by profile origin (Metagene -> pro_metagene_1)", stat(noCh).sceneId === "pro_metagene_1", stat(noCh).sceneId);
});

// ---------- issue patch-up (HP rule) ----------
group("patch-up", () => {
  const finish = (hp) => {
    const b = bootState(mk({ sceneId: "ch2_s3", chapterNum: 2, hp, surges: 1, entered: { ch2_s3: true } }));
    clickText(b.el("choices"), "Continue — Next Issue");
    const after = stat(b);
    return { b, after, body: b.el("sceneBody").textContent };
  };
  const a = finish(5);
  check("patch-up", "HP carries inside the issue and +1 HP applies at the next issue start", a.after.sceneId === "ch3_s1" && a.after.hp === 6, J({ scene: a.after.sceneId, hp: a.after.hp }));
  check("patch-up", "Surges refill at issue start", a.after.surges === 2);
  check("patch-up", "patch-up notice appears on the new issue's first scene", a.body.includes("PATCH-UP · +1 HP") && a.body.includes("Between missions you patch up: +1 HP."), a.body.slice(0, 140));
  check("patch-up", "entering Issue 3 unlocks First Night Out", !!a.after.achievements.first_night_out, J(Object.keys(a.after.achievements || {})));
  const full = finish(14), near = finish(13), zero = finish(0);
  check("patch-up", "a full-HP hero stays at max HP; near-full clamps at 14", full.after.hp === 14 && near.after.hp === 14, J({ full: full.after.hp, near: near.after.hp }));
  check("patch-up", "a hero at 0 HP gets back to 1 HP at the next issue", zero.after.hp === 1, String(zero.after.hp));
  const reload = bootState(mk({ sceneId: "ch3_s1", chapterNum: 3, hp: 6, surges: 1, entered: { ch3_s1: true } }));
  const rs = stat(reload);
  check("patch-up", "re-entering an issue's first scene does not heal again", rs.hp === 6 && rs.surges === 1 && rs.patchNotice === null, J({ hp: rs.hp, surges: rs.surges }));
});

// ---------- branch 2A / 2B, penalty and clearB2 ----------
group("branches", () => {
  // 2A: clean Scene 1 -> Scene 2A bonus -> shared Scene 2 -> Civilian Counter-Offer -> secret -> Issue 4
  const b = bootState(mk({ sceneId: "ch3_s1", chapterNum: 3, entered: {} }));
  b.setRandom(() => 0.999);
  clickText(b.el("choices"), "Stealth / Clean Drop");
  const s1 = stat(b);
  check("branches", "Scene 1 pass beats stay on ch3_s1 and name Scene 2A", s1.sceneId === "ch3_s1" && s1.pendingBeat && s1.pendingBeat.kind === "option" && s1.pendingBeat.result === "pass" && !!findButton(b.el("beatWrap"), "Continue — Scene 2A"), b.el("beatWrap").textContent.slice(0, 160));
  continueBeat(b);
  const a = stat(b);
  check("branches", "Continue lands on Scene 2A (ch3_s2a)", a.sceneId === "ch3_s2a", a.sceneId);
  const bodyA = b.el("sceneBody").textContent;
  check("branches", "Scene 2A shows its opening and Bonus line, and grants +1 on Scene 2 rolls", bodyA.includes("Eastside Pharmacy Rear Door, 10:09 PM") && bodyA.includes("(Bonus: Clean positioning grants +1 on your opening Scene 2 roll.)") && a.activeMods.some((m) => m.kind === "bonus" && m.scope === "S2" && m.stats.join() === "*" && m.delta === 1), J(a.activeMods));
  check("branches", "Scene 2A auto-continues to the shared Scene 2", !!findButton(b.el("choices"), "Continue — Scene 2: Action Choices"), buttons(b.el("choices")).map((x) => x.textContent.slice(0, 40)).join("|"));
  clickText(b.el("choices"), "Continue — Scene 2");
  const s2 = stat(b);
  const body2 = b.el("sceneBody").textContent;
  check("branches", "shared Scene 2 carries the 2A opening text above its own prose", s2.sceneId === "ch3_s2" && s2.prevSceneId === "ch3_s2a" && body2.includes("Eastside Pharmacy Rear Door, 10:09 PM") && body2.includes("(Bonus: Clean positioning grants +1 on your opening Scene 2 roll.)") && body2.includes("As you close in"), body2.slice(0, 160));
  check("branches", "shared Scene 2 shows the choice prompt and the +1 bonus on its badges", countClass(b.el("choices"), "choice-prompt") === 1 && b.el("choices").textContent.includes("Handle the military-grade jammer:") && b.el("choices").textContent.includes("Tactics +3 · DC 11"), b.el("choices").textContent.slice(0, 260));
  b.setRandom(() => 0); // d20 1 -> fail -> Counter-Offer
  clickText(b.el("choices"), "Chase the Runner");
  const f1 = stat(b);
  check("branches", "a failed Scene 2 check holds the Counter-Offer behind its beat card", f1.sceneId === "ch3_s2" && f1.pendingBeat && f1.pendingBeat.result === "fail" && f1.pendingBeat.offerPending === true && f1.pendingOffer && f1.pendingOffer.sceneId === "ch3_s2" && !!(findButton(b.el("beatWrap"), "Continue — Counter-Offer")) && buttons(b.el("offerWrap")).length === 0, J({ beat: f1.pendingBeat && f1.pendingBeat.result, offer: !!f1.pendingOffer }));
  continueBeat(b);
  check("branches", "Continue opens the offer panel with Save and Stand buttons", stat(b).pendingBeat === null && !!findButton(b.el("offerWrap"), "1 Heroic Surge · Automatic Save") && !!findButton(b.el("offerWrap"), "Let the Roll Stand") && buttons(b.el("choices")).length === 0);
  clickText(b.el("offerWrap"), "Let the Roll Stand");
  const st = stat(b);
  const obt = b.el("beatWrap").textContent;
  check("branches", "letting the roll stand shows the consequence beat and applies the casualty flag", st.pendingBeat && st.pendingBeat.kind === "offer" && st.pendingBeat.result === "fail" && obt.includes("ROLL STANDS · Civilian Consequence") && obt.includes("-10% League Trust") && obt.includes("+1 Red") && st.leagueTrust === 40 && st.lantern.Red === 1 && st.flags.clerk_critical === true && !st.achievements.counter_offer_saved, obt.slice(0, 220));
  continueBeat(b);
  check("branches", "Continue after the Counter-Offer beat moves to Scene 3", stat(b).sceneId === "ch3_s3", stat(b).sceneId);
  clickText(b.el("choices"), "Keep the Power-Flicker Detail Between You and Dick");
  const s3 = stat(b);
  check("branches", "hiding the flicker detail sets the secret, not a flag", s3.secrets.ch3_hid_flicker === true && !s3.flags.ch3_hid_flicker && s3.pendingBeat && s3.pendingBeat.result === "story" && b.el("beatWrap").textContent.includes("Secret kept: ch3_hid_flicker"), J({ secrets: s3.secrets, beat: b.el("beatWrap").textContent.slice(0, 200) }));
  continueBeat(b);
  const s4 = stat(b);
  const body4 = b.el("sceneBody").textContent;
  check("branches", "Issue 3 ends at Issue 4 Scene 1", s4.sceneId === "ch4_s1" && s4.chapterNum === 4, J({ scene: s4.sceneId, ch: s4.chapterNum }));
  check("branches", "kept secret opens the TRUST AUDIT block in Issue 4", body4.includes("TRUST AUDIT · SECRET KEPT") && body4.includes("diagnostic tablet") && !body4.includes("off-world alloy carrier"), body4.slice(0, 180));
  const rep = bootState(mk({ sceneId: "ch4_s1", chapterNum: 4, entered: {} }));
  check("branches", "without the secret, Issue 4 shows the notSecret block instead", rep.el("sceneBody").textContent.includes("off-world alloy carrier") && !rep.el("sceneBody").textContent.includes("TRUST AUDIT · SECRET KEPT"), rep.el("sceneBody").textContent.slice(0, 160));

  // 2B: rough Scene 1 -> penalty block -> shared Scene 2 with +1 DC -> improv clears it
  const c = bootState(mk({ sceneId: "ch3_s1", chapterNum: 3, entered: {} }));
  c.setRandom(() => 0); // d20 1 -> fumble -> fail
  clickText(c.el("choices"), "Stealth / Clean Drop");
  const cf = stat(c);
  check("branches", "Scene 1 fail beat shows FAILURE and names Scene 2B", cf.pendingBeat && cf.pendingBeat.result === "fail" && c.el("beatWrap").textContent.includes("FAILURE · Reflex Check") && c.el("beatWrap").textContent.includes("CRITICAL FAILURE") && !!findButton(c.el("beatWrap"), "Continue — Scene 2B"), c.el("beatWrap").textContent.slice(0, 200));
  continueBeat(c);
  const cb2 = stat(c);
  const bodyB = c.el("sceneBody").textContent;
  check("branches", "Continue lands on Scene 2B (ch3_s2b) with its Penalty line and +1 DC mod", cb2.sceneId === "ch3_s2b" && bodyB.includes("Shattered display glass") && bodyB.includes("(Penalty: Starts with +1 DC on your first Scene 2 action") && cb2.activeMods.some((m) => m.kind === "dc" && m.scope === "S2" && m.stats.join() === "*" && m.delta === 1 && m.source === "penalty"), J(cb2.activeMods));
  clickText(c.el("choices"), "Continue — Scene 2");
  const c2 = stat(c);
  check("branches", "shared Scene 2 carries the 2B opening and Penalty line, with DC 13 on badges", c2.prevSceneId === "ch3_s2b" && c.el("sceneBody").textContent.includes("Shattered display glass") && c.el("sceneBody").textContent.includes("(Penalty: Starts with +1 DC") && c.el("choices").textContent.includes("Chase the Runner") && c.el("choices").textContent.includes("DC 13"), c.el("choices").textContent.slice(0, 240));
  clickText(c.el("improvWrap"), "Table-Talk / Improv Slot");
  clickText(c.el("improvWrap"), "Spend 1 Heroic Surge");
  const ci = stat(c);
  check("branches", "Scene 2 improv with clearB2 removes the Scene 2B penalty and sets suppressB2", ci.surges === 1 && ci.suppressB2 === true && ci.pendingBeat && ci.pendingBeat.kind === "improv" && !ci.activeMods.some((m) => m.source === "penalty") && !ci.hpDelay.some((d) => d.source === "penalty"), J({ surges: ci.surges, sup: ci.suppressB2, mods: ci.activeMods }));
  continueBeat(c);
  check("branches", "after clearB2 the Scene 2 badges return to DC 12", stat(c).improvUsed.ch3_s2 === true && c.el("choices").textContent.includes("DC 12") && !c.el("choices").textContent.includes("Chase the Runner") === false, c.el("choices").textContent.slice(0, 200));

  // suppressB2 set before failing Scene 1: Scene 2B opens with no penalty block and no penalty mod
  const d = bootState(mk({ sceneId: "ch3_s1", chapterNum: 3, entered: {} }));
  clickText(d.el("improvWrap"), "Table-Talk / Improv Slot");
  clickText(d.el("improvWrap"), "Spend 1 Heroic Surge");
  continueBeat(d);
  d.setRandom(() => 0);
  clickText(d.el("choices"), "Stealth / Clean Drop");
  continueBeat(d);
  const db = stat(d);
  check("branches", "suppressB2 carries into Scene 2B: penalty block and mod are skipped", db.sceneId === "ch3_s2b" && !db.activeMods.some((m) => m.source === "penalty") && !d.el("sceneBody").textContent.includes("(Penalty:") && d.el("sceneBody").textContent.includes("Shattered display glass"), J({ scene: db.sceneId, mods: db.activeMods }));
});

// ---------- conditions (flag, notFlag, eq, origin) ----------
group("conditions", () => {
  const drill = bootState(mk({ sceneId: "ch3_s1", chapterNum: 3, entered: {}, flags: { origin: "relic", ch2_drill_clean: true } }));
  check("conditions", "flag ch2_drill_clean opens the carryover block and grants +1 on Scene 2 rolls", drill.el("sceneBody").textContent.includes("And hey—") && drill.el("sceneBody").textContent.includes("CARRYOVER") && stat(drill).activeMods.some((m) => m.kind === "bonus" && m.scope === "S2" && m.delta === 1), drill.el("sceneBody").textContent.slice(0, 160));
  const noDrill = bootState(mk({ sceneId: "ch3_s1", chapterNum: 3, entered: {}, flags: { origin: "relic" } }));
  check("conditions", "without ch2_drill_clean that carryover block stays hidden", !noDrill.el("sceneBody").textContent.includes("And hey—") && !stat(noDrill).activeMods.some((m) => m.kind === "bonus" && m.scope === "S2" && m.source !== "flaw"));

  for (const [val, needle] of [["full", "Bruce already tagged the core telemetry"], ["quarantine", "sanitized summary"], ["redacted", "Your redacted brief landed clean"]]) {
    const b = bootState(mk({ sceneId: "ch6_s1", chapterNum: 6, entered: {}, flags: { origin: "relic", ch5_vault_route: val } }));
    check("conditions", `Issue 6 Scene 1 eq-branch for ch5_vault_route=${val}`, b.el("sceneBody").textContent.includes(needle), b.el("sceneBody").textContent.slice(0, 150));
  }
  const sev = bootState(mk({ sceneId: "ch8_s1", chapterNum: 8, entered: {}, flags: { origin: "relic", ch7_substation_lost: true } }));
  const sevNo = bootState(mk({ sceneId: "ch8_s1", chapterNum: 8, entered: {}, flags: { origin: "relic" } }));
  check("conditions", "flag ch7_substation_lost shows the lost-substation block", sev.el("sceneBody").textContent.includes("And with Substation Four dark"));
  check("conditions", "notFlag ch7_substation_lost keeps the clean block when the flag is absent", sevNo.el("sceneBody").textContent.includes("Substation Four's still humming") && !sevNo.el("sceneBody").textContent.includes("And with Substation Four dark"));
  const gas = bootState(mk({ sceneId: "ch9_s1", chapterNum: 9, entered: {}, flags: { origin: "relic", ch8_narrows_gassed: true } }));
  const gasNo = bootState(mk({ sceneId: "ch9_s1", chapterNum: 9, entered: {}, flags: { origin: "relic" } }));
  check("conditions", "Issue 9 flag/notFlag pair for ch8_narrows_gassed", gas.el("sceneBody").textContent.includes("Two blocks west are still sealed") && gasNo.el("sceneBody").textContent.includes("Least the Narrows air stayed clean") && !gasNo.el("sceneBody").textContent.includes("Two blocks west are still sealed"));
  for (const [stance, needle] of [["paragon", "Keep the evac lanes open first"], ["wildcard", "Break their relay logic"], ["threat", "Hit the forward beacon hard"]]) {
    const b = bootState(mk({ sceneId: "ch86_s1", chapterNum: 86, entered: {}, flags: { origin: "relic", ch85_stance: stance } }));
    check("conditions", `Issue 86 Scene 1 eq-branch for ch85_stance=${stance}`, b.el("sceneBody").textContent.includes(needle), b.el("sceneBody").textContent.slice(0, 150));
  }
});

// ---------- ring lock (Issue 49 Scene 2) ----------
group("ring", () => {
  const b1 = bootState(mk({ sceneId: "ch49_s2", chapterNum: 49, entered: {}, lantern: { Green: 0, Blue: 5, Yellow: 0, Red: 0, Indigo: 0, Orange: 0, Violet: 5 }, temperament: { Paragon: 2, Pragmatist: 0, Ruthless: 0 } }));
  const s1 = stat(b1);
  check("ring", "Paragon tie (Blue/Violet) auto-picks Blue", s1.lockedRing === "Blue" && s1.ringInfo && s1.ringInfo.tied === true, J(s1.ringInfo));
  check("ring", "ring panel shows Accept + Green Override and hides the Scene 2 choices", !!findButton(b1.el("sceneBody"), "Accept the Blue Ring") && !!findButton(b1.el("sceneBody"), "Attempt Green Willpower Override") && buttons(b1.el("choices")).length === 0 && b1.el("sceneBody").textContent.includes("LOCKED RING · BLUE — Hope"));
  check("ring", "ring panel hides Spectrum tally numbers", !/Tied at \d|Highest hidden Spectrum counter|\(\d+\)/.test(b1.el("sceneBody").textContent));
  b1.el("btnSheet").click();
  check("ring", "sheet hides the hidden Spectrum counters and shows the ring hint", !b1.el("sheetBody").textContent.includes("Hidden Emotional Spectrum Counters") && !/Green: \d/.test(b1.el("sheetBody").textContent) && b1.el("sheetBody").textContent.includes("Not chosen yet") === false && b1.el("sheetBody").textContent.includes("Blue — Hope"), b1.el("sheetBody").textContent.slice(0, 120));
  b1.el("btnCloseSheet").click();
  b1.setRandom(() => 0); // d20 1 -> fumble
  clickText(b1.el("sceneBody"), "Attempt Green Willpower Override");
  const f1 = stat(b1);
  const rb1 = b1.el("beatWrap").textContent;
  check("ring", "failed override lands on a beat card first and keeps Blue", f1.lockedRing === "Blue" && f1.ringOverride === false && f1.ringAccepted === true && f1.pendingBeat && f1.pendingBeat.kind === "ring" && f1.pendingBeat.result === "fail" && buttons(b1.el("choices")).length === 0 && rb1.includes("OVERRIDE FAILED") && rb1.includes("DC 14") && !!findButton(b1.el("beatWrap"), "Continue"), rb1.slice(0, 120));
  continueBeat(b1);
  check("ring", "Continue after the override beat reveals the 2 Scene 2 options", stat(b1).pendingBeat === null && buttons(b1.el("choices")).length === 2);

  const b2 = bootState(mk({ sceneId: "ch49_s2", chapterNum: 49, entered: {}, lantern: { Green: 0, Blue: 1, Yellow: 4, Red: 0, Indigo: 0, Orange: 4, Violet: 0 }, temperament: { Paragon: 0, Pragmatist: 0, Ruthless: 2 } }));
  check("ring", "Ruthless tie (Yellow/Orange) auto-picks Yellow", stat(b2).lockedRing === "Yellow", stat(b2).lockedRing);
  b2.setRandom(() => 0.999); // d20 20 -> crit
  clickText(b2.el("sceneBody"), "Attempt Green Willpower Override");
  const f2 = stat(b2);
  check("ring", "Composure DC 14 override crit locks Green behind its beat card", f2.lockedRing === "Green" && f2.ringOverride === true && f2.ringAccepted === true && f2.pendingBeat && f2.pendingBeat.result === "pass" && b2.el("beatWrap").textContent.includes("WILLPOWER OVERRIDE · SUCCESS") && b2.el("beatWrap").textContent.includes("CRITICAL SUCCESS"), b2.el("beatWrap").textContent.slice(0, 100));
  continueBeat(b2);
  b2.el("btnSheet").click();
  check("ring", "sheet shows the locked override ring", b2.el("sheetBody").textContent.includes("Green — Willpower (Willpower Override)"));
  b2.el("btnCloseSheet").click();

  const b3 = bootState(mk({ sceneId: "ch49_s2", chapterNum: 49, entered: {}, lantern: { Green: 2, Blue: 1 } }));
  check("ring", "single highest counter (Green) has no override button", stat(b3).lockedRing === "Green" && !!findButton(b3.el("sceneBody"), "Accept the Green Ring") && !findButton(b3.el("sceneBody"), "Attempt Green Willpower Override"));
  clickText(b3.el("sceneBody"), "Accept the Green Ring");
  const r3 = stat(b3);
  check("ring", "accepting the ring shows a ring beat before the Scene 2 options", r3.ringAccepted === true && r3.lockedRing === "Green" && r3.pendingBeat && r3.pendingBeat.kind === "ring" && !!r3.achievements.ring_lock && b3.el("beatWrap").textContent.includes("RING LOCKED · GREEN") && buttons(b3.el("choices")).length === 0);
  continueBeat(b3);
  check("ring", "Continue after the ring beat reveals the Scene 2 options", stat(b3).ringAccepted === true && stat(b3).lockedRing === "Green" && buttons(b3.el("choices")).length === 2);

  const b4 = bootState(mk({ sceneId: "ch50_s1", chapterNum: 50, entered: { ch50_s1: true }, lockedRing: "Blue", ringOverride: true, ringAccepted: true }));
  b4.el("btnSheet").click();
  check("ring", "locked ring persists into Issue 50 and the sheet", stat(b4).lockedRing === "Blue" && b4.el("sheetBody").textContent.includes("Blue — Hope"), b4.el("sheetBody").textContent.slice(0, 140));
});

// ---------- ring, bond and HP payoffs (Issues 14–99) ----------
group("payoff", () => {
  // Ring color changes the scene and the check math after Issue 49.
  const gr = bootState(mk({ sceneId: "ch50_s1", chapterNum: 50, entered: {}, lockedRing: "Green" }));
  const grs = stat(gr), grb = gr.el("sceneBody").textContent;
  check("payoff", "Green ring adds a payoff block and +1 on Scene 2 Composure checks at Issue 50", grb.includes("RING PAYOFF · GREEN") && grb.includes("hard emerald wall") && grs.activeMods.some((m) => m.kind === "bonus" && m.scope === "S2" && m.stats.join() === "Composure" && m.delta === 1) && !grb.includes("RING PAYOFF · BLUE") && grs.leagueTrust === 50, grb.slice(-220));
  const blue = bootState(mk({ sceneId: "ch50_s1", chapterNum: 50, entered: {}, lockedRing: "Blue" }));
  check("payoff", "Blue ring raises League Trust by 5% at Issue 50", stat(blue).leagueTrust === 55 && blue.el("sceneBody").textContent.includes("RING PAYOFF · BLUE"), J({ t: stat(blue).leagueTrust }));
  const indigo = bootState(mk({ sceneId: "ch59_s1", chapterNum: 59, entered: {}, lockedRing: "Indigo", hp: 8 }));
  check("payoff", "Indigo ring heals 1 HP at Issue 59", stat(indigo).hp === 9 && indigo.el("sceneBody").textContent.includes("RING PAYOFF · INDIGO"), J({ hp: stat(indigo).hp }));
  const orange = bootState(mk({ sceneId: "ch50_s1b", chapterNum: 50, entered: {}, lockedRing: "Orange" }));
  check("payoff", "Orange ring pays off on the Issue 50 Scene 1B route too", orange.el("sceneBody").textContent.includes("RING PAYOFF · ORANGE") && stat(orange).activeMods.some((m) => m.kind === "bonus" && m.scope === "S2" && m.stats.join() === "Tactics" && m.delta === 1), orange.el("sceneBody").textContent.slice(-160));
  const noRing = bootState(mk({ sceneId: "ch50_s1", chapterNum: 50, entered: {}, lockedRing: null }));
  check("payoff", "without a locked ring no ring payoff block or bonus applies", !noRing.el("sceneBody").textContent.includes("RING PAYOFF") && !stat(noRing).activeMods.some((m) => m.kind === "bonus" && m.scope === "S2" && m.stats.join() === "Composure" && m.delta === 1), J(stat(noRing).activeMods));

  const egBase = { sceneId: "ch99_s1", chapterNum: 99, entered: {}, powerTier: 5, leagueTrust: 70, nightwingBond: 50, temperament: { Paragon: 3, Pragmatist: 0, Ruthless: 0 }, flags: { origin: "relic" }, secrets: {} };
  const egFail = bootState(mk(Object.assign({}, egBase, { lockedRing: null })));
  egFail.setRandom(() => 0.55); // d20 12
  clickText(egFail.el("choices"), "Choose THE PARAGON");
  const egPass = bootState(mk(Object.assign({}, egBase, { lockedRing: "Green" })));
  const egPassState = stat(egPass);
  check("payoff", "Green ring adds a Scene 1 Composure bonus at Issue 99", egPass.el("sceneBody").textContent.includes("RING PAYOFF · GREEN") && egPassState.activeMods.some((m) => m.kind === "bonus" && m.scope === "S1" && m.stats.join() === "Composure" && m.delta === 1) && egPassState.leagueTrust === 70, J({ mods: egPassState.activeMods, t: egPassState.leagueTrust }));
  egPass.setRandom(() => 0.55); // d20 12 + Composure 1 = 13 vs DC 13
  clickText(egPass.el("choices"), "Choose THE PARAGON");
  check("payoff", "the Green ring flips the Paragon endgame roll from failure to success", stat(egFail).pendingBeat && stat(egFail).pendingBeat.result === "fail" && stat(egPass).pendingBeat && stat(egPass).pendingBeat.result === "pass", J({ f: stat(egFail).pendingBeat && stat(egFail).pendingBeat.result, p: stat(egPass).pendingBeat && stat(egPass).pendingBeat.result }));
  continueBeat(egPass);
  const egLedger = stat(egPass).ledger;
  check("payoff", "the endgame ledger stores takenDown", egLedger && egLedger.ending === "THE PARAGON" && egLedger.takenDown === 0, J(egLedger && { e: egLedger.ending, td: egLedger.takenDown }));

  // Nightwing's Bond: high bond helps, low bond hurts, middle stays neutral.
  const bh = bootState(mk({ sceneId: "ch14_s1", chapterNum: 14, entered: {}, nightwingBond: 70 }));
  const bhb = bh.el("sceneBody").textContent;
  check("payoff", "high Nightwing Bond shows a trust block and +1 on Scene 2 checks", bhb.includes("BOND · NIGHTWING'S TRUST") && bhb.includes("slides the owl coin") && stat(bh).activeMods.some((m) => m.kind === "bonus" && m.scope === "S2" && m.stats.join() === "*" && m.delta === 1) && !bhb.includes("NIGHTWING HOLDS BACK"), bhb.slice(-180));
  const bl = bootState(mk({ sceneId: "ch14_s1", chapterNum: 14, entered: {}, nightwingBond: 20 }));
  const blb = bl.el("sceneBody").textContent;
  check("payoff", "low Nightwing Bond shows a strain block and +1 DC on Scene 2 checks", blb.includes("BOND · NIGHTWING HOLDS BACK") && blb.includes("keeps the owl coin under his palm") && blb.includes("before he shares it") && stat(bl).activeMods.some((m) => m.kind === "dc" && m.scope === "S2" && m.stats.join() === "*" && m.delta === 1) && !blb.includes("NIGHTWING'S TRUST"), blb.slice(-180));
  const bm = bootState(mk({ sceneId: "ch14_s1", chapterNum: 14, entered: {}, nightwingBond: 50 }));
  check("payoff", "middle Nightwing Bond leaves both bond blocks hidden", !bm.el("sceneBody").textContent.includes("BOND · NIGHTWING") && !stat(bm).activeMods.some((m) => (m.kind === "bonus" || m.kind === "dc") && m.scope === "S2" && m.stats.join() === "*"), J(stat(bm).activeMods));
  const b98h = bootState(mk({ sceneId: "ch98_s4", chapterNum: 98, entered: {}, nightwingBond: 70 }));
  const b98l = bootState(mk({ sceneId: "ch98_s4", chapterNum: 98, entered: {}, nightwingBond: 20 }));
  const b98hb = b98h.el("choices").textContent, b98lb = b98l.el("choices").textContent;
  check("payoff", "Nightwing Bond changes the Scene 4 check badges at Issue 98 (+1 vs +1 DC)", b98hb.includes("Composure +1 · DC 14") && b98lb.includes("Composure +0 · DC 15") && b98h.el("sceneBody").textContent.includes("BOND · NIGHTWING'S TRUST") && b98l.el("sceneBody").textContent.includes("BOND · NIGHTWING HOLDS BACK"), J({ h: b98hb.slice(0, 80), l: b98lb.slice(0, 80) }));
  const rH = bootState(mk({ sceneId: "ch98_s4", chapterNum: 98, entered: {}, nightwingBond: 70 }));
  const rL = bootState(mk({ sceneId: "ch98_s4", chapterNum: 98, entered: {}, nightwingBond: 20 }));
  [rH, rL].forEach((x) => { x.setRandom(() => 0.6); clickText(x.el("choices"), "Answer Him with Your Own Name"); });
  check("payoff", "Nightwing Bond decides the same Issue 98 roll (high bond passes, low bond fails)", stat(rH).pendingBeat && stat(rH).pendingBeat.result === "pass" && stat(rL).pendingBeat && stat(rL).pendingBeat.result === "fail", J({ h: stat(rH).pendingBeat && stat(rH).pendingBeat.result, l: stat(rL).pendingBeat && stat(rL).pendingBeat.result }));
  const b99h = bootState(mk(Object.assign({}, egBase, { lockedRing: null, nightwingBond: 70 })));
  check("payoff", "high Nightwing Bond adds +1 on Issue 99 Scene 1 endgame checks", b99h.el("sceneBody").textContent.includes("BOND · NIGHTWING'S TRUST") && stat(b99h).activeMods.some((m) => m.kind === "bonus" && m.scope === "S1" && m.stats.join() === "*" && m.delta === 1), J(stat(b99h).activeMods));

  // HP: Battered at 25% or less, Taken Down at 0.
  const hb3 = bootState(mk({ sceneId: "ch13_s1", chapterNum: 13, entered: {}, hp: 3 }));
  const hb4 = bootState(mk({ sceneId: "ch13_s1", chapterNum: 13, entered: {}, hp: 4 }));
  check("payoff", "Battered activates at 3/14 HP and shows a notice and a −1 check penalty", hb3.el("sceneBody").textContent.includes("BATTERED · −1 TO ALL CHECKS") && hb3.el("choices").textContent.includes("Tactics +1 · DC 12") && !hb4.el("sceneBody").textContent.includes("BATTERED · −1 TO ALL CHECKS") && hb4.el("choices").textContent.includes("Tactics +2 · DC 12"), J({ l: hb3.el("choices").textContent.slice(0, 120), n: hb4.el("choices").textContent.slice(0, 120) }));
  const rollOk = bootState(mk({ sceneId: "ch13_s1", chapterNum: 13, entered: {}, hp: 4 }));
  const rollBad = bootState(mk({ sceneId: "ch13_s1", chapterNum: 13, entered: {}, hp: 3 }));
  [rollOk, rollBad].forEach((x) => { x.setRandom(() => 0.45); clickText(x.el("choices"), "Cut the Slip Lights & Drop"); });
  check("payoff", "Battered turns a passing Scene 1 roll (d20 10 + Tactics) into a mixed result", stat(rollOk).pendingBeat && stat(rollOk).pendingBeat.result === "pass" && stat(rollBad).pendingBeat && stat(rollBad).pendingBeat.result === "mixed", J({ ok: stat(rollOk).pendingBeat && stat(rollOk).pendingBeat.result, bad: stat(rollBad).pendingBeat && stat(rollBad).pendingBeat.result }));
  const td = bootState(mk({ sceneId: "ch49_s3", chapterNum: 49, entered: {}, hp: 1, leagueTrust: 50 }));
  td.setRandom(() => 0);
  clickText(td.el("choices"), "Take the Sector Line with Lantern");
  const tds = stat(td), tdt = td.el("beatWrap").textContent;
  check("payoff", "0 HP: taken down, field-patched to 3 HP, −5% League Trust, +1 Red", tds.hp === 3 && tds.takenDown === 1 && tds.leagueTrust === 45 && tds.lantern.Red === 1 && tds.pendingBeat && tds.pendingBeat.result === "fail" && tdt.includes("Taken down: field patch to 3 HP") && tdt.includes("-5% League Trust") && tdt.includes("+1 Red") && tds.log.some((l) => l.includes("Taken down")), J({ hp: tds.hp, td: tds.takenDown, t: tds.leagueTrust, r: tds.lantern.Red }));
  check("payoff", "after being taken down, the hero is Battered in the same scene", td.el("sceneBody").textContent.includes("BATTERED · −1 TO ALL CHECKS"), td.el("sceneBody").textContent.slice(-160));
  const tdFlaw = bootState(mk({ sceneId: "ch12_s2", chapterNum: 12, entered: {}, hp: 1, leagueTrust: 50, hpDelay: [{ scope: "S2", delta: -1, source: "flaw" }] }));
  check("payoff", "delayed Signature Flaw damage can also take the hero down to 0 HP", stat(tdFlaw).hp === 3 && stat(tdFlaw).takenDown === 1 && stat(tdFlaw).leagueTrust === 45 && stat(tdFlaw).lantern.Red === 1 && stat(tdFlaw).hpDelay.length === 0, J({ hp: stat(tdFlaw).hp, td: stat(tdFlaw).takenDown, delay: stat(tdFlaw).hpDelay }));
  const sh = bootState(mk({ sceneId: "ch13_s1", chapterNum: 13, entered: {}, hp: 3, takenDown: 2 }));
  sh.el("btnSheet").click();
  check("payoff", "sheet shows Battered and the taken-down count", sh.el("sheetBody").textContent.includes("Battered (−1 to all checks)") && sh.el("sheetBody").textContent.includes("taken down 2×"), sh.el("sheetBody").textContent.slice(0, 220));
  const led = bootState(mk({ sceneId: "ch100_s1", chapterNum: 100, entered: {}, hp: 5, takenDown: 2 }));
  const ledBody = led.el("sceneBody").textContent;
  check("payoff", "ledger shows Hit Points and the taken-down count", ledBody.includes("Hit Points") && ledBody.includes("5 / 14 · taken down 2×"), ledBody.slice(0, 220));
});

// ---------- Table-Talk / Improv + Signature Flaw shapes ----------
group("improv", () => {
  const b = bootState(mk({ sceneId: "ch13_s1", chapterNum: 13, entered: {}, surges: 2 }));
  clickText(b.el("improvWrap"), "Table-Talk / Improv Slot");
  b.setRandom(() => 0.999); // d20 20 + Tactics 2 = 22 vs DC 11
  clickText(b.el("improvWrap"), "Roll the Check");
  const s = stat(b);
  const bt = b.el("beatWrap").textContent;
  check("improv", "compact-issue improv: success beat grants +1 on the next check and names the roll", s.improvUsed.ch13_s1 === true && s.surges === 2 && s.activeMods.some((m) => m.source === "improv" && m.kind === "bonus" && m.scope === "next" && m.stats.join() === "*" && m.delta === 1) && s.pendingBeat && s.pendingBeat.kind === "improv" && bt.includes("IMPROV SUCCESS · Tactics Check (22 vs DC 11)") && bt.includes("+1 check (next)") && !!s.achievements.table_talk, bt.slice(0, 180));
  continueBeat(b);
  check("improv", "Continue returns to the choices; the slot is used and the +1 shows on every badge", stat(b).pendingBeat === null && b.el("improvWrap").textContent.includes("slot used") && b.el("choices").textContent.includes("Tactics +3 · DC 12") && b.el("choices").textContent.includes("Impact +4 · DC 13") && !b.el("choices").textContent.includes("Tactics +2 · DC 12"), b.el("choices").textContent.slice(0, 260));
  check("improv", "the +1 next-check mod is still pending until the next check", stat(b).activeMods.some((m) => m.source === "improv" && m.scope === "next" && m.delta === 1));

  const f = bootState(mk({ sceneId: "ch13_s1", chapterNum: 13, entered: {} }));
  clickText(f.el("improvWrap"), "Table-Talk / Improv Slot");
  f.setRandom(() => 0); // d20 1 -> fail
  clickText(f.el("improvWrap"), "Roll the Check");
  const fs = stat(f);
  check("improv", "failed improv is spent with no effect and shows IMPROV FAILED", fs.improvUsed.ch13_s1 === true && !fs.activeMods.some((m) => m.source === "improv") && fs.pendingBeat && fs.pendingBeat.kind === "improv" && fs.pendingBeat.result === "fail" && f.el("beatWrap").textContent.includes("IMPROV FAILED"), f.el("beatWrap").textContent.slice(0, 160));

  // Signature Flaw shapes on ch12_s1 (all six stat assignments exist; test the four effect shapes)
  const clout = bootState(mk({ sceneId: "ch12_s1", chapterNum: 12, entered: {} }));
  const cs = stat(clout);
  check("improv", "Clout -1 flaw on ch12_s1: S2 Clout -1 mod and flaw panel", cs.activeMods.some((m) => m.source === "flaw" && m.scope === "S2" && m.stats.join() === "Clout" && m.delta === -1) && clout.el("sceneBody").textContent.includes("Signature Flaw · Clout −1") && clout.el("sceneBody").textContent.includes("Cost: -1 on Scene 2 Clout checks."), clout.el("sceneBody").textContent.slice(-160));
  const compStats = { Impact: 3, Reflex: 2, Resilience: 1, Tactics: 1, Composure: -1, Clout: 0 };
  const comp = bootState(mk({ sceneId: "ch12_s1", chapterNum: 12, entered: {}, stats: compStats }));
  check("improv", "Composure -1 flaw: next-composure -1 mod", stat(comp).activeMods.some((m) => m.source === "flaw" && m.scope === "next" && m.stats.join() === "Composure" && m.delta === -1) && comp.el("sceneBody").textContent.includes("Signature Flaw · Composure −1"), J(stat(comp).activeMods));
  const resStats = { Impact: 3, Reflex: 2, Resilience: -1, Tactics: 1, Composure: 0, Clout: 1 };
  const res = bootState(mk({ sceneId: "ch12_s1", chapterNum: 12, entered: {}, stats: resStats }));
  check("improv", "Resilience -1 flaw: -1 HP delayed to Scene 2", stat(res).hpDelay.some((d) => d.scope === "S2" && d.delta === -1) && stat(res).hp === 14, J(stat(res).hpDelay));
  const res2 = bootState(mk({ sceneId: "ch12_s2", chapterNum: 12, entered: {}, stats: resStats, hpDelay: [{ scope: "S2", delta: -1, source: "flaw" }] }));
  check("improv", "the delayed -1 HP lands on entering Scene 2 and clears", stat(res2).hp === 13 && stat(res2).hpDelay.length === 0, J({ hp: stat(res2).hp, delay: stat(res2).hpDelay }));
  const impStats = { Impact: -1, Reflex: 2, Resilience: 1, Tactics: 3, Composure: 0, Clout: 1 };
  const imp = bootState(mk({ sceneId: "ch12_s1", chapterNum: 12, entered: {}, stats: impStats }));
  check("improv", "Impact -1 flaw: Scene 2 force checks need a Surge", stat(imp).requireSurge.length === 1 && stat(imp).requireSurge[0].scope === "S2" && stat(imp).requireSurge[0].stats.includes("Impact") && stat(imp).requireSurge[0].stats.includes("POWER"), J(stat(imp).requireSurge));

  // ch3_s2 from 2B: penalty already cleared, and improv slot shows "Effect: Removes ..." in the Surge prompt
  const cb = bootState(mk({ sceneId: "ch12_s1", chapterNum: 12, entered: {} }));
  clickText(cb.el("improvWrap"), "Table-Talk / Improv Slot");
  check("improv", "Surge-spent improv prompt lists the effect", cb.el("improvWrap").textContent.includes("Effect: Removes Scene 2B penalty"), cb.el("improvWrap").textContent.slice(0, 160));
  clickText(cb.el("improvWrap"), "Spend 1 Heroic Surge");
  check("improv", "Surge-spent improv renders a beat card and spends 1 Surge", stat(cb).surges === 1 && stat(cb).pendingBeat && stat(cb).pendingBeat.kind === "improv" && cb.el("beatWrap").textContent.includes("SURGE SPENT (1 SURGE)"), cb.el("beatWrap").textContent.slice(0, 120));
  const st = bootState(mk({ sceneId: "ch2_s3", chapterNum: 2, entered: { ch2_s3: true } }));
  check("improv", "auto-continue scene shows no improv slot and no Surge bar", buttons(st.el("improvWrap")).length === 0 && st.el("surgeBar").style.display === "none");
});

// ---------- reaction beats, Counter-Offers, surge, mixed result, shared Scene 2 carry ----------
group("beat", () => {
  // ch2_s2 beat with no flaw: crit pass, Magnetism reply, no flaw row
  const b = bootState(mk({ sceneId: "ch2_s2", chapterNum: 2, entered: {} }));
  b.setRandom(() => 0.999);
  clickText(b.el("choices"), "Precision Control");
  const s = stat(b);
  const bt = b.el("beatWrap").textContent;
  check("beat", "crit beat shows SUCCESS, d20 line, CRITICAL SUCCESS and Natural 20", s.sceneId === "ch2_s2" && s.pendingBeat && s.pendingBeat.result === "pass" && bt.includes("SUCCESS · Impact Check (23 vs DC 11)") && bt.includes("d20 (20) + Impact (+3) = 23 vs DC 11.") && bt.includes("CRITICAL SUCCESS") && !!s.achievements.natural_twenty, bt.slice(0, 180));
  check("beat", "ch2_s2 Magnetism beat reply carries the concrete clause and no generic Archetype wording", bt.includes("Magnetism You tug only the tin bottle caps clean off the glass") && !/archetype/i.test(bt), bt.slice(0, 240));
  check("beat", "a scene without a Signature Flaw beat shows no flaw row", !bt.includes("SIGNATURE FLAW"), bt.slice(0, 160));
  check("beat", "beat deltas include +5% League Trust, +5% Nightwing's Bond and +1 Green", bt.includes("+5% League Trust") && bt.includes("+5% Nightwing's Bond") && bt.includes("+1 Green"), bt.slice(0, 280));
  check("beat", "Continue button names Scene 3", !!findButton(b.el("beatWrap"), "Continue — Scene 3"), buttons(b.el("beatWrap")).map((x) => x.textContent).join("|"));
  const reload = boot(Object.assign({}, b.store));
  check("beat", "reload while the beat card is up keeps the same beat and Continue target", reload.state().sceneId === "ch2_s2" && !!reload.state().pendingBeat && reload.el("beatWrap").textContent.includes("Magnetism You tug only") && !!findButton(reload.el("beatWrap"), "Continue — Scene 3"), reload.el("beatWrap").textContent.slice(0, 140));
  continueBeat(reload);
  check("beat", "Continue after a mid-beat reload advances to ch2_s3", reload.state().sceneId === "ch2_s3");

  // ch2_s1 pass + reply speaker + ch2_s3 auto-continue
  const p = bootState(mk({ sceneId: "ch2_s1", chapterNum: 2, entered: {} }));
  p.setRandom(() => 0.999);
  clickText(p.el("choices"), "Ask About Bruce's Feed");
  const ps = stat(p);
  const pt = p.el("beatWrap").textContent;
  check("beat", "ch2_s1 pass beat: crit SUCCESS, Nightwing reply, deltas, flaw row", ps.pendingBeat && ps.pendingBeat.result === "pass" && pt.includes("SUCCESS · Tactics Check (22 vs DC 10)") && pt.includes("Nightwing") && pt.includes("Probably both.") && pt.includes("+5% League Trust") && pt.includes("SIGNATURE FLAW · Clout −1") && pt.includes("Triggered automatically in this scene"), pt.slice(0, 260));
  continueBeat(p);
  check("beat", "Continue advances from ch2_s1 to ch2_s2", stat(p).sceneId === "ch2_s2");

  // Mixed result: check without a fail bullet has its own text and weaker effects
  const m = bootState(mk({ sceneId: "ch2_s1", chapterNum: 2, entered: {} }));
  m.setRandom(() => 0);
  clickText(m.el("choices"), "Own the Pressure");
  const ms = stat(m);
  const mt = m.el("beatWrap").textContent;
  check("beat", "dialogue check without a fail bullet resolves MIXED with its own text and weaker effects", ms.pendingBeat && ms.pendingBeat.result === "mixed" && mt.includes("MIXED RESULT · Composure Check (1 vs DC 10)") && mt.includes("Nightwing nods once.") && !mt.includes("Good. Keep that feeling.") && mt.includes("+5% Nightwing's Bond") && mt.includes("+1 Indigo") && !mt.includes("+10% Nightwing's Bond") && ms.nightwingBond === 55 && ms.lantern.Indigo === 1 && ms.sceneId === "ch2_s1" && ms.flowchart.choices.some((c) => c.kind === "option" && c.result === "MIXED"), mt.slice(0, 240));
  continueBeat(m);
  check("beat", "Continue after a mixed beat advances to ch2_s2", stat(m).sceneId === "ch2_s2");

  // Generated mixed result on a late-issue check with no written fail bullet and no success fx
  const gOpt = getSc("ch13_s1").options.find((o) => o.label === "Cut the Slip Lights & Drop");
  const g = bootState(mk({ sceneId: "ch13_s1", chapterNum: 13, entered: {} }));
  g.setRandom(() => 0);
  clickText(g.el("choices"), "Cut the Slip Lights & Drop");
  const gs = stat(g);
  const gt = g.el("beatWrap").textContent;
  check("beat", "late-issue check without a fail bullet resolves MIXED with generated text and a weaker effect", !!gOpt && !!gOpt.mixed && gs.pendingBeat && gs.pendingBeat.result === "mixed" && gt.includes("MIXED RESULT") && gt.includes(gOpt.mixed.text.slice(0, 40)) && !gt.includes("You pull it off.") && gs.leagueTrust === 49 && gs.sceneId === "ch13_s1", gt.slice(0, 220));
  continueBeat(g);
  check("beat", "Continue after the generated mixed beat advances to ch13_s2", stat(g).sceneId === "ch13_s2");

  // Surge toggle with advantage
  const bs = bootState(mk({ sceneId: "ch3_s1", chapterNum: 3, entered: {}, surges: 2 }));
  const stText = bs.el("surgeText").textContent;
  check("beat", "Surge toggle is labeled as a pre-roll modifier with its exact cost and state", stText.includes("Pre-Roll Modifier · Heroic Surge: Roll with Advantage") && stText.includes("Cost: 1 Surge") && stText.includes("You have 2/2 Surges") && bs.el("btnSurge").textContent.includes("OFF — no Surge spent"), stText);
  bs.el("btnSurge").click();
  check("beat", "armed Surge shows its armed state", bs.el("surgeText").textContent.includes("ARMED") && bs.el("btnSurge").textContent.includes("ON — next roll costs 1 Surge"));
  let calls = 0;
  bs.setRandom(() => { calls += 1; return calls === 1 ? 0.05 : 0.999; }); // d20: 2, then 20 -> adv keeps 20
  clickText(bs.el("choices"), "Talk It Down");
  const ss = stat(bs);
  const sbt = bs.el("beatWrap").textContent;
  check("beat", "advantage roll spends exactly 1 Surge and shows both d20s", ss.surges === 1 && ss.pendingBeat && ss.pendingBeat.usedAdv === true && /Adv \[2, 20\] → 20 \+ \w+ \(([+-]\d+)\) = \d+ vs DC 11\./.test(sbt) && sbt.includes("ADVANTAGE (1 SURGE SPENT)"), sbt.slice(0, 200));

  // Counter-Offer saved (ch3_s2)
  const bo = bootState(mk({ sceneId: "ch3_s2", chapterNum: 3, entered: { ch3_s2: true }, surges: 2 }));
  bo.setRandom(() => 0);
  clickText(bo.el("choices"), "Chase the Runner");
  const so = stat(bo);
  check("beat", "failed offer check shows its beat first, then holds the Counter-Offer", so.sceneId === "ch3_s2" && so.pendingOffer && so.pendingBeat && so.pendingBeat.offerPending === true && !!findButton(bo.el("beatWrap"), "Continue — Counter-Offer") && buttons(bo.el("offerWrap")).length === 0, J({ beat: so.pendingBeat && so.pendingBeat.result, offer: !!so.pendingOffer }));
  continueBeat(bo);
  const so2 = stat(bo);
  check("beat", "Continue opens the Counter-Offer panel without leaving the scene", so2.sceneId === "ch3_s2" && so2.pendingBeat === null && so2.pendingOffer && !!findButton(bo.el("offerWrap"), "Let the Roll Stand") && buttons(bo.el("choices")).length === 0);
  clickText(bo.el("offerWrap"), "1 Heroic Surge");
  const sobs = stat(bo);
  check("beat", "Counter-Offer save shows its own beat card, spends 1 Surge, unlocks Last-Second Save", sobs.pendingBeat && sobs.pendingBeat.kind === "offer" && sobs.pendingBeat.result === "pass" && sobs.surges === 1 && sobs.hp === 13 && bo.el("beatWrap").textContent.includes("SURGE SPENT · Civilian Counter-Offer Saved") && bo.el("beatWrap").textContent.includes("-1 HP") && !!sobs.achievements.counter_offer_saved && sobs.pendingOffer === null && sobs.flags.clerk_critical === undefined, bo.el("beatWrap").textContent.slice(0, 200));
  continueBeat(bo);
  check("beat", "Continue after the Counter-Offer beat moves to ch3_s3", stat(bo).sceneId === "ch3_s3");

  // Counter-Offer save with empty fx (ch6_s2): no empty METER DELTAS block
  const c6 = bootState(mk({ sceneId: "ch6_s2", chapterNum: 6, entered: { ch6_s2: true }, surges: 2 }));
  c6.setRandom(() => 0);
  clickText(c6.el("choices"), "Diffuse & Redirect Them");
  continueBeat(c6);
  clickText(c6.el("offerWrap"), "1 Heroic Surge");
  const c6s = stat(c6);
  const c6t = c6.el("beatWrap").textContent;
  check("beat", "ch6_s2 empty-fx Counter-Offer save shows the beat with no empty () or METER DELTAS block", c6s.pendingBeat && c6s.pendingBeat.kind === "offer" && c6t.includes("SURGE SPENT · Cover Counter-Offer Saved") && c6t.includes("You break clean across the laundromat roof") && !c6t.includes("()") && !c6t.includes("METER DELTAS") && c6s.surges === 1 && c6s.flags.ch6_bpd_flagged === undefined, c6t.slice(0, 220));
  continueBeat(c6);
  check("beat", "Continue after the ch6_s2 Counter-Offer beat moves to ch6_s3", stat(c6).sceneId === "ch6_s3");

  // Scene body: shared Scene 2 carry-over + prompt + auto scene
  const sb = bootState(mk({ sceneId: "ch3_s2", chapterNum: 3, entered: { ch3_s2: true }, prevSceneId: "ch3_s2a" }));
  check("beat", "shared Scene 2 with prev 2A shows carried opening, own prose and one choice prompt", sb.el("sceneBody").textContent.includes("Eastside Pharmacy Rear Door, 10:09 PM") && sb.el("sceneBody").textContent.includes("As you close in") && countClass(sb.el("choices"), "choice-prompt") === 1 && sb.el("choices").textContent.includes("Handle the military-grade jammer:"));
  const nb = bootState(mk({ sceneId: "ch3_s1", chapterNum: 3, entered: { ch3_s1: true } }));
  check("beat", "a normal scene shows its choice prompt", countClass(nb.el("choices"), "choice-prompt") === 1, countClass(nb.el("choices"), "choice-prompt"));
  const au = bootState(mk({ sceneId: "pro_relic_3", chapterNum: 0, entered: { pro_relic_3: true } }));
  check("beat", "an auto-continue scene shows Continue and no choice prompt", countClass(au.el("choices"), "choice-prompt") === 0 && !!findButton(au.el("choices"), "Continue — Issue 2"));

  // Full option-button scan: every option button (pass and fail) and every endgame button shows a beat first.
  let scanned = 0, expected = 0;
  const bad = [];
  const scanOptions = (id, sc, chapterNum) => {
    if (!sc.options || !sc.options.length) return;
    expected += sc.options.length * 2;
    for (let oi = 0; oi < sc.options.length; oi++) {
      for (const mode of ["pass", "fail"]) {
        const b = bootState(mk({ sceneId: id, chapterNum, entered: {}, surges: 2, maxSurges: 2, hp: 14 }));
        if (id === "ch49_s2") { clickText(b.el("sceneBody"), "Accept the "); continueBeat(b); }
        b.setRandom(() => (mode === "pass" ? 0.999 : 0));
        let bs = rawButtons(b.el("choices"));
        if (bs.length !== sc.options.length) { bad.push(id + " button count " + bs.length + " != " + sc.options.length); continue; }
        if (bs[oi].disabled) { b.el("btnSurge").click(); bs = rawButtons(b.el("choices")); }
        if (bs[oi].disabled) { bad.push(id + "#" + oi + " " + mode + " still disabled"); continue; }
        const beforeId = stat(b).sceneId;
        bs[oi].click();
        const after = stat(b);
        scanned++;
        if (after.sceneId !== beforeId || !after.pendingBeat || after.pendingBeat.kind !== "option" || !findButton(b.el("beatWrap"), "Continue")) {
          bad.push(id + "#" + oi + " " + mode + " scene=" + after.sceneId + " beat=" + (after.pendingBeat && after.pendingBeat.kind) + " next=" + (after.pendingBeat && after.pendingBeat.next));
        }
      }
    }
  };
  for (const pr of WP.prologues) for (const [id, sc] of Object.entries(pr.scenes)) scanOptions(id, sc, 0);
  for (const ch of WP.chapters) for (const [id, sc] of Object.entries(ch.scenes)) scanOptions(id, sc, ch.num);
  // Endgames: a Paragon run with five casualties opens THE PARAGON and THE THREAT and locks THE WILDCARD.
  const egSc = getSc("ch99_s1");
  const egPre = mk({ sceneId: "ch99_s1", chapterNum: 99, entered: {}, lockedRing: "Blue", powerTier: 5, surges: 2, leagueTrust: 70, temperament: { Paragon: 3, Pragmatist: 0, Ruthless: 0 }, flags: { origin: "relic", clerk_critical: true, ch5_core_scarred: true, ch6_bpd_flagged: true, ch7_substation_lost: true, ch8_narrows_gassed: true } });
  let egOpen = 0, egLocked = 0;
  for (let ei = 0; ei < egSc.endgames.length; ei++) {
    const probe = bootState(JSON.parse(JSON.stringify(egPre)));
    const probeBtn = rawButtons(probe.el("choices"))[ei];
    if (!probeBtn) { bad.push("ch99_s1 endgame button missing " + ei); continue; }
    if (probeBtn.disabled) {
      egLocked++;
      if (!probeBtn.textContent.includes("Locked") || !probe.el("choices").textContent.includes("Locked —")) bad.push("ch99_s1 endgame " + ei + " locked card lacks reason");
      continue;
    }
    egOpen++;
    expected += 2;
    for (const mode of ["pass", "fail"]) {
      const b = bootState(JSON.parse(JSON.stringify(egPre)));
      b.setRandom(() => (mode === "pass" ? 0.999 : 0));
      const bs = rawButtons(b.el("choices"));
      if (!bs[ei]) { bad.push("ch99_s1 endgame button missing " + ei); continue; }
      bs[ei].click();
      const after = stat(b);
      scanned++;
      if (after.sceneId !== "ch99_s1" || !after.pendingBeat || after.pendingBeat.kind !== "endgame" || !findButton(b.el("beatWrap"), "Continue")) bad.push("ch99_s1 endgame " + ei + " " + mode + " scene=" + after.sceneId + " beat=" + (after.pendingBeat && after.pendingBeat.kind));
    }
  }
  check("beat", `all ${expected} choice buttons (options pass + fail, open endgames pass + fail = ${scanned} clicks) show a beat card instead of skipping ahead`, egOpen === 2 && egLocked === 1 && scanned === expected && bad.length === 0, "scanned=" + scanned + " expected=" + expected + " open=" + egOpen + " locked=" + egLocked + " bad=" + bad.slice(0, 8).join(" || "));
});

// ---------- Archetype-specific action copy ----------
group("archetype", () => {
  const ARCHS = ["Radiation / Spectrum Control", "Magnetism", "Gravity / Telekinesis", "Density Shifting", "Bio-Signal / Neural Static", "Thermal / Heat Siphon", "Elasticity / Kinetic Rubber", "Sonic / Resonance Pulse"];
  const sc = getSc("ch2_s2");
  const descs = new Set();
  for (const a of ARCHS) {
    const b = bootState(mk({ sceneId: "ch2_s2", chapterNum: 2, entered: {}, profile: Object.assign({}, base.profile, { archetype: a }) }));
    const btns = buttons(b.el("choices"));
    const btn = btns[0];
    const txt = btn ? btn.textContent : "";
    const clause = String(sc.options[0].success.arch[a]).replace(/[.!?]+$/, "");
    descs.add(txt);
    check("archetype", `ch2_s2 Precision Control shows concrete ${a} copy`, !!btn && txt.includes("Precision Control") && txt.includes(a) && txt.includes(clause) && !/archetype/i.test(txt), txt.slice(0, 180));
    b.setRandom(() => 0.999);
    btn.click();
    const bt = b.el("beatWrap").textContent;
    check("archetype", `ch2_s2 ${a} beat reply uses the matching clause`, bt.includes(a) && bt.includes(clause) && !/archetype/i.test(bt), bt.slice(0, 200));
  }
  check("archetype", "all 8 archetypes render 8 distinct ch2_s2 descriptions", descs.size === 8, [...descs].map((d) => d.slice(0, 48)).join(" || "));

  const archScenes = [];
  for (const ch of WP.chapters) for (const [id, s] of Object.entries(ch.scenes)) {
    const rel = (s.options || []).some((o) => (o.success && o.success.arch) || /archetype/i.test(o.label || "") || /archetype/i.test(o.desc || ""));
    if (rel) archScenes.push([id, s, ch.num]);
  }
  let checked = 0; const bad = [];
  for (const a of ARCHS) {
    for (const [id, s, chNum] of archScenes) {
      const b = bootState(mk({ sceneId: id, chapterNum: chNum, entered: {}, profile: Object.assign({}, base.profile, { archetype: a }) }));
      if (s.ring) { clickText(b.el("sceneBody"), "Accept the "); continueBeat(b); }
      const btns = buttons(b.el("choices"));
      s.options.forEach((o, oi) => {
        const hasArch = !!(o.success && o.success.arch);
        const rel = hasArch || /archetype/i.test(o.label || "") || /archetype/i.test(o.desc || "");
        if (!rel) return;
        checked++;
        const txt = btns[oi] ? btns[oi].textContent : "";
        const clause = hasArch && o.success.arch[a] ? String(o.success.arch[a]).replace(/[.!?]+$/, "") : "";
        const ok = !!btns[oi] && txt.includes(a) && !/archetype/i.test(txt) && (!hasArch || txt.includes(clause));
        if (!ok) bad.push(id + "#" + oi + " [" + a + "] :: " + txt.slice(0, 150));
      });
    }
  }
  check("archetype", `all ${checked} Archetype-related option buttons render concrete per-archetype text (0 generic "Archetype" wording)`, bad.length === 0 && checked > 650, "checked=" + checked + " bad=" + bad.slice(0, 6).join(" || "));

  const lb = bootState(mk({ sceneId: "ch2_s2", chapterNum: 2, entered: {} }));
  const legend = lb.el("choices").textContent;
  check("archetype", "choice legend explains stat badges, OR lanes, Story, and Surge/Improv costs", legend.includes("How to read the badges") && legend.includes("Roll 1d20 + Stat vs DC") && legend.includes("OR lanes") && legend.includes("Story = no dice") && legend.includes("Needs Surge") && legend.includes("Spend 1 Surge for automatic success") && legend.includes("Table-Talk / Improv = once per scene"), legend.slice(0, 240));
  const badges = walk(lb.el("choices")).filter((n) => n.className && String(n.className).includes("dc-badge"));
  check("archetype", "check badges carry a tooltip with the dice formula and OR lanes", badges.length >= 2 && badges.some((n) => n.attrs && /roll 1d20 \+ .* vs DC/i.test(n.attrs.title || "")) && badges.some((n) => n.attrs && /OR lanes/.test(n.attrs.title || "")), J(badges.map((n) => n.attrs && n.attrs.title)));
});

// ---------- Hero name in NPC dialogue ----------
group("hero-name", () => {
  const b = bootState(mk({ sceneId: "ch2_s1", chapterNum: 2, entered: {} }));
  const body = b.el("sceneBody").textContent;
  check("hero-name", "NPC dialogue uses the hero's name", body.includes("Okay, Harness—you survived night one") && !body.includes("{hero}"), body.slice(0, 180));
  const custom = bootState(mk({ sceneId: "ch9_s3", chapterNum: 9, entered: {}, profile: Object.assign({}, base.profile, { heroName: "Tally" }) }));
  const cbody = custom.el("sceneBody").textContent;
  check("hero-name", "a custom hero name replaces the {hero} token", cbody.includes("Day one down, Tally. Hear that?") && !cbody.includes("{hero}") && !cbody.includes("Harness"), cbody.slice(0, 180));
  const late = bootState(mk({ sceneId: "ch98_s1", chapterNum: 98, entered: {} }));
  const lb = late.el("sceneBody").textContent;
  check("hero-name", "late-campaign NPC dialogue keeps the hero's name", lb.includes("this is what it was for, Harness.") && !lb.includes("{hero}"), lb.slice(0, 160));
  const heroRows = walk(b.el("sceneBody")).filter((n) => typeof n.className === "string" && n.className.split(/\s+/).includes("dialogue-row") && n.className.split(/\s+/).includes("hero"));
  check("hero-name", "Issue 2 shows a hero spoken line with the hero's name as speaker", heroRows.length === 1 && heroRows[0].textContent.includes("Harness") && heroRows[0].textContent.includes("Then I'll try to fail with style.") && body.includes("No promises, Harness. He grades everything."), heroRows.map((n) => n.textContent.slice(0, 100)).join(" | "));
  const customHero = bootState(mk({ sceneId: "ch2_s1", chapterNum: 2, entered: {}, profile: Object.assign({}, base.profile, { heroName: "Tally" }) }));
  const chBody = customHero.el("sceneBody").textContent;
  check("hero-name", "a custom hero name drives both hero speech and an NPC name-address", chBody.includes("No promises, Tally. He grades everything.") && chBody.includes("Then I'll try to fail with style.") && !chBody.includes("{hero}") && !chBody.includes("Harness"), chBody.slice(0, 160));
  const prel = bootState(mk({ sceneId: "pro_relic_3", chapterNum: 0, entered: {} }));
  const prelHero = walk(prel.el("sceneBody")).filter((n) => typeof n.className === "string" && n.className.split(/\s+/).includes("dialogue-row") && n.className.split(/\s+/).includes("hero"));
  check("hero-name", "the Alien Relic prologue closes with a hero spoken line", prelHero.length === 1 && prel.el("sceneBody").textContent.includes("I'll come upstairs. But I want answers before anyone puts a scanner on me.") && prelHero[0].textContent.includes("Harness"), prelHero.map((n) => n.textContent.slice(0, 80)).join(" | "));
});

// ---------- Endgames + Issue 99/100 ledger ----------
const ENDGAME_FX = {
  "THE PARAGON": { trust: 25, bond: 0, lantern: { Green: 2, Blue: 2 }, banner: "paragon", flag: "paragon" },
  "THE WILDCARD": { trust: 0, bond: 25, lantern: { Yellow: 2, Indigo: 2 }, banner: "wildcard", flag: "wildcard" },
  "THE THREAT": { trust: -25, bond: 0, lantern: { Red: 2, Orange: 2 }, banner: "threat", flag: "threat" }
};
const hasBanner = (root, cls) => walk(root).filter((n) => { const c = String(n.className || "").split(/\s+/); return c.includes("ending-banner") && c.includes(cls); }).length;
const egOf = (name) => getSc("ch99_s1").endgames.find((x) => x.ending === name);
group("ledger", () => {
  const seed = (overrides) => {
    const b = bootState(mk(Object.assign({
      sceneId: "ch99_s1", chapterNum: 99, lockedRing: "Blue", powerTier: 5, leagueTrust: 60, nightwingBond: 60,
      temperament: { Paragon: 0, Pragmatist: 3, Ruthless: 0 }, lantern: { Green: 1, Blue: 5, Yellow: 0, Red: 0, Indigo: 0, Orange: 0, Violet: 0 },
      hp: 9, maxHp: 14, surges: 2, entered: {},
      flags: { origin: "relic", clerk_critical: true, ch2_drill_clean: true }, secrets: { ch3_hid_flicker: true }
    }, overrides || {})));
    b.setRandom(overrides && overrides.__random ? overrides.__random : () => 0.999);
    return b;
  };
  const b0 = seed();
  const btns0 = rawButtons(b0.el("choices"));
  const b0t = b0.el("choices").textContent;
  check("ledger", "Issue 99 Scene 1 shows three endgame cards; a Pragmatist run opens only THE WILDCARD and locks the rest", btns0.length === 3 && btns0[0].disabled && !btns0[1].disabled && btns0[2].disabled && !!findButton(b0.el("choices"), "Choose THE WILDCARD") && !findButton(b0.el("choices"), "Choose THE PARAGON") && !findButton(b0.el("choices"), "Choose THE THREAT") && b0t.includes("How to read the badges") && b0t.includes("This records the final Campaign Ledger.") && b0t.includes("Requirement: Needs League Trust 60% or higher and a Paragon temperament.") && b0t.includes("Locked — Needs a Paragon temperament. Your record leans Pragmatist.") && b0t.includes("Locked — Needs League Trust below 35%, a Ruthless temperament, or 5 or more casualties. You have 60% trust, a Pragmatist record, and 1 casualty.") && countClass(b0.el("choices"), "eg-lock") === 2 && countClass(b0.el("choices"), "locked") >= 2 && !!findButton(b0.el("improvWrap"), "Table-Talk / Improv Slot"), btns0.map((x) => (x.disabled ? "[locked] " : "") + x.textContent.slice(0, 40)).join(" | "));
  check("ledger", "entering Issue 99 unlocks Darkseid Is... Survived", !!stat(b0).achievements.darkseid_survivor, J(Object.keys(stat(b0).achievements || {})));

  // All three endings: pick, beat, ch99_s2, ledger ch100_s1 (each seed opens its own ending)
  const epilogues = new Set();
  const gateFor = {
    "THE PARAGON": { leagueTrust: 60, temperament: { Paragon: 3, Pragmatist: 0, Ruthless: 0 } },
    "THE WILDCARD": { leagueTrust: 60, temperament: { Paragon: 0, Pragmatist: 3, Ruthless: 0 } },
    "THE THREAT": { leagueTrust: 60, temperament: { Paragon: 0, Pragmatist: 0, Ruthless: 3 } }
  };
  for (const e of getSc("ch99_s1").endgames) {
    const fx = ENDGAME_FX[e.ending];
    const b = seed(gateFor[e.ending]);
    clickText(b.el("choices"), "Choose " + e.ending);
    const mid = stat(b);
    const mbt = b.el("beatWrap").textContent;
    check("ledger", `${e.ending}: endgame pick shows its beat card while still on ch99_s1`, mid.sceneId === "ch99_s1" && mid.ending === e.ending && mid.pendingBeat && mid.pendingBeat.kind === "endgame" && mid.pendingBeat.result === "pass" && mid.pendingBeat.ending === e.ending && mbt.includes(e.ending + " · SUCCESS") && mbt.includes("DC 13") && !!findButton(b.el("beatWrap"), "Continue — Scene 2") && buttons(b.el("choices")).length === 0 && !mid.ledger, mbt.slice(0, 140));
    check("ledger", `${e.ending}: success fx apply the ending flag, meter and lantern deltas`, mid.flags.endgame === fx.flag && mid.leagueTrust === 60 + fx.trust && mid.nightwingBond === 60 + fx.bond && Object.keys(fx.lantern).every((c) => mid.lantern[c] === (c === "Blue" ? 5 : c === "Green" ? 1 : 0) + fx.lantern[c]), J({ flags: mid.flags, trust: mid.leagueTrust, bond: mid.nightwingBond, lantern: mid.lantern }));
    continueBeat(b);
    const s2 = stat(b);
    check("ledger", `${e.ending}: Continue records ending + ledger, then stops on ch99_s2 (The Closing Flash)`, s2.sceneId === "ch99_s2" && s2.pendingBeat === null && s2.ending === e.ending && s2.ledger && s2.ledger.ending === e.ending && s2.ledger.rollPassed === true && s2.ledger.epilogue.length === e.outcomeBlocks.length && b.el("sceneBody").textContent.includes("A blinding column of light") && !!findButton(b.el("choices"), "Continue — Next Issue") && buttons(b.el("choices")).length === 1, J({ scene: s2.sceneId, L: s2.ledger && s2.ledger.ending }));
    const L = s2.ledger;
    check("ledger", `${e.ending}: ledger stores hero, Origin, ring, Tier 5, HP, meters`, L.heroName === "Harness" && L.civilianName === "Rae Holt" && L.origin === "Alien Relic" && L.lockedRing === "Blue" && L.powerTier === 5 && L.hp === 9 && L.leagueTrust === 60 + fx.trust && L.nightwingBond === 60 + fx.bond, J({ hero: L.heroName, trust: L.leagueTrust, bond: L.nightwingBond, ring: L.lockedRing }));
    clickText(b.el("choices"), "Continue — Next Issue");
    const s3 = stat(b);
    const body = b.el("sceneBody").textContent;
    const L3 = s3.ledger;
    check("ledger", `${e.ending}: ch99_s2 Continue opens the ledger at Issue 100 (ch100_s1)`, s3.sceneId === "ch100_s1" && s3.chapterNum === 100 && b.el("sceneChapter").textContent === "Issue 100 of 100 · Epilogue: The Three Endgames" && s3.pendingBeat === null && !!s3.flowchart.visited.ch100_s1 && s3.flowchart.endings[e.ending].result === "clean", J({ scene: s3.sceneId, ch: s3.chapterNum }));
    check("ledger", `${e.ending}: the ledger opens without an Issue 100 patch-up block or mission reset`, s3.patchNotice === null && !body.includes("PATCH-UP") && s3.hp === 9 && s3.surges === 2, J({ hp: s3.hp, surges: s3.surges, patch: s3.patchNotice }));
    check("ledger", `${e.ending}: ledger banner, label and epilogue caption with FIN.`, body.includes("ENDING: " + e.ending) && body.includes("Final Campaign Ledger · Recorded in Save File") && body.includes("Endgame " + e.letter + " — " + e.ending) && body.includes("Closing Caption:") && body.includes("FIN.") && L3.endingLabel.startsWith("Endgame " + e.letter) && L3.epilogue.length === e.outcomeBlocks.length && L3.epilogue[L3.epilogue.length - 1].kind === "epilogue" && /FIN\./.test(L3.epilogue[L3.epilogue.length - 1].text), body.slice(0, 160));
    check("ledger", `${e.ending}: ending banner has the ${fx.banner} class, and epilogue dialogue renders`, countClass(b.el("sceneBody"), "ending-banner") === 1 && hasBanner(b.el("sceneBody"), fx.banner) === 1 && L3.epilogue.some((x) => x.t === "say") && walk(b.el("sceneBody")).filter((n) => String(n.className || "").includes("epilogue-note")).length === 1, "banner=" + hasBanner(b.el("sceneBody"), fx.banner));
    check("ledger", `${e.ending}: ledger addresses the hero by name and the epilogue gives the hero a spoken line`, body.includes("The record of Harness — every door, every choice, every cost.") && L3.epilogue.some((x) => x.t === "say" && x.who === "hero") && walk(b.el("sceneBody")).filter((n) => typeof n.className === "string" && n.className.split(/\s+/).includes("dialogue-row") && n.className.split(/\s+/).includes("hero")).length === 1, body.slice(0, 150));
    check("ledger", `${e.ending}: clean landing stores no complication cost or marker`, L3.complication === false && L3.complicationCost === "" && countClass(b.el("sceneBody"), "eg-complication") === 0 && !body.includes(" · COMPLICATION"), J({ comp: L3.complication, cost: L3.complicationCost }));
    epilogues.add(L3.epilogue.map((x) => x.text || "").join("\n"));
    if (e.ending === "THE PARAGON") {
      check("ledger", "audit lists 93 casualties, 102 intel leads and 1 secret", L3.casualties.length === 93 && L3.intel.length === 102 && L3.secrets.length === 1 && L3.casualties.filter((c) => c.on).length === 1 && L3.intel.filter((c) => c.on).length === 1 && L3.secrets.filter((c) => c.on).length === 1, J({ c: L3.casualties.length, i: L3.intel.length, s: L3.secrets.length, on: [L3.casualties.filter((c) => c.on).length, L3.intel.filter((c) => c.on).length, L3.secrets.filter((c) => c.on).length] }));
      check("ledger", "ledger DOM: 196 audit rows, LOST / SECURED / KEPT SECRET states", countClass(b.el("sceneBody"), "audit-row") === 196 && body.includes("LOST") && body.includes("SECURED") && body.includes("KEPT SECRET") && body.includes("Casualty Audit — 1 of 93 lost") && body.includes("Intel Audit — 1 of 102 leads secured") && body.includes("Secrets Kept — 1 of 1"), body.slice(body.indexOf("Casualty Audit"), body.indexOf("Casualty Audit") + 60));
      check("ledger", "the chosen casualty/intel/secret are the ones flagged in the save", L3.casualties.find((c) => c.key === "clerk_critical").on === true && L3.intel.find((c) => c.key === "ch2_drill_clean").on === true && L3.intel.some((c) => c.key === "endgame") === false && L3.secrets[0].key === "secrets.ch3_hid_flicker" && L3.secrets[0].on === true, J([L3.casualties.find((c) => c.on), L3.intel.find((c) => c.on), L3.secrets[0]]));
      check("ledger", "post-credits appears once and doc template text is not shown", occurrences(body, "Deep beyond the outer rim") === 1 && occurrences(body, "CAMPAIGN COMPLETE — WATCHTOWER PROTOCOL.") === 1 && occurrences(body, "End-State Summary") === 0, J({ deep: occurrences(body, "Deep beyond the outer rim"), complete: occurrences(body, "CAMPAIGN COMPLETE"), tpl: occurrences(body, "End-State Summary") }));
      check("ledger", "ledger scene has no choices, surge bar or improv; state stays saved", buttons(b.el("choices")).length === 0 && b.el("surgeBar").style.display === "none" && buttons(b.el("improvWrap")).length === 0 && b.state().sceneId === "ch100_s1" && b.state().ledger.ending === "THE PARAGON" && !!b.state().achievements.ending_paragon, J({ ch: buttons(b.el("choices")).length, surge: b.el("surgeBar").style.display }));
      const reload = bootState(stat(b));
      check("ledger", "reload on the ledger scene keeps the ledger and ending", reload.state().sceneId === "ch100_s1" && reload.state().ledger.ending === "THE PARAGON" && reload.el("sceneBody").textContent.includes("ENDING: THE PARAGON") && countClass(reload.el("sceneBody"), "audit-row") === 196);
    }
  }
  check("ledger", "the three endings have three different epilogues", epilogues.size === 3, String(epilogues.size));

  // Origin-specific epilogue note: the ledger renders only the note for the run's origin.
  const originNoteStarts = {
    "Alien Relic": "The off-world relic that fused to you at Berth 7 rests quiet at last.",
    "Lab Accident": "The lab accident at Sub-Level 2 took your old life.",
    "Metagene": "A trapped neighbor on a fire escape woke what was always in you."
  };
  const originFlags = { "Alien Relic": "relic", "Lab Accident": "lab", "Metagene": "metagene" };
  for (const originName of ["Alien Relic", "Lab Accident", "Metagene"]) {
    const bo = seed(Object.assign({}, gateFor["THE PARAGON"], {
      profile: Object.assign({}, base.profile, { origin: originName }),
      flags: { origin: originFlags[originName], clerk_critical: true, ch2_drill_clean: true }
    }));
    clickText(bo.el("choices"), "Choose THE PARAGON");
    continueBeat(bo);
    clickText(bo.el("choices"), "Continue — Next Issue");
    const ot = bo.el("sceneBody").textContent;
    const otherHits = Object.keys(originNoteStarts).filter((o) => o !== originName && ot.includes(originNoteStarts[o]));
    check("ledger", `Paragon epilogue shows only the ${originName} origin note`, ot.includes(originNoteStarts[originName]) && otherHits.length === 0, J({ origin: originName, otherHits }));
  }

  // Gating: trust, temperament and casualties decide which endings open.
  const gPar = seed({ leagueTrust: 70, temperament: { Paragon: 3, Pragmatist: 0, Ruthless: 0 } });
  const gParB = rawButtons(gPar.el("choices"));
  const gParT = gPar.el("choices").textContent;
  check("ledger", "a high-trust Paragon run opens only THE PARAGON and locks THE WILDCARD", !gParB[0].disabled && gParB[1].disabled && gParB[2].disabled && gParT.includes("Locked — This high-trust Paragon run cannot walk away.") && gParT.includes("or 5 or more casualties. You have 70% trust, a Paragon record, and 1 casualty.") && countClass(gPar.el("choices"), "eg-lock") === 2, gParB.map((x) => (x.disabled ? "[locked] " : "") + x.textContent.slice(0, 40)).join(" | "));
  const gLow = seed({ leagueTrust: 30, temperament: { Paragon: 2, Pragmatist: 0, Ruthless: 0 } });
  const gLowB = rawButtons(gLow.el("choices"));
  const gLowT = gLow.el("choices").textContent;
  check("ledger", "a low-trust run opens only THE THREAT", gLowB[0].disabled && gLowB[1].disabled && !gLowB[2].disabled && gLowT.includes("Locked — Needs League Trust 60% or higher and a Paragon temperament. You have 30% trust and a Paragon record.") && gLowT.includes("Locked — Needs League Trust 35% or higher. You have 30%."), gLowB.map((x) => (x.disabled ? "[locked] " : "") + x.textContent.slice(0, 40)).join(" | "));
  const gCas = seed({ leagueTrust: 70, temperament: { Paragon: 3, Pragmatist: 0, Ruthless: 0 }, flags: { origin: "relic", clerk_critical: true, ch5_core_scarred: true, ch6_bpd_flagged: true, ch7_substation_lost: true, ch8_narrows_gassed: true } });
  const gCasB = rawButtons(gCas.el("choices"));
  check("ledger", "five casualties open THE THREAT beside THE PARAGON", !gCasB[0].disabled && gCasB[1].disabled && !gCasB[2].disabled && gCas.el("choices").textContent.includes("five casualties") === false && countClass(gCas.el("choices"), "eg-lock") === 1, gCasB.map((x) => (x.disabled ? "[locked] " : "") + x.textContent.slice(0, 40)).join(" | "));
  const gRuth = seed({ leagueTrust: 60, temperament: { Paragon: 0, Pragmatist: 0, Ruthless: 2 } });
  const gRuthB = rawButtons(gRuth.el("choices"));
  check("ledger", "a Ruthless record opens THE THREAT and THE WILDCARD, and locks THE PARAGON", gRuthB[0].disabled && !gRuthB[1].disabled && !gRuthB[2].disabled, gRuthB.map((x) => (x.disabled ? "[locked] " : "") + x.textContent.slice(0, 40)).join(" | "));

  // Failed endgame roll: complication beat, ledger marked rollPassed false, still reaches the ledger.
  const bf = bootState(mk({
    sceneId: "ch99_s1", chapterNum: 99, lockedRing: "Blue", powerTier: 5, entered: {},
    leagueTrust: 60, nightwingBond: 60, hp: 9,
    flags: { origin: "relic", clerk_critical: true }, secrets: {}
  }));
  bf.setRandom(() => 0); // d20 1 -> fumble
  clickText(bf.el("choices"), "Choose THE WILDCARD");
  const mf = stat(bf);
  const mft = bf.el("beatWrap").textContent;
  check("ledger", "failed endgame beat shows COMPLICATION before ch99_s2", mf.sceneId === "ch99_s1" && mf.pendingBeat && mf.pendingBeat.kind === "endgame" && mf.pendingBeat.result === "fail" && mft.includes("THE WILDCARD · COMPLICATION") && mft.includes("COMPLICATION") && mft.includes("complication") && !!findButton(bf.el("beatWrap"), "Continue — Scene 2"), mft.slice(0, 160));
  check("ledger", "failed endgame beat applies the Wildcard complication cost (-10% Bond, -1 HP) on top of the ending fx", mf.leagueTrust === 60 && mf.nightwingBond === 75 && mf.hp === 8 && mf.flags.endgame === "wildcard" && mft.includes("-10% Nightwing's Bond") && mft.includes("-1 HP") && mft.includes("complication and a cost"), J({ trust: mf.leagueTrust, bond: mf.nightwingBond, hp: mf.hp }));
  check("ledger", "failed endgame does not unlock Zero-Casualty Run when a casualty exists, but unlocks the ending", !!mf.achievements.ending_wildcard && !mf.achievements.zero_casualty_run, J(Object.keys(mf.achievements || {})));
  continueBeat(bf);
  const sf = stat(bf);
  check("ledger", "failed endgame roll records the ending with rollPassed false, cost and complication epilogue", sf.sceneId === "ch99_s2" && sf.ledger.ending === "THE WILDCARD" && sf.ledger.rollPassed === false && sf.ledger.complication === true && sf.ledger.complicationCost === "-10% Nightwing's Bond, -1 HP" && sf.ledger.epilogue.length === egOf("THE WILDCARD").complicationBlocks.length && sf.ledger.epilogue.some((x) => x.t === "say" && x.who === "hero") && sf.flowchart.endings["THE WILDCARD"].result === "complication" && sf.flowchart.endings["THE WILDCARD"].cost === "-10% Nightwing's Bond, -1 HP", J({ scene: sf.sceneId, L: sf.ledger && { roll: sf.ledger.rollPassed, comp: sf.ledger.complication, cost: sf.ledger.complicationCost, len: sf.ledger.epilogue && sf.ledger.epilogue.length } }));
  clickText(bf.el("choices"), "Continue — Next Issue");
  const bfBody = bf.el("sceneBody").textContent;
  check("ledger", "failed endgame reaches the Issue 100 ledger with its own Wildcard complication epilogue and cost banner", stat(bf).sceneId === "ch100_s1" && bfBody.includes("ENDING: THE WILDCARD · COMPLICATION") && hasBanner(bf.el("sceneBody"), "wildcard") === 1 && stat(bf).ledger.epilogue.length === egOf("THE WILDCARD").complicationBlocks.length && bfBody.includes("The record of Harness") && bfBody.includes("Complication ending · final roll failed — cost: -10% Nightwing's Bond, -1 HP") && bfBody.includes("the pieces cut you") && !bfBody.includes("before it could break you"), bfBody.slice(0, 220));
  const bfReload = bootState(stat(bf));
  check("ledger", "reload keeps the complication ending, cost and epilogue on the ledger", bfReload.state().sceneId === "ch100_s1" && bfReload.el("sceneBody").textContent.includes("ENDING: THE WILDCARD · COMPLICATION") && bfReload.state().ledger.complication === true && bfReload.state().ledger.complicationCost === "-10% Nightwing's Bond, -1 HP" && bfReload.state().ledger.epilogue.length === egOf("THE WILDCARD").complicationBlocks.length && bfReload.el("sceneBody").textContent.includes("the pieces cut you"));

  // All three endings: a fumbled final roll applies its own cost and swaps in its complication epilogue.
  const COMP_FX = {
    "THE PARAGON": { trust: -10, hp: -1, line: "-10% League Trust, -1 HP" },
    "THE WILDCARD": { bond: -10, hp: -1, line: "-10% Nightwing's Bond, -1 HP" },
    "THE THREAT": { trust: -10, bond: -10, line: "-10% League Trust, -10% Nightwing's Bond" }
  };
  const compEpilogues = new Set();
  for (const e of getSc("ch99_s1").endgames) {
    const fx = ENDGAME_FX[e.ending], c = COMP_FX[e.ending];
    const b = seed(Object.assign({}, gateFor[e.ending], { __random: () => 0 }));
    clickText(b.el("choices"), "Choose " + e.ending);
    const mid = stat(b);
    const bt = b.el("beatWrap").textContent;
    check("ledger", `${e.ending}: fumble applies ending fx plus complication cost`, mid.leagueTrust === 60 + fx.trust + (c.trust || 0) && mid.nightwingBond === 60 + fx.bond + (c.bond || 0) && mid.hp === 9 + (c.hp || 0) && mid.flags.endgame === fx.flag && bt.includes("complication and a cost") && (!c.trust || bt.includes("-10% League Trust")) && (!c.bond || bt.includes("-10% Nightwing's Bond")) && (!c.hp || bt.includes("-1 HP")), J({ trust: mid.leagueTrust, bond: mid.nightwingBond, hp: mid.hp }));
    continueBeat(b);
    const s2 = stat(b);
    check("ledger", `${e.ending}: failed ledger swaps in the complication epilogue`, s2.ledger.complication === true && s2.ledger.complicationCost === c.line && JSON.stringify(s2.ledger.epilogue) === JSON.stringify(e.complicationBlocks) && JSON.stringify(s2.ledger.epilogue) !== JSON.stringify(e.outcomeBlocks) && s2.ledger.epilogue.length === e.complicationBlocks.length && s2.ledger.epilogue.some((x) => x.t === "say" && x.who === "hero"), J({ len: s2.ledger.epilogue.length, comp: s2.ledger.complication }));
    clickText(b.el("choices"), "Continue — Next Issue");
    const L = stat(b).ledger;
    const body = b.el("sceneBody").textContent;
    compEpilogues.add(JSON.stringify(L.epilogue));
    check("ledger", `${e.ending}: Issue 100 ledger shows the complication banner, cost and caption`, stat(b).sceneId === "ch100_s1" && body.includes("ENDING: " + e.ending + " · COMPLICATION") && body.includes("Complication ending · final roll failed — cost: " + c.line) && body.includes("Closing Caption:") && body.includes("FIN.") && hasBanner(b.el("sceneBody"), fx.banner) === 1, body.slice(0, 200));
  }
  check("ledger", "the three complication epilogues are all different", compEpilogues.size === 3, String(compEpilogues.size));

  // Zero-Casualty Run with a clean ledger
  const bc = bootState(mk({ sceneId: "ch99_s1", chapterNum: 99, lockedRing: "Blue", powerTier: 5, entered: {}, leagueTrust: 70, temperament: { Paragon: 3, Pragmatist: 0, Ruthless: 0 }, flags: { origin: "relic" }, secrets: {} }));
  bc.setRandom(() => 0.999);
  clickText(bc.el("choices"), "Choose THE PARAGON");
  check("ledger", "a clean run unlocks Zero-Casualty Run and Paragon", !!stat(bc).achievements.ending_paragon && !!stat(bc).achievements.zero_casualty_run, J(Object.keys(stat(bc).achievements || {})));
});

// ---------- Achievements ----------
group("achievements", () => {
  // ch3 pass -> ch3_s2a
  const b = bootState(mk({ sceneId: "ch3_s1", chapterNum: 3, entered: {} }));
  check("achievements", "entering Issue 3 unlocks First Night Out", !!stat(b).achievements.first_night_out && b.el("achToast").textContent.includes("ACHIEVEMENT UNLOCKED") && b.el("achToast").textContent.includes("First Night Out") && b.el("achToast").attrs["data-achievement"] === "first_night_out", b.el("achToast").textContent);
  b.setRandom(() => 0.999);
  clickText(b.el("choices"), "Stealth / Clean Drop");
  continueBeat(b);
  const s = stat(b);
  check("achievements", "reaching ch3_s2a unlocks Clean Entry and Clean Entry (2A)", s.sceneId === "ch3_s2a" && !!s.achievements.clean_alley_intercept && !!s.achievements.scene_3a_clear, J(Object.keys(s.achievements || {})));
  check("achievements", "trophyLog localStorage key mirrors the unlocks", b.trophy() && !!b.trophy().achievements.clean_alley_intercept && !!b.trophy().achievements.scene_3a_clear && !!b.trophy().achievements.first_night_out && b.trophy().visited.ch3_s2a === true, J(b.trophy() && Object.keys(b.trophy().achievements || {})));

  // Tier milestones: 12 -> 2, 26 -> 3, 51 -> 4, 66 -> 5
  for (const [n, tier] of [[12, 2], [26, 3], [51, 4], [66, 5]]) {
    const tb = bootState(mk({ sceneId: `ch${n}_s1`, chapterNum: n, entered: {} }));
    const ts = stat(tb);
    check("achievements", `entering Issue ${n} Scene 1 raises Power Control to Tier ${tier} with a milestone notice`, ts.powerTier === tier && !!(ts.tierNotice && ts.tierNotice.sceneId === `ch${n}_s1`) && tb.el("sceneBody").textContent.includes("MILESTONE · POWER CONTROL TIER " + tier), J({ tier: ts.powerTier, notice: ts.tierNotice }));
    check("achievements", `Tier ${tier} milestone also unlocks its achievement`, tier === 2 ? !!ts.achievements.tier2_breakthrough : tier === 5 ? !!ts.achievements.tier5_apex : true, J(Object.keys(ts.achievements || {})));
  }
  const w = bootState(mk({ sceneId: "ch24_s1", chapterNum: 24, entered: {} }));
  check("achievements", "reaching Issue 24: Eyes on the Sky unlocks On the Watchtower Deck", !!stat(w).achievements.watchtower_arrival, J(Object.keys(stat(w).achievements || {})));
  const tb = bootState(mk({ sceneId: "ch29_s1", chapterNum: 29, entered: {} }));
  check("achievements", "reaching Issue 29: Fallout at the Table unlocks Tower of Babel Survivor", !!stat(tb).achievements.tower_of_babel_survivor, J(Object.keys(stat(tb).achievements || {})));
  const dk = bootState(mk({ sceneId: "ch99_s1", chapterNum: 99, entered: {}, lockedRing: "Blue", powerTier: 5 }));
  check("achievements", "reaching Issue 99: The Last Choice unlocks Darkseid Is... Survived", !!stat(dk).achievements.darkseid_survivor, J(Object.keys(stat(dk).achievements || {})));

  // Both 2A and 2B branches across runs via the Trophy Log
  const r1 = bootState(mk({ sceneId: "ch3_s1", chapterNum: 3, entered: {} }));
  r1.setRandom(() => 0.999);
  clickText(r1.el("choices"), "Stealth / Clean Drop");
  continueBeat(r1);
  const r2 = boot({ [SAVE]: JSON.stringify(mk({ sceneId: "ch3_s1", chapterNum: 3, entered: {} })), [TROPHY]: r1.store[TROPHY] });
  r2.setRandom(() => 0);
  clickText(r2.el("choices"), "Stealth / Clean Drop");
  continueBeat(r2);
  const s2 = stat(r2);
  check("achievements", "seeing 2A then 2B unlocks Rough Landing (2B) and Both Sides of the Story", s2.sceneId === "ch3_s2b" && !!s2.achievements.scene_3b_clear && !!s2.achievements.both_branches && !!s2.achievements.scene_3a_clear, J(Object.keys(s2.achievements || {})));

  // Trinity of Endings across runs + trophy persistence
  const e1 = bootState(mk({ sceneId: "ch99_s1", chapterNum: 99, entered: {}, lockedRing: "Blue", powerTier: 5, leagueTrust: 70, temperament: { Paragon: 3, Pragmatist: 0, Ruthless: 0 }, flags: { origin: "relic" }, secrets: {} }));
  e1.setRandom(() => 0.999);
  clickText(e1.el("choices"), "Choose THE PARAGON");
  const preE2 = Object.assign({}, stat(e1));
  const e2 = boot({ [SAVE]: JSON.stringify(mk({ sceneId: "ch99_s1", chapterNum: 99, entered: {}, lockedRing: "Blue", powerTier: 5, leagueTrust: 30, temperament: { Paragon: 0, Pragmatist: 3, Ruthless: 0 }, flags: { origin: "relic", clerk_critical: true }, secrets: {} })), [TROPHY]: e1.store[TROPHY] });
  e2.setRandom(() => 0.999);
  clickText(e2.el("choices"), "Choose THE THREAT");
  const e3 = boot({ [SAVE]: JSON.stringify(mk({ sceneId: "ch99_s1", chapterNum: 99, entered: {}, lockedRing: "Blue", powerTier: 5, leagueTrust: 50, temperament: { Paragon: 0, Pragmatist: 3, Ruthless: 0 }, flags: { origin: "relic", clerk_critical: true }, secrets: {} })), [TROPHY]: e2.store[TROPHY] });
  e3.setRandom(() => 0.999);
  clickText(e3.el("choices"), "Choose THE WILDCARD");
  const s3 = stat(e3);
  check("achievements", "seeing all three endings across runs unlocks Trinity of Endings (all_endings)", !!s3.achievements.all_endings && !!s3.achievements.ending_paragon && !!s3.achievements.ending_threat && !!s3.achievements.ending_wildcard, J(Object.keys(s3.achievements || {})));
  const reload = boot(Object.assign({}, e1.store));
  check("achievements", "achievements persist across reload from the save", !!reload.state().achievements.ending_paragon && !!reload.state().achievements.zero_casualty_run, J(Object.keys(reload.state().achievements || {})));
  const noSave = boot({ [TROPHY]: r1.store[TROPHY] });
  check("achievements", "Trophy Log restores trophies and flowchart history even without a save", noSave.state() === null && !!noSave.trophy().achievements.clean_alley_intercept && !!noSave.trophy().achievements.first_night_out && noSave.trophy().visited.ch3_s2a === true, J(noSave.trophy() && { a: Object.keys(noSave.trophy().achievements || {}), v: Object.keys(noSave.trophy().visited || {}) }));

  // Achievements tab
  const ab = bootState(mk({ sceneId: "ch3_s2a", chapterNum: 3, entered: {} }));
  ab.el("btnSheet").click();
  ab.el("tabAch").click();
  const at = ab.el("sheetBody").textContent;
  check("achievements", "Sheet modal has an Achievements tab listing all 21 achievements with locked/unlocked state", at.includes("Unlocked") && at.includes("Clean Entry") && at.includes("Tower of Babel Survivor") && at.includes("First Night Out") && at.includes("Zero-Casualty Run") && at.includes("UNLOCKED") && at.includes("LOCKED") && at.includes("Endings") && countClass(ab.el("sheetBody"), "ach-item") === 21 && countClass(ab.el("sheetBody"), "unlocked") >= 1, at.slice(0, 160));
  check("achievements", "Achievements tab button shows the unlocked count", /Achievements \(\d+\/21\)/.test(ab.el("tabAch").textContent), ab.el("tabAch").textContent);

  // Reset keeps unlocked achievements + flowchart history in the separate trophyLog key.
  const preReset = Object.assign({}, stat(ab), { sceneId: "ch3_s2a", entered: { ch3_s2a: true }, flowchart: { visited: { ch3_s1: true, ch3_s2a: true }, choices: [], endings: {} } });
  const rb = bootState(preReset);
  rb.el("btnReset").click();
  check("achievements", "Reset removes the campaign save but keeps the trophyLog key", rb.store[SAVE] === undefined && rb.trophy() && !!rb.trophy().achievements.clean_alley_intercept && rb.trophy().visited.ch3_s2a === true && rb.el("creationScreen").hidden === false, J(Object.keys(rb.store)));
  const hi = rb.el("inHero"); hi.value = "Tally"; hi.fire("input");
  const ci = rb.el("inCivilian"); ci.value = "Ren Keller"; ci.fire("input");
  rb.el("originList").children[0].click();
  rb.el("archetypeList").children[1].click();
  rb.el("btnStart").click();
  const ns = stat(rb);
  check("achievements", "a new campaign after Reset starts in the prologue with the kept trophies and flowchart history", ns && ns.created === true && ns.sceneId === "pro_relic_1" && !!ns.achievements.clean_alley_intercept && ns.flowchart.visited.ch3_s2a === true, J({ scene: ns && ns.sceneId, a: ns && Object.keys(ns.achievements || {}), v: ns && Object.keys(ns.flowchart.visited || {}) }));
});

// ---------- Story Flowchart ----------
group("flowchart", () => {
  const nodeFor = (root, id) => walk(root).find((n) => n.attrs && n.attrs["data-scene"] === id) || null;
  const hasClass = (n, c) => !!(n && typeof n.className === "string" && n._classes && n._classes().includes(c));
  const b = bootState(mk({ sceneId: "ch3_s1", chapterNum: 3, entered: {} }));
  b.setRandom(() => 0.999);
  clickText(b.el("choices"), "Stealth / Clean Drop");
  continueBeat(b);
  clickText(b.el("choices"), "Continue — Scene 2: Action Choices");
  const s = stat(b);
  check("flowchart", "driving Issue 3 records visited nodes and the taken choice", s.sceneId === "ch3_s2" && s.flowchart.visited.ch3_s1 === true && s.flowchart.visited.ch3_s2a === true && s.flowchart.visited.ch3_s2 === true && s.flowchart.choices.some((c) => c.sceneId === "ch3_s1" && c.result === "PASS" && c.next === "ch3_s2a"), J(s.flowchart.choices));
  b.el("btnSheet").click();
  b.el("tabFlow").click();
  const root = b.el("sheetBody");
  const ft = root.textContent;
  const activePr = WP.prologues.find((p) => p.origin === base.profile.origin);
  const proScenes = activePr ? Object.keys(activePr.scenes).length : 0;
  const issueScenes = WP.chapters.reduce((n, c) => n + Object.keys(c.scenes).length, 0);
  const expectedNodes = proScenes + issueScenes;
  check("flowchart", "Story Flowchart tab opens from the Sheet modal", b.el("sheetTitle").textContent === "Story Flowchart" && ft.includes("ISSUE PROOF · BRANCH MAP") && ft.includes(`/ ${expectedNodes} scenes reached`) && ft.includes("Story Flowchart ·"), ft.slice(0, 120));
  const n1 = nodeFor(root, "ch3_s1"), n2a = nodeFor(root, "ch3_s2a"), n2b = nodeFor(root, "ch3_s2b"), n2 = nodeFor(root, "ch3_s2");
  check("flowchart", "reached nodes render in full color (visited) and the taken choice is highlighted", !!n1 && !!n2a && !!n2 && hasClass(n1, "visited") && hasClass(n2a, "visited") && hasClass(n2, "visited") && countClass(n1, "taken") === 1 && n1.textContent.includes("Stealth / Clean Drop") && n1.textContent.includes("PASS") && n1.textContent.includes("→ Scene 2A"), n1 && n1.textContent.slice(0, 220));
  check("flowchart", "untaken options render dimmed as alternate picks", countClass(n1, "alt") === 2 && n1.textContent.includes("Power-Forward Disruption") && n1.textContent.includes("Alternate pick"), n1 && n1.textContent.slice(0, 240));
  check("flowchart", "unreached 2B branch is dimmed with its title and an alternate-branch label", !!n2b && hasClass(n2b, "locked") && hasClass(n2b, "branch") && n2b.textContent.includes("2B") && n2b.textContent.includes("2B BRANCH") && n2b.textContent.includes("Alternate branch — not taken this run.") && n2b.attrs["data-visited"] === "false", n2b && n2b.textContent.slice(0, 180));
  check("flowchart", "reached 2A branch carries the 2A BRANCH tag and the shared Scene 2 shows the Counter-Offer tag", hasClass(n2a, "branch") && n2a.textContent.includes("2A BRANCH") && !!n2 && n2.textContent.includes("COUNTER-OFFER · Civilian"), n2 && n2.textContent.slice(0, 220));
  const allNodes = walk(root).filter((n) => hasClass(n, "fc-node"));
  const branches = allNodes.filter((n) => hasClass(n, "branch"));
  const branchPairs = WP.chapters.filter((c) => c.scenes[c.id + "_s2a"] && c.scenes[c.id + "_s2b"]);
  const legacyBranches = branchPairs.reduce((n, c) => n + 2, 0);
  const routeVariants = WP.chapters.reduce((n, c) => n + Object.values(c.scenes).filter((sc) => sc.entryVariant).length, 0);
  const expectedBranches = legacyBranches + routeVariants;
  check("flowchart", `all ${expectedNodes} nodes render (${proScenes} active prologue scenes + ${issueScenes} issue scenes), 9 issue pairs give ${legacyBranches} branch nodes, and ${routeVariants} entry-route openings add ${expectedBranches - legacyBranches} more`, allNodes.length === expectedNodes && branches.length === expectedBranches && branchPairs.length === 9 && routeVariants === 13, "nodes=" + allNodes.length + " branches=" + branches.length + " expected=" + expectedBranches + " routeVariants=" + routeVariants);
  check("flowchart", "reached Issue 3 shows its title; unreached issues show Undiscovered and hide spoiler titles", ft.includes("Issue 3 · First Night Out") && ft.includes("Issue 2 · Undiscovered") && ft.includes("Issue 4 · Undiscovered") && !ft.includes("Day One at the Loft") && !ft.includes("Static on the Line"), ft.slice(0, 200));
  check("flowchart", "all 3 endings are dimmed and hide spoiler titles before Issue 99 is played", countClass(root, "fc-ending") === 3 && walk(root).filter((n) => hasClass(n, "fc-ending") && hasClass(n, "locked")).length === 3 && ft.includes("Ending A · Undiscovered ending") && ft.includes("Ending B · Undiscovered ending") && ft.includes("Ending C · Undiscovered ending") && !ft.includes("THE PARAGON") && !ft.includes("THE WILDCARD") && !ft.includes("THE THREAT"), ft.slice(0, 120));
  const ch100n = nodeFor(root, "ch100_s1");
  check("flowchart", "Issue 100 ledger node is titled Final Ledger and stays locked until an ending is chosen", !!ch100n && ch100n.textContent.includes("Final Ledger") && hasClass(ch100n, "locked") && ch100n.textContent.includes("Locked until an endgame is chosen."), ch100n && ch100n.textContent.slice(0, 140));

  // 2B path
  const b3 = bootState(mk({ sceneId: "ch3_s1", chapterNum: 3, entered: {} }));
  b3.setRandom(() => 0);
  clickText(b3.el("choices"), "Stealth / Clean Drop");
  continueBeat(b3);
  b3.el("btnSheet").click();
  b3.el("tabFlow").click();
  const r3 = b3.el("sheetBody");
  const m1 = nodeFor(r3, "ch3_s1"), m2a = nodeFor(r3, "ch3_s2a"), m2b = nodeFor(r3, "ch3_s2b");
  check("flowchart", "2B path: 2B is visited, 2A becomes a dimmed alternate branch, choice row shows FAIL", !!m2b && hasClass(m2b, "visited") && !!m2a && hasClass(m2a, "locked") && m2a.textContent.includes("Alternate branch — not taken this run.") && countClass(m1, "fail") >= 1 && m1.textContent.includes("FAIL") && m1.textContent.includes("→ Scene 2B"), m1 && m1.textContent.slice(0, 200));

  // Endgames + ledger in the flowchart
  const b99 = bootState(mk({ sceneId: "ch99_s1", chapterNum: 99, lockedRing: "Blue", powerTier: 5, surges: 2, entered: {}, leagueTrust: 70, temperament: { Paragon: 3, Pragmatist: 0, Ruthless: 0 } }));
  b99.setRandom(() => 0.999);
  clickText(b99.el("choices"), "Choose THE PARAGON");
  continueBeat(b99);
  clickText(b99.el("choices"), "Continue — Next Issue");
  b99.el("btnSheet").click();
  b99.el("tabFlow").click();
  const r99 = b99.el("sheetBody");
  const ft99 = r99.textContent;
  check("flowchart", "chosen ending unlocks in color while the other two stay hidden", walk(r99).filter((n) => hasClass(n, "fc-ending") && hasClass(n, "unlocked")).length === 1 && walk(r99).filter((n) => hasClass(n, "fc-ending") && hasClass(n, "locked")).length === 2 && ft99.includes("Ending A · THE PARAGON") && ft99.includes("Clean landing") && ft99.includes("Ending B · Undiscovered ending") && ft99.includes("Ending C · Undiscovered ending") && !ft99.includes("THE WILDCARD") && !ft99.includes("THE THREAT"), ft99.slice(0, 200));
  const n99 = nodeFor(r99, "ch99_s1"), n100 = nodeFor(r99, "ch100_s1");
  check("flowchart", "Issue 99 node shows the taken ending choice and the Issue 100 node is reached as Final Ledger", !!n99 && n99.textContent.includes("THE PARAGON") && countClass(n99, "taken") === 1 && n99.textContent.includes("→ Scene 2") && !!n100 && hasClass(n100, "visited") && n100.textContent.includes("Final Ledger") && !n100.textContent.includes("Undiscovered"), n99 && n99.textContent.slice(0, 220));
});

// ---------- post-Issue-11 entry routes driven by prior choices ----------
group("routes", () => {
  const finalSceneFor = (chNum) => {
    const ch = WP.chapters.find((c) => c.num === chNum);
    const re = new RegExp(`^ch${chNum}_s(\\d+)$`);
    const nums = Object.keys(ch.scenes).map((k) => { const m = re.exec(k); return m ? Number(m[1]) : 0; }).filter((n) => n > 0).sort((a, b) => a - b);
    return `ch${chNum}_s${nums[nums.length - 1]}`;
  };
  const advanceWithFlags = (prevNum, flags) => {
    const b = bootState(mk({ sceneId: finalSceneFor(prevNum), chapterNum: prevNum, entered: {}, flags: Object.assign({ origin: "relic" }, flags || {}) }));
    b.setRandom(() => 0.999);
    const btns = rawButtons(b.el("choices"));
    const pick = btns.find((x) => !x.disabled);
    if (!pick) throw new Error("no enabled option at " + finalSceneFor(prevNum));
    pick.click();
    continueBeat(b);
    return b;
  };

  let b = advanceWithFlags(18, {});
  check("routes", "without the Gordon ledger choice, Issue 18 still ends on the base Issue 19 opening", stat(b).sceneId === "ch19_s1" && stat(b).chapterNum === 19, J({ scene: stat(b).sceneId, ch: stat(b).chapterNum }));

  const bat = advanceWithFlags(18, { ch18_ledger_route: "batman" });
  check("routes", "the Batman ledger choice keeps the base Issue 19 opening", stat(bat).sceneId === "ch19_s1", stat(bat).sceneId);

  b = advanceWithFlags(18, { ch18_ledger_route: "gordon" });
  let s = stat(b);
  const body19 = b.el("sceneBody").textContent;
  check("routes", "ch18_ledger_route=gordon changes the Issue 19 path to Scene 1B (Gordon's Sweep)", s.sceneId === "ch19_s1b" && s.chapterNum === 19 && s.entered.ch19_s1b === true && !s.entered.ch19_s1 && body19.includes("leaked judicial ledger from Issue 18") && b.el("choices").textContent.includes("Handle the Red Hood before the sweep closes") && buttons(b.el("choices")).length === 2 && !!findButton(b.el("improvWrap"), "Table-Talk / Improv Slot"), body19.slice(0, 180) + " || " + b.el("choices").textContent.slice(0, 160));
  b.el("btnSheet").click();
  b.el("tabFlow").click();
  const flowRoot = b.el("sheetBody");
  const routeNode = walk(flowRoot).find((n) => n.attrs && n.attrs["data-scene"] === "ch19_s1b");
  const baseNode = walk(flowRoot).find((n) => n.attrs && n.attrs["data-scene"] === "ch19_s1");
  const otherRoute = walk(flowRoot).find((n) => n.attrs && n.attrs["data-scene"] === "ch13_s1b");
  check("routes", "flowchart marks the taken route variant visited with a 1B ROUTE tag and shows the skipped base opening as locked", !!routeNode && routeNode.className.includes("visited") && routeNode.className.includes("branch") && routeNode.textContent.includes("1B ROUTE") && !!baseNode && baseNode.className.includes("locked") && baseNode.textContent.includes("Not reached on this path."), (routeNode && routeNode.textContent.slice(0, 160)) + " || " + (baseNode && baseNode.textContent.slice(0, 100)));
  check("routes", "an untaken route variant appears as a dimmed alternate branch in the flowchart", !!otherRoute && otherRoute.className.includes("locked") && otherRoute.className.includes("branch") && otherRoute.textContent.includes("1B ROUTE") && otherRoute.textContent.includes("Alternate branch — not taken this run."), otherRoute && otherRoute.textContent.slice(0, 160));
  b.el("btnCloseSheet").click();
  b.setRandom(() => 0.999);
  clickText(b.el("choices"), "Cut Off His Rooftop Exit");
  continueBeat(b);
  check("routes", "a Scene 1B route option continues into the normal Issue 19 Scene 2", stat(b).sceneId === "ch19_s2", stat(b).sceneId);

  b = advanceWithFlags(12, { ch12_gang_tax: true });
  check("routes", "ch12_gang_tax=true opens Issue 13 at Scene 1B (The Split Block)", stat(b).sceneId === "ch13_s1b" && b.el("sceneBody").textContent.includes("The crews who split the block in Issue 12"), stat(b).sceneId);
  b = advanceWithFlags(24, { ch24_signal_sent: true });
  check("routes", "ch24_signal_sent=true opens Issue 25 at Scene 1B (The Ping Answered)", stat(b).sceneId === "ch25_s1b" && b.el("sceneBody").textContent.includes("deep-space signal from Issue 24 was answered"), stat(b).sceneId);
  b = advanceWithFlags(29, { ch29_vote: "suspend" });
  check("routes", "ch29_vote=suspend opens Issue 30 at Scene 1B (The Vacant Chair)", stat(b).sceneId === "ch30_s1b" && b.el("sceneBody").textContent.includes("With Bruce suspended after the Issue 29 vote"), stat(b).sceneId);
  b = advanceWithFlags(34, { ch29_vote: "suspend" });
  check("routes", "the suspend choice persists to open Issue 35 at Scene 1B (The Empty Seat)", stat(b).sceneId === "ch35_s1b" && b.el("sceneBody").textContent.includes("Bruce is still suspended after the Issue 29 vote"), stat(b).sceneId);
  b = advanceWithFlags(44, { ch44_posture: "relief" });
  check("routes", "ch44_posture=relief opens Issue 45 at Scene 1B (Evac Lanes Open)", stat(b).sceneId === "ch45_s1b" && b.el("sceneBody").textContent.includes("relief-first line you chose in Issue 44"), stat(b).sceneId);
  b = advanceWithFlags(49, { ch49_yellow_tagged: true });
  check("routes", "ch49_yellow_tagged=true opens Issue 50 at Scene 1B (Tagged in Yellow)", stat(b).sceneId === "ch50_s1b" && b.el("sceneBody").textContent.includes("yellow tag from the Coast City runway"), stat(b).sceneId);
  b = advanceWithFlags(60, { ch60_fate_heeded: true });
  check("routes", "ch60_fate_heeded=true opens Issue 61 at Scene 1B (Fate's Beacon)", stat(b).sceneId === "ch61_s1b" && b.el("sceneBody").textContent.includes("heeded Fate's warning in Issue 60"), stat(b).sceneId);
  b = advanceWithFlags(65, { ch65_scar_active: true });
  s = stat(b);
  check("routes", "ch65_scar_active=true opens Issue 66 at Scene 1B and still grants the Tier 5 milestone", s.sceneId === "ch66_s1b" && s.powerTier === 5 && b.el("sceneBody").textContent.includes("amber omega scar from Issue 65"), J({ scene: s.sceneId, tier: s.powerTier }));
  b = advanceWithFlags(80, { ch80_omega_loose: true });
  check("routes", "ch80_omega_loose=true opens Issue 81 at Scene 1B (The Fed Rift)", stat(b).sceneId === "ch81_s1b" && b.el("sceneBody").textContent.includes("splinter pulse that escaped the Anti-Life Engine in Issue 80"), stat(b).sceneId);
  b = advanceWithFlags(85, { ch85_stance: "wildcard" });
  check("routes", "ch85_stance=wildcard opens Issue 86 at Scene 1B (Break the Logic)", stat(b).sceneId === "ch86_s1b" && b.el("sceneBody").textContent.includes("Wildcard path you chose in Issue 85"), stat(b).sceneId);
  b = advanceWithFlags(85, { ch85_stance: "threat" });
  check("routes", "ch85_stance=threat opens Issue 86 at Scene 1C (Hit the Beacon First)", stat(b).sceneId === "ch86_s1c" && b.el("sceneBody").textContent.includes("Threat path you chose in Issue 85"), stat(b).sceneId);
  b = advanceWithFlags(85, { ch85_stance: "paragon" });
  check("routes", "ch85_stance=paragon keeps the base Issue 86 Scene 1 opening", stat(b).sceneId === "ch86_s1" && b.el("sceneBody").textContent.includes("Keep the evac lanes open first"), stat(b).sceneId);
  b = advanceWithFlags(93, { ch93_link_cut: true });
  check("routes", "ch93_link_cut=true opens Issue 94 at Scene 1B (Inside the Blind)", stat(b).sceneId === "ch94_s1b" && b.el("sceneBody").textContent.includes("psychic bridge went dark behind you in Issue 93"), stat(b).sceneId);
});

// ---------- report ----------
console.log("=== WATCHTOWER PROTOCOL — ENGINE RUNTIME CHECK ===");
console.log(out.join("\n"));
console.log(`\nChecks: ${passes} passed, ${failures} failed`);
console.log(failures === 0 ? "RESULT: PASS — engine runtime checks passed." : "RESULT: FAIL");
process.exit(failures === 0 ? 0 : 1);
