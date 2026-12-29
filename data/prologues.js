/* Origin Prologues — Section 8 of the DC Universe RPG Game Design & Character Bible.
   Hand-wired from Section 8 ("Playable Origin Prologues"). Each prologue sets the persistent
   origin flag (relic / lab / metagene) and hands off to Chapter 1, Scene 1. */
(function () {
  var WP = (window.WP_DATA = window.WP_DATA || { chapters: [], prologues: [] });

  WP.prologues.push(
    {
      id: "pro_relic", origin: "Alien Relic", originFlag: "relic",
      title: "Wrong Place, Wrong Cargo", start: "pro_relic_1", next: "ch1_s1",
      scenes: {
        pro_relic_1: {
          id: "pro_relic_1", num: "1", label: "Origin Prologue", title: "Wrong Place, Wrong Cargo",
          blocks: [
            { t: "text", text: "Blüdhaven Harbor, Berth 7 — 1:18 AM. Light rain, diesel smell, busted crate half-submerged between two barges." },
            { t: "text", text: "A rusted shipping container slips its winch and splits open, revealing a palm-sized slab of dead-looking off-world metal humming low enough to vibrate in your back teeth. Two unmarked SUVs roll down the gravel pier with headlights killed." }
          ],
          flaw: null,
          choicePrompt: "The SUVs are seconds out. What do you do?",
          options: [
            {
              n: 1, label: "Pry It Out Before They Reach It",
              desc: "Lever the slab out before the buyers reach the crate.",
              check: { any: [{ stats: ["Impact"], dc: 11 }, { stats: ["Tactics"], dc: 12 }] },
              success: { text: "The casing splits and fuses straight to you; your archetype kicks in wild, blowing out the nearest crane light.", fx: {} },
              fail: { text: "The casing splits and fuses straight to you; your archetype kicks in wild, blowing out the nearest crane light—and the backwash drops you hard against the barge rail.", fx: { hp: -1 } }
            },
            {
              n: 2, label: "Dump the Container Back in the Water",
              desc: "Bury the crate before the SUVs can claim it.",
              check: { any: [{ stats: ["Reflex"], dc: 11 }, { stats: ["Composure"], dc: 11 }] },
              success: { text: "You try to bury it. It latches on anyway, and the shockwave drops you to one knee behind the forklift.", fx: {} },
              fail: { text: "You try to bury it. It latches on anyway, and the shockwave drops you to one knee behind the forklift. The shock rattles your ribs on the way down.", fx: { hp: -1 } }
            }
          ],
          improv: null, counterOffer: null, autoNext: null, next: "pro_relic_2"
        },
        pro_relic_2: {
          id: "pro_relic_2", num: "2", label: "Origin Prologue", title: "Nightwing Conversation",
          blocks: [
            { t: "text", text: "Dick drops onto the container after the SUVs scatter, tucks his escrima sticks away, and crouches at eye level." },
            { t: "say", name: "Nightwing", who: "nightwing", code: "NW", dir: "", text: "\"Okay—don't move your hands yet. You look like you're about to pass out. Tell me your name, and tell me if anything's actually burning.\"" }
          ],
          flaw: null,
          choicePrompt: "How do you answer Nightwing?",
          options: [
            {
              n: 1, label: "Blunt", desc: "\"I'm fine. That thing didn't drop off a cargo ship.\"", check: null,
              success: { text: "Dick takes the answer in without pushing, eyes flicking once to the humming light at your chest.", fx: {} }, fail: null, next: "pro_relic_3"
            },
            {
              n: 2, label: "Dry", desc: "\"Does this usually happen on your Tuesday nights?\"", check: null,
              success: { text: "Dick huffs a quiet laugh, and some of the tension leaves the pier.", fx: {} }, fail: null, next: "pro_relic_3"
            },
            {
              n: 3, label: "Guarded", desc: "\"Depends. Are you locking me up, or asking if I need a ride?\"", check: null,
              success: { text: "Dick lifts both empty hands where you can see them.", fx: {} }, fail: null, next: "pro_relic_3"
            }
          ],
          improv: null, counterOffer: null, autoNext: null, next: "pro_relic_3"
        },
        pro_relic_3: {
          id: "pro_relic_3", num: "3", label: "Origin Prologue", title: "Batman Steps In",
          blocks: [
            { t: "text", text: "Quiet rooftop twenty minutes later." },
            { t: "say", name: "Batman", who: "batman", code: "BM", dir: "", text: "\"It's off-world. Not Reach, not Thanagarian—older, or stripped down. Dick thinks you're not working for the buyers.\"" },
            { t: "say", name: "Batman", who: "batman", code: "BM", dir: "glances at Dick—quiet trust", text: "\"Good enough for now. Come upstairs when your pulse levels out. I need a baseline before they ping you again.\"" }
          ],
          flaw: null, choicePrompt: null, options: [], improv: null, counterOffer: null, autoNext: "ch1_s1"
        }
      }
    },

    {
      id: "pro_lab", origin: "Lab Accident", originFlag: "lab",
      title: "Night Shift Cleanup", start: "pro_lab_1", next: "ch1_s1",
      scenes: {
        pro_lab_1: {
          id: "pro_lab_1", num: "1", label: "Origin Prologue", title: "Night Shift Cleanup",
          blocks: [
            { t: "text", text: "Sub-Level 2, S.T.A.R. Labs / LexCorp Annex, Blüdhaven outskirts — 11:52 PM. Emergency red lights, cracked safety glass, sprinkler mist." },
            { t: "text", text: "A containment line blew after the brass left; somebody killed the main alarms from the front desk so the city wouldn't hear. Trapped between a venting test chamber and a locked security bulkhead." }
          ],
          flaw: null,
          choicePrompt: "The chamber is venting. What do you do?",
          options: [
            {
              n: 1, label: "Shut the Valve Manually",
              desc: "Get to the valve and close it before the vent hits the street line.",
              check: { any: [{ stats: ["Resilience"], dc: 12 }, { stats: ["Impact"], dc: 11 }] },
              success: { text: "You eat the blast to keep the vent from hitting the street line; your archetype snaps awake to keep you breathing.", fx: {} },
              fail: { text: "You eat the blast to keep the vent from hitting the street line; your archetype snaps awake to keep you breathing—but the feedback drops you to the floor hard.", fx: { hp: -1 } }
            },
            {
              n: 2, label: "Short the Bulkhead Panel",
              desc: "Bypass the lock and get the bulkhead open before the chamber blows.",
              check: { any: [{ stats: ["Tactics"], dc: 12 }, { stats: ["Reflex"], dc: 11 }] },
              success: { text: "You bypass the lock, but the chamber backfires through the floor grate and hits you anyway.", fx: {} },
              fail: { text: "You bypass the lock, but the chamber backfires through the floor grate and hits you anyway. The shock throws you into the bulkhead frame.", fx: { hp: -1 } }
            }
          ],
          improv: null, counterOffer: null, autoNext: null, next: "pro_lab_2"
        },
        pro_lab_2: {
          id: "pro_lab_2", num: "2", label: "Origin Prologue", title: "Nightwing Conversation",
          blocks: [
            { t: "text", text: "Three black vans turn onto the block as you hit the alley. Dick drops in, clocks the scorched ID badge, and moves you out of the streetlamps." },
            { t: "say", name: "Nightwing", who: "nightwing", code: "NW", dir: "", text: "\"Yeah, alley's clear—no, they killed the building alarms first. Hey. Stick with me, not the streetlamps. Whoever owns that lab doesn't want an ambulance showing up.\"" }
          ],
          flaw: null,
          choicePrompt: "How do you answer Nightwing?",
          options: [
            {
              n: 1, label: "Blunt", desc: "\"They locked the floor down while people were still inside.\"", check: null,
              success: { text: "Dick's jaw tightens once. \"Yeah. That's what I thought.\"", fx: {} }, fail: null, next: "pro_lab_3"
            },
            {
              n: 2, label: "Dry", desc: "\"Pretty sure my boss is voiding my PTO after this.\"", check: null,
              success: { text: "Dick almost smiles. \"Get in line behind the paperwork.\"", fx: {} }, fail: null, next: "pro_lab_3"
            },
            {
              n: 3, label: "Guarded", desc: "\"Why are you helping me instead of handing me to them?\"", check: null,
              success: { text: "Dick meets your eyes. \"Because they'd have left you on the floor.\"", fx: {} }, fail: null, next: "pro_lab_3"
            }
          ],
          improv: null, counterOffer: null, autoNext: null, next: "pro_lab_3"
        },
        pro_lab_3: {
          id: "pro_lab_3", num: "3", label: "Origin Prologue", title: "Batman Steps In",
          blocks: [
            { t: "text", text: "Safe-house garage, 1:05 AM. Bruce inspects the cracked ID under UV light and tosses it onto the steel bench." },
            { t: "say", name: "Batman", who: "batman", code: "BM", dir: "", text: "\"The shell company that leased Sub-Level 2 liquidated its board six months ago. They'll write you off as missing by sunrise. I can get you off their list—if you tell me what was inside that chamber before it vented.\"" }
          ],
          flaw: null, choicePrompt: null, options: [], improv: null, counterOffer: null, autoNext: "ch1_s1"
        }
      }
    },

    {
      id: "pro_metagene", origin: "Metagene", originFlag: "metagene",
      title: "No One Else Was Coming", start: "pro_metagene_1", next: "ch1_s1",
      scenes: {
        pro_metagene_1: {
          id: "pro_metagene_1", num: "1", label: "Origin Prologue", title: "No One Else Was Coming",
          blocks: [
            { t: "text", text: "Eastside Apartment Block, Blüdhaven — 9:14 PM. Smoke rolling out of a third-floor window, sirens still five minutes away." },
            { t: "text", text: "The fire escape is jammed halfway down. A neighbor is screaming on the landing above; the stairwell door is warping hot. Nobody's here in a cape." }
          ],
          flaw: null,
          choicePrompt: "Someone is trapped on the landing. What do you do?",
          options: [
            {
              n: 1, label: "Force the Landing Open",
              desc: "Throw everything into the steel latch and blow the jammed landing clear.",
              check: { any: [{ stats: ["Impact"], dc: 12 }, { stats: ["Resilience"], dc: 11 }] },
              success: { text: "You throw everything into the steel latch. Something inside your chest cracks wide open—your archetype erupts and blows the frame clear.", fx: {} },
              fail: { text: "You throw everything into the steel latch. Something inside your chest cracks wide open—your archetype erupts and blows the frame clear—but the recoil slams you into the stairwell wall.", fx: { hp: -1 } }
            },
            {
              n: 2, label: "Pull Them Down the Drop",
              desc: "Reach for the neighbor and trust your grip.",
              check: { any: [{ stats: ["Reflex"], dc: 12 }, { stats: ["Composure"], dc: 11 }] },
              success: { text: "The rail gives way mid-grab. Pure instinct wakes your powers just fast enough to catch you both before the asphalt.", fx: {} },
              fail: { text: "The rail gives way mid-grab. Pure instinct wakes your powers just fast enough to catch you both before the asphalt—though the landing jar leaves your knees ringing.", fx: { hp: -1 } }
            }
          ],
          improv: null, counterOffer: null, autoNext: null, next: "pro_metagene_2"
        },
        pro_metagene_2: {
          id: "pro_metagene_2", num: "2", label: "Origin Prologue", title: "Nightwing Conversation",
          blocks: [
            { t: "text", text: "Two minutes later as fire trucks roll in, Dick perches across the alley watching you hide your shaking hands in your hoodie sleeves." },
            { t: "say", name: "Nightwing", who: "nightwing", code: "NW", dir: "", text: "\"You can stop clenching your fists. Everybody's looking at the fire trucks, not the alley. That was a pretty good catch.\"" }
          ],
          flaw: null,
          choicePrompt: "How do you answer Nightwing?",
          options: [
            {
              n: 1, label: "Blunt", desc: "\"I didn't mean to do that. I just didn't want to watch them fall.\"", check: null,
              success: { text: "Dick nods slowly. \"That's usually how it starts.\"", fx: {} }, fail: null, next: "pro_metagene_3"
            },
            {
              n: 2, label: "Dry", desc: "\"So... am I supposed to get a costume now, or just a good lawyer?\"", check: null,
              success: { text: "Dick's grin flashes in the dark. \"Let's start with a plan before the tailoring.\"", fx: {} }, fail: null, next: "pro_metagene_3"
            },
            {
              n: 3, label: "Guarded", desc: "\"How long were you watching?\"", check: null,
              success: { text: "\"Long enough,\" Dick says, dropping down from the perch.", fx: {} }, fail: null, next: "pro_metagene_3"
            }
          ],
          improv: null, counterOffer: null, autoNext: null, next: "pro_metagene_3"
        },
        pro_metagene_3: {
          id: "pro_metagene_3", num: "3", label: "Origin Prologue", title: "Batman Steps In",
          blocks: [
            { t: "text", text: "Patches in quietly on Dick's comm during the walk back." },
            { t: "say", name: "Batman", who: "batman", code: "BM", dir: "Comm, patching in quietly", text: "\"No lab signature. No foreign alloy. Metagene activation. Keep him off the grid for forty-eight hours, Dick—if the wrong people pull the traffic-cam frame from that fire escape, he won't get a quiet week again.\"" },
            { t: "say", name: "Nightwing", who: "nightwing", code: "NW", dir: "easy grin", text: "\"That's Bruce for 'welcome to the deep end.'\"" }
          ],
          flaw: null, choicePrompt: null, options: [], improv: null, counterOffer: null, autoNext: "ch1_s1"
        }
      }
    }
  );
})();
