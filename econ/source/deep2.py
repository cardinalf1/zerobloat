from helpers import *
ADD={}; NEWSUB={}; XQ={}; XMUG={}
# ---------------- Producer's equilibrium ----------------
ADD["producers-equilibrium","meaning"]=[
 md("""**Key terms**
- **Profit** = TR − TC. Economists' TC includes normal profit, so TR − TC > 0 means **supernormal** profit.
- **Profit maximisation** is assumed to be the firm's goal: every decision is judged by whether it raises TR − TC.
- **Equilibrium** = a state of rest: no tendency to change. The producer has no reason to increase or decrease output.

**Assumptions behind producer's equilibrium:** the producer is rational; aims at maximum profit; cost and revenue schedules are known; it can change output freely."""),
]
ADD["producers-equilibrium","trtc"]=[
 steps("How to draw the TR–TC diagram (perfect competition)",[
  "Axes: X = Output, Y = Revenue / Cost.",
  "Draw TR as a straight line from the origin (constant price).",
  "Draw TC starting from a point above the origin (TFC), inverse-S: flatter first, then steeper.",
  "TC will be above TR at first (loss), cross TR at a first break-even point, stay below TR (profit), then cross again at a second break-even point.",
  "Between the two crossings, draw a tangent to TC parallel to TR. The point of tangency marks the output where the gap TR − TC is largest: equilibrium output OQ.",
  "Optional: draw the profit curve (TR − TC) below the X-axis on the left, crossing up, peaking exactly at OQ, then falling."]),
 md("""**TR–TC under imperfect competition:** TR is an inverted-U (rises at a diminishing rate). TC is still inverse-S. Profit is still maximum where the vertical gap TR − TC is greatest (where the slopes of TR and TC are equal, i.e. MR = MC).

**Drawback of the TR–TC approach:** it's hard to read the exact maximum gap off a diagram, and it doesn't show price per unit directly. That's why the MR–MC approach is preferred."""),
]
ADD["producers-equilibrium","mrmc"]=[
 md("""**Why is MR = MC necessary?**
- If **MR > MC**: the next unit adds more to revenue than to cost, so profit increases by producing it. The firm expands.
- If **MR < MC**: the last unit adds more to cost than to revenue, so profit falls. The firm contracts.
- Only at **MR = MC** is there no gain from changing output.

**Why must MC be rising (cut MR from below)?** If MC is falling at the point where MR = MC, then for the next units MC < MR, so profit can still be increased by producing more. The firm is not in equilibrium. Only when MC is rising does producing more make MC > MR.

**MR–MC under imperfect competition:** draw AR and MR both sloping downward (MR below AR), U-shaped MC. Equilibrium E where rising MC cuts MR from below; output OQ. Price is found by going **up** from Q to the **AR** curve (price OP), not from the MR curve.

**Profit from the MR–MC diagram:** total profit = TR − TC = sum of (MR − MC) for all units up to Q*, minus TFC. Or, if ATC is shown, (AR − ATC) × Q."""),
]
XQ["producers-equilibrium"]=[
 mcq("If MR < MC at the current output, profit can be increased by:",["Increasing output","Decreasing output","Keeping output constant","Increasing price"],1,"The last unit loses money. Cut it.",["mrmc"]),
 mcq("Producer's equilibrium under perfect competition can be written as:",["P = AC","P = MC (MC rising)","P = AVC","MR = 0"],1,"P = AR = MR, so MR = MC becomes P = MC.",["mrmc"]),
 mcq("In the TR–TC diagram, profit is maximum where:",["TR and TC intersect","Tangent to TC is parallel to TR","TC is at its point of inflexion","TR is highest"],1,"Equal slopes = MR = MC.",["trtc"]),
 mcq("Points where TR = TC are called:",["Equilibrium points","Shut-down points","Break-even points","Inflexion points"],2,"Zero (normal) profit, just breaking even.",["trtc"]),
 num("P = ₹15. MC of successive units: 12, 10, 9, 11, 15, 18. Equilibrium output (units)?",5,0,"MR = MC = 15 at Q = 5, and MC is rising (11 → 15 → 18).",2),
 num("TR = 10Q (perfect competition) and TC at Q = 1…6 = 15, 22, 27, 33, 41, 51. At what output is profit maximum?",6,0,"Profit: −5, −2, 3, 7, 9, 9. MC = 7, 5, 6, 8, 10 → MR = MC = 10 at Q = 6 with MC rising. Max profit ₹9.",2),
 short("Why is MR = MC a necessary but not a sufficient condition for producer's equilibrium?","MR = MC is **necessary** because if MR > MC the firm gains by producing more, and if MR < MC it gains by producing less; only at MR = MC is there no gain from changing output.\n\nIt is **not sufficient** because MR = MC can occur where MC is falling. Beyond that point MC < MR, so profit still rises with more output; that point is actually one of minimum profit. Equilibrium also needs **MC to cut MR from below** (MC rising), so that beyond it MC > MR.",3),
 short("Explain producer's equilibrium through the TR–TC approach with a diagram.","**Condition:** profit = TR − TC is maximum (positive difference greatest).\n\n**Diagram:** X-axis Output, Y-axis TR/TC. TR straight line from the origin (perfect competition). TC inverse-S starting from TFC. TC is above TR at first (losses), crosses TR at break-even point B₁, lies below TR (profit), and crosses again at B₂. Draw a tangent to TC parallel to TR; at its point of tangency the vertical distance between TR and TC is greatest. Output OQ at this point is the equilibrium output. Below, a profit curve rises, peaks at OQ, and falls.",4),
]
XMUG["producers-equilibrium"]=[
 ("Assumptions of producer's equilibrium","Rational producer; aims at max profit; knows cost and revenue; can vary output."),
 ("Under imperfect competition, price is read from","The AR curve, directly above equilibrium output."),
 ("Drawback of TR–TC approach","Hard to locate the exact max gap; doesn't show per-unit price/cost."),
]
# ---------------- Market forms ----------------
ADD["market-forms","meaning"]=[
 md("""**Features of a market (economics):** (1) one commodity, (2) buyers and sellers, (3) contact between them (physical, phone, internet), (4) a single price prevails (in a competitive market), (5) an area that can be local, national or international.

**Bases of classification:** number of firms, nature of product, freedom of entry/exit, degree of price control, knowledge, mobility of factors.

**Pure vs perfect competition:** **pure** competition needs only (i) many buyers and sellers, (ii) homogeneous product, (iii) free entry/exit. **Perfect** competition adds (iv) perfect knowledge, (v) perfect mobility of factors, (vi) no transport costs. So perfect competition is a wider concept."""),
]
ADD["market-forms","pc"]=[
 md("""**Why is the firm a price-taker but the industry a price-maker?** Each firm is so small relative to the market that a change in its output has no visible effect on total supply, and since products are identical, a firm charging more would lose all buyers. Price is set where **industry** demand = supply; each firm accepts it.

**Why is the PC firm's demand curve perfectly elastic (horizontal)?** At the market price the firm can sell **any quantity**; at even a slightly higher price it sells **nothing** (buyers shift to identical products). This is a horizontal demand curve at the market price: AR = MR = P.

**Implications of each feature (examiners love "what follows from it"):**
- Many sellers + homogeneous product → single uniform price, firm is a price-taker.
- Free entry and exit → only normal profit in the long run.
- Perfect knowledge → no buyer pays more than the market price; no seller sells for less.
- Perfect mobility → factors move to where they earn the most; costs equalise.
- No selling costs → no advertising."""),
]
ADD["market-forms","mono"]=[
 md("""**Sources (causes) of monopoly power / barriers to entry:**
1. **Legal restrictions:** government licence or law (e.g. Indian Railways, earlier Indian Posts letter service).
2. **Patents and copyrights:** exclusive right to produce a new product.
3. **Control over key raw material** (e.g. a firm owning all bauxite mines in an area).
4. **Huge capital requirement / economies of scale:** new firms can't compete on cost (**natural monopoly**, e.g. electricity distribution, water supply).
5. **Cartels / mergers** of firms.

**Why is the monopolist's AR curve downward sloping?** It is the only seller, so the market demand curve is its demand curve, which slopes downward. To sell more it must lower the price.

**Why less elastic than monopolistic competition?** No close substitutes exist, so buyers can't easily switch when price rises.

**Price discrimination:** charging different prices to different buyers for the same product, for reasons not related to cost. *E.g. Indian Railways charging different fares for senior citizens, students; electricity boards charging domestic and commercial users differently; doctors charging rich and poor patients differently.*"""),
]
ADD["market-forms","monocomp"]=[
 md("""**Why is the demand curve downward sloping but more elastic?** Product differentiation gives each firm some loyal buyers, so it can raise price a bit without losing all of them (downward sloping). But close substitutes exist, so a price rise loses many buyers (highly elastic).

**Why are selling costs important?** Each firm must convince buyers that its brand is different and better. Selling costs (advertising, free samples, discounts, attractive packaging) shift the demand curve to the right and make it less elastic.

**Group, not industry:** since products differ slightly, firms selling close substitutes form a **product group** rather than an industry of identical products.

**Monopoly elements:** each firm is a 'monopolist' of its own brand (only Colgate makes Colgate). **Competition elements:** many sellers, close substitutes, free entry."""),
]
ADD["market-forms","oligo"]=[
 md("""**Types of oligopoly (for understanding):**
- **Pure (perfect) oligopoly:** few firms selling a homogeneous product (cement, steel, aluminium).
- **Differentiated (imperfect) oligopoly:** few firms selling differentiated products (cars, smartphones, soft drinks).
- **Collusive oligopoly:** firms cooperate to fix price/output (a **cartel**, e.g. OPEC internationally).
- **Non-collusive oligopoly:** firms compete and react to each other.
- **Duopoly** is a special case with only **two** sellers.

**Why interdependence?** With only a few big sellers, each has a large share of the market. If one cuts its price, its rivals lose customers, so they react (cut prices too). So no firm can decide independently.

**Why is price rigid (sticky)?** If one firm raises its price, rivals don't follow and it loses customers. If it cuts its price, rivals follow and it gains little. So firms prefer not to change price and compete through advertising and quality instead."""),
]
ADD["market-forms","compare"]=[
 md("""**Perfect competition vs monopoly (6-mark favourite)**

| Basis | Perfect competition | Monopoly |
|---|---|---|
| Number of sellers | Very large | One |
| Nature of product | Homogeneous | No close substitutes |
| Entry | Free | Restricted / blocked |
| Price | Determined by industry; firm is price-taker | Monopolist is price-maker |
| Demand (AR) curve | Horizontal, perfectly elastic | Downward sloping, less elastic |
| AR and MR | AR = MR | MR < AR |
| Firm vs industry | Firm is a small part of the industry | Firm = industry |
| Price discrimination | Not possible | Possible |
| LR profit | Normal profit only | Can earn supernormal profit |
| Selling costs | None | Little |

**Monopolistic competition vs perfect competition**

| Basis | Perfect competition | Monopolistic competition |
|---|---|---|
| Product | Homogeneous | Differentiated |
| Price control | None | Some |
| Demand curve | Perfectly elastic (horizontal) | Downward sloping, highly elastic |
| Selling costs | Nil | High |
| Knowledge | Perfect | Imperfect |
| Both | Large number of sellers, free entry and exit, normal profit in LR | |

**Monopoly vs monopsony**

| Monopoly | Monopsony |
|---|---|
| Single seller | Single buyer |
| Many buyers | Many sellers |
| Controls the price it charges | Controls the price it pays |"""),
]
XQ["market-forms"]=[
 mcq("Which of these is a feature of oligopoly but not monopolistic competition?",["Selling costs","Product differentiation","Interdependence of firms","Downward-sloping demand"],2,"Monopolistic competition has selling costs and differentiation too. Interdependence is oligopoly's thing.",["oligopoly","trap"]),
 mcq("A market with only two sellers is called:",["Monopsony","Duopoly","Bilateral monopoly","Oligopsony"],1,"Duo = two. Special case of oligopoly.",["oligopoly"]),
 mcq("Pure competition differs from perfect competition in that pure competition does NOT require:",["Many sellers","Homogeneous product","Free entry","Perfect knowledge"],3,"Pure = the first three features only.",["pc"]),
 mcq("Natural monopoly arises because of:",["Patents","Huge economies of scale","Government licence","Product differentiation"],1,"One big firm can supply everyone cheaper than many small ones (electricity, water).",["monopoly"]),
 mcq("Charging senior citizens lower rail fares is an example of:",["Selling cost","Price discrimination","Product differentiation","Collusion"],1,"Same service, different prices for different buyers.",["monopoly","india"]),
 mcq("Under which market is the firm itself the industry?",["Perfect competition","Monopoly","Oligopoly","Monopolistic competition"],1,"One seller = whole industry.",["monopoly"]),
 mcq("Prices tend to be rigid under:",["Perfect competition","Monopoly","Oligopoly","Monopsony"],2,"Raise price, rivals don't follow. Cut price, rivals follow. So nobody moves.",["oligopoly"]),
 mcq("Firms in monopolistic competition form a:",["Industry","Product group","Cartel","Monopsony"],1,"Products differ, so it's a group of close substitutes rather than a single-product industry.",["monopolistic"]),
 short("Why is a firm under perfect competition a price-taker and not a price-maker?","1. There is a **very large number of firms**, each producing a tiny fraction of total output, so a change in one firm's output cannot affect market supply or price.\n2. The **product is homogeneous**, so if a firm charges even slightly more than the market price, buyers move to other sellers and it sells nothing.\n3. Buyers have **perfect knowledge**, so they know the price everywhere.\n\nHence price is set by industry demand and supply, and each firm simply accepts it.",3),
 short("What are the main sources (causes) of monopoly?","1. **Legal restrictions / licences** from the government.\n2. **Patents and copyrights.**\n3. **Control over essential raw materials.**\n4. **Huge capital requirements and economies of scale** (natural monopoly).\n5. **Cartels and mergers.**",3),
 short("Explain the features of monopolistic competition.","1. **Large number of sellers**, each with a small share and limited price control.\n2. **Product differentiation** by brand, packaging, quality, design, service; products are close substitutes.\n3. **Free entry and exit**, so only normal profit in the long run.\n4. **Selling costs** (advertising, sales promotion) are essential.\n5. **Imperfect knowledge** among buyers.\n6. **Downward-sloping, highly elastic demand curve** (AR); MR < AR.\n\n*E.g. toothpaste, soaps, restaurants, clothing brands in India.*",4),
 short("Explain the features of oligopoly.","1. **Few sellers** with large market shares.\n2. **Interdependence**: each firm's decisions affect rivals and provoke reactions.\n3. **Homogeneous or differentiated product.**\n4. **Barriers to entry** (huge capital, patents, economies of scale).\n5. **Selling costs** are important (advertising wars).\n6. **Group behaviour**: firms may collude or compete; prices tend to be rigid.\n7. **Indeterminate demand curve.**\n\n*E.g. Indian telecom (Jio, Airtel, Vi), airlines, automobiles.*",4),
 long("Distinguish between perfect competition and monopoly (any six points).","""| Basis | Perfect competition | Monopoly |
|---|---|---|
| Number of sellers | Very large | Single seller |
| Product | Homogeneous | No close substitutes |
| Entry/exit | Free | Strong barriers |
| Control over price | None; firm is price-taker | Full; price-maker |
| Demand curve | Perfectly elastic (horizontal) | Downward sloping, less elastic |
| AR and MR | AR = MR | MR < AR |
| Firm and industry | Firm is a small part of the industry | Firm = industry |
| Price discrimination | Not possible | Possible |
| Long-run profit | Normal profit only | Supernormal profit possible |""",6),
]
XMUG["market-forms"]=[
 ("Pure vs perfect competition","Pure = many sellers + homogeneous + free entry. Perfect = pure + perfect knowledge + perfect mobility + no transport cost."),
 ("Sources of monopoly","Legal licence, patents, control of raw material, huge capital/economies of scale (natural monopoly), cartels."),
 ("Duopoly","Market with only two sellers."),
 ("Cartel","Group of firms that agree to fix price/output (collusive oligopoly)."),
 ("Why oligopoly prices are rigid","Rivals follow price cuts but not price rises, so changing price doesn't pay."),
 ("Why PC demand curve is horizontal","Firm can sell any quantity at market price; nothing at a higher price (identical products)."),
]
# ---------------- PC equilibrium ----------------
ADD["pc-equilibrium","industry"]=[
 md("""**Price determination with a schedule** (industry):

| Price (₹) | Market demand | Market supply | Situation | Pressure on price |
|---|---|---|---|---|
| 10 | 100 | 20 | Excess demand 80 | ↑ |
| 12 | 80 | 40 | Excess demand 40 | ↑ |
| **14** | **60** | **60** | **Equilibrium** | none |
| 16 | 40 | 80 | Excess supply 40 | ↓ |
| 18 | 20 | 100 | Excess supply 80 | ↓ |

Equilibrium price ₹14, equilibrium quantity 60. Each firm takes ₹14 as given: its AR = MR = ₹14.

**Diagram steps (two panels side by side):**
1. Left panel (industry): downward D, upward S, intersection E gives price OP and quantity OQ.
2. Draw a dashed line from P across to the right panel.
3. Right panel (firm): that line is the horizontal AR = MR = P (the firm's demand curve).
4. Add the firm's MC (and ATC/AVC); equilibrium where MC cuts MR from below gives the firm's output Oq (lower-case q, it's tiny relative to the industry).

**Effect of changes (both directions):**
- Demand ↑ (supply same) → price ↑, quantity ↑. Demand ↓ → price ↓, quantity ↓.
- Supply ↑ (demand same) → price ↓, quantity ↑. Supply ↓ → price ↑, quantity ↓.
- When price changes, every firm's AR = MR line shifts and it moves along its MC to a new output."""),
]
ADD["pc-equilibrium","profits"]=[
 md("""| Normal profit | Supernormal profit |
|---|---|
| Minimum profit to keep the firm in the industry | Profit in excess of normal profit |
| Part of total (implicit) cost | Not part of cost |
| Earned when AR = ATC (TR = TC) | Earned when AR > ATC (TR > TC) |
| Earned in both SR and LR under PC | Only in SR under PC (competed away in LR) |

**Calculating from figures:**
- Total profit/loss = (AR − ATC) × Q = TR − TC
- Per-unit profit = AR − ATC
- If AR < ATC, the same formula gives a negative number = loss."""),
]
ADD["pc-equilibrium","sr"]=[
 interactive("Drag market demand down and watch all 5 cases happen: profit, break-even, loss, shut-down point, shut down","srpc",640),
 steps("How to draw the 4 short-run cases (one diagram each)",[
  "Each panel: X-axis Output, Y-axis Cost/Revenue. Draw U-shaped AVC, U-shaped ATC above it, and MC cutting both at their minimum points from below.",
  "Supernormal profit: draw AR = MR line ABOVE min ATC. E = where MC cuts it. Drop to Q. At Q, mark ATC (point C) below E. Shade rectangle P-E-C-(ATC level): profit.",
  "Normal profit: draw AR = MR line just TOUCHING min ATC. E is at min ATC, where MC also passes. TR = TC. Label 'break-even point'.",
  "Loss: draw AR = MR line BETWEEN min AVC and min ATC. E where MC cuts it. At Q, ATC is above E. Shade rectangle between ATC and AR: loss. Note AVC is below E (variable cost covered).",
  "Shut-down: draw AR = MR line touching min AVC. E at min AVC. Label 'shut-down point'. Loss = TFC. Any price below this → output zero."]),
 md("""**Worked numerical:** TFC = ₹600. At the market price ₹25, the firm's MC = MR at 100 units, where ATC = ₹28 and AVC = ₹20.
- TR = 25 × 100 = ₹2,500; TC = 28 × 100 = ₹2,800 → **loss = ₹300**.
- If it shut down: loss = TFC = ₹600.
- Since P (25) > AVC (20), producing loses less (₹300 < ₹600). **Continue production.**
- If the price fell to ₹18 (< AVC 20 at best), producing would lose more than ₹600 → shut down.

**Deriving the firm's short-run supply curve:** as price rises from the shut-down level, the firm moves up along its MC curve (each price → output where P = MC). Below min AVC it supplies zero. So the **short-run supply curve = MC curve above min AVC**. Adding up all firms' supply curves gives the industry supply curve."""),
]
ADD["pc-equilibrium","lr"]=[
 md("""**Step-by-step long-run adjustment (no diagram needed, but explain it like this):**

**Case 1: supernormal profit in the short run**
1. Existing firms earn AR > ATC.
2. Attracted by this, **new firms enter** (free entry).
3. Industry supply curve shifts **right**.
4. Market price **falls**.
5. Each firm's AR = MR line shifts down.
6. This continues until **P = min LAC**: supernormal profit is wiped out.

**Case 2: losses in the short run**
1. Firms earn AR < ATC.
2. Loss-making firms **leave** (free exit).
3. Industry supply shifts **left**.
4. Price **rises**.
5. Continues until P = min LAC: losses disappear.

**Final position:** AR = MR = LMC = LAC (minimum). Every firm earns only normal profit and produces at the **optimum (lowest-cost) scale**. There's no incentive to enter or leave, so the industry is also in equilibrium.

**Why is long-run equilibrium at the minimum of LAC?** P = LMC (profit max) and P = LAC (normal profit) together mean LMC = LAC, which only happens at the minimum of LAC."""),
]
XQ["pc-equilibrium"]=[
 mcq("At the break-even point, the firm earns:",["Supernormal profit","Normal profit","Loss equal to TFC","Loss less than TFC"],1,"TR = TC, so only normal profit.",["sr"]),
 mcq("At the shut-down point, the loss of the firm equals:",["Zero","TVC","TFC","TC"],2,"TR just covers TVC, so you're down exactly TFC either way.",["sr"]),
 mcq("If price is ₹10, AVC = ₹12 at best, the firm should:",["Continue production","Shut down","Increase output","Raise price"],1,"Can't even cover variable cost. Producing makes the loss bigger than TFC.",["sr"]),
 mcq("When new firms enter a perfectly competitive industry, market price:",["Rises","Falls","Stays the same","Becomes zero"],1,"Supply ↑ → price ↓.",["lr"]),
 mcq("If market demand rises (supply unchanged), each PC firm's output will:",["Fall","Rise, as it moves up its MC curve","Stay the same","Become zero"],1,"Price rises, so P = MC at a higher output.",["industry"]),
 mcq("Long-run equilibrium of a PC firm is at the minimum point of:",["AVC","SMC","LAC","AFC"],2,"P = LMC = min LAC.",["lr"]),
 mcq("Which is NOT true in the short run under perfect competition?",["Firms may earn supernormal profit","Firms may incur losses","New firms can enter freely","Price is given for the firm"],2,"No time for entry or exit in the short run. That's a long-run thing.",["sr","trap"]),
 num("Price ₹25, equilibrium output 100, ATC ₹28, AVC ₹20, TFC ₹600. Loss if the firm produces (₹)?",300,0,"TR 2500 − TC 2800 = −300. Less than TFC (600), so it keeps producing.",2),
 num("Market demand Qd = 200 − 10P and supply Qs = 10P. Find the equilibrium price (₹).",10,0,"200 − 10P = 10P → P = 10, Q = 100.",2),
 num("A PC firm sells 50 units at ₹40. ATC at this output is ₹40. What is its supernormal profit (₹)?",0,0,"AR = ATC → only normal profit. Supernormal profit = 0. Break-even.",1),
 short("Why does a firm continue production in the short run even when it incurs losses?","In the short run the firm must pay its **fixed costs** whether it produces or not. If it shuts down, its loss = TFC.\n\nIf the price is **above AVC**, revenue covers all variable costs and part of the fixed costs. So the loss from producing is **less than TFC**. It is better to continue.\n\nOnly if price falls **below min AVC** (shut-down point) does producing lose more than TFC, and then the firm shuts down.",3),
 short("Distinguish between normal profit and supernormal profit.","| Normal profit | Supernormal profit |\n|---|---|\n| Minimum profit needed to keep the firm in the industry | Profit above normal profit |\n| Included in cost (implicit cost of entrepreneurship) | Not included in cost |\n| AR = ATC | AR > ATC |\n| Earned in SR and LR under PC | Only in SR under PC |",3),
 short("Explain how a perfectly competitive firm's short-run supply curve is derived.","The firm produces where P = MC (MC rising). As price rises, the output at which P = MC rises along the MC curve, so each point on MC above min AVC shows the quantity supplied at that price. Below min AVC (shut-down point) the firm supplies nothing. Hence the firm's SR supply curve is the **rising portion of its MC curve above the minimum AVC**.",3),
 short("With the help of a demand–supply schedule, explain how the equilibrium price is determined under perfect competition.","| Price | Demand | Supply |\n|---|---|---|\n| 10 | 100 | 20 |\n| 12 | 80 | 40 |\n| 14 | 60 | 60 |\n| 16 | 40 | 80 |\n| 18 | 20 | 100 |\n\nAt ₹14, demand = supply = 60: equilibrium. Above ₹14 there is excess supply, so sellers compete and price falls. Below ₹14 there is excess demand, so buyers compete and price rises. The price settles at ₹14 and each firm accepts it as given (AR = MR = ₹14).",4),
 long("Explain the long-run equilibrium of a firm under perfect competition. Why does a firm earn only normal profit in the long run?","""**Long run:** all factors are variable and firms can freely enter or leave the industry. (1)

**If supernormal profits exist:** new firms enter → industry supply rises → price falls → supernormal profits fall. This continues until price = min LAC. (2)

**If losses exist:** some firms leave → industry supply falls → price rises → losses disappear, until price = min LAC. (1)

**Condition of LR equilibrium:** AR = MR = LMC = LAC (at its minimum). (1)

**Result:** each firm earns only normal profit, produces at the optimum scale (min LAC), and there is no tendency to enter or exit, so the industry is also in equilibrium. (1)""",6),
]
XMUG["pc-equilibrium"]=[
 ("Firm's output when price is below min AVC","Zero (shut down). Loss = TFC."),
 ("Profit formula from diagram","(AR − ATC) × Q"),
 ("Effect of demand ↑ on equilibrium","Price ↑ and quantity ↑ (supply unchanged)."),
 ("Effect of supply ↑ on equilibrium","Price ↓ and quantity ↑ (demand unchanged)."),
 ("Why LR equilibrium is at min LAC","P = LMC (profit max) and P = LAC (normal profit) → LMC = LAC only at LAC's minimum."),
 ("Excess demand / excess supply","Excess demand: Qd > Qs at a price below equilibrium (price rises). Excess supply: Qs > Qd above equilibrium (price falls)."),
]
