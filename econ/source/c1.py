from helpers import *
ch1 = chapter("laws-of-returns", "Laws of Returns",
 syllabus="Concept of production and production function: (short run and long run production function), returns to a factor, returns to scale (meaning only) total, average and marginal physical products; Law of Variable Proportions and its three stages. A production function (concept only). Law of Variable Proportions: statement, assumptions, schedule (for the purpose of understanding and not for testing), diagram and explanation to the three stages.",
 marks=12, priority="high", unit="(v) Concepts of Production · 12 marks shared by (iv) Market Mechanism, (v) Production, (vi) Cost and Revenue",
 submodules=[
 sub("production-function","Production function",[
  md("""**Production** = converting inputs (land, labour, capital, entrepreneurship) into output.

**Production function** = the *technical* relationship between physical inputs and physical output, for a given state of technology.

> Qx = f(L, K)  → output of x depends on labour (L) and capital (K)

It tells you the **maximum output** that can be produced from a given combination of inputs. It is a physical relation, not a money one."""),
  table(["","Short-run production function","Long-run production function"],[
   ["Time","Period too short to change all inputs","Period long enough to change ALL inputs"],
   ["Factors","Some fixed (land, machines), some variable (labour, raw material)","All factors variable"],
   ["Output changes by","Changing only the variable factor","Changing the scale (all factors together)"],
   ["Law that applies","**Returns to a factor** (Law of Variable Proportions)","**Returns to scale**"]]),
  callout("exam","Fixed factor = cannot be changed in the short run (plant, building, land). Variable factor = can be changed (labour, raw material, power)."),
 ]),
 sub("tpp-app-mpp","TPP, APP and MPP",[
  md("""| Concept | Meaning | Formula |
|---|---|---|
| **TPP** (Total Physical Product) | Total output from all units of the variable factor | TPP = ΣMPP |
| **APP** (Average Physical Product) | Output per unit of the variable factor | APP = TPP ÷ L |
| **MPP** (Marginal Physical Product) | Change in TPP from one more unit of the variable factor | MPP = ΔTPP ÷ ΔL  (or TPPₙ − TPPₙ₋₁) |

**Relationships you must state:**

**TPP and MPP**
- MPP rising → TPP rises at an **increasing** rate
- MPP falling but positive → TPP rises at a **diminishing** rate
- MPP = 0 → TPP is **maximum**
- MPP negative → TPP **falls**

**APP and MPP**
- MPP > APP → APP **rises**
- MPP = APP → APP is **maximum** (MPP cuts APP at its highest point)
- MPP < APP → APP **falls**
- MPP can be zero or negative; APP is always positive (as long as TPP > 0)
- Both APP and MPP first rise then fall (inverted U), but MPP rises and falls **faster**"""),
  callout("trap","MPP = 0 does NOT mean APP = 0. At L = 9 below, MPP = 0 but APP = 8."),
 ]),
 sub("lvp","Law of Variable Proportions",[
  md("""**Statement:** When more and more units of a variable factor are combined with a fixed factor, the marginal physical product of the variable factor may initially rise, but eventually falls, and may become negative.

Also called **returns to a factor** (short run).

**Assumptions** (learn these):
1. State of **technology is constant**.
2. At least one factor is **fixed**, only one factor varies.
3. All units of the variable factor are **homogeneous** (equally efficient).
4. Factors can be combined in **varying proportions**.
5. It applies in the **short run**."""),
  interactive("Play with it: add workers to a fixed plot of land","lvp",640),
  table(["Stage","TPP","MPP","APP","Ends at","Name"],[
   ["I","Rises (first at increasing rate, then diminishing rate)","Rises, reaches max, then falls; MPP > APP","Rises to maximum","APP max (APP = MPP)","Increasing returns to a factor"],
   ["II","Rises at a diminishing rate, reaches max","Falls, stays positive, reaches 0; MPP < APP","Falls","MPP = 0 (TPP max)","Diminishing returns to a factor"],
   ["III","Falls","Negative","Falls (still positive)","—","Negative returns to a factor"]]),
  md("""**Reasons for each stage**

**Stage I (Increasing returns):**
- Fixed factor is **under-utilised** at first: extra labour makes fuller use of it.
- **Division of labour** and specialisation raise efficiency.
- Indivisibility of the fixed factor (a tractor works best with enough workers).

**Stage II (Diminishing returns):**
- Fixed factor becomes **scarce** relative to variable factor: each worker has less of it.
- Optimum combination of factors has been crossed.
- Imperfect substitutability of factors.

**Stage III (Negative returns):**
- **Too many workers**: overcrowding, they get in each other's way.
- Fixed factor gets over-utilised, efficiency falls.

**Which stage does a rational producer choose? Stage II.**
- Not Stage I: the fixed factor is under-used and MPP is still rising, so adding labour raises output more than proportionately. A producer would always push on.
- Not Stage III: MPP is negative. Removing workers would *raise* output.
- So operation happens in Stage II, where both APP and MPP of the variable factor are positive but falling."""),
  callout("exam","Diagram (6-mark favourite): Upper panel TPP with points of inflexion (K) and maximum (M); lower panel APP and MPP, MPP cutting APP at APP's max, MPP touching the X-axis right below TPP max. Draw vertical dashed lines to mark Stages I | II | III. Label axes: X = Units of variable factor (labour), Y = TPP / APP, MPP."),
 ]),
 sub("rts","Returns to scale (meaning only)",[
  md("""**Returns to scale** = how output changes when **all factors are increased in the same proportion** (long run). The scale of production itself changes.

1. **Increasing returns to scale:** % increase in output **>** % increase in inputs (inputs doubled → output more than doubled). Due to internal economies of scale.
2. **Constant returns to scale:** % increase in output **=** % increase in inputs.
3. **Decreasing (diminishing) returns to scale:** % increase in output **<** % increase in inputs. Due to internal diseconomies."""),
  interactive("Scale up all inputs","rts",420),
  table(["Basis","Returns to a factor","Returns to scale"],[
   ["Period","Short run","Long run"],
   ["Factors","One factor varies, others fixed","All factors vary in the same proportion"],
   ["Factor ratio","Changes (proportion varies)","Remains the same"],
   ["Scale of production","Unchanged","Changes"],
   ["Stages / types","Increasing, diminishing, negative returns","Increasing, constant, decreasing returns"]]),
 ]),
 ],
 mug=[
  ("Production function","Technical relationship between physical inputs and physical output, at a given technology. Qx = f(L, K)."),
  ("Short run vs long run","Short run: some factors fixed, output changed by varying only the variable factor. Long run: all factors variable."),
  ("APP formula","APP = TPP ÷ units of variable factor"),
  ("MPP formula","MPP = ΔTPP ÷ ΔL = TPPₙ − TPPₙ₋₁"),
  ("TPP from MPP","TPP = sum of MPPs"),
  ("When is TPP maximum?","When MPP = 0"),
  ("When is APP maximum?","When MPP = APP (MPP cuts APP from above at APP's highest point)"),
  ("MPP > APP means","APP is rising"),
  ("Law of Variable Proportions: statement","When more and more units of a variable factor are applied to a fixed factor, MPP may rise at first but eventually falls and may become negative."),
  ("LVP: 5 assumptions","1 Technology constant 2 One factor variable, others fixed 3 Variable factor units homogeneous 4 Factors can be combined in varying proportions 5 Short run"),
  ("Stage I","Increasing returns to a factor: MPP > APP, APP rising; ends where APP is max (APP = MPP). Reasons: under-utilised fixed factor, division of labour, indivisibility."),
  ("Stage II","Diminishing returns: APP and MPP fall, MPP positive; TPP rises at diminishing rate; ends where MPP = 0 / TPP max. Reason: fixed factor becomes scarce."),
  ("Stage III","Negative returns: MPP negative, TPP falls. Reason: overcrowding, too many variable units."),
  ("Rational stage","Stage II"),
  ("Returns to scale","Change in output when ALL inputs are changed in the same proportion (long run). Increasing / constant / decreasing."),
  ("Increasing RTS","% rise in output > % rise in inputs"),
 ],
 questions=[
  mcq("If TPP is maximum, MPP is:",["Maximum","Equal to APP","Zero","Negative"],2,"MPP = 0 at the point where TPP stops rising and is at its peak.",["tpp-mpp"]),
  mcq("APP is rising when:",["MPP < APP","MPP > APP","MPP = APP","MPP = 0"],1,"If the marginal unit adds more than the average, it pulls the average up.",["app-mpp"]),
  mcq("Stage I of the Law of Variable Proportions ends where:",["TPP is maximum","MPP is maximum","APP is maximum","MPP is zero"],2,"Stage I ends at APP max, where MPP = APP. MPP max is the point of inflexion on TPP, which lies *inside* Stage I.",["lvp","trap"]),
  mcq("A rational producer operates in:",["Stage I","Stage II","Stage III","Any stage"],1,"Stage I: fixed factor under-used; Stage III: MPP negative. Only Stage II makes sense.",["lvp"]),
  mcq("The Law of Variable Proportions applies to:",["Long run only","Short run","Both, equally","Neither"],1,"At least one factor must be fixed, which only happens in the short run.",["lvp"]),
  mcq("Which is NOT an assumption of the Law of Variable Proportions?",["Technology is constant","All factors are varied in the same proportion","Units of the variable factor are homogeneous","At least one factor is fixed"],1,"Varying all factors in the same proportion is returns to SCALE, not the LVP.",["lvp","assumptions"]),
  mcq("When MPP is falling but positive, TPP:",["Falls","Rises at an increasing rate","Rises at a diminishing rate","Is constant"],2,"TPP still rises (MPP > 0) but by smaller amounts each time.",["tpp-mpp"]),
  mcq("Negative returns to a factor occur when:",["APP is negative","MPP is negative","TPP is zero","MPP = APP"],1,"Stage III: MPP < 0, so TPP falls. APP stays positive.",["lvp"]),
  mcq("Doubling all inputs leads to output rising by 150%. This is:",["Constant returns to scale","Increasing returns to scale","Decreasing returns to scale","Diminishing returns to a factor"],1,"Inputs +100%, output +150%: output rises by a larger proportion → IRS.",["rts"]),
  mcq("TPP of 4 workers is 52 and of 5 workers is 60. MPP of the 5th worker is:",["12","8","60","10.4"],1,"MPP = 60 − 52 = 8. (12 is the APP of 5 workers.)",["numerical"]),
  mcq("Main reason for diminishing returns to a factor:",["Division of labour","Fixed factor becomes scarce relative to the variable factor","Improvement in technology","Increase in scale"],1,"Each extra worker has less of the fixed factor to work with.",["lvp","reasons"]),
  mcq("The point of inflexion on the TPP curve corresponds to:",["Maximum APP","Maximum MPP","Zero MPP","Maximum TPP"],1,"At inflexion, TPP switches from increasing to diminishing rate: that's where MPP peaks.",["tpp-mpp","trap"]),
  num("Complete: L = 1, 2, 3, 4 and TPP = 8, 20, 30, 36. What is the APP of 3 workers?",10,0,"APP = TPP/L = 30/3 = 10.",2),
  num("Using L = 1, 2, 3, 4 with TPP = 8, 20, 30, 36: what is the MPP of the 4th worker?",6,0,"MPP₄ = 36 − 30 = 6.",2),
  short("Distinguish between returns to a factor and returns to scale. (Any three points)","""| Returns to a factor | Returns to scale |
|---|---|
| Short run | Long run |
| Only one factor varies, others fixed | All factors vary in the same proportion |
| Factor proportion changes | Factor proportion stays the same |
| Scale of production unchanged | Scale changes |
| Stages: increasing, diminishing, negative | Types: increasing, constant, decreasing |""",3),
  short("Why does a rational producer never operate in Stage I or Stage III?","**Stage I:** the fixed factor is under-utilised and APP is still rising. Each extra unit of the variable factor raises output by more than the average, so it pays to keep adding units. The producer will move on to Stage II.\n\n**Stage III:** MPP is negative, so TPP falls. Withdrawing a worker would increase output and cut cost.\n\nSo the rational producer operates in **Stage II**, where APP and MPP are falling but positive.",3),
  long("State and explain the Law of Variable Proportions with the help of a schedule and diagram. Give reasons for the three stages.","""**Statement.** When more and more units of a variable factor are applied to a given quantity of a fixed factor, the MPP of the variable factor may rise initially, but eventually falls and may become negative. (1)

**Assumptions** (any 3): technology constant; one factor variable, others fixed; units of variable factor homogeneous; factors combinable in varying proportions; short run. (1)

**Schedule** (land fixed at 1 acre):

| Labour | TPP | APP | MPP | Stage |
|---|---|---|---|---|
| 1 | 10 | 10 | 10 | I |
| 2 | 24 | 12 | 14 | I |
| 3 | 39 | 13 | 15 | I |
| 4 | 52 | 13 | 13 | I ends (APP max = MPP) |
| 5 | 60 | 12 | 8 | II |
| 6 | 66 | 11 | 6 | II |
| 7 | 70 | 10 | 4 | II |
| 8 | 72 | 9 | 2 | II |
| 9 | 72 | 8 | 0 | II ends (TPP max) |
| 10 | 70 | 7 | −2 | III |

**Diagram.** Upper: TPP rising steeply then flattening, peak at L = 9, then falling. Lower: APP and MPP inverted-U, MPP above APP till they meet at APP's max, MPP hits the X-axis at L = 9 and goes negative. (2)

**Stages and reasons.** I: increasing returns (under-utilised fixed factor, division of labour, indivisibility). II: diminishing returns (fixed factor scarce, optimum combination crossed). III: negative returns (overcrowding, over-use of fixed factor). Rational producer: Stage II. (2)""",6),
 ])
