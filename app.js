/* Watchtower Protocol — game engine.
   Consumes window.WP_DATA (data/prologues.js + data/ch*.js) and saves to localStorage
   under the existing key "dc_rpg_polarity_v1". Existing save-state keys are preserved:
   sceneId, hp, maxHp, surges, maxSurges, leagueTrust, nightwingBond, powerTier, stats,
   lantern, log. New keys are added alongside them. */
(function () {
  "use strict";

  var SAVE_KEY = "dc_rpg_polarity_v1";
  var DATA = window.WP_DATA || { chapters: [], prologues: [] };
  function flatten(list) {
    var out = [];
    (list || []).forEach(function (x) { if (Array.isArray(x)) out.push.apply(out, x); else if (x) out.push(x); });
    return out;
  }
  DATA.chapters = flatten(DATA.chapters).sort(function (a, b) { return a.num - b.num; });
  DATA.prologues = flatten(DATA.prologues);

  var STATS = ["Impact", "Reflex", "Resilience", "Tactics", "Composure", "Clout"];
  var STAT_HINT = { Impact: "STR", Reflex: "DEX", Resilience: "CON", Tactics: "INT", Composure: "WIS", Clout: "CHA" };
  var STAT_BLURB = {
    Impact: "Punch, lift, rip doors", Reflex: "Parkour, dodge, stealth",
    Resilience: "Tank hits, keep HP", Tactics: "Patterns, gadgets, hacks",
    Composure: "Resist fear, stay calm", Clout: "Talk, intimidate, lead"
  };
  var COLORS = ["Green", "Blue", "Yellow", "Red", "Indigo", "Orange", "Violet"];
  var COLOR_INFO = {
    Green: { aspect: "Willpower" }, Blue: { aspect: "Hope" }, Indigo: { aspect: "Compassion" },
    Violet: { aspect: "Love" }, Yellow: { aspect: "Fear" }, Red: { aspect: "Rage" }, Orange: { aspect: "Avarice" }
  };
  var TEMPER_ORDER = {
    Paragon: ["Blue", "Green", "Indigo", "Violet"],
    Pragmatist: ["Green", "Orange", "Violet"],
    Ruthless: ["Yellow", "Red", "Orange"]
  };
  var PATCH_UP = 1; // HP regained at each chapter start (between-mission patch-up)

  var ORIGINS = [
    { name: "Alien Relic", flag: "relic", tagline: "Wrong Place, Wrong Cargo", desc: "A dead-looking off-world slab fuses to you at Berth 7. Dick and Bruce find you before the buyers do." },
    { name: "Lab Accident", flag: "lab", tagline: "Night Shift Cleanup", desc: "A containment line blows in Sub-Level 2. Your powers wake up keeping you alive." },
    { name: "Metagene", flag: "metagene", tagline: "No One Else Was Coming", desc: "A jammed fire escape and a trapped neighbor crack your metagene open." }
  ];

  var ARCHETYPES = {
    "Radiation / Spectrum Control": { powerStats: ["Composure", "Tactics"], signature: "Red Shift / Solar Flare", desc: "Bend light and radiation. Blind, shield, or go solar." },
    "Magnetism": { powerStats: ["Impact", "Tactics"], signature: "Magnetic Surge", desc: "Pull, push, and warp ferrous metal." },
    "Gravity / Telekinesis": { powerStats: ["Composure"], signature: "Gravity Well", desc: "Bend local gravity. Pin foes or glide." },
    "Density Shifting": { powerStats: ["Resilience"], signature: "Ghost Drop", desc: "Phase through walls and bullets, or go immovable." },
    "Bio-Signal / Neural Static": { powerStats: ["Tactics"], signature: "Neural Jam", desc: "Twitch nerves and freeze muscles without a punch." },
    "Thermal / Heat Siphon": { powerStats: ["Resilience"], signature: "Flash Freeze / Meltdown", desc: "Drain and dump heat. Freeze engines or blast." },
    "Elasticity / Kinetic Rubber": { powerStats: ["Reflex"], signature: "Slingshot Counter", desc: "Stretch, rebound, and return force." },
    "Sonic / Resonance Pulse": { powerStats: ["Composure"], signature: "Harmonic Shatter", desc: "Control sound. Shatter armor from inside." }
  };

  var ARRAY_TOKENS = [
    { id: "p3", label: "+3", v: 3 }, { id: "p2", label: "+2", v: 2 },
    { id: "p1a", label: "+1", v: 1 }, { id: "p1b", label: "+1", v: 1 },
    { id: "z", label: "0", v: 0 }, { id: "m1", label: "−1", v: -1 }
  ];
  var DEFAULT_ASSIGN = { Impact: "p3", Tactics: "p2", Reflex: "p1a", Resilience: "p1b", Composure: "z", Clout: "m1" };

  var FLAG_META = {
    // Casualties & injuries
    clerk_critical: { kind: "casualty", ch: 1, label: "Corner-store clerk left in critical condition" },
    dockworker_dead: { kind: "casualty", ch: 2, label: "Harbor dockworker killed by the cobalt arc" },
    narrows_casualties: { kind: "casualty", ch: 3, label: "Narrows commuters lost in the fear-gas stampede" },
    clinic_loss: { kind: "casualty", ch: 3, label: "East End clinic lost ventilators" },
    nml_casualty: { kind: "casualty", ch: 4, label: "East End clinic patient lost in the breach" },
    alfred_hurt: { kind: "casualty", ch: 5, label: "Alfred Pennyworth injured by the Talon" },
    ch6_railyard_casualty: { kind: "casualty", ch: 6, label: "Rail-yard dockworker caught in the sting" },
    ch7_contact_hurt: { kind: "casualty", ch: 7, label: "Old-neighborhood contact hurt by debris" },
    ch8_hub_casualty: { kind: "casualty", ch: 8, label: "Transit Hub commuters hit by shrapnel" },
    ch9_plaza_casualty: { kind: "casualty", ch: 9, label: "Downtown Plaza crowd caught in the blast" },
    ch10_dome_casualty: { kind: "casualty", ch: 10, label: "Metropolis street shelter hit under the dome" },
    ch12_grid_casualty: { kind: "casualty", ch: 12, label: "Utility crew hurt by the grid overload" },
    ch13_bridge_casualty: { kind: "casualty", ch: 13, label: "Bridge crew caught in the Cold/Speed fight" },
    ch14_grodd_casualty: { kind: "casualty", ch: 14, label: "Tunnel crew hurt in the psychic undertow" },
    ch15_depot_casualty: { kind: "casualty", ch: 15, label: "Depot crew caught in the temporal arc" },
    ch16_museum_casualty: { kind: "casualty", ch: 16, label: "Museum guards hurt in the Cheetah raid" },
    ch17_border_casualty: { kind: "casualty", ch: 17, label: "Amazon border guard hurt at the causeway" },
    ch18_temple_casualty: { kind: "casualty", ch: 18, label: "Temple guard hurt in the Ares breach" },
    ch19_outpost_casualty: { kind: "casualty", ch: 19, label: "Outpost divers lost in Manta's strike" },
    ch20_council_casualty: { kind: "casualty", ch: 20, label: "Atlantean council guard hurt in the breach" },
    ch21_trench_casualty: { kind: "casualty", ch: 21, label: "Trench salvage crew caught in the swarm" },
    ch22_airfield_casualty: { kind: "casualty", ch: 22, label: "Ferris Airfield ground crew hurt" },
    ch23_pier_casualty: { kind: "casualty", ch: 23, label: "Seawall bystanders hit by falling stone" },
    ch24_airspace_casualty: { kind: "casualty", ch: 24, label: "Airliner forced down off Coast City" },
    ch25_deck_casualty: { kind: "casualty", ch: 25, label: "Watchtower technicians hurt by the relay arc" },
    ch26_spine_casualty: { kind: "casualty", ch: 26, label: "Watchtower engineer lost in the boarding breach" },
    ch27_orbit_casualty: { kind: "casualty", ch: 27, label: "Orbital evacuation crew caught in the debris" },
    ch28_stage_casualty: { kind: "casualty", ch: 28, label: "Stage audience hurt by falling rigging" },
    ch29_bayou_casualty: { kind: "casualty", ch: 29, label: "Bayou guide lost to the synthetic blight" },
    ch31_ring_casualty: { kind: "casualty", ch: 31, label: "Evacuation crew lost at the Boom Tube rim" },
    ch32_ally_casualty: { kind: "casualty", ch: 32, label: "Allied strike team lost against Darkseid" },

    // Intel & flags
    ch2_boat_beacon: { kind: "intel", ch: 2, label: "Bat-tracer planted on the courier boat" },
    ch4_beacon_live: { kind: "intel", ch: 4, label: "Left a supply-drop beacon live" },
    ch6_traced_drop: { kind: "intel", ch: 6, label: "Pulled Jason's dead-drop frequency" },
    ch8_relay_mapped: { kind: "intel", ch: 8, label: "Mapped the transit-hub relay pattern" },
    ch9_power_line_spotted: { kind: "intel", ch: 9, label: "Spotted the hidden plaza power line" },
    ch9_collar_mapped: { kind: "intel", ch: 9, label: "Mapped Metallo's Kryptonite collar" },
    ch10_tether_mapped: { kind: "intel", ch: 10, label: "Mapped the Brainiac probe tether" },
    ch10_node_spoofed: { kind: "intel", ch: 10, label: "Spoofed the collector node" },
    ch11_echo_spotted: { kind: "intel", ch: 11, label: "Spotted the Watchtower relay echo" },
    ch12_ras_trace: { kind: "intel", ch: 12, label: "Preserved Ra's al Ghul's cold-storage trace" },
    ch13_grid_mapped: { kind: "intel", ch: 13, label: "Mapped the Rogues' three-block grid" },
    ch14_relay_traced: { kind: "intel", ch: 14, label: "Traced Grodd's relay harmonics" },
    ch15_rig_spotted: { kind: "intel", ch: 15, label: "Spotted the tachyon rig trigger" },
    ch16_vault_read: { kind: "intel", ch: 16, label: "Read the museum vault seal" },
    ch16_collar_cracked: { kind: "intel", ch: 16, label: "Cracked Cheetah's collar signal" },
    ch17_beacon_spotted: { kind: "intel", ch: 17, label: "Spotted the border breaker beacon" },
    ch17_buoy_mapped: { kind: "intel", ch: 17, label: "Mapped the Themyscira buoy line" },
    ch18_spike_spotted: { kind: "intel", ch: 18, label: "Spotted the bronze spike relay" },
    ch18_relay_cut: { kind: "intel", ch: 18, label: "Cut Ares's war relay" },
    ch19_ping_mapped: { kind: "intel", ch: 19, label: "Mapped the Trench salvage pings" },
    ch19_divers_cut: { kind: "intel", ch: 19, label: "Cut Manta's diver line" },
    ch20_council_swayed: { kind: "intel", ch: 20, label: "Swayed the Atlantean council" },
    ch20_gate_mapped: { kind: "intel", ch: 20, label: "Mapped the Atlantis gate path" },
    ch21_vault_mapped: { kind: "intel", ch: 21, label: "Mapped the Alloy Vault depth" },
    ch22_probe_tracked: { kind: "intel", ch: 22, label: "Tracked the Qwardian probe" },
    ch23_pylon_mapped: { kind: "intel", ch: 23, label: "Mapped the suppression pylon" },
    ch24_beacon_mapped: { kind: "intel", ch: 24, label: "Mapped the Reach command beacon" },
    ch25_vector_locked: { kind: "intel", ch: 25, label: "Locked the four-trail vector" },
    ch25_override_mapped: { kind: "intel", ch: 25, label: "Mapped the dormant override kill-frequency" },
    ch26_vector_mapped: { kind: "intel", ch: 26, label: "Mapped the invasion command vector" },
    ch27_gap_mapped: { kind: "intel", ch: 27, label: "Mapped the command-beacon gap" },
    ch28_seam_mapped: { kind: "intel", ch: 28, label: "Mapped the reality seam" },
    ch29_blight_spotted: { kind: "intel", ch: 29, label: "Spotted the synthetic blight in the Green" },
    ch30_echo_read: { kind: "intel", ch: 30, label: "Read the Order echo before sealing" },
    ch30_loud_seal: { kind: "intel", ch: 30, label: "Sealed the breach quietly" },
    ch31_anchors_mapped: { kind: "intel", ch: 31, label: "Mapped the Boom Tube anchors" },
    ch32_omega_mapped: { kind: "intel", ch: 32, label: "Mapped Darkseid's Omega Beam telemetry" },
    ch33_backdoor_spotted: { kind: "intel", ch: 33, label: "Spotted the Reach's backdoor trap" },

    // Secrets kept (Ch 11 Bruce Trust Audit)
    "secrets.ch1_hid_flicker": { kind: "secret", ch: 1, label: "Hid that the jammer made your powers flicker" },
    "secrets.ch2_hid_core_match": { kind: "secret", ch: 2, label: "Hid that the cobalt core locked onto your signature" }
  };

  var OLD_SCENES = { ch1_intro: "ch1_s1", ch1_beacon: "ch1_s2", ch1_aftermath: "ch1_s3", ch2_watchtower: "ch2_s1", slice_end: "ch2_s4" };

  // -----------------------------------------------------------------------------------
  // Indexes & state
  // -----------------------------------------------------------------------------------
  var SCENE_INDEX = {};
  var CHAPTER_BY_NUM = {};
  var PROLOGUE_BY_ORIGIN = {};
  DATA.chapters.forEach(function (ch) {
    CHAPTER_BY_NUM[ch.num] = ch;
    Object.keys(ch.scenes).forEach(function (k) { SCENE_INDEX[k] = { scene: ch.scenes[k], chapter: ch, prologue: null }; });
  });
  DATA.prologues.forEach(function (pr) {
    PROLOGUE_BY_ORIGIN[pr.origin] = pr;
    Object.keys(pr.scenes).forEach(function (k) { SCENE_INDEX[k] = { scene: pr.scenes[k], chapter: null, prologue: pr }; });
  });

  function freshState() {
    return {
      // existing keys (kept with the same names/types)
      sceneId: "pro_relic_1", hp: 12, maxHp: 12, surges: 2, maxSurges: 2,
      leagueTrust: 25, nightwingBond: 50, powerTier: 1,
      stats: { Impact: 0, Reflex: 0, Resilience: 0, Tactics: 0, Composure: 0, Clout: 0 },
      lantern: { Green: 0, Blue: 0, Yellow: 0, Red: 0, Indigo: 0, Orange: 0, Violet: 0 },
      log: [],
      // campaign additions
      created: false,
      profile: { heroName: "", civilianName: "", origin: "", archetype: "", originFlag: "" },
      temperament: { Paragon: 0, Pragmatist: 0, Ruthless: 0 },
      flags: {},
      secrets: { ch1_hid_flicker: false, ch2_hid_core_match: false },
      lockedRing: null, ringOverride: false, ringInfo: null, ringAccepted: false,
      ending: null, ledger: null,
      chapterNum: 0, prevSceneId: null,
      activeMods: [], hpDelay: [], requireSurge: [],
      s3Opening: { bonus: 0, dc: 0 }, suppressB3: false,
      entered: {}, improvUsed: {}, pendingOffer: null, tierNotice: null, patchNotice: null
    };
  }

  function uiState() { return { banner: null, useSurge: false, improvPrompt: false }; }

  var state = loadState();
  var ui = uiState();

  function loadState() {
    try {
      var raw = null;
      try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { raw = null; }
      if (raw) {
        var saved = JSON.parse(raw);
        if (saved && typeof saved === "object") return migrate(saved);
      }
    } catch (e) { /* ignore corrupt saves */ }
    return freshState();
  }

  function migrate(saved) {
    var base = freshState();
    var s = {};
    Object.keys(base).forEach(function (k) { s[k] = (k in saved) ? saved[k] : base[k]; });
    s.stats = Object.assign({}, base.stats, saved.stats || {});
    s.lantern = Object.assign({}, base.lantern, saved.lantern || {});
    s.profile = Object.assign({}, base.profile, saved.profile || {});
    s.temperament = Object.assign({}, base.temperament, saved.temperament || {});
    s.secrets = Object.assign({}, base.secrets, saved.secrets || {});
    s.flags = Object.assign({}, saved.flags || {});
    s.s3Opening = Object.assign({}, base.s3Opening, saved.s3Opening || {});
    s.entered = Object.assign({}, saved.entered || {});
    s.improvUsed = Object.assign({}, saved.improvUsed || {});
    if (!Array.isArray(s.log)) s.log = [];
    if (!Array.isArray(s.activeMods)) s.activeMods = [];
    if (!Array.isArray(s.hpDelay)) s.hpDelay = [];
    if (!Array.isArray(s.requireSurge)) s.requireSurge = [];
    if (typeof saved.created === "undefined") {
      if (saved.sceneId && OLD_SCENES[saved.sceneId]) {
        // Legacy vertical-slice save from the earlier build: keep meters, continue at the mapped scene.
        s.created = true;
        s.profile = Object.assign({}, s.profile, { heroName: "Polarity", civilianName: "Marcus Vance", origin: "Alien Relic", archetype: "Magnetism", originFlag: "relic" });
        s.flags = Object.assign({ origin: "relic" }, s.flags);
        s.sceneId = OLD_SCENES[saved.sceneId];
        var legacyCh = /^ch(\d+)_/.exec(s.sceneId);
        s.chapterNum = legacyCh ? Number(legacyCh[1]) : 1;
      } else {
        s.created = false;
      }
    }
    if (s.created) {
      if (!SCENE_INDEX[s.sceneId]) {
        var po = PROLOGUE_BY_ORIGIN[s.profile.origin] || DATA.prologues[0];
        s.sceneId = po ? po.start : "ch1_s1";
      }
      if (!ARCHETYPES[s.profile.archetype]) s.profile.archetype = "Magnetism";
    }
    return s;
  }

  function saveState() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable */ }
  }

  // -----------------------------------------------------------------------------------
  // Utility
  // -----------------------------------------------------------------------------------
  function $(id) { return document.getElementById(id); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function signed(n) { return (n >= 0 ? "+" : "") + n; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function d20() { return Math.floor(Math.random() * 20) + 1; }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function scrollTop() { try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (e) { window.scrollTo(0, 0); } }
  function logPush(text) {
    state.log.unshift(text);
    if (state.log.length > 80) state.log.length = 80;
  }
  function getRef(id) { return SCENE_INDEX[id] || null; }
  function arch() { return ARCHETYPES[state.profile.archetype] || ARCHETYPES["Magnetism"]; }
  function powerStats() { return arch().powerStats; }
  function bestPowerMod() {
    var ps = powerStats(); var best = ps[0]; var bv = -99;
    ps.forEach(function (s) { var v = Number(state.stats[s] || 0); if (v > bv) { bv = v; best = s; } });
    return { stat: best, mod: bv === -99 ? 0 : bv };
  }
  function powerSaveDc() { return 10 + bestPowerMod().mod + Number(state.powerTier || 1); }
  function flawStat() {
    var out = "Clout";
    STATS.forEach(function (s) { if (Number(state.stats[s]) === -1) out = s; });
    return out;
  }
  function getFlag(name) {
    if (name.indexOf("secrets.") === 0) return !!state.secrets[name.slice(8)];
    return !!state.flags[name];
  }
  function condMet(w) {
    if (!w) return true;
    if (w.origin) return state.profile.origin === w.origin;
    if (w.flag) return !!state.flags[w.flag];
    if (w.secret) return !!state.secrets[w.secret];
    if (w.anySecrets) return w.anySecrets.some(function (s) { return !!state.secrets[s]; });
    if (w.anyFlags) return w.anyFlags.some(function (f) { return !!state.flags[f]; });
    return false;
  }
  function scopeOf(scene) {
    var n = String(scene.num || "1");
    if (n === "3A" || n === "3B" || n === "3") return "S3";
    return "S" + n;
  }
  function scopeLabel(scope) {
    if (scope === "next") return "next";
    return "Scene " + String(scope).replace("S", "");
  }
  function statLabelFor(stats) {
    if (!stats || stats.indexOf("*") >= 0) return "";
    return stats.map(function (s) { return s === "POWER" ? "Power" : s; }).join("/");
  }
  function statsMatch(modStats, stat) {
    if (!modStats || !modStats.length) return false;
    if (modStats.indexOf("*") >= 0) return true;
    if (modStats.indexOf(stat) >= 0) return true;
    if (modStats.indexOf("POWER") >= 0 && powerStats().indexOf(stat) >= 0) return true;
    return false;
  }
  function dominantTemperament(t, neutralIfZero) {
    var p = Number(t.Paragon || 0), g = Number(t.Pragmatist || 0), r = Number(t.Ruthless || 0);
    if (p === 0 && g === 0 && r === 0) return neutralIfZero ? null : "Paragon";
    if (p >= g && p >= r) return "Paragon";
    if (g >= r) return "Pragmatist";
    return "Ruthless";
  }

  // -----------------------------------------------------------------------------------
  // Check math & effects
  // -----------------------------------------------------------------------------------
  function normalizeCheck(check) {
    if (!check) return null;
    var out = [];
    function add(rawStat, dc) {
      if (rawStat === "POWER") {
        powerStats().forEach(function (ps) { out.push({ stat: ps, dc: dc }); });
      } else {
        out.push({ stat: rawStat, dc: dc });
      }
    }
    if (check.any) {
      check.any.forEach(function (alt) { (alt.stats || []).forEach(function (st) { add(st, alt.dc); }); });
    } else {
      (check.stats || []).forEach(function (st) { add(st, check.dc); });
    }
    var seen = {};
    return out.filter(function (o) {
      var k = o.stat + "|" + o.dc;
      if (seen[k]) return false;
      seen[k] = true;
      return true;
    });
  }

  function byScore(a, b) {
    var sa = a.mod - a.dc, sb = b.mod - b.dc;
    if (sb !== sa) return sb - sa;
    return b.mod - a.mod;
  }

  function adjustedOptions(check, scope, applyOpening) {
    var base = normalizeCheck(check) || [];
    return base.map(function (o) {
      var mod = Number(state.stats[o.stat] != null ? state.stats[o.stat] : 0);
      var dc = Number(o.dc);
      state.activeMods.forEach(function (m) {
        if (m.scope !== scope && m.scope !== "next") return;
        if (!statsMatch(m.stats, o.stat)) return;
        if (m.kind === "bonus") mod += m.delta;
        else if (m.kind === "dc") dc += m.delta;
      });
      if (applyOpening && scope === "S3" && state.s3Opening) {
        mod += Number(state.s3Opening.bonus || 0);
        dc += Number(state.s3Opening.dc || 0);
      }
      return { stat: o.stat, dc: dc, mod: mod };
    });
  }

  function optionLocked(option, scope) {
    if (!option.check) return false;
    if (ui.useSurge && state.surges > 0) return false;
    var norm = normalizeCheck(option.check) || [];
    if (!norm.length) return false;
    var locks = (state.requireSurge || []).filter(function (r) { return r.scope === scope; });
    if (!locks.length) return false;
    return norm.every(function (o) {
      return locks.some(function (l) { return statsMatch(l.stats, o.stat); });
    });
  }

  function consumeNextMods(stat) {
    state.activeMods = state.activeMods.filter(function (m) {
      if (m.scope !== "next") return true;
      // A next-check modifier is consumed by the next check whose stat it matches.
      return !statsMatch(m.stats, stat);
    });
  }

  function rollCheck(chosen, advantage) {
    var r1 = d20();
    var rolls = [r1];
    var kept = r1;
    if (advantage) {
      var r2 = d20();
      rolls.push(r2);
      kept = Math.max(r1, r2);
    }
    var crit = kept === 20;
    var fumble = kept === 1;
    var total = kept + chosen.mod;
    var passed = crit ? true : (fumble ? false : total >= chosen.dc);
    return { rolls: rolls, kept: kept, total: total, dc: chosen.dc, mod: chosen.mod, stat: chosen.stat, passed: passed, crit: crit, fumble: fumble };
  }

  function rollSentence(res, advantage) {
    var rollPart = advantage ? "Adv [" + res.rolls.join(", ") + "] → " + res.kept : "d20 (" + res.kept + ")";
    return rollPart + " + " + res.stat + " (" + signed(res.mod) + ") = " + res.total + " vs DC " + res.dc + ".";
  }

  function applyFx(fx, source) {
    var notes = [];
    if (!fx) return notes;
    if (fx.hp) {
      state.hp = clamp(state.hp + fx.hp, 0, state.maxHp);
      notes.push(signed(fx.hp) + " HP");
    }
    if (fx.trust) {
      state.leagueTrust = clamp(state.leagueTrust + fx.trust, 0, 100);
      notes.push(signed(fx.trust) + "% League Trust");
    }
    if (fx.bond) {
      state.nightwingBond = clamp(state.nightwingBond + fx.bond, 0, 100);
      notes.push(signed(fx.bond) + "% Nightwing's Bond");
    }
    if (fx.lantern) {
      Object.keys(fx.lantern).forEach(function (k) {
        state.lantern[k] = (state.lantern[k] || 0) + fx.lantern[k];
        notes.push(signed(fx.lantern[k]) + " " + k);
      });
    }
    if (fx.temper) {
      Object.keys(fx.temper).forEach(function (k) {
        state.temperament[k] = (state.temperament[k] || 0) + fx.temper[k];
        notes.push(signed(fx.temper[k]) + " " + k);
      });
    }
    if (fx.flags) {
      Object.keys(fx.flags).forEach(function (k) {
        state.flags[k] = true;
        notes.push("Flag: " + k);
      });
    }
    if (fx.secrets) {
      Object.keys(fx.secrets).forEach(function (k) {
        state.secrets[k] = true;
        notes.push("Secret kept: " + k);
      });
    }
    if (fx.tier && Number(fx.tier) > Number(state.powerTier)) {
      setTier(Number(fx.tier));
      notes.push("Power Control Tier " + fx.tier);
    }
    if (fx.ringBoost) {
      if (state.lockedRing) {
        state.lantern[state.lockedRing] = (state.lantern[state.lockedRing] || 0) + fx.ringBoost;
        notes.push("+" + fx.ringBoost + " " + state.lockedRing);
      }
    }
    if (fx.bonus) {
      fx.bonus.forEach(function (b) {
        state.activeMods.push({ kind: "bonus", scope: b.scope, stats: b.stats, delta: b.delta, source: source });
        notes.push(signed(b.delta) + " " + (b.stats.indexOf("*") >= 0 ? "" : statLabelFor(b.stats) + " ") + "check" + (b.scope === "next" ? " (next)" : " (" + scopeLabel(b.scope) + ")"));
      });
    }
    if (fx.dc) {
      fx.dc.forEach(function (b) {
        state.activeMods.push({ kind: "dc", scope: b.scope, stats: b.stats, delta: b.delta, source: source });
        notes.push("+" + b.delta + " DC " + (b.stats.indexOf("*") >= 0 ? "" : statLabelFor(b.stats) + " ") + (b.scope === "next" ? "next check" : scopeLabel(b.scope) + " check"));
      });
    }
    if (fx.hpDelay) {
      fx.hpDelay.forEach(function (d) {
        state.hpDelay.push({ scope: d.scope, delta: d.delta, source: source });
        notes.push(signed(d.delta) + " HP from " + scopeLabel(d.scope));
      });
    }
    if (fx.requireSurge) {
      fx.requireSurge.forEach(function (r) {
        state.requireSurge.push({ scope: r.scope, stats: r.stats, source: source });
        notes.push("Power/Impact checks in " + scopeLabel(r.scope) + " need a Surge");
      });
    }
    if (fx.clearB3) {
      state.suppressB3 = true;
      if (state.s3Opening) state.s3Opening.dc = 0;
      notes.push("Scene 3B penalty removed");
    }
    if (fx.clearFlaw) {
      var cf = fx.clearFlaw;
      state.activeMods = state.activeMods.filter(function (m) { return !(m.source === "flaw" && (m.scope === cf || m.scope === "next")); });
      state.hpDelay = state.hpDelay.filter(function (d) { return !(d.source === "flaw" && d.scope === cf); });
      state.requireSurge = state.requireSurge.filter(function (r) { return !(r.source === "flaw" && r.scope === cf); });
      notes.push("Signature Flaw penalty (" + scopeLabel(cf) + " and next check) removed");
    }
    return notes;
  }

  function fxSummary(fx) {
    if (!fx) return "";
    var parts = [];
    if (fx.hp) parts.push(signed(fx.hp) + " HP");
    if (fx.trust) parts.push(signed(fx.trust) + "% League Trust");
    if (fx.bond) parts.push(signed(fx.bond) + "% Nightwing's Bond");
    if (fx.lantern) Object.keys(fx.lantern).forEach(function (k) { parts.push(signed(fx.lantern[k]) + " " + k); });
    if (fx.temper) Object.keys(fx.temper).forEach(function (k) { parts.push(signed(fx.temper[k]) + " " + k); });
    if (fx.flags) Object.keys(fx.flags).forEach(function (k) { parts.push("Flag: " + k); });
    if (fx.secrets) Object.keys(fx.secrets).forEach(function (k) { parts.push("Secret: " + k); });
    if (fx.tier) parts.push("Power Tier " + fx.tier);
    if (fx.ringBoost) parts.push("+" + fx.ringBoost + " " + (state.lockedRing || "Ring"));
    if (fx.bonus) fx.bonus.forEach(function (b) {
      parts.push(signed(b.delta) + " " + (b.stats.indexOf("*") >= 0 ? "" : statLabelFor(b.stats) + " ") + (b.scope === "next" ? "next check" : scopeLabel(b.scope) + " check"));
    });
    if (fx.dc) fx.dc.forEach(function (b) {
      parts.push("+" + b.delta + " DC " + (b.stats.indexOf("*") >= 0 ? "" : statLabelFor(b.stats) + " ") + (b.scope === "next" ? "next check" : scopeLabel(b.scope) + " check"));
    });
    if (fx.hpDelay) fx.hpDelay.forEach(function (d) { parts.push(signed(d.delta) + " HP from " + scopeLabel(d.scope)); });
    if (fx.requireSurge) fx.requireSurge.forEach(function (r) { parts.push("Needs a Surge in " + scopeLabel(r.scope)); });
    if (fx.clearB3) parts.push("Removes Scene 3B penalty");
    if (fx.clearFlaw) parts.push("Removes flaw penalty");
    return parts.join(" · ");
  }

  function setTier(n) {
    if (n > Number(state.powerTier || 1)) {
      state.powerTier = n;
      state.tierNotice = { sceneId: state.sceneId, tier: n, text: "Power Control Tier " + n + " unlocked — +" + (n - 1) + " to Power Save DC and upgraded signature control." };
      logPush("Power Control Tier " + n + " unlocked.");
    }
  }

  // -----------------------------------------------------------------------------------
  // Scene entry / navigation
  // -----------------------------------------------------------------------------------
  function resetMission() {
    state.surges = state.maxSurges; // only Surges refill between missions; HP persists
    state.activeMods = [];
    state.hpDelay = [];
    state.requireSurge = [];
    state.s3Opening = { bonus: 0, dc: 0 };
    state.suppressB3 = false;
    state.improvUsed = {};
    state.pendingOffer = null;
    state.tierNotice = null;
    state.patchNotice = null;
    ui.useSurge = false;
    ui.improvPrompt = false;
  }

  function startChapter(ch) {
    state.chapterNum = ch.num;
    resetMission();
    // Between missions you patch up: a small fixed recovery keeps HP meaningful through Chapter 33.
    var before = state.hp;
    state.hp = clamp(state.hp + PATCH_UP, 0, state.maxHp);
    if (state.hp > before) state.patchNotice = { sceneId: state.sceneId, amount: state.hp - before, text: "Between missions you patch up: +" + (state.hp - before) + " HP." };
    logPush("=== Chapter " + ch.num + ": " + ch.title + " ===");
    if (state.patchNotice) logPush(state.patchNotice.text);
  }

  function startPrologue(pr) {
    state.chapterNum = 0;
    state.flags.origin = pr.originFlag;
    state.profile.originFlag = pr.originFlag;
    resetMission();
    logPush("=== Origin Prologue: " + pr.title + " (" + pr.origin + ") ===");
  }

  function applyHpDelay(sc) {
    var scope = scopeOf(sc);
    var keep = [];
    (state.hpDelay || []).forEach(function (d) {
      if (d.scope === scope) {
        state.hp = clamp(state.hp + d.delta, 0, state.maxHp);
        logPush("Signature Flaw wears on you: " + signed(d.delta) + " HP (" + scopeLabel(scope) + ")");
      } else keep.push(d);
    });
    state.hpDelay = keep;
  }

  function enterCurrentScene() {
    var ref = getRef(state.sceneId);
    if (!ref) {
      var po = PROLOGUE_BY_ORIGIN[state.profile.origin] || DATA.prologues[0];
      state.sceneId = po ? po.start : (DATA.chapters[0] ? DATA.chapters[0].start : "ch1_s1");
      ref = getRef(state.sceneId);
      if (!ref) return;
    }
    if (ref.chapter) {
      if (state.chapterNum !== ref.chapter.num) startChapter(ref.chapter);
    } else if (ref.prologue) {
      if (state.chapterNum !== 0) startPrologue(ref.prologue);
    }
    var sc = ref.scene;
    if (!state.entered[sc.id]) {
      state.entered[sc.id] = true;
      if (ref.chapter) {
        if (sc.onEnter && sc.onEnter.tier) setTier(Number(sc.onEnter.tier));
        applyHpDelay(sc);
        if (sc.flaw) {
          var fv = sc.flaw.variants[flawStat()];
          if (fv) {
            var fn = applyFx(fv.fx || {}, "flaw");
            if (fn.length) logPush("Signature Flaw (" + flawStat() + " -1): " + fn.join(", "));
          }
        }
        (sc.blocks || []).forEach(function (b) {
          if (b.when && b.fx && condMet(b.when)) {
            var n = applyFx(b.fx, "cond");
            if (n.length) logPush("Carryover (" + sc.label + "): " + n.join(", "));
          }
        });
      }
      if (sc.ring) {
        if (!state.lockedRing) pickRing();
        state.ringAccepted = false;
      }
    }
    saveState();
  }

  function gotoScene(id) {
    if (state.sceneId && state.sceneId !== id) state.prevSceneId = state.sceneId;
    state.sceneId = id;
    state.pendingOffer = null;
    state.tierNotice = null;
    ui.useSurge = false;
    ui.improvPrompt = false;
    enterCurrentScene();
    saveState();
    render();
    scrollTop();
  }

  function navigateTo(target) {
    if (!target) { saveState(); render(); return; }
    if (target === "__next__") return advanceChapter();
    if (target === "__ledger__") return goLedger();
    gotoScene(target);
  }

  function advanceChapter() {
    var ch = CHAPTER_BY_NUM[state.chapterNum];
    if (!ch) { saveState(); render(); return; }
    if (ch.next === "__ledger__") return goLedger();
    gotoScene(ch.next);
  }

  function goLedger() {
    state.sceneId = "ch33_s3";
    state.pendingOffer = null;
    state.entered["ch33_s3"] = true;
    if (!state.ledger) state.ledger = buildLedger();
    saveState();
    render();
    scrollTop();
  }

  function continueAuto() {
    var ref = getRef(state.sceneId);
    if (!ref) return;
    var sc = ref.scene;
    var target = sc.autoNext;
    if (!target) return;
    if (target === "__next__") { ui.banner = null; advanceChapter(); return; }
    if (target === "__ledger__") { ui.banner = null; goLedger(); return; }
    var dest = getRef(target);
    if (dest && dest.scene.isShared3 && (sc.num === "3A" || sc.num === "3B")) {
      var hasBonus = (sc.blocks || []).some(function (b) { return b.t === "text" && !b.when && /^\(Bonus:/.test((b.text || "").trim()); });
      var hasPenalty = (sc.blocks || []).some(function (b) { return b.t === "text" && !b.when && /^\(Penalty:/.test((b.text || "").trim()); });
      state.s3Opening = {
        bonus: (sc.num === "3A" && hasBonus) ? 1 : 0,
        dc: (sc.num === "3B" && hasPenalty && !state.suppressB3) ? 1 : 0
      };
    }
    ui.banner = null;
    gotoScene(target);
  }

  // -----------------------------------------------------------------------------------
  // Ring selection (Chapter 23 · Section 4 rules + Section 34 script)
  // -----------------------------------------------------------------------------------
  function pickRing() {
    var max = -1;
    COLORS.forEach(function (c) { if ((state.lantern[c] || 0) > max) max = state.lantern[c] || 0; });
    var tied = COLORS.filter(function (c) { return (state.lantern[c] || 0) === max; });
    var dom = dominantTemperament(state.temperament, true);
    var color;
    if (tied.length === 1) {
      color = tied[0];
    } else {
      color = null;
      if (dom) color = TEMPER_ORDER[dom].filter(function (c) { return tied.indexOf(c) >= 0; })[0] || null;
      if (!color) color = COLORS.filter(function (c) { return tied.indexOf(c) >= 0; })[0];
    }
    state.lockedRing = color;
    state.ringInfo = { tied: tied.length > 1, candidates: tied, top: max, dominant: dom || "Neutral" };
    state.ringOverride = false;
    state.ringAccepted = false;
    logPush("Ring Selection: " + color + " ring chosen" + (tied.length > 1 && dom ? " (" + dom + " tie-breaker)" : "") + ".");
  }

  function ringLineFor(color, scene) {
    if (scene && scene.ring && scene.ring.lines && scene.ring.lines[color]) return scene.ring.lines[color];
    return "The " + color + " ring locks onto your hand.";
  }

  function acceptRing() {
    state.ringAccepted = true;
    logPush("Ring accepted: " + state.lockedRing + " (" + (COLOR_INFO[state.lockedRing] || {}).aspect + ").");
    saveState(); render();
  }

  function attemptRingOverride() {
    var ref = getRef(state.sceneId);
    var sc = ref ? ref.scene : null;
    var dc = (sc && sc.ring && sc.ring.overrideDc) || 14;
    var mod = Number(state.stats.Composure || 0);
    var roll = d20();
    var crit = roll === 20, fumble = roll === 1;
    var total = roll + mod;
    var passed = crit ? true : (fumble ? false : total >= dc);
    var old = state.lockedRing;
    if (passed) {
      state.lockedRing = "Green";
      state.ringOverride = true;
      state.ringAccepted = true;
      ui.banner = {
        title: "WILLPOWER OVERRIDE · SUCCESS · Composure Check (" + total + " vs DC " + dc + ")",
        detail: "d20 (" + roll + ") + Composure (" + signed(mod) + ") = " + total + ". You plant your feet against the pull and force your will straight through the light. The " + old + " urge burns away. Emerald hard-light locks around your knuckles. \"You have the ability to overcome great fear.\"",
        fx: "Locked Ring: Green (Willpower) — Green Willpower Override", fail: false, mixed: false
      };
      logPush("Ring Selection override: Composure PASS (" + total + " vs DC " + dc + ") — locked Green.");
    } else {
      state.ringAccepted = true;
      ui.banner = {
        title: "OVERRIDE FAILED · " + String(old).toUpperCase() + " LOCKS ON",
        detail: "d20 (" + roll + ") + Composure (" + signed(mod) + ") = " + total + " vs DC " + dc + ". Your hand shakes, but the ring's pull settles. " + ringLineFor(old, sc),
        fx: "Locked Ring stays " + old, fail: true, mixed: false
      };
      logPush("Ring Selection override: Composure FAIL (" + total + " vs DC " + dc + ") — locked " + old + ".");
    }
    saveState(); render(); scrollTop();
  }

  // -----------------------------------------------------------------------------------
  // Choices, improv, offers, endgames
  // -----------------------------------------------------------------------------------
  function checkBadge(option, scope, applyOpening) {
    if (!option.check) return { html: '<span class="dc-badge story">Story</span>' };
    var adj = adjustedOptions(option.check, scope, applyOpening).sort(byScore);
    if (!adj.length) return { html: '<span class="dc-badge story">Story</span>' };
    var uniq = [];
    adj.forEach(function (o) { if (!uniq.some(function (u) { return u.stat === o.stat && u.dc === o.dc; })) uniq.push(o); });
    var shown = uniq.slice(0, 2).map(function (o) { return o.stat + " " + signed(o.mod) + " · DC " + o.dc; }).join(" / ");
    return { html: '<span class="dc-badge">' + esc(shown) + "</span>" };
  }

  function chooseOption(option) {
    var ref = getRef(state.sceneId);
    if (!ref) return;
    var sc = ref.scene, ch = ref.chapter, scope = scopeOf(sc);
    if (optionLocked(option, scope)) return;
    ui.banner = null;

    var res = null, usedAdv = false, outcome = option.success, mixed = false, chosen = null;
    if (option.check) {
      var adj = adjustedOptions(option.check, scope, true).sort(byScore);
      if (!adj.length) { return; }
      chosen = adj[0];
      usedAdv = !!(ui.useSurge && state.surges > 0);
      if (usedAdv) state.surges -= 1;
      res = rollCheck(chosen, usedAdv);
      consumeNextMods(chosen.stat);
      if (scope === "S3" && state.s3Opening) { state.s3Opening.bonus = 0; state.s3Opening.dc = 0; }
      ui.useSurge = false;
      if (res.passed) outcome = option.success;
      else if (option.fail) outcome = option.fail;
      else { outcome = option.success; mixed = true; }
    }
    if (!outcome) outcome = option.success || { text: "", fx: {}, next: null };

    var notes = applyFx(outcome.fx || {}, "choice");
    var archClause = (outcome.arch && outcome.arch[state.profile.archetype]) ? outcome.arch[state.profile.archetype] : "";
    var outText = (outcome.text || "").trim();
    if (archClause) outText = (outText ? outText + " " : "") + archClause + ".";

    var tag = ch ? ("Ch " + ch.num) : "Prologue";
    if (res) {
      var title = mixed
        ? "MIXED RESULT · " + res.stat + " Check (" + res.total + " vs DC " + res.dc + ")"
        : (res.passed ? "SUCCESS" : "FAILURE") + " · " + res.stat + " Check (" + res.total + " vs DC " + res.dc + ")";
      var detail = rollSentence(res, usedAdv) + (res.crit ? " Critical Success!" : "") + (res.fumble ? " Critical Failure — Power Surge!" : "") + (outText ? " " + outText : "");
      ui.banner = { title: title, detail: detail, fx: notes.join(" · "), fail: !res.passed && !mixed, mixed: mixed };
      logPush(tag + " · " + option.label + ": " + (res.passed ? "PASS" : "FAIL") + " (" + res.total + " vs DC " + res.dc + ")" + (notes.length ? " → " + notes.join(", ") : ""));
    } else {
      if (outText || notes.length) ui.banner = { title: "CHOICE LOGGED · " + option.label, detail: outText, fx: notes.join(" · "), fail: false };
      logPush(tag + " · " + option.label + ": choice" + (notes.length ? " → " + notes.join(", ") : ""));
    }

    var sceneFallbackNext = sc.next || null;
    if (option.fail && res && !res.passed && outcome.offer && sc.counterOffer) {
      state.pendingOffer = { sceneId: sc.id, next: outcome.next || option.next || sceneFallbackNext || null, label: option.label };
      saveState(); render(); scrollTop();
      return;
    }

    var target = (outcome && outcome.next) || (option.success && option.success.next) || option.next || sceneFallbackNext;
    navigateTo(target);
  }

  function resolveImprov(mode) {
    var ref = getRef(state.sceneId);
    if (!ref) return;
    var sc = ref.scene, scope = scopeOf(sc), imp = improvFor(sc);
    if (!imp || state.improvUsed[sc.id]) return;
    ui.banner = null;

    if (mode === "cancel") { ui.improvPrompt = false; render(); return; }

    var passed = true, res = null, chosen = null, usedSurge = false;
    if (mode === "surge") {
      if (state.surges < (imp.surgeCost || 1)) return;
      state.surges -= (imp.surgeCost || 1);
      usedSurge = true;
    } else {
      if (imp.check) {
        var adj = adjustedOptions(imp.check, scope, false).sort(byScore);
        chosen = adj[0];
        res = rollCheck(chosen, false);
        consumeNextMods(chosen.stat);
        passed = res.passed;
      }
    }
    var notes = [];
    if (passed) notes = applyFx(imp.fx || {}, "improv");
    state.improvUsed[sc.id] = true;
    ui.improvPrompt = false;
    if (usedSurge) {
      ui.banner = { title: "TABLE-TALK / IMPROV · SURGE SPENT", detail: imp.desc, fx: notes.join(" · "), fail: false };
      logPush((ref.chapter ? "Ch " + ref.chapter.num : "Prologue") + " · " + sc.label + " · Table-Talk (Surge): " + notes.join(", "));
    } else if (res) {
      ui.banner = {
        title: (passed ? "IMPROV SUCCESS" : "IMPROV FAILED") + " · " + res.stat + " Check (" + res.total + " vs DC " + res.dc + ")",
        detail: rollSentence(res, false) + (passed ? " " + imp.desc : " The improvisation doesn't land cleanly. The moment closes."),
        fx: notes.join(" · "), fail: !passed, mixed: false
      };
      logPush((ref.chapter ? "Ch " + ref.chapter.num : "Prologue") + " · " + sc.label + " · Table-Talk: " + (passed ? "PASS" : "FAIL") + " (" + res.total + " vs DC " + res.dc + ")" + (notes.length ? " → " + notes.join(", ") : ""));
    }
    saveState(); render();
  }

  function resolveOffer(kind) {
    var ref = getRef(state.sceneId);
    if (!ref) return;
    var sc = ref.scene, o = sc.counterOffer, po = state.pendingOffer;
    if (!o || !po) return;
    var outcome = kind === "save" ? o.save : o.stand;
    if (!outcome) return;
    if (kind === "save") {
      if (state.surges < (outcome.surgeCost || 1)) return;
      state.surges -= (outcome.surgeCost || 1);
    }
    var notes = applyFx(outcome.fx || {}, "offer");
    ui.banner = {
      title: kind === "save" ? ("SURGE SPENT · " + o.kind + " Counter-Offer Saved") : ("ROLL STANDS · " + o.kind + " Consequence"),
      detail: outcome.text || "",
      fx: notes.join(" · "),
      fail: kind !== "save",
      mixed: false
    };
    logPush((ref.chapter ? "Ch " + ref.chapter.num : "Prologue") + " · " + sc.label + " · " + o.kind + " Counter-Offer: " + (kind === "save" ? "Surge spent" : "roll stands") + (notes.length ? " → " + notes.join(", ") : ""));
    var next = po.next;
    state.pendingOffer = null;
    navigateTo(next);
  }

  function chooseEndgame(e) {
    var ref = getRef(state.sceneId);
    if (!ref) return;
    var sc = ref.scene, scope = scopeOf(sc);
    ui.banner = null;
    var adj = adjustedOptions(e.check, scope, true).sort(byScore);
    var chosen = adj.length ? adj[0] : { stat: "Composure", dc: 13, mod: 0 };
    var usedAdv = !!(ui.useSurge && state.surges > 0);
    if (usedAdv) state.surges -= 1;
    var res = rollCheck(chosen, usedAdv);
    consumeNextMods(chosen.stat);
    ui.useSurge = false;
    state.ending = e.ending;
    state.ledger = buildLedger(e, res);
    ui.banner = {
      title: e.ending + " · " + (res.passed ? "SUCCESS" : "COMPLICATION") + " · " + res.stat + " Check (" + res.total + " vs DC " + res.dc + ")",
      detail: rollSentence(res, usedAdv) + (res.crit ? " Critical Success!" : "") + (res.fumble ? " Critical Failure — Power Surge!" : "") + " The choice is made. The ledger records it.",
      fx: "", fail: !res.passed, mixed: false
    };
    logPush("Ch 33 · Endgame chosen: " + e.label + " (" + (res.passed ? "clean" : "complication") + ")");
    state.pendingOffer = null;
    state.sceneId = "ch33_s3";
    state.entered["ch33_s3"] = true;
    saveState(); render(); scrollTop();
  }

  // -----------------------------------------------------------------------------------
  // Final ledger (Chapter 33)
  // -----------------------------------------------------------------------------------
  function buildLedger(endgame, roll) {
    var cas = [], intel = [], secrets = [];
    Object.keys(FLAG_META).forEach(function (key) {
      var m = FLAG_META[key];
      var entry = { key: key, label: m.label, ch: m.ch, on: getFlag(key) };
      if (m.kind === "casualty") cas.push(entry);
      else if (m.kind === "intel") intel.push(entry);
      else if (m.kind === "secret") secrets.push(entry);
    });
    return {
      ending: endgame ? endgame.ending : (state.ending || "THE WILDCARD"),
      endingLabel: endgame ? endgame.label : "",
      endingDesc: endgame ? endgame.desc : "",
      requirement: endgame ? endgame.requirement : "",
      epilogue: (endgame && endgame.outcomeBlocks) ? endgame.outcomeBlocks : [],
      rollPassed: roll ? !!roll.passed : null,
      heroName: state.profile.heroName, civilianName: state.profile.civilianName,
      origin: state.profile.origin, archetype: state.profile.archetype,
      lockedRing: state.lockedRing, ringOverride: !!state.ringOverride,
      powerTier: state.powerTier,
      leagueTrust: state.leagueTrust, nightwingBond: state.nightwingBond,
      temperament: { Paragon: state.temperament.Paragon, Pragmatist: state.temperament.Pragmatist, Ruthless: state.temperament.Ruthless },
      dominant: dominantTemperament(state.temperament, false),
      hp: state.hp, maxHp: state.maxHp, surges: state.surges,
      casualties: cas, intel: intel, secrets: secrets,
      flags: Object.assign({}, state.flags),
      savedAt: new Date().toISOString()
    };
  }

  function ledgerBlock() {
    var L = state.ledger || buildLedger(null, null);
    var wrap = el("div", "ledger-panel");
    wrap.appendChild(el("div", "ledger-title", "Final Campaign Ledger · Recorded in Save File"));
    var klass = L.ending === "THE PARAGON" ? "paragon" : L.ending === "THE THREAT" ? "threat" : "wildcard";
    wrap.appendChild(el("div", "ending-banner " + klass, "ENDING: " + L.ending));
    if (L.endingLabel) wrap.appendChild(el("div", "offer-sub", L.endingLabel + (L.endingDesc ? " — " + L.endingDesc : "")));

    // Epilogue from the chosen endgame
    if (L.epilogue && L.epilogue.length) {
      var epi = el("div", "", "");
      epi.style.display = "flex"; epi.style.flexDirection = "column"; epi.style.gap = "8px";
      L.epilogue.forEach(function (b) {
        if (b.t === "say") epi.appendChild(sayRow(b));
        else {
          var p = el("p", "narrative", b.text || "");
          if (b.kind === "epilogue") { p.style.color = "#8a2b0a"; p.style.fontWeight = "800"; }
          epi.appendChild(p);
        }
      });
      wrap.appendChild(epi);
    }

    var grid = el("div", "ledger-grid");
    function cell(k, v) {
      var c = el("div", "ledger-cell");
      c.appendChild(el("div", "lc-label", k));
      c.appendChild(el("div", "lc-val", v));
      grid.appendChild(c);
    }
    cell("Hero / Civilian", (L.heroName || "—") + " / " + (L.civilianName || "—"));
    cell("Origin", L.origin || "—");
    cell("Archetype", L.archetype || "—");
    cell("Locked Ring", (L.lockedRing || "—") + " (" + ((COLOR_INFO[L.lockedRing] || {}).aspect || "?") + ")" + (L.ringOverride ? " · override" : ""));
    cell("League Trust", L.leagueTrust + "%");
    cell("Nightwing's Bond", L.nightwingBond + "%");
    cell("Temperament", "P " + L.temperament.Paragon + " · Prag " + L.temperament.Pragmatist + " · R " + L.temperament.Ruthless + (L.dominant ? " (" + L.dominant + ")" : ""));
    cell("Power Control Tier", "Tier " + L.powerTier + (Number(L.powerTier) === 5 ? " · MAX" : ""));
    wrap.appendChild(grid);

    // Casualty audit
    var casOn = L.casualties.filter(function (c) { return c.on; }).length;
    wrap.appendChild(el("div", "audit-title", "Casualty Audit — " + casOn + " of " + L.casualties.length + " lost"));
    L.casualties.forEach(function (c) {
      var row = el("div", "audit-row");
      row.appendChild(el("span", "an", "Ch " + c.ch + " · " + c.label));
      row.appendChild(el("span", "av " + (c.on ? "yes" : "no"), c.on ? "LOST" : "safe"));
      wrap.appendChild(row);
    });

    // Intel audit
    var inOn = L.intel.filter(function (c) { return c.on; }).length;
    wrap.appendChild(el("div", "audit-title", "Intel Audit — " + inOn + " of " + L.intel.length + " leads secured"));
    L.intel.forEach(function (c) {
      var row = el("div", "audit-row intel");
      row.appendChild(el("span", "an", "Ch " + c.ch + " · " + c.label));
      row.appendChild(el("span", "av " + (c.on ? "yes" : "no"), c.on ? "SECURED" : "—"));
      wrap.appendChild(row);
    });

    // Secrets audit (Bruce Trust Audit)
    var secOn = L.secrets.filter(function (c) { return c.on; }).length;
    wrap.appendChild(el("div", "audit-title", "Secrets Kept (Ch 11 Bruce Trust Audit) — " + secOn + " of " + L.secrets.length));
    L.secrets.forEach(function (c) {
      var row = el("div", "audit-row");
      row.appendChild(el("span", "an", "Ch " + c.ch + " · " + c.label));
      row.appendChild(el("span", "av " + (c.on ? "yes" : "no"), c.on ? "KEPT SECRET" : "reported"));
      wrap.appendChild(row);
    });

    var pc = el("div", "post-credits");
    pc.appendChild(el("div", "", "Deep beyond the outer rim of Sector 2814,"));
    pc.appendChild(el("div", "", "a quiet blue-black monitor blinks once with a single line of text:"));
    pc.appendChild(el("div", "", "CAMPAIGN COMPLETE — WATCHTOWER PROTOCOL."));
    wrap.appendChild(pc);
    return wrap;
  }

  // -----------------------------------------------------------------------------------
  // Rendering
  // -----------------------------------------------------------------------------------
  function updateHud() {
    $("hudHp").textContent = state.hp + "/" + state.maxHp;
    $("hudSurges").textContent = state.surges + "/" + state.maxSurges;
    $("hudTier").textContent = "Tier " + state.powerTier;
    $("hudTrust").textContent = state.leagueTrust + "%";
    $("hudBond").textContent = state.nightwingBond + "%";
    var t = state.temperament;
    var p = Number(t.Paragon || 0), g = Number(t.Pragmatist || 0), r = Number(t.Ruthless || 0);
    var total = p + g + r;
    $("hudParagon").textContent = p;
    $("hudPragmatist").textContent = g;
    $("hudRuthless").textContent = r;
    var dom = dominantTemperament(t, true);
    $("hudTemper").textContent = total ? dom : "Neutral";
    var wp = total ? (p / total) * 100 : 33.33;
    var wg = total ? (g / total) * 100 : 33.33;
    var wr = total ? (r / total) * 100 : 33.33;
    $("tzParagon").style.width = wp + "%";
    $("tzPragmatist").style.width = wg + "%";
    $("tzRuthless").style.width = wr + "%";
    $("tzParagon").classList.toggle("dom", total > 0 && dom === "Paragon");
    $("tzPragmatist").classList.toggle("dom", total > 0 && dom === "Pragmatist");
    $("tzRuthless").classList.toggle("dom", total > 0 && dom === "Ruthless");
  }

  function renderBanner() {
    var b = ui.banner, box = $("rollBanner");
    if (!b) { box.classList.remove("show", "fail", "mixed"); $("rollTitle").textContent = ""; $("rollDetail").textContent = ""; $("rollFx").textContent = ""; return; }
    $("rollTitle").textContent = b.title || "";
    $("rollDetail").textContent = b.detail || "";
    $("rollFx").textContent = b.fx || "";
    box.classList.add("show");
    box.classList.toggle("fail", !!b.fail);
    box.classList.toggle("mixed", !!b.mixed);
  }

  function sayRow(b) {
    var row = el("div", "dialogue-row " + (b.who || ""));
    row.appendChild(el("div", "portrait", b.code || "??"));
    var box = el("div", "");
    var nameLine = el("div", "speaker-name");
    nameLine.appendChild(document.createTextNode(b.name || ""));
    if (b.dir) {
      nameLine.appendChild(document.createTextNode(" "));
      nameLine.appendChild(el("span", "stage-dir", "(" + b.dir + ")"));
    }
    box.appendChild(nameLine);
    box.appendChild(el("div", "dialogue-text", b.text || ""));
    row.appendChild(box);
    return row;
  }

  function blockNode(b) {
    if (b.t === "say") return sayRow(b);
    if (b.when) {
      var cls = "cond-block";
      var chip = "CARRYOVER";
      if (b.when.origin) { cls += " origin"; chip = "ORIGIN CALLBACK · " + b.when.origin; }
      else if (b.when.anySecrets || b.when.secret) { cls += " audit"; chip = "TRUST AUDIT · SECRET KEPT"; }
      var wrap = el("div", cls);
      wrap.appendChild(el("span", "chip " + (b.when.origin ? "origin" : (b.when.anySecrets || b.when.secret ? "audit" : "")), chip));
      wrap.appendChild(el("div", "cond-text", b.text || ""));
      return wrap;
    }
    return el("p", "narrative", b.text || "");
  }

  function flawPanel(sc) {
    var v = sc.flaw.variants[flawStat()];
    if (!v) return null;
    var p = el("div", "flaw-panel");
    p.appendChild(el("div", "flaw-head", "Signature Flaw · " + flawStat() + " −1 · triggers automatically"));
    if (sc.flaw.intro) p.appendChild(el("div", "flaw-intro", "As " + sc.flaw.intro.replace(/^triggers automatically\s*/i, "").replace(/^as\s+/i, "")));
    p.appendChild(el("div", "flaw-text", v.text || ""));
    if (v.cost) p.appendChild(el("div", "flaw-cost", "Cost: " + v.cost));
    return p;
  }

  function ringPanel(sc) {
    var p = el("div", "ring-panel");
    p.appendChild(el("div", "ring-title", "The Ring Selection · Automatic Emotional Spectrum Milestone"));
    (sc.ring.intro || []).forEach(function (t) { p.appendChild(el("p", "narrative", t)); });
    var color = state.lockedRing;
    var info = state.ringInfo || {};
    var line = ringLineFor(color, sc);
    p.appendChild(el("div", "ring-line", line));
    var chips = el("div", "");
    chips.style.display = "flex"; chips.style.flexWrap = "wrap"; chips.style.gap = "5px";
    var chip = el("span", "chip ring", "LOCKED RING · " + String(color).toUpperCase() + " — " + ((COLOR_INFO[color] || {}).aspect || ""));
    chips.appendChild(chip);
    p.appendChild(chips);
    var note;
    if (info.tied) {
      note = (info.dominant && info.dominant !== "Neutral")
        ? "Tied on your hidden Spectrum counters. " + info.dominant + " Temperament tie-breaker picks " + color + "."
        : "Your hidden Spectrum counters are tied. Ring order picks " + color + ".";
    } else {
      note = "Chosen from your hidden Spectrum counters." + (info.dominant && info.dominant !== "Neutral" ? " Temperament leans " + info.dominant + "." : "");
    }
    p.appendChild(el("div", "ring-note", note));
    if (color !== "Green") {
      var comp = Number(state.stats.Composure || 0);
      p.appendChild(el("div", "ring-note", "Optional override: " + (sc.ring.override || "Reject the ring's pull to force Green.") + " (Composure " + signed(comp) + " vs DC " + (sc.ring.overrideDc || 14) + ".)"));
    }
    var accept = el("button", "offer-btn");
    accept.type = "button";
    var h = el("div", "ob-head");
    h.appendChild(el("span", "", "Accept the " + color + " Ring"));
    h.appendChild(el("span", "chip ring", ((COLOR_INFO[color] || {}).aspect || "").toUpperCase()));
    accept.appendChild(h);
    accept.appendChild(el("div", "ob-desc", "Locks " + color + " for Chapters 24–33. The ring's light settles onto your hand."));
    accept.addEventListener("click", acceptRing);
    p.appendChild(accept);
    if (color !== "Green") {
      var over = el("button", "offer-btn");
      over.type = "button";
      var ho = el("div", "ob-head");
      ho.appendChild(el("span", "", "Attempt Green Willpower Override"));
      ho.appendChild(el("span", "dc-badge", "Composure " + signed(Number(state.stats.Composure || 0)) + " · DC " + (sc.ring.overrideDc || 14)));
      over.appendChild(ho);
      over.appendChild(el("div", "ob-desc", "Reject the " + color + " urge mid-lock. On success the ring recalibrates to Green (Willpower). On failure, " + color + " locks on."));
      over.addEventListener("click", attemptRingOverride);
      p.appendChild(over);
    }
    p.appendChild(el("div", "ring-note", "No popup menu: the highest hidden counter wins, resolved by the Section 4 Temperament tie-breaker. Your choice of override is the only input."));
    return p;
  }

  function offerPanel(sc) {
    var o = sc.counterOffer;
    var wrap = el("div", "offer-panel");
    wrap.appendChild(el("div", "offer-title", o.kind + " Counter-Offer · Last-Second Save"));
    wrap.appendChild(el("div", "offer-sub", "A check in this scene just failed. Spend a Heroic Surge for an automatic save, or let the roll stand."));
    var save = o.save || {};
    var saveBtn = el("button", "offer-btn");
    saveBtn.type = "button";
    var sh = el("div", "ob-head");
    sh.appendChild(el("span", "", (save.surgeCost || 1) + " Heroic Surge · Automatic Save"));
    sh.appendChild(el("span", "chip intel", "Surges: " + state.surges));
    saveBtn.appendChild(sh);
    saveBtn.appendChild(el("div", "ob-desc", (save.text || "") + (fxSummary(save.fx) ? " (" + fxSummary(save.fx) + ")" : "")));
    if (state.surges < (save.surgeCost || 1)) { saveBtn.disabled = true; saveBtn.appendChild(el("div", "choice-lock", "No Heroic Surges left this mission.")); }
    saveBtn.addEventListener("click", function () { resolveOffer("save"); });
    wrap.appendChild(saveBtn);

    var stand = o.stand || {};
    var standBtn = el("button", "offer-btn");
    standBtn.type = "button";
    var th = el("div", "ob-head");
    th.appendChild(el("span", "", "Let the Roll Stand"));
    th.appendChild(el("span", "chip casualty", "Consequence"));
    standBtn.appendChild(th);
    standBtn.appendChild(el("div", "ob-desc", (stand.text || "") + (fxSummary(stand.fx) ? " (" + fxSummary(stand.fx) + ")" : "")));
    standBtn.addEventListener("click", function () { resolveOffer("stand"); });
    wrap.appendChild(standBtn);
    return wrap;
  }

  function improvFor(sc) {
    if (sc.improv) return sc.improv;
    // The doc scripts Table-Talk in 94 scenes. Other scenes that have a check get a small improvisation (+1 on the next check there).
    var hasCheck = (sc.options || []).some(function (o) { return !!o.check; }) || (sc.endgames || []).some(function (e) { return !!e.check; });
    if (!hasCheck) return null;
    return {
      generic: true,
      desc: "Improvise with the room, a bystander, or your powers. Success grants +1 on your next check in this scene.",
      check: { stats: ["Composure", "Tactics"], dc: 12 },
      fx: { bonus: [{ scope: "next", stats: ["*"], delta: 1 }] }
    };
  }

  function renderImprov(sc, scope) {
    var wrap = $("improvWrap");
    wrap.innerHTML = "";
    var imp = improvFor(sc);
    if (!imp || state.pendingOffer) { wrap.style.display = "none"; return; }
    wrap.style.display = "flex";
    if (state.improvUsed[sc.id]) {
      wrap.appendChild(el("div", "improv-used", "Table-Talk / Improv slot used in this scene"));
      return;
    }
    var adj = imp.check ? adjustedOptions(imp.check, scope, false).sort(byScore) : [];
    var best = adj.length ? adj[0] : null;
    var badge = best ? (best.stat + " " + signed(best.mod) + " · DC " + best.dc) : "Auto";
    if (!ui.improvPrompt) {
      var btn = el("button", "improv-btn");
      btn.type = "button";
      var head = el("div", "improv-head");
      head.appendChild(el("span", "", "Table-Talk / Improv Slot · once per scene"));
      head.appendChild(el("span", "dc-badge", "1 Surge or " + badge));
      btn.appendChild(head);
      btn.appendChild(el("div", "improv-desc", imp.desc || ""));
      btn.addEventListener("click", function () {
        if (state.surges > 0) { ui.improvPrompt = true; render(); }
        else resolveImprov("roll");
      });
      wrap.appendChild(btn);
      return;
    }
    // prompt mode
    var box = el("div", "improv-btn");
    var h2 = el("div", "improv-head");
    h2.appendChild(el("span", "", "Table-Talk / Improv — choose how to resolve it"));
    box.appendChild(h2);
    box.appendChild(el("div", "improv-desc", imp.desc || ""));
    wrap.appendChild(box);
    var opts = el("div", "improv-options");
    var spend = el("button", "offer-btn");
    spend.type = "button";
    var sph = el("div", "ob-head");
    sph.appendChild(el("span", "", "Spend " + (imp.surgeCost || 1) + " Heroic Surge — Automatic Success"));
    sph.appendChild(el("span", "chip intel", "Surges: " + state.surges));
    spend.appendChild(sph);
    spend.appendChild(el("div", "ob-desc", fxSummary(imp.fx) ? "Effect: " + fxSummary(imp.fx) : "The environment shifts in your favor."));
    if (state.surges < (imp.surgeCost || 1)) spend.disabled = true;
    spend.addEventListener("click", function () { resolveImprov("surge"); });
    opts.appendChild(spend);
    var roll = el("button", "offer-btn");
    roll.type = "button";
    var rh = el("div", "ob-head");
    rh.appendChild(el("span", "", "Roll the Check"));
    rh.appendChild(el("span", "dc-badge", badge));
    roll.appendChild(rh);
    roll.appendChild(el("div", "ob-desc", "On a success the improvisation lands. On a failure the slot is spent with no effect."));
    roll.addEventListener("click", function () { resolveImprov("roll"); });
    opts.appendChild(roll);
    var cancel = el("button", "offer-btn");
    cancel.type = "button";
    cancel.appendChild(el("div", "ob-head", ""));
    cancel.firstChild.appendChild(el("span", "", "Cancel"));
    cancel.addEventListener("click", function () { resolveImprov("cancel"); });
    opts.appendChild(cancel);
    wrap.appendChild(opts);
  }

  function renderChoices(sc, ref) {
    var choices = $("choices");
    choices.innerHTML = "";
    var isLedger = (sc.id === "ch33_s3");
    if (isLedger) return;
    if (sc.choicePrompt) choices.appendChild(el("div", "choice-prompt", sc.choicePrompt));

    var scope = scopeOf(sc);

    // Ch 33 Scene 2: three endgames
    if (sc.endgames && sc.endgames.length) {
      sc.endgames.forEach(function (e) {
        var cls = e.ending === "THE PARAGON" ? "paragon" : e.ending === "THE THREAT" ? "threat" : "wildcard";
        var card = el("div", "endgame-card " + cls);
        card.appendChild(el("div", "eg-name", e.label));
        if (e.requirement) card.appendChild(el("div", "eg-req", "Requirement: " + e.requirement));
        card.appendChild(el("div", "eg-action", e.desc || ""));
        var badge = checkBadge(e, scope, true);
        var btn = el("button", "choice-btn");
        btn.type = "button";
        var head = el("div", "choice-head");
        var cl = el("span", "cl", "Choose " + e.ending);
        head.appendChild(cl);
        head.insertAdjacentHTML("beforeend", badge.html);
        btn.appendChild(head);
        btn.appendChild(el("div", "choice-desc", "This records the final Campaign Ledger. The roll decides whether the landing is clean."));
        btn.addEventListener("click", function () { chooseEndgame(e); });
        card.appendChild(btn);
        choices.appendChild(card);
      });
      return;
    }

    if (sc.options && sc.options.length) {
      sc.options.forEach(function (o) {
        var locked = optionLocked(o, scope);
        var btn = el("button", "choice-btn");
        btn.type = "button";
        if (locked) btn.disabled = true;
        var head = el("div", "choice-head");
        head.appendChild(el("span", "cl", o.label));
        var badge = checkBadge(o, scope, true);
        head.insertAdjacentHTML("beforeend", locked ? '<span class="dc-badge locked">Needs Surge</span>' : badge.html);
        btn.appendChild(head);
        if (o.desc) {
          var quote = /^["']/.test(o.desc.trim());
          btn.appendChild(el("div", "choice-desc" + (quote ? " quote" : ""), o.desc));
        }
        if (locked) btn.appendChild(el("div", "choice-lock", "Signature Flaw: this " + (statLabelFor((normalizeCheck(o.check) || []).map(function (x) { return x.stat; })) || "check") + " action needs a Heroic Surge in this scene. Toggle Surge ON to attempt it."));
        if (!locked) btn.addEventListener("click", function () { chooseOption(o); });
        choices.appendChild(btn);
      });
      return;
    }

    if (sc.autoNext) {
      var cont = el("button", "continue-btn");
      cont.type = "button";
      var target = getRef(sc.autoNext);
      var label = "Continue";
      if (sc.autoNext === "ch1_s1") label = "Continue — Chapter 1: First Night Out";
      else if (target && target.scene && target.scene.isShared3) label = "Continue — Scene 3";
      else if (target && target.scene) label = "Continue — " + target.scene.label;
      cont.textContent = label + " →";
      cont.addEventListener("click", continueAuto);
      choices.appendChild(cont);
    }
  }

  function sceneLocation(sc, ch) {
    var first = (sc.blocks || []).filter(function (b) { return b.t === "text" && !b.when; })[0];
    if (first && first.text) {
      var m = first.text.match(/^(.{4,95}?)\.\s/);
      if (m && /(\d{1,2}:\d{2}|UTC|PM|AM|Day \d+|Night|Dawn|Dusk|Noon|finale|Lockdown|evening|Evening)/i.test(m[1])) return m[1];
      if (m && m[1].split(",").length >= 2 && m[1].length < 70) return m[1];
    }
    return ch ? (ch.place || ch.title) : (state.profile.origin || "Origin Prologue");
  }

  function render() {
    updateHud();
    if (!state.created) {
      $("hud").style.display = "none";
      $("creationScreen").hidden = false;
      $("gameScreen").hidden = true;
      renderCreation();
      renderSheet();
      return;
    }
    $("hud").style.display = "";
    $("creationScreen").hidden = true;
    $("gameScreen").hidden = false;

    var ref = getRef(state.sceneId);
    if (!ref) { state.sceneId = "ch1_s1"; ref = getRef("ch1_s1"); }
    var sc = ref.scene, ch = ref.chapter, pr = ref.prologue;
    var scope = scopeOf(sc);

    // Art panel
    var artTag = ch ? ("Chapter " + ch.num + " · " + (ch.place || ch.title)) : ("Origin Prologue · " + (pr ? pr.origin : ""));
    $("artTag").textContent = artTag.toUpperCase();
    $("artNote").textContent = "Art Slot (16:9): " + (ch ? ("Chapter " + ch.num + " · " + ch.title) : (pr ? pr.origin + " Prologue" : "Origin Prologue")) + " — " + (sc.title || "");

    // Scene meta
    $("sceneChapter").textContent = ch ? ("Chapter " + ch.num + " of 33 · " + ch.title) : ("Origin Prologue · " + (pr ? pr.origin : ""));
    $("sceneLocation").textContent = (sc.label || "Scene") + (sc.title ? " · " + sc.title : "");
    var loc = sceneLocation(sc, ch);
    $("sceneLocLine").style.display = loc ? "block" : "none";
    $("sceneLocLine").textContent = loc || "";

    renderBanner();

    // Scene body (the Chapter 33 ledger scene uses only the engine ledger, not the doc's template lines)
    var body = $("sceneBody");
    body.innerHTML = "";
    var isLedger = (sc.id === "ch33_s3");
    if (!isLedger) {
      // Shared Scene 3 ("Action Choices") has no prose of its own: carry the 3A/3B opening text onto it so the screen is not blank.
      if (sc.isShared3 && state.prevSceneId) {
        var prevRef = getRef(state.prevSceneId);
        if (prevRef && prevRef.scene && !prevRef.scene.isShared3 && /_s3[ab]$/.test(prevRef.scene.id) && prevRef.chapter && ch && prevRef.chapter.num === ch.num) {
          prevRef.scene.blocks.forEach(function (b) { if (!b.when || condMet(b.when)) body.appendChild(blockNode(b)); });
        }
      }
      (sc.blocks || []).forEach(function (b) {
        if (b.when && !condMet(b.when)) return;
        body.appendChild(blockNode(b));
      });
    }
    if (sc.flaw) { var fp = flawPanel(sc); if (fp) body.appendChild(fp); }
    if (state.tierNotice && state.tierNotice.sceneId === sc.id) {
      var tn = el("div", "cond-block origin");
      tn.appendChild(el("span", "chip origin", "MILESTONE · POWER CONTROL TIER " + state.tierNotice.tier));
      tn.appendChild(el("div", "cond-text", state.tierNotice.text));
      body.appendChild(tn);
    }
    if (state.patchNotice && state.patchNotice.sceneId === sc.id) {
      var pn = el("div", "cond-block origin");
      pn.appendChild(el("span", "chip origin", "PATCH-UP · +" + state.patchNotice.amount + " HP"));
      pn.appendChild(el("div", "cond-text", state.patchNotice.text));
      body.appendChild(pn);
    }
    var ringPending = !!(sc.ring && !state.ringAccepted);
    if (ringPending) body.appendChild(ringPanel(sc));

    // Ledger
    if (isLedger) body.appendChild(ledgerBlock());

    // Offer / Improv / Surge / Choices
    var offerWrap = $("offerWrap");
    offerWrap.innerHTML = "";
    var pendingOfferActive = !!(state.pendingOffer && sc.counterOffer);
    if (pendingOfferActive) {
      offerWrap.style.display = "block";
      offerWrap.appendChild(offerPanel(sc));
    } else {
      offerWrap.style.display = "none";
    }

    var hasCheck = (sc.options || []).some(function (o) { return !!o.check; }) || (sc.endgames || []).some(function (e) { return !!e.check; });
    var showControls = !ringPending && !pendingOfferActive && !isLedger;
    var surgeBar = $("surgeBar");
    if (showControls && hasCheck) {
      surgeBar.style.display = "flex";
      $("btnSurge").textContent = ui.useSurge ? "ON (−1 Surge)" : "OFF";
      $("btnSurge").classList.toggle("on", !!ui.useSurge);
      $("btnSurge").disabled = state.surges < 1;
      $("surgeText").innerHTML = "<strong>Heroic Surge:</strong> Roll with Advantage (2d20, keep highest) · " + state.surges + " left";
    } else {
      surgeBar.style.display = "none";
      if (!showControls) ui.useSurge = false;
    }

    if (showControls) renderImprov(sc, scope); else { $("improvWrap").innerHTML = ""; $("improvWrap").style.display = "none"; }
    if (showControls) renderChoices(sc, ref); else $("choices").innerHTML = "";

    renderSheet();
  }

  // -----------------------------------------------------------------------------------
  // Character sheet drawer
  // -----------------------------------------------------------------------------------
  function renderSheet() {
    var hero = state.profile.heroName || "Unnamed Hero";
    var civ = state.profile.civilianName || "Unnamed Civilian";
    $("sheetTitle").textContent = state.created ? (civ + ' — "' + hero + '"') : "No hero yet";
    var sub = state.created
      ? (state.profile.origin + " · " + state.profile.archetype + " · Tier " + state.powerTier + " Power Control" + (state.lockedRing ? (" · " + state.lockedRing + " Ring") : ""))
      : "Create a hero to begin.";
    $("sheetSub").textContent = sub;
    var root = $("sheetBody");
    root.innerHTML = "";
    if (!state.created) return;

    var fs = flawStat();
    var grid = el("div", "stat-grid");
    STATS.forEach(function (s) {
      var c = el("div", "stat-card" + (Number(state.stats[s]) === -1 ? " flaw" : ""));
      c.appendChild(el("div", "stat-name", s + " · " + STAT_HINT[s]));
      c.appendChild(el("div", "stat-mod", signed(Number(state.stats[s]))));
      if (Number(state.stats[s]) === -1) c.appendChild(el("div", "stat-flaw-note", "Signature Flaw"));
      grid.appendChild(c);
    });
    root.appendChild(grid);

    var cols = el("div", "sheet-cols");
    function cell(k, v) {
      var c = el("div", "sheet-cell");
      c.appendChild(el("div", "k", k));
      c.appendChild(el("div", "v", String(v)));
      cols.appendChild(c);
    }
    cell("Hit Points", state.hp + " / " + state.maxHp);
    cell("Heroic Surges", state.surges + " / " + state.maxSurges);
    cell("League Trust", state.leagueTrust + "%");
    cell("Nightwing's Bond", state.nightwingBond + "%");
    cell("Power Save DC", powerSaveDc() + " (" + bestPowerMod().stat + " " + signed(bestPowerMod().mod) + " + Tier " + state.powerTier + ")");
    cell("Temperament", "P " + state.temperament.Paragon + " · Prag " + state.temperament.Pragmatist + " · R " + state.temperament.Ruthless);
    root.appendChild(cols);

    root.appendChild(el("div", "sheet-label", "Locked Lantern Ring"));
    var ringWrap = el("div", "lantern-list");
    var rc = el("span", "lantern-chip" + (state.lockedRing ? " locked" : ""), state.lockedRing ? (state.lockedRing + " — " + ((COLOR_INFO[state.lockedRing] || {}).aspect || "") + (state.ringOverride ? " (Willpower Override)" : "")) : "Not chosen yet (Chapter 23)");
    ringWrap.appendChild(rc);
    root.appendChild(ringWrap);

    if (!state.lockedRing) root.appendChild(el("div", "hint", "Spectrum counters are hidden. The ring is selected for you in Chapter 23."));

    var setFlags = Object.keys(FLAG_META).filter(function (k) { return getFlag(k); });
    root.appendChild(el("div", "sheet-label", "Carryover Flags Set (" + setFlags.length + " / " + Object.keys(FLAG_META).length + ")"));
    var fl = el("div", "flag-list");
    if (!setFlags.length) fl.appendChild(el("span", "hint", "None yet."));
    setFlags.forEach(function (k) {
      var m = FLAG_META[k];
      fl.appendChild(el("span", "chip " + (m.kind === "casualty" ? "casualty" : m.kind === "secret" ? "audit" : "intel"), "Ch " + m.ch + " · " + k));
    });
    root.appendChild(fl);

    root.appendChild(el("div", "sheet-label", "Recent Log"));
    var lg = el("div", "log-list");
    if (!state.log.length) lg.appendChild(el("div", "", "No entries yet."));
    state.log.slice(0, 14).forEach(function (l) { lg.appendChild(el("div", "", "• " + l)); });
    root.appendChild(lg);
  }

  // -----------------------------------------------------------------------------------
  // Character creation
  // -----------------------------------------------------------------------------------
  var draft = null;

  function freshDraft() {
    return {
      heroName: "", civilianName: "", origin: ORIGINS[0].name, archetype: "Magnetism",
      assign: Object.assign({}, DEFAULT_ASSIGN)
    };
  }

  function tokenValue(id) {
    var t = ARRAY_TOKENS.filter(function (x) { return x.id === id; })[0];
    return t ? t.v : 0;
  }
  function draftStats() {
    var o = {};
    STATS.forEach(function (s) { o[s] = tokenValue(draft.assign[s]); });
    return o;
  }
  function draftFlaw() {
    var st = draftStats(), out = "Clout";
    STATS.forEach(function (s) { if (st[s] === -1) out = s; });
    return out;
  }
  function draftPowerMod() {
    var st = draftStats(); var a = ARCHETYPES[draft.archetype] || ARCHETYPES["Magnetism"];
    var bv = -99; a.powerStats.forEach(function (s) { if (st[s] > bv) bv = st[s]; });
    return bv === -99 ? 0 : bv;
  }

  function renderCreation() {
    if (!draft) draft = freshDraft();
    $("inHero").value = draft.heroName;
    $("inCivilian").value = draft.civilianName;

    var ol = $("originList");
    ol.innerHTML = "";
    ORIGINS.forEach(function (o) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "pick-card" + (draft.origin === o.name ? " sel" : "");
      b.innerHTML = '<div class="pick-name"><span>' + esc(o.name) + '</span><span class="pick-tag">' + esc(o.tagline) + '</span></div><div class="pick-desc">' + esc(o.desc) + "</div>";
      b.addEventListener("click", function () { draft.origin = o.name; renderCreation(); });
      ol.appendChild(b);
    });

    var al = $("archetypeList");
    al.innerHTML = "";
    Object.keys(ARCHETYPES).forEach(function (name) {
      var a = ARCHETYPES[name];
      var b = document.createElement("button");
      b.type = "button";
      b.className = "pick-card" + (draft.archetype === name ? " sel" : "");
      b.innerHTML = '<div class="pick-name"><span>' + esc(name) + '</span><span class="pick-tag">' + esc(a.powerStats.join(" / ")) + '</span></div><div class="pick-desc">' + esc(a.desc) + " · Signature: " + esc(a.signature) + "</div>";
      b.addEventListener("click", function () { draft.archetype = name; renderCreation(); });
      al.appendChild(b);
    });

    var fs = draftFlaw();
    var rows = $("statRows");
    rows.innerHTML = "";
    STATS.forEach(function (s) {
      var row = document.createElement("div");
      row.className = "stat-row" + (fs === s ? " is-flaw" : "");
      var nm = document.createElement("div");
      nm.className = "sname";
      nm.innerHTML = esc(s) + " <small>" + STAT_HINT[s] + (fs === s ? " · FLAW" : "") + "</small>";
      var sel = document.createElement("select");
      sel.setAttribute("aria-label", s + " ability score");
      ARRAY_TOKENS.forEach(function (t) {
        var opt = document.createElement("option");
        opt.value = t.id; opt.textContent = t.label;
        if (draft.assign[s] === t.id) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener("change", function () {
        var newTok = sel.value, oldTok = draft.assign[s];
        var other = STATS.filter(function (x) { return x !== s && draft.assign[x] === newTok; })[0];
        draft.assign[s] = newTok;
        if (other) draft.assign[other] = oldTok;
        renderCreation();
      });
      var desc = document.createElement("div");
      desc.className = "sdesc";
      desc.textContent = STAT_BLURB[s];
      row.appendChild(nm); row.appendChild(sel); row.appendChild(desc);
      rows.appendChild(row);
    });

    var st = draftStats();
    var hp = 12 + st.Resilience * 2;
    $("dvHp").textContent = hp + " / " + hp;
    $("dvDc").textContent = String(10 + draftPowerMod() + 1);
    $("dvFlaw").textContent = fs + " −1";
    var orig = ORIGINS.filter(function (o) { return o.name === draft.origin; })[0];
    $("originHint").textContent = "Prologue: " + (orig ? orig.tagline + " (" + orig.name + ")" : "") + ". HP = 12 + (Resilience × 2). Power Save DC = 10 + Power Stat + Power Tier. Your −1 ability is your Signature Flaw and triggers an automatic complication beat in every chapter. HP carries over between chapters; you patch up 1 HP at the start of each new chapter.";
    validateDraft();
  }

  function validateDraft() {
    var msg = $("createMsg");
    var errs = [];
    if (!draft.heroName.trim()) errs.push("Enter a Hero Name.");
    if (!draft.civilianName.trim()) errs.push("Enter a Civilian Name.");
    if (!ORIGINS.some(function (o) { return o.name === draft.origin; })) errs.push("Choose an Origin.");
    if (!ARCHETYPES[draft.archetype]) errs.push("Choose a Power Archetype.");
    var used = {};
    STATS.forEach(function (s) { used[draft.assign[s]] = (used[draft.assign[s]] || 0) + 1; });
    ARRAY_TOKENS.forEach(function (t) { if (used[t.id] !== 1) errs.push("Assign the full array (+3, +2, +1, +1, 0, −1)."); });
    // de-dup the array error
    errs = errs.filter(function (e, i) { return errs.indexOf(e) === i; });
    msg.textContent = errs.join(" ");
    $("btnStart").disabled = errs.length > 0;
    return errs.length === 0;
  }

  function startCampaign() {
    if (!validateDraft()) return;
    var st = draftStats();
    var old = freshState();
    old.created = true;
    old.profile = { heroName: draft.heroName.trim(), civilianName: draft.civilianName.trim(), origin: draft.origin, archetype: draft.archetype, originFlag: (ORIGINS.filter(function (o) { return o.name === draft.origin; })[0] || {}).flag || "" };
    old.stats = st;
    old.maxHp = 12 + st.Resilience * 2;
    old.hp = old.maxHp;
    old.powerTier = 1;
    old.flags = { origin: old.profile.originFlag };
    var pr = PROLOGUE_BY_ORIGIN[draft.origin] || DATA.prologues[0];
    old.sceneId = pr ? pr.start : "ch1_s1";
    old.chapterNum = -1;
    state = old;
    ui = uiState();
    saveState();
    enterCurrentScene();
    saveState();
    render();
    scrollTop();
  }

  // -----------------------------------------------------------------------------------
  // Events
  // -----------------------------------------------------------------------------------
  $("inHero").addEventListener("input", function (e) { draft.heroName = e.target.value; validateDraft(); });
  $("inCivilian").addEventListener("input", function (e) { draft.civilianName = e.target.value; validateDraft(); });
  $("btnStart").addEventListener("click", startCampaign);

  $("btnSurge").addEventListener("click", function () {
    if (state.surges > 0) { ui.useSurge = !ui.useSurge; render(); }
  });
  $("btnSheet").addEventListener("click", function () {
    if (!state.created) return;
    renderSheet();
    $("sheetDrawer").classList.add("open");
  });
  $("btnCloseSheet").addEventListener("click", function () { $("sheetDrawer").classList.remove("open"); });
  $("sheetDrawer").addEventListener("click", function (e) { if (e.target === $("sheetDrawer")) $("sheetDrawer").classList.remove("open"); });
  $("btnReset").addEventListener("click", function () {
    var ok = true;
    try { ok = window.confirm("Reset the campaign and return to character creation?"); } catch (e) { ok = true; }
    if (!ok) return;
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
    state = freshState();
    ui = uiState();
    draft = freshDraft();
    $("sheetDrawer").classList.remove("open");
    render();
    scrollTop();
  });

  // -----------------------------------------------------------------------------------
  // Boot
  // -----------------------------------------------------------------------------------
  if (!DATA.chapters.length) {
    $("gameScreen").hidden = false;
    $("sceneBody").textContent = "Campaign data did not load. Check data/prologues.js and data/ch*.js.";
  } else {
    if (!draft) draft = freshDraft();
    if (state.created) {
      enterCurrentScene();
      saveState();
    }
    render();
  }
})();
