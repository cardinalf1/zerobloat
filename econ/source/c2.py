from helpers import *
ch2 = chapter("cost-revenue", "Cost and Revenue Analysis",
 syllabus="Cost and revenue: Basic concepts of cost; fixed cost, variable cost, total cost, marginal cost and average cost – their relationships; opportunity cost; short run and long run cost curves. Revenue: meaning; average revenue, marginal revenue and total revenue and their relationships under perfect competition and imperfect competition. Basic concepts – private cost, economic cost, social cost, money cost, real cost, explicit cost, implicit cost. Cost concepts – Fixed cost, variable cost, total cost, marginal cost, average cost with schedule and diagram; relationship between average cost, marginal cost, total cost (only concepts of long run and short run cost curves, derivations not required). Opportunity cost – meaning only. Difference between accounting cost and opportunity cost. Revenue – Average revenue, marginal revenue, total revenue – concepts and relationships under perfect competition and imperfect competition.",
 marks=12, priority="high", unit="(vi) Cost and Revenue · 12 marks shared by (iv) Market Mechanism, (v) Production, (vi) Cost and Revenue",
 submodules=[
 sub("cost-concepts","Basic cost concepts",[
  table(["Concept","Meaning","Example"],[
   ["**Money cost**","Total money spent by a firm to produce a commodity (explicit + implicit)","Wages, rent, interest, raw materials, normal profit"],
   ["**Real cost**","Pains, sacrifices and efforts of factor owners in supplying factor services (subjective, can't be measured in money)","Worker's effort, saver's sacrifice of present consumption"],
   ["**Explicit cost**","Actual money payments to **outsiders** for factors not owned by the firm","Wages to hired labour, rent for a hired shop, bills"],
   ["**Implicit cost**","Imputed (estimated) value of the firm's **own** factors used in production; no actual payment","Interest on own capital, rent of own building, owner's own salary"],
   ["**Private cost**","Cost borne by the individual firm itself","Firm's spending on inputs"],
   ["**Social cost**","Cost to society as a whole = private cost + external cost (harm to others)","A factory's cost plus the pollution it causes downstream"],
   ["**Economic cost**","Explicit + implicit costs (includes normal profit); based on opportunity cost","—"],
   ["**Opportunity cost**","Value of the **next best alternative forgone**","Using your own shop instead of renting it out: lost rent"]]),
  md("""**Accounting cost vs opportunity (economic) cost**

| Accounting cost | Opportunity cost |
|---|---|
| Only **explicit** costs (actual payments) | Explicit + **implicit** costs |
| Recorded in account books | Not recorded in books |
| Used by accountants to calculate accounting profit | Used by economists for decisions |
| Accounting profit = TR − explicit costs | Economic profit = TR − (explicit + implicit costs) |"""),
  callout("trap","Economic profit is always ≤ accounting profit, because economists also subtract implicit costs. Normal profit is part of cost for an economist."),
 ]),
 sub("sr-costs","Short-run costs: TFC, TVC, TC",[
  md("""**Fixed cost (TFC)** = costs that **do not change** with output; paid even at zero output. Also called supplementary / overhead costs. *E.g. rent of factory, salary of permanent staff, interest on loans, insurance, licence fee.*

**Variable cost (TVC)** = costs that **change directly** with output; zero at zero output. Also called prime / direct costs. *E.g. raw materials, wages of casual labour, electricity, fuel.*

**Total cost (TC)** = TFC + TVC

**Shapes of the curves**
- **TFC:** horizontal straight line parallel to the X-axis (constant at every output).
- **TVC:** starts from the **origin**; rises first at a decreasing rate, then at an increasing rate (inverse-S), because of the Law of Variable Proportions.
- **TC:** starts from the TFC level on the Y-axis (not origin); same shape as TVC and **parallel** to it, the vertical gap between them = TFC (constant)."""),
  interactive("Drag output and fixed cost: watch all 7 cost curves","cost",700),
 ]),
 sub("per-unit","Average and marginal costs",[
  md("""| Cost | Formula | Shape | Why |
|---|---|---|---|
| **AFC** | TFC ÷ Q | Rectangular hyperbola, falls continuously, never touches either axis | Same TFC spread over more units |
| **AVC** | TVC ÷ Q | U-shaped | Law of Variable Proportions |
| **ATC (AC)** | TC ÷ Q = AFC + AVC | U-shaped | AFC falls throughout; AVC falls then rises |
| **MC** | ΔTC ÷ ΔQ = ΔTVC ÷ ΔQ = TCₙ − TCₙ₋₁ | U-shaped, falls and rises faster | Law of Variable Proportions |

**Schedule** (TFC = ₹60):

| Q | TFC | TVC | TC | AFC | AVC | ATC | MC |
|---|---|---|---|---|---|---|---|
| 0 | 60 | 0 | 60 | — | — | — | — |
| 1 | 60 | 30 | 90 | 60 | 30 | 90 | 30 |
| 2 | 60 | 50 | 110 | 30 | 25 | 55 | 20 |
| 3 | 60 | 66 | 126 | 20 | 22 | 42 | 16 |
| 4 | 60 | 88 | 148 | 15 | 22 | 37 | 22 |
| 5 | 60 | 120 | 180 | 12 | 24 | 36 | 32 |
| 6 | 60 | 162 | 222 | 10 | 27 | 37 | 42 |

**Key relationships (6-mark material)**
1. **TC = TFC + TVC**; ATC = AFC + AVC.
2. **MC is independent of TFC.** MC = ΔTVC ÷ ΔQ, because TFC does not change.
3. **TC = TFC + ΣMC** and **TVC = ΣMC**.
4. **MC and AC (ATC or AVC):**
   - MC < AC → AC **falls**
   - MC = AC → AC is at its **minimum**
   - MC > AC → AC **rises**
5. MC cuts **AVC and ATC at their minimum points, from below**.
6. MC reaches its minimum **before** AVC; AVC reaches its minimum **before** ATC (min AVC is to the left of min ATC).
7. Gap between ATC and AVC = AFC; it **narrows** as output rises but they never meet (AFC never becomes zero).
8. MC can be rising while AC is still falling (when MC is below AC but rising)."""),
  interactive("MC drags AC: produce units one by one","mcac",360),
  interactive("Build your own cost schedule (type TC values)","schedule",420),
  callout("trap","'MC is rising, so AC must be rising' is WRONG. AC rises only when MC is ABOVE AC. Look at Q = 4 in the table: MC rose from 16 to 22, AVC stayed at 22 and ATC still fell."),
 ]),
 sub("lr-costs","Short-run vs long-run cost curves (concept only)",[
  md("""**Short run:** some factors fixed, so costs split into fixed and variable. SAC is U-shaped due to the **Law of Variable Proportions**.

**Long run:** all factors variable, so **all costs are variable**; there is no fixed cost.

- **LAC** (long-run average cost) is also U-shaped but **flatter** than SAC. Its shape comes from **returns to scale**: falls with economies of scale (IRS), flat at CRS, rises with diseconomies (DRS).
- LAC is the **envelope curve**: it wraps around (is tangent to) a family of SAC curves, one per plant size. The firm picks the plant with lowest cost for each output.
- **LMC** cuts LAC at LAC's minimum, from below.

*Derivations not required.*"""),
 ]),
 sub("revenue","Revenue: TR, AR, MR",[
  md("""**Revenue** = money a firm receives from selling its output.

| | Meaning | Formula |
|---|---|---|
| **TR** | Total sale receipts | TR = P × Q = ΣMR |
| **AR** | Revenue per unit sold; AR = price, always | AR = TR ÷ Q = P |
| **MR** | Addition to TR from one more unit sold | MR = ΔTR ÷ ΔQ = TRₙ − TRₙ₋₁ |

**AR curve = demand curve** of the firm (both show price at each quantity)."""),
  interactive("Switch market type: watch TR, AR and MR","revenue",640),
  table(["","Perfect competition","Imperfect competition (monopoly / monopolistic)"],[
   ["Price","Given (price-taker)","Firm lowers price to sell more (price-maker)"],
   ["AR and MR","AR = MR = P, same horizontal line","Both slope downwards; MR < AR; MR below AR"],
   ["Elasticity of firm's demand","Perfectly elastic","Elastic but less than perfectly"],
   ["TR curve","Straight line from origin, rising at constant rate","Rises at a diminishing rate, max when MR = 0, then falls (inverted U)"],
   ["MR can be","Only positive, = P","Positive, zero or negative"]]),
  md("""**Relationship between AR and MR (imperfect competition)**
- When AR falls, MR < AR (MR falls faster).
- For a straight-line AR, MR falls at **twice** the rate of AR (MR bisects the gap between AR and the Y-axis).
- MR can become negative; AR (price) cannot.

**Relationship between TR and MR**
- MR positive → TR rises
- MR = 0 → TR maximum
- MR negative → TR falls"""),
  callout("exam","Revenue schedule numericals are common: given P and Q, fill TR = P×Q, AR = TR/Q, MR = TRₙ − TRₙ₋₁. If P is the same in every row → perfect competition. If P falls as Q rises → imperfect competition."),
 ]),
 ],
 mug=[
  ("Explicit cost","Actual money payments made to outsiders for hired factors (wages, rent, raw material)."),
  ("Implicit cost","Imputed value of the firm's own factors used (interest on own capital, rent of own building, owner's salary)."),
  ("Money cost","Total money expenditure on producing a commodity = explicit + implicit."),
  ("Real cost","Pains, sacrifices and efforts of factor owners in supplying factor services."),
  ("Social cost","Private cost + external cost borne by society (e.g. pollution)."),
  ("Private cost","Cost incurred by the individual firm itself."),
  ("Opportunity cost","Value of the next best alternative forgone."),
  ("Accounting vs opportunity cost","Accounting = explicit only, recorded in books. Opportunity/economic = explicit + implicit, not recorded."),
  ("TFC examples","Rent, permanent staff salary, interest on loans, insurance, licence fee."),
  ("TVC examples","Raw materials, casual wages, power, fuel, transport."),
  ("TC","TC = TFC + TVC = TFC + ΣMC"),
  ("AFC shape","Rectangular hyperbola: falls throughout, never touches the axes."),
  ("Why AVC, ATC, MC are U-shaped (SR)","Law of Variable Proportions."),
  ("Why LAC is U-shaped","Returns to scale (economies then diseconomies of scale)."),
  ("MC–AC rule","MC < AC → AC falls; MC = AC → AC min; MC > AC → AC rises."),
  ("MC cuts AVC and ATC","At their minimum points, from below."),
  ("Order of minimum points","MC min first, then AVC min, then ATC min."),
  ("MC formula","MC = ΔTC/ΔQ = ΔTVC/ΔQ = TCₙ − TCₙ₋₁ (independent of TFC)."),
  ("TC vs TVC curves","Parallel; vertical gap = TFC. TVC starts at origin, TC at TFC."),
  ("LAC envelope curve","LAC is tangent to a series of SAC curves; flatter U."),
  ("AR","AR = TR/Q = Price. AR curve = demand curve."),
  ("MR","MR = ΔTR/ΔQ = TRₙ − TRₙ₋₁"),
  ("AR, MR under perfect competition","AR = MR = P, horizontal line; TR straight line from origin."),
  ("AR, MR under imperfect competition","Both slope down, MR < AR; for straight-line AR, MR is twice as steep."),
  ("TR is maximum when","MR = 0"),
 ],
 questions=[
  mcq("Interest on the owner's own capital invested in the business is a/an:",["Explicit cost","Implicit cost","Social cost","Variable cost"],1,"No payment to an outsider is made; it's the imputed value of a self-owned factor.",["cost-concepts"]),
  mcq("The AFC curve is a:",["U-shaped curve","Horizontal straight line","Rectangular hyperbola","Vertical straight line"],2,"AFC × Q = TFC (constant) at every point, which is the property of a rectangular hyperbola.",["afc"]),
  mcq("Which cost curve starts from the origin?",["TC","TFC","TVC","AFC"],2,"At zero output there's no variable cost. TC starts at the TFC level.",["sr-costs"]),
  mcq("If TFC doubles, which curve is NOT affected?",["ATC","AFC","TC","MC"],3,"MC = ΔTVC/ΔQ, independent of fixed cost. Try it in the cost interactive.",["mc","trap"]),
  mcq("When MC is below ATC:",["ATC is rising","ATC is falling","ATC is minimum","MC must be falling"],1,"MC < AC pulls the average down. MC itself may be rising or falling.",["mc-ac","trap"]),
  mcq("MC curve cuts the ATC curve:",["At its maximum point from above","At its minimum point from below","At any point","Never"],1,"Standard relationship.",["mc-ac"]),
  mcq("Which reaches its minimum first as output rises?",["ATC","AVC","MC","AFC"],2,"MC min → AVC min → ATC min. AFC has no minimum (falls throughout).",["mc-ac"]),
  mcq("The vertical gap between ATC and AVC represents:",["MC","TFC","AFC","TVC"],2,"ATC − AVC = AFC.",["per-unit"]),
  mcq("Cost of pollution borne by people living near a factory is part of:",["Private cost","Social cost but not private cost","Explicit cost","Implicit cost"],1,"Social cost = private + external cost. Pollution damage is external.",["cost-concepts"]),
  mcq("The U-shape of the long-run average cost curve is due to:",["Law of Variable Proportions","Returns to scale","Law of Demand","Fixed costs"],1,"Long run: all factors vary, so it's returns to scale (economies → diseconomies). SAC's U-shape is due to LVP.",["lr-costs","trap"]),
  mcq("Under perfect competition, the MR curve of a firm is:",["Downward sloping","Horizontal and equal to AR","Below AR","Vertical"],1,"Price-taker: each extra unit adds exactly P.",["revenue"]),
  mcq("When TR is maximum, MR is:",["Maximum","Equal to AR","Zero","Negative"],2,"TR stops rising when the last unit adds nothing.",["revenue"]),
  mcq("Under imperfect competition, with a straight-line AR curve, MR:",["Equals AR","Is parallel to AR","Falls twice as fast as AR","Is horizontal"],2,"MR has double the slope of a linear AR.",["revenue"]),
  mcq("AR curve is also the firm's:",["Supply curve","Demand curve","MC curve","TR curve"],1,"AR = price at each quantity, which is exactly what the demand curve shows.",["revenue"]),
  mcq("A shopkeeper uses his own shop which could have been rented out for ₹20,000 a month. The ₹20,000 is:",["Explicit cost","Opportunity (implicit) cost","Fixed explicit cost","Social cost"],1,"The next best alternative forgone (renting it out), unpaid, so implicit/opportunity cost.",["cost-concepts"]),
  num("TFC = ₹100, TVC of 5 units = ₹150. Find ATC of 5 units (₹).",50,0,"TC = 100 + 150 = 250. ATC = 250/5 = ₹50.",2),
  num("TC of 4 units = ₹148 and of 5 units = ₹180. Find MC of the 5th unit (₹).",32,0,"MC₅ = 180 − 148 = ₹32.",2),
  num("A firm sells 6 units at ₹12 each and 7 units at ₹11 each. Find MR of the 7th unit (₹).",5,0,"TR₆ = 72, TR₇ = 77. MR = 77 − 72 = ₹5. (Price fell, so imperfect competition: MR < AR.)",2),
  num("AFC of 4 units is ₹25. What is AFC of 10 units (₹)?",10,0,"TFC = 25 × 4 = 100. AFC₁₀ = 100/10 = ₹10.",2),
  short("Distinguish between explicit cost and implicit cost with examples.","**Explicit cost** = actual money payments made by a firm to outsiders for factors it hires or buys. Recorded in the books. *E.g. wages to hired workers, rent on a hired factory, payment for raw material.*\n\n**Implicit cost** = imputed value of the firm's own factors used in production. No actual payment is made and it is not recorded in the books. *E.g. interest on owner's own capital, rent of own building, salary the owner could earn elsewhere.*\n\nExplicit + implicit = total (economic) cost.",3),
  short("Explain the relationship between MC and AC with a diagram.","- When **MC < AC**, AC falls (the marginal unit pulls the average down).\n- When **MC = AC**, AC is at its minimum (MC cuts AC at its lowest point).\n- When **MC > AC**, AC rises.\n- MC cuts AC from below at AC's minimum. MC can be rising while AC is falling, as long as MC < AC.\n\n**Diagram:** U-shaped AC and a steeper U-shaped MC; MC falls first, reaches its minimum to the left of AC's minimum, then rises and passes through AC's lowest point (label it E). Axes: X = Output, Y = Cost.",4),
  short("Why is the TC curve parallel to the TVC curve? Why does TVC start from the origin?","TC = TFC + TVC. TFC is the same at every output, so the vertical gap between TC and TVC is a constant (= TFC): the curves are parallel.\n\nTVC starts from the origin because at zero output no variable inputs are used, so TVC = 0. TC starts from the TFC point on the Y-axis since fixed costs are incurred even at zero output.",3),
  long("Explain the relationship between TR, AR and MR under perfect competition and under imperfect competition, with schedules and diagrams.","""**Perfect competition** (P = ₹10)

| Q | TR | AR | MR |
|---|---|---|---|
| 1 | 10 | 10 | 10 |
| 2 | 20 | 10 | 10 |
| 3 | 30 | 10 | 10 |

- Firm is a price-taker, so AR = MR = P, a single horizontal line.
- TR is a straight line from the origin rising at a constant rate (slope = P). (3)

**Imperfect competition**

| Q | P = AR | TR | MR |
|---|---|---|---|
| 1 | 10 | 10 | 10 |
| 2 | 9 | 18 | 8 |
| 3 | 8 | 24 | 6 |
| 4 | 7 | 28 | 4 |
| 5 | 6 | 30 | 2 |
| 6 | 5 | 30 | 0 |
| 7 | 4 | 28 | −2 |

- To sell more, price must fall, so AR slopes down and MR < AR (MR falls faster).
- TR rises while MR > 0, is maximum when MR = 0 (Q = 6), and falls when MR < 0.
- Diagram: inverted-U TR above; downward AR with steeper MR below, MR crossing the X-axis directly under TR's peak. (3)""",6),
 ])
