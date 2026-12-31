#!/usr/bin/env node
/* Static data/transition check for Watchtower Protocol (it checks campaign data only; it does not run app.js).
   Checks: 3 origin prologues -> Ch 1 -> ... -> Ch 33 -> ledger, branch links, flag reads/writes,
   scene targets, token sanity (origins, stats, DCs, fx scopes/colors), milestones, and the required flag registry. */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_FILES = ["prologues.js", "ch01_05.js", "ch06_10.js", "ch11_15.js", "ch16_20.js", "ch21_24.js", "ch25_29.js", "ch30_33.js"];
const sandbox = { window: { WP_DATA: { chapters: [], prologues: [] } } };
vm.createContext(sandbox);
for (const f of DATA_FILES) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, "data", f), "utf8"), sandbox, { filename: f });
}
const WP = sandbox.window.WP_DATA;
const flat = (list) => (list || []).flatMap((x) => (Array.isArray(x) ? x : [x])).filter(Boolean);
const chapters = flat(WP.chapters).sort((a, b) => a.num - b.num);
const prologues = flat(WP.prologues);

const errors = [];
const warnings = [];
const notes = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);
const note = (m) => notes.push(m);
const STATS = ["Impact", "Reflex", "Resilience", "Tactics", "Composure", "Clout"];
const POWER_STATS_OK = new Set([...STATS, "POWER"]);
const SCOPES_OK = new Set(["S1", "S2", "S3", "S4", "next"]);

const EXPECT_SECTION = {
  1: 45, 2: 46, 3: 47, 4: 48, 5: 49, 6: 17, 7: 18, 8: 19, 9: 20, 10: 21, 11: 22, 12: 23, 13: 24, 14: 25, 15: 26,
  16: 27, 17: 28, 18: 29, 19: 30, 20: 31, 21: 32, 22: 33, 23: 34, 24: 35, 25: 36, 26: 37, 27: 38, 28: 39, 29: 40, 30: 41, 31: 42, 32: 43, 33: 44
};
const EXPECT_TITLE = {
  1: ["first night out"], 2: ["off-brand hardware"], 3: ["arkham breakout"], 4: ["no man's land"], 5: ["court of owls"],
  6: ["under the red hood"], 7: ["homecoming"], 8: ["broad daylight"], 9: ["man vs"], 10: ["bottled"],
  11: ["watchtower"], 12: ["tower of babel"], 13: ["fastest man alive"], 14: ["speed trap"], 15: ["paradox"],
  16: ["ambassadors"], 17: ["blood", "bronze"], 18: ["god of war"], 19: ["surface tension"], 20: ["crown"],
  21: ["the deep"], 22: ["test pilot"], 23: ["in brightest day"], 24: ["sector 2814"], 25: ["quiet deck"],
  26: ["hostile takeover"], 27: ["broken signal"], 28: ["backwards", "bright"], 29: ["the green"], 30: ["order", "balance"],
  31: ["boom tube"], 32: ["darkseid is"], 33: ["final choice"]
};
const USER_FLAGS = [
  "clerk_critical", "secrets.ch1_hid_flicker", "ch2_boat_beacon", "dockworker_dead", "secrets.ch2_hid_core_match", "narrows_casualties", "clinic_loss", "ch4_beacon_live", "nml_casualty", "alfred_hurt",
  "ch6_traced_drop", "ch6_railyard_casualty", "ch7_contact_hurt", "ch8_relay_mapped", "ch8_hub_casualty", "ch9_power_line_spotted", "ch9_collar_mapped", "ch9_plaza_casualty", "ch10_tether_mapped", "ch10_node_spoofed", "ch10_dome_casualty",
  "ch11_echo_spotted", "ch12_ras_trace", "ch12_grid_casualty", "ch13_grid_mapped", "ch13_bridge_casualty", "ch14_relay_traced", "ch14_grodd_casualty", "ch15_rig_spotted", "ch15_depot_casualty",
  "ch16_vault_read", "ch16_collar_cracked", "ch16_museum_casualty", "ch17_beacon_spotted", "ch17_buoy_mapped", "ch17_border_casualty", "ch18_spike_spotted", "ch18_relay_cut", "ch18_temple_casualty", "ch19_ping_mapped", "ch19_divers_cut", "ch19_outpost_casualty", "ch20_council_swayed", "ch20_gate_mapped", "ch20_council_casualty",
  "ch21_vault_mapped", "ch21_trench_casualty", "ch22_probe_tracked", "ch22_airfield_casualty", "ch23_pylon_mapped", "ch23_pier_casualty", "ch24_beacon_mapped", "ch24_airspace_casualty", "ch25_vector_locked", "ch25_override_mapped", "ch25_deck_casualty", "ch26_vector_mapped", "ch26_spine_casualty", "ch27_gap_mapped", "ch27_orbit_casualty",
  "ch28_seam_mapped", "ch28_stage_casualty", "ch29_blight_spotted", "ch29_bayou_casualty", "ch30_echo_read", "ch30_loud_seal", "ch31_anchors_mapped", "ch31_ring_casualty", "ch32_omega_mapped", "ch32_ally_casualty", "ch33_backdoor_spotted"
];

// ---------- indexes ----------
const IDX = {};
const CH = {};
for (const ch of chapters) {
  CH[ch.num] = ch;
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
    if (sc.id !== id) err(`scene key ${id} != scene.id ${sc.id}`);
  }
}
const chapterSceneCount = Object.values(IDX).filter((r) => r.ch).length;
const prologueSceneCount = Object.values(IDX).filter((r) => r.pro).length;
note(`loaded: ${chapters.length} chapters (${chapterSceneCount} scenes), ${prologues.length} prologues (${prologueSceneCount} scenes), ${Object.keys(IDX).length} scenes total`);

// ---------- structure & section mapping ----------
if (chapters.length !== 33) err(`expected 33 chapters, got ${chapters.length}`);
for (let n = 1; n <= 33; n++) {
  const ch = CH[n];
  if (!ch) { err(`missing chapter ${n}`); continue; }
  if (ch.section !== EXPECT_SECTION[n]) err(`Ch ${n}: section ${ch.section} != expected ${EXPECT_SECTION[n]}`);
  const tl = String(ch.title || "").toLowerCase();
  if (!EXPECT_TITLE[n].every((k) => tl.includes(k))) err(`Ch ${n}: title "${ch.title}" does not match expected "${EXPECT_TITLE[n].join(" / ")}"`);
  const start = `${ch.id}_s1`;
  if (ch.start !== start) err(`Ch ${n}: start "${ch.start}" expected "${start}"`);
  if (!ch.scenes[ch.start]) err(`Ch ${n}: start scene ${ch.start} missing`);
  if (ch.id !== `ch${n}`) err(`Ch ${n}: unexpected id ${ch.id}`);
}
const titlesLower = chapters.map((c) => c.title);
if (new Set(titlesLower).size !== chapters.length) err("duplicate chapter titles");

if (prologues.length !== 3) err(`expected 3 prologues, got ${prologues.length}`);
for (const origin of ["Alien Relic", "Lab Accident", "Metagene"]) {
  const pr = PRO[origin];
  if (!pr) { err(`missing prologue for origin ${origin}`); continue; }
  if (!pr.scenes[pr.start]) err(`prologue ${origin}: start ${pr.start} missing`);
  const ids = Object.keys(pr.scenes);
  if (ids.length !== 3) err(`prologue ${origin}: expected 3 scenes, got ${ids.length}`);
  const s1 = pr.scenes[`${pr.id}_1`], s2 = pr.scenes[`${pr.id}_2`], s3 = pr.scenes[`${pr.id}_3`];
  if (!s1 || !s2 || !s3) { err(`prologue ${origin}: missing numbered scene`); continue; }
  if ((s1.options || []).length !== 2 || !s1.options.every((o) => o.check)) err(`prologue ${origin}: scene 1 must have 2 check options`);
  if ((s2.options || []).length !== 3) err(`prologue ${origin}: scene 2 must have 3 dialogue lane options`);
  if ((s3.options || []).length !== 0 || s3.autoNext !== "ch1_s1") err(`prologue ${origin}: scene 3 must auto-advance to ch1_s1`);
  const s1Next = [...new Set((s1.options || []).map((o) => o.next || s1.next))];
  const s2Next = [...new Set((s2.options || []).map((o) => o.next || s2.next))];
  if (JSON.stringify(s1Next) !== JSON.stringify([`${pr.id}_2`])) err(`prologue ${origin}: scene 1 next ${s1Next.join(",")} != ${pr.id}_2`);
  if (JSON.stringify(s2Next) !== JSON.stringify([`${pr.id}_3`])) err(`prologue ${origin}: scene 2 next ${s2Next.join(",")} != ${pr.id}_3`);
}

// ---------- target validation ----------
function checkTarget(target, where, ch) {
  if (typeof target !== "string" || !target) { err(`missing next target @ ${where}`); return; }
  if (target === "__next__") {
    if (!ch.next) err(`__next__ but chapter has no next @ ${where}`);
    return;
  }
  if (target === "__ledger__") {
    if (ch.num !== 33) err(`__ledger__ used outside Ch 33 @ ${where}`);
    return;
  }
  const r = IDX[target];
  if (!r) { err(`missing scene target "${target}" @ ${where}`); return; }
  if (r.pro) { err(`chapter points back into a prologue ("${target}") @ ${where}`); return; }
  if (r.ch.num === ch.num) return;
  if (r.ch.num === ch.num + 1) {
    if (target !== r.ch.start) err(`skips to mid-chapter scene ${target} @ ${where}`);
    return;
  }
  err(`non-sequential jump Ch ${ch.num} -> Ch ${r.ch.num} ("${target}") @ ${where}`);
}

function collectOutcomes(o) {
  const out = [];
  if (o.success) out.push(["success", o.success]);
  if (o.fail) out.push(["fail", o.fail]);
  return out;
}

for (const ch of chapters) {
  const scen = ch.scenes;
  // chapter-level next
  if (ch.num < 33) {
    const nxt = CH[ch.num + 1];
    if (ch.next !== `${nxt.id}_s1`) err(`Ch ${ch.num}: next "${ch.next}" != "${nxt.id}_s1"`);
  } else if (ch.next !== "__ledger__") err(`Ch 33: next "${ch.next}" != "__ledger__"`);

  for (const [id, sc] of Object.entries(scen)) {
    if (sc.autoNext) checkTarget(sc.autoNext, `${id} autoNext`, ch);
    for (const o of sc.options || []) {
      if (!o.label) err(`${id}: option missing label`);
      if (!o.success) err(`${id}: option "${o.label}" missing success`);
      for (const [kind, oc] of collectOutcomes(o)) {
        checkTarget(oc.next, `${id} option "${o.label}" ${kind}`, ch);
      }
      if (o.check) {
        const norm = JSON.stringify(o.check);
        if (!/"(dc|any)"/.test(norm)) err(`${id}: option "${o.label}" has malformed check`);
      }
      if (o.success && o.success.offer && !sc.counterOffer) warn(`${id}: option "${o.label}" success has offer:true but scene has no counterOffer`);
      if (o.fail && o.fail.offer && !sc.counterOffer) warn(`${id}: option "${o.label}" fail has offer:true but scene has no counterOffer`);
    }
    if (sc.counterOffer) {
      const co = sc.counterOffer;
      if (!co.kind) err(`${id}: counterOffer missing kind`);
      if (!co.save || !co.stand) err(`${id}: counterOffer needs save and stand`);
      const triggers = (sc.options || []).filter((o) => o.fail && o.fail.offer);
      if (!triggers.length) err(`${id}: counterOffer exists but no failing option has offer:true`);
      // Counter-offer outcomes normally inherit the triggering fail outcome's next.
      const inherited = triggers.map((o) => o.fail.next).filter(Boolean);
      if (!inherited.length) err(`${id}: counterOffer trigger has no next target to inherit`);
      for (const [nm, oc] of [["save", co.save], ["stand", co.stand]]) {
        if (!oc) continue;
        if (oc.next) checkTarget(oc.next, `${id} counterOffer ${nm}`, ch);
        else if (inherited.length) checkTarget(inherited[0], `${id} counterOffer ${nm} (inherited)`, ch);
      }
    }
    if (sc.endgames) {
      if (id !== "ch33_s2") err(`${id}: endgames outside ch33_s2`);
      if (sc.endgames.length !== 3) err(`${id}: expected 3 endgames, got ${sc.endgames.length}`);
      for (const e of sc.endgames) {
        if (!["THE PARAGON", "THE WILDCARD", "THE THREAT"].includes(e.ending)) err(`${id}: bad ending ${e.ending}`);
        if (!e.label || !e.desc || !e.check) err(`${id}: endgame ${e.ending} missing label/desc/check`);
        const tgt = e.next || (e.success && e.success.next);
        checkTarget(tgt, `${id} endgame ${e.ending}`, ch);
        if (tgt !== "__ledger__" && tgt !== "ch33_s3") err(`${id}: endgame ${e.ending} next ${tgt} should lead to ledger`);
        if (!Array.isArray(e.outcomeBlocks) || !e.outcomeBlocks.length) err(`${id}: endgame ${e.ending} missing epilogue outcomeBlocks`);
      }
    }
    // choice-bearing scenes must offer options, endgames, or autoNext
    const hasOptions = (sc.options || []).length > 0;
    if (!hasOptions && !sc.autoNext && !sc.endgames && id !== "ch33_s3") err(`${id}: dead-end scene (no options, no autoNext)`);
    if ((hasOptions || sc.endgames) && sc.autoNext) err(`${id}: has both options and autoNext`);
    if (id === "ch33_s3" && (hasOptions || sc.autoNext || sc.endgames)) err(`ch33_s3 must be the terminal ledger`);
  }

  // expected branch structure
  if (ch.num === 5) {
    for (const suffix of ["s1", "s2", "s3", "s4"]) if (!scen[`${ch.id}_${suffix}`]) err(`Ch 5: missing ${ch.id}_${suffix}`);
    if (scen[`${ch.id}_s3a`] || scen[`${ch.id}_s3b`]) err("Ch 5: unexpected 3A/3B scenes");
    if (!scen[`${ch.id}_s2`] || scen[`${ch.id}_s2`].autoNext !== `${ch.id}_s3`) err("Ch 5: s2 must auto-advance to s3");
    if (!scen[`${ch.id}_s3`] || !scen[`${ch.id}_s3`].counterOffer) err("Ch 5: s3 must hold the Alfred counter-offer");
    if (!scen[`${ch.id}_s4`] || scen[`${ch.id}_s4`].autoNext !== "__next__") err("Ch 5: s4 must auto-advance to Ch 6");
  } else if (ch.num === 7) {
    for (const suffix of ["s1", "s2", "s3a", "s3b", "s4"]) if (!scen[`${ch.id}_${suffix}`]) err(`Ch 7: missing ${ch.id}_${suffix}`);
    if (scen[`${ch.id}_s3`]) err("Ch 7: unexpected shared s3 (3A/3B go straight to s4)");
  } else if (ch.num === 33) {
    for (const suffix of ["s1", "s2", "s3"]) if (!scen[`${ch.id}_${suffix}`]) err(`Ch 33: missing ${ch.id}_${suffix}`);
  } else {
    for (const suffix of ["s1", "s2", "s3a", "s3b", "s3", "s4"]) if (!scen[`${ch.id}_${suffix}`]) err(`Ch ${ch.num}: missing ${ch.id}_${suffix}`);
  }
}

// ---------- graph reachability & sequential order ----------
function sceneEdges(id) {
  const r = IDX[id];
  if (!r) return [];
  const sc = r.scene;
  const out = [];
  if (r.pro) {
    if (sc.autoNext) out.push(sc.autoNext);
    for (const o of sc.options || []) {
      const t = o.next || (o.success && o.success.next) || (o.fail && o.fail.next) || sc.next;
      if (t) out.push(t);
      for (const [, oc] of collectOutcomes(o)) if (oc.next) out.push(oc.next);
    }
    return out;
  }
  const ch = r.ch;
  const resolve = (t) => {
    if (t === "__next__") return ch.next === "__ledger__" ? "ch33_s3" : ch.next;
    if (t === "__ledger__") return "ch33_s3";
    return t;
  };
  if (sc.autoNext) out.push(resolve(sc.autoNext));
  for (const o of sc.options || []) {
    for (const [, oc] of collectOutcomes(o)) if (oc.next) out.push(resolve(oc.next));
  }
  if (sc.counterOffer) {
    for (const oc of [sc.counterOffer.save, sc.counterOffer.stand]) {
      if (oc && oc.next) out.push(resolve(oc.next));
      else {
        // counter-offer outcomes inherit the triggering fail outcome's next
        const t = (sc.options || []).map((o) => o.fail && o.fail.offer && o.fail.next).find(Boolean);
        if (t) out.push(resolve(t));
      }
    }
  }
  if (sc.endgames) for (const e of sc.endgames) out.push(resolve(e.next || (e.success && e.success.next)));
  return out;
}

function bfs(startIds) {
  const seen = new Set();
  const dist = new Map();
  const q = [];
  for (const s of startIds) { if (!seen.has(s)) { seen.add(s); dist.set(s, 0); q.push(s); } }
  while (q.length) {
    const cur = q.shift();
    for (const nx of sceneEdges(cur)) {
      if (!IDX[nx]) { err(`edge from ${cur} -> unknown/missing scene ${nx}`); continue; }
      if (!seen.has(nx)) { seen.add(nx); dist.set(nx, dist.get(cur) + 1); q.push(nx); }
    }
  }
  return { seen, dist };
}

// 1) every prologue reaches the whole campaign
const allIds = Object.keys(IDX);
for (const pr of prologues) {
  const { seen } = bfs([pr.start]);
  const ownPrologueIds = new Set(Object.keys(pr.scenes));
  const othersPrologueIds = new Set(allIds.filter((id) => IDX[id].pro && !ownPrologueIds.has(id)));
  const missing = allIds.filter((id) => !seen.has(id) && !othersPrologueIds.has(id));
  if (missing.length) err(`prologue ${pr.origin}: cannot reach ${missing.length} scenes: ${missing.slice(0, 8).join(", ")}${missing.length > 8 ? "…" : ""}`);
  const notOwn = [...ownPrologueIds].filter((id) => !seen.has(id));
  if (notOwn.length) err(`prologue ${pr.origin}: cannot reach its own scenes: ${notOwn.join(", ")}`);
  if (!seen.has("ch1_s1")) err(`prologue ${pr.origin}: never reaches ch1_s1`);
  if (!seen.has("ch33_s3")) err(`prologue ${pr.origin}: never reaches ch33_s3 ledger`);
}

// 2) chronological order: first-touch distances of chapter starts must strictly increase
{
  const { dist } = bfs([prologues[0].start]);
  let prev = -1;
  for (let n = 1; n <= 33; n++) {
    const d = dist.get(`${CH[n].id}_s1`);
    if (d == null) { err(`Ch ${n} start never reached from prologue`); continue; }
    if (d <= prev) err(`chapter order violation at Ch ${n}: distance ${d} not after previous ${prev}`);
    prev = d;
  }
  // every chapter scene must be first reached before the next chapter's start
  for (let n = 1; n <= 33; n++) {
    const nextStartD = n < 33 ? dist.get(`${CH[n + 1].id}_s1`) : Infinity;
    for (const id of Object.keys(CH[n].scenes)) {
      const d = dist.get(id);
      if (d == null) { err(`Ch ${n} scene ${id} unreachable`); continue; }
      if (n < 33 && d >= nextStartD && id !== "ch33_s3") err(`Ch ${n} scene ${id} first reached after Ch ${n + 1} start`);
    }
  }
}

// 3) per-chapter: all scenes reachable from chapter start, terminal outcomes hit __next__ / ledger
for (const ch of chapters) {
  const local = {};
  for (const id of Object.keys(ch.scenes)) {
    local[id] = sceneEdges(id).filter((t) => IDX[t] && IDX[t].ch === ch);
  }
  const seen = new Set([ch.start]);
  const q = [ch.start];
  while (q.length) {
    const cur = q.shift();
    for (const nx of local[cur] || []) if (!seen.has(nx)) { seen.add(nx); q.push(nx); }
  }
  const unreachable = Object.keys(ch.scenes).filter((id) => !seen.has(id));
  if (unreachable.length) err(`Ch ${ch.num}: scenes unreachable inside chapter: ${unreachable.join(", ")}`);
  // exits
  let exits = 0;
  for (const id of Object.keys(ch.scenes)) {
    const sc = ch.scenes[id];
    const targets = [];
    if (sc.autoNext) targets.push(sc.autoNext);
    for (const o of sc.options || []) for (const [, oc] of collectOutcomes(o)) if (oc.next) targets.push(oc.next);
    for (const t of targets) {
      if (t === "__next__") exits++;
      if (t === "__ledger__") exits++;
      if (IDX[t] && IDX[t].ch && IDX[t].ch.num === ch.num + 1) exits++;
    }
    for (const e of sc.endgames || []) {
      const t = e.next || (e.success && e.success.next);
      if (t === "__next__" || t === "__ledger__") exits++;
      if (IDX[t] && IDX[t].ch && IDX[t].ch.num === ch.num + 1) exits++;
    }
  }
  if (exits === 0) err(`Ch ${ch.num}: no exit edge to next chapter/ledger`);
}

// 4) branch split rules
for (const ch of chapters) {
  if (ch.num === 5 || ch.num === 33) continue;
  const a = ch.scenes[`${ch.id}_s3a`], b = ch.scenes[`${ch.id}_s3b`], s3 = ch.scenes[`${ch.id}_s3`], s4 = ch.scenes[`${ch.id}_s4`];
  if (!a || !b) continue;
  const expectFromBranch = ch.num === 7 ? `${ch.id}_s4` : `${ch.id}_s3`;
  for (const [nm, sc] of [["3A", a], ["3B", b]]) {
    const tgts = [];
    if (sc.autoNext) tgts.push(sc.autoNext);
    for (const o of sc.options || []) for (const [, oc] of collectOutcomes(o)) if (oc.next) tgts.push(oc.next);
    if (!tgts.length) err(`Ch ${ch.num} ${nm}: no outgoing edges`);
    for (const t of tgts) if (t !== expectFromBranch) err(`Ch ${ch.num} ${nm}: target ${t} != ${expectFromBranch}`);
  }
  if (ch.num !== 7) {
    if (!s3.isShared3) err(`Ch ${ch.num}: s3 missing isShared3`);
    for (const o of s3.options || []) for (const [kind, oc] of collectOutcomes(o)) {
      if (oc.next && oc.next !== `${ch.id}_s4`) err(`Ch ${ch.num} shared s3 ${kind} -> ${oc.next}, expected ${ch.id}_s4`);
    }
    for (const [nm, sc] of [["3A", a], ["3B", b]]) {
      if (sc.num !== nm) err(`Ch ${ch.num}: branch scene label num ${sc.num} != ${nm}`);
    }
  }
  if (s4) {
    const s4tgts = sceneEdges(`${ch.id}_s4`);
    const okExit = s4tgts.length > 0 && s4tgts.every((t) => t === "__next__" || t === "__ledger__" || (IDX[t] && IDX[t].ch && IDX[t].ch.num === ch.num + 1));
    if (!okExit) err(`Ch ${ch.num}: s4 edges do not exit to next chapter: ${s4tgts.join(", ")}`);
  }
}

// ---------- flags ----------
const writtenFlags = new Set();
const writtenSecrets = new Set();
const readFlags = new Set();
const readSecrets = new Set();
function scanFx(fx) {
  if (!fx) return;
  for (const k of Object.keys(fx.flags || {})) writtenFlags.add(k);
  for (const k of Object.keys(fx.secrets || {})) writtenSecrets.add(k);
}
function scanWhen(w) {
  if (!w) return;
  if (w.flag) readFlags.add(w.flag);
  for (const f of w.anyFlags || []) readFlags.add(f);
  if (w.secret) readSecrets.add(w.secret);
  for (const s of w.anySecrets || []) readSecrets.add(s);
}
for (const pr of prologues) {
  writtenFlags.add(`prologue:${pr.originFlag}`);
}
for (const ch of chapters) {
  for (const [id, sc] of Object.entries(ch.scenes)) {
    if (sc.flaw) {
      for (const [st, v] of Object.entries(sc.flaw.variants || {})) {
        scanFx(v.fx, `${id} flaw[${st}]`, ch.num);
        if (!v.text) err(`${id}: flaw variant ${st} missing text`);
        if (!v.cost) err(`${id}: flaw variant ${st} missing cost`);
        if (!v.fx || Object.keys(v.fx).length === 0) warn(`${id}: flaw variant ${st} has no mechanical fx`);
      }
      for (const st of ["Impact", "Reflex", "Resilience", "Tactics", "Composure", "Clout"]) {
        if (!(st in (sc.flaw.variants || {}))) err(`${id}: flaw missing variant for ${st}`);
      }
    }
    for (const b of sc.blocks || []) {
      if (b.when) {
        scanWhen(b.when, `${id} block`, ch.num);
        if (b.fx) scanFx(b.fx, `${id} block`, ch.num);
      }
    }
    for (const o of sc.options || []) for (const [kind, oc] of collectOutcomes(o)) {
      scanFx(oc.fx, `${id} option "${o.label}" ${kind}`, ch.num);
    }
    if (sc.counterOffer) {
      scanFx(sc.counterOffer.save && sc.counterOffer.save.fx, `${id} counterOffer save`, ch.num);
      scanFx(sc.counterOffer.stand && sc.counterOffer.stand.fx, `${id} counterOffer stand`, ch.num);
    }
    if (sc.improv) scanFx(sc.improv.fx, `${id} improv`, ch.num);
    if (sc.onEnter) scanFx(sc.onEnter, `${id} onEnter`, ch.num);
  }
}
for (const f of USER_FLAGS) {
  const isSecret = f.startsWith("secrets.");
  const base = isSecret ? f.slice(8) : f;
  const ok = isSecret ? writtenSecrets.has(base) : writtenFlags.has(base);
  if (!ok) err(`required flag ${f} is never written`);
}
for (const f of readFlags) if (!writtenFlags.has(f)) err(`flag "${f}" is read but never written`);
for (const s of readSecrets) if (!writtenSecrets.has(s)) err(`secret "${s}" is read but never written`);
const appSrc = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
const metaStart = appSrc.indexOf("var FLAG_META = {");
const metaEnd = appSrc.indexOf("\n  };", metaStart);
const metaSrc = appSrc.slice(metaStart, metaEnd);
const metaKeys = [...metaSrc.matchAll(/^\s*"?([A-Za-z0-9_.]+)"?:\s*\{\s*kind:/gm)].map((m) => m[1]);
const userSet = new Set(USER_FLAGS);
for (const k of USER_FLAGS) if (!metaKeys.includes(k)) err(`app.js FLAG_META missing required flag ${k}`);
for (const k of metaKeys) if (!userSet.has(k)) err(`app.js FLAG_META has unknown flag ${k}`);
const unread = USER_FLAGS.filter((f) => f.startsWith("secrets.") ? !readSecrets.has(f.slice(8)) : !readFlags.has(f));
note(`flags: ${USER_FLAGS.length} required, ${writtenFlags.size} written, ${readFlags.size} read in conditions, ${unread.length} audit-only (never read in a conditional)`);
if (unread.length) note(`audit-only flags: ${unread.join(", ")}`);

// ---------- content & milestones ----------
let flawScenes = 0, improvSlots = 0, counterOffers = 0, genericImprovScenes = [], optionCount = 0, checkOptionCount = 0, checkOptionsWithoutFail = 0;
for (const ch of chapters) {
  for (const [id, sc] of Object.entries(ch.scenes)) {
    if (sc.flaw) flawScenes++;
    if (sc.improv) improvSlots++;
    if (sc.counterOffer) counterOffers++;
    if (sc.options) {
      optionCount += sc.options.length;
      for (const o of sc.options) {
        if (o.check) { checkOptionCount++; if (!o.fail) checkOptionsWithoutFail++; }
      }
    }
    // Every scene with dice must expose a Table-Talk/Improv slot: scripted in data, or the engine's small generic fallback.
    const hasDice = (sc.options || []).some((o) => o.check) || (sc.endgames || []).some((e) => e.check);
    if (hasDice && !sc.improv && id !== "ch33_s3") genericImprovScenes.push(id);
  }
}
if (flawScenes !== 33) err(`expected 33 Signature Flaw beats, got ${flawScenes}`);
if (improvSlots !== 94) err(`expected 94 scripted improv slots, got ${improvSlots}`);
note(`content: ${optionCount} options (${checkOptionCount} with checks, ${checkOptionsWithoutFail} without explicit fail text), ${improvSlots} scripted improv slots + ${genericImprovScenes.length} generic slots for dice scenes without a scripted beat, ${flawScenes} flaw beats, ${counterOffers} counter-offers`);

// Chapter 11 Bruce Trust Audit
{
  const ch = CH[11];
  const audits = [];
  for (const [id, sc] of Object.entries(ch.scenes)) {
    for (const b of sc.blocks || []) {
      const w = b.when || {};
      const any = w.anySecrets || [];
      if (any.includes("ch1_hid_flicker") && any.includes("ch2_hid_core_match")) audits.push(id);
    }
  }
  if (!audits.length) err("Ch 11: Bruce Trust Audit block checking ch1_hid_flicker + ch2_hid_core_match not found");
  else note(`Ch 11 Bruce Trust Audit at ${[...new Set(audits)].join(", ")}`);
}
// Ch 2 origin callbacks / Ch 6 carryover gate
{
  const ch15Flags = ["clerk_critical", "dockworker_dead", "narrows_casualties", "clinic_loss", "nml_casualty", "alfred_hurt"];
  const c6sets = [];
  for (const [id, sc] of Object.entries(CH[6].scenes)) for (const b of sc.blocks || []) if (b.when && b.when.anyFlags) c6sets.push({ id, flags: b.when.anyFlags });
  const gate = c6sets.find((x) => ch15Flags.every((f) => x.flags.includes(f)));
  if (!gate) err("Ch 6: no single conditional covers all six Ch 1-5 casualty flags");
  else note(`Ch 1-5 casualty carryover gate: Ch 6 ${gate.id} checks all 6 flags (${ch15Flags.join(", ")})`);
  // Ch 2 origin callbacks
  const originBlocks = (CH[2].scenes.ch2_s1.blocks || []).filter((b) => b.when && b.when.origin).length;
  if (originBlocks !== 3) err(`Ch 2 Scene 1: expected 3 origin callback lines, got ${originBlocks}`);
  const ch1origin = (CH[1].scenes.ch1_s1.blocks || []).filter((b) => b.when && b.when.origin).length;
  const ch6origin = (CH[6].scenes.ch6_s1.blocks || []).filter((b) => b.when && b.when.origin).length;
  note(`origin callbacks: Ch 1 s1 ${ch1origin}, Ch 2 s1 ${originBlocks}, Ch 6 s1 ${ch6origin}`);
}

// Ch 23 ring selection
{
  const refs = Object.entries(IDX).filter(([, r]) => r.scene && r.scene.ring);
  if (refs.length !== 1) err(`expected exactly 1 ring scene, got ${refs.length}`);
  const [id, r] = refs[0] || [];
  if (id !== "ch23_s3") err(`ring scene is ${id}, expected ch23_s3`);
  if (r) {
    const ring = r.scene.ring;
    if (r.ch.num !== 23) err("ring scene not in Ch 23");
    if (!Array.isArray(ring.intro) || !ring.intro.length) err("ch23 ring missing intro");
    for (const c of ["Green", "Blue", "Indigo", "Violet", "Yellow", "Red", "Orange"]) {
      if (!ring.lines || !ring.lines[c]) err(`ch23 ring missing ${c} line`);
    }
    if (Object.keys(ring.lines || {}).length !== 7) err(`ch23 ring has ${Object.keys(ring.lines || {}).length} color lines, expected 7`);
    if (ring.overrideDc !== 14) err(`ch23 ring overrideDc = ${ring.overrideDc}, expected 14`);
    if (!ring.override) err("ch23 ring missing override text");
    if (!r.scene.isShared3) err("ch23_s3 not marked isShared3");
    const outs = [];
    for (const o of r.scene.options || []) for (const [, oc] of collectOutcomes(o)) outs.push(oc.next);
    if (!outs.length || !outs.every((t) => t === "ch23_s4")) err(`ch23_s3 outcomes ${[...new Set(outs)].join(",")} should all be ch23_s4`);
    note(`ring selection: ch23_s3 has 7 color lines, override DC ${ring.overrideDc}, ${(r.scene.options || []).length} options -> ch23_s4`);
  }
}

// Ch 33 endgames + ledger
{
  const s2 = CH[33].scenes.ch33_s2, s3 = CH[33].scenes.ch33_s3;
  if (!s2 || !s2.endgames) err("ch33_s2 endgames missing");
  else {
    const endings = s2.endgames.map((e) => e.ending).sort();
    if (JSON.stringify(endings) !== JSON.stringify(["THE PARAGON", "THE THREAT", "THE WILDCARD"])) err(`ch33 endgames: ${endings.join(", ")}`);
  }
  if (!s3) err("ch33_s3 ledger scene missing");
  else {
    const txt = JSON.stringify(s3.blocks || []);
    if (!/End-State Summary/i.test(txt) || !/Post-Credits/i.test(txt)) err("ch33_s3 missing End-State Summary / Post-Credits doc text");
    if ((s3.options || []).length || s3.autoNext || s3.endgames) err("ch33_s3 should be terminal");
  }
  const lastScenes = Object.keys(CH[33].scenes);
  note(`Ch 33 scenes: ${lastScenes.join(", ")}`);
}

// Tier milestones
{
  const tier2 = Object.entries(CH[7].scenes).filter(([, sc]) => sc.onEnter && sc.onEnter.tier === 2).map(([id]) => id);
  const tier5 = Object.entries(CH[31].scenes).filter(([, sc]) => sc.onEnter && sc.onEnter.tier === 5).map(([id]) => id);
  if (!tier2.length) err("Ch 7: no onEnter tier 2 hook");
  if (!tier5.length) err("Ch 31: no onEnter tier 5 hook");
  note(`tier hooks: Tier 2 at ${tier2.join(", ")}; Tier 5 at ${tier5.join(", ")}`);
}

// Counter-offer kind coverage
{
  const kinds = new Set();
  for (const ch of chapters) for (const sc of Object.values(ch.scenes)) if (sc.counterOffer) kinds.add(sc.counterOffer.kind);
  note(`counter-offer kinds: ${[...kinds].join(", ")}`);
}

// ---------- token sanity (origins, checks, fx scopes/stat names) ----------
{
  const ORIGINS_OK = new Set(prologues.map((p) => p.origin));
  const COLORS_OK = ["Green", "Blue", "Yellow", "Red", "Indigo", "Orange", "Violet"];
  const badStat = (s, where) => { if (s !== "*" && !POWER_STATS_OK.has(s)) err(`unknown stat "${s}" @ ${where}`); };
  function checkFx(fx, where) {
    for (const key of ["bonus", "dc"]) for (const b of fx[key] || []) {
      if (!SCOPES_OK.has(b.scope)) err(`bad scope "${b.scope}" @ ${where} ${key}`);
      if (!Array.isArray(b.stats) || !b.stats.length) err(`empty stats @ ${where} ${key}`);
      for (const s of b.stats || []) badStat(s, `${where} ${key}`);
      if (typeof b.delta !== "number") err(`non-numeric delta @ ${where} ${key}`);
    }
    for (const d of fx.hpDelay || []) if (!SCOPES_OK.has(d.scope)) err(`bad scope "${d.scope}" @ ${where} hpDelay`);
    for (const r of fx.requireSurge || []) {
      if (!SCOPES_OK.has(r.scope)) err(`bad scope "${r.scope}" @ ${where} requireSurge`);
      for (const s of r.stats || []) badStat(s, `${where} requireSurge`);
    }
    if (fx.clearFlaw && !SCOPES_OK.has(fx.clearFlaw)) err(`bad scope "${fx.clearFlaw}" @ ${where} clearFlaw`);
    for (const c of Object.keys(fx.lantern || {})) if (!COLORS_OK.includes(c)) err(`bad color "${c}" @ ${where}`);
    for (const t of Object.keys(fx.temper || {})) if (!["Paragon", "Pragmatist", "Ruthless"].includes(t)) err(`bad temperament "${t}" @ ${where}`);
  }
  let nodeCount = 0;
  function walk(node, where) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { node.forEach((n, i) => walk(n, `${where}[${i}]`)); return; }
    nodeCount++;
    if (node.when && node.when.origin && !ORIGINS_OK.has(node.when.origin)) err(`unknown origin "${node.when.origin}" @ ${where}`);
    if (node.check) {
      if (node.check.any) {
        for (const alt of node.check.any) {
          if (!Array.isArray(alt.stats) || !alt.stats.length) err(`empty check alternative @ ${where}`);
          for (const s of alt.stats || []) badStat(s, where);
          if (typeof alt.dc !== "number") err(`check alternative without dc @ ${where}`);
        }
      } else {
        if (!Array.isArray(node.check.stats) || !node.check.stats.length) err(`check without stats @ ${where}`);
        for (const s of node.check.stats || []) badStat(s, where);
        if (typeof node.check.dc !== "number") err(`check without dc @ ${where}`);
      }
    }
    if (node.fx) checkFx(node.fx, where);
    for (const k of Object.keys(node)) { if (k === "fx" || k === "check" || k === "when") continue; walk(node[k], `${where}.${k}`); }
  }
  walk({ chapters, prologues }, "campaign");
  note(`token sanity: scanned ${nodeCount} data nodes (origins, check stats/DCs, fx scopes/stats/colors)`);
}

// ---------- art file usage ----------
{
  const ART_DIR = path.join(ROOT, "art");
  if (fs.existsSync(ART_DIR)) {
    const artFiles = new Set();
    for (const name of fs.readdirSync(ART_DIR)) {
      if (fs.statSync(path.join(ART_DIR, name)).isFile()) artFiles.add(name);
    }
    const portraitFiles = [];
    const PORTRAIT_DIR = path.join(ART_DIR, "portraits");
    if (fs.existsSync(PORTRAIT_DIR)) {
      for (const name of fs.readdirSync(PORTRAIT_DIR)) {
        if (fs.statSync(path.join(PORTRAIT_DIR, name)).isFile()) portraitFiles.push(name);
      }
    }
    const used = new Set();
    const resolveArt = (bases) => {
      for (const b of bases) {
        for (const ext of [".png", ".jpg"]) {
          if (artFiles.has(b + ext)) return b + ext;
        }
      }
      return null;
    };
    for (const ch of chapters) {
      const nn = String(ch.num).padStart(2, "0");
      for (const sc of Object.values(ch.scenes || {})) {
        const hit = resolveArt([sc.id, "ch" + nn]);
        if (hit) used.add(hit);
      }
    }
    for (const pr of prologues) {
      for (const sc of Object.values(pr.scenes || {})) {
        const hit = resolveArt([sc.id, pr.id]);
        if (hit) used.add(hit);
      }
    }
    const appSrc = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
    const portraitTable = appSrc.match(/var PORTRAIT_ART = \{([^}]*)\}/);
    const portraitArt = {};
    if (portraitTable) {
      for (const pair of portraitTable[1].matchAll(/(\w+)\s*:\s*"([^"]+)"/g)) portraitArt[pair[1]] = pair[2];
    } else {
      err("app.js: PORTRAIT_ART table not found (art usage check)");
    }
    const MOODS_OK = new Set(["calm", "intense", "battleworn"]);
    const markedPortraits = new Set();
    const walkSay = (node) => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) { node.forEach(walkSay); return; }
      if (node.t === "say" && node.who) {
        const mood = MOODS_OK.has(node.mood) ? node.mood : "calm";
        const base = portraitArt[node.who];
        if (base) markedPortraits.add(base + "_" + mood + ".jpg");
      }
      for (const k of Object.keys(node)) walkSay(node[k]);
    };
    walkSay({ chapters, prologues });
    for (const name of portraitFiles) if (markedPortraits.has(name)) used.add("portraits/" + name);
    // Custom art references wired in app.js (e.g. composite images).
    for (const m of appSrc.matchAll(/art\/([A-Za-z0-9_\-]+)/g)) {
      const hit = resolveArt([m[1]]);
      if (hit) used.add(hit);
    }
    for (const name of artFiles) if (!used.has(name)) err(`art file is never used in the game: art/${name}`);
    for (const name of portraitFiles) if (!used.has("portraits/" + name)) err(`portrait is never used in the game: art/portraits/${name}`);
    note(`art usage: ${used.size} of ${artFiles.size + portraitFiles.length} image files are used by scenes, chapters, prologues, or dialogue`);
  }
}

// ---------- report ----------
const report = [];
report.push("=== WATCHTOWER PROTOCOL — CAMPAIGN VERIFICATION ===");
for (const n of notes) report.push("  · " + n);
report.push(`\nErrors: ${errors.length}`);
for (const e of errors) report.push("  [ERROR] " + e);
report.push(`\nWarnings: ${warnings.length}`);
for (const w of warnings.slice(0, 60)) report.push("  [WARN] " + w);
if (warnings.length > 60) report.push(`  … and ${warnings.length - 60} more warnings`);
report.push(errors.length === 0 ? "\nRESULT: PASS — all static campaign checks passed." : "\nRESULT: FAIL");
console.log(report.join("\n"));
process.exit(errors.length === 0 ? 0 : 1);
