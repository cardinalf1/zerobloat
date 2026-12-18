from helpers import *
ch4 = chapter("producers-equilibrium","Producer's Equilibrium",
 syllabus="Producer's equilibrium (Profit maximization goal) – meaning; conditions: (a) TR and TC approach along with diagram (b) MR and MC approach along with diagram.",
 marks=None, priority="high", unit="(vi) Cost and Revenue · part of the 12 marks for (iv)+(v)+(vi)",
 submodules=[
 sub("meaning","Meaning",[
  md("""**Producer's equilibrium** = the situation in which a producer (firm) produces that level of output at which its **profit is maximum** (or loss minimum), and so has **no incentive to change** its output.

Goal assumed: **profit maximisation**. Profit = TR − TC.

There are two approaches:
- **(a) TR–TC approach**
- **(b) MR–MC approach**"""),
 ]),
 sub("trtc","(a) TR–TC approach",[
  md("""**Condition:** the firm is in equilibrium at the output where **TR − TC is maximum** (the positive difference between TR and TC is greatest).

**Schedule** (perfect competition, P = ₹10):

| Q | TR | TC | Profit (TR − TC) |
|---|---|---|---|
| 0 | 0 | 10 | −10 |
| 1 | 10 | 18 | −8 |
| 2 | 20 | 24 | −4 |
| 3 | 30 | 28 | 2 |
| 4 | 40 | 34 | 6 |
| 5 | 50 | 42 | 8 |
| **6** | **60** | **52** | **8** ← equilibrium |
| 7 | 70 | 64 | 6 |

Profit is maximum (₹8) at 5 and 6 units. Equilibrium is at **6 units**, where MR = MC (see approach b). At Q = 5 the 6th unit adds ₹10 to TR and ₹10 to TC, so the producer still produces it.

**Diagram (perfect competition):** TR is a straight line from the origin; TC is an inverse-S curve starting from the TFC level. Profit is the vertical gap where TR is above TC. It is **greatest where a tangent to TC is parallel to TR**. Draw a profit curve below: it peaks at the same output. Points where TR = TC are **break-even points**.

**Under imperfect competition:** TR is an inverted-U; same rule: maximum vertical gap TR − TC."""),
  callout("trap","Do not pick the output where TR is maximum or where TC is minimum. Equilibrium is where the GAP (TR − TC) is maximum."),
 ]),
 sub("mrmc","(b) MR–MC approach",[
  md("""**Two conditions:**
1. **MR = MC** (necessary condition). If MR > MC, an extra unit adds more to revenue than to cost, so profit rises by producing more. If MR < MC, producing less raises profit. So profit is maximum only where MR = MC.
2. **MC must cut MR from below**, i.e. MC must be **rising** at the point of equilibrium (MC > MR after that output). This is the sufficient condition.

| Q | MR | MC | Decision |
|---|---|---|---|
| 1 | 10 | 8 | MR > MC: expand |
| 2 | 10 | 6 | expand |
| 3 | 10 | 4 | expand |
| 4 | 10 | 6 | expand |
| 5 | 10 | 8 | expand |
| **6** | **10** | **10** | **MR = MC, MC rising → equilibrium** |
| 7 | 10 | 12 | MR < MC: contract |

**Diagram (perfect competition):** horizontal line AR = MR = P; U-shaped MC cuts it twice. At the first point (MC falling), only condition 1 holds: not equilibrium, since producing more still adds profit. At the second point (MC rising) both conditions hold: **equilibrium output OQ**.

**Under imperfect competition:** downward-sloping MR and AR; equilibrium where rising MC cuts MR from below. Price is read off the AR curve above that output."""),
  interactive("Find the profit-maximising output both ways","prodeq",660),
  steps("How to answer a 6-mark producer's equilibrium question",[
   "Define producer's equilibrium (profit maximisation, no incentive to change output).",
   "TR–TC approach: state condition (max positive gap), give schedule, draw TR line + inverse-S TC + profit curve.",
   "MR–MC approach: state both conditions (MR = MC and MC cutting MR from below / MC rising).",
   "Explain why the first intersection (MC falling) is not equilibrium.",
   "Draw MR = AR horizontal (or downward for imperfect) and U-shaped MC; mark both points, label equilibrium E and output OQ."]),
 ]),
 ],
 mug=[
  ("Producer's equilibrium","Output level at which a producer's profit is maximum (loss minimum), so there is no incentive to change output."),
  ("TR–TC condition","TR − TC (positive) is maximum. Tangent to TC is parallel to TR there."),
  ("MR–MC conditions","1 MR = MC   2 MC cuts MR from below (MC rising / MC > MR beyond equilibrium)."),
  ("If MR > MC","Produce more: each extra unit adds to profit."),
  ("If MR < MC","Produce less: the last unit reduces profit."),
  ("Why not the first MR = MC point?","There MC is falling; beyond it MR > MC, so producing more still raises profit. Condition 2 fails."),
  ("Break-even point (TR–TC diagram)","Where TR = TC: zero (normal) profit."),
 ],
 questions=[
  mcq("A producer is in equilibrium when:",["TR is maximum","TC is minimum","TR − TC is maximum","AR = AC"],2,"Profit maximisation means the gap, not either curve alone.",["trtc","trap"]),
  mcq("The second (sufficient) condition of producer's equilibrium is:",["MR = MC","MC is falling","MC cuts MR from below","MR is rising"],2,"MC must be rising at equilibrium.",["mrmc"]),
  mcq("If at the current output MR = ₹12 and MC = ₹9, the firm should:",["Reduce output","Increase output","Keep output the same","Shut down"],1,"The next unit adds ₹12 to revenue and ₹9 to cost: profit up ₹3.",["mrmc"]),
  mcq("At the first point where MC = MR, MC is falling. At this point profit is:",["Maximum","Minimum (or loss maximum)","Zero","Equal to TFC"],1,"Past this point MR > MC, so profit rises with output; this is the profit minimum (loss maximum) point.",["mrmc","trap"]),
  mcq("In the TR–TC approach under perfect competition, the TR curve is:",["Inverted U","A straight line from the origin","Horizontal","Inverse S-shaped"],1,"TR = P × Q with constant P.",["trtc"]),
  mcq("At the profit-maximising output, the slope of the TC curve equals:",["Zero","Slope of TR","AR","AFC"],1,"Slope of TC = MC, slope of TR = MR, and MR = MC.",["trtc"]),
  mcq("Under imperfect competition, equilibrium price is read off:",["MR curve","MC curve","AR curve","AVC curve"],2,"AR = price; go up from equilibrium output to AR.",["mrmc"]),
  num("P = ₹10. TC for Q = 4, 5, 6, 7 is ₹34, ₹42, ₹52, ₹64. What output maximises profit (by MR = MC)?",6,0,"MC = 8, 10, 12 for Q = 5, 6, 7. MR = MC = 10 at Q = 6, and MC is rising. Profit = 60 − 52 = ₹8.",2),
  long("Explain producer's equilibrium using the MR–MC approach with the help of a schedule and diagram. Why is MR = MC not sufficient?","""**Meaning.** A producer is in equilibrium when it produces the output that maximises profit, with no incentive to change output. (1)

**Conditions.** (i) MR = MC; (ii) MC cuts MR from below (MC rising at that output). (1)

**Schedule** (P = MR = ₹10):

| Q | MR | MC |
|---|---|---|
| 1 | 10 | 8 |
| 2 | 10 | 6 |
| 3 | 10 | 4 |
| 4 | 10 | 6 |
| 5 | 10 | 8 |
| 6 | 10 | 10 |
| 7 | 10 | 12 |

Equilibrium at Q = 6: MR = MC = ₹10 and MC is rising. (2)

**Diagram.** Horizontal MR = AR line at ₹10; U-shaped MC. Mark point A where falling MC meets MR (if any), and E where rising MC cuts MR. Drop a perpendicular from E: equilibrium output OQ. (1)

**Why MR = MC alone is not enough.** At A, MC is falling: after A, MR > MC, so producing more adds to profit. A is a point of minimum profit/maximum loss. Profit is maximised only where MC cuts MR from below. (1)""",6),
 ])
