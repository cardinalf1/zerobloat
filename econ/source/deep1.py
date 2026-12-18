from helpers import *
ADD={}; NEWSUB={}; XQ={}; XMUG={}
# ---------------- Chapter 1: Laws of Returns ----------------
ADD["laws-of-returns","production-function"]=[
 md("""**Factors of production** and their rewards:

| Factor | Meaning | Reward |
|---|---|---|
| Land | All free gifts of nature (soil, water, minerals) | Rent |
| Labour | Human effort, physical or mental, for a reward | Wages |
| Capital | Man-made means of production (machines, tools, buildings) | Interest |
| Entrepreneur | Organises the other factors and bears risk | Profit |

**Features of a production function**
1. It is a **technical / engineering** relation between inputs and output (physical units, not money).
2. It is always defined for a **given state of technology**. Better technology = new production function.
3. It shows the **maximum** output from each input combination (efficient use assumed).
4. It is defined for a **given period of time** (short run or long run).

**Short run vs long run (time, not calendar):**
- **Short run** = a period in which output can be changed only by changing the **variable factors**; the **fixed factors** (plant, machinery, building) cannot be changed. Number of firms in an industry is also fixed.
- **Long run** = a period long enough for **all factors to become variable**; firms can change plant size, new firms can enter and old ones can leave.

Fixed vs variable factor:

| Fixed factor | Variable factor |
|---|---|
| Cannot be changed in the short run | Can be changed in the short run |
| Does not change with output | Changes with output |
| Exists even at zero output | Zero at zero output |
| e.g. land, building, heavy machinery, permanent staff | e.g. labour, raw material, fuel, power |
| Only in short run | In short run; in long run ALL factors are variable |"""),
]
ADD["laws-of-returns","tpp-app-mpp"]=[
 md("""**Why does MPP cut APP at APP's maximum point?** (very common "give reason")

APP is an average and MPP is the marginal (extra) value.
- As long as the extra worker adds **more** than the existing average (MPP > APP), the average is **pulled up**.
- Once the extra worker adds **less** than the average (MPP < APP), the average is **pulled down**.
- So APP must be at its highest exactly when MPP = APP. Therefore MPP passes through the maximum of APP, **from above**.

**Why can MPP be negative but APP cannot?**
MPP is the *change* in TPP. If too many workers reduce TPP, the change is negative. APP is TPP ÷ L; as long as some output is produced, TPP > 0 and so APP > 0.

**Geometry (helps with diagrams):**
- MPP at any point = **slope of the TPP curve** at that point.
- APP at any point = **slope of a line from the origin** to that point on TPP.
- At the point of inflexion on TPP, slope is steepest → MPP maximum.
- Where a ray from the origin is **tangent** to TPP, APP is maximum (and MPP = APP there).
- At the top of TPP, slope = 0 → MPP = 0."""),
 steps("Worked numerical: complete the product schedule",[
  "Given L = 1…6 and TPP = 20, 50, 90, 120, 140, 150. Find APP and MPP.",
  "APP = TPP ÷ L: 20, 25, 30, 30, 28, 25.",
  "MPP = TPPₙ − TPPₙ₋₁: 20, 30, 40, 30, 20, 10.",
  "MPP > APP up to L = 3, so APP rises (20 → 30). At L = 4, MPP = APP = 30: APP is at its max.",
  "After L = 4, MPP < APP, so APP falls. MPP is still positive, so TPP keeps rising, at a diminishing rate.",
  "Reverse type: if given APP, get TPP = APP × L first, then MPP. If given MPP, TPP = running total of MPP."]),
]
ADD["laws-of-returns","lvp"]=[
 steps("How to draw the LVP diagram in the exam (step by step)",[
  "Draw TWO panels, one above the other, sharing the same X-axis scale. X-axis (both): Units of variable factor (labour). Y-axis top: TPP. Y-axis bottom: APP and MPP.",
  "Top panel: draw TPP starting from the origin, convex at first (getting steeper), then mark point K (point of inflexion) where it starts getting flatter (concave).",
  "Continue TPP rising more slowly until it peaks at point M, then let it bend down.",
  "Bottom panel: draw MPP rising, peaking directly below K, then falling steeply.",
  "Draw APP as a flatter inverted-U. MPP must cross APP at APP's highest point (call it point N). Put a dashed vertical line from N up to the TPP curve.",
  "MPP must touch the X-axis directly below M (TPP max). Put a dashed vertical line there. Then extend MPP below the axis.",
  "Label the three regions Stage I (origin to N), Stage II (N to MPP = 0) and Stage III (beyond). Title: 'Law of Variable Proportions'."]),
 md("""**Point of inflexion** = the point on TPP where it changes from rising at an increasing rate to rising at a diminishing rate. It corresponds to **maximum MPP**. Stage I continues past it until APP is maximum.

**Why it's called "variable proportions":** as more labour is added to fixed land, the **ratio** (proportion) of labour to land keeps changing, so output responds differently at each stage.

**Real-life example (India):** a farmer with a fixed 1-acre plot keeps adding family workers. First, more hands help (sowing, weeding, irrigation get done properly). Then each extra person helps less. Eventually there are so many that they trample the crops and get in each other's way: this is close to **disguised unemployment** in Indian agriculture, where MPP of extra workers is zero.

**Is the law universal?** It applies in agriculture, industry and services, wherever some factor is fixed. In agriculture diminishing returns set in early (land is fixed by nature)."""),
]
ADD["laws-of-returns","rts"]=[
 md("""**Causes (for understanding):**
- **Increasing returns to scale** arise from **internal economies of scale**: specialisation and division of labour, use of better and bigger machines (technical economies), bulk buying of raw materials at discounts (marketing economies), cheaper loans (financial economies), better management.
- **Constant returns** arise when economies and diseconomies balance out.
- **Decreasing returns** arise from **internal diseconomies of scale**: management becomes difficult, coordination and supervision problems, delays in decisions, labour problems.

**Numerical feel:** inputs from (10L, 5K) to (20L, 10K) = 100% increase.
- Output 100 → 250 (150% rise): IRS
- Output 100 → 200 (100% rise): CRS
- Output 100 → 160 (60% rise): DRS"""),
]
XQ["laws-of-returns"]=[
 mcq("APP is maximum when:",["MPP is maximum","MPP = APP","MPP = 0","TPP is maximum"],1,"Classic. MPP cuts APP at APP's peak. Formal reason: marginal pulls average up when above it and down when below it.",["app-mpp"]),
 mcq("Which of these is a fixed factor in the short run?",["Raw material","Casual labour","Factory building","Electricity"],2,"Can't build a new factory overnight.",["production-function"]),
 mcq("Which statement is TRUE?",["APP can be negative","MPP can be negative","TPP falls when MPP is positive","APP and MPP never meet"],1,"MPP goes negative in Stage III. APP stays positive while output is positive.",["app-mpp"]),
 mcq("In Stage II of the Law of Variable Proportions:",["MPP rises","APP rises","Both APP and MPP fall but MPP stays positive","TPP falls"],2,"Diminishing returns: everything's falling but MPP's still above zero.",["lvp"]),
 mcq("If MPP of a worker is zero, the TPP curve is:",["Rising","At its maximum","Falling","At its point of inflexion"],1,"Zero addition → TPP has flattened at the top.",["tpp-mpp"]),
 mcq("Slope of a ray from the origin to a point on the TPP curve gives:",["MPP","APP","TPP","Returns to scale"],1,"TPP/L = APP. Slope of the TPP curve itself = MPP.",["geometry"]),
 mcq("Disguised unemployment in Indian agriculture means the MPP of extra workers is:",["Positive and high","Zero","Equal to APP","Rising"],1,"Remove them and output doesn't fall. MPP = 0.",["lvp","india"]),
 mcq("Increasing returns to scale are mainly due to:",["Fixed factors","Internal economies of scale","Diseconomies of scale","Law of Demand"],1,"Specialisation, bigger machines, bulk buying.",["rts"]),
 num("APP of 5 workers is 12 and APP of 6 workers is 11. Find the MPP of the 6th worker.",6,0,"TPP₅ = 12 × 5 = 60, TPP₆ = 11 × 6 = 66. MPP₆ = 66 − 60 = 6. Don't subtract the APPs, that's the trap.",2),
 num("MPP of the first four workers is 10, 14, 15, 13. Find TPP of 4 workers.",52,0,"TPP = ΣMPP = 10 + 14 + 15 + 13 = 52.",2),
 num("L = 1…6, TPP = 20, 50, 90, 120, 140, 150. At how many workers is APP maximum?",4,0,"APP = 20, 25, 30, 30, 28, 25. Max 30 at L = 3 and 4; MPP = APP = 30 at L = 4, so Stage I ends at L = 4.",2),
 short("Give reasons: (a) MPP curve cuts the APP curve at its maximum point. (b) A producer never operates in Stage III.","**(a)** When MPP > APP, each additional unit adds more than the average and pulls APP up; when MPP < APP it pulls APP down. So APP is highest exactly where MPP = APP, which means MPP passes through APP's maximum point.\n\n**(b)** In Stage III the MPP of the variable factor is negative, so TPP falls. By employing fewer units the producer could get more output at lower cost. No rational producer would pay for units that reduce output.",4),
 short("Distinguish between fixed factors and variable factors.","| Fixed factors | Variable factors |\n|---|---|\n| Cannot be changed in the short run | Can be changed in the short run |\n| Do not vary with output | Vary directly with output |\n| Remain even at zero output | Zero at zero output |\n| e.g. building, plant, machinery | e.g. labour, raw materials, fuel |",3),
 short("Explain the relationship between TPP and MPP.","- When **MPP rises**, TPP rises at an **increasing rate** (TPP convex, Stage I up to point of inflexion).\n- When **MPP falls but is positive**, TPP rises at a **diminishing rate**.\n- When **MPP = 0**, TPP is **maximum**.\n- When **MPP is negative**, TPP **falls**.\n- TPP = ΣMPP; MPP is the slope of TPP.",3),
 short("What is meant by returns to scale? Explain its three types.","**Returns to scale** = the change in output when **all factors** of production are increased **in the same proportion** (long run).\n\n1. **Increasing returns to scale:** output rises by a greater proportion than inputs (inputs +10% → output +15%). Due to internal economies of scale.\n2. **Constant returns to scale:** output rises in the same proportion (+10% → +10%).\n3. **Decreasing returns to scale:** output rises by a smaller proportion (+10% → +6%). Due to internal diseconomies of scale.",3),
 short("State any three assumptions of the Law of Variable Proportions.","1. The state of **technology remains constant**.\n2. Only **one factor is variable**, all others are fixed.\n3. All units of the variable factor are **homogeneous** (equally efficient).\n4. Factors can be combined in **varying proportions**.\n5. The law operates in the **short run**.",3),
]
XMUG["laws-of-returns"]=[
 ("Point of inflexion","Point on TPP where it changes from rising at an increasing rate to rising at a diminishing rate; MPP is maximum there."),
 ("Why MPP cuts APP at APP max","Marginal > average pulls the average up; marginal < average pulls it down; so average peaks where they are equal."),
 ("Slope meanings","Slope of TPP = MPP. Slope of ray from origin to TPP = APP."),
 ("Features of production function","Technical/physical relation; given technology; maximum output; given time period."),
 ("Factor rewards","Land → rent, Labour → wages, Capital → interest, Entrepreneur → profit."),
 ("Causes of IRS / DRS","IRS: internal economies (specialisation, technical, marketing, financial). DRS: internal diseconomies (management/coordination problems)."),
]
# ---------------- Chapter 2: Cost & Revenue ----------------
ADD["cost-revenue","cost-concepts"]=[
 md("""**Cost of production** = expenditure incurred by a producer on the factors and non-factor inputs used to produce a commodity.

**Money cost vs real cost**

| Money cost | Real cost |
|---|---|
| Expressed in money | Expressed in pains, efforts, sacrifices |
| Objective, measurable | Subjective, not measurable |
| Explicit + implicit costs | Concept given by Marshall |
| e.g. wages paid, rent paid | e.g. effort of a worker, abstinence of a saver |

**Private cost vs social cost**

| Private cost | Social cost |
|---|---|
| Borne by the individual producer | Borne by society as a whole |
| Includes only the firm's own costs | Private cost + external costs (negative externalities) |
| e.g. raw material, wages of a factory | e.g. above + pollution, health damage, traffic congestion caused |

**Economic cost** = explicit cost + implicit cost (including normal profit). Economists use this because they want to know the **true cost of all resources used**, whoever owns them.

**Opportunity cost** (meaning only): the value of the **next best alternative forgone** when a resource is put to one use. Also called **alternative cost** or **transfer earnings**. *E.g. a student who studies instead of working a part-time job at ₹5,000: the opportunity cost of studying is ₹5,000.* The idea exists because resources are **scarce** and have **alternative uses**.

**Worked example:** A shop earns TR = ₹10,00,000. Explicit costs (wages, stock, electricity) = ₹6,00,000. The owner uses his own premises (could earn ₹1,20,000 rent) and his own capital (could earn ₹80,000 interest), and could earn a salary of ₹1,50,000 elsewhere.
- Accounting profit = 10,00,000 − 6,00,000 = **₹4,00,000**
- Implicit costs = 1,20,000 + 80,000 + 1,50,000 = ₹3,50,000
- Economic profit = 4,00,000 − 3,50,000 = **₹50,000**"""),
]
ADD["cost-revenue","sr-costs"]=[
 md("""**Fixed cost vs variable cost (distinguish, 3–4 marks)**

| Fixed cost (TFC) | Variable cost (TVC) |
|---|---|
| Does not change with output | Changes directly with output |
| Incurred even at zero output | Zero at zero output |
| Paid on fixed factors | Paid on variable factors |
| Only in the short run | In both short and long run (in LR all costs are variable) |
| Also called supplementary / overhead / indirect cost | Also called prime / direct cost |
| TFC curve is horizontal | TVC curve rises from origin (inverse-S) |
| e.g. rent, insurance, interest, permanent salaries, licence fees | e.g. raw materials, casual wages, power, fuel, packaging |

**Why is the TVC curve inverse-S shaped?** Because of the Law of Variable Proportions. At first, increasing returns to the variable factor mean each extra unit of output needs less extra variable input, so TVC rises at a **decreasing** rate. Later, diminishing returns mean each extra unit needs more and more variable input, so TVC rises at an **increasing** rate.

**TC and MC:** MC is the **slope** of the TC (and TVC) curve. Where TC changes from concave to convex (point of inflexion), MC is at its **minimum**.

**Can TFC be zero?** Not in the short run (fixed factors must be paid for). In the long run there is no TFC at all.

**Diagram steps (total costs):** X-axis Output, Y-axis Cost. Draw TFC as a horizontal line from a point F on the Y-axis. Draw TVC from the origin, inverse-S. Draw TC starting at F, the same shape as TVC and exactly TFC above it everywhere. Label all three."""),
]
ADD["cost-revenue","per-unit"]=[
 md("""**Why is the AFC curve a rectangular hyperbola?** AFC × Q = TFC, which is constant. Every rectangle under the curve (AFC × Q) has the same area, which is the property of a rectangular hyperbola. AFC keeps falling as output rises but **never touches the X-axis** (TFC can never be spread to zero) and never touches the Y-axis (at zero output AFC is undefined).

**Why is AVC U-shaped?** Law of Variable Proportions: increasing returns to the variable factor at first → AVC falls; then diminishing returns → AVC rises.

**Why is ATC U-shaped?** ATC = AFC + AVC.
- At first, **both** AFC and AVC fall → ATC falls.
- Then AVC starts rising, but AFC is still falling faster → ATC **keeps falling**.
- Eventually the rise in AVC outweighs the fall in AFC → ATC **rises**.
- This is also why **min ATC is to the right of min AVC**.

**Why is MC U-shaped?** Law of Variable Proportions (MC = ΔTVC/ΔQ; it falls during increasing returns and rises during diminishing returns).

**Why do ATC and AVC get closer but never meet?** The gap = AFC, which falls continuously but never becomes zero.

**Diagram steps (per-unit costs):** X-axis Output, Y-axis Cost. Draw AFC as a falling curve getting close to the X-axis. Draw U-shaped AVC. Draw U-shaped ATC above AVC, with the gap narrowing, its minimum further right. Draw MC as a steeper U whose minimum is left of both, rising to cut AVC at its lowest point, then ATC at its lowest point. Mark those points. Label everything."""),
 steps("Worked numerical: complete the cost schedule",[
  "Given TFC = ₹40 and TVC for Q = 1…5 = 20, 36, 48, 64, 90. Find TC, AFC, AVC, ATC, MC.",
  "TC = TFC + TVC: 60, 76, 88, 104, 130.",
  "AFC = 40/Q: 40, 20, 13.33, 10, 8.",
  "AVC = TVC/Q: 20, 18, 16, 16, 18.",
  "ATC = TC/Q (or AFC + AVC): 60, 38, 29.33, 26, 26.",
  "MC = TCₙ − TCₙ₋₁: 20, 16, 12, 16, 26.",
  "Check: MC min (12) at Q = 3, AVC min (16) at Q = 3–4, ATC min (26) at Q = 4–5. MC < AC while AC falls. ✓"]),
]
ADD["cost-revenue","lr-costs"]=[
 md("""**Short-run vs long-run costs (distinguish)**

| Short-run costs | Long-run costs |
|---|---|
| Some factors fixed → both fixed and variable costs | All factors variable → all costs variable |
| SAC U-shaped due to Law of Variable Proportions | LAC U-shaped due to returns to scale |
| SAC is more sharply U-shaped | LAC is flatter (saucer-shaped) |
| One plant size | Firm can choose among plant sizes |

**Why is LAC flatter?** In the long run the firm can adjust its plant size to the output it wants, so costs rise more slowly. Economies of scale reduce LAC gradually; diseconomies raise it gradually.

**Envelope curve:** imagine SAC₁, SAC₂, SAC₃ for small, medium and large plants. For each output the firm picks the plant with the lowest SAC. Joining these lowest points gives a smooth LAC that **envelopes** (touches from below) all the SACs. Only at the minimum of LAC does it touch the minimum of an SAC (the **optimum plant**)."""),
]
ADD["cost-revenue","revenue"]=[
 md("""**Why is AR always equal to price?** AR = TR/Q = (P × Q)/Q = P. True in every market form.

**Why is AR = MR under perfect competition?** Price is constant, so every extra unit sold adds exactly P to TR. MR = P = AR.

**Why is MR < AR under imperfect competition?** To sell an extra unit, the firm must lower the price on **all** units, not just the last one. So the extra revenue (MR) = price of the extra unit − loss on previous units from the lower price. Hence MR is less than AR.

**Worked example:** sell 4 units at ₹10 (TR = 40) or 5 units at ₹9 (TR = 45). The 5th unit sells for ₹9 but the first 4 units lose ₹1 each (₹4). MR = 9 − 4 = ₹5 < AR (₹9).

**Diagram steps (imperfect competition):** two panels. Top: TR inverted U rising from origin, peak at Q*. Bottom: AR as a downward sloping straight line; MR starting from the same point on the Y-axis but twice as steep, crossing the X-axis directly below TR's peak. Label MR = 0 at Q*.

**Diagram steps (perfect competition):** top: TR a straight line from origin. Bottom: one horizontal line at price P labelled AR = MR = P (demand curve)."""),
 steps("Worked numerical: revenue schedule",[
  "Given P = 20, 18, 16, 14, 12 for Q = 1…5. Find TR and MR.",
  "TR = P × Q: 20, 36, 48, 56, 60.",
  "MR = TRₙ − TRₙ₋₁: 20, 16, 12, 8, 4.",
  "Price falls as Q rises → imperfect competition; MR < AR from the 2nd unit on, and MR falls twice as fast (by 4 vs 2).",
  "If MR were given instead: TR = running total of MR; AR = TR/Q."]),
]
XQ["cost-revenue"]=[
 mcq("ATC = 30 and AVC = 22 at 10 units. TFC is:",["₹8","₹80","₹220","₹300"],1,"AFC = 30 − 22 = 8. TFC = 8 × 10 = 80.",["numerical"]),
 mcq("Which is a variable cost?",["Rent of factory","Insurance premium","Cost of raw materials","Salary of the manager"],2,"Raw materials go up with output. The rest you pay anyway.",["sr-costs"]),
 mcq("Minimum point of ATC lies:",["To the left of minimum AVC","To the right of minimum AVC","At the same output as min AVC","On the AFC curve"],1,"AFC keeps falling after AVC bottoms out, so ATC keeps falling a bit longer.",["per-unit"]),
 mcq("The slope of the TC curve gives:",["ATC","AVC","MC","AFC"],2,"MC = ΔTC/ΔQ.",["sr-costs"]),
 mcq("Accounting profit is ₹5 lakh and implicit costs are ₹2 lakh. Economic profit is:",["₹7 lakh","₹3 lakh","₹5 lakh","₹2 lakh"],1,"Economic profit = accounting profit − implicit costs.",["cost-concepts"]),
 mcq("Real cost refers to:",["Money spent on inputs","Pains and sacrifices of factor owners","Cost in real (inflation-adjusted) terms","Opportunity cost"],1,"Marshall's concept. Not 'real' as in inflation-adjusted, don't get baited.",["cost-concepts","trap"]),
 mcq("Why does AFC never touch the X-axis?",["TFC rises with output","TFC can never be zero in the short run","AVC is positive","MC is positive"],1,"Spreading a positive TFC over more units never gets you to zero.",["afc"]),
 mcq("If MR is negative under imperfect competition, TR is:",["Rising","Maximum","Falling","Zero"],2,"Selling more actually loses revenue.",["revenue"]),
 mcq("Under imperfect competition MR < AR because:",["Costs rise","Price must be lowered on all units to sell an extra unit","Demand is perfectly elastic","TR is constant"],1,"The extra unit's price minus what you lose on earlier units.",["revenue"]),
 mcq("When AR is constant, MR is:",["Greater than AR","Less than AR","Equal to AR","Zero"],2,"Perfect competition vibes.",["revenue"]),
 num("TFC = ₹40, TVC for Q = 1…5 = 20, 36, 48, 64, 90. Find MC of the 5th unit (₹).",26,0,"TC₄ = 104, TC₅ = 130. MC = 26. (Or ΔTVC = 90 − 64 = 26: TFC doesn't matter.)",2),
 num("ATC of 4 units = ₹26 and ATC of 5 units = ₹26. Find MC of the 5th unit (₹).",26,0,"TC₄ = 104, TC₅ = 130. MC = 26. MC = ATC when ATC is constant (its minimum).",2),
 num("P = 20, 18, 16, 14, 12 for Q = 1…5. Find MR of the 4th unit (₹).",8,0,"TR₃ = 48, TR₄ = 56. MR = 8.",2),
 num("TR from selling 10 units at ₹15 each. What is AR (₹)?",15,0,"AR = TR/Q = 150/10 = 15 = price. Always.",1),
 num("A firm's accounting profit is ₹4,00,000. Owner's own building could earn ₹1,20,000 rent, own capital ₹80,000 interest, owner's alternative salary ₹1,50,000. Economic profit (₹)?",50000,0,"Implicit costs = 3,50,000. Economic profit = 4,00,000 − 3,50,000 = ₹50,000.",2),
 short("Distinguish between fixed cost and variable cost (four points).","| Fixed cost | Variable cost |\n|---|---|\n| Does not change with output | Changes with output |\n| Incurred even at zero output | Zero at zero output |\n| On fixed factors (rent, insurance, interest) | On variable factors (raw materials, wages, power) |\n| Exists only in the short run | Exists in short and long run |\n| TFC curve horizontal | TVC curve from origin, inverse-S |",4),
 short("Distinguish between private cost and social cost.","| Private cost | Social cost |\n|---|---|\n| Cost borne by the individual firm | Cost borne by society as a whole |\n| Includes only the firm's own expenses | Private cost + external costs |\n| e.g. wages, raw materials of a factory | e.g. above + pollution, health damage to residents |",3),
 short("Give reasons: (a) ATC curve is U-shaped. (b) The minimum point of ATC is to the right of the minimum point of AVC.","**(a)** ATC = AFC + AVC. Initially both AFC and AVC fall, so ATC falls. Later AVC rises (diminishing returns) but AFC is still falling, so ATC falls more slowly. Eventually the rise in AVC outweighs the fall in AFC and ATC rises. Hence U-shape.\n\n**(b)** After AVC reaches its minimum and starts rising, AFC continues to fall. For some output the fall in AFC exceeds the rise in AVC, so ATC continues to fall. ATC reaches its minimum only later, so its minimum lies to the right of AVC's minimum.",4),
 short("Why is the AFC curve a rectangular hyperbola?","AFC = TFC/Q, so AFC × Q = TFC, a constant. At every point on the curve the area of the rectangle formed (AFC × Q) is the same. A curve with this property is a rectangular hyperbola. AFC falls continuously as output rises but never touches either axis.",2),
 short("Explain the relationship between TC and MC.","- MC = ΔTC/ΔQ, the slope of the TC curve.\n- When TC rises at a **diminishing rate** (concave part), MC is **falling**.\n- At the **point of inflexion** of TC, MC is at its **minimum**.\n- When TC rises at an **increasing rate** (convex part), MC is **rising**.\n- TC = TFC + ΣMC. MC is not affected by TFC.",3),
 short("Explain the meaning of opportunity cost with an example. How is it different from accounting cost?","**Opportunity cost** = the value of the next best alternative forgone when a resource is used for one purpose. *E.g. a farmer grows wheat on land that could have produced rice worth ₹50,000: the opportunity cost of wheat is ₹50,000 of rice.*\n\n**Difference:** accounting cost includes only explicit (actual) payments recorded in the books; opportunity cost includes both explicit and implicit costs (the value of self-owned resources in their best alternative use) and is not recorded in the books.",4),
 long("Explain with a schedule and diagram the relationship between AC, AVC and MC.","""**Schedule** (TFC = ₹60):

| Q | TC | AVC | ATC | MC |
|---|---|---|---|---|
| 1 | 90 | 30 | 90 | 30 |
| 2 | 110 | 25 | 55 | 20 |
| 3 | 126 | 22 | 42 | 16 |
| 4 | 148 | 22 | 37 | 22 |
| 5 | 180 | 24 | 36 | 32 |
| 6 | 222 | 27 | 37 | 42 | (2)

**Relationships** (2):
1. When MC < AC (ATC or AVC), AC falls.
2. When MC = AC, AC is at its minimum (MC cuts AC at its lowest point from below).
3. When MC > AC, AC rises.
4. MC falls and rises faster than AC; MC reaches its minimum before AVC, and AVC before ATC.
5. MC may rise while AC is still falling (Q = 4).
6. The gap between ATC and AVC (= AFC) narrows as output rises.

**Diagram** (2): X-axis Output, Y-axis Cost. Draw U-shaped AVC and ATC (ATC above, gap narrowing). Draw steeper U-shaped MC cutting AVC at its minimum (point A) and ATC at its minimum (point B). B is to the right of A.""",6),
]
XMUG["cost-revenue"]=[
 ("Why AVC U-shaped","Law of Variable Proportions: increasing then diminishing returns."),
 ("Why ATC U-shaped","ATC = AFC + AVC: both fall at first; later rise in AVC outweighs fall in AFC."),
 ("Why min ATC right of min AVC","AFC keeps falling after AVC starts rising, so ATC keeps falling for a while."),
 ("Why TVC inverse-S","LVP: rises at a decreasing rate (increasing returns), then at an increasing rate (diminishing returns)."),
 ("Economic profit","TR − (explicit + implicit costs) = accounting profit − implicit costs."),
 ("Why MR < AR (imperfect)","Price must be cut on all units to sell one more."),
 ("AR = price always","AR = TR/Q = PQ/Q = P."),
 ("LAC vs SAC shape","Both U-shaped; LAC flatter (saucer) because plant size can adjust; SAC due to LVP, LAC due to returns to scale."),
 ("Fixed cost other names","Supplementary / overhead / indirect cost."),
 ("Variable cost other names","Prime / direct cost."),
]
