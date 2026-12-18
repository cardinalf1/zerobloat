# Raghav's voice rule: gen-z texting, soft profanity (max "shit"), not too hyped. Applied to explanations,
# tips, traps and MCQ solutions. Definitions, mug answers and model long answers stay exam-formal (you write those in the paper).
P={  # question-id suffix -> punchy prefix for the solution
"laws-of-returns":{1:"Easy one.",2:"Think cricket averages: score above your average and the average goes up.",3:"Heck no, not MPP max. That's the classic trap.",4:"Stage II. Always. Write it in your sleep.",5:"Short run, obviously.",6:"Lol that's returns to scale, wrong law.",7:"Still rising, just slower. TPP doesn't fall till MPP goes negative.",8:"MPP goes negative, not APP. APP chills above zero.",9:"Inputs doubled, output 2.5x. More than proportionate, so IRS.",10:"Don't you dare divide here.",11:"Too many people, not enough land. Simple.",12:"Inflexion = where MPP peaks. Half the class gets this wrong.",13:"Just divide.",14:"Just subtract."},
"cost-revenue":{1:"Nobody's getting paid an actual cheque here, so it's implicit.",2:"Rectangular hyperbola. Say it with confidence.",3:"Zero output = zero variable cost. TC starts at TFC, not zero.",4:"MC doesn't care about fixed cost. At all.",5:"MC below the average drags it down. MC can even be rising while doing it.",6:"Always at the minimum, always from below. Write anything else and are you crazy?",7:"MC is the speedrunner: hits its min first.",8:"ATC − AVC = AFC. That's literally it.",9:"The factory isn't paying for the pollution. Society is. So social cost.",10:"Long run = returns to scale. LVP is short-run only, don't mix them up.",11:"Price-taker, so every unit adds exactly P.",12:"TR peaks when the last unit adds nothing.",13:"MR falls twice as fast. Double the slope.",14:"AR is price at each quantity. That IS the demand curve.",15:"That lost rent is the opportunity cost. Implicit, no money changes hands.",16:"TC first, then divide.",17:"Subtract. Done.",18:"Price dropped, so MR < AR. Imperfect competition energy.",19:"Find TFC first, then spread it."},
"producers-equilibrium":{1:"Not max TR, not min TC. The GAP. Idiot-proof this one.",2:"MR = MC alone isn't enough. MC has to be rising.",3:"Free ₹3 profit on the next unit. Why would you stop?",4:"This point is a loss trap, not equilibrium.",5:"Constant price, so straight line.",6:"Slope of TC = MC, slope of TR = MR. And MR = MC.",7:"MR gives you the quantity, AR gives you the price.",8:"Find where MC hits 10 while rising."},
"market-forms":{1:"Few sellers watching each other like hawks. Oligopoly.",2:"Colgate vs Pepsodent. Monopolistic competition.",3:"Monopsony = single BUYER. Don't you dare write monopoly.",4:"Flat line. Perfectly elastic.",5:"Identical products + everyone knows everything = ads are pointless.",6:"Either one, not both. Demand decides the other.",7:"Depends on what rivals do, so nobody can draw it.",8:"Free entry kills supernormal profit. Free exit kills losses.",9:"One seller, no close substitute.",10:"Close substitutes exist, so buyers bounce easily.",11:"You need market power to pull this off."},
"pc-equilibrium":{1:"The firm has zero say. The industry decides.",2:"AVC, not ATC. People mess this up constantly.",3:"ATC, not AVC. Flip of the last one.",4:"If it covers variable cost, keep going.",5:"Free entry and exit. Normal profit only.",6:"Lowest point of LAC.",7:"Only the part above min AVC. Below that the firm's out.",8:"Loss, but still covering AVC, so keep producing.",9:"It's part of cost. Economists count it.",10:"Too much stuff, not enough buyers.",11:"(AR − ATC) × Q.",12:"Shut down means you only lose TFC."}}
CALLOUT={
("production-function",2):"Fixed factor = can't change it in the short run (plant, building, land). Variable factor = can (labour, raw material, power). That's the whole vibe.",
("tpp-app-mpp",1):"MPP = 0 does NOT mean APP = 0. Heck no. At L = 9 below, MPP = 0 but APP = 8.",
("lvp",4):"This diagram is a 6-mark favourite, so actually practise drawing it. Upper panel: TPP with the point of inflexion (K) and max (M). Lower panel: APP and MPP, MPP cutting APP at APP's max, MPP touching the X-axis right under TPP max. Dashed vertical lines for Stages I | II | III. Label the axes (X = units of variable factor, Y = TPP / APP, MPP). No labels = free marks thrown away.",
("cost-concepts",2):"Economic profit is always ≤ accounting profit, because economists also subtract implicit costs. And yes, normal profit counts as a COST for economists. Weird but true.",
("per-unit",1):"'MC is rising, so AC must be rising.' But noooooo, that's not how it works. AC rises only when MC is ABOVE AC. Look at Q = 4 in the table: MC went 16 → 22, AVC stayed 22, and ATC still fell.",
("revenue",4):"Revenue schedule numericals are basically free marks. TR = P × Q, AR = TR/Q, MR = TRₙ − TRₙ₋₁. Same price every row → perfect competition. Price falls as Q rises → imperfect.",
("trtc",1):"Don't pick where TR is max or TC is min. Are you crazy? Equilibrium is where the GAP (TR − TC) is biggest.",
("monopsony",1):"Monopoly = single SELLER. Monopsony = single BUYER. Mix these up and the examiner will not be nice about it.",
("compare",1):"'Distinguish between' = two-column table, 3–4 points, same bases every time: number of sellers, product, entry, control over price, demand curve shape. Don't write an essay.",
("sr",3):"Diagram checklist: MC, ATC, AVC + the flat AR = MR line. Mark E where MC cuts AR from below, drop down to Q. Profit = rectangle between AR and ATC from 0 to Q, shade it. Label break-even at min ATC and shut-down at min AVC. Axes: X = Output, Y = Cost/Revenue. Skip labels and you lose marks for no reason."}
TLDR={
"production-function":"tl;dr: inputs go in, output comes out. Short run = some stuff is stuck, long run = everything can change.",
"tpp-app-mpp":"tl;dr: TPP is the total, APP is the average, MPP is what the latest worker added. Learn the relationships, they're 80% of this chapter.",
"lvp":"tl;dr: keep cramming workers onto the same land. At first it's great, then each extra guy adds less, then they literally get in each other's way.",
"rts":"tl;dr: scale EVERYTHING up together. Meaning only in the syllabus, so don't overthink it.",
"cost-concepts":"tl;dr: a bunch of definitions. Boring but easy marks. Explicit = you actually pay someone, implicit = you use your own stuff.",
"sr-costs":"tl;dr: fixed costs don't care how much you make. Variable costs do. Drag the sliders, it'll click.",
"per-unit":"tl;dr: everything's U-shaped except AFC. MC is the boss: it decides whether the averages go up or down.",
"lr-costs":"tl;dr: concept only, no derivations. Long run = no fixed costs, LAC is a flatter U.",
"revenue":"tl;dr: AR is price. Perfect competition = everything's flat. Imperfect = sell more, drop price, MR tanks faster.",
"trtc":"tl;dr: find where TR beats TC by the most. That's it.",
"mrmc":"tl;dr: keep producing while the next unit makes you more than it costs. Stop when MR = MC and MC is rising.",
"pc":"tl;dr: a gazillion sellers, identical stuff, nobody controls price. The firm just takes what the market gives.",
"mono":"tl;dr: one seller, no substitutes, nobody else can get in. Main character energy.",
"monocomp":"tl;dr: tons of brands selling basically the same thing with different packaging and ads.",
"oligo":"tl;dr: a few big players constantly reacting to each other. Think Jio vs Airtel.",
"industry":"tl;dr: market D and S set the price. The firm has zero say, it just picks how much to make.",
"sr":"tl;dr: the firm can be winning, breaking even, losing but hanging on, or straight up shutting down. It all depends on price vs ATC and AVC.",
"lr":"tl;dr: profits attract new firms, losses kick firms out. Everyone ends up with normal profit. No diagram needed."}
def apply(mod):
    for c in mod["chapters"]:
        pm=P.get(c["id"],{})
        for q in c["questions"]:
            n=int(q["id"].split("-q")[1])
            if q["kind"] in("mcq","numerical") and n in pm: q["solution"]=pm[n]+" "+q["solution"]
        for s in c["submodules"]:
            for i,b in enumerate(s["blocks"]):
                if b["type"]=="callout" and (s["id"],i) in CALLOUT: b["md"]=CALLOUT[(s["id"],i)]
            if s["id"] in TLDR: s["blocks"].insert(0,{"type":"callout","tone":"tip","md":TLDR[s["id"]]})
    return mod
