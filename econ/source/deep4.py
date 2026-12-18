from helpers import *
ADD={}; NEWSUB={}; XQ={}; XMUG={}
ADD["laws-of-returns","rts"]=[md("""**PYQ pattern: "is this returns to a factor or returns to scale?"** Look at the factor ratio.
- Only one input changes (e.g. 1 handloom stays, labour 1 → 2) → **K/L changes → returns to a factor** (Law of Variable Proportions).
- All inputs change in the same proportion (machines 5 → 10 → 15 with labour 10 → 20 → 30, K/L = 1/2 constant) → **returns to scale**. Then compare % change in output with % change in inputs to name the type (e.g. output 400 → 800 → 1200 for inputs doubling/tripling → constant returns to scale).""")]
ADD["cost-revenue","sr-costs"]=[md("""**Avoidable vs unavoidable cost (asked as True/False):** TVC is an **avoidable** cost: stop production and it becomes zero. TFC is **unavoidable** in the short run: you pay it even at zero output.

**PYQ pattern: TFC from a TC table.** TFC = TC at zero output. Then TVC = TC − TFC, MC = TCₙ − TCₙ₋₁, AC = TC/Q. If only MC is given: TVC = running total of MC, TC = TFC + TVC.""")]
ADD["cost-revenue","cost-concepts"]=[md("""**PYQ pattern: opportunity cost scenarios.** The opportunity cost is the **full value of the best option you gave up**, not the difference. *Raghavi left a ₹30 lakh IT job to earn ₹20 lakh farming → opportunity cost = ₹30 lakh.* *Amit uses ₹50,000 of his own savings in his business → the interest it could have earned is implicit cost; the ₹30,000 paid for a Xerox machine is explicit cost.*""")]
ADD["market-forms","oligo"]=[md("""**Kinked demand curve (one explanation of the indeterminate demand curve):** rivals **match price cuts** but **ignore price rises**. So above the current price the firm's demand is very elastic (raise price → lose many buyers), below it demand is inelastic (cut price → rivals follow, little gain). The demand curve has a **kink** at the current price, so prices stay rigid. Note: the MR curve has a gap (discontinuity) only in this kinked-demand model, so "MR is *always* discontinuous in oligopoly" is **false** (a 2027 specimen assertion-reason).

**Non-price competition:** instead of price wars, oligopolists compete with ads, celebrity endorsements (car companies hiring cricketers and film stars), free offers and new models. This is why **selling costs are crucial under oligopoly**.

**Indian oligopoly / duopoly examples PYQs used:** Uber vs Ola (duopoly; surge pricing; watch each other's prices), online food delivery (Swiggy, Zomato), LPG (Indane, Bharat Gas, HP Gas: homogeneous product), telecom, airlines, cement.""")]
ADD["market-forms","monopsony"]=[md("""**Monopsony is a buyers' market**: the single buyer can dictate the price it pays. PYQ examples: villagers selling honey only to firm X; Government of India buying Rafale aircraft from France (the government is the only buyer of fighter jets in India).

**Features:** single buyer; many sellers; buyer controls the price; sellers have no alternative buyer.""")]
ADD["market-forms","mono"]=[md("""**Price discrimination PYQ examples:** museum charging foreign tourists more than Indians; electricity costing more for commercial than domestic users; Indian Railways charging lower freight for food/coal than for TVs and coolers. Answer pattern: (a) name it (price discrimination) + define it, (b) market = monopoly.""")]
ADD["market-forms","monocomp"]=[md("""**PYQ scenario cues for monopolistic competition:** "many manufacturers… different designs and colours" (pencils), "new fragrance + gift vouchers" (perfume), "700 soap companies… make their products different… promote their products" (soap). Features to name: **product differentiation** and **selling costs**. Strategy questions ("you start a soap business, how do you win share?") → differentiate the product (new fragrance, herbal, eco packaging) + advertise.

**"Blend of perfect competition and monopoly":** competition side = many sellers + free entry; monopoly side = differentiated product gives each firm a mini-monopoly over its brand and some price control.

**Trap (2026 board):** if all shops sell the SAME flowers at the SAME price, that is **perfect competition**, not monopolistic.""")]
ADD["pc-equilibrium","industry"]=[md("""**Simultaneous shifts (2025 board):**
- Demand and supply **both decrease in the same proportion** → price **unchanged**, quantity **falls**.
- Both increase in the same proportion → price unchanged, quantity rises.
- If demand falls more than supply → price falls; if supply falls more → price rises.

**Supply-shock PYQs:** crop damage (tomatoes), poor weather (rice) → supply ↓ → price ↑. Subsidies, better methods, GST cut → supply ↑ → price ↓. Expected future fall in price → sellers sell more now → supply ↑ now.""")]
ADD["pc-equilibrium","sr"]=[md("""**Reading diagram MCQs (asked every year):** find where **rising MC meets AR = MR**: that's equilibrium. Then compare the price line with **min AC** (profit / normal / loss) and **min AVC** (continue or shut down). Don't call a point the "shut-down point" if AVC isn't drawn (2024 board trap). A point where MC = AC or MC = AVC is NOT equilibrium unless it is on the AR = MR line.""")]
ADD["producers-equilibrium","mrmc"]=[md("""**"Maximum profit implies equilibrium, but every equilibrium doesn't imply maximum profit" (2024 specimen):** MR = MC happens twice: at the falling part of MC (profit minimum) and the rising part (profit maximum). Only the second is true equilibrium.

**Potato farmer numerical (2027 specimen):** P = MR = ₹850; MC = 850 at 6 and 8 quintals. At 7, MC (845) < MR, so 7 is worth producing; at 9, MC (856) > MR. So produce **8 quintals**: MR = MC there and MC is rising (MC < MR before, MC > MR after).""")]
