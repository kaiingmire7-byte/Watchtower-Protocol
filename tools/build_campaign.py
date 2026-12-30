#!/usr/bin/env python3
"""
Watchtower Protocol campaign builder.

Reads design-doc.txt (the "DC Universe RPG - Game Design & Character Bible" export)
and pulls each chapter strictly by its Section number and chapter title, then emits
structured campaign data files under data/ that the game engine loads.

Section map (from the design bible):
  Section 8        -> Playable Origin Prologues (hand-authored in data/prologues.js)
  Section 45..49   -> Chapters 1..5
  Section 17..35   -> Chapters 6..24
  Section 36..44   -> Chapters 25..33
  Section 4        -> Lantern Ring Selection rules (encoded in the engine)

Doc defect handled here: Chapter 24's Section 35 ends mid "Shared Scene 3" choices.
The rest of Ch 24 (option 1 fail, options 2-3, Civilian Counter-Offer, Scene 4) was
pasted twice at the tail of Section 36 (Ch 25) and Section 37 (Ch 26). We trim those
two stray tails and append the fuller copy (the one at the end of Section 36) to Ch 24.
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOC_PATH = os.path.join(ROOT, "design-doc.txt")
OUT_DIR = os.path.join(ROOT, "data")

CHAPTER_SECTIONS = {
    1: 45, 2: 46, 3: 47, 4: 48, 5: 49,
    6: 17, 7: 18, 8: 19, 9: 20, 10: 21,
    11: 22, 12: 23, 13: 24, 14: 25, 15: 26,
    16: 27, 17: 28, 18: 29, 19: 30, 20: 31,
    21: 32, 22: 33, 23: 34, 24: 35,
    25: 36, 26: 37, 27: 38, 28: 39, 29: 40,
    30: 41, 31: 42, 32: 43, 33: 44,
}

CHAPTER_TITLES = {
    1: "First Night Out", 2: "Off-Brand Hardware", 3: "Arkham Breakout",
    4: "No Man's Land", 5: "Court of Owls: Night at Wayne Manor",
    6: "Under the Red Hood", 7: "Blüdhaven Homecoming", 8: "Broad Daylight",
    9: "The Man vs. The Machine", 10: "Bottled", 11: "The Watchtower",
    12: "Tower of Babel", 13: "The Fastest Man Alive", 14: "Speed Trap",
    15: "Paradox", 16: "Ambassadors", 17: "Blood & Bronze",
    18: "The God of War", 19: "Surface Tension", 20: "The Crown",
    21: "The Deep", 22: "Test Pilot", 23: "In Brightest Day",
    24: "Sector 2814", 25: "The Quiet Deck", 26: "Hostile Takeover",
    27: "Broken Signal", 28: "Backwards & Bright", 29: "The Green",
    30: "Order & Balance", 31: "Boom Tube", 32: "Darkseid Is",
    33: "The Final Choice",
}

STATS = ["Impact", "Reflex", "Resilience", "Tactics", "Composure", "Clout"]
COLORS = ["Green", "Blue", "Yellow", "Red", "Indigo", "Orange", "Violet"]
TEMPER = ["Paragon", "Pragmatist", "Ruthless"]

ARCH_KEYWORDS = {
    "Magnetism": "Magnetism",
    "Gravity": "Gravity / Telekinesis",
    "Thermal": "Thermal / Heat Siphon",
    "Density": "Density Shifting",
    "Bio-Signal": "Bio-Signal / Neural Static",
    "Elasticity": "Elasticity / Kinetic Rubber",
    "Sonic": "Sonic / Resonance Pulse",
    "Radiation": "Radiation / Spectrum Control",
}

SPEAKERS = [
    # (raw prefix, slug, code)
    ("Nightwing", "nightwing", "NW"), ("Batman", "batman", "BM"),
    ("Alfred", "alfred", "AL"), ("Superman", "superman", "SK"),
    ("Clark", "superman", "SK"), ("Lois", "lois", "LL"),
    ("Jimmy", "jimmy", "JO"), ("The Flash", "flash", "FL"),
    ("Flash", "flash", "FL"), ("Barry", "flash", "FL"),
    ("Hal Jordan", "lantern", "HJ"), ("Green Lantern", "lantern", "HJ"),
    ("Wonder Woman", "wonder", "WW"), ("Diana", "wonder", "WW"),
    ("Aquaman", "aquaman", "AC"), ("Arthur", "aquaman", "AC"),
    ("Martian Manhunter", "jonn", "MM"), ("J'onn", "jonn", "MM"),
    ("Zatanna", "zatanna", "ZZ"), ("Swamp Thing", "swamp", "ST"),
    ("Doctor Fate", "fate", "DF"), ("Darkseid", "darkseid", "DS"),
    ("Lex Luthor", "lex", "LLX"), ("Red Hood", "redhood", "RH"),
    ("Metallo", "metallo", "MT"), ("Brainiac", "brainiac", "BR"),
    ("Sinestro", "sinestro", "SN"),
    ("Orm", "orm", "OR"), ("Ares", "ares", "AR"),
    ("Black Manta", "manta", "BMN"), ("Captain Cold", "cold", "CC"),
    ("Gorilla Grodd", "grodd", "GG"), ("Reverse-Flash", "thawne", "RF"),
    ("Cheetah", "cheetah", "CH"), ("Captain Mala", "mala", "CM"),
    ("Vanguard Commander", "vanguard", "VC"), ("Ra's al Ghul", "ras", "RG"),
]

USER_FLAGS_1_5 = ["clerk_critical", "secrets.ch1_hid_flicker", "ch2_boat_beacon", "dockworker_dead",
                  "secrets.ch2_hid_core_match", "narrows_casualties", "clinic_loss", "ch4_beacon_live",
                  "nml_casualty", "alfred_hurt"]
USER_FLAGS_6_10 = ["ch6_traced_drop", "ch6_railyard_casualty", "ch7_contact_hurt", "ch8_relay_mapped",
                   "ch8_hub_casualty", "ch9_power_line_spotted", "ch9_collar_mapped", "ch9_plaza_casualty",
                   "ch10_tether_mapped", "ch10_node_spoofed", "ch10_dome_casualty"]
USER_FLAGS_11_15 = ["ch11_echo_spotted", "ch12_ras_trace", "ch12_grid_casualty", "ch13_grid_mapped",
                    "ch13_bridge_casualty", "ch14_relay_traced", "ch14_grodd_casualty", "ch15_rig_spotted",
                    "ch15_depot_casualty"]
USER_FLAGS_16_20 = ["ch16_vault_read", "ch16_collar_cracked", "ch16_museum_casualty", "ch17_beacon_spotted",
                    "ch17_buoy_mapped", "ch17_border_casualty", "ch18_spike_spotted", "ch18_relay_cut",
                    "ch18_temple_casualty", "ch19_ping_mapped", "ch19_divers_cut", "ch19_outpost_casualty",
                    "ch20_council_swayed", "ch20_gate_mapped", "ch20_council_casualty"]
USER_FLAGS_21_27 = ["ch21_vault_mapped", "ch21_trench_casualty", "ch22_probe_tracked", "ch22_airfield_casualty",
                    "ch23_pylon_mapped", "ch23_pier_casualty", "ch24_beacon_mapped", "ch24_airspace_casualty",
                    "ch25_vector_locked", "ch25_override_mapped", "ch25_deck_casualty", "ch26_vector_mapped",
                    "ch26_spine_casualty", "ch27_gap_mapped", "ch27_orbit_casualty"]
USER_FLAGS_28_33 = ["ch28_seam_mapped", "ch28_stage_casualty", "ch29_blight_spotted", "ch29_bayou_casualty",
                    "ch30_echo_read", "ch30_loud_seal", "ch31_anchors_mapped", "ch31_ring_casualty",
                    "ch32_omega_mapped", "ch32_ally_casualty", "ch33_backdoor_spotted"]
USER_FLAGS = USER_FLAGS_1_5 + USER_FLAGS_6_10 + USER_FLAGS_11_15 + USER_FLAGS_16_20 + USER_FLAGS_21_27 + USER_FLAGS_28_33

CHUNKS = [(1, 5), (6, 10), (11, 15), (16, 20), (21, 24), (25, 29), (30, 33)]

WARNINGS = []
FX_LEFTOVERS = []


def warn(msg):
    WARNINGS.append(msg)


def is_sep(s):
    t = s.strip()
    return bool(t) and set(t) <= set("_ -")


def norm(s):
    return (s.replace("\u2019", "'").replace("\u2018", "'")
             .replace("\u201c", '"').replace("\u201d", '"')
             .replace("\u2014", "—").replace("\u2212", "-"))


def load_lines():
    raw = open(DOC_PATH, encoding="utf-8-sig", errors="ignore").read()
    raw = raw.replace("\r\n", "\n").replace("\r", "\n")
    return [norm(l) for l in raw.split("\n")]


# --------------------------------------------------------------------------------------
# Effects parsing
# --------------------------------------------------------------------------------------

def parse_stat_words(s):
    if not s:
        return ["*"]
    s2 = s.lower()
    stats = []
    for st in STATS:
        if st.lower() in s2:
            stats.append(st)
    if "power" in s2 or "archetype" in s2:
        if "POWER" not in stats:
            stats.append("POWER")
    if "positioning" in s2 or "stealth" in s2:
        if "Reflex" not in stats:
            stats.append("Reflex")
    if not stats:
        return ["*"]
    out = []
    for x in stats:
        if x not in out:
            out.append(x)
    return out


def _add_bonus(fx, scope, stats, delta):
    lst = fx.setdefault("bonus", [])
    item = {"scope": scope, "stats": stats, "delta": delta}
    if item not in lst:
        lst.append(item)


def _add_dc(fx, scope, stats, delta):
    lst = fx.setdefault("dc", [])
    item = {"scope": scope, "stats": stats, "delta": delta}
    if item not in lst:
        lst.append(item)


def parse_fx(text, ctx="", report=True):
    """Parse mechanical effects out of a prose snippet into an fx dict."""
    fx = {}
    if not text:
        return fx
    work = norm(text)

    def setk(k, v):
        fx[k] = v

    def sub(pattern, handler, flags=re.I):
        nonlocal work

        def repl(m):
            try:
                handler(m)
            except Exception as e:  # pragma: no cover - defensive
                warn(f"fx handler error [{ctx}] {pattern}: {e}")
            return " "

        work, n = re.subn(pattern, repl, work, flags=flags)
        return n

    # --- movement / penalty clearing ------------------------------------------------
    sub(r"Removes?\s+any\s+Scene\s*3B\s+(?:opening\s+|positioning\s+)?penalty", lambda m: setk("clearB3", True))
    # The doc never defines a separate "first-strike bonus"; Scene 3B's +1 DC opening penalty is Jason's only edge there.
    sub(r"Removes?\s+Jason'?s\s+first-strike\s+bonus\s+in\s+Scene\s*3B?", lambda m: setk("clearB3", True))

    # --- bonuses / penalties tied to future scenes ---------------------------------
    def h_grant_next(m):
        _add_bonus(fx, "next", ["*"], int(m.group(1)))

    sub(r"(?:Grants?|Gives?)\s*\+(\d+)\s+on\s+your\s+(?:follow-up\s+roll|next\s+check)", h_grant_next)

    def h_grant_next_stat(m):
        _add_bonus(fx, "next", parse_stat_words(m.group(2)), int(m.group(1)))

    sub(r"Grants?\s*\+(\d+)\s+on\s+your\s+next\s+([A-Za-z]+)\s+check", h_grant_next_stat)

    def h_grant_scene(m):
        _add_bonus(fx, "S" + m.group(2), parse_stat_words(m.group(3)), int(m.group(1)))

    sub(r"Grants?\s*\+(\d+)(?:\s+bonus)?\s+on\s+(?:your\s+)?(?:opening\s+)?Scene\s+(\d+)[AB]?(?:\s+([A-Za-z][A-Za-z/ -]*?))?\s+(?:checks?|roll|opener)\b", h_grant_scene)
    sub(r"Grants?\s*\+(\d+)\s+on\s+Scene\s+(\d+)[AB]?\s+opening\s+(?:roll|check)\b", lambda m: _add_bonus(fx, "S" + m.group(2), ["*"], int(m.group(1))))

    def h_scene_bonus_pos(m):
        _add_bonus(fx, "S" + m.group(2), parse_stat_words(m.group(3)), int(m.group(1)))

    sub(r"(?<![A-Za-z])\+\s?(\d+)\s*(?:bonus\s+)?on\s+(?:your\s+)?(?:opening\s+)?Scene\s+(\d+)[AB]?(?:\s+([A-Za-z][A-Za-z/ -]*?))?\s+(?:checks?|roll|opener)\b", h_scene_bonus_pos)
    sub(r"(?<![A-Za-z])\+\s?(\d+)\s*(?:bonus\s+)?on\s+Scene\s+(\d+)[AB]?\s+opening\s+(?:roll|check)\b", lambda m: _add_bonus(fx, "S" + m.group(2), ["*"], int(m.group(1))))

    def h_scene_malus(m):
        _add_bonus(fx, "S" + m.group(2), parse_stat_words(m.group(3)), -int(m.group(1)))

    sub(r"-\s?(\d+)\s+on\s+(?:your\s+)?Scene\s+(\d+)[AB]?(?:\s+([A-Za-z][A-Za-z/ -]*?))?\s+checks?\b", h_scene_malus)

    def h_next_stat(m):
        _add_bonus(fx, "next", parse_stat_words(m.group(2)), -int(m.group(1)))

    sub(r"-\s?(\d+)\s+on\s+your\s+next\s+([A-Za-z]+)\s+check\b", h_next_stat)
    sub(r"(?:Rattled:\s*)?-\s?(\d+)\s+next\s+check\b", lambda m: _add_bonus(fx, "next", ["*"], -int(m.group(1))))
    sub(r"-\s?(\d+)\s+on\s+your\s+next\s+check\b", lambda m: _add_bonus(fx, "next", ["*"], -int(m.group(1))))

    def h_dc_scene(m):
        _add_dc(fx, "S" + m.group(2), parse_stat_words(m.group(3)), int(m.group(1)))

    sub(r"\+\s?(\d+)\s*DC\s+on\s+(?:your\s+)?Scene\s+(\d+)[AB]?(?:\s+([A-Za-z][A-Za-z/ -]*?))?\s+(?:checks?|overrides?)\b", h_dc_scene)

    def h_dc_to(m):
        _add_dc(fx, "S" + m.group(3), parse_stat_words(m.group(2)), int(m.group(1)))

    sub(r"\+\s?(\d+)\s*DC\s+(?:to|in|on)\s+([^.;()]*?)\bScene\s+(\d+)[AB]?", h_dc_to)
    sub(r"\+\s?(\d+)\s*DC\s+in\s+Scene\s+(\d+)[AB]?", lambda m: _add_dc(fx, "S" + m.group(2), ["*"], int(m.group(1))))

    def h_hp_delay(m):
        lst = fx.setdefault("hpDelay", [])
        item = {"scope": "S" + m.group(2), "delta": -int(m.group(1))}
        if item not in lst:
            lst.append(item)

    sub(r"-\s?(\d+)\s+HP\s+(?:starting|entering)\s+Scene\s+(\d+)[AB]?", h_hp_delay)

    def h_hp_finale(m):
        lst = fx.setdefault("hpDelay", [])
        item = {"scope": "S2", "delta": -int(m.group(1))}
        if item not in lst:
            lst.append(item)

    sub(r"-\s?(\d+)\s+HP\s+entering\s+(?:the\s+)?finale\b", h_hp_finale)

    def h_surge_lock(m):
        lst = fx.setdefault("requireSurge", [])
        item = {"scope": "S" + m.group(1), "stats": ["POWER", "Impact"]}
        if item not in lst:
            lst.append(item)

    sub(r"can'?t\s+[^.;()]*?\bScene\s+(\d+)[AB]?\s+without\s+a\s+Surge", h_surge_lock)

    sub(r"Grants?\s*\+(\d+)\s+on\s+your\s+opener\b", lambda m: _add_bonus(fx, "next", ["*"], int(m.group(1))))
    sub(r"Removes?\s+your\s+-\d+\s+flaw\s+penalty\s+for\s+Scene\s+(\d+)[AB]?", lambda m: fx.__setitem__("clearFlaw", "S" + m.group(1)))
    sub(r"(?<![A-Za-z])\+\s?(\d+)\s*(?:bonus\s+)?on\s+(?:your\s+)?(?:opening\s+)?Scene\s+(\d+)[AB]?\s*(?=[,;.)]|$)", lambda m: _add_bonus(fx, "S" + m.group(2), ["*"], int(m.group(1))))
    sub(r"-\s?(\d+)\s+on\s+([A-Za-z][A-Za-z/ -]*?)\s+checks?\s+in\s+Scene\s+(\d+)[AB]?", lambda m: _add_bonus(fx, "S" + m.group(3), parse_stat_words(m.group(2)), -int(m.group(1))))
    sub(r"\+\s?(\d+)\s*DC\s+to\s+([^.;()]+?)(?=[.;)]|$)", lambda m: _add_dc(fx, "next", parse_stat_words(m.group(2)), int(m.group(1))))

    # --- ring ------------------------------------------------------------------------
    sub(r"\+\s?(\d+)\s+to\s+your\s+locked\s+Spectrum\s+aspect", lambda m: setk("ringBoost", int(m.group(1))))

    # --- basic meters ----------------------------------------------------------------
    def signed(v):
        return int(v.replace(" ", ""))

    def h_trust(m):
        fx["trust"] = fx.get("trust", 0) + signed(m.group(1))

    def h_bond(m):
        fx["bond"] = fx.get("bond", 0) + signed(m.group(1))

    for pat in [r"([+-]\s?\d+)\s*%?\s*League Trust", r"League Trust\s*([+-]\s?\d+)\s*%?"]:
        sub(pat, h_trust)
    for pat in [r"([+-]\s?\d+)\s*%?\s*Nightwing's Bond", r"Nightwing's Bond\s*([+-]\s?\d+)\s*%?"]:
        sub(pat, h_bond)
    sub(r"([+-]\s?\d+)\s*HP\b", lambda m: fx.__setitem__("hp", fx.get("hp", 0) + signed(m.group(1))))
    sub(r"([+-]\s?\d+)\s*%?\s*(Green|Blue|Yellow|Red|Indigo|Orange|Violet)\b(?!\s*lane)",
        lambda m: fx.setdefault("lantern", {}).__setitem__(m.group(2), fx.get("lantern", {}).get(m.group(2), 0) + signed(m.group(1))))
    sub(r"([+-]\s?\d+)\s*(Paragon|Pragmatist|Ruthless)\b",
        lambda m: fx.setdefault("temper", {}).__setitem__(m.group(2), fx.get("temper", {}).get(m.group(2), 0) + signed(m.group(1))))
    sub(r"\b(Paragon|Pragmatist|Ruthless)\s+shift\b",
        lambda m: fx.setdefault("temper", {}).__setitem__(m.group(1), fx.get("temper", {}).get(m.group(1), 0) + 1))
    sub(r"[Uu]nlock(?:s|ed)?\s+Tier\s*(\d+)", lambda m: fx.__setitem__("tier", int(m.group(1))))

    def h_flag(m):
        name = m.group(1)
        if name.startswith("secrets."):
            fx.setdefault("secrets", {})[name.split(".", 1)[1]] = True
        else:
            fx.setdefault("flags", {})[name] = True

    sub(r"\b([A-Za-z][A-Za-z0-9_.]*(?:\.[A-Za-z0-9_]+)?)\s*=\s*true\b", h_flag)

    # --- leftover diagnostic ---------------------------------------------------------
    left = re.sub(r"\s+", " ", work).strip(" ,;.—-()\"'")
    if report and left and re.search(r"(\+\d|-\d|DC\b|\bHP\b|check|Surge|flag|Trust|Bond|Tier|penalt|bonus|Paragon|Pragmatist|Ruthless|Spectrum|unlocks?)", left, re.I):
        benign = left
        benign = re.sub(r"^(?:→\s*)?unlocks?\b.*$", "", benign, flags=re.I)
        benign = re.sub(r"\b(?:intel\s+flag|flag|sets?|logs?|grants?|and\s+grants?|zero\s+HP\s+lost|zero\s+casualties|HP\s+lost|DC)\b", "", benign, flags=re.I)
        benign = re.sub(r"[\s,;:.—\-()/\d+]+", "", benign)
        if len(benign) > 1:
            FX_LEFTOVERS.append(f"[{ctx}] {left[:220]}")
    return fx


def fx_report_paren(text, ctx):
    """Report unparsed mechanics inside a trailing parenthetical (diagnostic only)."""
    tp = trailing_paren(text)
    if not tp:
        return
    inner = tp[2]
    if _has_effect_cue(inner):
        parse_fx(inner, ctx + " fx", True)


def _has_effect_cue(inner):
    return bool(re.search(r"([+\-]\d|\bHP\b|\bDC\b|Scene\s+\d|flag|Trust|Bond|Tier|Unlock|penalt|bonus|Surge|Counter-Offer|Rattled|Spectrum|zero casualt|Sets?\b|Paragon|Pragmatist|Ruthless|Leader|starts? with)", inner, re.I))


def trailing_paren(text):
    t = text.rstrip()
    if not t.endswith(")"):
        return None
    depth = 0
    for i in range(len(t) - 1, -1, -1):
        c = t[i]
        if c == ")":
            depth += 1
        elif c == "(":
            depth -= 1
            if depth == 0:
                return i, len(t) - 1, t[i + 1:-1]
    return None


def strip_mech(text):
    """Remove trailing mechanical parentheticals from display text."""
    t = text.rstrip()
    changed = True
    while changed:
        changed = False
        tp = trailing_paren(t)
        if not tp:
            break
        l, r, inner = tp
        fx = parse_fx(inner, "_strip")
        if _has_effect_cue(inner) or (fx and not re.search(r"[A-Za-z]{4,}\s+[a-z]{3,}\s+[a-z]{3,}", inner)):
            t = t[:l].rstrip(" ,;—-")
            changed = True
    # Remove stray "→ unlocks Scene 3A: Name" fragments
    t = re.sub(r"\s*→\s*unlocks?\s*Scene\s+\d+[AB]?[^.)]*", "", t, flags=re.I)
    t = re.sub(r"\s*\(?\s*Triggers?\s+[A-Za-z ]*Counter-Offer below\.?\s*\)?", "", t, flags=re.I)
    t = t.strip(" ,;—-")
    if t and not re.search(r"[.!?\"']$", t) and re.search(r"[A-Za-z]", t):
        # keep punctuation natural when we stripped a trailing paren
        if re.search(r"\.\s*$", text):
            t += "."
    return t


def split_arch(text):
    """Split 'Magnetism ...; Gravity ...; ...; Radiation ...' into per-archetype clauses."""
    pattern = re.compile(r"(?:^|;\s*)(Magnetism|Gravity|Thermal|Density|Bio-Signal|Elasticity|Sonic|Radiation)\s+")
    matches = list(pattern.finditer(text))
    if len(matches) < 5:
        return None, text
    arch = {}
    for i, m in enumerate(matches):
        start = m.end()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        clause = text[start:end].strip().rstrip(";").strip()
        arch[ARCH_KEYWORDS[m.group(1)]] = clause
    prefix = text[:matches[0].start()].strip(" ;—")
    return arch, prefix


def parse_outcome(text, ctx=""):
    """Parse one Success/Fail/Outcome line -> {text, fx, arch, unlock}."""
    text = text.strip()
    unlock = None
    m = re.search(r"→\s*unlocks?\s*Scene\s+(\d+[AB]?)", text, re.I)
    if m:
        unlock = m.group(1)
    fx = parse_fx(text, ctx, report=False)
    fx_report_paren(text, ctx)
    display = strip_mech(text)
    arch, prefix = split_arch(display)
    if arch:
        display = prefix
    out = {"text": display, "fx": fx}
    if arch:
        out["arch"] = arch
    if unlock:
        out["unlock"] = unlock
    return out


def parse_check(paren):
    m = re.search(r"DC\s*(\d+)", paren)
    if not m:
        return None
    dc = int(m.group(1))
    stats = []
    for st in STATS:
        if re.search(r"\b" + st + r"\b", paren, re.I):
            stats.append(st)
    if re.search(r"Archetype Power Stat|Power Stat|\bpower\b", paren, re.I):
        if "POWER" not in stats:
            stats.append("POWER")
    if not stats:
        return None
    return {"stats": stats, "dc": dc}


# --------------------------------------------------------------------------------------
# Blocks / flaw / conditions / dialogue
# --------------------------------------------------------------------------------------

def parse_condition(raw):
    raw = raw.strip()
    m = re.match(r"^Origin\s*=\s*(Alien Relic|Lab Accident|Metagene)$", raw)
    if m:
        return {"origin": m.group(1)}
    m = re.match(r"^Ch\s*(\d+)\s+([a-z0-9_]+)\s*=\s*true$", raw)
    if m:
        return {"flag": m.group(2)}
    secs = re.findall(r"secrets\.([a-z0-9_]+)", raw)
    if secs:
        if len(secs) == 1:
            return {"secret": secs[0]}
        return {"anySecrets": secs}
    m = re.search(r"any prior casualty flag is true\s*\(([^)]+)\)", raw)
    if m:
        flags = [re.sub(r"^(?:or\s+)", "", x.strip(), flags=re.I) for x in m.group(1).split(",") if x.strip() and x.strip().lower() != "or"]
        flags = [f for f in flags if f]
        return {"anyFlags": flags}
    m = re.search(r"([a-z][a-z0-9_]+)\s*=\s*true", raw)
    if m:
        return {"flag": m.group(1)}
    return {"raw": raw}


def split_dir(rest):
    rest = rest.strip()
    if rest.startswith("("):
        depth = 0
        for i, c in enumerate(rest):
            if c == "(":
                depth += 1
            elif c == ")":
                depth -= 1
                if depth == 0:
                    return rest[1:i].strip(), rest[i + 1:].strip()
    return "", rest


REJECT_NAMES = re.compile(r"^(Success|Fail|Outcome|If |Spend|Let |Action|Epilogue|Ending|Final|Post-Credits|Table-Talk|Choice|Requirement)", re.I)


def speaker_info(name):
    base = re.sub(r"\s*\([^)]*\)\s*$", "", name).strip()
    for prefix, slug, code in SPEAKERS:
        if base.lower().startswith(prefix.lower()):
            return slug, code, base
    # generic fallback
    code = "".join(w[0] for w in base.split()[:3]).upper() or "??"
    slug = re.sub(r"[^a-z0-9]+", "-", base.lower()).strip("-") or "narrator"
    return slug, code[:3], base


# Portrait mood for dialogue lines, keyed by speaker slug and the line's stage direction.
# Moods map to art/portraits/<slug>_<mood>.jpg (calm = normal). A speaker in this
# table with no matching direction falls back to calm and logs a warning.
PORTRAIT_MOODS = {
    "superman": {
        "voice low, completely flat": "intense",
        "crushes the drone's weapon pod surgically with one hand, then looks back over his shoulder—warmth returning": "calm",
        "easy, half-smiling at Lois": "calm",
        "handing you a chilled bottle of water, easy warmth": "calm",
        "smile fading, voice quiet": "intense",
        "standing calmly beside you in his suit, voice low and steady": "calm",
        "voice strained, flat": "battleworn",
        "voice quiet, steady warmth": "battleworn",
        "already hovering ten feet off the plaza marble, cape flat in the dead air, eyes locked on the upper dome": "intense",
        "quiet warmth, resting a hand briefly on your shoulder": "calm",
        "stepping beside you, hand tense on the doorframe": "intense",
        "voice low and steady over open comms, hovering ahead of the ring formation": "intense",
        "voice low, completely steady over the open League band": "intense",
        "quiet, genuine smile": "calm",
    },
    "nightwing": {
        "": "calm",
        "easy, conversational, zero lecture energy": "calm",
        "crouching beside you on the wet awning": "calm",
        "snapping a photo for Bruce": "calm",
        "crouching by the crew lead, checking a pulse he already knows isn't there, voice tight": "intense",
        "dropping quietly beside you on the awning": "calm",
        "quiet, not making it tragic—just honest": "calm",
        "stepping forward half a pace from the bridge hatch, easy warmth holding steady": "calm",
        "easy grin from the doorway": "calm",
        "catches your eye—quiet understanding": "calm",
        "voice tight, heartbroken—one last beat before he steps into formation": "battleworn",
    },
    "alfred": {
        "": "calm",
        "quick and sharp, all courtesy set aside": "intense",
        "tie askew, a smudge of dust on his cheek, voice dry": "battleworn",
    },
    "lois": {
        "doesn't slow down": "intense",
        "clipped, doesn't blink": "calm",
        "already pulling a stunned security guard clear of the broken glass": "battleworn",
        "sprinting back out of the revolving doors with two portable analog radios": "intense",
    },
    "jimmy": {
        "lowering his camera with a grin, wiping dust off the lens": "calm",
        "low behind a concrete bollard, camera up and steady anyway": "battleworn",
        "tugging a spare lens strap tight over his wrist": "intense",
    },
    "batman": {
        "": "calm",
        "checks the zip-tied broker, checks Dick, then looks briefly at you without raising his voice": "calm",
        "flat, no fluff": "calm",
        "quiet, doesn't blink": "intense",
        "staring at the empty rack, voice flat and ice-cold": "intense",
        "doesn't look up, voice flat": "intense",
        "flat, already stepping toward the console": "calm",
        "over comms, clipped": "intense",
        "flat, clipped from the bridge console": "calm",
        "over comms, urgent and clipped": "intense",
        "quiet, flat, no hand near his belt": "battleworn",
        "closes your old matte-black contingency folder once and slides it into the vault slot—no speech, just respect": "calm",
        "flat, ice-cold": "intense",
    },
    "redhood": {
        "": "intense",
        "tapping the wet parapet with a gloved knuckle": "calm",
        "helmet cracked, lens sparking, voice raw, from the smoke": "battleworn",
    },
    "flash": {
        "": "calm",
        "stops right beside you with a paper cup of coffee he definitely didn't have two seconds ago": "calm",
        "easy grin, visor-free energy, already scanning the rooftops": "calm",
        "quiet, genuine—all the tension gone from his shoulders": "calm",
        "quietly, humor fading for a beat": "intense",
        "jaw tight, dropping low into a defensive stance": "intense",
        "voice flat, eyes wide": "battleworn",
    },
    "aquaman": {
        "leaning his trident carefully against the bulkhead with a dull thud, blunt": "calm",
        "flat": "calm",
        "lifts his trident off the bulkhead with a dull thud": "intense",
        "doesn't turn around right away, blunt": "calm",
        "drives the trident tip into the steel grating, steady": "intense",
        "flat, practical, zero drama": "calm",
        "flat, cutting straight through": "intense",
        "flat, already moving toward the floodgate console": "calm",
        "turning calmly toward the deep-sea descent hatch": "calm",
        "low, clipped over the suit comm": "intense",
        "raises the trident, eyes darting from the vault door to the swarm": "intense",
        "blunt, weary, completely serious": "battleworn",
        "nods once, blunt respect": "calm",
    },
    "wonder": {
        "nods once, direct and warm without stiffness": "calm",
        "steady, no contractions": "calm",
        "stands smoothly, voice calm and direct": "calm",
        "raises her shield an inch, calm and immovable": "calm",
        "eyes narrowing slightly, voice quiet and firm": "calm",
        "steps onto the shingle, voice calm and immovable": "calm",
        "eyes narrow, flat": "intense",
        "voice dropping flat and low, hand settling firmly on her sword hilt": "intense",
        "steps forward beside you, shield low but steady, no contractions": "intense",
        "calm, direct—no contractions on the boundary, real warmth underneath": "battleworn",
    },
    "jonn": {
        "hands clasped quietly behind his back, unhurried": "calm",
        "soft, steady": "calm",
        "calm, low, deliberate": "intense",
        "calm, deliberate, unhurried": "calm",
        "voice calm beside you inside the quiet": "battleworn",
        "quiet, steady": "intense",
    },
    "lantern": {
        "spinning a tiny green construct wrench once around his knuckles, easy grin": "calm",
        "dry, sharp edge peeking through": "calm",
        "arms crossed, flat": "intense",
        "dry, conversational, doesn't drop the grin right away": "calm",
        "gritting his teeth, effortless dry humor holding thin": "intense",
        "dry edge gone, dead serious": "intense",
        "dry edge gone, jaw tight, scanning the harbor": "intense",
        "pushes up on one elbow, breathing hard, grim half-grin": "battleworn",
        "quiet, genuine—all the dry edge softened into test-pilot respect": "battleworn",
        "breath steady again, dry test-pilot grin creeping back over the comm": "battleworn",
        "emerald aura flaring bright as his ring climbs back toward full charge": "intense",
        "easy, genuine—the old grudge completely gone": "calm",
        "emerald aura flaring bright beside your left wing": "intense",
        "dry smirk": "calm",
    },
    "zatanna": {
        "quick, theatrical without being cheesy, sharp grin": "calm",
        "backwards incantation snapping crisp off her tongue, dropping two falling sandbags neatly into pillows": "intense",
        "casual grin fading into genuine focus as she glances at your chest": "battleworn",
    },
    "swamp": {
        "slow, resonant, unhurried—like old timber settling in warm wind": "calm",
        "calm, heavy, zero anger": "intense",
        "slow, ancient, quiet finality": "battleworn",
    },
    "fate": {
        "measured, authoritative, zero theatrics": "calm",
        "quiet, weary empathy": "battleworn",
        "calm, plain, zero drama": "intense",
    },
    "lex": {
        "": "calm",
        "snarl flashing under the smile, voice hard": "intense",
        "on a cracked plaza monitor, tie loose, jaw tight": "battleworn",
    },
    "darkseid": {
        "unhurried, absolute, zero wasted words—no shouting, no threats": "calm",
        "unhurried, absolute, zero wasted words": "intense",
        "armor scored, Omega light flaring wild, matter-of-fact": "battleworn",
    },
    "metallo": {
        "flat, mechanical, calm": "calm",
        "targeting optics flaring, voice sharp": "intense",
        "from the wrecked chassis, voice breaking into static": "battleworn",
    },
    "brainiac": {
        "cold, synthesized, perfectly level": "calm",
        "voice sharpening across the plaza speakers": "intense",
        "signal breaking into static, voice distorted": "battleworn",
    },
    "sinestro": {
        "cool, amused, voice carrying across the yellow channel": "calm",
        "cold triumph, voice sharp across the pier": "intense",
        "voice frayed, ring light sputtering over the comm": "battleworn",
    },
}


def say_mood(slug, dirn):
    table = PORTRAIT_MOODS.get(slug)
    if table is None:
        return None
    mood = table.get(dirn)
    if mood is None:
        warn(f"[{slug}] no portrait mood for stage direction: {dirn!r}")
        return "calm"
    return mood


def say_block(name, slug, code, dirn, text):
    block = {"t": "say", "name": name, "who": slug, "code": code, "dir": dirn, "text": text}
    mood = say_mood(slug, dirn)
    if mood:
        block["mood"] = mood
    return block


def flatten_dialogue(name, rest):
    """Normalise dialogue lines into a list of block dicts (some lines have a lead-in sentence)."""
    blocks = []
    rest = rest.strip()
    # Handle patterns like: (action text) "quote" extra
    dirn, text = split_dir(rest)
    if dirn and text:
        slug, code, base = speaker_info(name)
        blocks.append(say_block(name, slug, code, dirn, text))
        return blocks
    slug, code, base = speaker_info(name)
    blocks.append(say_block(name, slug, code, "", rest))
    return blocks


def parse_blocks(raw_lines, ctx=""):
    blocks = []
    flaw = None
    in_flaw = False
    for raw in raw_lines:
        s = raw.strip()
        if not s or is_sep(s):
            continue
        if in_flaw:
            m = re.match(r"^\*\s*\[If (Reflex|Clout|Composure|Tactics|Resilience|Impact) -1\]:\s*(.*)$", s)
            if m:
                stat, rest = m.group(1), m.group(2).strip()
                mc = re.search(r"\s*\(Cost:\s*(.*?)\)\s*$", rest, re.I)
                if mc:
                    cost = mc.group(1).strip()
                    text = rest[:mc.start()].strip()
                else:
                    cost = None
                    text = rest
                if cost is None:
                    warn(f"[{ctx}] flaw variant without (Cost:) for {stat}")
                flaw["variants"][stat] = {"text": text, "cost": cost, "fx": parse_fx(cost or "", f"{ctx} flaw {stat}")}
                continue
            in_flaw = False

        m = re.match(r"^\*\s*\[Live -1 Flaw Beat(?:\s*—\s*(.*?))?\]:?\s*$", s)
        if m:
            intro = (m.group(1) or "").strip().rstrip(":")
            flaw = {"intro": intro, "variants": {}}
            in_flaw = True
            continue

        m = re.match(r"^\*\s*\[If ([^\]]+)\]:\s*(.*)$", s)
        if m:
            cond_raw, rest = m.group(1).strip(), m.group(2).strip()
            when = parse_condition(cond_raw)
            fx = parse_fx(rest, f"{ctx} cond", report=False)
            fx_report_paren(rest, f"{ctx} cond")
            blk = {"t": "text", "when": when, "text": rest}
            if fx:
                blk["fx"] = fx
            blocks.append(blk)
            continue

        # Dialogue line: "* Name: rest"
        m = re.match(r"^\*\s*([^:\[\]]{2,48}?):\s*(.*)$", s)
        if m and not REJECT_NAMES.match(m.group(1).strip()) and not re.match(r"^\d+\.", s[2:]):
            name = m.group(1).strip()
            rest = m.group(2).strip()
            if rest and (rest.startswith("(") or rest.startswith('"') or re.search(r"[A-Za-z]", name)) and "DC " not in name:
                blocks.extend(flatten_dialogue(name, rest))
                continue

        # narrative bullet or plain text
        t = re.sub(r"^\*\s*", "", s).strip()
        if t:
            blocks.append({"t": "text", "text": t})
    return blocks, flaw


# --------------------------------------------------------------------------------------
# Options, improv, counter-offers
# --------------------------------------------------------------------------------------

def split_dash(raw):
    depth = 0
    for i in range(len(raw) - 2):
        c = raw[i]
        if c == "(":
            depth += 1
        elif c == ")":
            depth = max(0, depth - 1)
        elif depth == 0 and raw[i:i + 3] == " — ":
            return raw[:i].strip(), raw[i + 3:].strip()
    return raw.strip(), ""


def process_option_text(raw, subs, ctx):
    """Parse a non-improv option main text + sub-bullets."""
    label_part, desc = split_dash(raw)
    check = None
    label_fx = {}
    label = label_part.strip()
    lm = re.search(r"\(([^()]*)\)\s*$", label_part)
    if lm:
        inner = lm.group(1)
        if re.search(r"DC\s*\d+|lane|Power Stat|Archetype", inner, re.I):
            check = parse_check(inner)
            label = label_part[:lm.start()].strip()
            label_fx = parse_fx(inner, ctx + " label", report=False)
        elif _has_effect_cue(inner):
            label_fx = parse_fx(inner, ctx + " label-fx", report=False)
            fx_report_paren(label_part, ctx + " label-fx")
            label = label_part[:lm.start()].strip()

    inline_sf = None
    desc_main = desc
    # Inline "(Success: ...; Fail: ...)" at the end of the description
    tp = trailing_paren(desc_main)
    if tp and re.search(r"\bSuccess:", tp[2]) and re.search(r"\bFail", tp[2]):
        inner = tp[2]
        desc_main = desc_main[:tp[0]].rstrip()
        m = re.match(r"\s*Success:\s*(.*?)\s*;\s*Fail(?:[^:]*)?:\s*(.*)$", inner, re.S)
        if m:
            inline_sf = (m.group(1).strip(), m.group(2).strip())
        else:
            warn(f"[{ctx}] could not split inline Success/Fail: {inner[:120]}")
    elif tp and not subs and re.search(r"\bSuccess:", tp[2]):
        inner = tp[2]
        desc_main = desc_main[:tp[0]].rstrip()
        m = re.match(r"\s*Success:\s*(.*)$", inner, re.S)
        if m:
            inline_sf = (m.group(1).strip(), None)
    elif tp and not subs:
        # pure inline effect paren
        inner = tp[2]
        if _has_effect_cue(inner) and inner.strip().startswith(("+", "-", "Sets", "intel", "Unlocks", "Tier")):
            desc_main = desc_main[:tp[0]].rstrip()

    desc_fx = parse_fx(desc_main, ctx + " desc", report=False)
    fx_report_paren(desc_main, ctx + " desc")
    if not subs and tp and inline_sf is None:
        desc_fx.update(parse_fx(tp[2], ctx + " desc-paren", report=False))

    def merge_fx(a, b):
        out = json.loads(json.dumps(a))
        for k, v in b.items():
            if k in ("lantern", "temper", "flags", "secrets"):
                out.setdefault(k, {})
                for kk, vv in v.items():
                    out[k][kk] = out[k].get(kk, 0) + vv if not isinstance(vv, bool) else vv
            elif k in ("bonus", "dc", "hpDelay", "requireSurge"):
                out.setdefault(k, [])
                for item in v:
                    if item not in out[k]:
                        out[k].append(item)
            elif k in ("trust", "bond", "hp", "ringBoost"):
                out[k] = out.get(k, 0) + v
            else:
                out[k] = v
        return out

    base_fx = merge_fx(label_fx, desc_fx)

    success = None
    fail = None
    if inline_sf:
        success = parse_outcome(inline_sf[0], ctx + " inlineSuccess")
        success["fx"] = merge_fx(base_fx, success["fx"])
        if re.search(r"Counter-Offer", inline_sf[0], re.I):
            success["offer"] = True
        if inline_sf[1] is not None:
            fail = parse_outcome(inline_sf[1], ctx + " inlineFail")
            fail["fx"] = merge_fx(base_fx, fail["fx"])
            if re.search(r"Counter-Offer", inline_sf[1], re.I):
                fail["offer"] = True
    elif subs:
        for kind, text in subs:
            if kind == "success" and success is None:
                success = parse_outcome(text, ctx + " success")
                if re.search(r"Counter-Offer", text, re.I):
                    success["offer"] = True
            elif kind == "fail" and fail is None:
                fail = parse_outcome(text, ctx + " fail")
                if re.search(r"Counter-Offer", text, re.I):
                    fail["offer"] = True
            elif kind == "outcome" and success is None:
                success = parse_outcome(text, ctx + " outcome")
                if re.search(r"Counter-Offer", text, re.I):
                    success["offer"] = True
            elif kind == "outcome" and fail is None:
                fail = parse_outcome(text, ctx + " outcome")
                if re.search(r"Counter-Offer", text, re.I):
                    fail["offer"] = True
        if success is None:
            success = {"text": desc_main, "fx": {}}
        success["fx"] = merge_fx(base_fx, success.get("fx", {}))
        if fail is not None:
            fail["fx"] = merge_fx(base_fx, fail.get("fx", {}))
    else:
        success = {"text": desc_main, "fx": base_fx}
        fail = None

    return {
        "label": label,
        "desc": desc_main,
        "check": check,
        "success": success,
        "fail": fail,
    }


def parse_improv_line(raw, ctx):
    m = re.match(r"^Table-Talk\s*/\s*Improv\s*\((Spend\s+(\d+)\s+Surge\s+or\s+)?([^)]*?)\)\s*—\s*(.*)$", raw, re.I)
    if not m:
        warn(f"[{ctx}] unparsable Table-Talk line: {raw[:120]}")
        return None
    surge_cost = int(m.group(2)) if m.group(2) else 1
    check_txt = m.group(3)
    desc = m.group(4).strip()
    check = parse_check(check_txt)
    if check is None:
        warn(f"[{ctx}] Table-Talk without DC/stats: {check_txt[:80]}")
    tp = trailing_paren(desc)
    fx = parse_fx(desc, ctx + " improv", report=False)
    fx_report_paren(desc, ctx + " improv")
    display = desc
    if tp and (_has_effect_cue(tp[2]) or re.search(r"flag|Rewrites|removes", tp[2], re.I)):
        display = desc[:tp[0]].rstrip()
    return {"kind": "improv", "label": "Table-Talk / Improv", "desc": display, "check": check,
            "surgeCost": surge_cost, "fx": fx}


def parse_option_region(lines, ctx):
    options = []
    improv = None
    cur = None
    post_lines = []
    for raw in lines:
        s = raw.strip()
        if not s or is_sep(s):
            continue
        m = re.match(r"^\*\s+(\d+)\.\s+(.*)$", raw)
        if m:
            if cur:
                options.append(cur)
            cur = {"n": int(m.group(1)), "main": m.group(2).strip(), "subs": []}
            continue
        m = re.match(r"^\s+\*\s+(.*)$", raw)
        if m and cur is not None:
            sub = m.group(1).strip()
            ms = re.match(r"^(Success|Fail|Outcome)\b([^:]*):\s*(.*)$", sub)
            if ms:
                kind = ms.group(1).lower()
                cur["subs"].append([kind, ms.group(3).strip()])
            else:
                cur.setdefault("extra", []).append(sub)
            continue
        if cur is not None:
            # dialogue / cut lines that follow the option list inside the same scene
            post_lines.append(raw)
        else:
            warn(f"[{ctx}] stray line before first option: {s[:100]}")
    if cur:
        options.append(cur)

    main_options = []
    for o in options:
        raw_main = o["main"]
        if raw_main.lower().startswith("table-talk"):
            imp = parse_improv_line(raw_main, ctx)
            if imp:
                improv = imp
            continue
        if o.get("extra"):
            warn(f"[{ctx}] option {o['n']} has extra lines: {o['extra'][:1]}")
        parsed = process_option_text(raw_main, o["subs"], f"{ctx} opt{o['n']}")
        parsed["n"] = len(main_options) + 1
        main_options.append(parsed)
    return main_options, improv


def parse_unnumbered_options(lines, ctx):
    """Scene-4 style lists without numbers. Returns (options, improv, postBlocks)."""
    options = []
    improv = None
    post_lines = []
    cur = None
    seen_option = False

    def finish():
        nonlocal cur
        if cur is not None:
            parsed = process_option_text(cur["main"], cur["subs"], f"{ctx} opt{len(options)+1}")
            parsed["n"] = len(options) + 1
            options.append(parsed)
            cur = None

    for raw in lines:
        s = raw.strip()
        if not s or is_sep(s):
            continue
        m = re.match(r"^\*\s+(\d+)\.\s+(.*)$", raw)
        if m:
            finish()
            cur = {"main": m.group(2).strip(), "subs": []}
            seen_option = True
            continue
        m = re.match(r"^\*\s+(.*)$", raw)
        if m and not raw.startswith(" "):
            body = m.group(1).strip()
            dm = re.match(r"^([^:\[\]]{2,48}?):\s*(.*)$", body)
            is_dialogue = bool(dm and not REJECT_NAMES.match(dm.group(1).strip()))
            if body.lower().startswith("table-talk"):
                finish()
                improv = parse_improv_line(body, ctx)
                seen_option = True
                continue
            if is_dialogue or body.startswith("(") or body.startswith("→"):
                finish()
                post_lines.append(raw)
                continue
            finish()
            cur = {"main": body, "subs": []}
            seen_option = True
            continue
        m = re.match(r"^\s+\*\s+(.*)$", raw)
        if m and cur is not None:
            sub = m.group(1).strip()
            ms = re.match(r"^(Success|Fail|Outcome)\b([^:]*):\s*(.*)$", sub)
            if ms:
                cur["subs"].append([ms.group(1).lower(), ms.group(3).strip()])
            else:
                cur.setdefault("extra", []).append(sub)
            continue
        # plain narrative line after options
        finish()
        post_lines.append(raw)
    finish()
    post_blocks, _ = parse_blocks(post_lines, ctx + " post") if post_lines else ([], None)
    return options, improv, post_blocks


def parse_counter_offer(lines, ctx):
    header = lines[0].strip()
    m = re.match(r"^(.*?)\s*Counter-Offer\s*\(Last-Second Save[^)]*\):\s*$", header)
    kind = (m.group(1).strip() if m else "Civilian") or "Civilian"
    if m is None:
        warn(f"[{ctx}] odd counter-offer header: {header[:120]}")
    save = None
    stand = None
    for raw in lines[1:]:
        s = raw.strip()
        if not s or is_sep(s):
            continue
        m = re.match(r"^\*\s*Spend\s+(\d+)\s+Heroic\s+Surge\s*\(automatic save\):\s*(.*)$", s, re.I)
        if m:
            save = parse_outcome(m.group(2), ctx + " save")
            save["surgeCost"] = int(m.group(1))
            continue
        m = re.match(r"^\*\s*Let the roll stand:\s*(.*)$", s, re.I)
        if m:
            stand = parse_outcome(m.group(1), ctx + " stand")
            continue
        if not re.match(r"^[A-Z][A-Za-z ]*$", s):
            warn(f"[{ctx}] unexpected counter-offer line: {s[:110]}")
    if save is None or stand is None:
        warn(f"[{ctx}] incomplete counter-offer ({kind}): save={bool(save)} stand={bool(stand)}")
    return {"kind": kind, "save": save, "stand": stand}


def split_counter_offer(lines):
    for i, raw in enumerate(lines):
        if re.match(r"^\s*.*Counter-Offer\s*\(Last-Second Save.*\):\s*$", raw.strip()):
            return lines[:i], lines[i:]
    return lines, None


# --------------------------------------------------------------------------------------
# Scenes / chapters
# --------------------------------------------------------------------------------------

def scene_key(ch, num):
    return f"ch{ch}_s{num.lower()}"


def default_next(ch, num, kind, present, shared3):
    s = lambda n: scene_key(ch, n)
    if ch == 33:
        if num == "1":
            return s("2")
        if num == "2":
            return "__ledger__"
        return None
    if num == "1":
        return s("2")
    if num == "2":
        if kind == "fail":
            return s("3B") if "3B" in present else (s("3") if "3" in present and not shared3 else s("4"))
        return s("3A") if "3A" in present else (s("3") if "3" in present else s("4"))
    if num in ("3A", "3B"):
        return s("3") if shared3 else s("4")
    if num == "3":
        return s("4")
    if num == "4":
        return "__next__"
    return None


def resolve_outcome_next(ch, num, kind, outcome, present, shared3, ctx):
    dflt = default_next(ch, num, kind, present, shared3)
    if not outcome:
        return dflt
    un = outcome.pop("unlock", None)
    if un:
        target = scene_key(ch, un)
        if un in present and (num != "3" or shared3):
            return target
        # e.g. Ch 5 "unlocks Scene 3A: Clean Hold" only names a success state; no separate node
        return dflt
    return dflt


def mark_offer(fail, ctx):
    if fail and re.search(r"Counter-Offer", fail.get("_raw", ""), re.I):
        fail["offer"] = True


def parse_scene_segment(ch, seg, present, shared3):
    num = seg["num"]
    lines = seg["lines"]
    ctx = f"ch{ch} s{num}"
    ci = None
    for i, l in enumerate(lines):
        s = l.strip()
        if re.match(r"^Choice\s+—", s) or (ch == 33 and num == "2" and s.startswith("Choose your Endgame")):
            ci = i
            break
    node = {
        "id": scene_key(ch, num), "num": num, "label": f"Scene {num}", "title": seg["title"],
        "blocks": [], "flaw": None, "choicePrompt": None, "options": [], "improv": None,
        "counterOffer": None, "autoNext": None, "onEnter": None,
    }
    if ci is None:
        blocks, flaw = parse_blocks(lines, ctx)
        node["blocks"] = blocks
        node["flaw"] = flaw
        return node

    pre, post = lines[:ci], lines[ci + 1:]
    blocks, flaw = parse_blocks(pre, ctx)
    node["blocks"] = blocks
    node["flaw"] = flaw
    node["choicePrompt"] = re.sub(r"^Choice\s+—\s*", "", lines[ci].strip())

    if ch == 33 and num == "2":
        node["endgames"] = parse_endgames(post, ctx)
        return node

    opts_raw, counter_raw = split_counter_offer(post)
    has_numbered = any(re.match(r"^\*\s+\d+\.\s", l) for l in opts_raw)
    if has_numbered:
        options, improv = parse_option_region(opts_raw, ctx)
        post_blocks = []
    else:
        options, improv, post_blocks = parse_unnumbered_options(opts_raw, ctx)
    counter = parse_counter_offer(counter_raw, ctx) if counter_raw else None
    if post_blocks:
        node["blocks"].extend(post_blocks)
    if counter:
        node["counterOffer"] = counter
    node["options"] = options
    node["improv"] = improv
    return node


def parse_shared_scene(ch, seg, present):
    """Segment: Shared Scene 3 Action Choices — <prompt>"""
    header = seg["lines"][0].strip()
    m = re.match(r"^Shared Scene 3 Action Choices\s*[—-]\s*(.*)$", header)
    prompt = m.group(1).strip() if m else header
    rest = seg["lines"][1:]
    ctx = f"ch{ch} shared3"
    # split blocks before first option
    first_opt = None
    for i, l in enumerate(rest):
        if re.match(r"^\*\s+\d+\.\s", l):
            first_opt = i
            break
    if first_opt is None:
        warn(f"[{ctx}] no options found")
        pre, post = rest, []
    else:
        pre, post = rest[:first_opt], rest[first_opt:]
    blocks, _ = parse_blocks(pre, ctx)
    opts_raw, counter_raw = split_counter_offer(post)
    options, improv = parse_option_region(opts_raw, ctx)
    blocks.extend(improv.pop("_post", []) if isinstance(improv, dict) else [])
    counter = parse_counter_offer(counter_raw, ctx) if counter_raw else None
    node = {
        "id": f"ch{ch}_s3", "num": "3", "label": "Scene 3", "title": "Action Choices",
        "isShared3": True, "blocks": blocks, "flaw": None, "choicePrompt": prompt,
        "options": options, "improv": improv, "counterOffer": counter,
        "autoNext": None, "onEnter": None,
    }
    return node


def parse_ring_segment(seg):
    lines = [l.strip() for l in seg["lines"] if l.strip()]
    out = {"intro": [], "lines": {}, "override": "", "overrideDc": 14}
    for s in lines[1:]:
        if not s or is_sep(s):
            continue
        m = re.match(r"^\*\s*If (Green|Blue|Indigo|Violet|Yellow|Red|Orange)\b[^:]*:\s*(.*)$", s)
        if m:
            out["lines"][m.group(1)] = m.group(2).strip()
            continue
        m = re.match(r"^\*\s*\d+\.\s*Optional Override\s*\(High Composure DC (\d+)\):\s*(.*)$", s)
        if m:
            out["overrideDc"] = int(m.group(1))
            out["override"] = m.group(2).strip()
            continue
        if s.startswith("*") and re.match(r"^\*\s*\d+\.", s):
            continue  # rules 1 & 2 (auto-selection) are encoded in the engine
        if s.startswith("Determine the chosen ring"):
            continue
        out["intro"].append(re.sub(r"^\*\s*", "", s))
    return out


def parse_endgames(lines, ctx):
    """Parse Ch 33 Scene 2 endgame blocks."""
    options = []
    cur = None

    def finish():
        if cur:
            options.append(cur)

    in_outcome = False
    for raw in lines:
        s = raw.strip()
        if not s or is_sep(s):
            continue
        m = re.match(r"^Endgame ([ABC])\s+—\s+(.*?)\s+\(([^()]*)\)\s*$", s)
        if m:
            finish()
            cur = {"n": len(options) + 1, "letter": m.group(1), "ending": m.group(2).strip(),
                   "label": f"Endgame {m.group(1)} — {m.group(2).strip()}", "desc": m.group(3).strip(),
                   "requirement": "", "check": None, "kind": "endgame", "success": None, "fail": None}
            in_outcome = False
            continue
        if cur is None:
            warn(f"[{ctx}] endgame stray line: {s[:100]}")
            continue
        m = re.match(r"^Requirement:\s*(.*)$", s)
        if m:
            cur["requirement"] = m.group(1).strip()
            continue
        m = re.match(r"^\*\s*Action\s*\(([^()]*)\):\s*(.*)$", s)
        if m:
            cur["check"] = parse_check(m.group(1))
            if cur["check"] is None:
                warn(f"[{ctx}] endgame action without check: {m.group(1)}")
            cur["desc"] = m.group(2).strip()
            continue
        if re.match(r"^\*\s*Outcome:\s*$", s):
            in_outcome = True
            continue
        m = re.match(r"^\s+\*\s+(.*)$", raw)
        if m and in_outcome:
            sub = m.group(1).strip()
            ms = re.match(r"^Success:\s*(.*)$", sub)
            if ms:
                cur.setdefault("outcomeBlocks", [])
                cur["outcomeBlocks"].append({"t": "text", "kind": "success", "text": ms.group(1).strip()})
                continue
            me = re.match(r"^Epilogue Cut:\s*(.*)$", sub)
            if me:
                cur.setdefault("outcomeBlocks", [])
                cur["outcomeBlocks"].append({"t": "text", "kind": "epilogue", "text": me.group(1).strip()})
                continue
            md = re.match(r"^([^:]{2,40}):\s*(.*)$", sub)
            if md:
                dirn, text = split_dir(md.group(2))
                slug, code, base = speaker_info(md.group(1))
                cur.setdefault("outcomeBlocks", [])
                cur["outcomeBlocks"].append(say_block(md.group(1).strip(), slug, code, dirn, text))
                continue
            cur.setdefault("outcomeBlocks", [])
            cur["outcomeBlocks"].append({"t": "text", "text": sub})
            continue
        warn(f"[{ctx}] endgame unparsed line: {s[:110]}")
    finish()
    for o in options:
        o["success"] = {"text": "", "fx": {}, "next": "__ledger__"}
        o["fail"] = None
    return options


def split_scene_segments(body):
    segs = []
    cur = None
    for raw in body:
        s = raw.strip()
        m = re.match(r"^Scene\s+(\d+[AB]?)\s+—\s+(.+)$", raw)
        if m:
            cur = {"kind": "scene", "num": m.group(1), "title": m.group(2).strip(), "lines": []}
            segs.append(cur)
            continue
        if re.match(r"^Shared Scene 3 Action Choices\b", raw):
            cur = {"kind": "shared3", "lines": [raw]}
            segs.append(cur)
            continue
        if raw.startswith("THE RING SELECTION"):
            cur = {"kind": "ring", "lines": [raw]}
            segs.append(cur)
            continue
        if cur is not None:
            cur["lines"].append(raw)
    return segs


def locate_section(lines, sec, ch):
    pat = re.compile(r"^%d\.\s+Playable Script: Chapter %d\s+—\s+(.*)$" % (sec, ch))
    for i, l in enumerate(lines):
        m = pat.match(l.strip())
        if m:
            end = len(lines)
            for j in range(i + 1, len(lines)):
                t = lines[j].strip()
                if re.match(r"^\d{1,2}\.\s+\S", t) and len(t) < 130:
                    end = j
                    break
            if end == len(lines):
                # make sure we did not swallow a later chapter heading
                pass
            return i, end, m.group(1).strip()
    return None


def clean_body_for_chapter(lines, ch, sec, raw_bodies):
    i, end, heading = locate_section(lines, sec, ch)
    body = list(lines[i + 1:end])
    if ch == 25:
        cut = None
        for k, l in enumerate(body):
            if "Chapter 26: Hostile Takeover" in l:
                cut = k
                break
        if cut is None:
            warn("ch25: could not find its Chapter 26 cut line")
        else:
            body = body[:cut + 1]
    if ch == 26:
        cut = None
        for k, l in enumerate(body):
            if "Chapter 27: Broken Signal" in l:
                cut = k
                break
        if cut is None:
            warn("ch26: could not find its Chapter 27 cut line")
        else:
            body = body[:cut + 1]
    if ch == 24:
        s36 = raw_bodies.get(36, [])
        k0 = None
        for k, l in enumerate(s36):
            if "The command pod vents a blinding yellow shockwave" in l:
                k0 = k
                break
        if k0 is None:
            warn("ch24: could not find misplaced tail in Section 36")
        else:
            tail = list(s36[k0:])
            # keep only through the final cut line
            for k, l in enumerate(tail):
                if "Chapter 25: The Quiet Deck" in l:
                    tail = tail[:k + 1]
                    break
            if tail and not tail[0].startswith(" "):
                tail[0] = "   " + tail[0]
            body = body + [""] + tail
    return body, heading


def parse_chapter(ch, lines, raw_bodies, sections_by_num):
    sec = CHAPTER_SECTIONS[ch]
    body, heading = clean_body_for_chapter(lines, ch, sec, raw_bodies)
    if not heading.startswith(CHAPTER_TITLES[ch]):
        warn(f"ch{ch}: heading mismatch: '{heading}' vs expected '{CHAPTER_TITLES[ch]}'")
    m = re.match(r"^(.*?)\s+\(([^()]*(?:\([^()]*\)[^()]*)*)\)\s*$", heading)
    if m:
        title, place = m.group(1).strip(), m.group(2).strip()
    else:
        title, place = heading.strip(), ""
    segs = split_scene_segments(body)
    scene_segs = [s for s in segs if s["kind"] == "scene"]
    present = set(s["num"] for s in scene_segs)
    shared3_seg = next((s for s in segs if s["kind"] == "shared3"), None)
    has_shared3 = shared3_seg is not None
    scenes = {}
    ring = None

    for seg in segs:
        if seg["kind"] == "scene":
            node = parse_scene_segment(ch, seg, present, has_shared3)
            scenes[node["id"]] = node
        elif seg["kind"] == "shared3":
            node = parse_shared_scene(ch, seg, present)
            scenes[node["id"]] = node
        elif seg["kind"] == "ring":
            ring = parse_ring_segment(seg)

    # Resolve next targets for every outcome in every scene
    for sid, node in scenes.items():
        num = node["num"]
        is_shared = node.get("isShared3", False)
        for o in node.get("options", []):
            for kind in ("success", "fail"):
                outc = o.get(kind)
                if not outc:
                    continue
                outc_next = resolve_outcome_next(ch, num, kind, outc, present, has_shared3, f"ch{ch} {sid}")
                outc["next"] = outc_next
            if not o.get("fail") and o.get("check"):
                # checked Scene 1-style options without an explicit fail branch: outcome happens either way
                pass
        if node.get("improv"):
            node["improv"]["next"] = default_next(ch, num, "success", present, has_shared3) if not is_shared else scene_key(ch, "4")
        if not node["options"] and not node.get("endgames") and not node.get("isShared3"):
            node["autoNext"] = default_next(ch, num, "success", present, has_shared3)

    # autoNext for branch scenes with shared3
    for num in ("3A", "3B"):
        sid = scene_key(ch, num)
        if sid in scenes and not scenes[sid]["options"]:
            scenes[sid]["autoNext"] = scene_key(ch, "3") if has_shared3 else scene_key(ch, "4")

    # Ch 5 style: Scene 3 options should fall through to Scene 4
    # Ch 7 3A/3B: 3B has a Choice; its outcomes default to Scene 4 via default_next

    start = scene_key(ch, "1")
    if start not in scenes:
        warn(f"ch{ch}: missing Scene 1")

    chap = {
        "id": f"ch{ch}", "num": ch, "section": sec, "title": title, "place": place,
        "subtitle": heading, "start": start, "scenes": scenes,
    }
    if ring:
        chap["ring"] = ring
    if ch == 23 and ring and "ch23_s3" in scenes:
        scenes["ch23_s3"]["ring"] = ring
    # milestones onEnter
    if ch == 7:
        for k in ("ch7_s3a", "ch7_s3b"):
            if k in scenes:
                scenes[k]["onEnter"] = {"tier": 2}
    if ch == 31 and "ch31_s1" in scenes:
        scenes["ch31_s1"]["onEnter"] = {"tier": 5}
    return chap


# --------------------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------------------

def main():
    lines = load_lines()
    # raw section bodies (doc order) for defect repair
    raw_bodies = {}
    for i, l in enumerate(lines):
        t = l.strip()
        m = re.match(r"^(\d{1,2})\.\s+\S", t)
        if m and len(t) < 130:
            sec = int(m.group(1))
            if sec in raw_bodies:
                continue
            end = len(lines)
            for j in range(i + 1, len(lines)):
                tt = lines[j].strip()
                if re.match(r"^\d{1,2}\.\s+\S", tt) and len(tt) < 130:
                    end = j
                    break
            raw_bodies[sec] = lines[i + 1:end]

    chapters = []
    for ch in range(1, 34):
        chapters.append(parse_chapter(ch, lines, raw_bodies, None))

    # Attach chapter-level next links
    for idx, chap in enumerate(chapters):
        chap["next"] = chapters[idx + 1]["start"] if idx + 1 < len(chapters) else "__ledger__"

    os.makedirs(OUT_DIR, exist_ok=True)
    # clean old generated data files (keep prologues.js)
    for fn in os.listdir(OUT_DIR):
        if fn.startswith("ch") and fn.endswith(".js"):
            os.remove(os.path.join(OUT_DIR, fn))

    for a, b in CHUNKS:
        chunk = [c for c in chapters if a <= c["num"] <= b]
        fname = os.path.join(OUT_DIR, f"ch{a:02d}_{b:02d}.js")
        with open(fname, "w", encoding="utf-8") as f:
            f.write("/* Generated by tools/build_campaign.py from design-doc.txt. Do not edit by hand. */\n")
            f.write("(window.WP_DATA = window.WP_DATA || { chapters: [], prologues: [] }).chapters.push(")
            json.dump(chunk, f, ensure_ascii=False, separators=(",", ":"))
            f.write(");\n")

    # quick stats
    stats = {
        "chapters": len(chapters),
        "scenes": sum(len(c["scenes"]) for c in chapters),
        "options": sum(len(s.get("options", [])) for c in chapters for s in c["scenes"].values()),
        "improv": sum(1 for c in chapters for s in c["scenes"].values() if s.get("improv")),
        "flaws": sum(1 for c in chapters for s in c["scenes"].values() if s.get("flaw")),
        "offers": sum(1 for c in chapters for s in c["scenes"].values() if s.get("counterOffer")),
        "endgames": sum(len(s.get("endgames", [])) for c in chapters for s in c["scenes"].values()),
    }

    written_flags = set()
    read_flags = set()

    def walk_when(w):
        for k in ("flag",):
            if k in w:
                read_flags.add(w[k])
        for k in ("secret",):
            if k in w:
                read_flags.add("secrets." + w[k])
        for k in ("anySecrets",):
            for s in w.get(k, []):
                read_flags.add("secrets." + s)
        for k in ("anyFlags",):
            for s in w.get(k, []):
                read_flags.add(s)

    def walk_fx(fx):
        for k in fx.get("flags", {}):
            written_flags.add(k)
        for k in fx.get("secrets", {}):
            written_flags.add("secrets." + k)

    for c in chapters:
        for s in c["scenes"].values():
            for b in s["blocks"]:
                if "when" in b:
                    walk_when(b["when"])
                    walk_fx(b.get("fx", {}))
                if "fx" in b:
                    walk_fx(b["fx"])
            if s.get("flaw"):
                for v in s["flaw"]["variants"].values():
                    walk_fx(v.get("fx", {}))
            for o in s.get("options", []) + s.get("endgames", []):
                for k in ("success", "fail"):
                    if o.get(k):
                        walk_fx(o[k].get("fx", {}))
            if s.get("improv"):
                walk_fx(s["improv"].get("fx", {}))
            if s.get("counterOffer"):
                for k in ("save", "stand"):
                    if s["counterOffer"].get(k):
                        walk_fx(s["counterOffer"][k].get("fx", {}))
        if c.get("ring"):
            pass

    missing_user_flags = [f for f in USER_FLAGS if f not in written_flags]
    unknown_written = sorted(f for f in written_flags if f not in USER_FLAGS)
    unread = sorted(f for f in USER_FLAGS if f not in read_flags)

    rep = []
    rep.append("=== WATCHTOWER PROTOCOL BUILD REPORT ===")
    rep.append("Stats: " + json.dumps(stats))
    rep.append(f"Flags written: {len(written_flags)} | read as conditions: {len(read_flags)}")
    rep.append(f"User-listed flags: {len(USER_FLAGS)}")
    rep.append("User flags NOT written anywhere: " + (", ".join(missing_user_flags) if missing_user_flags else "(none)"))
    rep.append("Flags written but not in user list: " + (", ".join(unknown_written) if unknown_written else "(none)"))
    rep.append("Flags never read by a conditional: " + (", ".join(unread) if unread else "(none)"))
    rep.append("")
    rep.append(f"=== WARNINGS ({len(WARNINGS)}) ===")
    rep.extend(WARNINGS)
    rep.append("")
    rep.append(f"=== FX LEFTOVERS ({len(FX_LEFTOVERS)}) ===")
    rep.extend(FX_LEFTOVERS)

    print("\n".join(rep))


if __name__ == "__main__":
    main()
