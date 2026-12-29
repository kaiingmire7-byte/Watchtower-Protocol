#!/usr/bin/env node
/* Runtime check for the Watchtower Protocol engine (app.js).
   Boots the real app.js against a tiny DOM stub, then drives it through the DOM to check:
   bootstrap/creation, legacy save migration, the chapter patch-up rule, the Ch 11 Trust Audit,
   Ch 23 ring selection (auto-pick, tie-breaker, override), Table-Talk/Improv and the Ch 33 ledger. */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_FILES = ["prologues.js", "ch01_05.js", "ch06_10.js", "ch11_15.js", "ch16_20.js", "ch21_24.js", "ch25_29.js", "ch30_33.js"];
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
  const sandbox = { window, document, localStorage, console, __rand: () => rand(), setTimeout, clearTimeout };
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
function findButton(root, text) { return buttons(root).find((b) => b.textContent.includes(text)) || null; }
function countClass(root, cls) { return walk(root).filter((n) => typeof n.className === "string" && n._classes && n._classes().includes(cls)).length; }
function occurrences(text, needle) { return text.split(needle).length - 1; }
function clickText(root, text) {
  const b = findButton(root, text);
  if (!b) throw new Error(`button not found: "${text}" (have: ${buttons(root).map((x) => x.textContent.slice(0, 40)).join(" | ")})`);
  b.click();
  return b;
}
// Reaction Beat card: press its explicit Continue button.
function continueBeat(b) { return clickText(b.el("beatWrap"), "Continue"); }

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

// ---------- shared base state (created through the real creation screen) ----------
const fresh = boot({});
let base = null;
group("boot", () => {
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
  check("boot", "campaign opens in the chosen Origin Prologue", s && s.created === true && s.sceneId === "pro_relic_1" && s.chapterNum === 0, JSON.stringify(s && { sceneId: s.sceneId, chapterNum: s.chapterNum }));
  check("boot", "legacy save keys are present", s && ["sceneId", "hp", "maxHp", "surges", "maxSurges", "leagueTrust", "nightwingBond", "powerTier", "stats", "lantern", "log"].every((k) => k in s));
  check("boot", "derived stats: HP 14, Surges 2, Clout flaw", s && s.hp === 14 && s.maxHp === 14 && s.surges === 2 && s.stats.Clout === -1, s && JSON.stringify({ hp: s.hp, surges: s.surges, stats: s.stats }));
  check("boot", "creation screen hides, game screen shows", fresh.el("creationScreen").hidden === true && fresh.el("gameScreen").hidden === false);
  base = s;
});

function mk(overrides) {
  const s = JSON.parse(JSON.stringify(base));
  Object.assign(s, {
    entered: {}, activeMods: [], hpDelay: [], requireSurge: [], s3Opening: { bonus: 0, dc: 0 }, suppressB3: false,
    improvUsed: {}, pendingOffer: null, tierNotice: null, patchNotice: null, ending: null, ledger: null,
    lockedRing: null, ringOverride: false, ringInfo: null, ringAccepted: false,
    surges: 2, maxSurges: 2, hp: s.maxHp, leagueTrust: 50, nightwingBond: 50, powerTier: 1,
    flags: { origin: "relic" }, secrets: { ch1_hid_flicker: false, ch2_hid_core_match: false },
    temperament: { Paragon: 0, Pragmatist: 0, Ruthless: 0 },
    lantern: { Green: 0, Blue: 0, Yellow: 0, Red: 0, Indigo: 0, Orange: 0, Violet: 0 }, log: [],
    achievements: {}, flowchart: { visited: {}, choices: [], endings: {} }, pendingBeat: null
  }, overrides);
  return s;
}
const bootState = (s) => boot({ [SAVE]: JSON.stringify(s) });
const stat = (b) => b.state();

// ---------- legacy save migration ----------
group("migration", () => {
  const legacy = (sceneId) => ({ sceneId, hp: sceneId === "ch1_intro" ? 9 : 6, maxHp: 14, surges: 1, maxSurges: 2, leagueTrust: 33, nightwingBond: 44, powerTier: 2, stats: { Impact: 3, Reflex: 1, Resilience: 1, Tactics: 2, Composure: 0, Clout: -1 }, lantern: { Green: 2, Blue: 1, Yellow: 0, Red: 0, Indigo: 0, Orange: 0, Violet: 0 }, log: ["old slice entry"] });
  for (const [oldId, newId, hp] of [["ch1_intro", "ch1_s1", 9], ["ch2_watchtower", "ch2_s1", 6], ["slice_end", "ch2_s4", 6]]) {
    const b = bootState(legacy(oldId));
    const s = stat(b);
    check("migration", `${oldId} -> ${newId} with HP/Surges/keys kept`, s.sceneId === newId && s.hp === hp && s.surges === 1 && s.maxHp === 14 && s.leagueTrust === 33 && s.nightwingBond === 44 && s.powerTier === 2 && s.lantern.Green === 2 && s.log.includes("old slice entry"), JSON.stringify({ sceneId: s.sceneId, hp: s.hp, surges: s.surges }));
    check("migration", `${oldId} keeps hero profile and origin flag`, s.created === true && s.profile.heroName === "Polarity" && s.profile.origin === "Alien Relic" && s.flags.origin === "relic");
  }
  const b = bootState(legacy("ch2_watchtower"));
  check("migration", "Ch 2 legacy save shows the Chapter 2 header", b.el("sceneChapter").textContent.includes("Chapter 2 of 33"));
});

// ---------- chapter patch-up (HP rule) ----------
group("patch-up", () => {
  const finishCh1 = (hp, extra) => {
    const b = bootState(mk(Object.assign({ sceneId: "ch1_s4", chapterNum: 1, hp, surges: 1 }, extra || {})));
    const before = stat(b);
    clickText(b.el("choices"), "Report Everything Cleanly");
    const mid = stat(b);
    const midBeatText = b.el("beatWrap").textContent;
    const midBeatHasContinue = !!findButton(b.el("beatWrap"), "Continue");
    continueBeat(b);
    return { b, before, mid, midBeatText, midBeatHasContinue, after: stat(b) };
  };
  const a = finishCh1(5);
  check("patch-up", "HP carries inside the chapter and +1 HP at next chapter start", a.before.hp === 5 && a.before.surges === 1 && a.after.sceneId === "ch2_s1" && a.after.hp === 6, JSON.stringify({ before: a.before.hp, after: a.after.hp }));
  check("patch-up", "dialog pick shows its beat first and does not advance until Continue", a.mid.sceneId === "ch1_s4" && a.mid.pendingBeat && a.mid.pendingBeat.kind === "option" && a.mid.pendingBeat.result === "story" && a.midBeatText.includes("DIALOG PICK") && a.midBeatHasContinue, JSON.stringify({ mid: a.mid.sceneId, beat: a.mid.pendingBeat && a.mid.pendingBeat.kind }));
  check("patch-up", "Surges refill at chapter start", a.after.surges === 2);
  check("patch-up", "patch-up notice appears on the new chapter's first scene", a.b.el("sceneBody").textContent.includes("PATCH-UP · +1 HP") && a.b.el("sceneBody").textContent.includes("Between missions you patch up: +1 HP."));
  const full = finishCh1(14);
  check("patch-up", "a full-HP hero stays at max HP", full.after.hp === 14, String(full.after.hp));
  const near = finishCh1(13);
  check("patch-up", "patch-up clamps at max HP", near.after.hp === 14, String(near.after.hp));
  const c = finishCh1(0);
  check("patch-up", "a hero at 0 HP gets back to 1 HP at the next chapter", c.after.hp === 1, String(c.after.hp));
  const reload = bootState(mk({ sceneId: "ch2_s1", chapterNum: 2, hp: 6, surges: 1, entered: { ch2_s1: true } }));
  const rs = stat(reload);
  check("patch-up", "re-entering a chapter's first scene does not heal again", rs.hp === 6 && rs.surges === 1 && rs.patchNotice === null, JSON.stringify({ hp: rs.hp, surges: rs.surges }));
});

// ---------- Ch 11 Bruce Trust Audit ----------
group("ch11-audit", () => {
  const one = stat(bootState(mk({ sceneId: "ch11_s2", chapterNum: 11, leagueTrust: 50, secrets: { ch1_hid_flicker: true, ch2_hid_core_match: false } })));
  check("ch11-audit", "one kept secret triggers the audit: -10 Trust and +1 DC (S2 Clout)", one.leagueTrust === 40 && one.activeMods.some((m) => m.kind === "dc" && m.scope === "S2" && m.stats.join() === "Clout" && m.delta === 1), JSON.stringify({ trust: one.leagueTrust, mods: one.activeMods }));
  const b1 = bootState(mk({ sceneId: "ch11_s2", chapterNum: 11, leagueTrust: 50, secrets: { ch1_hid_flicker: true, ch2_hid_core_match: false } }));
  check("ch11-audit", "audit block renders", b1.el("sceneBody").textContent.includes("TRUST AUDIT · SECRET KEPT"));
  const none = bootState(mk({ sceneId: "ch11_s2", chapterNum: 11, leagueTrust: 50 }));
  const ns = stat(none);
  check("ch11-audit", "no kept secrets: no audit, Trust unchanged", ns.leagueTrust === 50 && !ns.activeMods.some((m) => m.scope === "S2" && m.stats.join() === "Clout") && !none.el("sceneBody").textContent.includes("TRUST AUDIT · SECRET KEPT"));
});

// ---------- Ch 23 ring selection ----------
group("ring", () => {
  // Paragon tie Blue/Violet at 5 -> Blue; failed override keeps Blue.
  const b1 = bootState(mk({ sceneId: "ch23_s3", chapterNum: 23, lantern: { Green: 0, Blue: 5, Yellow: 0, Red: 0, Indigo: 0, Orange: 0, Violet: 5 }, temperament: { Paragon: 2, Pragmatist: 0, Ruthless: 0 } }));
  const s1 = stat(b1);
  check("ring", "Paragon tie (Blue/Violet) auto-picks Blue", s1.lockedRing === "Blue" && s1.ringInfo.tied === true, JSON.stringify(s1.ringInfo));
  check("ring", "ring panel shows Accept + Green Override and hides the Scene 3 choices", !!findButton(b1.el("sceneBody"), "Accept the Blue Ring") && !!findButton(b1.el("sceneBody"), "Attempt Green Willpower Override") && buttons(b1.el("choices")).length === 0);
  check("ring", "ring panel hides Spectrum tally numbers", !/Tied at \d|Highest hidden Spectrum counter|\(\d+\)/.test(b1.el("sceneBody").textContent));
  b1.el("btnSheet").click();
  const sheetText = b1.el("sheetBody").textContent;
  check("ring", "sheet hides the hidden Spectrum counters", !sheetText.includes("Hidden Emotional Spectrum Counters") && !/Green: \d/.test(sheetText));
  b1.setRandom(() => 0); // d20 = 1 -> fumble
  clickText(b1.el("sceneBody"), "Attempt Green Willpower Override");
  const f1 = stat(b1);
  const rb1 = b1.el("beatWrap").textContent;
  check("ring", "failed override lands on a beat card first and keeps Blue", f1.lockedRing === "Blue" && f1.ringOverride === false && f1.ringAccepted === true && f1.pendingBeat && f1.pendingBeat.kind === "ring" && f1.pendingBeat.result === "fail" && buttons(b1.el("choices")).length === 0 && rb1.includes("OVERRIDE FAILED") && rb1.includes("DC 14") && !!findButton(b1.el("beatWrap"), "Continue"), rb1.slice(0, 90));
  continueBeat(b1);
  check("ring", "Continue after the override beat reveals the Scene 3 options", stat(b1).pendingBeat === null && buttons(b1.el("choices")).length === 2);

  // Ruthless tie Yellow/Orange at 4 -> Yellow; crit override -> Green.
  const b2 = bootState(mk({ sceneId: "ch23_s3", chapterNum: 23, lantern: { Green: 0, Blue: 1, Yellow: 4, Red: 0, Indigo: 0, Orange: 4, Violet: 0 }, temperament: { Paragon: 0, Pragmatist: 0, Ruthless: 2 } }));
  check("ring", "Ruthless tie (Yellow/Orange) auto-picks Yellow", stat(b2).lockedRing === "Yellow", stat(b2).lockedRing);
  b2.setRandom(() => 0.999); // d20 = 20 -> crit
  clickText(b2.el("sceneBody"), "Attempt Green Willpower Override");
  const f2 = stat(b2);
  check("ring", "Composure DC 14 override crit locks Green behind its beat card", f2.lockedRing === "Green" && f2.ringOverride === true && f2.ringAccepted === true && f2.pendingBeat && f2.pendingBeat.result === "pass" && b2.el("beatWrap").textContent.includes("WILLPOWER OVERRIDE · SUCCESS") && b2.el("beatWrap").textContent.includes("CRITICAL SUCCESS"), b2.el("beatWrap").textContent.slice(0, 100));
  continueBeat(b2);
  b2.el("btnSheet").click();
  check("ring", "sheet shows the locked override ring", b2.el("sheetBody").textContent.includes("Green — Willpower (Willpower Override)"));

  // Single top counter -> Green, no override button; Accept shows a beat, then reveals choices.
  const b3 = bootState(mk({ sceneId: "ch23_s3", chapterNum: 23, lantern: { Green: 2, Blue: 1 } }));
  check("ring", "single highest counter (Green) has no override button", stat(b3).lockedRing === "Green" && !!findButton(b3.el("sceneBody"), "Accept the Green Ring") && !findButton(b3.el("sceneBody"), "Attempt Green Willpower Override"));
  clickText(b3.el("sceneBody"), "Accept the Green Ring");
  const r3 = stat(b3);
  check("ring", "accepting the ring shows a ring beat before the Scene 3 options", r3.ringAccepted === true && r3.lockedRing === "Green" && r3.pendingBeat && r3.pendingBeat.kind === "ring" && !!r3.achievements.ring_lock && b3.el("beatWrap").textContent.includes("RING LOCKED · GREEN") && buttons(b3.el("choices")).length === 0);
  continueBeat(b3);
  check("ring", "Continue after the ring beat reveals the Scene 3 options", stat(b3).ringAccepted === true && stat(b3).lockedRing === "Green" && buttons(b3.el("choices")).length === 2);

  // Locked ring persists into Ch 24.
  const b4 = bootState(mk({ sceneId: "ch24_s1", chapterNum: 24, entered: { ch24_s1: true }, lockedRing: "Green", ringOverride: true, ringAccepted: true }));
  b4.el("btnSheet").click();
  check("ring", "locked ring persists into Chapter 24 and the sheet", stat(b4).lockedRing === "Green" && b4.el("sheetBody").textContent.includes("Green — Willpower"));
});

// ---------- Table-Talk / Improv ----------
group("improv", () => {
  // Scripted improv: Ch 12 Scene 3 clearFlaw must clear all three flaw shapes.
  const variants = {
    Composure: { Impact: 3, Reflex: 2, Resilience: 1, Tactics: 1, Composure: -1, Clout: 0 },
    Resilience: { Impact: 3, Reflex: 2, Resilience: -1, Tactics: 1, Composure: 0, Clout: 1 },
    Impact: { Impact: -1, Reflex: 2, Resilience: 1, Tactics: 3, Composure: 0, Clout: 1 }
  };
  for (const [variant, stats] of Object.entries(variants)) {
    const b = bootState(mk({ sceneId: "ch12_s1", chapterNum: 12, stats, surges: 2 }));
    const pre = stat(b);
    const preHasFlaw = pre.activeMods.some((m) => m.source === "flaw") || pre.hpDelay.length > 0 || pre.requireSurge.length > 0;
    clickText(b.el("improvWrap"), "Table-Talk / Improv Slot");
    clickText(b.el("improvWrap"), "Spend 1 Heroic Surge");
    const post = stat(b);
    check("improv", `Ch 12 clearFlaw removes the ${variant} flaw penalty`, preHasFlaw && post.surges === 1 && post.activeMods.filter((m) => m.source === "flaw").length === 0 && post.hpDelay.length === 0 && post.requireSurge.length === 0 && post.activeMods.some((m) => m.source === "improv" && m.scope === "next" && m.delta === 1), JSON.stringify({ preHasFlaw, activeMods: post.activeMods, hpDelay: post.hpDelay, requireSurge: post.requireSurge }));
  }

  // Generic slot: ch6_s2 has checks but no scripted Table-Talk -> roll success grants +1 on the next check.
  const g = bootState(mk({ sceneId: "ch6_s2", chapterNum: 6, surges: 2 }));
  check("improv", "generic slot appears on a dice scene without a scripted beat", !!findButton(g.el("improvWrap"), "Table-Talk / Improv Slot"));
  clickText(g.el("improvWrap"), "Table-Talk / Improv Slot");
  g.setRandom(() => 0.999);
  clickText(g.el("improvWrap"), "Roll the Check");
  const gs = stat(g);
  const gbt = g.el("beatWrap").textContent;
  check("improv", "generic improv success grants +1 on the next check behind a beat card", gs.improvUsed.ch6_s2 === true && gs.activeMods.some((m) => m.source === "improv" && m.kind === "bonus" && m.scope === "next" && m.stats.join() === "*" && m.delta === 1) && gs.pendingBeat && gs.pendingBeat.kind === "improv" && gbt.includes("IMPROV SUCCESS") && gbt.includes("DC 12") && gbt.includes("+1 check (next)") && !!findButton(g.el("beatWrap"), "Continue"), gbt.slice(0, 120));
  continueBeat(g);
  check("improv", "Continue after an improv beat returns to the scene choices", stat(g).pendingBeat === null && buttons(g.el("choices")).length > 0 && g.el("improvWrap").textContent.includes("slot used"));

  // Surge-spent improv renders a beat card that states the Surge cost.
  const cb = bootState(mk({ sceneId: "ch12_s1", chapterNum: 12, surges: 2 }));
  clickText(cb.el("improvWrap"), "Table-Talk / Improv Slot");
  clickText(cb.el("improvWrap"), "Spend 1 Heroic Surge");
  check("improv", "Surge-spent improv renders a beat card and spends 1 Surge", stat(cb).surges === 1 && stat(cb).pendingBeat && stat(cb).pendingBeat.kind === "improv" && cb.el("beatWrap").textContent.includes("SURGE SPENT (1 SURGE)") && cb.el("beatWrap").textContent.includes("1 Surge spent"), cb.el("beatWrap").textContent.slice(0, 120));

  // Story-only scene has no Table-Talk slot.
  const st = bootState(mk({ sceneId: "ch1_s4", chapterNum: 1 }));
  check("improv", "story-only scene shows no Table-Talk slot", buttons(st.el("improvWrap")).length === 0);
});

// ---------- Scene text: shared Scene 3 carry-over and choice prompts ----------
group("scene-body", () => {
  const b = bootState(mk({ sceneId: "ch13_s3a", chapterNum: 13, entered: {} }));
  check("scene-body", "a Continue scene has no prompt line", countClass(b.el("choices"), "choice-prompt") === 0);
  clickText(b.el("choices"), "Continue");
  const s = stat(b);
  const body = b.el("sceneBody").textContent;
  check("scene-body", "3A -> shared Scene 3 records the previous scene", s.sceneId === "ch13_s3" && s.prevSceneId === "ch13_s3a", JSON.stringify({ sceneId: s.sceneId, prev: s.prevSceneId }));
  check("scene-body", "shared Scene 3 shows the 3A opening text instead of an empty body", body.includes("Central City River Bridge, 2:31 PM"), body.slice(0, 100));
  check("scene-body", "shared Scene 3 shows the doc choice prompt above the options", countClass(b.el("choices"), "choice-prompt") === 1 && b.el("choices").textContent.includes("Drop the Rogues' lock with Tier 2 control"));
  const b2 = bootState(mk({ sceneId: "ch1_s1", chapterNum: 1, entered: {} }));
  check("scene-body", "a normal scene shows its choice prompt", countClass(b2.el("choices"), "choice-prompt") === 1 && b2.el("choices").textContent.includes("How do you set the tone before heading out?"));
  const b4 = bootState(mk({ sceneId: "ch23_s3", chapterNum: 23, prevSceneId: "ch23_s3b", lantern: { Green: 2, Blue: 1 }, entered: {} }));
  const ringBody = b4.el("sceneBody").textContent;
  check("scene-body", "Ch 23 shared Scene 3 carries the 3B opening text above the ring panel", ringBody.includes("Coast City Harbor Edge, 6:17 PM") && ringBody.includes("LOCKED RING · GREEN"), ringBody.slice(0, 100));
});

// ---------- Ch 33 endgames + ledger ----------
group("ledger", () => {
  const seed = (random) => {
    const b = bootState(mk({
      sceneId: "ch33_s2", chapterNum: 33, lockedRing: "Blue", powerTier: 5, leagueTrust: 70, nightwingBond: 80,
      temperament: { Paragon: 0, Pragmatist: 3, Ruthless: 0 }, lantern: { Green: 1, Blue: 5 }, hp: 9, maxHp: 14,
      flags: { origin: "relic", clerk_critical: true, ch2_boat_beacon: true }, secrets: { ch1_hid_flicker: true, ch2_hid_core_match: false }
    }));
    b.setRandom(random);
    return b;
  };
  const b = seed(() => 0.999); // d20 = 20 -> crit success
  const cardBtns = buttons(b.el("choices"));
  check("ledger", "Ch 33 Scene 2 shows three endgame cards", cardBtns.length === 3 && ["Choose THE PARAGON", "Choose THE WILDCARD", "Choose THE THREAT"].every((t) => !!findButton(b.el("choices"), t)));
  check("ledger", "Ch 33 Scene 2 shows the plain-English badge legend", b.el("choices").textContent.includes("How to read the badges") && b.el("choices").textContent.includes("OR lanes") && b.el("choices").textContent.includes("Needs Surge"));
  clickText(b.el("choices"), "Choose THE PARAGON");
  const mid = stat(b);
  const mbt = b.el("beatWrap").textContent;
  check("ledger", "endgame pick shows its beat card before the ledger", mid.sceneId === "ch33_s2" && mid.ending === "THE PARAGON" && mid.pendingBeat && mid.pendingBeat.kind === "endgame" && mid.pendingBeat.result === "pass" && mid.pendingBeat.ending === "THE PARAGON" && mbt.includes("THE PARAGON · SUCCESS") && mbt.includes("DC 13") && mbt.includes("Continue — Final Ledger") && buttons(b.el("choices")).length === 0 && !mid.ledger, mbt.slice(0, 120));
  continueBeat(b);
  const s = stat(b);
  const L = s.ledger;
  check("ledger", "Continue records scene ch33_s3 and ending THE PARAGON", s.sceneId === "ch33_s3" && s.ending === "THE PARAGON" && L && L.ending === "THE PARAGON" && L.rollPassed === true, JSON.stringify({ sceneId: s.sceneId, ending: s.ending }));
  check("ledger", "ledger stores hero, Origin, locked ring, Tier 5, HP and meters", L && L.heroName === "Harness" && L.origin === "Alien Relic" && L.lockedRing === "Blue" && L.powerTier === 5 && L.hp === 9 && L.leagueTrust === 70 && L.nightwingBond === 80);
  check("ledger", "ledger audits 31 casualties, 38 intel leads and 2 secrets", L && L.casualties.length === 31 && L.intel.length === 38 && L.secrets.length === 2 && L.casualties.filter((c) => c.on).length === 1 && L.intel.filter((c) => c.on).length === 1 && L.secrets.filter((c) => c.on).length === 1, JSON.stringify(L && { c: L.casualties.length, i: L.intel.length, s: L.secrets.length }));
  check("ledger", "chosen endgame carries its epilogue blocks", L && Array.isArray(L.epilogue) && L.epilogue.length === 5, L && String(L.epilogue.length));
  const body = b.el("sceneBody").textContent;
  check("ledger", "ledger DOM: ending banner, 71 audit rows, epilogue dialogue", body.includes("ENDING: THE PARAGON") && countClass(b.el("sceneBody"), "audit-row") === 71 && walk(b.el("sceneBody")).filter((n) => typeof n.className === "string" && n._classes && n._classes().includes("ending-banner") && n._classes().includes("paragon")).length === 1 && body.includes("LOST") && body.includes("SECURED") && body.includes("KEPT SECRET"));
  check("ledger", "post-credits appears once, doc template text is not shown", occurrences(body, "Deep beyond the outer rim") === 1 && occurrences(body, "CAMPAIGN COMPLETE — WATCHTOWER PROTOCOL.") === 1 && occurrences(body, "End-State Summary") === 0, JSON.stringify({ deep: occurrences(body, "Deep beyond the outer rim"), complete: occurrences(body, "CAMPAIGN COMPLETE"), template: occurrences(body, "End-State Summary") }));
  check("ledger", "ledger scene has no choices, surge bar or improv", buttons(b.el("choices")).length === 0 && b.el("surgeBar").style.display === "none" && buttons(b.el("improvWrap")).length === 0);

  // Fumble endgame still records the ending, marked as a complication, after its beat card.
  const b2 = seed(() => 0); // d20 = 1 -> fumble
  clickText(b2.el("choices"), "Choose THE WILDCARD");
  const mb2 = stat(b2);
  check("ledger", "failed endgame beat shows COMPLICATION before the ledger", mb2.sceneId === "ch33_s2" && mb2.pendingBeat && mb2.pendingBeat.result === "fail" && b2.el("beatWrap").textContent.includes("THE WILDCARD · COMPLICATION") && b2.el("beatWrap").textContent.includes("COMPLICATION") && !!findButton(b2.el("beatWrap"), "Continue — Final Ledger"), b2.el("beatWrap").textContent.slice(0, 120));
  continueBeat(b2);
  const s2 = stat(b2);
  check("ledger", "failed endgame roll records the ending with rollPassed false", s2.sceneId === "ch33_s3" && s2.ledger.ending === "THE WILDCARD" && s2.ledger.rollPassed === false, JSON.stringify({ sceneId: s2.sceneId, ending: s2.ledger && s2.ledger.ending }));
});

// ---------- Reaction Beat card: no choice button bypasses the beat ----------
group("beat", () => {
  // Dice check pass -> dedicated beat card with speaker, reply, dice/DC, deltas, flaw.
  const b = bootState(mk({ sceneId: "ch1_s2", chapterNum: 1 }));
  b.setRandom(() => 0.999); // natural 20 -> critical success
  clickText(b.el("choices"), "Power-Forward Disruption");
  const s = stat(b);
  const bt = b.el("beatWrap").textContent;
  const beat = s.pendingBeat || {};
  check("beat", "a d20 choice stays on the scene until Continue", s.sceneId === "ch1_s2" && beat.kind === "option" && beat.result === "pass" && buttons(b.el("choices")).length === 0 && !!findButton(b.el("beatWrap"), "Continue"), JSON.stringify({ scene: s.sceneId, kind: beat.kind }));
  check("beat", "beat card shows the speaker and in-character reply", beat.speaker && beat.speaker.name === "Nightwing" && bt.includes("Nightwing") && bt.includes("Magnetism locks the pistols flat to the counter."), bt.slice(0, 180));
  check("beat", "beat card shows the dice/DC breakdown", bt.includes("d20 (20) + Impact (+3) = 23 vs DC 12") && bt.includes("CRITICAL SUCCESS") && bt.includes("DICE / DC BREAKDOWN"), bt.slice(0, 220));
  check("beat", "beat card shows the meter deltas", bt.includes("METER DELTAS") && bt.includes("+5% League Trust") && bt.includes("+1 Green"), bt.slice(0, 280));
  // Signature Flaw row: ch1_s1 carries the Clout −1 flaw beat.
  const bfl = bootState(mk({ sceneId: "ch1_s1", chapterNum: 1, entered: {} }));
  bfl.setRandom(() => 0.999);
  clickText(bfl.el("choices"), "Ask How Tight the Leash Is");
  const bflt = bfl.el("beatWrap").textContent;
  check("beat", "beat card shows the triggered -1 Signature Flaw row", bflt.includes("SIGNATURE FLAW · Clout −1") && bflt.includes("Triggered automatically in this scene") && bflt.includes("FLAW / COMPLICATION"), bflt.slice(0, 320));
  check("beat", "a scene without a Signature Flaw beat shows no flaw row", !bt.includes("SIGNATURE FLAW"), bt.slice(0, 200));
  check("beat", "Continue button names the next scene", !!findButton(b.el("beatWrap"), "Continue — Scene 3A"));
  check("beat", "natural 20 unlocks the Natural 20 achievement", !!s.achievements.natural_twenty);
  // Reload while the beat card is up: the beat is saved and Continue still advances.
  const reloadedBeat = boot(Object.assign({}, b.store));
  check("beat", "a reload during the beat keeps the same beat card and Continue target", reloadedBeat.state().sceneId === "ch1_s2" && !!reloadedBeat.state().pendingBeat && reloadedBeat.el("beatWrap").textContent.includes("Magnetism locks the pistols flat to the counter.") && !!findButton(reloadedBeat.el("beatWrap"), "Continue — Scene 3A"), reloadedBeat.el("beatWrap").textContent.slice(0, 120));
  continueBeat(reloadedBeat);
  check("beat", "Continue after a mid-beat reload advances to the same next scene", reloadedBeat.state().sceneId === "ch1_s3a");
  continueBeat(b);
  check("beat", "Continue advances to the success branch (Scene 3A)", stat(b).sceneId === "ch1_s3a" && stat(b).pendingBeat === null && b.el("sceneBody").textContent.includes("Back Alley Behind the Pharmacy"));

  // Failed check -> FAILURE beat with Complication row, then fail branch.
  const bf = bootState(mk({ sceneId: "ch1_s2", chapterNum: 1 }));
  bf.setRandom(() => 0); // natural 1 -> fumble -> fail
  clickText(bf.el("choices"), "Stealth / Clean Drop");
  const sf = stat(bf);
  const bft = bf.el("beatWrap").textContent;
  check("beat", "failed check beat shows FAILURE and the Complication row before the next scene", sf.sceneId === "ch1_s2" && sf.pendingBeat && sf.pendingBeat.result === "fail" && bft.includes("FAILURE") && bft.includes("COMPLICATION") && bft.includes("d20 (1) + Reflex (+1) = 2 vs DC 11") && bft.includes("CRITICAL FAILURE"), bft.slice(0, 200));
  continueBeat(bf);
  check("beat", "Continue after a failed check moves to the fail branch (Scene 3B)", stat(bf).sceneId === "ch1_s3b");

  // Surge toggle: pre-roll label, exact cost and state, advantage spend.
  const bs = bootState(mk({ sceneId: "ch1_s2", chapterNum: 1, surges: 2 }));
  const stText = bs.el("surgeText").textContent;
  check("beat", "Surge toggle is labeled as a pre-roll modifier with its exact cost and state", stText.includes("Pre-Roll Modifier · Heroic Surge: Roll with Advantage") && stText.includes("Cost: 1 Surge") && stText.includes("You have 2/2 Surges") && bs.el("btnSurge").textContent.includes("OFF — no Surge spent"), stText);
  bs.el("btnSurge").click();
  check("beat", "armed Surge shows its armed state and cost", bs.el("surgeText").textContent.includes("ARMED") && bs.el("surgeText").textContent.includes("Cost: 1 Surge") && bs.el("btnSurge").textContent.includes("ON — next roll costs 1 Surge"));
  let calls = 0;
  bs.setRandom(() => { calls += 1; return calls === 1 ? 0.05 : 0.999; }); // d20: 2, then 20 -> adv keeps 20
  clickText(bs.el("choices"), "Stealth / Clean Drop");
  const ss = stat(bs);
  const sbt = bs.el("beatWrap").textContent;
  check("beat", "advantage roll spends exactly 1 Surge and shows both d20s", ss.surges === 1 && ss.pendingBeat && ss.pendingBeat.usedAdv === true && sbt.includes("Adv [2, 20] → 20 + Reflex (+1) = 21 vs DC 11.") && sbt.includes("ADVANTAGE (1 SURGE SPENT)"), sbt.slice(0, 200));

  // Story/dialog pick (no check) -> CHOICE LOGGED beat with deltas, no dice line.
  const bst = bootState(mk({ sceneId: "ch1_s4", chapterNum: 1 }));
  clickText(bst.el("choices"), "Keep the Power-Flicker Detail Between You and Dick");
  const sst = stat(bst);
  const stt = bst.el("beatWrap").textContent;
  check("beat", "dialog/story pick shows a CHOICE LOGGED beat with deltas and no dice line", sst.sceneId === "ch1_s4" && sst.pendingBeat && sst.pendingBeat.result === "story" && stt.includes("CHOICE LOGGED") && stt.includes("+5% Nightwing's Bond") && stt.includes("+1 Orange") && stt.includes("Secret kept: ch1_hid_flicker") && !stt.includes("DICE / DC BREAKDOWN"), stt.slice(0, 220));

  // Counter-Offer flow: fail beat -> offer panel -> save beat -> next scene.
  const bo = bootState(mk({ sceneId: "ch1_s3", chapterNum: 1, entered: { ch1_s3: true }, surges: 2 }));
  bo.setRandom(() => 0); // natural 1 -> fail
  clickText(bo.el("choices"), "Chase the Runner");
  const so = stat(bo);
  check("beat", "failed offer check shows its beat first, then holds the Counter-Offer", so.sceneId === "ch1_s3" && so.pendingOffer && so.pendingBeat && so.pendingBeat.offerPending === true && !!findButton(bo.el("beatWrap"), "Continue — Counter-Offer") && buttons(bo.el("offerWrap")).length === 0, JSON.stringify({ beat: so.pendingBeat && so.pendingBeat.kind, offer: !!so.pendingOffer }));
  continueBeat(bo);
  const so2 = stat(bo);
  check("beat", "Continue opens the Counter-Offer panel without leaving the scene", so2.sceneId === "ch1_s3" && so2.pendingBeat === null && so2.pendingOffer && !!findButton(bo.el("offerWrap"), "Let the Roll Stand") && buttons(bo.el("choices")).length === 0);
  clickText(bo.el("offerWrap"), "1 Heroic Surge");
  const sobs = stat(bo);
  check("beat", "Counter-Offer save shows its own beat card, spends 1 Surge, unlocks Last-Second Save", sobs.pendingBeat && sobs.pendingBeat.kind === "offer" && sobs.pendingBeat.result === "pass" && sobs.surges === 1 && bo.el("beatWrap").textContent.includes("SURGE SPENT · Civilian Counter-Offer Saved") && bo.el("beatWrap").textContent.includes("-1 HP") && !!sobs.achievements.counter_offer_saved, bo.el("beatWrap").textContent.slice(0, 160));
  continueBeat(bo);
  check("beat", "Continue after the Counter-Offer beat moves to the next scene", stat(bo).sceneId === "ch1_s4");

  // Systematic scan: click EVERY option button (pass and fail rolls, Surge armed when locked)
  // and every endgame button; none may change sceneId before Continue.
  const WP = fresh.ctx.window.WP_DATA;
  const rawButtons = (b) => walk(b.el("choices")).filter((n) => n.tagName === "BUTTON");
  let scanned = 0, expectedCount = 0;
  const bad = [];
  const scanScene = (id, sc, chapterNum, beforeClick) => {
    if (!sc.options || !sc.options.length) return;
    expectedCount += sc.options.length;
    const seedBoot = bootState(mk({ sceneId: id, chapterNum, entered: {}, surges: 2, maxSurges: 2, hp: 14 }));
    if (beforeClick) beforeClick(seedBoot);
    const pre = stat(seedBoot);
    for (let oi = 0; oi < sc.options.length; oi++) {
      for (const mode of ["pass", "fail"]) {
        const b = bootState(JSON.parse(JSON.stringify(pre)));
        b.setRandom(() => (mode === "pass" ? 0.999 : 0));
        let btns = rawButtons(b);
        if (btns.length !== sc.options.length) { bad.push(id + " button count " + btns.length + " != " + sc.options.length); continue; }
        if (btns[oi].disabled) { b.el("btnSurge").click(); btns = rawButtons(b); }
        const beforeId = stat(b).sceneId;
        if (btns[oi].disabled) { bad.push(id + "#" + oi + " still disabled"); continue; }
        btns[oi].click();
        const after = stat(b);
        scanned++;
        if (after.sceneId !== beforeId || !after.pendingBeat || after.pendingBeat.kind !== "option" || !findButton(b.el("beatWrap"), "Continue")) {
          bad.push(id + "#" + oi + " " + mode + " scene=" + after.sceneId + " beat=" + (after.pendingBeat && after.pendingBeat.kind));
        }
      }
    }
  };
  for (const pr of WP.prologues) {
    for (const [id, sc] of Object.entries(pr.scenes)) scanScene(id, sc, 0);
  }
  for (const ch of WP.chapters) {
    for (const [id, sc] of Object.entries(ch.scenes)) {
      scanScene(id, sc, ch.num, id === "ch23_s3" ? (b) => { clickText(b.el("sceneBody"), "Accept the "); continueBeat(b); } : null);
    }
  }
  // Endgame buttons (Ch 33 Scene 2)
  const egSc = WP.chapters.find((c) => c.num === 33).scenes.ch33_s2;
  expectedCount += egSc.endgames.length;
  const egPre = mk({ sceneId: "ch33_s2", chapterNum: 33, lockedRing: "Blue", powerTier: 5, surges: 2 });
  for (let ei = 0; ei < egSc.endgames.length; ei++) {
    const b = bootState(JSON.parse(JSON.stringify(egPre)));
    b.setRandom(() => 0.999);
    const btns = rawButtons(b);
    if (btns[ei]) {
      btns[ei].click();
      const after = stat(b);
      scanned++;
      if (after.sceneId !== "ch33_s2" || !after.pendingBeat || after.pendingBeat.kind !== "endgame" || !findButton(b.el("beatWrap"), "Continue")) bad.push("ch33_s2 endgame " + ei + " scene=" + after.sceneId);
    } else bad.push("ch33_s2 endgame button missing " + ei);
  }
  check("beat", `all ${expectedCount} choice buttons (pass + fail = ${scanned} clicks) show a beat card instead of skipping ahead`, scanned === (expectedCount - egSc.endgames.length) * 2 + egSc.endgames.length && bad.length === 0, "scanned=" + scanned + " expected clicks=" + ((expectedCount - egSc.endgames.length) * 2 + egSc.endgames.length) + " bad=" + bad.slice(0, 6).join(" || "));
});

// ---------- Archetype-specific action copy ----------
group("archetype", () => {
  const ARCHS = ["Radiation / Spectrum Control", "Magnetism", "Gravity / Telekinesis", "Density Shifting", "Bio-Signal / Neural Static", "Thermal / Heat Siphon", "Elasticity / Kinetic Rubber", "Sonic / Resonance Pulse"];
  const WP = fresh.ctx.window.WP_DATA;
  const ch1s2 = WP.chapters.find((c) => c.num === 1).scenes.ch1_s2;
  const descs = new Set();
  for (const a of ARCHS) {
    const b = bootState(mk({ sceneId: "ch1_s2", chapterNum: 1, entered: {}, profile: Object.assign({}, base.profile, { archetype: a }) }));
    const btns = buttons(b.el("choices"));
    const btn = btns[1];
    const txt = btn ? btn.textContent : "";
    const clause = ch1s2.options[1].success.arch[a];
    descs.add(txt);
    check("archetype", `Ch 1 Scene 2 Power-Forward Disruption shows concrete ${a} copy`, !!btn && txt.includes(a) && txt.includes(String(clause).replace(/\.$/, "")) && !/archetype/i.test(txt) && !txt.includes("Disable the guns or lock the front door"), txt.slice(0, 180));
    b.setRandom(() => 0.999);
    btn.click();
    const bt = b.el("beatWrap").textContent;
    check("archetype", `Ch 1 Scene 2 ${a} beat reply uses the matching clause`, bt.includes(a) && bt.includes(String(clause).replace(/\.$/, "")) && !/archetype/i.test(bt), bt.slice(0, 200));
  }
  check("archetype", "all 8 archetypes render 8 distinct Ch 1 Scene 2 descriptions", descs.size === 8, [...descs].map((d) => d.slice(0, 48)).join(" || "));

  // Every option whose data/text mentions an Archetype renders concrete per-archetype copy.
  const archScenes = [];
  for (const ch of WP.chapters) {
    for (const [id, sc] of Object.entries(ch.scenes)) {
      const hit = (sc.options || []).some((o) => /archetype/i.test(o.desc || "") || /archetype/i.test(o.label || "") || (o.success && o.success.arch));
      if (hit) archScenes.push([id, sc]);
    }
  }
  let checked = 0;
  const bad = [];
  for (const a of ARCHS) {
    for (const [id, sc] of archScenes) {
      const chNum = Number(/^ch(\d+)_/.exec(id)[1]);
      const b = bootState(mk({ sceneId: id, chapterNum: chNum, entered: {}, surges: 2, profile: Object.assign({}, base.profile, { archetype: a }) }));
      if (id === "ch23_s3") { clickText(b.el("sceneBody"), "Accept the "); continueBeat(b); }
      const btns = buttons(b.el("choices"));
      sc.options.forEach((o, oi) => {
        const relevant = /archetype/i.test(o.desc || "") || /archetype/i.test(o.label || "") || (o.success && o.success.arch);
        if (!relevant) return;
        checked++;
        const txt = btns[oi] ? btns[oi].textContent : "";
        const clause = o.success && o.success.arch && o.success.arch[a] ? String(o.success.arch[a]).replace(/[.!?]+$/, "") : "";
        const ok = !!btns[oi] && txt.includes(a) && !/archetype/i.test(txt) && (!clause || txt.includes(clause));
        if (!ok) bad.push(id + "#" + oi + " [" + a + "] :: " + txt.slice(0, 140));
      });
    }
  }
  check("archetype", `all ${checked} archetype-copy option buttons render concrete per-archetype text (0 generic "Archetype" wording)`, checked === archScenes.reduce((n, [, sc]) => n + sc.options.filter((o) => /archetype/i.test(o.desc || "") || /archetype/i.test(o.label || "") || (o.success && o.success.arch)).length, 0) * ARCHS.length && bad.length === 0, bad.slice(0, 6).join(" || "));

  // Card legend and badge tooltips.
  const lb = bootState(mk({ sceneId: "ch1_s2", chapterNum: 1 }));
  const legend = lb.el("choices").textContent;
  check("archetype", "choice legend explains stat badges, OR lanes, Story, and Surge/Improv costs", legend.includes("How to read the badges") && legend.includes("Roll 1d20 + Stat vs DC") && legend.includes("OR lanes") && legend.includes("Story = no dice") && legend.includes("Needs Surge") && legend.includes("Spend 1 Surge for automatic success"), legend.slice(0, 240));
  const badges = walk(lb.el("choices")).filter((n) => n.className && String(n.className).includes("dc-badge"));
  check("archetype", "check badges carry a tooltip with the dice formula and OR lanes", badges.length >= 3 && badges.some((n) => n.attrs && /Roll 1d20 \+ .* vs DC/.test(n.attrs.title || "")) && badges.some((n) => n.attrs && /OR lanes/.test(n.attrs.title || "")), JSON.stringify(badges.map((n) => n.attrs && n.attrs.title)));
});

// ---------- Achievements system (persistent store, toast, tab, Trophy Log) ----------
group("achievements", () => {
  // Clean Alley Intercept + Scene 3A + toast on unlock (plain pass, no crit, so the milestone toast leads).
  const b = bootState(mk({ sceneId: "ch1_s2", chapterNum: 1, entered: {} }));
  b.setRandom(() => 0.5);
  clickText(b.el("choices"), "Power-Forward Disruption");
  check("achievements", "no toast before a milestone is reached", !b.el("achToast").classList.contains("show") || !b.el("achToast").textContent.includes("Clean Alley Intercept"));
  continueBeat(b);
  const s = stat(b);
  check("achievements", "reaching Scene 3A unlocks Clean Alley Intercept and Scene 3A clear", s.sceneId === "ch1_s3a" && !!s.achievements.clean_alley_intercept && !!s.achievements.scene_3a_clear, JSON.stringify(Object.keys(s.achievements || {})));
  const toast = b.el("achToast");
  check("achievements", "unlock shows a compact toast banner with the achievement name", toast.classList.contains("show") && toast.textContent.includes("ACHIEVEMENT UNLOCKED") && toast.textContent.includes("Clean Alley Intercept") && toast.attrs["data-achievement"] === "clean_alley_intercept", toast.textContent);
  check("achievements", "trophyLog localStorage key mirrors the unlock", b.trophy() && !!b.trophy().achievements.clean_alley_intercept && TROPHY.includes("trophyLog"));

  // Tier 2 Breakthrough, Tower of Babel Survivor, Darkseid Survivor.
  const t2 = bootState(mk({ sceneId: "ch7_s3a", chapterNum: 7, entered: {} }));
  check("achievements", "entering the Tier 2 scene unlocks Tier 2 Breakthrough", stat(t2).powerTier === 2 && !!stat(t2).achievements.tier2_breakthrough, JSON.stringify({ tier: stat(t2).powerTier, ach: Object.keys(stat(t2).achievements || {}) }));
  const tb = bootState(mk({ sceneId: "ch13_s1", chapterNum: 13, entered: {} }));
  check("achievements", "reaching Chapter 13 unlocks Tower of Babel Survivor", !!stat(tb).achievements.tower_of_babel_survivor);
  const dk = bootState(mk({ sceneId: "ch33_s1", chapterNum: 33, entered: {} }));
  check("achievements", "reaching Chapter 33 unlocks Darkseid Is... Survived", !!stat(dk).achievements.darkseid_survivor);

  // Both 3A and 3B branches across runs via the Trophy Log.
  const r1 = bootState(mk({ sceneId: "ch1_s2", chapterNum: 1, entered: {} }));
  r1.setRandom(() => 0.999);
  clickText(r1.el("choices"), "Power-Forward Disruption");
  continueBeat(r1);
  const carryStore = Object.assign({}, r1.store);
  const r2 = boot({ [SAVE]: JSON.stringify(mk({ sceneId: "ch1_s2", chapterNum: 1, entered: {} })), [TROPHY]: carryStore[TROPHY] });
  r2.setRandom(() => 0);
  clickText(r2.el("choices"), "Stealth / Clean Drop");
  continueBeat(r2);
  const s2 = stat(r2);
  check("achievements", "seeing 3A then 3B unlocks Scene 3B clear and Both Sides of the Story", s2.sceneId === "ch1_s3b" && !!s2.achievements.scene_3b_clear && !!s2.achievements.both_branches && !!s2.achievements.clean_alley_intercept, JSON.stringify(Object.keys(s2.achievements || {})));

  // Endings + Zero-Casualty Run.
  const egClean = bootState(mk({ sceneId: "ch33_s2", chapterNum: 33, lockedRing: "Blue", powerTier: 5, surges: 2, flags: { origin: "relic" } }));
  egClean.setRandom(() => 0.999);
  clickText(egClean.el("choices"), "Choose THE PARAGON");
  const sEg = stat(egClean);
  check("achievements", "choosing THE PARAGON unlocks the Paragon ending and Zero-Casualty Run", !!sEg.achievements.ending_paragon && !!sEg.achievements.zero_casualty_run && !sEg.achievements.ending_threat, JSON.stringify(Object.keys(sEg.achievements || {})));
  continueBeat(egClean);
  check("achievements", "ledger records the ending in the Story Flowchart history", stat(egClean).sceneId === "ch33_s3" && stat(egClean).flowchart.endings["THE PARAGON"] && stat(egClean).flowchart.endings["THE PARAGON"].result === "clean");
  const egCasual = bootState(mk({ sceneId: "ch33_s2", chapterNum: 33, lockedRing: "Blue", powerTier: 5, surges: 2, flags: { origin: "relic", clerk_critical: true } }));
  egCasual.setRandom(() => 0.999);
  clickText(egCasual.el("choices"), "Choose THE THREAT");
  const sCas = stat(egCasual);
  check("achievements", "a run with a casualty unlocks Threat but not Zero-Casualty Run", !!sCas.achievements.ending_threat && !sCas.achievements.zero_casualty_run, JSON.stringify(Object.keys(sCas.achievements || {})));

  // Reload persistence: save + Trophy Log.
  const reload = boot(Object.assign({}, egClean.store));
  const sr = stat(reload);
  check("achievements", "achievements persist across reload from the save", !!sr.achievements.ending_paragon && !!sr.achievements.zero_casualty_run, JSON.stringify(Object.keys(sr.achievements || {})));
  const noSave = boot({ [TROPHY]: Object.assign({}, r2.store)[TROPHY] });
  check("achievements", "Trophy Log restores trophies and flowchart history even without a save", noSave.state() === null && !!noSave.trophy().achievements.clean_alley_intercept && !!noSave.trophy().achievements.scene_3b_clear && noSave.trophy().visited["ch1_s3b"] === true, JSON.stringify(noSave.trophy() && { a: Object.keys(noSave.trophy().achievements || {}), v: Object.keys(noSave.trophy().visited || {}) }));

  // Achievements tab inside the Sheet modal.
  const ab = bootState(mk({ sceneId: "ch1_s3a", chapterNum: 1, entered: {} }));
  ab.el("btnSheet").click();
  ab.el("tabAch").click();
  const achText = ab.el("sheetBody").textContent;
  check("achievements", "Sheet modal has an Achievements tab listing all achievements with locked/unlocked state", achText.includes("Unlocked") && achText.includes("Clean Alley Intercept") && achText.includes("Tower of Babel Survivor") && achText.includes("Zero-Casualty Run") && achText.includes("UNLOCKED") && achText.includes("LOCKED") && achText.includes("Endings") && countClass(ab.el("sheetBody"), "ach-item") === 21 && countClass(ab.el("sheetBody"), "unlocked") >= 1, achText.slice(0, 160));
  check("achievements", "Achievements tab button shows the unlocked count", ab.el("tabAch").textContent.includes("Achievements (") && ab.el("tabAch").textContent.includes("/21)"));

  // Reset keeps unlocked achievements + flowchart history in the separate trophyLog key.
  const preReset = Object.assign({}, stat(ab), { sceneId: "ch1_s3a", entered: { ch1_s3a: true }, flowchart: { visited: { ch1_s2: true, ch1_s3a: true }, choices: [{ sceneId: "ch1_s2", ch: 1, kind: "option", oi: 0, label: "Stealth / Clean Drop", result: "PASS", next: "ch1_s3a" }], endings: {} } });
  const rb = bootState(preReset);
  rb.el("btnReset").click();
  check("achievements", "Reset removes the campaign save but keeps the trophyLog key", rb.store[SAVE] === undefined && rb.trophy() && !!rb.trophy().achievements.clean_alley_intercept && rb.trophy().visited.ch1_s3a === true && rb.el("creationScreen").hidden === false, JSON.stringify(Object.keys(rb.store)));
  const hi = rb.el("inHero"); hi.value = "Tally"; hi.fire("input");
  const ci = rb.el("inCivilian"); ci.value = "Ren Keller"; ci.fire("input");
  rb.el("originList").children[0].click();
  rb.el("archetypeList").children[1].click();
  rb.el("btnStart").click();
  const ns = stat(rb);
  check("achievements", "a new campaign after Reset starts with the kept trophies and flowchart history", ns && ns.created === true && ns.sceneId === "pro_relic_1" && !!ns.achievements.clean_alley_intercept && !!ns.achievements.scene_3a_clear && ns.flowchart.visited.ch1_s3a === true && ns.flowchart.choices.length === 1, JSON.stringify({ scene: ns && ns.sceneId, ach: ns && Object.keys(ns.achievements || {}), flow: ns && Object.keys(ns.flowchart.visited || {}) }));
});

// ---------- Detroit-style Story Flowchart ----------
group("flowchart", () => {
  const WP = fresh.ctx.window.WP_DATA;
  const nodeFor = (root, id) => walk(root).find((n) => n.attrs && n.attrs["data-scene"] === id) || null;
  const hasClass = (n, c) => !!(n && typeof n.className === "string" && n._classes && n._classes().includes(c));
  // Drive Ch 1 Scene 2 -> 3A -> shared Scene 3.
  const b = bootState(mk({ sceneId: "ch1_s2", chapterNum: 1, entered: {} }));
  b.setRandom(() => 0.999);
  clickText(b.el("choices"), "Power-Forward Disruption");
  continueBeat(b);
  clickText(b.el("choices"), "Continue"); // 3A auto-continues to shared Scene 3
  check("flowchart", "driving Ch 1 records visited nodes and the taken choice", stat(b).sceneId === "ch1_s3" && stat(b).flowchart.visited.ch1_s2 === true && stat(b).flowchart.visited.ch1_s3a === true && stat(b).flowchart.visited.ch1_s3 === true && stat(b).flowchart.choices.some((c) => c.sceneId === "ch1_s2" && c.result === "PASS" && c.next === "ch1_s3a"), JSON.stringify(stat(b).flowchart.choices));
  b.el("btnSheet").click();
  b.el("tabFlow").click();
  const root = b.el("sheetBody");
  const ftxt = root.textContent;
  check("flowchart", "Story Flowchart tab opens from the Sheet modal", b.el("sheetTitle").textContent === "Story Flowchart" && ftxt.includes("Story Flowchart") && ftxt.includes("scenes reached") && ftxt.includes("Chapter → Scene → Branch") === false && ftxt.includes("Story Flowchart ·"));
  const n12 = nodeFor(root, "ch1_s2"), n3a = nodeFor(root, "ch1_s3a"), n3b = nodeFor(root, "ch1_s3b"), n3 = nodeFor(root, "ch1_s3");
  check("flowchart", "reached nodes render in full color (visited) and the taken choice is highlighted", !!n12 && !!n3a && !!n3 && n12.className.includes("visited") && n3a.className.includes("visited") && n3.className.includes("visited") && countClass(n12, "taken") === 1 && n12.textContent.includes("Power-Forward Disruption") && n12.textContent.includes("PASS") && n12.textContent.includes("→ Scene 3A"), n12 && n12.textContent.slice(0, 200));
  check("flowchart", "untaken options render dimmed as alternate picks", countClass(n12, "alt") === 2 && n12.textContent.includes("Stealth / Clean Drop") && n12.textContent.includes("Alternate pick"), n12 && n12.textContent.slice(0, 220));
  check("flowchart", "unreached 3B branch is dimmed with its title and an alternate-branch label", !!n3b && n3b.className.includes("locked") && n3b.className.includes("branch") && n3b.textContent.includes("3B") && n3b.textContent.includes("Back-Alley Scramble") && n3b.textContent.includes("Alternate branch — not taken") && n3b.attrs["data-visited"] === "false", n3b && n3b.textContent.slice(0, 160));
  check("flowchart", "shared Scene 3 shows the Counter-Offer branch label", !!n3 && n3.textContent.includes("COUNTER-OFFER · Civilian"));
  check("flowchart", "3A/3B split is rendered for every split chapter (31 chapters = 62 branch nodes)", WP.chapters.filter((c) => c.scenes[c.id + "_s3a"] && c.scenes[c.id + "_s3b"]).length === 31 && countClass(root, "fc-node") >= 150 && walk(root).filter((n) => hasClass(n, "fc-node") && hasClass(n, "branch")).length === 62);
  const ch2Node = walk(root).find((n) => hasClass(n, "fc-ch-title") && n.textContent.startsWith("Chapter 2"));
  check("flowchart", "unreached chapters hide spoiler titles (Undiscovered)", !!ch2Node && ch2Node.textContent.includes("Undiscovered") && !ftxt.includes("Off-Brand Hardware") && !ftxt.includes("Tower of Babel"), ch2Node && ch2Node.textContent);
  check("flowchart", "unreached endings are dimmed and hide spoiler titles (Undiscovered ending)", countClass(root, "fc-ending") === 3 && walk(root).filter((n) => hasClass(n, "fc-ending") && hasClass(n, "locked")).length === 3 && ftxt.includes("Ending A · Undiscovered ending") && ftxt.includes("Ending B · Undiscovered ending") && ftxt.includes("Ending C · Undiscovered ending") && !ftxt.includes("THE PARAGON") && !ftxt.includes("THE WILDCARD") && !ftxt.includes("THE THREAT"), ftxt.slice(0, 120));

  // 3B path: failure branch shows as taken/failed and 3A becomes the alternate.
  const b3 = bootState(mk({ sceneId: "ch1_s2", chapterNum: 1, entered: {} }));
  b3.setRandom(() => 0);
  clickText(b3.el("choices"), "Stealth / Clean Drop");
  continueBeat(b3);
  b3.el("btnSheet").click();
  b3.el("tabFlow").click();
  const r3 = b3.el("sheetBody");
  const m3b = nodeFor(r3, "ch1_s3b"), m3a = nodeFor(r3, "ch1_s3a"), m12 = nodeFor(r3, "ch1_s2");
  check("flowchart", "3B path: 3B becomes visited, 3A becomes a dimmed alternate branch, choice shows FAIL", !!m3b && m3b.className.includes("visited") && !!m3a && m3a.className.includes("locked") && m3a.textContent.includes("Clean Alley Intercept") && m3a.textContent.includes("Alternate branch — not taken") && countClass(m12, "fail") >= 1 && m12.textContent.includes("FAIL") && m12.textContent.includes("→ Scene 3B"), m12 && m12.textContent.slice(0, 200));

  // Ch 23 ring + Ch 33 ending unlock in the flowchart.
  const b33 = bootState(mk({ sceneId: "ch33_s2", chapterNum: 33, lockedRing: "Blue", powerTier: 5, lantern: { Green: 1, Blue: 5 } }));
  b33.setRandom(() => 0.999);
  clickText(b33.el("choices"), "Choose THE PARAGON");
  continueBeat(b33);
  b33.el("btnSheet").click();
  b33.el("tabFlow").click();
  const r33 = b33.el("sheetBody");
  const ft33 = r33.textContent;
  check("flowchart", "chosen ending unlocks in full color while the other two endings stay hidden", walk(r33).filter((n) => hasClass(n, "fc-ending") && hasClass(n, "unlocked")).length === 1 && walk(r33).filter((n) => hasClass(n, "fc-ending") && hasClass(n, "locked")).length === 2 && ft33.includes("Ending A · THE PARAGON") && ft33.includes("Clean landing") && ft33.includes("Ending B · Undiscovered ending") && ft33.includes("Ending C · Undiscovered ending") && !ft33.includes("THE WILDCARD") && !ft33.includes("THE THREAT") && ft33.includes("Final Ledger"), ft33.slice(0, 200));
  const n33s2 = nodeFor(r33, "ch33_s2");
  check("flowchart", "endgame scene shows the taken ending choice in color", !!n33s2 && n33s2.textContent.includes("THE PARAGON") && countClass(n33s2, "taken") === 1 && n33s2.textContent.includes("→ Final Ledger"), n33s2 && n33s2.textContent.slice(0, 200));
});

// ---------- report ----------
console.log("=== WATCHTOWER PROTOCOL — ENGINE RUNTIME CHECK ===");
console.log(out.join("\n"));
console.log(`\nChecks: ${passes} passed, ${failures} failed`);
console.log(failures === 0 ? "RESULT: PASS — engine runtime checks passed." : "RESULT: FAIL");
process.exit(failures === 0 ? 0 : 1);
