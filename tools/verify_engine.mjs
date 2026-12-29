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
  const sandbox = { window, document, localStorage, console, __rand: () => rand() };
  const ctx = vm.createContext(sandbox);
  vm.runInContext("Math.random = function () { return __rand(); };", ctx);
  for (const src of DATA_SRC) vm.runInContext(src, ctx);
  vm.runInContext(APP_SRC, ctx);
  return {
    ctx, store,
    el: (id) => document.getElementById(id),
    state: () => JSON.parse(localStorage.getItem(SAVE) || "null"),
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
    lantern: { Green: 0, Blue: 0, Yellow: 0, Red: 0, Indigo: 0, Orange: 0, Violet: 0 }, log: []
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
    return { b, before, after: stat(b) };
  };
  const a = finishCh1(5);
  check("patch-up", "HP carries inside the chapter and +1 HP at next chapter start", a.before.hp === 5 && a.before.surges === 1 && a.after.sceneId === "ch2_s1" && a.after.hp === 6, JSON.stringify({ before: a.before.hp, after: a.after.hp }));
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
  check("ring", "failed override keeps Blue and closes the panel", f1.lockedRing === "Blue" && f1.ringOverride === false && f1.ringAccepted === true && buttons(b1.el("choices")).length === 2 && b1.el("rollTitle").textContent.includes("OVERRIDE FAILED"), b1.el("rollTitle").textContent);

  // Ruthless tie Yellow/Orange at 4 -> Yellow; crit override -> Green.
  const b2 = bootState(mk({ sceneId: "ch23_s3", chapterNum: 23, lantern: { Green: 0, Blue: 1, Yellow: 4, Red: 0, Indigo: 0, Orange: 4, Violet: 0 }, temperament: { Paragon: 0, Pragmatist: 0, Ruthless: 2 } }));
  check("ring", "Ruthless tie (Yellow/Orange) auto-picks Yellow", stat(b2).lockedRing === "Yellow", stat(b2).lockedRing);
  b2.setRandom(() => 0.999); // d20 = 20 -> crit
  clickText(b2.el("sceneBody"), "Attempt Green Willpower Override");
  const f2 = stat(b2);
  check("ring", "Composure DC 14 override crit locks Green", f2.lockedRing === "Green" && f2.ringOverride === true && f2.ringAccepted === true && b2.el("rollTitle").textContent.includes("WILLPOWER OVERRIDE · SUCCESS"), b2.el("rollTitle").textContent);
  b2.el("btnSheet").click();
  check("ring", "sheet shows the locked override ring", b2.el("sheetBody").textContent.includes("Green — Willpower (Willpower Override)"));

  // Single top counter -> Green, no override button; Accept reveals choices.
  const b3 = bootState(mk({ sceneId: "ch23_s3", chapterNum: 23, lantern: { Green: 2, Blue: 1 } }));
  check("ring", "single highest counter (Green) has no override button", stat(b3).lockedRing === "Green" && !!findButton(b3.el("sceneBody"), "Accept the Green Ring") && !findButton(b3.el("sceneBody"), "Attempt Green Willpower Override"));
  clickText(b3.el("sceneBody"), "Accept the Green Ring");
  check("ring", "accepting the ring reveals the Scene 3 options", stat(b3).ringAccepted === true && stat(b3).lockedRing === "Green" && buttons(b3.el("choices")).length === 2);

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
  check("improv", "generic improv success grants +1 on the next check", gs.improvUsed.ch6_s2 === true && gs.activeMods.some((m) => m.source === "improv" && m.kind === "bonus" && m.scope === "next" && m.stats.join() === "*" && m.delta === 1) && g.el("rollTitle").textContent.includes("IMPROV SUCCESS"), g.el("rollTitle").textContent);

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
  clickText(b.el("choices"), "Choose THE PARAGON");
  const s = stat(b);
  const L = s.ledger;
  check("ledger", "endgame records scene ch33_s3 and ending THE PARAGON", s.sceneId === "ch33_s3" && s.ending === "THE PARAGON" && L && L.ending === "THE PARAGON" && L.rollPassed === true, JSON.stringify({ sceneId: s.sceneId, ending: s.ending }));
  check("ledger", "ledger stores hero, Origin, locked ring, Tier 5, HP and meters", L && L.heroName === "Harness" && L.origin === "Alien Relic" && L.lockedRing === "Blue" && L.powerTier === 5 && L.hp === 9 && L.leagueTrust === 70 && L.nightwingBond === 80);
  check("ledger", "ledger audits 31 casualties, 38 intel leads and 2 secrets", L && L.casualties.length === 31 && L.intel.length === 38 && L.secrets.length === 2 && L.casualties.filter((c) => c.on).length === 1 && L.intel.filter((c) => c.on).length === 1 && L.secrets.filter((c) => c.on).length === 1, JSON.stringify(L && { c: L.casualties.length, i: L.intel.length, s: L.secrets.length }));
  check("ledger", "chosen endgame carries its epilogue blocks", L && Array.isArray(L.epilogue) && L.epilogue.length === 5, L && String(L.epilogue.length));
  const body = b.el("sceneBody").textContent;
  check("ledger", "ledger DOM: ending banner, 71 audit rows, epilogue dialogue", body.includes("ENDING: THE PARAGON") && countClass(b.el("sceneBody"), "audit-row") === 71 && walk(b.el("sceneBody")).filter((n) => typeof n.className === "string" && n._classes && n._classes().includes("ending-banner") && n._classes().includes("paragon")).length === 1 && body.includes("LOST") && body.includes("SECURED") && body.includes("KEPT SECRET"));
  check("ledger", "post-credits appears once, doc template text is not shown", occurrences(body, "Deep beyond the outer rim") === 1 && occurrences(body, "CAMPAIGN COMPLETE — WATCHTOWER PROTOCOL.") === 1 && occurrences(body, "End-State Summary") === 0, JSON.stringify({ deep: occurrences(body, "Deep beyond the outer rim"), complete: occurrences(body, "CAMPAIGN COMPLETE"), template: occurrences(body, "End-State Summary") }));
  check("ledger", "ledger scene has no choices, surge bar or improv", buttons(b.el("choices")).length === 0 && b.el("surgeBar").style.display === "none" && buttons(b.el("improvWrap")).length === 0);

  // Fumble endgame still records the ending, marked as a complication.
  const b2 = seed(() => 0); // d20 = 1 -> fumble
  clickText(b2.el("choices"), "Choose THE WILDCARD");
  const s2 = stat(b2);
  check("ledger", "failed endgame roll records the ending with rollPassed false", s2.sceneId === "ch33_s3" && s2.ledger.ending === "THE WILDCARD" && s2.ledger.rollPassed === false && b2.el("rollTitle").textContent.includes("COMPLICATION"), b2.el("rollTitle").textContent);
});

// ---------- report ----------
console.log("=== WATCHTOWER PROTOCOL — ENGINE RUNTIME CHECK ===");
console.log(out.join("\n"));
console.log(`\nChecks: ${passes} passed, ${failures} failed`);
console.log(failures === 0 ? "RESULT: PASS — engine runtime checks passed." : "RESULT: FAIL");
process.exit(failures === 0 ? 0 : 1);
