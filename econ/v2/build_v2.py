# Econ module v2 (study-lesson-architect). Runs the v1 build for syllabus/PYQs/questions/mug/glossary,
# then replaces every lesson with the v2 screen-based lessons and tags questions.
import json, os, re, subprocess, sys
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
ECON = os.path.dirname(H); ZB = os.path.dirname(ECON)
VERSION = "2026-12-18.3"

subprocess.run([sys.executable, "-I", os.path.join(ECON, "source", "build_module.py")], check=True, cwd="/tmp")
mod = json.load(open(os.path.join(ECON, "isc-xii-economics.zbmod.json")))
from l1 import L1; from l2 import L2; from l3 import L3; from l4 import L4; from l5 import L5
NEW = {"laws-of-returns": L1, "cost-revenue": L2, "producers-equilibrium": L3, "market-forms": L4, "pc-equilibrium": L5}

def words(b):
    t = b.get("md", "") if b["type"] in ("md", "callout") else ""
    return len(re.findall(r"[A-Za-z0-9₹]+", t))

problems = []
for ch in mod["chapters"]:
    new = NEW[ch["id"]]
    old_ids = [s["id"] for s in ch["submodules"]]
    assert [s["id"] for s in new] == old_ids, (ch["id"], old_ids)
    ch["submodules"] = new
    for s in new:
        screens = []; cur = None
        for b in s["blocks"]:
            if b["type"] == "screen": cur = {"t": b["title"], "w": 0, "blocks": []}; screens.append(cur); continue
            assert cur is not None, (s["id"], "block before first screen")
            cur["w"] += words(b); cur["blocks"].append(b)
        for sc in screens:
            if sc["w"] > 150: problems.append(f"{ch['id']}/{s['id']}: '{sc['t']}' {sc['w']} words")
            ts = [b["type"] for b in sc["blocks"]]
            for i, t in enumerate(ts):
                if t == "interactive":
                    ok = "predict" in ts[:i] or (i + 1 < len(ts) and ts[i + 1] in ("mcq", "chain")) or (i + 2 < len(ts) and "mcq" in ts[i+1:i+3])
                    if not ok: problems.append(f"{ch['id']}/{s['id']}: interactive without predict/check in '{sc['t']}'")
            for b in sc["blocks"]:
                if b["type"] in ("mcq", "predict"):
                    assert len(b["feedback"]) == len(b["options"]), (s["id"], b["stem"][:40])
                    assert 0 <= b["answer"] < len(b["options"])
                if b["type"] == "faded":
                    for st in b["steps"]:
                        if st.get("blank"): assert 0 <= st["answer"] < len(st["options"])
                if b["type"] == "chain":
                    for sl in b["slots"]: assert 0 <= sl["answer"] < len(sl["options"])
                if b["type"] == "sort":
                    for it in b["items"]: assert 0 <= it["bucket"] < len(b["buckets"])
                if b["type"] == "cloze": assert "[[" in b["text"]

# question metadata: concept_tags + expected_latency_ms
def kebab(t): return re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-")
LAT = {"mcq": 25000, "numerical": 60000, "short": 60000, "long": 60000}
for ch in mod["chapters"]:
    for q in ch["questions"]:
        tags = [kebab(t) for t in q.get("tags", []) if t]
        tags = [t for t in tags if t and not t.startswith("isc") and not re.match(r"^\d", t)]
        q["concept_tags"] = sorted(set(tags + [ch["id"]]))
        m = q.get("marks") or 1
        q["expected_latency_ms"] = LAT.get(q["kind"], 60000) * (1 if q["kind"] == "mcq" else max(1, m))

# subject-first app (1.0.2): clean syllabus text and pack title
for ch in mod["chapters"]:
    ch["syllabus"] = re.sub(r"\s*\[Linked:[^\]]*\]", "", ch["syllabus"]).strip()
for u in mod["syllabus"]:
    u["text"] = re.sub(r"\s*\*\(Covered here: ([^)]*)\)\*", lambda m: "\n\nThis pack covers " + m.group(1).split(". ")[0].rstrip(".") + "." + (" Price ceiling and price floor aren't covered yet." if "ceiling" in m.group(1) else ""), u["text"])
mod["title"] = "Production, Cost, Revenue & Markets"
mod["version"] = VERSION
mod["about"] = (mod.get("about") or "") + "\n\n**v2 lessons:** one idea per screen. You predict first, then play with the diagram, then answer a check. There are drills for definitions (cloze), numericals (faded steps), 6-markers (answer anatomy), distinguish tables and give-reasons chains."
s = json.dumps(mod, ensure_ascii=False, indent=1)
for p in (os.path.join(ECON, "isc-xii-economics.zbmod.json"), os.path.join(ZB, "modules", "isc-xii-economics.zbmod.json")):
    open(p, "w").write(s)
nb = sum(len(sub["blocks"]) for c in mod["chapters"] for sub in c["submodules"])
print("v2", VERSION, f"{len(s)//1024} KB", nb, "blocks", sum(len(c["questions"]) for c in mod["chapters"]), "questions")
print("\n".join(problems) or "audit: OK")
