/* Watchtower Protocol — game engine.
   Consumes window.WP_DATA (data/prologues.js + data/ch*.js) and saves to localStorage
   under the existing key "dc_rpg_polarity_v1". Existing save-state keys are preserved:
   sceneId, hp, maxHp, surges, maxSurges, leagueTrust, nightwingBond, powerTier, stats,
   lantern, log. New keys are added alongside them. */
(function () {
  "use strict";

  var SAVE_KEY = "dc_rpg_polarity_v1";
  var TROPHY_KEY = "dc_rpg_polarity_trophyLog_v1"; // separate Trophy Log: keeps unlocked achievements + Story Flowchart history across Reset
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

  // Concrete per-archetype action copy for options whose data has no `arch` clause map.
  // Key = sceneId + "#" + option index (0-based) in data.
  var ARCH_EXTRA = {
    "ch2_s2#1": {
      "Radiation / Spectrum Control": "flashes the dock floodlights white and blinds the crew before a hand reaches a weapon",
      "Magnetism": "rips every pistol and rifle across the dock into a steel crate",
      "Gravity / Telekinesis": "pins the crew flat to the dock floor before they can reach the beacon",
      "Density Shifting": "phases through the crate stack and drops the lead gunman before he can fire",
      "Bio-Signal / Neural Static": "locks every trigger finger stiff until the crew lets go",
      "Thermal / Heat Siphon": "freezes the gun slides and the beacon's power cell solid",
      "Elasticity / Kinetic Rubber": "whips the weapons crate clear across the dock in one rebound",
      "Sonic / Resonance Pulse": "hits a tight pitch that drops the crew to their knees clutching their ears"
    },
    "ch2_s3#0": {
      "Radiation / Spectrum Control": "dials the core's glow down behind a tight shield of bent light until it goes dark",
      "Magnetism": "pulls the core's firing pin straight out through the housing seam",
      "Gravity / Telekinesis": "crushes the core's spin to a halt inside its own housing",
      "Density Shifting": "phases a hand through the sealed housing and pulls the core's fuse",
      "Bio-Signal / Neural Static": "jams the core's control board with a quiet neural pulse",
      "Thermal / Heat Siphon": "siphons the core's heat in one slow breath until it cools dead",
      "Elasticity / Kinetic Rubber": "threads a thin rubber strand through the seam and snaps the fuse clean",
      "Sonic / Resonance Pulse": "rings the housing at one precise pitch that kills the core's hum"
    },
    "ch3_s2#0": {
      "Radiation / Spectrum Control": "bends the leaking gas into a tight harmless shimmer and clamps the vent",
      "Magnetism": "slams the vent's steel shutter shut and holds it with a magnetic pull",
      "Gravity / Telekinesis": "pins the gas cloud to the floor in a heavy well until the vent seals",
      "Density Shifting": "phases a hand into the valve housing and turns the intake shut from inside",
      "Bio-Signal / Neural Static": "sends a steady static pulse down the vent line to trip its safety lock",
      "Thermal / Heat Siphon": "flash-freezes the leak solid and seals the crack in a ring of ice",
      "Elasticity / Kinetic Rubber": "stretches a rubber seal across the vent mouth and snaps it airtight",
      "Sonic / Resonance Pulse": "pops the valve's pressure lock with one short harmonic tap"
    },
    "ch5_s3#0": {
      "Radiation / Spectrum Control": "flashes the Talon's lenses white and sends him stumbling into a clear lane",
      "Magnetism": "pulls the Talon's blade and belt buckles tight to the nearest shelf frame",
      "Gravity / Telekinesis": "adds weight to the Talon's boots so his lunge dies on the rug",
      "Density Shifting": "phases through a shelf, turns solid in his path, and stops him cold",
      "Bio-Signal / Neural Static": "jams the Talon's wrist a half-beat before his next swing",
      "Thermal / Heat Siphon": "chills the damp air around the Talon until his fingers stiffen",
      "Elasticity / Kinetic Rubber": "rebounds off a shelf column and trips the Talon flat into an open aisle",
      "Sonic / Resonance Pulse": "hits a low chord that rattles the Talon's balance and stalls his charge"
    },
    "ch24_s2#2": {
      "Radiation / Spectrum Control": "strobes the commander's visor and slides past him while he flinches",
      "Magnetism": "yanks the commander's belt rig toward the bulkhead and breaks his stance",
      "Gravity / Telekinesis": "tugs the commander off-balance with a sideways well while your ring carries you wide",
      "Density Shifting": "phases through the bulkhead and comes out right behind the commander's beacon",
      "Bio-Signal / Neural Static": "scrambles the commander's targeting link for one long second",
      "Thermal / Heat Siphon": "freezes the deck slick under the commander's boots and skates past him",
      "Elasticity / Kinetic Rubber": "slingshots off the doorframe, pulling the commander's eyes left while your ring goes right",
      "Sonic / Resonance Pulse": "cracks a sharp note across the commander's audio feed so he turns the wrong way"
    },
    "ch26_s1#0": {
      "Radiation / Spectrum Control": "folds a tight spectrum shield around your mind and cuts the Reach carrier dead",
      "Magnetism": "grounds the override through your own magnetic field like a lightning rod",
      "Gravity / Telekinesis": "pins your own body heavy to the deck and refuses the override's pull",
      "Density Shifting": "turns your body solid as stone so the Reach signal has nothing to move",
      "Bio-Signal / Neural Static": "rewrites the incoming signal into static and feeds it back down the line",
      "Thermal / Heat Siphon": "burns the override out of your nerves with a slow siphon of heat",
      "Elasticity / Kinetic Rubber": "absorbs the override's pulse and rebounds it harmlessly through your ring",
      "Sonic / Resonance Pulse": "hums one flat note inside your skull until the Reach frequency cancels out"
    },
    "ch26_s2#2": {
      "Radiation / Spectrum Control": "bends a corridor of light and slides behind the breach shield unseen",
      "Magnetism": "shoves off the shaft's steel walls with a magnetic pull and drops in behind the squad",
      "Gravity / Telekinesis": "reverses gravity for two heartbeats and falls upward behind their shield",
      "Density Shifting": "phases through the shaft wall and turns solid behind the squad's shield",
      "Bio-Signal / Neural Static": "fogs the squad's visor feeds with static as you drop past their blind side",
      "Thermal / Heat Siphon": "freezes a handhold on the shaft wall and swings behind the shield",
      "Elasticity / Kinetic Rubber": "stretches from one shaft rail to the other and slings behind the shield",
      "Sonic / Resonance Pulse": "throws a soft echo off the far wall and slips behind the squad while they turn to it"
    },
    "ch28_s2#1": {
      "Radiation / Spectrum Control": "times a tight spectrum catch to every ripple she redirects",
      "Magnetism": "pulls the loose ripples onto one steel rigging line she can seal",
      "Gravity / Telekinesis": "holds the stray ripples in a small well until her spell closes over them",
      "Density Shifting": "phases your arm into the ripple and turns solid to catch it clean",
      "Bio-Signal / Neural Static": "senses her spell's rhythm and matches each pulse with a steady static hum",
      "Thermal / Heat Siphon": "siphons the cold-air ripple into your ring hand and balances it out",
      "Elasticity / Kinetic Rubber": "stretches with her timing and rebounds each ripple back into the circle",
      "Sonic / Resonance Pulse": "echoes her incantation at the same pitch so the stray ripples fall into line"
    },
    "ch29_s2#2": {
      "Radiation / Spectrum Control": "bends the Reach wavelength into harmless moonlight and lets the Green take hold",
      "Magnetism": "pulls the alien frequency out through the iron in your blood and into the earth",
      "Gravity / Telekinesis": "lets the Reach pulse fall heavy and sink harmlessly into the swamp floor",
      "Density Shifting": "phases the alien wire out of your body and lets it fall through the roots",
      "Bio-Signal / Neural Static": "lets the Green rewrite your pulse until the Reach frequency has nothing left to grip",
      "Thermal / Heat Siphon": "drains the Reach's hot hum into the cold spring water until it goes silent",
      "Elasticity / Kinetic Rubber": "lets the alien wire stretch thin and snap clean against the roots",
      "Sonic / Resonance Pulse": "matches the Green's heartbeat note until the Reach frequency goes quiet"
    },
    "ch30_s2#0": {
      "Radiation / Spectrum Control": "matches your clean spectrum to the golden rings until their light lines up dead still",
      "Magnetism": "pulls the drifting rings into a perfect magnetic circle around the astrolabe",
      "Gravity / Telekinesis": "settles each ring into a calm orbit that mirrors Fate's golden geometry",
      "Density Shifting": "turns your hands solid and guides each ring into its slot with a steady touch",
      "Bio-Signal / Neural Static": "steadies your pulse to the astrolabe's rhythm so every ring locks in step",
      "Thermal / Heat Siphon": "balances the cold and heat in the room until the rings stop trembling",
      "Elasticity / Kinetic Rubber": "stretches a thin strand between the rings and eases them into alignment",
      "Sonic / Resonance Pulse": "sounds one clean note that brings every ring to rest at the same pitch"
    }
  };

  // Achievements: unlocked into state.achievements and mirrored to the Trophy Log.
  var ACHIEVEMENTS = [
    { id: "origin_story", name: "Origin Story", group: "Story", desc: "Complete your Origin Prologue and step into Chapter 1." },
    { id: "clean_alley_intercept", name: "Clean Alley Intercept", group: "Story", desc: "Clear Chapter 1 Scene 2 cleanly and reach Scene 3A." },
    { id: "first_night_out", name: "First Night Out", group: "Story", desc: "Clear Chapter 1 and reach Chapter 2." },
    { id: "watchtower_arrival", name: "On the Watchtower Deck", group: "Story", desc: "Reach Chapter 11: The Watchtower." },
    { id: "tower_of_babel_survivor", name: "Tower of Babel Survivor", group: "Story", desc: "Survive Chapter 12: Tower of Babel and reach Chapter 13." },
    { id: "darkseid_survivor", name: "Darkseid Is... Survived", group: "Story", desc: "Clear Chapter 32 and reach Chapter 33: The Final Choice." },
    { id: "tier2_breakthrough", name: "Tier 2 Breakthrough", group: "Story", desc: "Reach Power Control Tier 2 in Chapter 7." },
    { id: "tier5_apex", name: "Tier 5 Apex", group: "Story", desc: "Reach Power Control Tier 5 in Chapter 31." },
    { id: "ring_lock", name: "Ring Lock", group: "Story", desc: "Accept your Lantern Ring in Chapter 23." },
    { id: "scene_3a_clear", name: "Clean Entry (3A)", group: "Branches", desc: "Reach any Scene 3A branch after a clean Scene 2." },
    { id: "scene_3b_clear", name: "Rough Landing (3B)", group: "Branches", desc: "Reach any Scene 3B branch after a rough Scene 2." },
    { id: "both_branches", name: "Both Sides of the Story", group: "Branches", desc: "See both a 3A branch and a 3B branch." },
    { id: "counter_offer_saved", name: "Last-Second Save", group: "Branches", desc: "Spend a Heroic Surge to save a failed Counter-Offer." },
    { id: "ending_paragon", name: "Paragon", group: "Endings", desc: "Reach THE PARAGON ending." },
    { id: "ending_wildcard", name: "Wildcard", group: "Endings", desc: "Reach THE WILDCARD ending." },
    { id: "ending_threat", name: "Threat", group: "Endings", desc: "Reach THE THREAT ending." },
    { id: "zero_casualty_run", name: "Zero-Casualty Run", group: "Endings", desc: "Finish the campaign with zero casualties on the ledger." },
    { id: "all_endings", name: "Trinity of Endings", group: "Endings", desc: "Unlock all three endings across runs." },
    { id: "natural_twenty", name: "Natural 20", group: "Feats", desc: "Roll a natural 20 on any check." },
    { id: "table_talk", name: "Table-Talk", group: "Feats", desc: "Land a Table-Talk / Improv in any scene." },
    { id: "full_trust", name: "Full Confidence", group: "Feats", desc: "Reach 100% League Trust." }
  ];
  var ACH_BY_ID = {};
  ACHIEVEMENTS.forEach(function (a) { ACH_BY_ID[a.id] = a; });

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
      entered: {}, improvUsed: {}, pendingOffer: null, tierNotice: null, patchNotice: null,
      // new systems: persistent achievements + story flowchart history + pending reaction beat
      achievements: {},
      flowchart: { visited: {}, choices: [], endings: {} },
      pendingBeat: null
    };
  }

  function uiState() {
    return {
      useSurge: false, improvPrompt: false,
      sheetTab: "hero", toastQueue: [], toastVisible: false, toastTimer: null, lastToast: ""
    };
  }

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
    var blank = freshState();
    mergeTrophyLog(blank);
    return blank;
  }

  // -----------------------------------------------------------------------------------
  // Trophy Log (separate localStorage key): achievements + Story Flowchart history survive Reset
  // -----------------------------------------------------------------------------------
  function readTrophyLog() {
    try {
      var raw = null;
      try { raw = localStorage.getItem(TROPHY_KEY); } catch (e) { raw = null; }
      if (!raw) return null;
      var t = JSON.parse(raw);
      return (t && typeof t === "object") ? t : null;
    } catch (e) { return null; }
  }

  function mergeTrophyLog(s) {
    if (!s) return s;
    if (!s.achievements || typeof s.achievements !== "object") s.achievements = {};
    if (!s.flowchart || typeof s.flowchart !== "object") s.flowchart = { visited: {}, choices: [], endings: {} };
    if (!s.flowchart.visited) s.flowchart.visited = {};
    if (!Array.isArray(s.flowchart.choices)) s.flowchart.choices = [];
    if (!s.flowchart.endings) s.flowchart.endings = {};
    var t = readTrophyLog();
    if (!t) return s;
    Object.keys(t.achievements || {}).forEach(function (k) {
      if (!s.achievements[k]) s.achievements[k] = t.achievements[k];
    });
    Object.keys(t.visited || {}).forEach(function (k) { if (t.visited[k]) s.flowchart.visited[k] = true; });
    Object.keys(t.endings || {}).forEach(function (k) {
      if (!s.flowchart.endings[k]) s.flowchart.endings[k] = t.endings[k];
    });
    (t.choices || []).forEach(function (c) {
      if (!c) return;
      var key = c.sceneId + "|" + c.kind + "|" + c.oi + "|" + c.label + "|" + c.result;
      var dup = s.flowchart.choices.some(function (x) {
        return (x.sceneId + "|" + x.kind + "|" + x.oi + "|" + x.label + "|" + x.result) === key;
      });
      if (!dup) s.flowchart.choices.push(c);
    });
    return s;
  }

  function writeTrophyLog() {
    try {
      var hasAch = state && state.achievements && Object.keys(state.achievements).length;
      var hasFlow = state && state.flowchart && (Object.keys(state.flowchart.visited || {}).length || (state.flowchart.choices || []).length);
      if (!hasAch && !hasFlow) return;
      localStorage.setItem(TROPHY_KEY, JSON.stringify({
        achievements: state.achievements || {},
        visited: state.flowchart.visited || {},
        choices: state.flowchart.choices || [],
        endings: state.flowchart.endings || {},
        updatedAt: new Date().toISOString()
      }));
    } catch (e) { /* storage unavailable */ }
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
    s.achievements = Object.assign({}, saved.achievements || {});
    var savedFlow = saved.flowchart || {};
    s.flowchart = {
      visited: Object.assign({}, savedFlow.visited || {}),
      choices: Array.isArray(savedFlow.choices) ? savedFlow.choices.slice() : [],
      endings: Object.assign({}, savedFlow.endings || {})
    };
    s.pendingBeat = saved.pendingBeat || null;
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
    mergeTrophyLog(s);
    return s;
  }

  function saveState() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable */ }
    writeTrophyLog();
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
  // Comic page-turn overlay: restarts the CSS flip every time the story enters a new scene.
  function playPageTurn() {
    var node = $("pageTurn");
    if (!node || !node.classList) return;
    node.classList.remove("play");
    if (typeof node.offsetWidth === "number") { void node.offsetWidth; }
    node.classList.add("play");
  }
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
  // Archetype-specific copy, reaction beats, achievements & flowchart records
  // -----------------------------------------------------------------------------------
  function archName() { return state.profile.archetype || ""; }

  // Replace generic "your Archetype" wording with the hero's chosen Archetype.
  function personalize(text) {
    var s = String(text == null ? "" : text);
    var a = state.profile.archetype;
    if (a) s = s.replace(/\byour (?:Power )?[Aa]rchetype\b/g, "your " + a);
    return s;
  }
  function capFirst(s) {
    s = String(s || "");
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  }
  function clauseSentence(clause) {
    var c = String(clause || "").trim();
    if (!c) return "";
    c = c.replace(/[.!?]+$/, "");
    return capFirst(c) + ".";
  }
  function archClauseFor(option, sc) {
    var a = state.profile.archetype;
    if (!a) return "";
    if (option && option.success && option.success.arch && option.success.arch[a]) return String(option.success.arch[a]).trim();
    if (sc && option) {
      var oi = (sc.options || []).indexOf(option);
      var extra = ARCH_EXTRA[sc.id + "#" + oi];
      if (extra && extra[a]) return String(extra[a]).trim();
    }
    return "";
  }
  function archReplyLine(option, sc) {
    var a = archName();
    var clause = archClauseFor(option, sc);
    if (!a || !clause) return "";
    return a + " " + String(clause).replace(/[.!?]+$/, "") + ".";
  }
  function optionLabelFor(o) {
    var s = String((o && o.label) || "");
    var a = state.profile.archetype;
    if (!a) return s;
    return s.replace(/your Archetype/ig, a).replace(/\bArchetype\b/g, a);
  }
  function optionDescFor(o, sc) {
    var a = state.profile.archetype;
    var raw = String((o && o.desc) || "").trim();
    var clause = archClauseFor(o, sc);
    if (a && clause) {
      var cs = String(clause).replace(/[.!?]+$/, "");
      if (!raw || /archetype/i.test(raw)) return a + " — " + cs + ".";
      return personalize(raw) + " " + a + " — " + cs + ".";
    }
    return personalize(raw);
  }
  function heroCode() {
    var n = String(state.profile.heroName || "").trim();
    if (!n) return "YOU";
    var parts = n.split(/\s+/);
    var code = parts[0].charAt(0) + (parts[1] ? parts[1].charAt(0) : (parts[0].charAt(1) || ""));
    return code.toUpperCase() || "YOU";
  }
  function pickSpeaker(sc) {
    var says = ((sc && sc.blocks) || []).filter(function (b) { return b.t === "say" && (!b.when || condMet(b.when)); });
    if (says.length) {
      var s = says[says.length - 1];
      return { name: s.name || "Scene", who: s.who || "", code: s.code || "??" };
    }
    return { name: state.profile.heroName || "You", who: "hero", code: heroCode() };
  }
  function noteTone(n) {
    var t = String(n || "");
    if (/^[-−]/.test(t)) return "bad";
    if (/^\+/.test(t)) return "good";
    if (/need a Surge|penalty|from Scene|from next|next check/i.test(t)) return "bad";
    return "info";
  }

  // Add a taken choice / branch record to the Story Flowchart history.
  function recordChoice(sceneId, kind, label, result, next, oi) {
    if (!state.flowchart) state.flowchart = { visited: {}, choices: [], endings: {} };
    var ref = getRef(sceneId);
    state.flowchart.choices.push({
      sceneId: sceneId,
      ch: ref && ref.chapter ? ref.chapter.num : 0,
      kind: kind || "option",
      oi: (typeof oi === "number" ? oi : -1),
      label: label || "",
      result: result || "PASS",
      next: next || null,
      at: new Date().toISOString()
    });
    if (state.flowchart.choices.length > 400) state.flowchart.choices.splice(0, state.flowchart.choices.length - 400);
  }

  function queueToast(def) {
    ui.toastQueue.push(def);
    if (!ui.toastVisible) pumpToast();
  }
  function pumpToast() {
    var box = $("achToast");
    if (!box) return;
    if (!ui.toastQueue.length) {
      ui.toastVisible = false;
      box.classList.remove("show");
      box.textContent = "";
      if (box.removeAttribute) box.removeAttribute("data-achievement");
      return;
    }
    var def = ui.toastQueue.shift();
    ui.toastVisible = true;
    ui.lastToast = def.name;
    box.innerHTML = "";
    box.appendChild(el("span", "toast-tag", "ACHIEVEMENT UNLOCKED"));
    box.appendChild(el("span", "toast-name", def.name));
    box.setAttribute("data-achievement", def.id);
    box.classList.add("show");
    if (typeof setTimeout === "function") {
      if (ui.toastTimer && typeof clearTimeout === "function") clearTimeout(ui.toastTimer);
      ui.toastTimer = setTimeout(function () { ui.toastTimer = null; pumpToast(); }, 3400);
    }
  }
  function unlockAch(id) {
    var def = ACH_BY_ID[id];
    if (!def || !state.created) return false;
    if (!state.achievements) state.achievements = {};
    if (state.achievements[id]) return false;
    state.achievements[id] = new Date().toISOString();
    logPush("Achievement unlocked: " + def.name);
    queueToast(def);
    writeTrophyLog();
    return true;
  }
  function checkAchievements() {
    if (!state.created) return;
    var v = (state.flowchart && state.flowchart.visited) || {};
    if (v.ch1_s1) unlockAch("origin_story");
    if (v.ch1_s3a) unlockAch("clean_alley_intercept");
    if (v.ch2_s1) unlockAch("first_night_out");
    if (v.ch11_s1) unlockAch("watchtower_arrival");
    if (v.ch13_s1) unlockAch("tower_of_babel_survivor");
    if (v.ch33_s1) unlockAch("darkseid_survivor");
    if (Number(state.powerTier) >= 2) unlockAch("tier2_breakthrough");
    if (Number(state.powerTier) >= 5) unlockAch("tier5_apex");
    var keys = Object.keys(v);
    var hasA = keys.some(function (id) { return /_s3a$/.test(id); });
    var hasB = keys.some(function (id) { return /_s3b$/.test(id); });
    if (hasA) unlockAch("scene_3a_clear");
    if (hasB) unlockAch("scene_3b_clear");
    if (hasA && hasB) unlockAch("both_branches");
    if (state.ringAccepted && state.lockedRing) unlockAch("ring_lock");
    var ends = (state.flowchart && state.flowchart.endings) || {};
    if (ends["THE PARAGON"]) unlockAch("ending_paragon");
    if (ends["THE WILDCARD"]) unlockAch("ending_wildcard");
    if (ends["THE THREAT"]) unlockAch("ending_threat");
    if (ends["THE PARAGON"] && ends["THE WILDCARD"] && ends["THE THREAT"]) unlockAch("all_endings");
    if (ends["THE PARAGON"] || ends["THE WILDCARD"] || ends["THE THREAT"]) {
      var anyCas = Object.keys(FLAG_META).some(function (k) { return FLAG_META[k].kind === "casualty" && getFlag(k); });
      if (!anyCas) unlockAch("zero_casualty_run");
    }
    if (Number(state.leagueTrust) >= 100) unlockAch("full_trust");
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
    checkAchievements();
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
      checkAchievements();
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
      if (!state.flowchart) state.flowchart = { visited: {}, choices: [], endings: {} };
      state.flowchart.visited[sc.id] = true;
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
    checkAchievements();
    saveState();
  }

  function gotoScene(id) {
    if (state.sceneId && state.sceneId !== id) state.prevSceneId = state.sceneId;
    state.sceneId = id;
    state.pendingOffer = null;
    state.pendingBeat = null;
    state.tierNotice = null;
    ui.useSurge = false;
    ui.improvPrompt = false;
    enterCurrentScene();
    saveState();
    render();
    scrollTop();
    playPageTurn();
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
    state.pendingBeat = null;
    state.entered["ch33_s3"] = true;
    if (!state.flowchart) state.flowchart = { visited: {}, choices: [], endings: {} };
    state.flowchart.visited["ch33_s3"] = true;
    if (!state.ledger) state.ledger = buildLedger();
    checkAchievements();
    saveState();
    render();
    scrollTop();
    playPageTurn();
  }

  function continueAuto() {
    var ref = getRef(state.sceneId);
    if (!ref) return;
    var sc = ref.scene;
    var target = sc.autoNext;
    if (!target) return;
    if (target === "__next__") { advanceChapter(); return; }
    if (target === "__ledger__") { goLedger(); return; }
    var dest = getRef(target);
    if (dest && dest.scene.isShared3 && (sc.num === "3A" || sc.num === "3B")) {
      var hasBonus = (sc.blocks || []).some(function (b) { return b.t === "text" && !b.when && /^\(Bonus:/.test((b.text || "").trim()); });
      var hasPenalty = (sc.blocks || []).some(function (b) { return b.t === "text" && !b.when && /^\(Penalty:/.test((b.text || "").trim()); });
      state.s3Opening = {
        bonus: (sc.num === "3A" && hasBonus) ? 1 : 0,
        dc: (sc.num === "3B" && hasPenalty && !state.suppressB3) ? 1 : 0
      };
    }
    gotoScene(target);
  }

  // -----------------------------------------------------------------------------------
  // Reaction Beat card: every resolved check or dialog pick lands here before the next scene
  // -----------------------------------------------------------------------------------
  function buildBeat(opts) {
    var sc = opts.sc || {};
    var res = opts.roll ? opts.roll.res : null;
    var adv = !!(opts.roll && opts.roll.adv);
    var b = {
      sceneId: sc.id || state.sceneId,
      kind: opts.kind || "option",
      optionLabel: opts.optionLabel || "",
      result: opts.result || "story",
      title: opts.title || "",
      speaker: opts.speaker || pickSpeaker(sc),
      reply: opts.reply || "",
      rollLine: res ? rollSentence(res, adv) : "",
      roll: res || null,
      usedAdv: adv,
      deltas: (opts.notes || []).slice(),
      consequences: [],
      next: opts.next || null,
      offerPending: !!opts.offerPending,
      ending: opts.ending || null
    };
    if (sc && sc.flaw) {
      var fv = sc.flaw.variants ? sc.flaw.variants[flawStat()] : null;
      b.consequences.push({
        tone: "flaw",
        tag: "SIGNATURE FLAW · " + flawStat() + " −1",
        text: "Triggered automatically in this scene" + (fv && fv.cost ? ": " + fv.cost : ".")
      });
    }
    if (b.result === "fail") {
      b.consequences.push({ tone: "bad", tag: "COMPLICATION", text: opts.complication || "The failed result above lands in full. No extra Complication is added." });
    } else if (b.result === "mixed") {
      b.consequences.push({ tone: "bad", tag: "MIXED RESULT", text: opts.complication || "The roll missed the DC, so only a partial success applies." });
    }
    return b;
  }

  function beatContinueLabel(b) {
    if (b.kind === "improv" || b.kind === "ring") return "Continue";
    if (b.offerPending) return "Continue — Counter-Offer";
    if (b.next === "__ledger__") return "Continue — Final Ledger";
    if (b.next === "__next__") return "Continue — Next Chapter";
    if (b.next) {
      var r = getRef(b.next);
      if (r && r.scene) return "Continue — " + (r.scene.label || "Next Scene");
    }
    return "Continue";
  }

  function beatCard(b) {
    var tone = b.result === "fail" ? "fail" : b.result === "mixed" ? "mixed" : b.result === "story" ? "story" : "success";
    var card = el("div", "beat-card " + tone);
    card.id = "beatCard";
    card.setAttribute("data-beat-kind", b.kind);
    card.setAttribute("data-beat-result", b.result);
    var head = el("div", "beat-head");
    head.appendChild(el("span", "beat-kicker", "RESULT BEAT · " + (b.optionLabel || "Choice")));
    head.appendChild(el("span", "beat-result", b.result === "pass" ? "SUCCESS" : b.result === "fail" ? "FAILURE" : b.result === "mixed" ? "MIXED" : "CHOICE LOGGED"));
    card.appendChild(head);
    if (b.title) card.appendChild(el("div", "beat-title", b.title));
    var reply = el("div", "beat-reply");
    reply.appendChild(sayRow({ t: "say", name: b.speaker.name, who: b.speaker.who, code: b.speaker.code, text: b.reply }));
    card.appendChild(reply);
    if (b.rollLine) {
      var rw = el("div", "beat-roll");
      rw.appendChild(el("span", "beat-label", b.usedAdv ? "DICE / DC BREAKDOWN · ADVANTAGE (1 SURGE SPENT)" : "DICE / DC BREAKDOWN"));
      var rrow = el("div", "beat-roll-row");
      if (b.roll) {
        var stamp = el("div", "d20-stamp " + (b.roll.passed ? "pass" : "fail") + (b.roll.crit ? " crit" : "") + (b.roll.fumble ? " fumble" : ""));
        stamp.appendChild(el("span", "d20-num", String(b.roll.kept)));
        stamp.appendChild(el("span", "d20-lbl", "D20"));
        stamp.setAttribute("title", "d20 roll " + b.roll.kept + " vs DC " + b.roll.dc);
        rrow.appendChild(stamp);
      }
      rrow.appendChild(el("div", "beat-roll-line", b.rollLine + (b.roll && b.roll.crit ? " CRITICAL SUCCESS!" : b.roll && b.roll.fumble ? " CRITICAL FAILURE — POWER SURGE!" : "")));
      rw.appendChild(rrow);
      card.appendChild(rw);
    }
    if (b.deltas && b.deltas.length) {
      var dw = el("div", "beat-deltas");
      dw.appendChild(el("span", "beat-label", "METER DELTAS"));
      var chips = el("div", "beat-chips");
      b.deltas.forEach(function (n) { chips.appendChild(el("span", "beat-chip " + noteTone(n), n)); });
      dw.appendChild(chips);
      card.appendChild(dw);
    }
    if (b.consequences && b.consequences.length) {
      var cw = el("div", "beat-cons");
      cw.appendChild(el("span", "beat-label", "FLAW / COMPLICATION"));
      b.consequences.forEach(function (c) {
        var row = el("div", "beat-consequence " + (c.tone || "bad"));
        row.appendChild(el("span", "beat-con-tag", c.tag));
        row.appendChild(el("span", "beat-con-text", c.text));
        cw.appendChild(row);
      });
      card.appendChild(cw);
    }
    var go = el("button", "continue-btn beat-continue");
    go.type = "button";
    go.id = "btnBeatContinue";
    go.textContent = beatContinueLabel(b) + " →";
    go.addEventListener("click", dismissBeat);
    card.appendChild(go);
    return card;
  }

  function renderBeat(active) {
    var wrap = $("beatWrap");
    if (!wrap) return;
    wrap.innerHTML = "";
    if (!active || !state.pendingBeat) { wrap.style.display = "none"; return; }
    wrap.style.display = "flex";
    wrap.appendChild(beatCard(state.pendingBeat));
  }

  function dismissBeat() {
    var b = state.pendingBeat;
    if (!b) return;
    state.pendingBeat = null;
    if (b.kind === "endgame") {
      var ref = getRef("ch33_s2");
      var e = null;
      if (ref && ref.scene && ref.scene.endgames) {
        e = ref.scene.endgames.filter(function (x) { return x.ending === b.ending; })[0] || null;
      }
      state.ending = b.ending;
      state.ledger = buildLedger(e || { n: 0, letter: "", ending: b.ending, label: b.optionLabel, desc: "", requirement: "", check: null, outcomeBlocks: [] }, b.roll);
      goLedger();
      return;
    }
    if (b.next) { navigateTo(b.next); return; }
    saveState();
    render();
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
    var ref = getRef(state.sceneId);
    var sc = ref ? ref.scene : null;
    var color = state.lockedRing;
    logPush("Ring accepted: " + color + " (" + (COLOR_INFO[color] || {}).aspect + ").");
    state.pendingBeat = buildBeat({
      kind: "ring", sc: sc, optionLabel: "Accept the " + color + " Ring", result: "story",
      title: "RING LOCKED · " + String(color).toUpperCase() + " — " + ((COLOR_INFO[color] || {}).aspect || ""),
      reply: personalize(ringLineFor(color, sc)),
      notes: ["Locked Ring: " + color + " (" + ((COLOR_INFO[color] || {}).aspect || "") + ")"],
      next: null
    });
    recordChoice(sc ? sc.id : state.sceneId, "ring", "Accept the " + color + " Ring", "PASS", null, -1);
    checkAchievements();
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
    var res = { rolls: [roll], kept: roll, total: total, dc: dc, mod: mod, stat: "Composure", passed: passed, crit: crit, fumble: fumble };
    var reply;
    if (passed) {
      state.lockedRing = "Green";
      state.ringOverride = true;
      state.ringAccepted = true;
      reply = "You plant your feet against the pull and force your will straight through the light. The " + old + " urge burns away. Emerald hard-light locks around your knuckles. \"You have the ability to overcome great fear.\"";
      logPush("Ring Selection override: Composure PASS (" + total + " vs DC " + dc + ") — locked Green.");
    } else {
      state.ringAccepted = true;
      reply = "Your hand shakes, but the ring's pull settles. " + personalize(ringLineFor(old, sc));
      logPush("Ring Selection override: Composure FAIL (" + total + " vs DC " + dc + ") — locked " + old + ".");
    }
    state.pendingBeat = buildBeat({
      kind: "ring", sc: sc, optionLabel: passed ? "Green Willpower Override" : "Green Willpower Override (failed)",
      result: passed ? "pass" : "fail",
      title: (passed ? "WILLPOWER OVERRIDE · SUCCESS" : "OVERRIDE FAILED · " + String(old).toUpperCase() + " LOCKS ON") + " · Composure Check (" + total + " vs DC " + dc + ")",
      reply: reply, notes: ["Locked Ring: " + state.lockedRing + (passed ? " — Willpower Override" : " stays")],
      next: null, roll: { res: res, adv: false }
    });
    if (crit) unlockAch("natural_twenty");
    recordChoice(sc ? sc.id : state.sceneId, "ring", "Attempt Green Willpower Override", passed ? "PASS" : "FAIL", null, -1);
    checkAchievements();
    saveState(); render(); scrollTop();
  }

  // -----------------------------------------------------------------------------------
  // Choices, improv, offers, endgames
  // -----------------------------------------------------------------------------------
  function checkBadge(option, scope, applyOpening) {
    var storyTip = "Story choice: no dice roll. Your pick applies its effects, then a reaction beat shows before the next scene.";
    if (!option.check) return { story: true, text: "Story", tip: storyTip };
    var adj = adjustedOptions(option.check, scope, applyOpening).sort(byScore);
    if (!adj.length) return { story: true, text: "Story", tip: storyTip };
    var uniq = [];
    adj.forEach(function (o) { if (!uniq.some(function (u) { return u.stat === o.stat && u.dc === o.dc; })) uniq.push(o); });
    var lanes = uniq.slice(0, 2);
    var shown = lanes.map(function (o) { return o.stat + " " + signed(o.mod) + " · DC " + o.dc; }).join(" OR ");
    var tip = lanes.length > 1
      ? "OR lanes: roll 1d20 + Stat vs DC. " + lanes.map(function (o) { return o.stat + " (" + signed(o.mod) + ") vs DC " + o.dc; }).join(" OR ") + ". The engine rolls the lane with the best chance."
      : "Roll 1d20 + " + lanes[0].stat + " (" + signed(lanes[0].mod) + ") vs DC " + lanes[0].dc + ". Meet or beat the DC to pass.";
    return { story: false, text: shown, tip: tip };
  }
  function badgeNode(b) {
    var span = el("span", "dc-badge" + (b.story ? " story" : ""), b.text || "");
    if (b.tip) span.setAttribute("title", b.tip);
    return span;
  }

  function chooseOption(option) {
    var ref = getRef(state.sceneId);
    if (!ref) return;
    var sc = ref.scene, ch = ref.chapter, scope = scopeOf(sc);
    if (optionLocked(option, scope)) return;
    var oi = (sc.options || []).indexOf(option);
    var label = optionLabelFor(option);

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
    var result = res ? (mixed ? "mixed" : (res.passed ? "pass" : "fail")) : "story";
    var outText = personalize((outcome.text || "").trim());
    var archLine = (result === "pass" || result === "mixed" || result === "story") ? archReplyLine(option, sc) : "";
    if (archLine) outText = outText ? outText + " " + archLine : archLine;
    if (!outText) outText = personalize((option.desc || "").trim());
    if (!outText) {
      outText = result === "fail" ? "It slips. You scramble to recover."
        : result === "mixed" ? "Half-right. You take what you can get."
          : result === "story" ? "You make the call."
            : "You pull it off.";
    }

    var tag = ch ? ("Ch " + ch.num) : "Prologue";
    var title;
    if (res) {
      title = mixed
        ? "MIXED RESULT · " + res.stat + " Check (" + res.total + " vs DC " + res.dc + ")"
        : (res.passed ? "SUCCESS" : "FAILURE") + " · " + res.stat + " Check (" + res.total + " vs DC " + res.dc + ")";
    } else {
      title = "DIALOG PICK · " + label;
    }

    var sceneFallbackNext = sc.next || null;
    var offerPending = !!(option.fail && res && !res.passed && outcome.offer && sc.counterOffer);
    var target = (outcome && outcome.next) || (option.success && option.success.next) || option.next || sceneFallbackNext;

    state.pendingBeat = buildBeat({
      kind: "option", sc: sc, optionLabel: label, result: result, title: title, reply: outText,
      notes: notes, next: offerPending ? null : target, offerPending: offerPending,
      roll: res ? { res: res, adv: usedAdv } : null
    });
    if (offerPending) {
      state.pendingOffer = { sceneId: sc.id, next: outcome.next || option.next || sceneFallbackNext || null, label: label };
    }
    if (res && res.crit) unlockAch("natural_twenty");
    recordChoice(sc.id, "option", label, res ? (res.passed ? "PASS" : "FAIL") : "STORY", target, oi);
    if (res) {
      logPush(tag + " · " + option.label + ": " + (res.passed ? "PASS" : "FAIL") + " (" + res.total + " vs DC " + res.dc + ")" + (notes.length ? " → " + notes.join(", ") : ""));
    } else {
      logPush(tag + " · " + option.label + ": choice" + (notes.length ? " → " + notes.join(", ") : ""));
    }
    checkAchievements();
    saveState(); render(); scrollTop();
  }

  function resolveImprov(mode) {
    var ref = getRef(state.sceneId);
    if (!ref) return;
    var sc = ref.scene, scope = scopeOf(sc), imp = improvFor(sc);
    if (!imp || state.improvUsed[sc.id]) return;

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
    var result = usedSurge ? "pass" : (res ? (passed ? "pass" : "fail") : "pass");
    var title = usedSurge
      ? "TABLE-TALK / IMPROV · SURGE SPENT (1 SURGE)"
      : (res ? ((passed ? "IMPROV SUCCESS" : "IMPROV FAILED") + " · " + res.stat + " Check (" + res.total + " vs DC " + res.dc + ")") : "TABLE-TALK / IMPROV · AUTO SUCCESS");
    var reply = personalize(imp.desc || "") + (passed ? "" : " The improvisation doesn't land cleanly. The moment closes.");
    state.pendingBeat = buildBeat({
      kind: "improv", sc: sc,
      optionLabel: usedSurge ? "Table-Talk / Improv (1 Surge spent)" : "Table-Talk / Improv",
      result: result, title: title, reply: reply, notes: notes, next: null,
      roll: res ? { res: res, adv: false } : null
    });
    if (passed) unlockAch("table_talk");
    if (res && res.crit) unlockAch("natural_twenty");
    recordChoice(sc.id, "improv", usedSurge ? "Table-Talk (1 Surge)" : "Table-Talk / Improv", passed ? "PASS" : "FAIL", null, -1);
    if (usedSurge) {
      logPush((ref.chapter ? "Ch " + ref.chapter.num : "Prologue") + " · " + sc.label + " · Table-Talk (Surge): " + notes.join(", "));
    } else if (res) {
      logPush((ref.chapter ? "Ch " + ref.chapter.num : "Prologue") + " · " + sc.label + " · Table-Talk: " + (passed ? "PASS" : "FAIL") + " (" + res.total + " vs DC " + res.dc + ")" + (notes.length ? " → " + notes.join(", ") : ""));
    }
    checkAchievements();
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
    var next = po.next;
    state.pendingOffer = null;
    var isSave = kind === "save";
    state.pendingBeat = buildBeat({
      kind: "offer", sc: sc, optionLabel: o.kind + " Counter-Offer",
      result: isSave ? "pass" : "fail",
      title: isSave ? ("SURGE SPENT · " + o.kind + " Counter-Offer Saved") : ("ROLL STANDS · " + o.kind + " Consequence"),
      reply: personalize(outcome.text || ""), notes: notes, next: next
    });
    if (isSave) {
      unlockAch("counter_offer_saved");
      recordChoice(sc.id, "offer", o.kind + " Counter-Offer · Saved (1 Surge)", "PASS", next, -1);
    } else {
      recordChoice(sc.id, "offer", o.kind + " Counter-Offer · Roll Stands", "FAIL", next, -1);
    }
    logPush((ref.chapter ? "Ch " + ref.chapter.num : "Prologue") + " · " + sc.label + " · " + o.kind + " Counter-Offer: " + (isSave ? "Surge spent" : "roll stands") + (notes.length ? " → " + notes.join(", ") : ""));
    checkAchievements();
    saveState(); render(); scrollTop();
  }

  function chooseEndgame(e) {
    var ref = getRef(state.sceneId);
    if (!ref) return;
    var sc = ref.scene, scope = scopeOf(sc);
    var adj = adjustedOptions(e.check, scope, true).sort(byScore);
    var chosen = adj.length ? adj[0] : { stat: "Composure", dc: 13, mod: 0 };
    var usedAdv = !!(ui.useSurge && state.surges > 0);
    if (usedAdv) state.surges -= 1;
    var res = rollCheck(chosen, usedAdv);
    consumeNextMods(chosen.stat);
    ui.useSurge = false;
    state.ending = e.ending;
    if (!state.flowchart) state.flowchart = { visited: {}, choices: [], endings: {} };
    if (!state.flowchart.endings) state.flowchart.endings = {};
    state.flowchart.endings[e.ending] = {
      at: new Date().toISOString(), result: res.passed ? "clean" : "complication",
      label: e.label || e.ending, letter: e.letter || ""
    };
    var reply = personalize(e.desc || "") + (res.passed
      ? " The choice is made. The ledger records it."
      : " The roll leaves a complication, but the choice is made. The ledger records it.");
    state.pendingBeat = buildBeat({
      kind: "endgame", sc: sc, optionLabel: e.label, ending: e.ending,
      result: res.passed ? "pass" : "fail",
      title: e.ending + " · " + (res.passed ? "SUCCESS" : "COMPLICATION") + " · " + res.stat + " Check (" + res.total + " vs DC " + res.dc + ")",
      reply: reply, notes: [], next: "__ledger__", roll: { res: res, adv: usedAdv }
    });
    if (res.crit) unlockAch("natural_twenty");
    recordChoice(sc.id, "endgame", e.ending, res.passed ? "PASS" : "FAIL", "__ledger__", (sc.endgames || []).indexOf(e));
    logPush("Ch 33 · Endgame chosen: " + e.label + " (" + (res.passed ? "clean" : "complication") + ")");
    state.pendingOffer = null;
    checkAchievements();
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
          var p = el("p", "narrative caption-box" + (b.kind === "epilogue" ? " epilogue-note" : ""), personalize(b.text || ""));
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

  // Character portraits: art/portraits/<name>_<mood>.jpg, else the initials badge.
  var PORTRAIT_ART = { superman: "superman", nightwing: "nightwing", alfred: "alfred", lois: "lois", jimmy: "jimmy", batman: "batman", redhood: "redhood", flash: "flash", aquaman: "aquaman", wonder: "wonder", jonn: "jonn", lantern: "lantern", zatanna: "zatanna", swamp: "swamp", fate: "fate", lex: "lex", metallo: "metallo", brainiac: "brainiac", sinestro: "sinestro", darkseid: "darkseid" };
  var PORTRAIT_MOODS = { calm: true, intense: true, battleworn: true };
  function portraitNode(b) {
    var base = PORTRAIT_ART[b.who || ""];
    if (!base) return el("div", "portrait", b.code || "??");
    var mood = PORTRAIT_MOODS[b.mood] ? b.mood : "calm";
    var p = el("div", "portrait has-img");
    var img = document.createElement("img");
    img.className = "portrait-img";
    img.src = "art/portraits/" + base + "_" + mood + ".jpg";
    img.alt = "";
    img.onerror = function () {
      p.className = "portrait";
      p.textContent = b.code || "??";
    };
    p.appendChild(img);
    return p;
  }

  function sayRow(b) {
    var row = el("div", "dialogue-row " + (b.who || ""));
    row.appendChild(portraitNode(b));
    var box = el("div", "balloon");
    var nameLine = el("div", "speaker-name");
    nameLine.appendChild(document.createTextNode(b.name || ""));
    if (b.dir) {
      nameLine.appendChild(document.createTextNode(" "));
      nameLine.appendChild(el("span", "stage-dir", "(" + b.dir + ")"));
    }
    box.appendChild(nameLine);
    box.appendChild(el("div", "dialogue-text", personalize(b.text || "")));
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
      wrap.appendChild(el("div", "cond-text", personalize(b.text || "")));
      return wrap;
    }
    return el("p", "narrative caption-box", personalize(b.text || ""));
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
    (sc.ring.intro || []).forEach(function (t) { p.appendChild(el("p", "narrative", personalize(t))); });
    var color = state.lockedRing;
    var info = state.ringInfo || {};
    var line = ringLineFor(color, sc);
    p.appendChild(el("div", "ring-line", personalize(line)));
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
      p.appendChild(el("div", "ring-note", "Optional override: " + personalize(sc.ring.override || "Reject the ring's pull to force Green.") + " (Composure " + signed(comp) + " vs DC " + (sc.ring.overrideDc || 14) + ".)"));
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
    saveBtn.appendChild(el("div", "ob-desc", personalize(save.text || "") + (fxSummary(save.fx) ? " (" + fxSummary(save.fx) + ")" : "")));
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
    standBtn.appendChild(el("div", "ob-desc", personalize(stand.text || "") + (fxSummary(stand.fx) ? " (" + fxSummary(stand.fx) + ")" : "")));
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
      var impBadge = el("span", "dc-badge", "1 Surge or " + badge);
      impBadge.setAttribute("title", "Table-Talk / Improv: spend 1 Heroic Surge for automatic success, or roll 1d20 + Stat vs DC (" + badge + "). Once per scene.");
      head.appendChild(impBadge);
      btn.appendChild(head);
      btn.appendChild(el("div", "improv-desc", personalize(imp.desc || "")));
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
    box.appendChild(el("div", "improv-desc", personalize(imp.desc || "")));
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

  function choiceLegend() {
    var box = document.createElement("details");
    box.className = "choice-legend";
    box.setAttribute("title", "Badge = Roll 1d20 + Stat vs DC. OR lanes show both options. Story picks skip the dice. Surge and Improv cost 1 Heroic Surge.");
    var sum = document.createElement("summary");
    sum.className = "legend-tag";
    sum.textContent = "How to read the badges";
    box.appendChild(sum);
    box.appendChild(el("div", "legend-line", "Badge = Roll 1d20 + Stat vs DC. Meet or beat the DC to pass."));
    box.appendChild(el("div", "legend-line", "OR lanes (Stat A · DC a OR Stat B · DC b) = either stat can win; the engine rolls the better lane."));
    box.appendChild(el("div", "legend-line", "Story = no dice. Your pick applies its effects, then a reaction beat shows first."));
    box.appendChild(el("div", "legend-line", "Needs Surge = your −1 Signature Flaw locks this check. Turn the pre-roll Surge toggle above ON (Cost: 1 Surge, rolls 2d20, keeps highest)."));
    box.appendChild(el("div", "legend-line", "Table-Talk / Improv = once per scene. Spend 1 Surge for automatic success, or roll the badge check."));
    return box;
  }

  function renderChoices(sc, ref) {
    var choices = $("choices");
    choices.innerHTML = "";
    var isLedger = (sc.id === "ch33_s3");
    if (isLedger) return;
    if (sc.choicePrompt) choices.appendChild(el("div", "choice-prompt", sc.choicePrompt));

    var scope = scopeOf(sc);
    var hasOptions = !!((sc.options && sc.options.length) || (sc.endgames && sc.endgames.length));
    if (hasOptions) choices.appendChild(choiceLegend());

    // Ch 33 Scene 2: three endgames
    if (sc.endgames && sc.endgames.length) {
      sc.endgames.forEach(function (e, ei) {
        var cls = e.ending === "THE PARAGON" ? "paragon" : e.ending === "THE THREAT" ? "threat" : "wildcard";
        var card = el("div", "endgame-card " + cls);
        card.appendChild(el("div", "eg-name", e.label));
        if (e.requirement) card.appendChild(el("div", "eg-req", "Requirement: " + personalize(e.requirement)));
        card.appendChild(el("div", "eg-action", personalize(e.desc || "")));
        var badge = checkBadge(e, scope, true);
        var btn = el("button", "choice-btn");
        btn.type = "button";
        var head = el("div", "choice-head");
        head.appendChild(el("span", "choice-no", "0" + (ei + 1)));
        var cl = el("span", "cl", "Choose " + e.ending);
        head.appendChild(cl);
        head.appendChild(badgeNode(badge));
        btn.appendChild(head);
        btn.appendChild(el("div", "choice-desc", "This records the final Campaign Ledger. The roll decides whether the landing is clean."));
        btn.addEventListener("click", function () { chooseEndgame(e); });
        card.appendChild(btn);
        choices.appendChild(card);
      });
      return;
    }

    if (sc.options && sc.options.length) {
      sc.options.forEach(function (o, oi) {
        var locked = optionLocked(o, scope);
        var laneCls = locked ? " locked-lane" : (o.check ? "" : " story-lane");
        var btn = el("button", "choice-btn" + laneCls);
        btn.type = "button";
        if (locked) btn.disabled = true;
        var head = el("div", "choice-head");
        head.appendChild(el("span", "choice-no", (oi + 1 < 10 ? "0" : "") + (oi + 1)));
        head.appendChild(el("span", "cl", optionLabelFor(o)));
        var badge = checkBadge(o, scope, true);
        var lockTip = "Locked by your −1 Signature Flaw: this check needs a Heroic Surge in this scene. Turn the pre-roll Surge toggle ON (costs 1 Surge) to attempt it.";
        if (locked) {
          var lockBadge = el("span", "dc-badge locked", "Needs Surge");
          lockBadge.setAttribute("title", lockTip);
          head.appendChild(lockBadge);
        } else {
          head.appendChild(badgeNode(badge));
        }
        btn.appendChild(head);
        var dtext = optionDescFor(o, sc);
        if (dtext) {
          var quote = /^["']/.test(dtext.trim());
          btn.appendChild(el("div", "choice-desc" + (quote ? " quote" : ""), dtext));
        }
        if (locked) btn.appendChild(el("div", "choice-lock", "Signature Flaw: this " + (statLabelFor((normalizeCheck(o.check) || []).map(function (x) { return x.stat; })) || "check") + " action needs a Heroic Surge in this scene. Turn the pre-roll Surge toggle ON (costs 1 Surge, rolls 2d20) to attempt it."));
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

  // Art panel: show art/<sceneId>, else art/chNN for the chapter, else art/<prologueId> for a prologue,
  // else the blue placeholder box. Each base name is tried as .png, then .jpg. All candidates are
  // checked in parallel so a missing scene image does not delay the chapter or prologue image.
  var ART_EXTS = [".png", ".jpg"];
  var artState = { key: null, token: 0, cache: {} };
  function sceneBeat(sc) {
    if (!sc || !sc.id) return "s1";
    var m = String(sc.id).match(/_s(.+)$/);
    return m ? ("s" + m[1]) : "s1";
  }
  function updateArtPanel(sc, ch, pr) {
    var key = sc.id + "|" + (ch ? ch.num : (pr ? pr.id : "pro"));
    if (key === artState.key) return;
    artState.key = key;
    var token = ++artState.token;
    var panel = $("artPanel"), img = $("artImg");
    if (!panel || !img || !panel.classList) return;
    var beat = sceneBeat(sc);
    panel.classList.remove("beat-s1", "beat-s2", "beat-s3", "beat-s3a", "beat-s3b", "beat-s4");
    panel.classList.add("beat-" + beat);
    // Portrait layer for the dialogue/setup beat.
    var portraitEl = $("artPortrait");
    if (portraitEl) {
      if (beat === "s2") {
        var who = null;
        if (sc && Array.isArray(sc.blocks)) {
          for (var bi = 0; bi < sc.blocks.length; bi++) {
            var blk = sc.blocks[bi];
            if (blk && blk.t === "say" && blk.who && Object.prototype.hasOwnProperty.call(PORTRAIT_ART, blk.who)) { who = blk.who; break; }
          }
        }
        if (who) {
          portraitEl.style.backgroundImage = "url('art/portraits/" + PORTRAIT_ART[who] + "_calm.jpg')";
          portraitEl.hidden = false;
          portraitEl.classList.add("has-img");
        } else {
          portraitEl.hidden = true;
          portraitEl.classList.remove("has-img");
          portraitEl.style.backgroundImage = "";
        }
      } else {
        portraitEl.hidden = true;
        portraitEl.classList.remove("has-img");
        portraitEl.style.backgroundImage = "";
      }
    }
    var bases = ["art/" + sc.id];
    // Wire the generated 2x2 grid composite into the ch7 cold open.
    if (sc && sc.id === "ch7_s1") bases.unshift("art/grid_ch07_10");
    if (sc && sc.id === "ch2_s1") bases.unshift("art/grid_ch02_06");
    if (sc && sc.id === "ch4_s1") bases.unshift("art/grid_ch04_08");
    if (sc && sc.id === "ch5_s1") bases.unshift("art/grid_ch04_08");
    if (sc && sc.id === "ch6_s1") bases.unshift("art/grid_ch04_08");
    if (sc && sc.id === "ch8_s1") bases.unshift("art/grid_ch04_08");
    if (sc && sc.id === "ch9_s1") bases.unshift("art/grid_ch09_15");
    if (sc && sc.id === "ch10_s1") bases.unshift("art/grid_ch09_15");
    if (sc && sc.id === "ch14_s1") bases.unshift("art/grid_ch09_15");
    if (sc && sc.id === "ch15_s1") bases.unshift("art/grid_ch09_15");
    if (sc && sc.id === "ch16_s1") bases.unshift("art/grid_ch16_20");
    if (sc && sc.id === "ch18_s1") bases.unshift("art/grid_ch16_20");
    if (sc && sc.id === "ch19_s1") bases.unshift("art/grid_ch16_20");
    if (sc && sc.id === "ch20_s1") bases.unshift("art/grid_ch16_20");
    if (sc && sc.id === "ch22_s1") bases.unshift("art/grid_ch22_26");
    if (sc && sc.id === "ch23_s1") bases.unshift("art/grid_ch22_26");
    if (sc && sc.id === "ch24_s1") bases.unshift("art/grid_ch22_26");
    if (sc && sc.id === "ch26_s1") bases.unshift("art/grid_ch22_26");
    if (sc && sc.id === "ch27_s1") bases.unshift("art/grid_ch27_31");
    if (sc && sc.id === "ch28_s1") bases.unshift("art/grid_ch27_31");
    if (sc && sc.id === "ch30_s1") bases.unshift("art/grid_ch27_31");
    if (sc && sc.id === "ch31_s1") bases.unshift("art/grid_ch27_31");
    if (sc && sc.id === "ch32_s1") bases.unshift("art/ch32_splash");
    if (sc && sc.id === "ch17_s1") bases.unshift("art/grid_ch17_20");
    if (sc && sc.id === "ch13_s1") bases.unshift("art/grid_ch13_16");
    if (sc && sc.id === "ch21_s1") bases.unshift("art/grid_ch21_24");
    if (sc && sc.id === "ch25_s1") bases.unshift("art/grid_ch25_28");
    if (sc && sc.id === "ch29_s1") bases.unshift("art/grid_ch29_32");
    if (sc && sc.id === "ch33_s1") bases.unshift("art/ch33_splash");
    if (ch) {
      var n = Number(ch.num);
      bases.push("art/ch" + (n < 10 ? "0" + n : String(n)));
    }
    if (pr && pr.id) bases.push("art/" + pr.id);
    var sources = [];
    bases.forEach(function (b) { ART_EXTS.forEach(function (x) { sources.push(b + x); }); });
    var results = sources.map(function (s) {
      return artState.cache[s] === true ? "ok" : artState.cache[s] === false ? "no" : null;
    });
    var pending = 0;
    var settled = false;
    function pick() {
      if (settled || token !== artState.token) return;
      var firstOk = -1;
      for (var i = 0; i < results.length; i++) {
        if (results[i] === "ok") { firstOk = i; break; }
      }
      if (firstOk >= 0) {
        for (var j = 0; j < firstOk; j++) { if (results[j] === null) return; }
        settled = true;
        img.src = sources[firstOk];
        img.hidden = false;
        panel.classList.add("has-art");
      } else if (pending === 0) {
        settled = true;
        panel.classList.remove("has-art");
        img.hidden = true;
      }
    }
    panel.classList.remove("has-art");
    img.hidden = true;
    sources.forEach(function (src, i) {
      if (results[i] !== null) return;
      pending++;
      var probe = document.createElement("img");
      probe.onload = function () { artState.cache[src] = true; results[i] = "ok"; pending--; pick(); };
      probe.onerror = function () { artState.cache[src] = false; results[i] = "no"; pending--; pick(); };
      probe.src = src;
    });
    pick();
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
    updateArtPanel(sc, ch, pr);

    // Scene meta
    $("sceneChapter").textContent = ch ? ("Chapter " + ch.num + " of 33 · " + ch.title) : ("Origin Prologue · " + (pr ? pr.origin : ""));
    $("sceneLocation").textContent = (sc.label || "Scene") + (sc.title ? " · " + sc.title : "");
    var loc = sceneLocation(sc, ch);
    // Cold-Open Splash header: chapter, location, time and art stay pinned above the scene page.
    var coldOpen = ch ? (sc.id === ch.start) : !!(pr && pr.start === sc.id);
    var splashEl = $("splash");
    if (splashEl && splashEl.classList) splashEl.classList.toggle("cold-open", coldOpen);
    var chapterLine = ch ? ("CHAPTER " + ch.num + " OF 33") : "ORIGIN PROLOGUE";
    $("splashKicker").textContent = (coldOpen ? "COLD OPEN · " + chapterLine : chapterLine + " · " + String(sc.label || "SCENE").toUpperCase());
    $("splashTitle").textContent = ch ? ch.title : (pr ? pr.title : "Origin Prologue");
    $("splashWhere").textContent = loc || (ch ? (ch.place || ch.title) : (pr ? pr.origin : "Origin Prologue"));

    // Scene body (the Chapter 33 ledger scene uses only the engine ledger, not the doc's template lines)
    var body = $("sceneBody");
    body.innerHTML = "";
    var isLedger = (sc.id === "ch33_s3");
    if (!isLedger) {
      // First plain narration block of the scene becomes the muted-yellow scene-opener caption strip.
      var openerDone = false;
      function addBlock(b) {
        var node = blockNode(b);
        if (!openerDone && b.t !== "say" && !b.when) {
          if (node && node.classList) node.classList.add("caption-opener");
          openerDone = true;
        }
        body.appendChild(node);
      }
      // Shared Scene 3 ("Action Choices") has no prose of its own: carry the 3A/3B opening text onto it so the screen is not blank.
      if (sc.isShared3 && state.prevSceneId) {
        var prevRef = getRef(state.prevSceneId);
        if (prevRef && prevRef.scene && !prevRef.scene.isShared3 && /_s3[ab]$/.test(prevRef.scene.id) && prevRef.chapter && ch && prevRef.chapter.num === ch.num) {
          prevRef.scene.blocks.forEach(function (b) { if (!b.when || condMet(b.when)) addBlock(b); });
        }
      }
      (sc.blocks || []).forEach(function (b) {
        if (b.when && !condMet(b.when)) return;
        addBlock(b);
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

    // Offer / Improv / Surge / Beat / Choices
    var offerWrap = $("offerWrap");
    offerWrap.innerHTML = "";
    var beatActive = !!(state.pendingBeat && state.pendingBeat.sceneId === sc.id && !isLedger);
    if (state.pendingBeat && !beatActive) state.pendingBeat = null;
    var pendingOfferActive = !beatActive && !!(state.pendingOffer && sc.counterOffer);
    if (pendingOfferActive) {
      offerWrap.style.display = "block";
      offerWrap.appendChild(offerPanel(sc));
    } else {
      offerWrap.style.display = "none";
    }

    var hasCheck = (sc.options || []).some(function (o) { return !!o.check; }) || (sc.endgames || []).some(function (e) { return !!e.check; });
    var showControls = !ringPending && !pendingOfferActive && !beatActive && !isLedger;
    var surgeBar = $("surgeBar");
    if (showControls && hasCheck) {
      surgeBar.style.display = "flex";
      $("btnSurge").textContent = ui.useSurge ? "ON — next roll costs 1 Surge" : "OFF — no Surge spent";
      $("btnSurge").setAttribute("title", "Pre-roll modifier only. Arm this before you pick a check. When armed, your next d20 check rolls 2d20 and keeps the higher, and spends 1 Heroic Surge.");
      $("btnSurge").classList.toggle("on", !!ui.useSurge);
      $("btnSurge").disabled = state.surges < 1;
      $("surgeText").innerHTML = "<strong>Pre-Roll Modifier · Heroic Surge: Roll with Advantage</strong> (2d20, keep highest) · Cost: 1 Surge · You have " + state.surges + "/" + state.maxSurges + " Surges" + (ui.useSurge ? " · <b>ARMED</b> for your next check" : " · OFF");
    } else {
      surgeBar.style.display = "none";
      if (!showControls) ui.useSurge = false;
    }

    if (showControls) renderImprov(sc, scope); else { $("improvWrap").innerHTML = ""; $("improvWrap").style.display = "none"; }
    if (showControls) renderChoices(sc, ref); else $("choices").innerHTML = "";
    renderBeat(beatActive);

    renderSheet();
  }

  // -----------------------------------------------------------------------------------
  // Achievements tab + Story Flowchart tab (Sheet modal)
  // -----------------------------------------------------------------------------------
  function renderAchievements(root) {
    var unlocked = Object.keys(state.achievements || {}).length;
    var head = el("div", "ach-head");
    head.appendChild(el("div", "ach-count", unlocked + " / " + ACHIEVEMENTS.length + " Unlocked"));
    var bar = el("div", "ach-bar");
    var fill = el("div", "ach-fill");
    fill.style.width = Math.round((unlocked / ACHIEVEMENTS.length) * 100) + "%";
    bar.appendChild(fill);
    head.appendChild(bar);
    head.appendChild(el("div", "hint", "Unlocked achievements and Story Flowchart history are kept in a separate Trophy Log, so Reset keeps your trophies. Clear browser data to wipe them."));
    root.appendChild(head);
    ["Story", "Branches", "Endings", "Feats"].forEach(function (grp) {
      var list = ACHIEVEMENTS.filter(function (a) { return a.group === grp; });
      if (!list.length) return;
      var got = list.filter(function (a) { return !!state.achievements[a.id]; }).length;
      root.appendChild(el("div", "sheet-label", grp + " — " + got + " / " + list.length));
      var wrap = el("div", "ach-list");
      list.forEach(function (a) {
        var on = !!state.achievements[a.id];
        var item = el("div", "ach-item" + (on ? " unlocked" : " locked"));
        item.setAttribute("data-ach", a.id);
        var top = el("div", "ach-top");
        top.appendChild(el("span", "ach-name", a.name));
        top.appendChild(el("span", "ach-state", on ? "UNLOCKED" : "LOCKED"));
        item.appendChild(top);
        item.appendChild(el("div", "ach-desc", a.desc));
        if (on) item.appendChild(el("div", "ach-when", "Unlocked " + String(state.achievements[a.id]).slice(0, 10)));
        wrap.appendChild(item);
      });
      root.appendChild(wrap);
    });
  }

  function flowVisited(id) {
    return !!(state.flowchart && ((state.flowchart.visited && state.flowchart.visited[id]) || state.entered[id]));
  }
  function sceneOrderKey(id) {
    var m = /_s(\d+[ab]?)$/.exec(id);
    if (!m) return 9;
    var n = parseInt(m[1], 10);
    var suffix = m[1].replace(/^\d+/, "");
    return n + (suffix === "a" ? 0.1 : suffix === "b" ? 0.2 : 0.3);
  }
  function shortSceneTitle(t) {
    return String(t || "").replace(/\s*\(Unlocked on .*?\)\s*$/i, "").replace(/\s*\(Unlocked on .*$/i, "");
  }
  function flowTargetLabel(next) {
    if (!next) return "";
    if (next === "__next__") return "Next chapter";
    if (next === "__ledger__") return "Final Ledger";
    var r = getRef(next);
    if (r && r.scene) return (r.scene.label || "Scene") + (r.scene.title ? " · " + shortSceneTitle(r.scene.title) : "");
    return String(next);
  }

  function flowChapterSection(title, items, chapterReached, openDefault) {
    var visitedN = items.filter(function (x) { return flowVisited(x.scene.id); }).length;
    var det = document.createElement("details");
    det.className = "fc-chapter" + (chapterReached ? " reached" : " locked");
    if (openDefault) det.open = true;
    var sum = document.createElement("summary");
    sum.className = "fc-summary";
    sum.appendChild(el("span", "fc-ch-title", title));
    sum.appendChild(el("span", "fc-ch-meta", visitedN + "/" + items.length + " reached"));
    det.appendChild(sum);
    items.forEach(function (it) { det.appendChild(flowSceneNode(it.scene, chapterReached)); });
    return det;
  }

  function flowSceneNode(sc, chapterReached) {
    var visited = flowVisited(sc.id);
    var recs = ((state.flowchart && state.flowchart.choices) || []).filter(function (r) { return r.sceneId === sc.id; });
    var branch = /_s3a$/.test(sc.id) ? "3A" : /_s3b$/.test(sc.id) ? "3B" : "";
    var node = el("div", "fc-node" + (visited ? " visited" : " locked") + (branch ? " branch" : ""));
    node.setAttribute("data-scene", sc.id);
    node.setAttribute("data-visited", visited ? "true" : "false");
    var top = el("div", "fc-node-top");
    top.appendChild(el("span", "fc-label", sc.label || "Scene"));
    if (branch) top.appendChild(el("span", "fc-tag branch", branch + " BRANCH"));
    if (sc.ring) top.appendChild(el("span", "fc-tag ring", "RING LOCK"));
    if (sc.counterOffer) top.appendChild(el("span", "fc-tag offer" + (recs.some(function (r) { return r.kind === "offer"; }) ? " on" : ""), "COUNTER-OFFER · " + sc.counterOffer.kind));
    if (sc.endgames && sc.endgames.length) top.appendChild(el("span", "fc-tag branch", "ENDGAME"));
    top.appendChild(el("span", "fc-state", visited ? "REACHED" : "LOCKED"));
    node.appendChild(top);

    var showTitle = visited || chapterReached || sc.id === "ch33_s3";
    var titleText = showTitle && sc.title ? shortSceneTitle(sc.title) : "Undiscovered";
    if (sc.id === "ch33_s3") titleText = showTitle ? "Final Ledger" : "Undiscovered";
    node.appendChild(el("div", "fc-title", titleText));

    if (!visited) {
      var note = branch ? "Alternate branch — not taken this run."
        : (sc.id === "ch33_s3" ? "Locked until an endgame is chosen."
          : (chapterReached ? "Not reached on this path." : "Undiscovered — reach this chapter to reveal it."));
      node.appendChild(el("div", "fc-locked-note", note));
    }

    // Taken choices (full color) and untaken alternates (dimmed) for reached chapters
    if (visited || chapterReached) {
      var wrap = el("div", "fc-choices");
      (sc.options || []).forEach(function (o, oi) {
        var rec = null;
        recs.forEach(function (r) { if (r.kind === "option" && r.oi === oi) rec = r; });
        var row = el("div", "fc-choice " + (rec ? "taken" + (rec.result === "FAIL" ? " fail" : "") : " alt"));
        row.appendChild(el("span", "fc-choice-label", (rec ? "✓ " : "○ ") + optionLabelFor(o)));
        if (rec) {
          row.appendChild(el("span", "fc-res " + (rec.result === "FAIL" ? "fail" : rec.result === "MIXED" ? "mixed" : "pass"), rec.result));
          if (rec.next) row.appendChild(el("span", "fc-next", "→ " + flowTargetLabel(rec.next)));
        } else {
          row.appendChild(el("span", "fc-alt-tag", visited ? "Alternate pick" : "Undiscovered"));
        }
        wrap.appendChild(row);
      });
      recs.forEach(function (r) {
        if (r.kind === "option") return;
        var row = el("div", "fc-choice taken" + (r.result === "FAIL" ? " fail" : ""));
        row.appendChild(el("span", "fc-choice-label", "✓ " + r.label));
        row.appendChild(el("span", "fc-res " + (r.result === "FAIL" ? "fail" : "pass"), r.result));
        if (r.next) row.appendChild(el("span", "fc-next", "→ " + flowTargetLabel(r.next)));
        wrap.appendChild(row);
      });
      if (sc.counterOffer && !recs.some(function (r) { return r.kind === "offer"; })) {
        var cor = el("div", "fc-choice alt");
        cor.appendChild(el("span", "fc-choice-label", "○ " + sc.counterOffer.kind + " Counter-Offer (not triggered)"));
        cor.appendChild(el("span", "fc-alt-tag", "Branch"));
        wrap.appendChild(cor);
      }
      if (sc.autoNext) {
        var auto = el("div", "fc-choice auto");
        auto.appendChild(el("span", "fc-choice-label", "→ Auto-continues to " + flowTargetLabel(sc.autoNext)));
        wrap.appendChild(auto);
      }
      if (wrap.children.length) node.appendChild(wrap);
    }

    // Endings: unlocked endings in color, locked endings dimmed with no spoiler text
    if (sc.endgames && sc.endgames.length) {
      var ew = el("div", "fc-endings");
      var ends = (state.flowchart && state.flowchart.endings) || {};
      sc.endgames.forEach(function (e) {
        var info = ends[e.ending];
        var on = !!info;
        var en = el("div", "fc-ending " + (on ? "unlocked" : "locked"));
        var et = el("div", "fc-ending-top");
        et.appendChild(el("span", "fc-ending-label", "Ending " + (e.letter || "") + " · " + (on ? e.ending : "Undiscovered ending")));
        et.appendChild(el("span", "fc-state", on ? "UNLOCKED" : "LOCKED"));
        en.appendChild(et);
        if (on) {
          en.appendChild(el("div", "fc-ending-desc", personalize(e.desc || "")));
          en.appendChild(el("div", "fc-ending-note", (info.result === "clean" ? "Clean landing · endgame roll passed" : "Complication · endgame roll failed") + (e.requirement ? " · " + personalize(e.requirement) : "") + (info.at ? " · " + String(info.at).slice(0, 10) : "")));
        } else {
          en.appendChild(el("div", "fc-ending-desc", "Locked. Reach Chapter 33 and pick this endgame path to reveal its title and epilogue."));
        }
        ew.appendChild(en);
      });
      node.appendChild(ew);
    }
    return node;
  }

  function renderFlowchart(root) {
    var total = 0, seen = 0;
    var choiceCount = ((state.flowchart && state.flowchart.choices) || []).length;
    var head = el("div", "fc-head");
    head.appendChild(el("div", "fc-kicker", "ISSUE PROOF · BRANCH MAP"));
    var pr = PROLOGUE_BY_ORIGIN[state.profile.origin];
    var prItems = [];
    if (pr) {
      prItems = Object.keys(pr.scenes).sort(function (a, b) { return sceneOrderKey(a) - sceneOrderKey(b); }).map(function (id) { return { id: id, scene: pr.scenes[id] }; });
      prItems.forEach(function (x) { total++; if (flowVisited(x.id)) seen++; });
    }
    var rows = [];
    DATA.chapters.forEach(function (ch) {
      var items = Object.keys(ch.scenes).sort(function (a, b) { return sceneOrderKey(a) - sceneOrderKey(b); }).map(function (id) { return { id: id, scene: ch.scenes[id] }; });
      items.forEach(function (x) { total++; if (flowVisited(x.id)) seen++; });
      rows.push({ ch: ch, items: items, reached: items.some(function (x) { return flowVisited(x.id); }) });
    });
    head.appendChild(el("div", "ach-count", "Story Flowchart · " + seen + " / " + total + " scenes reached"));
    head.appendChild(el("div", "fc-head-line", choiceCount + " choices recorded · Full color = reached node or taken choice · Dimmed = locked scene, unseen branch, or alternate pick. Undiscovered endings stay hidden until you unlock them."));
    root.appendChild(head);
    if (pr) root.appendChild(flowChapterSection("Origin Prologue · " + pr.origin + " — " + pr.title, prItems, prItems.some(function (x) { return flowVisited(x.id); }), state.chapterNum === 0));
    rows.forEach(function (r) {
      var title = "Chapter " + r.ch.num + " · " + (r.reached ? r.ch.title : "Undiscovered");
      root.appendChild(flowChapterSection(title, r.items, r.reached, state.chapterNum === r.ch.num));
    });
  }

  // -----------------------------------------------------------------------------------
  // Character sheet drawer
  // -----------------------------------------------------------------------------------
  function renderSheet() {
    var tab = ui.sheetTab || "hero";
    var achCount = Object.keys(state.achievements || {}).length;
    var tabHero = $("tabHero"), tabAch = $("tabAch"), tabFlow = $("tabFlow");
    if (tabHero) tabHero.classList.toggle("sel", tab === "hero");
    if (tabAch) {
      tabAch.textContent = "Achievements (" + achCount + "/" + ACHIEVEMENTS.length + ")";
      tabAch.classList.toggle("sel", tab === "achievements");
    }
    if (tabFlow) tabFlow.classList.toggle("sel", tab === "flowchart");
    var root = $("sheetBody");
    root.innerHTML = "";
    if (tab === "achievements") {
      $("sheetTitle").textContent = "Achievements";
      $("sheetSub").textContent = achCount + " of " + ACHIEVEMENTS.length + " unlocked · Reset keeps these trophies.";
      renderAchievements(root);
      return;
    }
    if (tab === "flowchart") {
      $("sheetTitle").textContent = "Story Flowchart";
      $("sheetSub").textContent = "Issue Proof · Branch Map — inked paths are reached; ghosted branches stay locked.";
      if (!state.created) { root.appendChild(el("div", "hint", "Create a hero to start the Story Flowchart.")); return; }
      renderFlowchart(root);
      return;
    }
    var hero = state.profile.heroName || "Unnamed Hero";
    var civ = state.profile.civilianName || "Unnamed Civilian";
    $("sheetTitle").textContent = state.created ? (civ + ' — "' + hero + '"') : "No hero yet";
    var sub = state.created
      ? (state.profile.origin + " · " + state.profile.archetype + " · Tier " + state.powerTier + " Power Control" + (state.lockedRing ? (" · " + state.lockedRing + " Ring") : ""))
      : "Create a hero to begin.";
    $("sheetSub").textContent = sub;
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
    // Carried trophies: keep achievements + flowchart history from the Trophy Log / reset state.
    old.achievements = state.achievements || {};
    old.flowchart = state.flowchart || { visited: {}, choices: [], endings: {} };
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
  $("tabHero").addEventListener("click", function () { ui.sheetTab = "hero"; renderSheet(); });
  $("tabAch").addEventListener("click", function () { ui.sheetTab = "achievements"; renderSheet(); });
  $("tabFlow").addEventListener("click", function () { ui.sheetTab = "flowchart"; renderSheet(); });
  $("btnReset").addEventListener("click", function () {
    var ok = true;
    try { ok = window.confirm("Reset the campaign and return to character creation? Your unlocked Achievements and Story Flowchart stay saved in the Trophy Log."); } catch (e) { ok = true; }
    if (!ok) return;
    writeTrophyLog();
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
    state = freshState();
    mergeTrophyLog(state); // keep unlocked achievements + flowchart history across Reset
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
