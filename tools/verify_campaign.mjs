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
const ORIGIN_NAMES = ["Alien Relic", "Lab Accident", "Metagene"];
const POWER_STATS_OK = new Set([...STATS, "POWER"]);
const SCOPES_OK = new Set(["S1", "S2", "S3", "S4", "S5", "next"]);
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
  if (w.ring !== undefined && !COLORS.includes(w.ring)) err(`${where}: bad ring "${w.ring}"`);
  if (w.bondMin !== undefined && (!Number.isFinite(w.bondMin) || w.bondMin < 0 || w.bondMin > 100)) err(`${where}: bad bondMin ${w.bondMin}`);
  if (w.bondMax !== undefined && (!Number.isFinite(w.bondMax) || w.bondMax < 0 || w.bondMax > 100)) err(`${where}: bad bondMax ${w.bondMax}`);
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
    for (const k of ["success", "fail", "mixed"]) if (o[k] && o[k].next !== `${pr.id}_2`) err(`prologue ${origin}: option "${o.label}" ${k} next ${o[k].next} != ${pr.id}_2`);
  }
  for (const o of s2.options || []) {
    for (const k of ["success", "fail", "mixed"]) if (o[k] && o[k].next !== `${pr.id}_3`) err(`prologue ${origin}: option "${o.label}" ${k} next ${o[k].next} != ${pr.id}_3`);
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

// ---------- post-Issue-11 entry routes ----------
const routeTargets = new Map();
let totalEntryRoutes = 0;
let routeHeroCovered = 0;
for (const ch of chapters) {
  const routes = ch.entryRoutes || [];
  if (!routes.length) continue;
  if (ch.num <= 11) err(`Issue ${ch.num}: entry routes are only for post-Issue-11 branching`);
  const targetSet = new Set();
  for (let ri = 0; ri < routes.length; ri++) {
    const r = routes[ri];
    const where = `${ch.id} entry route ${ri + 1}`;
    if (!r || typeof r !== "object") { err(`${where}: malformed route`); continue; }
    if (!r.when) err(`${where}: missing condition`);
    else checkWhen(r.when, where);
    if (!r.scene) { err(`${where}: missing target scene`); continue; }
    if (r.scene === ch.start) err(`${where}: route must not enter base Scene 1 (${r.scene})`);
    const sc = ch.scenes[r.scene];
    if (!sc) { err(`${where}: target ${r.scene} does not exist in Issue ${ch.num}`); continue; }
    if (!sc.entryVariant) err(`${where}: target ${r.scene} must be marked entryVariant`);
    if (!(sc.options || []).some((o) => o.check)) err(`${where}: target ${r.scene} must be playable with a check option`);
    if (!sc.improv) err(`${where}: target ${r.scene} must include a Table-Talk / Improv slot`);
    if (!sc.flaw || Object.keys(sc.flaw.variants || {}).length !== 6) err(`${where}: target ${r.scene} must carry a 6-stat Flaw Beat`);
    const heroLine = (sc.blocks || []).some((b) => b.t === "say" && b.who === "hero");
    const nameLine = (sc.blocks || []).some((b) => b.t === "say" && b.who !== "hero" && (b.text || "").includes("{hero}"));
    if (!heroLine) err(`${where}: route scene ${r.scene} must include a hero spoken line`);
    if (!nameLine) err(`${where}: route scene ${r.scene} must include an NPC name-address line`);
    if (heroLine && nameLine) routeHeroCovered++;
    if (targetSet.has(r.scene)) err(`${where}: duplicate target ${r.scene}`);
    targetSet.add(r.scene);
    totalEntryRoutes++;
  }
  routeTargets.set(ch.num, targetSet);
}

const sceneCounts = {};
let playableEndIssues = 0;
for (let n = 12; n <= 98; n++) {
  const ch = CH[n];
  const allKeys = Object.keys(ch.scenes).sort();
  const baseRe = new RegExp(`^ch${n}_s\\d+$`);
  const keys = allKeys.filter((k) => baseRe.test(k));
  const extraKeys = allKeys.filter((k) => !baseRe.test(k));
  const routed = routeTargets.get(n) || new Set();
  for (const k of extraKeys) if (!routed.has(k)) err(`Issue ${n}: variant scene ${k} is not an entry-route target`);
  for (const k of routed) if (!extraKeys.includes(k)) err(`Issue ${n}: route target ${k} is not an alternate scene`);
  const count = keys.length;
  if (count < 2) err(`Issue ${n}: expected at least 2 scenes, got ${keys.join(",")}`);
  const want = Array.from({ length: count }, (_, i) => `ch${n}_s${i + 1}`).sort();
  if (keys.join(",") !== want.join(",")) err(`Issue ${n}: scene sequence should be contiguous s1..s${count}, got ${keys.join(",")}`);
  const lastKey = `ch${n}_s${count}`;
  const last = ch.scenes[lastKey];
  const lastChecks = (last.options || []).filter((o) => o.check);
  if (lastChecks.length < 2) err(`Issue ${n}: final scene ${lastKey} must offer at least 2 playable check options, got ${lastChecks.length}`);
  if (count === 2) {
    const storyBlocks = (last.blocks || []).filter((b) => b.t === "text" || b.t === "say").length;
    if (storyBlocks < 4) err(`Issue ${n}: two-scene issue final scene ${lastKey} needs at least 4 story blocks, got ${storyBlocks}`);
    if (lastChecks.length < 3) err(`Issue ${n}: two-scene issue final scene ${lastKey} needs at least 3 check options, got ${lastChecks.length}`);
  }
  if (last.autoNext) err(`Issue ${n}: final scene ${lastKey} must not auto-advance; it should end on a playable choice`);
  if (lastChecks.length >= 2 && !last.autoNext) playableEndIssues++;
  for (const o of last.options || []) {
    for (const k of ["success", "fail", "mixed"]) {
      if (o[k] && o[k].next !== "__next__") err(`Issue ${n}: final scene option "${o.label}" ${k} must advance to __next__, got ${o[k].next}`);
    }
  }
  sceneCounts[count] = (sceneCounts[count] || 0) + 1;
}
const sceneCountValues = Object.keys(sceneCounts).map(Number).sort((a, b) => a - b);
if (sceneCountValues.join(",") !== "2,3,4,5") err(`Issues 12–98 should vary across 2, 3, 4 and 5 scenes, got counts ${JSON.stringify(sceneCounts)}`);
if ((sceneCounts[2] || 0) < 15) err(`expected at least 15 two-scene issues, got ${sceneCounts[2] || 0}`);
if ((sceneCounts[4] || 0) < 20) err(`expected at least 20 four-scene issues, got ${sceneCounts[4] || 0}`);
if ((sceneCounts[5] || 0) < 8) err(`expected at least 8 five-scene issues, got ${sceneCounts[5] || 0}`);
if ((sceneCounts[3] || 0) >= 44) err(`Issues 12–98 should not mostly use 3 scenes, got ${sceneCounts[3] || 0} of 87`);
if (playableEndIssues !== 87) err(`all Issues 12–98 must end on playable check scenes, got ${playableEndIssues}/87`);
let cutHooks = 0;
for (const [id, rec] of Object.entries(IDX)) {
  if (/page-turn hook/i.test(rec.scene.title || "")) err(`${id}: fixed Page-Turn Hook title should be removed`);
  for (const b of rec.scene.blocks || []) if (/Cut to:/i.test(b.text || "")) { cutHooks++; err(`${id}: static (Cut to: ...) hook text should be removed`); }
}
const designSrc = fs.readFileSync(path.join(ROOT, "design-doc.txt"), "utf8");
if (/Cut to:/i.test(designSrc)) err("design-doc.txt still contains (Cut to: ...) hook lines");
if (cutHooks !== 0) err(`generated campaign data still contains ${cutHooks} (Cut to: ...) hook blocks`);
const tentpoles = [
  [24, 5, ["ch24_s4", "ch24_s5"]],
  [25, 5, ["ch25_s3"]],
  [28, 5, ["ch28_s3", "ch28_s4", "ch28_s5"]],
  [35, 5, ["ch35_s4", "ch35_s5"]],
  [45, 5, ["ch45_s3"]],
  [59, 5, ["ch59_s4", "ch59_s5"]],
  [65, 5, ["ch65_s3", "ch65_s4", "ch65_s5"]],
  [69, 5, ["ch69_s4", "ch69_s5"]],
  [80, 5, ["ch80_s3"]],
  [86, 4, ["ch86_s3", "ch86_s4"]],
  [93, 4, ["ch93_s3", "ch93_s4"]],
  [98, 5, ["ch98_s3", "ch98_s4", "ch98_s5"]],
];
for (const [n, minScenes, newScenes] of tentpoles) {
  const ch = CH[n];
  const count = Object.keys(ch.scenes).length;
  if (count < minScenes) err(`Issue ${n}: tentpole needs at least ${minScenes} scenes, got ${count}`);
  for (const sid of newScenes) {
    const sc = ch.scenes[sid];
    if (!sc || !(sc.options || []).some((o) => o.check)) err(`${sid}: expanded tentpole scene must be playable with a check option`);
  }
}
for (const n of [14, 22, 34, 47, 60]) {
  const count = Object.keys(CH[n].scenes).length;
  if (count !== 2) err(`Issue ${n}: breather should use 2 scenes, got ${count}`);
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
expect(CH[86].scenes.ch86_s4 && /Black Tide/i.test(CH[86].scenes.ch86_s4.title || ""), "Issue 86 Scene 4 must be The Black Tide");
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
    const comp = e.complicationBlocks;
    if (!Array.isArray(comp) || comp.length < 4) err(`endgame ${e.ending}: missing complication epilogue blocks`);
    else {
      const last = comp[comp.length - 1];
      if (!last || last.kind !== "epilogue" || !/Closing Caption:/.test(last.text || "") || !/FIN\./.test(last.text || "")) err(`endgame ${e.ending}: complication epilogue must end with its own Closing Caption … FIN. block`);
      if (!comp.some((b) => b.t === "say")) err(`endgame ${e.ending}: complication epilogue must include dialogue`);
      if (JSON.stringify(comp) === JSON.stringify(e.outcomeBlocks)) err(`endgame ${e.ending}: complication epilogue must differ from the clean epilogue`);
    }
    const cfx = e.complicationFx || {};
    const costKeys = ["trust", "bond", "hp"].filter((k) => Number(cfx[k]) < 0);
    if (costKeys.length < 1) err(`endgame ${e.ending}: complication must carry a negative cost (trust/bond/hp), got ${JSON.stringify(cfx)}`);
    if (Object.keys(cfx).some((k) => !["trust", "bond", "hp"].includes(k))) err(`endgame ${e.ending}: unknown complication cost key in ${JSON.stringify(cfx)}`);
    for (const [variant, blocks] of [["clean", e.outcomeBlocks], ["complication", e.complicationBlocks]]) {
      if (!Array.isArray(blocks)) continue;
      for (const origin of ORIGIN_NAMES) {
        if (!blocks.some((b) => b.when && b.when.origin === origin && String(b.text || "").trim())) err(`endgame ${e.ending} ${variant}: missing epilogue origin note for ${origin}`);
      }
      for (const b of blocks) if (b.when && !(b.when.origin && ORIGIN_NAMES.includes(b.when.origin))) err(`endgame ${e.ending} ${variant}: bad epilogue condition ${JSON.stringify(b.when)}`);
    }
  });
  const compEpi = new Set(endgameSc.endgames.map((e) => JSON.stringify(e.complicationBlocks || [])));
  expect(compEpi.size === 3, "each ending must have its own distinct complication epilogue");
  expect(CH[99].scenes.ch99_s2.autoNext === "__next__", "Issue 99 Scene 2 must auto-advance to Issue 100");
  expect(Object.keys(CH[99].scenes).join(",") === "ch99_s1,ch99_s2", "Issue 99 scenes unexpected");
}
// hero voice: one spoken hero line per issue, plus NPC name-address lines everywhere
const heroSay = { prologues: 0, chapters: 0, endings: 0 };
const heroIssues = [], nameAddressIssues = [];
const nameSpeakers = { nightwing: 0, batman: 0 };
let nameAddressLines = 0;
for (const pr of prologues) {
  for (const sc of Object.values(pr.scenes)) for (const b of sc.blocks || []) if (b.t === "say" && b.who === "hero") heroSay.prologues++;
}
for (const ch of chapters) {
  if (ch.num === 100) continue;
  let hasHero = false, hasName = false;
  for (const sc of Object.values(ch.scenes)) {
    for (const b of sc.blocks || []) {
      if (b.t !== "say") continue;
      if (b.who === "hero") {
        hasHero = true;
        heroSay.chapters++;
        if (b.name !== "{hero}" || b.code !== "YOU") err(`${sc.id}: hero say block needs name "{hero}" and code "YOU"`);
      } else if ((b.text || "").includes("{hero}")) {
        hasName = true;
        nameAddressLines++;
        if (nameSpeakers[b.who] !== undefined) nameSpeakers[b.who]++;
      }
    }
  }
  if (hasHero) heroIssues.push(ch.num); else err(`Issue ${ch.num}: missing a hero spoken line`);
  if (hasName) nameAddressIssues.push(ch.num); else err(`Issue ${ch.num}: missing an NPC line that addresses the hero by name`);
}
for (const e of (endgameSc && endgameSc.endgames) || []) {
  for (const [label, blocks] of [["clean", e.outcomeBlocks || []], ["complication", e.complicationBlocks || []]]) {
    const hs = blocks.filter((b) => b.t === "say" && b.who === "hero").length;
    heroSay.endings += hs;
    if (!hs) err(`endgame ${e.ending}: ${label} epilogue missing a hero spoken line`);
  }
}
if (heroSay.prologues < 3) err(`each prologue must give the hero a spoken line (found ${heroSay.prologues})`);
if (heroIssues.length !== 98) err(`expected a hero spoken line in all 98 issues 2–99, got ${heroIssues.length}`);
if (nameAddressIssues.length !== 98) err(`expected a hero name-address line in all 98 issues 2–99, got ${nameAddressIssues.length}`);
if (nameSpeakers.nightwing < 20) err(`Nightwing should address the hero by name across the campaign (found ${nameSpeakers.nightwing})`);
if (nameSpeakers.batman < 10) err(`Batman should address the hero by name across the campaign (found ${nameSpeakers.batman})`);
const heroTokenCount = (JSON.stringify([...chapters, ...prologues]).match(/\{hero\}/g) || []).length;
expect(heroTokenCount >= 120, `campaign data should use the {hero} dialogue token widely (found ${heroTokenCount})`);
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

let totalOptions = 0, checkOptions = 0, checkFail = 0, checkMixed = 0, checkMissing = 0, totalImprov = 0, totalOffers = 0, totalFlaws = 0, archOptions = 0, powerNoCopy = 0;
const mixedSeen = new Map();
const STOCK_MIXED_PATTERNS = [
  /It only half-lands, and the clean edge slips away/i,
  /as far as it will go\. It works, barely/i,
  /gets you partway there—just not cleanly/i,
  /work, but not cleanly\. You keep control/i,
  /stalls halfway\. You salvage the beat/i,
  /Halfway through "[^"]+", the timing slips/i,
  /It lands crooked, and you have to cover for it/i,
  /does not land cleanly\. You keep going, but the opening closes/i,
  /Your power answers fast, but not cleanly/i,
  /The effect fires crooked\. You pull it back/i,
  /Your power works—barely/i,
  /The surge comes out uneven\. It does the job/i,
];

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

function checkMixedOutcome(mixed, success, where) {
  if (!mixed || typeof mixed !== "object") { err(`${where}: mixed outcome missing`); return; }
  const mText = String(mixed.text || "").trim();
  const sText = String((success && success.text) || "").trim();
  if (!mText) err(`${where}: mixed outcome has no text`);
  else if (mText === sText) err(`${where}: mixed text repeats the success text`);
  const mFx = mixed.fx || {};
  const sFx = (success && success.fx) || {};
  if (!Object.keys(mFx).length) err(`${where}: mixed outcome has no effects`);
  const allowed = new Set(["trust", "bond", "hp", "lantern", "temper", "flags"]);
  for (const k of Object.keys(mFx)) if (!allowed.has(k)) err(`${where}: mixed fx has unexpected key "${k}"`);
  let strictlyWeaker = false;
  for (const k of ["trust", "bond", "hp"]) {
    const sv = Number(sFx[k] || 0), mv = Number(mFx[k] || 0);
    if (mv > sv) err(`${where}: mixed ${k} ${mv} is stronger than success ${sv}`);
    if (mv < sv) strictlyWeaker = true;
  }
  for (const k of ["lantern", "temper"]) {
    const s = sFx[k] || {}, m = mFx[k] || {};
    let sSum = 0, mSum = 0;
    for (const c of new Set([...Object.keys(s), ...Object.keys(m)])) {
      const sv = Number(s[c] || 0), mv = Number(m[c] || 0);
      sSum += sv; mSum += mv;
      if (mv > sv) err(`${where}: mixed ${k}.${c} ${mv} is stronger than success ${sv}`);
    }
    if (mSum < sSum) strictlyWeaker = true;
  }
  const sFlags = sFx.flags || {}, mFlags = mFx.flags || {};
  for (const [f, v] of Object.entries(mFlags)) {
    if (!(f in sFlags) || String(sFlags[f]) !== String(v)) err(`${where}: mixed flag ${f} is not in the success outcome`);
  }
  if (Object.keys(mFlags).length < Object.keys(sFlags).length) strictlyWeaker = true;
  if (!strictlyWeaker) err(`${where}: mixed effects are not weaker than the success effects`);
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
    if (o.fail) checkFail++;
    else if (o.mixed) checkMixed++;
    else { checkMissing++; err(`${id} #${o.n} "${o.label}": check has no fail or mixed outcome`); }
    if (o.fail && o.mixed) err(`${id} #${o.n} "${o.label}": check has both fail and mixed outcomes`);
  } else {
    if (o.fail) err(`${id} #${o.n} "${o.label}": story option (no check) must not carry a fail outcome`);
    if (o.mixed) err(`${id} #${o.n} "${o.label}": story option (no check) must not carry a mixed outcome`);
  }
  checkOutcome(o.success, `${id} #${o.n} "${o.label}" success`, chnum, "intel");
  if (o.check && o.fail) checkOutcome(o.fail, `${id} #${o.n} "${o.label}" fail`, chnum, "intel");
  if (o.check && o.mixed) {
    checkOutcome(o.mixed, `${id} #${o.n} "${o.label}" mixed`, chnum, "intel");
    checkMixedOutcome(o.mixed, o.success, `${id} #${o.n} "${o.label}"`);
    checkTarget(o.mixed.next, `${id} #${o.n} "${o.label}" mixed`, ctx);
    const mixedText = String(o.mixed.text || "").trim();
    if (STOCK_MIXED_PATTERNS.some((re) => re.test(mixedText))) err(`${id} #${o.n} "${o.label}": mixed text is a stock template, not scene-specific`);
    const mkey = mixedText.toLowerCase();
    if (mkey) {
      if (mixedSeen.has(mkey)) err(`${id} #${o.n} "${o.label}": mixed text duplicates ${mixedSeen.get(mkey)}`);
      else mixedSeen.set(mkey, `${id}#${o.n}`);
    }
  }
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
// every intel flag must pay off in a condition in a later issue
let intelPayoffTotal = 0;
const intelPayoffIdle = [];
for (const [key, m] of Object.entries(FLAGS)) {
  if (m.kind !== "intel") continue;
  const reads = flagReads.get(key) || [];
  const paid = reads.some((where) => {
    const wm = /^ch(\d+)(?:_|\s|$)/.exec(where || "");
    return !!wm && Number(wm[1]) > m.ch;
  });
  if (paid) intelPayoffTotal++;
  else intelPayoffIdle.push(`${key} (Issue ${m.ch})`);
}
if (intelPayoffIdle.length) err(`intel flags with no later-issue payoff condition (${intelPayoffIdle.length}): ${intelPayoffIdle.join(", ")}`);
if (intelPayoffTotal !== intelCount) err(`intel payoff count ${intelPayoffTotal} != intel flags ${intelCount}`);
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

// ---------- ring, bond and HP payoffs ----------
const ringBlocks = [], bondHighBlocks = [], bondLowBlocks = [];
for (const ch of chapters) {
  for (const [id, sc] of Object.entries(ch.scenes || {})) {
    for (const b of sc.blocks || []) {
      if (!b.when) continue;
      if (b.when.ring) ringBlocks.push({ ch, id, sc, b });
      if (b.when.bondMin !== undefined) bondHighBlocks.push({ ch, id, sc, b });
      if (b.when.bondMax !== undefined) bondLowBlocks.push({ ch, id, sc, b });
    }
  }
}
function sceneHasCheck(sc) {
  return (sc.options || []).some((o) => o.check) || (sc.endgames || []).some((e) => e.check);
}
function fxPositive(fx) {
  if (!fx) return false;
  if ((fx.bonus || []).some((m) => m.delta > 0)) return true;
  if (Number(fx.trust || 0) > 0 || Number(fx.hp || 0) > 0) return true;
  if (fx.lantern && Object.values(fx.lantern).some((v) => v > 0)) return true;
  return false;
}
function fxPenalty(fx) {
  if (!fx) return false;
  if ((fx.dc || []).some((m) => m.delta > 0)) return true;
  if ((fx.bonus || []).some((m) => m.delta < 0)) return true;
  return Number(fx.trust || 0) < 0;
}
const ringColorsByScene = new Map();
const ringIssues = new Set();
const ENDGAME_STATS = new Set(["Composure", "Clout", "Reflex", "Tactics", "Impact"]);
for (const e of ringBlocks) {
  const where = `${e.id} ring block`;
  if (e.ch.num <= 49) err(`${where}: ring payoff must come after Issue 49 Ring Lock`);
  if (!sceneHasCheck(e.sc)) err(`${where}: ring payoff scene must offer a check`);
  if (!fxPositive(e.b.fx)) err(`${where}: ring payoff needs a real positive effect`);
  if (!e.b.text || !String(e.b.text).trim()) err(`${where}: ring payoff missing text`);
  if (!ringColorsByScene.has(e.id)) ringColorsByScene.set(e.id, new Set());
  ringColorsByScene.get(e.id).add(e.b.when.ring);
  ringIssues.add(e.ch.num);
  if (e.ch.num === 99) {
    const bonus = (e.b.fx && e.b.fx.bonus) || [];
    const ok = bonus.length > 0 && bonus.every((m) => m.scope === "S1" && m.stats.some((s) => ENDGAME_STATS.has(s)));
    if (!ok) err(`${where}: Issue 99 ring payoff must boost a Scene 1 endgame lane`);
  }
}
for (const sid of ["ch50_s1", "ch50_s1b", "ch59_s1", "ch84_s1", "ch98_s1", "ch99_s1"]) {
  const colors = ringColorsByScene.get(sid) || new Set();
  for (const c of COLORS) if (!colors.has(c)) err(`${sid}: missing ring payoff block for ${c}`);
}
if (ringIssues.size < 5) err(`expected ring payoffs in at least 5 issues after Issue 49, got ${ringIssues.size}`);
for (const c of COLORS) if (!ringBlocks.some((e) => e.b.when.ring === c)) err(`ring color ${c} never pays off after Issue 49`);

const bondPairs = new Map();
for (const e of bondHighBlocks) {
  const where = `${e.id} bond block`;
  if (!(e.b.when.bondMin >= 50)) err(`${where}: high-bond condition ${e.b.when.bondMin} should be 50 or more`);
  if (!fxPositive(e.b.fx)) err(`${where}: high-bond payoff needs a real positive effect`);
  if (!e.b.text || !String(e.b.text).trim()) err(`${where}: bond payoff missing text`);
  if (!sceneHasCheck(e.sc)) err(`${where}: bond payoff scene must offer a check`);
  if (!bondPairs.has(e.id)) bondPairs.set(e.id, {});
  bondPairs.get(e.id).high = true;
}
for (const e of bondLowBlocks) {
  const where = `${e.id} bond block`;
  if (!(e.b.when.bondMax <= 50)) err(`${where}: low-bond condition ${e.b.when.bondMax} should be 50 or less`);
  if (!fxPenalty(e.b.fx)) err(`${where}: low-bond payoff needs a real penalty effect`);
  if (!e.b.text || !String(e.b.text).trim()) err(`${where}: bond payoff missing text`);
  if (!sceneHasCheck(e.sc)) err(`${where}: bond payoff scene must offer a check`);
  if (!bondPairs.has(e.id)) bondPairs.set(e.id, {});
  bondPairs.get(e.id).low = true;
}
for (const sid of ["ch14_s1", "ch60_s1", "ch85_s2", "ch98_s4", "ch99_s1"]) {
  const p = bondPairs.get(sid) || {};
  if (!p.high || !p.low) err(`${sid}: must carry both a high-bond (>=) and low-bond (<=) block`);
}
let bondBefore49 = 0, bondAfter49 = 0;
for (const e of bondHighBlocks.concat(bondLowBlocks)) {
  if (e.ch.num < 49) bondBefore49++;
  if (e.ch.num > 49) bondAfter49++;
  if (e.ch.num === 99) {
    const has = (e.b.fx.bonus || []).concat(e.b.fx.dc || []).some((m) => m.scope === "S1");
    if (!has) err(`${e.id} bond block: Issue 99 bond payoff must affect Scene 1 endgame checks`);
  }
}
if (!bondBefore49 || bondAfter49 < 6) err(`bond payoffs should span the campaign (before Issue 49: ${bondBefore49}, after: ${bondAfter49})`);
let negHpSources = 0;
for (const ch of chapters) for (const sc of Object.values(ch.scenes || {})) {
  for (const o of sc.options || []) for (const k of ["success", "fail", "mixed"]) if (o[k] && o[k].fx && Number(o[k].fx.hp || 0) < 0) negHpSources++;
  if (sc.counterOffer) for (const k of ["save", "stand"]) if (sc.counterOffer[k] && sc.counterOffer[k].fx && Number(sc.counterOffer[k].fx.hp || 0) < 0) negHpSources++;
}
if (negHpSources < 100) err(`expected many HP-cost outcomes for HP to matter, found ${negHpSources}`);
note(`ring payoffs after Issue 49: ${ringBlocks.length} blocks across ${ringIssues.size} issues (all 7 colors); bond payoffs: ${bondHighBlocks.length} high / ${bondLowBlocks.length} low blocks in ${bondPairs.size} scenes; HP-cost outcomes: ${negHpSources}`);

// ---------- post-Issue-11 choice-driven scene/path changes ----------
if (routeTargets.size < 10) err(`expected at least 10 post-Issue-11 chapters with entry routes, got ${routeTargets.size}`);
if (totalEntryRoutes < 13) err(`expected at least 13 post-Issue-11 alternate opening routes, got ${totalEntryRoutes}`);
for (const ch of chapters) {
  for (const r of ch.entryRoutes || []) {
    const flag = r.when && r.when.flag;
    if (!flag) { err(`Issue ${ch.num} entry route must use a flag condition`); continue; }
    const writes = (flagWrites.get(flag) || []).filter((w) => w.ch >= 12 && w.ch < ch.num);
    if (!writes.length) err(`Issue ${ch.num} route flag ${flag} must be set by an earlier post-Issue-11 chapter`);
    const choiceWrites = writes.filter((w) => /#\d+/.test(w.where) || /counterOffer/.test(w.where));
    if (!choiceWrites.length) err(`Issue ${ch.num} route flag ${flag} must come from an earlier choice or Counter-Offer`);
    if (r.when.eq !== undefined) {
      if (!choiceWrites.some((w) => String(w.value) === String(r.when.eq))) err(`Issue ${ch.num} route flag ${flag} = "${r.when.eq}" is never written by a choice before Issue ${ch.num}`);
    } else if (!choiceWrites.some((w) => w.value === true)) {
      err(`Issue ${ch.num} route flag ${flag} is never set true by a choice before Issue ${ch.num}`);
    }
  }
}
const requiredRoutes = [
  [13, "ch12_gang_tax", true],
  [19, "ch18_ledger_route", "gordon"],
  [25, "ch24_signal_sent", true],
  [30, "ch29_vote", "suspend"],
  [35, "ch29_vote", "suspend"],
  [45, "ch44_posture", "relief"],
  [50, "ch49_yellow_tagged", true],
  [61, "ch60_fate_heeded", true],
  [66, "ch65_scar_active", true],
  [81, "ch80_omega_loose", true],
  [86, "ch85_stance", "wildcard"],
  [86, "ch85_stance", "threat"],
  [94, "ch93_link_cut", true],
];
for (const [n, flag, want] of requiredRoutes) {
  const routes = (CH[n] && CH[n].entryRoutes) || [];
  const match = routes.find((r) => r.when && r.when.flag === flag && (want === true ? r.when.eq === undefined : r.when.eq === want));
  if (!match) err(`Issue ${n}: missing entry route for ${flag}${want === true ? "" : ` = "${want}"`}`);
}
for (const flag of ["ch18_ledger_route", "ch29_vote", "ch44_posture", "ch85_stance"]) {
  const reads = (flagReads.get(flag) || []).filter((w) => /entry route/.test(w));
  if (!reads.length) err(`state flag ${flag} must drive an entry route after Issue 11`);
}

// issue 3 secret & reported-clean / issue 7-8 clean conditions
const secretWrites = flagWrites.get("secrets.ch3_hid_flicker") || [];
if (!secretWrites.some((w) => w.ch === 3)) err("Issue 3 must be able to set secrets.ch3_hid_flicker");
if (!(flagReads.get("secrets.ch3_hid_flicker") || []).length) err("secrets.ch3_hid_flicker must be read by a carryover condition");
if (!(flagReads.get("ch7_substation_lost") || []).length) err("condition 'Issue 7 Scene 2 Clean' (not ch7_substation_lost) missing");
if (!(flagReads.get("ch8_narrows_gassed") || []).length) err("condition 'Issue 8 Scene 2 Clean' (not ch8_narrows_gassed) missing");
if (!(flagReads.get("ch5_vault_route") || []).length) err("ch5_vault_route value conditions missing");

// ---------- issue art coverage ----------
const ART_DIR = path.join(ROOT, "art");
const artFiles = new Set(fs.existsSync(ART_DIR) ? fs.readdirSync(ART_DIR).filter((f) => /\.(png|jpg)$/i.test(f)) : []);
const artExists = (base) => !!base && (artFiles.has(base + ".png") || artFiles.has(base + ".jpg"));
let sceneArtIssues = 0, fallbackOnlyIssues = 0;
const artBlankIssues = [];
const artFallbacks = new Set();
for (const ch of chapters) {
  if (ch.num === 100) continue;
  const sceneArts = Object.keys(ch.scenes).filter((sid) => artExists(sid));
  if (sceneArts.length) sceneArtIssues++;
  if (!artExists(ch.art)) err(`Issue ${ch.num}: chapter art fallback missing or unresolved (${ch.art || "none"})`);
  else artFallbacks.add(ch.art);
  if (!sceneArts.length) {
    if (artExists(ch.art)) fallbackOnlyIssues++;
    else artBlankIssues.push(ch.num);
  }
  for (const sid of Object.keys(ch.scenes)) {
    if (!artExists(sid) && !artExists(ch.art)) err(`${sid}: scene has no art and no chapter fallback`);
  }
}
if (artBlankIssues.length) err(`issues with no art: ${artBlankIssues.join(", ")}`);
if (sceneArtIssues + fallbackOnlyIssues !== 98) err(`expected art for all 98 issues 2–99, got ${sceneArtIssues + fallbackOnlyIssues}`);
note(`issue art: ${sceneArtIssues} issues with scene art, ${fallbackOnlyIssues} covered by chapter fallback (${artFallbacks.size} fallback plates); 0 blank issues`);

// ---------- origin lines across volumes ----------
const originVolumes = [
  { name: "Volume 1", from: 7, to: 10 },
  { name: "Volume 2", from: 11, to: 25 },
  { name: "Volume 3", from: 26, to: 45 },
  { name: "Volume 4", from: 46, to: 65 },
  { name: "Volume 5", from: 66, to: 99 },
];
let originBlockTotal = 0, originAfterSix = 0, originVolumesCovered = 0;
for (const v of originVolumes) {
  let all = true;
  for (const origin of ORIGIN_NAMES) {
    let found = false;
    for (const ch of chapters) {
      if (ch.num < v.from || ch.num > v.to) continue;
      for (const sc of Object.values(ch.scenes)) if ((sc.blocks || []).some((b) => b.when && b.when.origin === origin)) found = true;
    }
    if (!found) { all = false; err(`${v.name} (Issues ${v.from}–${v.to}): no origin line for ${origin}`); }
  }
  if (all) originVolumesCovered++;
}
for (const ch of chapters) for (const sc of Object.values(ch.scenes)) for (const b of sc.blocks || []) if (b.when && b.when.origin) { originBlockTotal++; if (ch.num > 6) originAfterSix++; }
let originEpilogueNotes = 0;
if (endgameSc && endgameSc.endgames) {
  for (const e of endgameSc.endgames) for (const blocks of [e.outcomeBlocks, e.complicationBlocks]) if (Array.isArray(blocks)) originEpilogueNotes += blocks.filter((b) => b.when && b.when.origin).length;
}
if (originAfterSix < 15) err(`expected at least 15 origin lines after Issue 6 (3 per volume), got ${originAfterSix}`);
if (originEpilogueNotes < 18) err(`expected 18 epilogue origin notes (3 origins × 3 endings × clean/complication), got ${originEpilogueNotes}`);

// ---------- stat lane coverage ----------
const laneCounts = {};
for (const st of STATS) laneCounts[st] = 0;
for (const container of [...prologues, ...chapters]) {
  for (const sc of Object.values(container.scenes || {})) {
    for (const o of sc.options || []) if (o.check && Array.isArray(o.check.stats)) {
      for (const st of o.check.stats) if (st in laneCounts) laneCounts[st]++;
    }
    for (const e of sc.endgames || []) if (e.check && Array.isArray(e.check.stats)) {
      for (const st of e.check.stats) if (st in laneCounts) laneCounts[st]++;
    }
  }
}
let issuesWithResilience = 0;
for (const ch of chapters) {
  if (ch.num === 100) continue; // epilogue ledger has no checks
  const lanes = [];
  for (const sc of Object.values(ch.scenes)) {
    for (const o of sc.options || []) if (o.check && Array.isArray(o.check.stats)) lanes.push(...o.check.stats);
    for (const e of sc.endgames || []) if (e.check && Array.isArray(e.check.stats)) lanes.push(...e.check.stats);
  }
  if (lanes.includes("Resilience")) issuesWithResilience++;
  else err(`Issue ${ch.num}: no Resilience check lane`);
}
if (issuesWithResilience !== 98) err(`expected Resilience offered in all 98 issues 2–99, got ${issuesWithResilience}`);
if (laneCounts.Resilience < 100) err(`expected at least 100 Resilience lanes, got ${laneCounts.Resilience}`);

// ---------- summary stats / notes ----------
note(`issues: ${chapters.length} (2–100) + Issue 1 prologues; scenes: ${Object.keys(IDX).length}`);
note(`scene layout (Issues 12–98): 2-scene ${sceneCounts[2] || 0}, 3-scene ${sceneCounts[3] || 0}, 4-scene ${sceneCounts[4] || 0}, 5-scene ${sceneCounts[5] || 0}; ${playableEndIssues}/87 end on playable check scenes; 0 Page-Turn Hook titles; 0 (Cut to: ...) hook lines`);
note(`entry routes (Issues 13–94): ${routeTargets.size} chapters, ${totalEntryRoutes} alternate opening scenes selected by earlier choices; hero line + name-address on ${routeHeroCovered}/${totalEntryRoutes} route scenes`);
note(`options: ${totalOptions} (${checkOptions} checks: ${checkFail} with a fail branch, ${checkMixed} with a weaker mixed result, ${checkMissing} missing both; ${archOptions} Archetype options with 8 clauses each, ${powerNoCopy} POWER-lane checks without bespoke clauses)`);
note(`origin lines: ${originBlockTotal} origin-conditional blocks (${originAfterSix} after Issue 6); volumes with all 3 origins after Issue 6: ${originVolumesCovered}/5; epilogue origin notes: ${originEpilogueNotes}`);
note(`stat lanes: ${STATS.map((s) => s + " " + laneCounts[s]).join(", ")}; issues offering Resilience: ${issuesWithResilience}/98 (Issues 2–99; Issue 100 is the epilogue ledger)`);
note(`mixed text: ${mixedSeen.size} distinct scene-specific lines; stock-template and duplicate checks active`);
if (endgameSc && endgameSc.endgames) note(`endgame epilogue blocks per ending (clean / complication): ${endgameSc.endgames.map((e) => e.outcomeBlocks.length + " / " + (e.complicationBlocks || []).length).join(" ; ")}`);
note(`hero voice: ${heroSay.chapters} issue hero lines (${heroSay.prologues} prologue, ${heroSay.endings} ending), ${nameAddressLines} NPC name-address lines across ${nameAddressIssues.length} issues (Nightwing ${nameSpeakers.nightwing}, Batman ${nameSpeakers.batman}), {hero} tokens: ${heroTokenCount}`);
note(`improv slots: ${totalImprov}; Flaw Beats: ${totalFlaws}; Counter-Offers: ${totalOffers}; endgames: ${(endgameSc && endgameSc.endgames || []).length}`);
note(`intel payoffs: ${intelPayoffTotal}/${intelCount} intel flags read by a condition in a later issue`);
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
