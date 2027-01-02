#!/usr/bin/env python3
"""
Watchtower Protocol campaign builder (100-Issue Master Bible).

Reads design-doc.txt (the "Watchtower Protocol — 100-Issue Master Bible" export)
and emits structured campaign data under data/ that the game engine loads:

  data/prologues.js   -> Issue 1 origin prologues (Alien Relic / Lab Accident / Metagene)
  data/chNN_MM.js     -> Issues 2..100, five issues per file
  data/flags.js       -> FLAG_META (casualty / intel / secret registry for the ledger)

Each "N. Playable Script: Issue K — Title (Place)" section in design-doc.txt becomes
one chapter (Issue K). Issue 1 is split into the three playable origin prologues.
"""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOC_PATH = os.path.join(ROOT, "design-doc.txt")
OUT_DIR = os.path.join(ROOT, "data")
ART_DIR = os.path.join(ROOT, "art")

# Chapter-level art fallback for issues with no scene art. Each base must exist as art/<base>.jpg or .png.
CHAPTER_ART_FALLBACK = {
    4: "ch5_s1", 13: "ch12_s1", 17: "ch17", 23: "ch21_s1", 24: "ch34_s1",
    30: "ch31_s1", 36: "ch50_s1", 37: "ch28_s1", 38: "ch64_s1", 39: "ch25_s1",
    40: "ch41_s1", 42: "ch64_s1", 43: "ch48_s1", 44: "ch29_s1", 45: "ch29_s1",
    46: "ch84_s1", 51: "ch56_s1", 52: "ch71_s1", 53: "ch47_s1", 54: "ch33_s2",
    55: "ch84_s1", 57: "ch58_s1", 60: "ch29_s1", 62: "ch61_s1", 65: "ch64_s1",
    67: "ch94_s1", 68: "ch66_s1", 69: "ch29_s1", 70: "ch71_s1", 72: "ch41_s1",
    73: "ch63_s1", 74: "ch64_s1", 75: "ch41_s1", 76: "ch94_s1", 77: "ch80_s1",
    78: "ch94_s1", 79: "ch80_s1", 81: "ch41_s1", 82: "ch64_s1", 83: "ch47_s1",
    85: "ch29_s1", 86: "ch64_s1", 87: "ch94_s1", 88: "ch84_s1", 89: "ch63_s1",
    90: "ch41_s1", 91: "ch29_s1", 92: "ch80_s1", 93: "ch71_s1", 95: "ch80_s1",
    96: "ch80_s1", 97: "ch94_s1", 98: "ch94_s1",
}

STATS = ["Impact", "Reflex", "Resilience", "Tactics", "Composure", "Clout"]

ORIGIN_MAP = {
    "Alien Relic": ("pro_relic", "relic"),
    "Lab Accident": ("pro_lab", "lab"),
    "Metagene": ("pro_metagene", "metagene"),
}

SPEAKERS = [
    ("Nightwing", "nightwing", "NW"), ("Dick", "nightwing", "NW"),
    ("Hero", "hero", "YOU"),
    ("Batman", "batman", "BM"), ("Bruce", "batman", "BM"),
    ("Alfred", "alfred", "AL"),
    ("Superman", "superman", "SK"), ("Clark", "superman", "SK"),
    ("Lois", "lois", "LL"), ("Jimmy", "jimmy", "JO"),
    ("Green Lantern", "lantern", "HJ"), ("Hal Jordan", "lantern", "HJ"),
    ("Wonder Woman", "wonder", "WW"), ("Diana", "wonder", "WW"),
    ("Aquaman", "aquaman", "AC"), ("Arthur", "aquaman", "AC"),
    ("Martian Manhunter", "jonn", "MM"), ("J'onn", "jonn", "MM"), ("Jonn", "jonn", "MM"),
    ("Zatanna", "zatanna", "ZZ"), ("Swamp Thing", "swamp", "ST"),
    ("Doctor Fate", "fate", "DF"), ("Fate", "fate", "DF"),
    ("Darkseid", "darkseid", "DS"),
    ("Lex Luthor", "lex", "LLX"), ("Luthor", "lex", "LLX"),
    ("Red Hood", "redhood", "RH"), ("Metallo", "metallo", "MT"),
    ("Brainiac", "brainiac", "BR"), ("Sinestro", "sinestro", "SN"),
    ("The Flash", "flash", "FL"), ("Flash", "flash", "FL"), ("Barry", "flash", "FL"),
    ("Orm", "orm", "OR"), ("Ares", "ares", "AR"),
    ("Black Manta", "manta", "BMN"), ("Captain Cold", "cold", "CC"),
    ("Gorilla Grodd", "grodd", "GG"), ("Reverse-Flash", "thawne", "RF"),
    ("Cheetah", "cheetah", "CH"),
    ("Big Barda", "barda", "BB"), ("Orion", "orion", "ON"),
    ("Highfather", "highfather", "HF"), ("Steppenwolf", "steppenwolf", "SW"),
    ("Amanda Waller", "waller", "AW"), ("Waller", "waller", "AW"),
    ("Unknown Broadcast", "broadcast", "UB"), ("Granny Goodness", "granny", "GGN"),
]
SPEAKER_LOOKUP = sorted(SPEAKERS, key=lambda x: -len(x[0]))

PORTRAIT_KEYS = {
    "superman": True, "nightwing": True, "alfred": True, "lois": True, "jimmy": True,
    "batman": True, "redhood": True, "flash": True, "aquaman": True, "wonder": True,
    "jonn": True, "lantern": True, "zatanna": True, "swamp": True, "fate": True,
    "lex": True, "metallo": True, "brainiac": True, "sinestro": True, "darkseid": True,
}

TOTAL_ISSUES = 100
FIRST_CHAPTER = 2  # Issue 1 is the playable origin prologue
LEDGER_SCENE = "ch100_s1"
RING_ISSUE = 49
ENDGAME_ISSUE = 99
EPILOGUE_ISSUE = 100
TIER_AT = {12: 2, 26: 3, 51: 4, 66: 5}

STATE_FLAGS = {
    "origin", "ch5_vault_route", "vol1_finale_route", "ch18_ledger_route",
    "ch29_vote", "ch44_posture", "ch85_stance", "endgame",
}

WARNINGS = []
FX_LEFTOVERS = []


def warn(msg):
    WARNINGS.append(msg)


def norm(s):
    return (s.replace("\u2019", "'").replace("\u2018", "'")
             .replace("\u201c", '"').replace("\u201d", '"')
             .replace("\u2014", "—").replace("\u2212", "-"))


def load_lines():
    raw = open(DOC_PATH, encoding="utf-8-sig", errors="ignore").read()
    raw = raw.replace("\r\n", "\n").replace("\r", "\n")
    return [norm(l) for l in raw.split("\n")]


def is_sep(s):
    t = s.strip()
    return bool(t) and set(t) <= set("_-")


# --------------------------------------------------------------------------------------
# FX parsing
# --------------------------------------------------------------------------------------

def parse_stat_words(s):
    """Map a human phrase to a list of stat tokens (or ['*'])."""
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
    if any(w in s2 for w in ("positioning", "stealth", "evasion", "agility", "traps", "spot", "control")):
        if not stats:
            stats.append("Reflex")
    if not stats:
        return ["*"]
    out = []
    for x in stats:
        if x not in out:
            out.append(x)
    return out


def _add_mod(fx, key, scope, stats, delta):
    lst = fx.setdefault(key, [])
    item = {"scope": scope, "stats": stats, "delta": delta}
    if item not in lst:
        lst.append(item)


def _add_hp_delay(fx, scope, delta):
    lst = fx.setdefault("hpDelay", [])
    item = {"scope": scope, "delta": delta}
    if item not in lst:
        lst.append(item)


def _add_surge_lock(fx, scope):
    lst = fx.setdefault("requireSurge", [])
    item = {"scope": scope, "stats": ["POWER", "Impact"]}
    if item not in lst:
        lst.append(item)


def _signed(v):
    return int(v.replace(" ", "").replace("−", "-"))


def has_effect_cue(inner):
    return bool(re.search(
        r"([+\-]\s?\d|\bHP\b|\bDC\b|Scene\s+\d|\bflag\b|Trust|Bond|Tier|Unlock|penalt|bonus|Surge|"
        r"Counter-Offer|Rattled|Spectrum|casualt|Sets?\b|Paragon|Pragmatist|Ruthless|Grants?\b|"
        r"Removes?\b|starting Scene|next check|no brute|clean baseline)", inner, re.I))


def parse_fx(text):
    """Parse mechanical effects out of a prose snippet into an fx dict."""
    fx = {}
    if not text:
        return fx
    work = norm(text)
    # arrows / unlock notes are handled by the caller via extract_target
    work = re.sub(r"\s*→\s*[^,;)]*", " ", work)

    def take(pattern, handler, flags=re.I):
        nonlocal work

        def repl(m):
            try:
                handler(m)
            except Exception as e:  # pragma: no cover - defensive
                warn(f"fx handler error {pattern}: {e}")
            return " "

        work, n = re.subn(pattern, repl, work, flags=flags)
        return n

    # --- movement / penalty clearing ------------------------------------------------
    take(r"Removes?\s+(?:any\s+)?Scene\s*\d+B\s+(?:opening\s+)?penalty", lambda m: fx.__setitem__("clearB2", True))
    take(r"Grants?\s*\+?\s?1\s+on\s+(?:your\s+)?follow-up(?:\s+roll)?", lambda m: _add_mod(fx, "bonus", "next", ["*"], 1))

    # --- HP delayed / immediate -----------------------------------------------------
    take(r"-\s?(\d+)\s+HP\s+(?:starting|entering)\s+Scene\s+(\d+)[AB]?",
         lambda m: _add_hp_delay(fx, "S" + m.group(2), -int(m.group(1))))
    take(r"-\s?(\d+)\s+HP\s+entering\s+(?:the\s+)?finale", lambda m: _add_hp_delay(fx, "S2", -int(m.group(1))))

    # --- surge locks ----------------------------------------------------------------
    take(r"(?:can'?t|no)\s+[^.;()]*?\bScene\s+(\d+)[AB]?\s+without\s+(?:a\s+)?Surge",
         lambda m: _add_surge_lock(fx, "S" + m.group(1)))

    # --- grants / bonuses -----------------------------------------------------------
    def h_grant_next(m):
        _add_mod(fx, "bonus", "next", parse_stat_words(m.group(2)), int(m.group(1)))

    take(r"Grants?\s*\+?\s?(\d+)\s+on\s+your\s+next\s+([A-Za-z]+)\s+check", h_grant_next)
    take(r"Grants?\s*\+?\s?(\d+)\s+on\s+your\s+next\s+(?:check|roll)", lambda m: _add_mod(fx, "bonus", "next", ["*"], int(m.group(1))))
    take(r"Grants?\s*\+?\s?(\d+)\s+on\s+your\s+(?:opening\s+)?Scene\s+(\d+)[AB]?(?:\s+([A-Za-z][A-Za-z/ -]*?))?\s+(?:checks?|roll|opener|escape roll|exit roll)",
         lambda m: _add_mod(fx, "bonus", "S" + m.group(2), parse_stat_words(m.group(3)), int(m.group(1))))
    take(r"Grants?\s*\+?\s?(\d+)\s+on\s+(?:your\s+)?Scene\s+(\d+)\b",
         lambda m: _add_mod(fx, "bonus", "S" + m.group(2), ["*"], int(m.group(1))))

    # --- DC penalties (long + short forms) -------------------------------------------
    take(r"\+\s?(\d+)\s*DC\s+on\s+(?:your\s+)?(?:first\s+|opening\s+)?Scene\s+(\d+)[AB]?(?:\s+([A-Za-z][A-Za-z/ -]*?))?\s+(?:checks?|actions?|rolls?|override|opener)s?",
         lambda m: _add_mod(fx, "dc", "S" + m.group(2), parse_stat_words(m.group(3)), int(m.group(1))))
    take(r"\+\s?(\d+)\s*DC\s+Scene\s+(\d+)[AB]?(?:\s+([A-Za-z][A-Za-z/ -]*?))?(?=[,.;)]|$)",
         lambda m: _add_mod(fx, "dc", "S" + m.group(2), parse_stat_words(m.group(3)), int(m.group(1))))
    take(r"\+\s?(\d+)\s*DC\s+(?:to|in|on)\s+([^.;()]*?)\bScene\s+(\d+)[AB]?",
         lambda m: _add_mod(fx, "dc", "S" + m.group(3), parse_stat_words(m.group(2)), int(m.group(1))))
    take(r"\+\s?(\d+)\s*DC\s+in\s+Scene\s+(\d+)[AB]?",
         lambda m: _add_mod(fx, "dc", "S" + m.group(2), ["*"], int(m.group(1))))

    # --- short scene maluses: "-1 Scene 2", "-1 Scene 2 Clout", "-1 Scene 2 evasion" --
    take(r"(?<![\w])(?:-\s?(\d+))\s+(?:on\s+)?Scene\s+(\d+)[AB]?(?:\s+([A-Za-z][A-Za-z/ -]*?))?\s+checks?",
         lambda m: _add_mod(fx, "bonus", "S" + m.group(2), parse_stat_words(m.group(3)), -int(m.group(1))))
    take(r"(?<![\w])-\s?(\d+)\s+Scene\s+(\d+)[AB]?(?:\s+([A-Za-z][A-Za-z/ -]*?))?(?=[,.;)]|$)",
         lambda m: _add_mod(fx, "bonus", "S" + m.group(2), parse_stat_words(m.group(3)), -int(m.group(1))))
    take(r"(?<![\w])-\s?(\d+)\s+on\s+your\s+next\s+([A-Za-z]+)\s+check",
         lambda m: _add_mod(fx, "bonus", "next", parse_stat_words(m.group(2)), -int(m.group(1))))
    take(r"(?<![\w])-\s?(\d+)\s+next\s+([A-Za-z]+)\b",
         lambda m: _add_mod(fx, "bonus", "next", parse_stat_words(m.group(2)), -int(m.group(1))))
    take(r"(?:Rattled:\s*)?-\s?(\d+)\s+next\s+check\b",
         lambda m: _add_mod(fx, "bonus", "next", ["*"], -int(m.group(1))))

    # --- basic meters ----------------------------------------------------------------
    def h_trust(m):
        fx["trust"] = fx.get("trust", 0) + _signed(m.group(1))

    def h_bond(m):
        fx["bond"] = fx.get("bond", 0) + _signed(m.group(1))

    for pat in [r"([+-]\s?\d+)\s*%?\s*League Trust", r"League Trust\s*([+-]\s?\d+)\s*%?"]:
        take(pat, h_trust)
    for pat in [r"([+-]\s?\d+)\s*%?\s*Nightwing's Bond", r"Nightwing's Bond\s*([+-]\s?\d+)\s*%?"]:
        take(pat, h_bond)
    take(r"([+-]\s?\d+)\s*HP\b", lambda m: fx.__setitem__("hp", fx.get("hp", 0) + _signed(m.group(1))))
    take(r"([+-]\s?\d+)\s*%?\s*(Green|Blue|Yellow|Red|Indigo|Orange|Violet)\b(?!\s*lane)",
         lambda m: fx.setdefault("lantern", {}).__setitem__(m.group(2), fx.get("lantern", {}).get(m.group(2), 0) + _signed(m.group(1))))
    take(r"([+-]\s?\d+)\s*(Paragon|Pragmatist|Ruthless)\b",
         lambda m: fx.setdefault("temper", {}).__setitem__(m.group(2), fx.get("temper", {}).get(m.group(2), 0) + _signed(m.group(1))))
    take(r"Unlocks?\s+Tier\s*(\d+)", lambda m: fx.__setitem__("tier", int(m.group(1))))

    # --- flags / secrets -------------------------------------------------------------
    def h_flag(m):
        name, val = m.group(1), m.group(2)
        if val == "true":
            value = True
        elif val == "false":
            value = False
        elif val.startswith('"'):
            value = val.strip('"')
        else:
            value = val
        if name.startswith("secrets."):
            fx.setdefault("secrets", {})[name.split(".", 1)[1]] = True
        else:
            fx.setdefault("flags", {})[name] = value

    take(r"\b([A-Za-z][A-Za-z0-9_.]*)\s*=\s*(true|false|\"[^\"]*\"|[a-z]+)(?![\w\"])", h_flag)

    # --- leftover diagnostic ---------------------------------------------------------
    left = re.sub(r"\s+", " ", work).strip(" ,;.—-()\"'")
    if left and re.search(r"(\+\s?\d|-\s?\d|\bDC\b|\bHP\b|Trust|Bond|Tier|Paragon|Pragmatist|Ruthless|Counter-Offer|\bSurge\b)", left, re.I):
        FX_LEFTOVERS.append(left[:200])
    return fx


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


ARROW_RE = re.compile(r"\s*→\s*(?:[A-Za-z]+\s*:\s*)?(?:unlocks?\s+)?Scene\s+(\d+[A-C]?)")


def extract_target(text):
    """Return the Scene number token referenced after an arrow (e.g. '2A'), if any."""
    if not text:
        return None
    m = ARROW_RE.search(text)
    return m.group(1) if m else None


def remove_arrow(text):
    if not text:
        return text
    return re.sub(r"\s*→\s*[^.;]*\.?", "", text).strip()


def trailing_paren_flex(text):
    """Like trailing_paren, but tolerates one trailing period after the paren."""
    t = text.rstrip()
    if t.endswith("."):
        tp = trailing_paren(t[:-1].rstrip())
        if tp:
            return tp[0], tp[1], tp[2], True
        return None
    tp = trailing_paren(t)
    if tp:
        return tp[0], tp[1], tp[2], False
    return None


MECH_SEG_RE = re.compile(
    r"^(?:sets?\s+[A-Za-z_][\w.]*\s*=\s*(?:true|false|\"[^\"]*\"|[a-z]+)|unlocks?\b[^,]*|"
    r"[+-]\s?\d+\s*%?\s*(?:Green|Blue|Yellow|Red|Indigo|Orange|Violet|League Trust|Nightwing's Bond|"
    r"Paragon|Pragmatist|Ruthless|HP)\b|"
    r"(?:Triggers?|triggers?)\s+[A-Za-z ]*Counter-Offer(?:\s+below)?\.?|"
    r"Rattled:\s*-\s?\d+\s+next\s+check|no brute[- ]force\b.*|"
    r"[+-]\s?\d+\s+Scene\s+\d+.*|[+-]\s?\d+\s+on\s+.*)\.?$", re.I)


def strip_mech(text):
    """Remove mechanical parentheticals, bare effect lists and arrow fragments from display text."""
    if not text:
        return ""
    t = text.strip()
    changed = True
    while changed:
        changed = False
        tp = trailing_paren_flex(t)
        if tp:
            l, r, inner, had_period = tp
            if has_effect_cue(inner) or re.search(r"\b(sets?|Sets?)\s+[A-Za-z_.]+\s*=", inner):
                t = t[:l].rstrip(" ,;—-")
                if had_period and re.search(r"[A-Za-z]\s*$", t) and not re.search(r"[.!?\"']\s*$", t):
                    t += "."
                changed = True
    t = re.sub(r"\s*→\s*.*$", "", t)
    t = re.sub(r"\s*\(?\s*[Tt]riggers?\s+[A-Za-z ]*Counter-Offer(?:\s+below)?\.?\s*\)?", "", t)
    t = re.sub(r"\s*,?\s*Rattled:\s*-\s?\d+\s+next\s+check", "", t, flags=re.I)
    # pop trailing bare mechanical clauses separated by commas
    while True:
        s = t.rstrip()
        period = s.endswith(".")
        body = s[:-1].rstrip() if period else s
        idx = body.rfind(", ")
        if idx < 0:
            break
        seg = body[idx + 2:].strip()
        if MECH_SEG_RE.match(seg):
            t = body[:idx].rstrip(" ,;—-") + ("." if period and re.search(r"[A-Za-z]$", body[:idx].rstrip()) and not re.search(r"[.!?\"']$", body[:idx].rstrip()) else "")
            continue
        break
    t = re.sub(r"\s+([.,;])", r"\1", t)
    t = t.lstrip(" ,;—").rstrip(" ,;—-")
    if not t:
        return ""
    if re.match(r"^(?:sets?\s+[A-Za-z_][\w.]*\s*=|unlocks?\b|[+-]\s?\d+\s*%?\s*(?:Green|Blue|Yellow|Red|Indigo|Orange|Violet|League Trust|Nightwing's Bond|Paragon|Pragmatist|Ruthless|HP)\b)", t, re.I):
        return ""
    if not re.search(r"[.!?\"')]$", t) and re.search(r"[A-Za-z]", t) and re.search(r"[.!?]\s*\)?\s*$", text):
        t += "."
    return t


def fix_case(text):
    t = (text or "").strip()
    if t and t[0].islower():
        t = t[0].upper() + t[1:]
    return t


MIXED_BRANCH_FLAGS = {
    "ch5_vault_route", "vol1_finale_route", "ch18_ledger_route",
    "ch29_vote", "ch44_posture", "ch85_stance",
}


def weaker_fx(success_fx):
    """Return a weaker version of a success fx for a mixed/partial result."""
    fx = success_fx or {}
    flags = fx.get("flags") or {}
    keep_flags = {k: v for k, v in flags.items() if k in MIXED_BRANCH_FLAGS}
    numeric = {}
    for k in ("trust", "bond", "hp"):
        v = fx.get(k)
        if isinstance(v, (int, float)) and v:
            numeric[k] = v
    for k in ("lantern", "temper"):
        for color, v in (fx.get(k) or {}).items():
            if isinstance(v, (int, float)) and v:
                numeric[(k, color)] = v
    if not numeric:
        return {"trust": -1}

    def pack(values):
        out = {}
        for key, v in values.items():
            if isinstance(key, tuple):
                out.setdefault(key[0], {})[key[1]] = v
            else:
                out[key] = v
        if keep_flags:
            out["flags"] = dict(keep_flags)
        return out

    halved = {}
    for key, v in numeric.items():
        nv = v // 2 if v > 0 else v
        if nv:
            halved[key] = nv
    if halved:
        out = pack(halved)
    elif any(k not in keep_flags for k in flags):
        # No meter gain halves to a full point: keep the meters but drop intel flags.
        out = pack(numeric)
    else:
        # Single smallest meter effect only, so the result is still weaker than success.
        first = next(iter(numeric))
        out = pack({first: 1})
    if out == fx:
        out = {"trust": -1}
    return out


def complete_mixed_outcomes(prologues, chapters):
    """Finalize the authored Mixed text for checks without a fail branch."""
    for container in list(prologues) + list(chapters):
        for sid, node in (container.get("scenes") or {}).items():
            for opt in node.get("options", []):
                if not opt.get("check"):
                    opt.pop("mixed", None)
                    continue
                if opt.get("fail"):
                    opt.pop("mixed", None)
                    continue
                success = opt.get("success") or {}
                mixed = opt.get("mixed")
                if not isinstance(mixed, dict) or not str(mixed.get("text") or "").strip():
                    warn(f"[{sid}] option #{opt.get('n')} \"{opt.get('label', '')}\": check has no fail branch and no authored Mixed text")
                    opt.pop("mixed", None)
                    continue
                mixed["text"] = fix_case(strip_mech(str(mixed.get("text") or "")))
                if not mixed.get("fx"):
                    mixed["fx"] = weaker_fx(success.get("fx"))
                if not mixed.get("next"):
                    mixed["next"] = success.get("next")


ARCH_TOKENS = [
    ("Radiation / Spectrum Control", "Radiation / Spectrum Control"),
    ("Bio-Signal / Neural Static", "Bio-Signal / Neural Static"),
    ("Gravity / Telekinesis", "Gravity / Telekinesis"),
    ("Density Shifting", "Density Shifting"),
    ("Thermal / Heat Siphon", "Thermal / Heat Siphon"),
    ("Elasticity / Kinetic Rubber", "Elasticity / Kinetic Rubber"),
    ("Sonic / Resonance Pulse", "Sonic / Resonance Pulse"),
    ("Magnetism", "Magnetism"),
    ("Radiation", "Radiation / Spectrum Control"),
    ("Gravity", "Gravity / Telekinesis"),
    ("Density", "Density Shifting"),
    ("Bio-Signal", "Bio-Signal / Neural Static"),
    ("Thermal", "Thermal / Heat Siphon"),
    ("Elasticity", "Elasticity / Kinetic Rubber"),
    ("Sonic", "Sonic / Resonance Pulse"),
]
ARCH_ALT = "|".join(re.escape(t[0]) for t in ARCH_TOKENS)
ARCH_MAP = {t[0]: t[1] for t in ARCH_TOKENS}
ARCH_RE = re.compile(r"(?:^|;\s*)(" + ARCH_ALT + r")(?:\s*:)?\s+")
ARCH_LINE_RE = re.compile(r"^(" + ARCH_ALT + r")\s*:\s*(.*)$")


def split_arch(text):
    """Split an inline 'Magnetism ...; Radiation ...; ...' list (full or short names)."""
    if not text:
        return None, text
    matches = list(ARCH_RE.finditer(text))
    if len(matches) < 5:
        return None, text
    arch = {}
    for i, m in enumerate(matches):
        start = m.end()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        clause = text[start:end].strip().rstrip(";").strip()
        clause = remove_arrow(clause)
        clause = re.sub(r"\s+", " ", clause).strip(" .")
        if clause:
            arch[ARCH_MAP[m.group(1)]] = clause
    prefix = text[:matches[0].start()].strip(" ;—")
    return arch, remove_arrow(prefix)


def split_top_dash(raw):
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


def split_top_comma_or(raw):
    depth = 0
    for i in range(len(raw) - 3):
        c = raw[i]
        if c == "(":
            depth += 1
        elif c == ")":
            depth = max(0, depth - 1)
        elif depth == 0 and raw[i:i + 4].lower() == ", or":
            return raw[:i].strip(), raw[i + 4:].strip()
    return raw.strip(), ""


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
        stats = ["*"]
    return {"stats": stats, "dc": dc}


# --------------------------------------------------------------------------------------
# Speakers / conditions
# --------------------------------------------------------------------------------------

def speaker_info(name):
    base = re.sub(r"\s*\([^)]*\)\s*$", "", name).strip()
    for prefix, slug, code in SPEAKER_LOOKUP:
        if base.lower() == prefix.lower() or base.lower().startswith(prefix.lower() + " "):
            return slug, code, base
    return None


def speaker_lookup_line(s):
    """If s is a dialogue line 'Speaker (suffix): rest', return (name, slug, code, rest)."""
    m = re.match(r"^([A-Z][A-Za-z' .’\-]{1,34}?)(\s*\([^)]*\))?:\s*(.+)$", s)
    if not m:
        return None
    base = m.group(1).strip()
    info = speaker_info(base)
    if not info:
        return None
    slug, code, _ = info
    name = base + (m.group(2) or "")
    if slug == "hero":
        name = "{hero}"
    return name, slug, code, m.group(3).strip()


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
                    after = rest[i + 1:].strip()
                    if after[:1] in ('"', "'", "“"):
                        return rest[1:i].strip(), after
                    return "", rest
    return "", rest


def say_mood(slug, dirn):
    if slug not in PORTRAIT_KEYS:
        return None
    d = (dirn or "").lower()
    if any(w in d for w in ("battle", "wound", "wreck", "raw", "exhaust", "tired", "strain", "cracked", "sparking", "scored", "frayed", "sputter", "breaking", "burn", "smoke", "beaten", "hard")):
        return "battleworn"
    if any(w in d for w in ("low", "flat", "cold", "quiet", "intense", "sharp", "tense", "firm", "clipped", "dead", "grit", "tight", "serious", "grave", "angry", "snarl", "fierce", "steady", "focused")):
        return "intense"
    return "calm"


def say_block(name, slug, code, dirn, text):
    block = {"t": "say", "name": name, "who": slug, "code": code, "dir": dirn, "text": text}
    mood = say_mood(slug, dirn)
    if mood:
        block["mood"] = mood
    return block


def parse_condition(raw):
    raw = raw.strip()
    m = re.match(r"^Origin\s*=\s*(Alien Relic|Lab Accident|Metagene)$", raw)
    if m:
        return {"origin": m.group(1)}
    m = re.match(r"^(?:Locked\s+)?Ring\s*=\s*(Green|Blue|Yellow|Red|Indigo|Orange|Violet)$", raw, re.I)
    if m:
        return {"ring": m.group(1).capitalize()}
    m = re.match(r"^(?:Nightwing'?s?\s+)?Bond\s*(>=|<=|>|<)\s*(\d+)$", raw, re.I)
    if m:
        op, n = m.group(1), int(m.group(2))
        if op == ">=":
            return {"bondMin": n}
        if op == ">":
            return {"bondMin": n + 1}
        if op == "<=":
            return {"bondMax": n}
        return {"bondMax": n - 1}
    # "Issue 3 Reported Cleanly" / "Issue 7 Scene 2 Clean" / "Issue 8 Scene 2 Clean"
    if re.match(r"^Issue\s*3\s+Reported\s+Cleanly$", raw, re.I):
        return {"notSecret": "ch3_hid_flicker"}
    if re.match(r"^Issue\s*7\s+Scene\s*2\s+Clean$", raw, re.I):
        return {"notFlag": "ch7_substation_lost"}
    if re.match(r"^Issue\s*8\s+Scene\s*2\s+Clean$", raw, re.I):
        return {"notFlag": "ch8_narrows_gassed"}
    secs = re.findall(r"secrets\.([a-z0-9_]+)", raw)
    if secs:
        if len(secs) == 1:
            return {"secret": secs[0]}
        return {"anySecrets": secs}
    m = re.match(r"^(?:Issue\s*\d+\s+)?([A-Za-z][A-Za-z0-9_]*)\s*=\s*(true|\"[^\"]*\")$", raw)
    if m:
        flag, val = m.group(1), m.group(2)
        if val == "true":
            return {"flag": flag}
        return {"flag": flag, "eq": val.strip('"')}
    m = re.search(r"any prior casualty flag is true\s*\(([^)]+)\)", raw)
    if m:
        flags = [re.sub(r"^(?:or\s+)?", "", x.strip(), flags=re.I) for x in m.group(1).split(",") if x.strip() and x.strip().lower() != "or"]
        return {"anyFlags": flags}
    m = re.search(r"\b([a-z][a-z0-9_]+)\s*=\s*true\b", raw)
    if m:
        return {"flag": m.group(1)}
    return {"raw": raw}


# --------------------------------------------------------------------------------------
# Blocks / flaw / options
# --------------------------------------------------------------------------------------

FLAW_STATS = ["Reflex", "Clout", "Composure", "Tactics", "Resilience", "Impact"]
SHORT_COST_RE = re.compile(
    r"\s*\((?:Cost:\s*)?("
    r"-\s?\d+\s+Scene\s+\d+[A-Za-z/ -]*|"
    r"-\s?\d+\s+next\s+[A-Za-z]+|"
    r"\+\s?\d+\s*DC\s+(?:on\s+)?(?:your\s+)?Scene\s+\d+[A-Za-z/ -]*|"
    r"-\s?\d+\s+HP\s+starting\s+Scene\s+\d+|"
    r"no brute[- ]force[^)]*Scene\s+\d+[^)]*without\s+(?:a\s+)?Surge|"
    r"can'?t\s+[^)]*Scene\s+\d+[^)]*without\s+(?:a\s+)?Surge"
    r")\)\.?\s*$", re.I)


def parse_flaw_variant(stat, rest, ctx):
    rest = rest.strip()
    m = re.search(r"\s*\(Cost:\s*(.*?)\)\.?\s*$", rest, re.I)
    if m:
        cost = m.group(1).strip()
        text = rest[:m.start()].strip()
    else:
        m2 = SHORT_COST_RE.search(rest)
        if m2:
            cost = m2.group(1).strip()
            text = rest[:m2.start()].strip()
        else:
            cost = None
            text = rest
    if cost is None:
        warn(f"[{ctx}] flaw variant without cost for {stat}")
        cost = "Signature Flaw complication"
    fx = parse_fx(cost)
    return {"text": text, "cost": cost, "fx": fx}


def parse_say_line(raw, ctx=""):
    s = raw.strip()
    info = speaker_lookup_line(s)
    if not info:
        return None
    name, slug, code, rest = info
    dirn, text = split_dir(rest)
    fx = parse_fx(rest)
    display = strip_mech(text)
    return say_block(name, slug, code, dirn, display), fx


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
                flaw["variants"][m.group(1)] = parse_flaw_variant(m.group(1), m.group(2), ctx)
                continue
            in_flaw = False
        m = re.match(r"^\*\s*\[Live -1 Flaw Beat(?:\s*—\s*(.*?))?\]\s*:?\s*$", s)
        if m:
            intro = (m.group(1) or "").strip().rstrip(":")
            flaw = {"intro": intro, "variants": {}}
            in_flaw = True
            continue
        m = re.match(r"^\*\s*\[If ([^\]]+)\]:\s*(.*)$", s)
        if m:
            cond_raw, rest = m.group(1).strip(), m.group(2).strip()
            if re.match(r"^(Reflex|Clout|Composure|Tactics|Resilience|Impact) -1$", cond_raw):
                warn(f"[{ctx}] stray flaw line outside a Flaw Beat skipped: {s[:80]}")
                continue
            when = parse_condition(cond_raw)
            fx = parse_fx(rest)
            display = strip_mech(rest)
            blk = {"t": "text", "when": when, "text": display}
            if fx:
                blk["fx"] = fx
            blocks.append(blk)
            continue
        # Bonus / Penalty lines on branch scenes
        m = re.match(r"^\((Bonus|Penalty):\s*(.*)\)\s*$", s)
        if m:
            fx = parse_fx(s)
            blk = {"t": "text", "text": s, "when": {"always": True}}
            if fx:
                blk["fx"] = fx
            if m.group(1) == "Penalty":
                blk["penalty"] = True
            blocks.append(blk)
            continue
        # Dialogue line
        parsed = parse_say_line(raw, ctx)
        if parsed:
            blk, fx = parsed
            if fx and any(fx.get(k) for k in ("trust", "bond", "lantern", "temper", "hp", "flags", "secrets")):
                blk["fx"] = fx
            blocks.append(blk)
            continue
        t = re.sub(r"^\*\s*", "", s).strip()
        if t:
            blocks.append({"t": "text", "text": t})
    if flaw:
        for st in FLAW_STATS:
            if st not in flaw["variants"]:
                warn(f"[{ctx}] flaw beat missing variant {st}")
    return blocks, flaw


# --- Options -------------------------------------------------------------------------

def outcome_from_text(raw, ctx, kind="success"):
    raw = raw.strip()
    if not raw:
        return {"text": "", "fx": {}}
    fx = parse_fx(raw)
    target = extract_target(raw)
    display = strip_mech(raw)
    arch, prefix = split_arch(display)
    display = prefix if arch else display
    display = fix_case(display.strip())
    out = {"text": display, "fx": fx}
    if arch:
        out["arch"] = arch
    if target:
        out["unlock"] = target
    return out


def merge_fx(a, b):
    out = json.loads(json.dumps(a or {}))
    for k, v in (b or {}).items():
        if k in ("lantern", "temper", "flags", "secrets"):
            out.setdefault(k, {})
            for kk, vv in v.items():
                if isinstance(vv, bool) or isinstance(vv, str):
                    out[k][kk] = vv
                else:
                    out[k][kk] = out[k].get(kk, 0) + vv
        elif k in ("bonus", "dc", "hpDelay", "requireSurge"):
            out.setdefault(k, [])
            for item in v:
                if item not in out[k]:
                    out[k].append(item)
        elif k in ("trust", "bond", "hp", "tier"):
            out[k] = out.get(k, 0) + v
        else:
            out[k] = v
    return out


REPLY_PREFIX_RE = re.compile(r"^([A-Za-z][A-Za-z' .’()\-]{1,38}?)\s+Reply:\s*(.*)$")


def parse_reply_line(rest, ctx):
    """Parse 'Nightwing Reply:' / 'Batman (Comm):' style reply text."""
    rest = rest.strip()
    dirn, text = split_dir(rest)
    fx = parse_fx(rest)
    display = strip_mech(text)
    # trailing mechanical fragment may remain outside quote: strip after closing quote
    m = re.match(r'^(".*?")\s*(.*)$', display)
    if m:
        display = m.group(1)
    return fix_case(display), dirn, fx


def parse_improv_line(raw, ctx):
    m = re.match(r"^Table-Talk\s*/\s*Improv\s*\(([^()]*)\)\s*—\s*(.*)$", raw, re.I)
    if not m:
        warn(f"[{ctx}] unparsable Table-Talk line: {raw[:120]}")
        return None
    inside = m.group(1).strip()
    desc = m.group(2).strip()
    surge_cost = 1
    ms = re.search(r"Spend\s+(\d+)\s+(?:Heroic\s+)?Surge", inside, re.I)
    if ms:
        surge_cost = int(ms.group(1))
    check_txt = re.sub(r"^Spend\s+\d+\s+(?:Heroic\s+)?Surge\s+or\s+", "", inside, flags=re.I)
    check = parse_check(check_txt)
    if check is None:
        warn(f"[{ctx}] Table-Talk without DC: {inside[:90]}")
    target = extract_target(desc)
    fx = parse_fx(desc)
    display = strip_mech(desc)
    if not fx:
        # Compact issues script the Table-Talk action without a parenthetical outcome:
        # the slot grants +1 on the next check in the scene.
        fx = {"bonus": [{"scope": "next", "stats": ["*"], "delta": 1}]}
    imp = {"kind": "improv", "label": "Table-Talk / Improv", "desc": display, "check": check,
           "surgeCost": surge_cost, "fx": fx}
    if target:
        imp["unlock"] = target
    return imp


def parse_counter_offer_single(header_kind, rest, ctx):
    rest = rest.strip()
    m = re.match(r"^Spend\s+(\d+)\s+(?:Heroic\s+)?Surge\s+(?:to\s+)?(.*)$", rest, re.I)
    if not m:
        warn(f"[{ctx}] unparsable inline counter-offer: {rest[:120]}")
        return None
    cost = int(m.group(1))
    body = m.group(2).strip()
    save_part, stand_part = split_top_comma_or(body)
    save_fx = parse_fx(save_part)
    save_text = strip_mech(save_part)
    stand_fx = parse_fx(stand_part)
    stand_text = strip_mech(stand_part)
    return {
        "kind": header_kind,
        "save": {"text": fix_case(save_text), "fx": save_fx, "surgeCost": cost},
        "stand": {"text": fix_case(stand_text), "fx": stand_fx},
    }


def parse_counter_offer_block(kind, lines, ctx):
    save = None
    stand = None
    for raw in lines:
        s = raw.strip()
        if not s or is_sep(s):
            continue
        m = re.match(r"^\*\s*Spend\s+(\d+)\s+Heroic\s+Surge\s*\(automatic save\):\s*(.*)$", s, re.I)
        if m:
            save = outcome_from_text(m.group(2), f"{ctx} save")
            save["surgeCost"] = int(m.group(1))
            save.pop("unlock", None)
            continue
        m = re.match(r"^\*\s*Let the roll stand:\s*(.*)$", s, re.I)
        if m:
            stand = outcome_from_text(m.group(1), f"{ctx} stand")
            stand.pop("unlock", None)
            continue
        warn(f"[{ctx}] unexpected counter-offer line: {s[:100]}")
    if save is None or stand is None:
        warn(f"[{ctx}] incomplete counter-offer ({kind})")
    return {"kind": kind, "save": save, "stand": stand}


def parse_option_main(raw, ctx):
    """Parse one numbered option's main line into label/desc/check/inline outcomes."""
    left, desc = split_top_dash(raw)
    check = None
    if desc == "":
        m = re.match(r'^([A-Z][A-Za-z ]{1,18}):\s+(.*)$', left)
        if m and m.group(2).lstrip().startswith('"'):
            return {"label": m.group(1).strip(), "desc": m.group(2).strip(), "check": None,
                    "inline_success": None, "inline_fail": None, "desc_fx": {}, "arch": None}
    check = None
    extra_target = None
    m = re.search(r"\(([^()]*)\)\s*$", left)
    if m and re.search(r"DC\s*\d+|Power Stat|Archetype", m.group(1), re.I):
        check = parse_check(m.group(1))
        label = left[:m.start()].strip()
    else:
        # Compact-issue form with no description: "Label (Stat or Stat DC 12) → Clean: Scene 2A / Rough: Scene 2B."
        cand = None
        for cm in re.finditer(r"\(([^()]*)\)", left):
            if re.search(r"DC\s*\d+", cm.group(1), re.I) and re.search(r"^[^—\"]*$", cm.group(1)):
                cand = cm
        if cand is not None:
            check = parse_check(cand.group(1))
            label = left[:cand.start()].strip()
            suffix = left[cand.end():].strip()
            if suffix:
                extra_target = extract_target(suffix)
        else:
            label = left.strip()
    if label.endswith(":") and desc == "":
        label = label[:-1].strip()

    inline_success = None
    inline_fail = None
    desc_fx = {}

    # inline "(Success: ... / Fail: ...)" inside the description
    tpf = trailing_paren_flex(desc)
    tp = (tpf[0], tpf[1], tpf[2]) if tpf else None
    if tp and re.search(r"\bSuccess:", tp[2]):
        inner = tp[2]
        desc = desc[:tp[0]].rstrip()
        m2 = re.match(r"\s*Success:\s*(.*?)\s*/\s*Fail(?:[^:]*):\s*(.*)$", inner, re.S)
        if m2:
            inline_success = outcome_from_text(m2.group(1), ctx + " inlineSuccess")
            inline_fail = outcome_from_text(m2.group(2), ctx + " inlineFail")
            if re.search(r"Counter-Offer", m2.group(2), re.I):
                inline_fail["offer"] = True
        else:
            m3 = re.match(r"\s*Success:\s*(.*)$", inner, re.S)
            if m3:
                inline_success = outcome_from_text(m3.group(1), ctx + " inlineSuccess")
    else:
        # pure effect parenthetical at end of desc (after description or quote)
        if tp and has_effect_cue(tp[2]):
            inner = tp[2]
            tgt = extract_target(desc[tp[0]:])
            desc_fx = parse_fx(inner)
            if tgt:
                desc_fx["_target"] = tgt
            desc = desc[:tp[0]].rstrip()

    # target arrow and arch list in desc
    target = extract_target(desc) or desc_fx.pop("_target", None) or extra_target
    desc_no_arrow = remove_arrow(desc)
    arch, prefix = split_arch(desc_no_arrow)
    desc_display = strip_mech(prefix if arch else desc_no_arrow)
    desc_display = desc_display.strip()
    return {
        "label": label, "desc": desc_display, "check": check,
        "inline_success": inline_success, "inline_fail": inline_fail,
        "desc_fx": desc_fx, "arch": arch, "target": target,
    }


def parse_option_region(opt_lines, ctx):
    """Parse numbered options + sub-bullets + improv. Returns (options, improv, post_lines)."""
    options = []
    improv = None
    post = []
    cur = None
    in_arch_mode = None  # 'success' | 'fail' | None

    def finish():
        nonlocal cur
        if cur is not None:
            options.append(cur)
            cur = None

    for raw in opt_lines:
        s = raw.strip()
        if not s or is_sep(s):
            continue
        # numbered option line (2+ leading spaces or plain at top level)
        m = re.match(r"^\s*(\d+)\.\s+(.*)$", raw)
        if m:
            finish()
            in_arch_mode = None
            body = m.group(2).strip()
            if body.lower().startswith("table-talk"):
                improv = parse_improv_line(body, ctx)
                continue
            parsed = parse_option_main(body, ctx)
            parsed["n"] = int(m.group(1))
            parsed["subs"] = []
            cur = {"raw": parsed, "sub_success": None, "sub_fail": None, "sub_mixed": None, "sub_outcome": None, "extra": []}
            continue
        # sub-bullet
        m = re.match(r"^\s*\*\s+(.*)$", raw)
        if m:
            if cur is None:
                warn(f"[{ctx}] stray sub-bullet: {s[:90]}")
                continue
            body = m.group(1).strip()
            mc = re.match(r"^\[If ([^\]]+)\]:\s*(.*)$", body)
            if mc and cur is not None:
                cond_when = parse_condition(mc.group(1).strip())
                cond_rest = mc.group(2).strip()
                cond_fx = parse_fx(cond_rest)
                cur.setdefault("conds", []).append({"when": cond_when, "text": fix_case(strip_mech(cond_rest)), "fx": cond_fx,
                                                     "target": extract_target(cond_rest)})
                continue
            mm = re.match(r"^(Success|Fail|Outcome|Mixed|Partial)\b([^:]*):\s*(.*)$", body)
            if mm:
                kind = mm.group(1).lower()
                qual = mm.group(2).strip()
                rest = mm.group(3).strip()
                if kind == "outcome":
                    cur["sub_outcome"] = rest
                    in_arch_mode = "success"
                elif kind == "success":
                    cur["sub_success"] = rest
                    in_arch_mode = "success"
                elif kind == "fail":
                    cur["sub_fail"] = rest
                    in_arch_mode = "fail"
                else:
                    cur["sub_mixed"] = rest
                    in_arch_mode = None
                continue
            # dialogue reply
            mr = REPLY_PREFIX_RE.match(body)
            if mr and cur is not None:
                speaker_name = mr.group(1).strip()
                info = speaker_info(re.sub(r"\s*\([^)]*\)\s*$", "", speaker_name))
                reply_text, dirn, fx = parse_reply_line(mr.group(2), ctx)
                cur.setdefault("reply", {"speaker": speaker_name, "text": reply_text, "dir": dirn, "fx": fx,
                                         "target": extract_target(mr.group(2))})
                in_arch_mode = None
                continue
            # generic "Speaker: ..." reply sub-bullet (e.g. Batman (Comm): ...)
            info = speaker_lookup_line(body)
            if info and cur is not None:
                name, slug, code, rest = info
                reply_text, dirn, fx = parse_reply_line(rest, ctx)
                cur.setdefault("reply", {"speaker": name, "text": reply_text, "dir": dirn, "fx": fx,
                                         "who": slug, "code": code, "target": extract_target(rest)})
                in_arch_mode = None
                continue
            # arch line
            ma = ARCH_LINE_RE.match(body)
            if ma and cur is not None:
                target_key = in_arch_mode or "success"
                clause = remove_arrow(ma.group(2).strip()).strip(" .")
                cur.setdefault("arch", {}).setdefault(target_key, {})
                cur["arch"][target_key][ARCH_MAP[ma.group(1)]] = clause
                continue
            # endgame requirement line (Issue 99)
            if cur is not None and re.match(r"^Requirement:", body):
                continue
            # standalone fx line
            if cur is not None and (body.startswith("(") or re.match(r"^(Sets?|Unlocks?|Grants?|\+|-)\b", body)):
                cur.setdefault("fx_lines", []).append((in_arch_mode or "success", body))
                continue
            if cur is not None:
                cur.setdefault("extra", []).append(body)
            else:
                warn(f"[{ctx}] stray option line: {s[:90]}")
            continue
        # non-bullet line inside options region -> post content (cut lines etc.)
        finish()
        in_arch_mode = None
        post.append(raw)
    finish()

    out_options = []
    for i, o in enumerate(options):
        p = o["raw"]
        success = None
        fail = None
        mixed = None
        target = p.get("target") or ((o.get("reply") or {}).get("target"))
        desc_fx = p.get("desc_fx") or {}
        arch_desc = p.get("arch")
        # inline outcome pair
        if p.get("inline_success") is not None:
            success = p["inline_success"]
            fail = p.get("inline_fail")
            success["fx"] = merge_fx(desc_fx, success.get("fx", {}))
            if fail is not None:
                fail["fx"] = merge_fx(desc_fx, fail.get("fx", {}))
            if target and "unlock" not in success:
                success["unlock"] = target
            if target and fail is not None and "unlock" not in fail:
                fail["unlock"] = target
        # sub-bullet outcomes
        sub_arch = o.get("arch", {})
        if success is None and o.get("sub_success") is not None:
            success = outcome_from_text(o["sub_success"], ctx)
        if success is None and o.get("sub_outcome") is not None:
            success = outcome_from_text(o["sub_outcome"], ctx)
        if success is None and o.get("reply") is not None:
            success = {"text": o["reply"]["text"], "fx": {}}
            sp = {"name": o["reply"]["speaker"]}
            info = speaker_info(re.sub(r"\s*\([^)]*\)\s*$", "", o["reply"]["speaker"]))
            if info:
                sp.update({"who": o["reply"].get("who") or info[0], "code": o["reply"].get("code") or info[1]})
            if o["reply"].get("dir"):
                sp["dir"] = o["reply"]["dir"]
            success["speaker"] = sp
            success["fx"] = merge_fx(success.get("fx", {}), o["reply"]["fx"])
        if o.get("sub_fail") is not None:
            fail = outcome_from_text(o["sub_fail"], ctx)
            if re.search(r"Counter-Offer", o["sub_fail"], re.I):
                fail["offer"] = True
        if o.get("sub_mixed") is not None:
            mixed = outcome_from_text(o["sub_mixed"], ctx)
        if o.get("conds"):
            if success is None:
                success = {"text": "", "fx": {}}
            success["conds"] = o["conds"]
            for cnd in o["conds"]:
                tgt_c = cnd.pop("target", None)
                if tgt_c and not target:
                    target = tgt_c
        # arch maps
        if arch_desc and success is not None:
            success.setdefault("arch", {})
            success["arch"].update(arch_desc)
        elif arch_desc and success is None:
            success = {"text": "", "fx": {}, "arch": arch_desc}
        for kind, arch in sub_arch.items():
            if kind == "success" and success is None:
                success = {"text": "", "fx": {}}
            if kind == "success" and success is not None:
                success.setdefault("arch", {}).update(arch)
            if kind == "fail" and fail is not None:
                fail.setdefault("arch", {}).update(arch)
        # standalone fx lines
        for kind, body in o.get("fx_lines", []):
            fx = parse_fx(body)
            tgt = extract_target(body)
            if kind == "fail" and fail is not None:
                fail["fx"] = merge_fx(fail.get("fx", {}), fx)
                if tgt and "unlock" not in fail:
                    fail["unlock"] = tgt
            elif kind == "fail" and fail is None:
                fail = {"text": "", "fx": fx}
            else:
                if success is None:
                    success = {"text": "", "fx": {}}
                success["fx"] = merge_fx(success.get("fx", {}), fx)
                if tgt and "unlock" not in success:
                    success["unlock"] = tgt
        if success is not None:
            success["fx"] = merge_fx(desc_fx, success.get("fx", {}))
            if target and "unlock" not in success:
                success["unlock"] = target
        if success is None:
            # story option or check with no explicit outcome
            success = {"text": "", "fx": merge_fx(desc_fx, {})}
            if target:
                success["unlock"] = target
        if fail is not None:
            fail["fx"] = merge_fx(desc_fx, fail.get("fx", {}))
        if o.get("extra"):
            warn(f"[{ctx}] option {p['label']} extra lines: {o['extra'][:1]}")
        label = p["label"].rstrip(":").strip()
        opt = {
            "label": label,
            "desc": p["desc"],
            "check": p["check"],
            "success": success,
            "fail": fail,
            "n": len(out_options) + 1,
        }
        if mixed is not None:
            opt["mixed"] = mixed
        out_options.append(opt)
    return out_options, improv, post


# --------------------------------------------------------------------------------------
# Scenes
# --------------------------------------------------------------------------------------

def scene_key(ch, num):
    return f"ch{ch}_s{str(num).lower()}"


def new_scene(ch, num, label, title, sid=None):
    return {
        "id": sid or scene_key(ch, num), "num": str(num), "label": label, "title": title,
        "blocks": [], "flaw": None, "choicePrompt": None, "options": [], "improv": None,
        "counterOffer": None, "autoNext": None, "onEnter": None,
    }


def split_counter_offer_lines(post):
    """Find a counter-offer in the post-options lines. Returns (remaining, counterOffer|None)."""
    for i, raw in enumerate(post):
        s = raw.strip()
        m = re.match(r"^(.*?)\s*Counter-Offer\s*\((.*?)\):\s*$", s)
        if m:
            kind = m.group(1).strip() or "Civilian"
            return post[:i], ("block", kind, post[i + 1:])
        m = re.match(r"^(.*?)\s*Counter-Offer\s*\(if failed\):\s*(.+)$", s, re.I)
        if m:
            kind = m.group(1).strip() or "Civilian"
            return post[:i], ("single", kind, m.group(2).strip())
    return post, None


def parse_scene_segment(ch, seg, ctx, sid=None, label=None, num=None, title=None):
    lines = seg["lines"]
    num = num if num is not None else seg["num"]
    label = label if label is not None else f"Scene {num}"
    title = title if title is not None else seg["title"]
    node = new_scene(ch, num, label, title, sid=sid)

    ci = None
    for i, l in enumerate(lines):
        s = l.strip()
        if re.match(r"^Choice\s+—", s) or re.match(r"^Shared Action\s+—", s):
            ci = i
            break
    if ci is None:
        blocks, flaw = parse_blocks(lines, ctx)
        node["blocks"] = blocks
        node["flaw"] = flaw
        return node

    pre, post = lines[:ci], lines[ci + 1:]
    blocks, flaw = parse_blocks(pre, ctx)
    node["blocks"] = blocks
    node["flaw"] = flaw
    prompt_line = lines[ci].strip()
    prompt = re.sub(r"^(?:Choice|Shared Action)\s+—\s*", "", prompt_line).strip()
    node["choicePrompt"] = prompt

    # split options region from trailing narrative (cut lines etc.) and counter-offer
    opt_region = []
    tail = []
    seen_option = False
    for raw in post:
        s = raw.strip()
        if not s or is_sep(s):
            continue
        if re.match(r"^\s*\d+\.\s+", raw):
            seen_option = True
            opt_region.append(raw)
            continue
        if seen_option and re.match(r"^\s*\*", raw):
            opt_region.append(raw)
            continue
        if 'Counter-Offer' in s:
            tail.append(raw)
            continue
        # non-option trailing content
        tail.append(raw)

    # separate counter-offer from tail
    tail, co_info = split_counter_offer_lines(tail)
    if co_info:
        mode, kind, extra = co_info
        if mode == "block":
            node["counterOffer"] = parse_counter_offer_block(kind, extra, ctx)
        else:
            node["counterOffer"] = parse_counter_offer_single(kind, extra, ctx)

    # any counter-offer sub-bullets included in opt_region? (indented * Spend / Let the roll stand)
    clean_opts = []
    co_extra_lines = []
    for raw in opt_region:
        s = raw.strip()
        if re.match(r"^\s*\*\s*(Spend\s+\d+\s+Heroic\s+Surge|Let the roll stand)", s, re.I):
            co_extra_lines.append(raw)
            continue
        clean_opts.append(raw)
    if co_extra_lines:
        # multi-line style where header was in tail and bullets came before? merge
        if node["counterOffer"] is None:
            # find kind from tail header text
            kind = "Civilian"
            for raw in post:
                m = re.match(r"^(.*?)\s*Counter-Offer\s*\(", raw.strip())
                if m:
                    kind = m.group(1).strip() or "Civilian"
                    break
            node["counterOffer"] = parse_counter_offer_block(kind, co_extra_lines, ctx)
        else:
            # bullets after single-line form: ignore
            pass

    options, improv, post_lines = parse_option_region(clean_opts, ctx)
    if options and node.get("counterOffer"):
        for o in options:
            if o.get("check") and o.get("fail") is None:
                tgt = (o.get("success") or {}).get("next") or default_next(ch, node["num"], set())
                o["fail"] = {"text": "The check fails—the Counter-Offer below decides how hard the backlash lands.", "fx": {}, "offer": True, "next": tgt}
    if post_lines:
        tail = post_lines + tail
    if tail:
        tb, _ = parse_blocks(tail, ctx)
        node["blocks"].extend(tb)
    node["options"] = options
    node["improv"] = improv
    return node


def split_scenes(body):
    """Split an issue body into ('summary', lines) and scene segments."""
    segs = []
    cur = None
    summary = []
    for raw in body:
        s = raw.strip()
        if not s or is_sep(s):
            continue
        m = re.match(r"^Scene\s+(\d+[A-C]?)\s+—\s+(.+)$", s)
        if m:
            numtok = m.group(1)
            rest = m.group(2).strip()
            if numtok.startswith("2A") and ("/ Scene 2B" in rest or "Scene 2B" in rest):
                # combined Scene 2A — A / Scene 2B — B
                parts = re.split(r"\s*/\s*Scene\s+2B\s+—\s*", rest, maxsplit=1)
                title = " / ".join(p.strip() for p in parts)
                cur = {"kind": "scene", "num": "2", "label": "Scene 2A / 2B", "title": title, "lines": []}
            else:
                cur = {"kind": "scene", "num": numtok, "label": f"Scene {numtok}", "title": rest, "lines": []}
            segs.append(cur)
            continue
        if re.match(r"^Shared Scene 2 Action Choices\b", s):
            m2 = re.match(r"^Shared Scene 2 Action Choices\s*[—-]\s*(.*)$", s)
            prompt = m2.group(1).strip() if m2 else s
            cur = {"kind": "shared2", "num": "2", "label": "Scene 2", "title": "Action Choices",
                   "prompt": prompt, "lines": []}
            segs.append(cur)
            continue
        if cur is None:
            summary.append(raw)
        else:
            cur["lines"].append(raw)
    return summary, segs


def parse_shared2(ch, seg, ctx):
    lines = seg["lines"]
    # blocks before first numbered option
    first_opt = None
    for i, raw in enumerate(lines):
        if re.match(r"^\s*\d+\.\s+", raw):
            first_opt = i
            break
    if first_opt is None:
        pre, post = lines, []
    else:
        pre, post = lines[:first_opt], lines[first_opt:]
    blocks, _ = parse_blocks(pre, ctx)
    tail, co_info = split_counter_offer_lines(post)
    co = None
    if co_info:
        mode, kind, extra = co_info
        co = parse_counter_offer_block(kind, extra, ctx) if mode == "block" else parse_counter_offer_single(kind, extra, ctx)
    options, improv, post_lines = parse_option_region(tail, ctx)
    if post_lines:
        tb, _ = parse_blocks(post_lines, ctx)
        blocks.extend(tb)
    node = new_scene(ch, "2", "Scene 2", "Action Choices")
    node["isShared2"] = True
    node["blocks"] = blocks
    node["choicePrompt"] = seg["prompt"]
    node["options"] = options
    node["improv"] = improv
    node["counterOffer"] = co
    return node


# --------------------------------------------------------------------------------------
# Prologue (Issue 1)
# --------------------------------------------------------------------------------------

def parse_prologues(body):
    # locate Path headings
    paths = []
    cur_path = None
    cur_scene = None
    intro = []
    for raw in body:
        s = raw.strip()
        if not s or is_sep(s):
            continue
        m = re.match(r'^Path\s+([ABC])\s+—\s+(Alien Relic|Lab Accident|Metagene):\s*"(.*)"\s*$', s)
        if m:
            cur_path = {"origin": m.group(2), "title": m.group(3).strip(), "scenes": []}
            paths.append(cur_path)
            cur_scene = None
            continue
        m = re.match(r"^Scene\s+(\d+[AB]?)\s+—\s+(.+)$", s)
        if m and cur_path is not None:
            cur_scene = {"num": m.group(1), "title": m.group(2).strip(), "lines": []}
            cur_path["scenes"].append(cur_scene)
            continue
        if cur_path is None:
            intro.append(raw)
            continue
        if cur_scene is not None:
            cur_scene["lines"].append(raw)
    prologues = []
    for pi, path in enumerate(paths):
        origin = path["origin"]
        pr_id, flag = ORIGIN_MAP[origin]
        scenes = {}
        for seg in path["scenes"]:
            num = seg["num"]
            sid = f"{pr_id}_{num}"
            node = parse_scene_segment(pr_id, seg, f"{pr_id} s{num}", sid=sid,
                                       label=f"Scene {num}", num=num, title=seg["title"])
            # scene labels: origin prologue
            node["label"] = f"Scene {num}"
            scenes[sid] = node
        # resolve next pointers between prologue scenes
        nums = [s["num"] for s in path["scenes"]]
        for idx, num in enumerate(nums):
            sid = f"{pr_id}_{num}"
            node = scenes[sid]
            nxt = f"{pr_id}_{nums[idx + 1]}" if idx + 1 < len(nums) else "ch2_s1"
            for o in node.get("options", []):
                for kind in ("success", "fail", "mixed"):
                    oc = o.get(kind)
                    if oc:
                        oc["next"] = nxt
                if o.get("check") and not o.get("fail"):
                    o["fail"] = None
            if node.get("improv"):
                node["improv"]["next"] = nxt
            if not node["options"]:
                node["autoNext"] = nxt
        prologues.append({
            "id": pr_id, "origin": origin, "originFlag": flag, "title": path["title"],
            "start": f"{pr_id}_1", "scenes": scenes,
        })
    return prologues


# --------------------------------------------------------------------------------------
# Issue 99 endgames + Issue 100 epilogue
# --------------------------------------------------------------------------------------

ENDING_NAMES = {"A": "THE PARAGON", "B": "THE WILDCARD", "C": "THE THREAT"}


def parse_endgames(lines1, ctx):
    """Parse Issue 99 Scene 1 options into the three endgame objects."""
    endgames = []
    improv = None
    raw_opts = []
    cur = None
    for raw in lines1:
        m = re.match(r"^\s*(\d+)\.\s+(.*)$", raw)
        if m:
            cur = [int(m.group(1)), m.group(2).strip()]
            raw_opts.append(cur)
        elif cur is not None and raw.startswith(" "):
            cur.append(raw.strip())
    for item in raw_opts:
        n, body = item[0], item[1]
        req = ""
        for sub in item[2:]:
            mr = re.match(r"^\*?\s*Requirement:\s*(.*)$", sub)
            if mr:
                req = mr.group(1).strip()
        if body.lower().startswith("table-talk"):
            improv = parse_improv_line(body, ctx)
            continue
        m = re.match(r"^The\s+(Paragon|Wildcard|Threat)\s+Choice\s+—\s+(.*?)\s+\(([^()]*DC\s*\d+[^()]*)\)\s+—\s+(.*)$", body)
        if not m:
            warn(f"[{ctx}] unparsable endgame option: {body[:100]}")
            continue
        letter = {"Paragon": "A", "Wildcard": "B", "Threat": "C"}[m.group(1)]
        ending = ENDING_NAMES[letter]
        sub = m.group(2).strip()
        check = parse_check(m.group(3))
        rest = m.group(4).strip()
        fx = parse_fx(rest)
        desc = strip_mech(rest)
        endgames.append({
            "n": len(endgames) + 1, "letter": letter, "ending": ending,
            "label": f"Endgame {letter} — {ending} · {sub}",
            "desc": fix_case(desc), "requirement": req,
            "check": check, "kind": "endgame",
            "success": {"fx": fx, "next": "ch99_s2"},
            "fail": None, "outcomeBlocks": [], "complicationBlocks": [], "complicationFx": {},
        })
    return endgames, improv


def parse_epilogue_endings(lines100, ctx):
    endings = {}
    cur = None
    for raw in lines100:
        s = raw.strip()
        if not s or is_sep(s):
            continue
        m = re.match(r'^Ending\s+([ABC])\s+—\s+(THE PARAGON|THE WILDCARD|THE THREAT)\s+\(If endgame\s*=\s*"\w+"\)\s*$', s)
        if m:
            cur = {"letter": m.group(1), "ending": m.group(2), "variant": "clean", "lines": [], "fx": {}}
            endings.setdefault(m.group(2), {})["clean"] = cur
            continue
        mc = re.match(r'^Ending\s+([ABC])\s+—\s+(THE PARAGON|THE WILDCARD|THE THREAT)\s+·\s+Complication\s+\(If endgame\s*=\s*"\w+"\s+and the final roll failed\)\s*$', s)
        if mc:
            cur = {"letter": mc.group(1), "ending": mc.group(2), "variant": "complication", "lines": [], "fx": {}}
            endings.setdefault(mc.group(2), {})["complication"] = cur
            continue
        if re.match(r"^Campaign Complete\b", s):
            cur = None
            continue
        if cur is not None:
            mfx = re.match(r"^\(Complication Cost:\s*(.*?)\)\s*$", s)
            if mfx:
                cur["fx"] = parse_fx(mfx.group(1))
                continue
            cur["lines"].append(raw)
    out = {}
    for name, pack in endings.items():
        res = {"clean": [], "complication": [], "complicationFx": {}}
        for variant in ("clean", "complication"):
            e = pack.get(variant)
            if not e:
                continue
            blocks = []
            for raw in e["lines"]:
                s = raw.strip()
                if not s or is_sep(s):
                    continue
                m = re.match(r"^\(Closing Caption:\s*(.*)\)\s*$", s)
                if m:
                    blocks.append({"t": "text", "kind": "epilogue", "text": "Closing Caption: " + m.group(1).strip()})
                    continue
                mq = re.match(r"^\*\s*\[If ([^\]]+)\]:\s*(.*)$", s)
                if mq:
                    when = parse_condition(mq.group(1).strip())
                    blocks.append({"t": "text", "when": when, "text": strip_mech(mq.group(2).strip())})
                    continue
                parsed = parse_say_line(raw, ctx)
                if parsed:
                    blk, _ = parsed
                    blocks.append(blk)
                    continue
                blocks.append({"t": "text", "text": s})
            res[variant] = blocks
            if variant == "complication":
                res["complicationFx"] = e["fx"]
        out[name] = res
    return out


# --------------------------------------------------------------------------------------
# Chapter parsing
# --------------------------------------------------------------------------------------

def parse_heading(rest):
    rest = rest.strip()
    m = re.match(r"^(.*?)\s+\(([^()]*(?:\([^()]*\)[^()]*)*)\)\s*$", rest)
    if m:
        return m.group(1).strip(), m.group(2).strip()
    return rest, ""


def resolve_target(ch, tok, present):
    """Map a Scene token (e.g. '2A') to an existing scene id in this chapter."""
    if not tok:
        return None
    tok = str(tok)
    cand = [tok] + (["2"] if tok in ("2A", "2B") else [])
    for t in cand:
        sid = scene_key(ch, t)
        if t in present or sid in present:
            return sid
    return None


def default_next(ch, num, present):
    """Return the next scene id in this chapter, for any 1..N scene layout."""
    def base(tok):
        m = re.match(r"^(\d+)([A-C])?$", str(tok).upper())
        return (int(m.group(1)), m.group(2) or "") if m else None

    present_map = {str(x).upper(): str(x) for x in present if str(x)}
    info = base(num)
    if not info:
        return None
    n, letter = info
    if n == 2 and letter and str(n) in present_map:
        return scene_key(ch, present_map[str(n)])
    candidates = []
    for tok_u, tok_raw in present_map.items():
        bi = base(tok_u)
        if not bi:
            continue
        bn, bl = bi
        if bn > n:
            candidates.append((bn, 0 if not bl else 1 if bl == "A" else 2, tok_raw))
    if not candidates:
        return "__next__"
    candidates.sort()
    return scene_key(ch, candidates[0][2])


RING_DATA = {
    "intro": [
        "The silver Oa cylinder spins loud on the Coast City runway, its light peeling away from green into every color your pulse has ever carried.",
        "Green Lantern's scanner snaps toward a single dominant band. The ring is already moving before you can name it.",
    ],
    "lines": {
        "Green": "Emerald light snaps around your knuckles—hard, steady, zero doubt. \"You have the ability to overcome great fear.\"",
        "Blue": "Calm sapphire radiance washes across the tarmac, steadying every heartbeat in earshot. \"All will be well.\"",
        "Indigo": "Violet-indigo warmth locks gently around your hand, turning the Sinestro interference back into sudden weight.",
        "Violet": "Crisp rose-violet light flares straight from your pulse, sealing a protective dome over Lantern and the runway.",
        "Yellow": "Sharp amber-gold light cracks around your fist, reflecting the Sinestro Corps' own terror straight back at them.",
        "Red": "Blinding crimson fire erupts up your forearm, burning clean through the jammed frequency in raw fury.",
        "Orange": "Hunger-bright amber locks tight, pulling the cylinder's loose energy straight into your construct.",
    },
    "override": "Reject the ring's emotional urge mid-lock to force a rare Green Willpower Override.",
    "overrideDc": 14,
}


ROUTE_LINE_RE = re.compile(
    r'^Route\s+[—–-]\s*If\s+([A-Za-z][A-Za-z0-9_]*)\s*=\s*(true|false|"[^"]+")\s*:\s*enter at Scene\s+(\d+[A-Za-z]?)\.?$',
    re.I,
)


def parse_route_line(raw, chnum):
    m = ROUTE_LINE_RE.match((raw or "").strip())
    if not m:
        return None
    flag, val, tok = m.group(1), m.group(2), m.group(3)
    if val == "true":
        when = {"flag": flag}
    elif val == "false":
        when = {"notFlag": flag}
    else:
        when = {"flag": flag, "eq": val.strip('"')}
    return {"when": when, "scene": scene_key(chnum, tok), "text": raw.strip()}


def parse_chapter(num, section, heading_rest, body):
    title, place = parse_heading(heading_rest)
    ctx = f"issue{num}"

    summary, segs = split_scenes(body)
    route_specs = []
    summary_lines = []
    for s in summary:
        if not s.strip() or is_sep(s):
            continue
        route = parse_route_line(s, num)
        if route:
            route_specs.append(route)
        else:
            summary_lines.append(s.strip())
    summary_text = " ".join(summary_lines)

    scenes = {}
    present = set(s["num"] for s in segs if s["kind"] == "scene")
    if any(s["kind"] == "shared2" for s in segs):
        present.add("2")  # shared Scene 2 action choices (issues 3-11)

    if num == ENDGAME_ISSUE:
        # Issue 99: Scene 1 hosts the three endgames; Scene 2 is the closing flash
        seg1 = next(s for s in segs if s["num"] == "1")
        seg2 = next(s for s in segs if s["num"] == "2")
        n1 = parse_scene_segment(num, seg1, f"{ctx} s1")
        # replace options with endgames
        lines1 = seg1["lines"]
        ci = next(i for i, l in enumerate(lines1) if l.strip().startswith("Choice"))
        post = lines1[ci + 1:]
        endgames, improv = parse_endgames(post, f"{ctx} s1")
        n1["options"] = []
        n1["endgames"] = endgames
        n1["improv"] = improv
        if improv:
            improv["next"] = None
        n2 = parse_scene_segment(num, seg2, f"{ctx} s2")
        n2["autoNext"] = "__next__"
        scenes[n1["id"]] = n1
        scenes[n2["id"]] = n2
        chap = {
            "id": f"ch{num}", "num": num, "section": section, "title": title, "place": place,
            "subtitle": heading_rest, "summary": summary_text, "start": f"ch{num}_s1",
            "scenes": scenes, "next": None,
        }
        return chap, endgames

    for seg in segs:
        if seg["kind"] == "scene":
            node = parse_scene_segment(num, seg, f"{ctx} s{seg['num']}")
            scenes[node["id"]] = node
        elif seg["kind"] == "shared2":
            node = parse_shared2(num, seg, f"{ctx} shared2")
            scenes[node["id"]] = node

    entry_routes = []
    for route in route_specs:
        sid = route["scene"]
        if sid not in scenes:
            warn(f"Issue {num}: entry route targets missing scene {sid}")
            continue
        if sid == scene_key(num, "1"):
            warn(f"Issue {num}: entry route must target an alternate opening scene, not Scene 1")
            continue
        scenes[sid]["entryVariant"] = True
        entry_routes.append({"when": route["when"], "scene": sid})

    # Issues whose Scene 1 is a talk/dialogue lane with no written Fail bullet still branch to
    # Scene 2B on a rough roll: synthesize that fail route so the 2B ("Rough Scene 1") scene is reachable.
    if "2a" in present or "2A" in present:
        if "2b" in present or "2B" in present:
            s1 = scenes.get(scene_key(num, "1"))
            if s1:
                tgt_b = scene_key(num, "2b") if "2b" in present else scene_key(num, "2B")
                for o in s1.get("options", []):
                    if o.get("check") and not o.get("fail"):
                        o["fail"] = {"text": "The reply lands flat—you push too hard and the approach turns rough (Scene 2B).",
                                     "fx": {}, "next": tgt_b}

    # resolve next pointers
    for sid, node in scenes.items():
        numtok = node["num"]
        is_shared2 = node.get("isShared2", False)
        for o in node.get("options", []):
            for kind in ("success", "fail", "mixed"):
                oc = o.get(kind)
                if not oc:
                    continue
                tok = oc.pop("unlock", None)
                tgt = resolve_target(num, tok, present) if tok else None
                if tgt is None:
                    if numtok == "1" and kind == "fail" and ("2B" in present or "2b" in present):
                        tgt = scene_key(num, "2b") if "2b" in present else scene_key(num, "2B") if "2B" in present else None
                    if tgt is None:
                        tgt = default_next(num, numtok, present)
                oc["next"] = tgt
        if node.get("improv"):
            tok = node["improv"].pop("unlock", None)
            tgt = resolve_target(num, tok, present) if tok else None
            if tgt is None:
                tgt = default_next(num, numtok, present)
                if is_shared2 and "3" in present:
                    tgt = scene_key(num, "3")
            node["improv"]["next"] = tgt
        if not node["options"] and not node.get("isShared2"):
            node["autoNext"] = default_next(num, numtok, present)

    # ring lock on Issue 49 Scene 2
    if num == RING_ISSUE and "ch49_s2" in scenes:
        scenes["ch49_s2"]["ring"] = RING_DATA

    # tier milestones (base Scene 1 and any alternate entry-route openings)
    if num in TIER_AT:
        for sid, sc in scenes.items():
            if sid == f"ch{num}_s1" or sc.get("entryVariant"):
                sc["onEnter"] = {"tier": TIER_AT[num]}

    chap = {
        "id": f"ch{num}", "num": num, "section": section, "title": title, "place": place,
        "subtitle": heading_rest, "summary": summary_text, "start": f"ch{num}_s1",
        "scenes": scenes, "next": None,
    }
    if entry_routes:
        chap["entryRoutes"] = entry_routes
    return chap, None


# --------------------------------------------------------------------------------------
# FLAG_META generation
# --------------------------------------------------------------------------------------

def short_label(text, fallback, limit=64):
    t = re.sub(r"\s+", " ", (text or "").strip())
    t = t.strip('"\' ')
    if not t:
        return fallback
    # first sentence / clause
    parts = re.split(r"(?<=[.!?])\s+", t)
    lab = parts[0] if parts else t
    lab = lab[:limit].rstrip(" ,;—-")
    if len(lab) == limit and len(t) > limit:
        lab = lab.rsplit(" ", 1)[0] + "…"
    return lab or fallback


def humanize_flag(name):
    s = re.sub(r"^ch\d+_", "", name)
    return s.replace("_", " ").capitalize()


def build_flag_meta(prologues, chapters):
    meta = {}
    order = []

    def add(key, kind, ch, label):
        full = "secrets." + key if kind == "secret" else key
        if full in meta:
            return
        meta[full] = {"kind": kind, "ch": ch, "label": label}
        order.append(full)

    def handle_fx(fx, kind, ch, label_hint, fallback):
        if not fx:
            return
        for k in (fx.get("secrets") or {}):
            add(k, "secret", ch, "Hid the jammer power-flicker from the official report" if k == "ch3_hid_flicker" else fallback)
        for k in (fx.get("flags") or {}):
            if k in STATE_FLAGS or k == "origin":
                continue
            lab = short_label(label_hint, fallback)
            if re.match(r"^let the roll stand\.?$", lab, re.I):
                lab = humanize_flag(k)
            add(k, kind, ch, lab)

    all_chaps = []
    for pr in prologues:
        for sid, sc in pr["scenes"].items():
            all_chaps.append((1, sc))
    for ch in chapters:
        for sid, sc in ch["scenes"].items():
            all_chaps.append((ch["num"], sc))

    for chnum, sc in all_chaps:
        for o in sc.get("options", []) + sc.get("endgames", []):
            for kind in ("success", "fail", "mixed"):
                oc = o.get(kind)
                if not oc:
                    continue
                fxk = "intel"
                hint = oc.get("text") or o.get("desc") or o.get("label")
                handle_fx(oc.get("fx"), fxk, chnum, hint, o.get("label", ""))
        co = sc.get("counterOffer")
        if co:
            for nm, kind in (("stand", "casualty"), ("save", "intel")):
                oc = co.get(nm)
                if not oc:
                    continue
                hint = oc.get("text") or f"{co.get('kind')} counter-offer consequence"
                handle_fx(oc.get("fx"), kind, chnum, hint, f"{co.get('kind')} counter-offer")
    return meta


# --------------------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------------------

def main():
    lines = load_lines()
    # locate issue sections
    issue_re = re.compile(r"^(\d+)\.\s*Playable Script:\s*Issue\s+(\d+)\s*[—–-]\s*(.*)$")
    marks = []
    for i, l in enumerate(lines):
        m = issue_re.match(l.strip())
        if m:
            marks.append((i, int(m.group(1)), int(m.group(2)), m.group(3).strip()))
    found = {m[2] for m in marks}
    missing = [n for n in range(1, TOTAL_ISSUES + 1) if n not in found]
    if missing:
        warn(f"Missing issue sections: {missing}")

    bodies = {}
    for j, (i, sec, num, rest) in enumerate(marks):
        end = marks[j + 1][0] if j + 1 < len(marks) else len(lines)
        bodies[num] = list(lines[i + 1:end])

    # Issue 1 -> prologues
    prologues = parse_prologues(bodies.get(1, [])) if 1 in bodies else []
    if len(prologues) != 3:
        warn(f"Expected 3 origin prologues, built {len(prologues)}")

    chapters = []
    endgames99 = None
    for sec, num, rest in [(m[1], m[2], m[3]) for m in marks]:
        if num == 1 or num == EPILOGUE_ISSUE:
            continue
        chap, eg = parse_chapter(num, sec, rest, bodies[num])
        if eg is not None:
            endgames99 = eg
        chapters.append(chap)

    chapters.sort(key=lambda c: c["num"])

    # Issue 100 epilogue endings -> endgame outcomeBlocks
    endings = parse_epilogue_endings(bodies.get(EPILOGUE_ISSUE, []), "issue100")
    if endgames99:
        for e in endgames99:
            pack = endings.get(e["ending"], {})
            e["outcomeBlocks"] = pack.get("clean", [])
            e["complicationBlocks"] = pack.get("complication", [])
            e["complicationFx"] = pack.get("complicationFx", {})
            if not e["outcomeBlocks"]:
                warn(f"No epilogue blocks found for {e['ending']}")
            if not e["complicationBlocks"]:
                warn(f"No complication epilogue blocks found for {e['ending']}")
            if not e["complicationFx"]:
                warn(f"No complication cost found for {e['ending']}")

    # Issue 100 chapter (final ledger)
    ep_mark = next((m for m in marks if m[2] == EPILOGUE_ISSUE), None)
    ledger_title, _ = parse_heading(ep_mark[3]) if ep_mark else ("Epilogue: The Three Endgames", "")
    ch100 = {
        "id": "ch100", "num": 100, "section": ep_mark[1] if ep_mark else 104, "title": ledger_title, "place": "",
        "subtitle": "Epilogue: The Three Endgames",
        "summary": "Series finale. Three distinct closing sequences determined by your final choice in Issue 99 and your cumulative meters across all 100 issues.",
        "start": LEDGER_SCENE,
        "scenes": {
            LEDGER_SCENE: {
                "id": LEDGER_SCENE, "num": "1", "label": "Epilogue", "title": "The Three Endgames",
                "blocks": [], "flaw": None, "choicePrompt": None, "options": [], "improv": None,
                "counterOffer": None, "autoNext": None, "onEnter": None, "ledger": True,
            }
        },
        "next": "__ledger__",
    }
    chapters.append(ch100)
    chapters.sort(key=lambda c: c["num"])

    # Chapter-level art fallback: mapped for blank issues, else the issue's first available scene art.
    for ch in chapters:
        if ch["num"] == EPILOGUE_ISSUE:
            continue
        base = CHAPTER_ART_FALLBACK.get(ch["num"])
        if not base:
            for sid in sorted(ch["scenes"].keys()):
                if any(os.path.exists(os.path.join(ART_DIR, sid + ext)) for ext in (".png", ".jpg")):
                    base = sid
                    break
        if base and any(os.path.exists(os.path.join(ART_DIR, base + ext)) for ext in (".png", ".jpg")):
            ch["art"] = base
        else:
            warn(f"Issue {ch['num']}: no chapter art fallback found ({base})")

    # Attach chapter-level next links (2 -> 3 ... -> 100 -> __ledger__)
    for idx, chap in enumerate(chapters):
        chap["next"] = chapters[idx + 1]["start"] if idx + 1 < len(chapters) else "__ledger__"

    complete_mixed_outcomes(prologues, chapters)
    # ---- validation / repair of next pointers ----
    ids = set()
    for ch in chapters:
        for sid, sc in ch["scenes"].items():
            ids.add(sid)
    for pr in prologues:
        for sid in pr["scenes"]:
            ids.add(sid)

    def check_target(tgt, where, chnum):
        if not tgt:
            warn(f"{where}: missing next target")
            return
        if tgt in ("__next__", "__ledger__"):
            return
        if tgt not in ids:
            warn(f"{where}: missing target {tgt}")
            return
        m = re.match(r"ch(\d+)_", tgt)
        if m:
            tnum = int(m.group(1))
            if tnum != chnum and tnum != chnum + 1:
                warn(f"{where}: non-sequential jump issue {chnum} -> {tnum} ({tgt})")

    for ch in chapters:
        for sid, sc in ch["scenes"].items():
            if sc.get("autoNext"):
                check_target(sc["autoNext"], f"{sid} autoNext", ch["num"])
            for o in sc.get("options", []):
                if not o.get("label"):
                    warn(f"{sid}: option missing label")
                for kind in ("success", "fail", "mixed"):
                    oc = o.get(kind)
                    if kind in ("fail", "mixed") and oc is None:
                        continue
                    if not oc:
                        warn(f"{sid} option {o.get('label')}: missing {kind}")
                        continue
                    if "next" not in oc or oc.get("next") is None:
                        # fall back to the other outcome or default next
                        other = o.get("success") if kind in ("fail", "mixed") else None
                        oc["next"] = (other or {}).get("next") or sc.get("autoNext") or default_next(ch["num"], sc["num"], set(s["num"] for s in ch["scenes"].values()))
                        if oc["next"] is None:
                            warn(f"{sid} option {o.get('label')} {kind}: no next")
                    check_target(oc.get("next"), f"{sid} opt {o.get('label')} {kind}", ch["num"])
                if o.get("fail") and o["fail"].get("offer") and not sc.get("counterOffer"):
                    warn(f"{sid} option {o.get('label')}: fail offer:true but scene has no counterOffer")
                if o.get("check"):
                    cs = json.dumps(o["check"])
                    if '"dc"' not in cs:
                        warn(f"{sid} option {o.get('label')}: malformed check")
            if sc.get("improv"):
                if "next" not in sc["improv"] or not sc["improv"]["next"]:
                    sc["improv"]["next"] = default_next(ch["num"], sc["num"], set(s["num"] for s in ch["scenes"].values()))
                check_target(sc["improv"].get("next"), f"{sid} improv", ch["num"])
            if sc.get("counterOffer"):
                co = sc["counterOffer"]
                if not co.get("kind") or not co.get("save") or not co.get("stand"):
                    warn(f"{sid}: incomplete counterOffer {co.get('kind')}")
                triggers = [o for o in sc.get("options", []) if o.get("fail") and o["fail"].get("offer")]
                if not triggers:
                    warn(f"{sid}: counterOffer exists but no fail has offer:true")
            if sc.get("endgames"):
                for e in sc["endgames"]:
                    if not e.get("outcomeBlocks"):
                        warn(f"{sid}: endgame {e.get('ending')} missing outcomeBlocks")
                    if not e.get("complicationBlocks"):
                        warn(f"{sid}: endgame {e.get('ending')} missing complicationBlocks")
                    if not e.get("complicationFx"):
                        warn(f"{sid}: endgame {e.get('ending')} missing complicationFx")
                    check_target(e["success"].get("next") or "__ledger__", f"{sid} endgame {e.get('ending')}", ch["num"])
            has_opts = bool(sc.get("options") or sc.get("endgames"))
            if not has_opts and not sc.get("autoNext") and not sc.get("ledger"):
                warn(f"{sid}: dead-end scene (no options, no autoNext)")
            if has_opts and sc.get("autoNext"):
                warn(f"{sid}: has both options and autoNext")
            if sc.get("ledger") and has_opts:
                warn(f"{sid}: ledger scene should not have options")

    # ---- write data files ----
    os.makedirs(OUT_DIR, exist_ok=True)
    for fn in os.listdir(OUT_DIR):
        if fn.startswith("ch") and fn.endswith(".js"):
            os.remove(os.path.join(OUT_DIR, fn))

    # prologues.js
    with open(os.path.join(OUT_DIR, "prologues.js"), "w", encoding="utf-8") as f:
        f.write("/* Generated by tools/build_campaign.py from design-doc.txt (Issue 1: First Spark). Do not edit by hand. */\n")
        f.write("(window.WP_DATA = window.WP_DATA || { chapters: [], prologues: [] }).prologues.push.apply(window.WP_DATA.prologues, ")
        json.dump(prologues, f, ensure_ascii=False, separators=(",", ":"))
        f.write(");\n")

    # chapter chunks (five issues per file)
    chunks = []
    start = FIRST_CHAPTER
    while start <= TOTAL_ISSUES:
        end = min(start + 4, TOTAL_ISSUES)
        chunks.append((start, end))
        start = end + 1
    for a, b in chunks:
        chunk = [c for c in chapters if a <= c["num"] <= b]
        fname = os.path.join(OUT_DIR, f"ch{a:02d}_{b:02d}.js")
        with open(fname, "w", encoding="utf-8") as f:
            f.write("/* Generated by tools/build_campaign.py from design-doc.txt. Do not edit by hand. */\n")
            f.write("(window.WP_DATA = window.WP_DATA || { chapters: [], prologues: [] }).chapters.push.apply(window.WP_DATA.chapters, ")
            json.dump(chunk, f, ensure_ascii=False, separators=(",", ":"))
            f.write(");\n")

    # flags.js
    flag_meta = build_flag_meta(prologues, chapters)
    with open(os.path.join(OUT_DIR, "flags.js"), "w", encoding="utf-8") as f:
        f.write("/* Generated by tools/build_campaign.py from design-doc.txt. Do not edit by hand. */\n")
        f.write("window.WP_FLAGS = ")
        json.dump(flag_meta, f, ensure_ascii=False, indent=1)
        f.write(";\n")

    # ---- stats & report ----
    stats = {
        "prologues": len(prologues),
        "chapters": len(chapters),
        "scenes": sum(len(p["scenes"]) for p in prologues) + sum(len(c["scenes"]) for c in chapters),
        "options": sum(len(s.get("options", [])) for p in prologues for s in p["scenes"].values()) +
                   sum(len(s.get("options", [])) for c in chapters for s in c["scenes"].values()),
        "improv": sum(1 for p in prologues for s in p["scenes"].values() if s.get("improv")) +
                  sum(1 for c in chapters for s in c["scenes"].values() if s.get("improv")),
        "flaws": sum(1 for p in prologues for s in p["scenes"].values() if s.get("flaw")) +
                 sum(1 for c in chapters for s in c["scenes"].values() if s.get("flaw")),
        "offers": sum(1 for p in prologues for s in p["scenes"].values() if s.get("counterOffer")) +
                  sum(1 for c in chapters for s in c["scenes"].values() if s.get("counterOffer")),
        "endgames": sum(len(s.get("endgames", [])) for c in chapters for s in c["scenes"].values()),
        "flags_meta": len(flag_meta),
    }
    print("=== WATCHTOWER PROTOCOL BUILD REPORT ===")
    print("Stats: " + json.dumps(stats))
    print(f"Warnings: {len(WARNINGS)}")
    for w in WARNINGS[:120]:
        print("  WARN", w)
    print(f"FX leftovers: {len(FX_LEFTOVERS)}")
    for l in FX_LEFTOVERS[:80]:
        print("  FX", l)


if __name__ == "__main__":
    main()
