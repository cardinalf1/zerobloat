import json,sys
import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from helpers import *
from c1 import ch1; from c2 import ch2; from c3 import ch3; from c4 import ch4; from c5 import ch5
import os as _o
SY=json.load(open(_o.path.join(_o.path.dirname(_o.path.abspath(__file__)),"syllabus_text.json")))
mod={"zb":1,"id":"isc-xii-economics","board":"ISC","class":"XII","subject":"Economics",
 "title":"ISC Class XII Economics: Production, Cost, Revenue & Markets","version":"2026-12-18.1",
 "authors":["Claude (zeroBloat)"],"source_note":"Built strictly from the ISC Economics syllabus (Examination Year 2028), Paper I sections (iv)–(vii). Original ISC-style practice, plus real ISC PYQs tagged by year and paper when a PYQ bank is present at econ/pyq/ (not included in the public repo).",
 "syllabus":[
  {"unit":"Micro: (i) Demand, (ii) Elasticity of Demand, (iii) Supply","marks":16,"text":SY["i-iii"]+"\n\n*Not in this module yet (PYQs saved for a future module).*"},
  {"unit":"Micro: (iv) Market Mechanism, (v) Concepts of Production, (vi) Cost and Revenue","marks":12,"text":ch1["syllabus"]+"\n\n"+ch2["syllabus"]+" Producer's equilibrium (Profit maximization goal) – meaning; conditions: (a) TR and TC approach along with diagram (b) MR and MC approach along with diagram.\n\n"+SY["iv"]+" *(Covered here: equilibrium price and shifts. Price ceiling/floor: not yet.)*","in_module":True},
  {"unit":"Micro: (vii) Main Market Forms and Equilibrium of a Firm","marks":12,"text":ch3["syllabus"]+" Equilibrium of a firm in perfect competition under short run (explanation and diagram, shut down point and break-even point) and long run (diagram not required).","in_module":True},
  {"unit":"Macro: Theory of Income and Employment","marks":8,"text":SY["inc"]+"\n\n*Not in this module yet.*"},
  {"unit":"Macro: Money and Banking","marks":8,"text":SY["mon"]+"\n\n*Not in this module yet.*"},
  {"unit":"Macro: Balance of Payments and Exchange Rate","marks":6,"text":SY["bop"]+"\n\n*Not in this module yet.*"},
  {"unit":"Macro: Public Finance","marks":6,"text":SY["pf"]+"\n\n*Not in this module yet.*"},
  {"unit":"Macro: National Income","marks":12,"text":"(i) Circular flow of Income. "+SY["ni"]+"\n\n*Not in this module yet.*"}],
 "paper":"Paper I Theory: 3 hours, 80 marks. Paper II Project Work: 20 marks.",
 "priorities":[
  {"topic":"Market forms: features, demand curves, distinguish-between (oligopoly, monopolistic, monopoly, monopsony, PC)","marks":"1–2 each, asked ~40 times in 2023–27","why":"Most-asked area in the real papers by far: 67 PYQs in unit (vii), most of them on market-form features, scenarios ('which market is this?') and Indian case studies. Oligopoly alone appears 17 times.","level":"high","chapter":"market-forms"},
  {"topic":"PC firm short-run equilibrium: supernormal profit, break-even, losses, shut-down point (with diagrams)","marks":"2–6","why":"Shut-down / break-even / normal profit questions appear in almost every paper (≈20 PYQs), often 'with the help of a diagram'.","level":"high","chapter":"pc-equilibrium"},
  {"topic":"Cost curves and relationships (TFC/TVC/TC, AFC/AVC/ATC/MC, why U-shaped)","marks":"1–6, numericals","why":"21 PYQs; MC, TVC, AFC and cost-curve shapes come up every year, often as numericals or 'explain with diagram'.","level":"high","chapter":"cost-revenue"},
  {"topic":"Law of Variable Proportions / returns to a factor vs returns to scale","marks":"2–6 diagram","why":"17 PYQs, including 4 diagram-based long answers and image-based 'is this returns to scale or to a factor?'.","level":"high","chapter":"laws-of-returns"},
  {"topic":"Producer's equilibrium: MR = MC (both conditions)","marks":"2–4","why":"Tested ~7 times, usually inside market-forms questions; easy if you know both conditions.","level":"med","chapter":"producers-equilibrium"},
  {"topic":"Revenue: AR/MR under PC vs imperfect competition","marks":"1–3","why":"AR–MR relationship and imperfect-competition revenue appear ~6 times.","level":"med","chapter":"cost-revenue"},
  {"topic":"Cost concepts: explicit, implicit, opportunity, accounting cost","marks":"1–2","why":"Short definition questions; quick marks.","level":"med","chapter":"cost-revenue"},
  {"topic":"Equilibrium price and shifts of demand/supply","marks":"2","why":"Part of unit (iv); diagram-based 2-markers.","level":"med","chapter":"pc-equilibrium"},
  {"topic":"Returns to scale (meaning), LR cost curves, LR equilibrium","marks":"1–2","why":"Syllabus says meaning/concept only; LR equilibrium asked ~3 times as theory.","level":"low"}],
 "study_plan":"""**Tonight's plan (≈ 4–5 hours)**

1. **Laws of Returns** (45 min): play the TPP/APP/MPP interactive, learn the stage table, draw the LVP diagram twice from memory.
2. **Cost and Revenue** (75 min): cost concepts table → drag the cost interactive until the MC–AC rules feel obvious → draw both cost diagrams → revenue PC vs imperfect.
3. **Producer's equilibrium** (30 min): both approaches, both conditions, why the first MR = MC point fails.
4. **Forms of market** (40 min): features lists + Indian examples, then the 'Guess the market' game until 12/12.
5. **PC equilibrium** (45 min): the 5 short-run cases, break-even vs shut-down, LR condition.
6. **Practice** (45 min): every MCQ, then the long answers: write them out, then compare.
7. **Mug-up sheet** (last 20 min, and again tomorrow morning).""",
 "chapters":[ch1,ch2,ch4,ch3,ch5]}
mod["about"]=mod["study_plan"]+"\n\n*"+mod["source_note"]+"*"; mod["exam"]=mod["paper"]+" Microeconomics is 40 marks; units (i)–(iii) Demand, Elasticity, Supply = 16; (iv) Market Mechanism + (v) Production + (vi) Cost and Revenue = 12; (vii) Market Forms and Equilibrium of a Firm = 12. This module covers (v), (vi), (vii) and the equilibrium-price part of (iv).\n"
import deep; deep.apply(mod,["deep1","deep2","deep3","deep4"])
import voice; voice.apply(mod)
import pyq_import; print("pyq",pyq_import.apply(mod))
import glossary; glossary.apply(mod); print("glossary",len(mod["glossary"]))
DROP={"econ-laws-of-returns-q15","econ-laws-of-returns-q16","econ-laws-of-returns-q17","econ-market-forms-q12","econ-market-forms-q13","econ-market-forms-q14","econ-market-forms-q26","econ-pc-equilibrium-q13","econ-pc-equilibrium-q14","econ-pc-equilibrium-q26","econ-cost-revenue-q42"}  # duplicates of real PYQs
for c in mod["chapters"]: c["questions"]=[q for q in c["questions"] if q["id"] not in DROP]
ROOT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..'))
out=os.path.join(ROOT,'econ','isc-xii-economics.zbmod.json')
s=json.dumps(mod,ensure_ascii=False,indent=1)
open(out,'w').write(s); open(os.path.join(ROOT,'modules','isc-xii-economics.zbmod.json'),'w').write(s)
nq=sum(len(c['questions']) for c in mod['chapters']);nm=sum(len(c['mug']) for c in mod['chapters'])
print(len(s)//1024,'KB',nq,'questions',nm,'mug cards')
