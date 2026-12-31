#!/usr/bin/env node
/* Static data/transition check for Watchtower Protocol — 100-Issue Master Bible campaign.
   It checks the generated campaign data and the index.html script list (it does not run app.js):
   issues 1–100, origin prologues -> ch2_s1 -> ... -> ch100_s1 -> ledger, branch links,
   scene targets, option/check sanity, archetype copy, flag reads/writes, counter-offers,
   ring lock, endgames, epilogue endings, tier milestones and the generated flag registry. */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = path.join(ROOT, "data");
const chunkFiles = fs.readdirSync(DATA_DIR).filter((f) => /^ch\d+_\d+\.js$/.test(f)).sort();
const DATA_FILES = ["prologues.js", ...chunkFiles, "flags.js"];
const sandbox = { window: { WP_DATA: { chapters: [], prologues: [] } } };
vm.createContext(sandbox);
for (const f of DATA_FILES) {
  vm.runInContext(fs.readFileSync(path.join(DATA_DIR, f), "utf8"), sandbox, { filename: f });
}
const WP = sandbox.window.WP_DATA;
const FLAGS = sandbox.window.WP_FLAGS || {};
const flat = (list) => (list || []).flatMap((x) => (Array.isArray(x) ? x : [x])).filter(Boolean);
const chapters = flat(WP.chapters).sort((a, b) => a.num - b.num);
const prologues = flat(WP.prologues);

const errors = [];
const warnings = [];
const notes = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);
const note = (m) => notes.push(m);

// index.html must load every data file plus app.js, and every script src must exist on disk.
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const scriptSrcs = [...html.matchAll(/<script\s+src="([^"]+)"\s*><\/script>/g)].map((m) => m[1]);
for (const src of scriptSrcs) if (!fs.existsSync(path.join(ROOT, src))) err(`index.html loads missing script ${src}`);
const htmlDataFiles = scriptSrcs.filter((s) => s.startsWith("data/")).map((s) => s.slice("data/".length));
for (const f of DATA_FILES) if (!htmlDataFiles.includes(f)) err(`index.html does not load data/${f}`);
for (const f of htmlDataFiles) if (!DATA_FILES.includes(f)) err(`index.html loads data/${f}, which is not a campaign data file`);
if (!scriptSrcs.includes("app.js")) err("index.html must load app.js");

const STATS = ["Impact", "Reflex", "Resilience", "Tactics", "Composure", "Clout"];
const POWER_STATS_OK = new Set([...STATS, "POWER"]);
const SCOPES_OK = new Set(["S1", "S2", "S3", "next"]);
const COLORS = ["Green", "Blue", "Yellow", "Red", "Indigo", "Orange", "Violet"];
const TEMPER = ["Paragon", "Pragmatist", "Ruthless"];
const ARCHS = ["Magnetism", "Radiation / Spectrum Control", "Gravity / Telekinesis", "Density Shifting", "Bio-Signal / Neural Static", "Thermal / Heat Siphon", "Elasticity / Kinetic Rubber", "Sonic / Resonance Pulse"];
const STATE_FLAGS = new Set(["origin", "ch5_vault_route", "vol1_finale_route", "ch18_ledger_route", "ch29_vote", "ch44_posture", "ch85_stance", "endgame"]);

// ---------- indexes ----------
const IDX = {};
const CH = {};
for (const ch of chapters) {
  CH[ch.num] = ch;
  if (IDX[ch.id]) err(`duplicate chapter id ${ch.id}`);
  for (const [id, sc] of Object.entries(ch.scenes || {})) {
    if (IDX[id]) err(`duplicate scene id ${id}`);
    IDX[id] = { scene: sc, ch };
    if (sc.id !== id) err(`scene key ${id} != scene.id ${sc.id}`);
    if (!sc.label) err(`scene ${id} has no label`);
  }
}
const PRO = {};
for (const pr of prologues) {
  PRO[pr.origin] = pr;
  for (const [id, sc] of Object.entries(pr.scenes || {})) {
    if (IDX[id]) err(`duplicate scene id ${id}`);
    IDX[id] = { scene: sc, pro: pr };
    if (sc.id !== id) err(`prologue scene key ${id} != scene.id ${sc.id}`);
  }
}
note(`loaded ${DATA_FILES.length} data files: ${chapters.length} chapters/issues 2–100 (${Object.values(IDX).filter((r) => r.ch).length} scenes), ${prologues.length} prologues (${Object.values(IDX).filter((r) => r.pro).length} scenes)`);

// ---------- flag registry collection ----------
const flagWrites = new Map(); // key -> [{kind,ch,where,value}]
const flagReads = new Map(); // key -> [where]
function addWrite(key, kind, ch, where, value) {
  if (!flagWrites.has(key)) flagWrites.set(key, []);
  flagWrites.get(key).push({ kind, ch, where, value });
}
function addRead(key, where) {
  if (!flagReads.has(key)) flagReads.set(key, []);
  flagReads.get(key).push(where);
}

// ---------- fx validation ----------
function checkFx(fx, where, ch, kind, value) {
  if (!fx) return;
  for (const k of Object.keys(fx)) {
    if (!["hp", "trust", "bond", "lantern", "temper", "flags", "secrets", "tier", "bonus", "dc", "hpDelay", "requireSurge", "clearB2"].includes(k)) {
      err(`${where}: unknown fx key "${k}"`);
    }
  }
  for (const k of ["hp", "trust", "bond", "tier"]) {
    if (k in fx && (typeof fx[k] !== "number" || !Number.isFinite(fx[k]))) err(`${where}: fx.${k} is not a number`);
  }
  if (fx.trust && Math.abs(fx.trust) > 30) warn(`${where}: large trust swing ${fx.trust}`);
  if (fx.lantern) for (const [c, v] of Object.entries(fx.lantern)) {
    if (!COLORS.includes(c)) err(`${where}: bad lantern color "${c}"`);
    if (!Number.isFinite(v)) err(`${where}: lantern.${c} not a number`);
  }
  if (fx.temper) for (const [c, v] of Object.entries(fx.temper)) {
    if (!TEMPER.includes(c)) err(`${where}: bad temperament "${c}"`);
    if (!Number.isFinite(v)) err(`${where}: temper.${c} not a number`);
  }
  for (const k of ["bonus", "dc", "hpDelay", "requireSurge"]) {
    if (!fx[k]) continue;
    if (!Array.isArray(fx[k])) { err(`${where}: fx.${k} must be an array`); continue; }
    for (const item of fx[k]) {
      if (!SCOPES_OK.has(item.scope)) err(`${where}: fx.${k} bad scope "${item.scope}"`);
      if (k === "hpDelay") { if (!Number.isFinite(item.delta)) err(`${where}: hpDelay delta`); continue; }
      if (!Array.isArray(item.stats) || !item.stats.length) { err(`${where}: fx.${k} missing stats`); continue; }
      for (const st of item.stats) if (!POWER_STATS_OK.has(st) && st !== "*") err(`${where}: fx.${k} bad stat "${st}"`);
      if (k === "requireSurge") { if (!item.stats.includes("POWER") && !item.stats.includes("Impact")) err(`${where}: requireSurge should lock POWER/Impact`); continue; }
      if (!Number.isFinite(item.delta) || item.delta === 0) err(`${where}: fx.${k} bad delta`);
      if (k === "dc" && item.delta < 0) err(`${where}: fx.dc negative`);
      if (k === "bonus" && Math.abs(item.delta) > 3) warn(`${where}: large bonus ${item.delta}`);
    }
  }
  if (fx.flags) for (const [f, v] of Object.entries(fx.flags)) {
    if (!/^[a-z][a-z0-9_]*$/.test(f)) err(`${where}: bad flag name "${f}"`);
    if (typeof v !== "boolean" && typeof v !== "string") err(`${where}: bad flag value for ${f}`);
    addWrite(f, kind, ch, where, v);
  }
  if (fx.secrets) for (const [f, v] of Object.entries(fx.secrets)) {
    addWrite(`secrets.${f}`, "secret", ch, where, v === true || v ? true : v);
  }
}

function checkWhen(w, where) {
  if (!w || typeof w !== "object") { err(`${where}: missing condition object`); return; }
  const keys = Object.keys(w);
  if (!keys.length) err(`${where}: empty condition`);
  if (w.always) return;
  if (w.origin && !["Alien Relic", "Lab Accident", "Metagene"].includes(w.origin)) err(`${where}: bad origin "${w.origin}"`);
  if (w.flag) addRead(w.flag, where);
  if (w.eq !== undefined && typeof w.eq !== "string") err(`${where}: eq must be a string`);
  if (w.notFlag) addRead(w.notFlag, where);
  if (w.secret) addRead(`secrets.${w.secret}`, where);
  if (w.notSecret) addRead(`secrets.${w.notSecret}`, where);
  if (w.anySecrets) w.anySecrets.forEach((s) => addRead(`secrets.${s}`, where));
  if (w.anyFlags) w.anyFlags.forEach((f) => addRead(f, where));
  if (w.raw) err(`${where}: unresolved condition "${w.raw}"`);
}

function checkOutcome(oc, where, ch, kind) {
  if (!oc || typeof oc !== "object") { err(`${where}: missing${kind ? " " + kind : ""} outcome`); return; }
  if (oc.text !== undefined && typeof oc.text !== "string") err(`${where}: outcome text must be a string`);
  if (/→|sets\s+[a-z]*ch\d|\+\d+\s*%?\s*(Green|Blue|Yellow|Red|Indigo|Orange|Violet)\b|League Trust|Nightwing's Bond/.test(oc.text || "")) {
    err(`${where}: mechanical text leaked into outcome text: "${String(oc.text).slice(0, 80)}"`);
  }
  checkFx(oc.fx, where, ch, kind);
  if (oc.arch) {
    const keys = Object.keys(oc.arch);
    if (keys.length !== 8) err(`${where}: archetype map has ${keys.length} entries`);
    for (const a of ARCHS) {
      if (!oc.arch[a] || !String(oc.arch[a]).trim()) err(`${where}: missing archetype clause for ${a}`);
    }
    for (const a of keys) if (!ARCHS.includes(a)) err(`${where}: unknown archetype "${a}"`);
  }
  for (const c of oc.conds || []) {
    checkWhen(c.when, where + " cond");
    checkFx(c.fx, where + " cond", ch, kind);
    if (!c.text) err(`${where}: cond without text`);
  }
}

// ---------- structure & section mapping ----------
if (prologues.length !== 3) err(`expected 3 prologues, got ${prologues.length}`);
if (chapters.length !== 99) err(`expected 99 numbered chapters (Issues 2–100), got ${chapters.length}`);
for (let n = 0; n < chapters.length; n++) {
  const ch = chapters[n];
  const issue = n + 2;
  if (ch.num !== issue) err(`chapter order: expected Issue ${issue}, got ${ch.num}`);
  if (ch.id !== `ch${issue}`) err(`Issue ${issue}: unexpected id ${ch.id}`);
  if (ch.section !== issue + 4) err(`Issue ${issue}: section ${ch.section} != ${issue + 4}`);
  if (ch.start !== `ch${issue}_s1`) err(`Issue ${issue}: start "${ch.start}" expected "ch${issue}_s1"`);
  if (!ch.scenes[ch.start]) err(`Issue ${issue}: start scene ${ch.start} missing`);
  if (!ch.title) err(`Issue ${issue}: missing title`);
  if (!ch.summary) err(`Issue ${issue}: missing summary`);
  if (ch.next !== (issue === 100 ? "__ledger__" : `ch${issue + 1}_s1`)) err(`Issue ${issue}: next ${ch.next} != expected`);
}
if (new Set(chapters.map((c) => c.title)).size !== chapters.length) err("duplicate issue titles");

// key issue titles/places from the Master Bible
const EXPECT_TITLE = {
  2: "day one at the loft", 3: "first night out", 34: "orbital drift", 49: "ring lock", 50: "the emerald crack",
  59: "breaking the ring", 60: "the quiet after", 84: "lanterns of oa", 85: "the final briefing", 86: "zero hour",
  95: "the final threshold", 99: "the last choice", 100: "the three endgames"
};
for (const [n, key] of Object.entries(EXPECT_TITLE)) {
  const ch = CH[Number(n)];
  if (!ch || !String(ch.title).toLowerCase().includes(key)) err(`Issue ${n}: title "${ch && ch.title}" does not contain "${key}"`);
}

// origin prologues
for (const origin of ["Alien Relic", "Lab Accident", "Metagene"]) {
  const pr = PRO[origin];
  if (!pr) { err(`missing prologue for origin ${origin}`); continue; }
  if (!pr.scenes[pr.start]) err(`prologue ${origin}: start ${pr.start} missing`);
  const ids = Object.keys(pr.scenes);
  if (ids.length !== 3) err(`prologue ${origin}: expected 3 scenes, got ${ids.length}`);
  const s1 = pr.scenes[`${pr.id}_1`], s2 = pr.scenes[`${pr.id}_2`], s3 = pr.scenes[`${pr.id}_3`];
  if (!s1 || !s2 || !s3) { err(`prologue ${origin}: missing numbered scene`); continue; }
  if ((s1.options || []).length !== 2 || !s1.options.every((o) => o.check)) err(`prologue ${origin}: scene 1 must have 2 check options`);
  if (!s1.flaw || Object.keys(s1.flaw.variants).length !== 6) err(`prologue ${origin}: scene 1 must carry a 6-stat Flaw Beat`);
  if ((s2.options || []).length !== 3 || s2.options.some((o) => o.check)) err(`prologue ${origin}: scene 2 must have 3 dialogue options`);
  if ((s3.options || []).length !== 0 || s3.autoNext !== "ch2_s1") err(`prologue ${origin}: scene 3 must auto-advance to ch2_s1`);
  for (const o of s1.options || []) {
    for (const k of ["success", "fail"]) if (o[k] && o[k].next !== `${pr.id}_2`) err(`prologue ${origin}: option "${o.label}" ${k} next ${o[k].next} != ${pr.id}_2`);
  }
  for (const o of s2.options || []) {
    for (const k of ["success", "fail"]) if (o[k] && o[k].next !== `${pr.id}_3`) err(`prologue ${origin}: option "${o.label}" ${k} next ${o[k].next} != ${pr.id}_3`);
  }
  if (!s1.improv || s1.improv.next !== `${pr.id}_2`) err(`prologue ${origin}: scene 1 improv must lead to ${pr.id}_2`);
  for (const sid of ids) {
    for (const b of pr.scenes[sid].blocks || []) if (b.when) checkWhen(b.when, `${sid} block`);
  }
}

// Issue 2 and Issue 3 structural expectations
if (Object.keys(CH[2].scenes).join(",") !== "ch2_s1,ch2_s2,ch2_s3") err(`Issue 2 scenes unexpected: ${Object.keys(CH[2].scenes)}`);
for (let n = 3; n <= 11; n++) {
  const ch = CH[n];
  const keys = Object.keys(ch.scenes).sort().join(",");
  if (keys !== `ch${n}_s1,ch${n}_s2,ch${n}_s2a,ch${n}_s2b,ch${n}_s3`) err(`Issue ${n}: branch scenes unexpected: ${keys}`);
  if (ch.scenes[`ch${n}_s2a`].autoNext !== `ch${n}_s2` || ch.scenes[`ch${n}_s2b`].autoNext !== `ch${n}_s2`) err(`Issue ${n}: Scene 2A/2B must auto-continue to shared Scene 2 (got ${ch.scenes[`ch${n}_s2a`].autoNext} / ${ch.scenes[`ch${n}_s2b`].autoNext})`);
  if (!ch.scenes[`ch${n}_s2`].isShared2) err(`Issue ${n}: ch${n}_s2 must be flagged isShared2`);
  if (!ch.scenes[`ch${n}_s2`].counterOffer) err(`Issue ${n}: shared Scene 2 missing its Counter-Offer`);
  const s1 = ch.scenes[`ch${n}_s1`];
  const s1opts = s1.options.filter((o) => o.check);
  if (!s1opts.length || !s1opts.every((o) => o.success.next === `ch${n}_s2a` && o.fail && o.fail.next === `ch${n}_s2b`)) err(`Issue ${n}: every Scene 1 check must branch on success to 2A and on fail to 2B`);
  for (const k of ["a", "b"]) {
    const blk = ch.scenes[`ch${n}_s2${k}`].blocks.find((b) => b.when && b.when.always && b.fx);
    if (!blk) err(`Issue ${n}: Scene 2${k.toUpperCase()} missing Bonus/Penalty block`);
    else if (k === "a" && !blk.fx.bonus) err(`Issue ${n}: Scene 2A missing opening bonus`);
    else if (k === "b" && !(blk.penalty && blk.fx.dc)) err(`Issue ${n}: Scene 2B missing opening penalty`);
  }
  const imp = ch.scenes[`ch${n}_s2`].improv;
  if (!imp || !imp.fx || !imp.fx.clearB2) err(`Issue ${n}: shared Scene 2 Table-Talk must clear the Scene 2B penalty`);
}
for (let n = 12; n <= 98; n++) {
  const ch = CH[n];
  const keys = Object.keys(ch.scenes).sort().join(",");
  if (keys !== `ch${n}_s1,ch${n}_s2,ch${n}_s3`) err(`Issue ${n}: expected 3 scenes (s1,s2,s3), got ${keys}`);
}

// milestones & special scenes
const expect = (cond, msg) => { if (!cond) err(msg); };
expect(Object.keys(CH[12].scenes.ch12_s1.onEnter || {}).join() === "tier" && CH[12].scenes.ch12_s1.onEnter.tier === 2, "Issue 12 Scene 1 must grant Tier 2");
expect(CH[26].scenes.ch26_s1.onEnter && CH[26].scenes.ch26_s1.onEnter.tier === 3, "Issue 26 Scene 1 must grant Tier 3");
expect(CH[51].scenes.ch51_s1.onEnter && CH[51].scenes.ch51_s1.onEnter.tier === 4, "Issue 51 Scene 1 must grant Tier 4");
expect(CH[66].scenes.ch66_s1.onEnter && CH[66].scenes.ch66_s1.onEnter.tier === 5, "Issue 66 Scene 1 must grant Tier 5");
const ringSc = CH[49].scenes.ch49_s2;
expect(!!(ringSc && ringSc.ring), "Issue 49 Scene 2 must host the Ring Selection");
if (ringSc && ringSc.ring) {
  expect(!!ringSc.ring.override && ringSc.ring.overrideDc === 14, "Issue 49 ring must define override text and DC 14");
  expect(Array.isArray(ringSc.ring.intro) && ringSc.ring.intro.length >= 1, "Issue 49 ring missing intro lines");
  for (const c of COLORS) if (!ringSc.ring.lines || !ringSc.ring.lines[c]) err(`Issue 49 ring missing line for ${c}`);
  expect((ringSc.options || []).length === 2, "Issue 49 Scene 2 must expose the two runways options");
  expect(ringSc.counterOffer && ringSc.counterOffer.kind === "Runway", "Issue 49 Scene 2 must carry the Runway Counter-Offer");
  expect(Object.keys(CH[49].scenes).join(",") === "ch49_s1,ch49_s2,ch49_s3", "Issue 49 scenes unexpected");
  expect(!("ring" in CH[49]), "ring data must live only on ch49_s2, not on the chapter");
}
expect(CH[86].scenes.ch86_s3.blocks.some((b) => /The Black Tide/i.test(b.title || b.text || "")) || /Black Tide/i.test(CH[86].scenes.ch86_s3.title || ""), "Issue 86 Scene 3 must be The Black Tide");
expect(CH[51].scenes.ch51_s1.blocks.length > 0 && CH[51].scenes.ch51_s3.blocks.length > 0, "Issue 51 must have complete Scene 1 and Scene 3");
expect((CH[60].scenes.ch60_s1.options || []).length >= 2 && !!CH[60].scenes.ch60_s1.improv, "Issue 60 Scene 1 options missing (issue body mixed up)");
expect(CH[65].scenes.ch65_s1.options.length >= 3, "Issue 65 Scene 1 options missing (issue body mixed up)");
expect(CH[95].scenes.ch95_s1.options.length >= 3, "Issue 95 Scene 1 options missing (issue body mixed up)");

// endgame structure (Issue 99 + Issue 100)
const endgameSc = CH[99].scenes.ch99_s1;
expect(!!(endgameSc && Array.isArray(endgameSc.endgames) && endgameSc.endgames.length === 3), "Issue 99 Scene 1 must hold the three endgames");
if (endgameSc && endgameSc.endgames) {
  expect((endgameSc.options || []).length === 0, "Issue 99 Scene 1 must not also carry a normal option list");
  expect(!!endgameSc.improv, "Issue 99 Scene 1 must keep Table-Talk / Improv");
  const want = [["A", "THE PARAGON", "paragon"], ["B", "THE WILDCARD", "wildcard"], ["C", "THE THREAT", "threat"]];
  endgameSc.endgames.forEach((e, i) => {
    if (e.letter !== want[i][0] || e.ending !== want[i][1]) err(`endgame ${i}: expected Ending ${want[i][0]} ${want[i][1]}, got ${e.letter} ${e.ending}`);
    if (!/^Endgame [ABC] — THE (PARAGON|WILDCARD|THREAT) · /.test(e.label || "")) err(`endgame ${e.ending}: label malformed "${e.label}"`);
    if (!e.check || !e.check.stats || !e.check.stats.length || e.check.dc !== 13) err(`endgame ${e.ending}: expected a DC 13 OR-lane check`);
    if (!e.desc || /→|Sets endgame/.test(e.desc)) err(`endgame ${e.ending}: bad desc`);
    if (!e.requirement || !/^Needs /.test(e.requirement)) err(`endgame ${e.ending}: missing Requirement line`);
    if (!e.success || !e.success.fx || !e.success.fx.lantern) err(`endgame ${e.ending}: missing success fx`);
    if (!/^ch99_s2$/.test(e.success.next || "")) err(`endgame ${e.ending}: must lead to ch99_s2`);
    if (!Array.isArray(e.outcomeBlocks) || e.outcomeBlocks.length < 3) err(`endgame ${e.ending}: missing epilogue outcomeBlocks`);
    else {
      const last = e.outcomeBlocks[e.outcomeBlocks.length - 1];
      if (!last || last.kind !== "epilogue" || !/Closing Caption:/.test(last.text || "") || !/FIN\./.test(last.text || "")) err(`endgame ${e.ending}: epilogue must end with a Closing Caption … FIN. block`);
      if (!e.outcomeBlocks.some((b) => b.t === "say")) err(`endgame ${e.ending}: epilogue must include dialogue`);
    }
  });
  expect(CH[99].scenes.ch99_s2.autoNext === "__next__", "Issue 99 Scene 2 must auto-advance to Issue 100");
  expect(Object.keys(CH[99].scenes).join(",") === "ch99_s1,ch99_s2", "Issue 99 scenes unexpected");
}
const heroTokenCount = (JSON.stringify([...chapters, ...prologues]).match(/\{hero\}/g) || []).length;
expect(heroTokenCount >= 20, `campaign data should use the {hero} dialogue token (found ${heroTokenCount})`);
const ledgerSc = CH[100].scenes.ch100_s1;
expect(!!(ledgerSc && ledgerSc.ledger === true), "Issue 100 Scene 1 must be marked as the ledger scene");
expect(Object.keys(CH[100].scenes).join(",") === "ch100_s1", "Issue 100 scenes unexpected");
expect(CH[100].next === "__ledger__", "Issue 100 must link to __ledger__");
expect(CH[100].title.toLowerCase().includes("three endgames"), "Issue 100 title should be the Three Endgames epilogue");

// ---------- next-pointer / option validation ----------
// ctx = { ch } or { pro, isLast }
function checkTarget(target, where, ctx) {
  if (typeof target !== "string" || !target) { err(`missing next target @ ${where}`); return; }
  if (target === "__next__") {
    if (!ctx || !ctx.ch) err(`__next__ outside a chapter @ ${where}`);
    else if (!ctx.ch.next) err(`__next__ but chapter has no next @ ${where}`);
    return;
  }
  if (target === "__ledger__") {
    if (!ctx || !ctx.ch || ctx.ch.next !== "__ledger__") err(`__ledger__ from a chapter that is not last @ ${where}`);
    return;
  }
  const t = IDX[target];
  if (!t) { err(`target ${target} does not exist @ ${where}`); return; }
  if (ctx && ctx.ch) {
    if (t.ch) {
      if (t.ch.num !== ctx.ch.num && t.ch.num !== ctx.ch.num + 1) err(`non-sequential jump Issue ${ctx.ch.num} -> Issue ${t.ch.num} (${target}) @ ${where}`);
    } else if (t.pro) err(`chapter scene links back into a prologue (${target}) @ ${where}`);
  } else if (ctx && ctx.pro) {
    if (t.pro) {
      if (t.pro !== ctx.pro) err(`prologue links into another prologue (${target}) @ ${where}`);
    } else if (t.ch) {
      if (!(t.ch.num === 2 && target === "ch2_s1")) err(`prologue links into a chapter scene other than ch2_s1 (${target}) @ ${where}`);
      else if (!ctx.isLast) err(`only the last prologue scene may link to ch2_s1 @ ${where}`);
    }
  } else err(`target check without context @ ${where}`);
}

let totalOptions = 0, checkOptions = 0, checkNoFail = 0, totalImprov = 0, totalOffers = 0, totalFlaws = 0, archOptions = 0, powerNoCopy = 0;

function checkFlaw(flaw, id, chnum) {
  totalFlaws++;
  if (!flaw.intro || !String(flaw.intro).trim()) err(`${id}: Flaw Beat missing intro`);
  const keys = Object.keys(flaw.variants || {});
  if (keys.length !== 6) err(`${id}: Flaw Beat has ${keys.length} stat variants (expected 6)`);
  for (const st of STATS) {
    const v = flaw.variants && flaw.variants[st];
    if (!v) { err(`${id}: Flaw Beat missing ${st} variant`); continue; }
    if (!v.text) err(`${id}: Flaw Beat ${st} missing text`);
    if (!v.cost) err(`${id}: Flaw Beat ${st} missing cost text`);
    if (!v.fx || !Object.keys(v.fx).length) err(`${id}: Flaw Beat ${st} has no parsed effect`);
    checkFx(v.fx, `${id} flaw ${st}`, chnum, "intel");
    const hasEffect = !!(v.fx.bonus || v.fx.dc || v.fx.hpDelay || v.fx.requireSurge);
    if (!hasEffect) err(`${id}: Flaw Beat ${st} cost "${v.cost}" parsed to no effect (${JSON.stringify(v.fx)})`);
  }
}

function checkImprov(imp, id, chnum, ctx) {
  if (!imp.check || !imp.check.stats || !(imp.check.dc >= 8 && imp.check.dc <= 16)) err(`${id}: improv check malformed`);
  else for (const st of imp.check.stats) if (!POWER_STATS_OK.has(st)) err(`${id}: improv bad stat ${st}`);
  if (!imp.desc || !imp.desc.trim()) err(`${id}: improv missing desc`);
  if (/→|\(Removes|\(Grants|\+\d+\s*%?\s*(Green|Blue|League Trust|Nightwing)/i.test(imp.desc || "")) err(`${id}: improv desc has mechanical text: "${imp.desc.slice(0, 70)}"`);
  if (imp.surgeCost !== 1) err(`${id}: improv surgeCost should be 1`);
  checkFx(imp.fx, `${id} improv`, chnum, "intel");
  if (!Object.keys(imp.fx || {}).length) err(`${id}: improv has no fx`);
  checkTarget(imp.next, id + " improv", ctx);
}

function checkOption(o, id, ctx) {
  const chnum = ctx.ch ? ctx.ch.num : 1;
  totalOptions++;
  if (!o.label || !o.label.trim()) err(`${id}: option missing label`);
  if (o.label !== o.label.trim()) err(`${id}: option label has stray whitespace`);
  if (/→|\(Success:|\(Fail:|Counter-Offer|sets ch|unlocks/i.test(o.desc || "")) err(`${id} #${o.n} "${o.label}": mechanical text in desc "${(o.desc || "").slice(0, 80)}"`);
  if (o.check) {
    checkOptions++;
    if (!Array.isArray(o.check.stats) || !o.check.stats.length) err(`${id} #${o.n} "${o.label}": check has no stats`);
    else for (const st of o.check.stats) if (!POWER_STATS_OK.has(st)) err(`${id} #${o.n}: bad check stat "${st}"`);
    if (!(o.check.dc >= 8 && o.check.dc <= 18)) err(`${id} #${o.n}: DC ${o.check.dc} out of range`);
    if (!o.fail) checkNoFail++;
  } else if (o.fail) {
    err(`${id} #${o.n} "${o.label}": story option (no check) must not carry a fail outcome`);
  }
  checkOutcome(o.success, `${id} #${o.n} "${o.label}" success`, chnum, "intel");
  if (o.check && o.fail) checkOutcome(o.fail, `${id} #${o.n} "${o.label}" fail`, chnum, "intel");
  if (o.success) checkTarget(o.success.next, `${id} #${o.n} "${o.label}" success`, ctx);
  if (o.fail) checkTarget(o.fail.next, `${id} #${o.n} "${o.label}" fail`, ctx);
  // archetype copy: every Archetype-labelled option (or one that ships copy) must ship all 8 clauses
  const wantsArch = /archetype/i.test(o.label || "") || !!(o.success && o.success.arch);
  if (wantsArch) {
    archOptions++;
    if (!o.success || !o.success.arch) err(`${id} #${o.n} "${o.label}": archetype option has no per-archetype copy`);
    else {
      for (const a of ARCHS) if (!o.success.arch[a] || !String(o.success.arch[a]).trim()) err(`${id} #${o.n} "${o.label}": missing arch clause for ${a}`);
      if (/archetype/i.test(o.label || "") && Array.isArray(o.check.stats) && !o.check.stats.includes("POWER")) err(`${id} #${o.n} "${o.label}": Archetype option check lacks POWER lane`);
    }
  } else if (o.check && o.check.stats.includes("POWER")) {
    powerNoCopy++;
  }
  for (const c of (o.success && o.success.conds) || []) {
    if (/→|\(Success:/.test(c.text || "")) err(`${id} #${o.n}: cond text has mechanical text`);
  }
}

for (const pr of prologues) {
  const ids = Object.keys(pr.scenes);
  for (const [id, sc] of Object.entries(pr.scenes)) {
    const pctx = { pro: pr, isLast: id === ids[ids.length - 1] };
    for (const b of sc.blocks || []) { if (b.when) checkWhen(b.when, `${id} block`); checkFx(b.fx, `${id} block`, 1, "intel"); if (!b.text) err(`${id}: empty block text`); if (b.t === "say" && (!b.name || !b.text || !b.code)) err(`${id}: malformed say block`); }
    if (sc.flaw) checkFlaw(sc.flaw, id, 1);
    for (const o of sc.options || []) checkOption(o, id, pctx);
    if (sc.improv) { totalImprov++; checkImprov(sc.improv, id, 1, pctx); }
    if (sc.autoNext) checkTarget(sc.autoNext, id + " autoNext", pctx);
  }
}
for (const ch of chapters) {
  for (const [id, sc] of Object.entries(ch.scenes)) {
    const cctx = { ch };
    for (const b of sc.blocks || []) { if (b.when) checkWhen(b.when, `${id} block`); checkFx(b.fx, `${id} block`, ch.num, "intel"); if (!b.text) err(`${id}: empty block text`); if (b.t === "say" && (!b.name || !b.text || !b.code)) err(`${id}: malformed say block`); }
    if (sc.flaw) checkFlaw(sc.flaw, id, ch.num);
    for (const o of sc.options || []) checkOption(o, id, cctx);
    for (const e of sc.endgames || []) {
      checkOutcome(e.success, `${id} endgame ${e.ending}`, ch.num, "intel");
      checkTarget(e.success.next, `${id} endgame ${e.ending}`, cctx);
    }
    if (sc.improv) { totalImprov++; checkImprov(sc.improv, id, ch.num, cctx); }
    if (sc.autoNext) checkTarget(sc.autoNext, id + " autoNext", cctx);
    const hasOpts = (sc.options || []).length > 0 || (sc.endgames || []).length > 0;
    if (!hasOpts && !sc.autoNext && !sc.ledger) err(`${id}: dead-end scene (no options and no autoNext)`);
    if (hasOpts && sc.autoNext) err(`${id}: has both options and autoNext`);
    if (sc.ledger && hasOpts) err(`${id}: ledger scene must not have options`);
    if (sc.ring) {
      if (!sc.options || !sc.options.length) err(`${id}: ring scene has no options to unlock after accepting`);
    }
  }
  if (ch.num >= 2 && !ch.scenes[`ch${ch.num}_s1`]) err(`Issue ${ch.num}: Scene 1 missing`);
}
// counter-offers sanity
for (const ch of chapters) {
  for (const [id, sc] of Object.entries(ch.scenes)) {
    const co = sc.counterOffer;
    if (!co) continue;
    totalOffers++;
    if (!co.kind) err(`${id}: counterOffer missing kind`);
    for (const k of ["save", "stand"]) {
      const oc = co[k];
      if (!oc) { err(`${id}: counterOffer missing ${k}`); continue; }
      if (!oc.text || !oc.text.trim()) err(`${id}: counterOffer ${k} missing text`);
      if (/\(sets|= true|= "|, triggers|unlocks/i.test(oc.text || "")) err(`${id}: counterOffer ${k} text has leaked mechanics: "${oc.text.slice(0, 80)}"`);
      if (!oc.fx || !Object.keys(oc.fx).length) {
        if (k === "stand") err(`${id}: counterOffer stand has no fx (no consequence)`);
      }
      checkFx(oc.fx, `${id} counterOffer ${k}`, ch.num, k === "stand" ? "casualty" : "intel");
    }
    if (co.save && co.save.surgeCost !== 1) err(`${id}: counterOffer save surgeCost must be 1`);
    if (co.stand && !(co.stand.fx && co.stand.fx.flags)) err(`${id}: counterOffer stand must write a casualty flag`);
    if (co.stand && co.stand.fx && co.stand.fx.flags) {
      for (const [f, v] of Object.entries(co.stand.fx.flags)) {
        if (v !== true) err(`${id}: counterOffer stand flag ${f} must be boolean true on a new consequence`);
      }
    }
    const triggers = (sc.options || []).filter((o) => o.fail && o.fail.offer).length;
    if (!triggers) err(`${id}: counterOffer exists but no failed check triggers it`);
  }
}
for (const pr of prologues) for (const [id, sc] of Object.entries(pr.scenes)) {
  const co = sc.counterOffer;
  if (!co) continue;
  totalOffers++;
  if (!co.kind || !co.save || !co.stand || !co.stand.fx || !co.stand.fx.flags) err(`${id}: prologue counterOffer incomplete`);
  checkFx(co.save.fx, `${id} counterOffer save`, 1, "intel");
  checkFx(co.stand.fx, `${id} counterOffer stand`, 1, "casualty");
}

// ---------- flag registry checks ----------
const metaKeys = Object.keys(FLAGS);
for (const [key, m] of Object.entries(FLAGS)) {
  if (!m || typeof m !== "object") { err(`FLAG_META ${key}: not an object`); continue; }
  if (!["casualty", "intel", "secret"].includes(m.kind)) err(`FLAG_META ${key}: bad kind ${m.kind}`);
  if (!(Number.isInteger(m.ch) && m.ch >= 1 && m.ch <= 100)) err(`FLAG_META ${key}: bad ch ${m.ch}`);
  if (!m.label || !String(m.label).trim()) err(`FLAG_META ${key}: missing label`);
  if (m.kind === "secret" && !key.startsWith("secrets.")) err(`FLAG_META ${key}: secret key must start with secrets.`);
  const writes = flagWrites.get(key);
  if (!writes || !writes.length) err(`FLAG_META ${key}: never written by any fx`);
  else {
    const firstCh = writes[0].ch;
    if (m.ch !== firstCh) warn(`FLAG_META ${key}: ch ${m.ch} != first write Issue ${firstCh}`);
  }
}
for (const [key, writes] of flagWrites) {
  if (STATE_FLAGS.has(key)) {
    if (key in FLAGS) err(`FLAG_META must not list branch/state flag ${key}`);
    continue;
  }
  const m = FLAGS[key];
  if (!m) { err(`flag ${key} is written but missing from FLAG_META`); continue; }
  for (const w of writes) {
    if (w.kind === "casualty" && m.kind !== "casualty") err(`flag ${key}: written by a counter-offer stand but FLAG_META kind is ${m.kind}`);
    if (w.kind === "intel" && m.kind === "casualty") err(`flag ${key}: written as a positive outcome but FLAG_META kind is casualty`);
  }
}
const casualtyCount = metaKeys.filter((k) => FLAGS[k].kind === "casualty").length;
const intelCount = metaKeys.filter((k) => FLAGS[k].kind === "intel").length;
const secretCount = metaKeys.filter((k) => FLAGS[k].kind === "secret").length;
if (!FLAGS["secrets.ch3_hid_flicker"] || FLAGS["secrets.ch3_hid_flicker"].kind !== "secret") err("FLAG_META must include secrets.ch3_hid_flicker as a secret");
if (casualtyCount < 40) err(`expected many casualty rows (one per Counter-Offer stand), got ${casualtyCount}`);
if (intelCount < 60) err(`expected many intel rows (one per secured flag), got ${intelCount}`);
for (const f of ["clerk_critical", "ch4_blockbuster_alerted", "ch7_substation_lost", "ch8_narrows_gassed", "ch49_yellow_tagged", "ch86_plaza_lost", "ch95_sanctum_rough", "ch98_echo_left"]) {
  if (!FLAGS[f] || FLAGS[f].kind !== "casualty") err(`expected casualty flag ${f} in FLAG_META`);
}
for (const f of ["ch2_drill_clean", "ch34_splinter_safe", "ch49_ring_locked", "ch85_dick_bonded"]) {
  if (!FLAGS[f] || FLAGS[f].kind !== "intel") err(`expected intel flag ${f} in FLAG_META`);
}
for (const [key, reads] of flagReads) {
  if (!flagWrites.has(key)) err(`condition reads flag ${key} that no fx ever writes (@ ${reads[0]})`);
}
// eq conditions must match a value the flag is actually set to
const eqChecks = [["ch5_vault_route", ["full", "quarantine", "redacted"]], ["ch18_ledger_route", ["batman", "gordon"]], ["ch85_stance", ["paragon", "wildcard", "threat"]], ["ch29_vote", ["suspend", "keep"]], ["ch44_posture", ["surgical", "relief"]], ["endgame", ["paragon", "wildcard", "threat"]]];
for (const [flag, wanted] of eqChecks) {
  const writes = (flagWrites.get(flag) || []).map((w) => w.value);
  for (const w of wanted) if (!writes.includes(w)) warn(`branch flag ${flag}: value "${w}" not written by any fx (writes: ${writes.join(",")})`);
}
if (!(flagWrites.get("ch85_stance") || []).some((w) => w.value === "paragon" && w.ch === 85)) err("Issue 85 must set ch85_stance = \"paragon\"/\"wildcard\"/\"threat\"");
const originWrites = [...new Set((flagWrites.get("origin") || []).map((w) => w.value))].sort();
if (JSON.stringify(originWrites) !== JSON.stringify(["lab", "metagene", "relic"])) err(`prologues must set origin = relic/lab/metagene (got ${originWrites.join(",")})`);
for (const flag of ["ch5_vault_route", "ch18_ledger_route", "ch29_vote", "ch44_posture", "ch85_stance", "vol1_finale_route"]) {
  const chs = [...new Set((flagWrites.get(flag) || []).map((w) => w.ch))];
  if (!chs.length) err(`branch flag ${flag} is never written`);
}

// issue 3 secret & reported-clean / issue 7-8 clean conditions
const secretWrites = flagWrites.get("secrets.ch3_hid_flicker") || [];
if (!secretWrites.some((w) => w.ch === 3)) err("Issue 3 must be able to set secrets.ch3_hid_flicker");
if (!(flagReads.get("secrets.ch3_hid_flicker") || []).length) err("secrets.ch3_hid_flicker must be read by a carryover condition");
if (!(flagReads.get("ch7_substation_lost") || []).length) err("condition 'Issue 7 Scene 2 Clean' (not ch7_substation_lost) missing");
if (!(flagReads.get("ch8_narrows_gassed") || []).length) err("condition 'Issue 8 Scene 2 Clean' (not ch8_narrows_gassed) missing");
if (!(flagReads.get("ch5_vault_route") || []).length) err("ch5_vault_route value conditions missing");

// ---------- summary stats / notes ----------
note(`issues: ${chapters.length} (2–100) + Issue 1 prologues; scenes: ${Object.keys(IDX).length}`);
note(`options: ${totalOptions} (${checkOptions} checks, ${checkNoFail} dialogue/talk checks use mixed-result handling, ${archOptions} Archetype options with 8 clauses each, ${powerNoCopy} POWER-lane checks without bespoke clauses)`);
if (endgameSc && endgameSc.endgames) note(`endgame epilogue blocks per ending: ${endgameSc.endgames.map((e) => e.outcomeBlocks.length).join(" / ")}`);
note(`improv slots: ${totalImprov}; Flaw Beats: ${totalFlaws}; Counter-Offers: ${totalOffers}; endgames: ${(endgameSc && endgameSc.endgames || []).length}`);
note(`FLAG_META: ${metaKeys.length} entries (${casualtyCount} casualty, ${intelCount} intel, ${secretCount} secret)`);
note(`chunks: ${chunkFiles.join(", ")}`);

// ---------- report ----------
console.log("=== WATCHTOWER PROTOCOL — CAMPAIGN DATA CHECK (100-Issue Master Bible) ===");
for (const n of notes) console.log("  NOTE  " + n);
if (warnings.length) { console.log(`\nWarnings (${warnings.length}):`); warnings.slice(0, 40).forEach((w) => console.log("  WARN  " + w)); }
if (errors.length) {
  console.log(`\nErrors (${errors.length}):`);
  errors.slice(0, 60).forEach((e) => console.log("  FAIL  " + e));
  if (errors.length > 60) console.log(`  ... and ${errors.length - 60} more`);
  console.log("\nRESULT: FAIL — campaign data checks failed.");
  process.exit(1);
}
console.log("\nRESULT: PASS — campaign data checks passed.");
