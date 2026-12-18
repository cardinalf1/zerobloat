from helpers import *
ch5 = chapter("pc-equilibrium","Equilibrium Price and Output under Perfect Competition",
 syllabus="Equilibrium of a firm in perfect competition under short run and long run. Equilibrium of a firm in perfect competition under short run (explanation and diagram, shut down point and break-even point) and long run (diagram not required). [Linked: Market Mechanism – equilibrium price, effect of changes in demand and supply.]",
 marks=12, priority="high", unit="(vii) Main Market Forms and Equilibrium of a Firm · 12 marks with market forms",
 submodules=[
 sub("industry","Industry sets the price, the firm takes it",[
  md("""**Firm** = a single producing unit. **Industry** = group of all firms producing the same product.

Under perfect competition **price is determined by the industry** where **market demand = market supply**. At this **equilibrium price**, quantity demanded = quantity supplied, and there is neither excess demand nor excess supply.

- If price is **above** equilibrium → excess supply → competition among sellers pushes price **down**.
- If price is **below** equilibrium → excess demand → competition among buyers pushes price **up**.

Each firm then **accepts** this price (price-taker) and decides only **how much to produce**: the output where **P = MR = MC** and MC is rising.

**Effect of shifts (quick):** demand rises → price and quantity both rise; supply rises → price falls, quantity rises."""),
  interactive("Shift market demand and supply, then watch the firm respond","srpc",640),
 ]),
 sub("profits","Normal, supernormal profit and losses",[
  md("""- **Normal profit** = minimum profit a firm must earn to stay in the industry in the long run. It is the reward for entrepreneurship and is **included in cost** (implicit cost). When AR = ATC (TR = TC), the firm earns normal profit (zero economic profit).
- **Supernormal (abnormal) profit** = profit above normal profit: AR > ATC.
- **Loss** = AR < ATC."""),
 ]),
 sub("sr","Short-run equilibrium of a firm",[
  md("""**Conditions:** (1) **MR = MC**, (2) **MC cuts MR from below** (MC rising). Since P = AR = MR, the firm produces where **P = MC**.

In the short run, the number of firms is fixed (no time to enter or exit), so a firm may earn supernormal profit, normal profit, or incur losses, depending on the market price."""),
  table(["Case","Price vs cost at equilibrium Q","Result","Decision"],[
   ["1","AR > ATC","**Supernormal profit** = (AR − ATC) × Q","Produce"],
   ["2","AR = min ATC","**Normal profit** (TR = TC). This point is the **break-even point**","Produce"],
   ["3","min AVC < AR < ATC","**Loss**, but smaller than TFC: price covers all variable cost and part of fixed cost","Keep producing in SR"],
   ["4","AR = min AVC","Loss = TFC whether it produces or not. **Shut-down point**","Indifferent"],
   ["5","AR < min AVC","Can't even cover variable cost. Loss would exceed TFC","**Shut down** (Q = 0, loss = TFC)"]]),
  md("""**Break-even point** = the point where **AR = MR = MC = minimum ATC**. TR = TC, so only normal profit is earned.

**Shut-down point** = the point where **AR = MR = MC = minimum AVC**. Below this price the firm stops production in the short run, since producing would lose more than the TFC it loses anyway by shutting.

**Why keep producing at a loss?** In the short run TFC must be paid even if output is zero. If price > AVC, each unit covers its variable cost and contributes something towards fixed cost, so producing reduces the loss compared with shutting down.

**Short-run supply curve of the firm** = the portion of its **MC curve above minimum AVC** (the shut-down point)."""),
  callout("exam","Diagram tip: draw MC, ATC, AVC and the horizontal AR = MR line. Mark E where MC cuts AR from below. Drop to Q. For profit: shade the rectangle between AR and ATC from 0 to Q. Label break-even at min ATC and shut-down at min AVC. Axes: X = Output, Y = Cost/Revenue."),
 ]),
 sub("lr","Long-run equilibrium (diagram not required)",[
  md("""In the long run, all factors are variable and firms are **free to enter or exit**.

- If firms earn **supernormal profit** → new firms **enter** → industry supply rises → price falls → profit disappears.
- If firms incur **losses** → some firms **exit** → supply falls → price rises → losses disappear.

This continues until every firm earns **only normal profit**. **Condition for long-run equilibrium:**

> **AR = MR = LMC = minimum LAC** (P = min LAC)

At this point the firm produces at the lowest point of its LAC: it is of **optimum size** and there is no incentive for entry or exit. (Press "Let the long run happen" in the interactive above to watch entry/exit push price to min ATC.)"""),
  table(["","Short run","Long run"],[
   ["Factors","Some fixed","All variable"],
   ["Entry/exit","Not possible","Free"],
   ["Profit","Supernormal, normal or loss","Only normal"],
   ["Condition","MR = SMC, MC rising","AR = MR = LMC = min LAC"]]),
 ]),
 ],
 mug=[
  ("Firm vs industry","Firm = single producing unit. Industry = all firms producing the same product."),
  ("Who sets price under PC?","The industry, where market demand = market supply. Firm is a price-taker."),
  ("SR equilibrium conditions (PC firm)","P = AR = MR = MC, and MC cuts MR from below (MC rising)."),
  ("Normal profit","Minimum profit needed to keep a firm in the industry; part of cost; earned when AR = ATC."),
  ("Supernormal profit","Profit above normal profit; AR > ATC."),
  ("Break-even point","AR = MR = MC = min ATC; TR = TC; only normal profit."),
  ("Shut-down point","AR = MR = MC = min AVC; loss = TFC; below this the firm stops production."),
  ("Why produce at a loss in SR?","If P > AVC, revenue covers all variable cost and part of fixed cost, so the loss is less than TFC (the loss from shutting)."),
  ("Firm's SR supply curve","The part of the MC curve above minimum AVC."),
  ("LR equilibrium condition (PC)","AR = MR = LMC = min LAC: only normal profit."),
  ("Why only normal profit in LR?","Free entry (removes supernormal profit) and free exit (removes losses)."),
 ],
 questions=[
  mcq("Under perfect competition, price is determined by:",["The firm","The industry","The government","The biggest buyer"],1,"Industry demand and supply set the price; each firm accepts it.",["industry"]),
  mcq("Shut-down point is where price equals:",["Minimum ATC","Minimum AVC","Minimum MC","Maximum AR"],1,"Below min AVC the firm can't cover variable cost.",["sr","trap"]),
  mcq("Break-even point is where price equals:",["Minimum AVC","Minimum ATC","AFC","Zero"],1,"P = min ATC: TR = TC, only normal profit.",["sr","trap"]),
  mcq("In the short run a firm will continue production even at a loss if:",["P > ATC","P > AVC","P < AVC","P = 0"],1,"Covering AVC means it contributes something towards fixed cost.",["sr"]),
  mcq("In the long run under perfect competition, firms earn:",["Supernormal profit","Losses","Only normal profit","Any of these"],2,"Free entry and exit.",["lr"]),
  mcq("Long-run equilibrium condition under perfect competition:",["AR = MR = MC = min AVC","AR = MR = LMC = min LAC","MR > MC","AR > LAC"],1,"Price settles at the lowest point of LAC.",["lr"]),
  mcq("The short-run supply curve of a perfectly competitive firm is:",["Its entire MC curve","MC above min AVC","MC above min ATC","Its AVC curve"],1,"Below min AVC the firm supplies zero.",["sr"]),
  mcq("If market price is ₹15, min AVC is ₹11 and ATC at equilibrium is ₹19, the firm:",["Earns supernormal profit","Earns normal profit","Incurs a loss but continues production","Shuts down"],2,"11 < 15 < 19: loss, but less than TFC.",["sr"]),
  mcq("Normal profit is:",["Excluded from cost","Included in cost","Always zero","Earned only by monopolists"],1,"It's the implicit return to entrepreneurship.",["profits"]),
  mcq("If price is above the equilibrium price in the market, there will be:",["Excess demand","Excess supply","No change","Shortage"],1,"Qs > Qd at a high price; sellers cut prices.",["industry"]),
  num("A firm produces 100 units. Price = ₹25 and ATC = ₹21. What is its supernormal profit (₹)?",400,0,"(AR − ATC) × Q = (25 − 21) × 100 = ₹400.",2),
  num("TFC = ₹500. Market price falls below min AVC, so the firm shuts down. What is its short-run loss (₹)?",500,0,"At zero output TVC = 0 and TR = 0, so loss = TFC = ₹500.",2),
  short("Distinguish between break-even point and shut-down point.","| Break-even point | Shut-down point |\n|---|---|\n| AR = MR = MC = **min ATC** | AR = MR = MC = **min AVC** |\n| TR = TC | TR = TVC |\n| Firm earns normal profit (no loss) | Firm incurs loss = TFC |\n| Price covers all costs | Price covers only variable cost |\n| Below it, the firm makes losses but may continue | Below it, the firm stops production |",4),
  short("Why does a perfectly competitive firm earn only normal profit in the long run?","In the long run firms are free to enter and exit. If existing firms earn **supernormal profits**, new firms are attracted, industry supply rises, and the price falls until the extra profit vanishes. If firms make **losses**, some leave, supply falls, and the price rises until losses vanish. Equilibrium is reached when **AR = MR = LMC = min LAC**, where every firm earns only normal profit.",3),
  long("Explain with diagrams the short-run equilibrium of a firm under perfect competition. Show supernormal profit, normal profit and the shut-down point.","""**Price determination.** Price OP is fixed by industry demand and supply. The firm is a price-taker, so AR = MR = P (horizontal line). (1)

**Conditions.** MR = MC and MC cuts MR from below. (1)

**(a) Supernormal profit.** Price line above min ATC. At equilibrium E (MC = MR, MC rising), output OQ; ATC at OQ is below AR. Profit per unit = AR − ATC; total = shaded rectangle. (1)

**(b) Normal profit (break-even).** Price line touches min ATC; MC passes through this point. AR = ATC so TR = TC. This point is the break-even point. (1)

**(c) Loss.** Price between min AVC and min ATC: ATC > AR at equilibrium; loss rectangle shaded. The firm continues since P > AVC, covering part of TFC. (1)

**(d) Shut-down point.** Price = min AVC; loss = TFC either way. Below this price, output = 0. The firm's SR supply curve is MC above min AVC. (1)

Draw MC, ATC, AVC with the relevant price line in each panel; label E, Q, break-even and shut-down points.""",6),
 ])
