from helpers import *
ch3 = chapter("market-forms","Forms of Market",
 syllabus="Main market forms: perfect competition, monopolistic competition, oligopoly, monopoly, monopsony; characteristics of the various market forms. Features of perfect competition, monopolistic competition, oligopoly, monopoly and monopsony (meaning only).",
 marks=12, priority="high", unit="(vii) Main Market Forms and Equilibrium of a Firm · 12 marks with firm equilibrium",
 submodules=[
 sub("meaning","Market: meaning and classification",[
  md("""**Market** (in economics) = the whole arrangement through which buyers and sellers of a commodity come in contact, directly or indirectly, to buy and sell. It does *not* need a physical place.

Market forms are classified mainly on the basis of: **number of buyers and sellers**, **nature of the product** (homogeneous or differentiated), **freedom of entry and exit**, **degree of control over price**, and **knowledge of the market**."""),
  interactive("Compare market forms, then test yourself","markets",470),
 ]),
 sub("pc","Perfect competition",[
  md("""**Meaning:** a market with a very large number of buyers and sellers of a **homogeneous** product, where **price is determined by the industry** and each firm is a **price-taker**.

**Features**
1. **Very large number of buyers and sellers.** Each seller's output is a tiny share of the market, so no single seller can influence price. Each buyer's purchase is too small to affect price.
2. **Homogeneous product.** Units are identical in quality, size, colour etc. So no seller can charge a higher price.
3. **Free entry and exit** of firms. So in the long run, firms earn only **normal profit**.
4. **Perfect knowledge** of market conditions among buyers and sellers. So a single price prevails.
5. **Perfect mobility of factors** of production between firms/industries.
6. **No transport cost** (so price is uniform everywhere).
7. **No selling costs** (no need to advertise identical products).
8. **Firm is a price-taker, industry is the price-maker.** Firm's demand curve (AR = MR) is **perfectly elastic**, a horizontal line.

*Closest Indian example: wheat/rice sold at an agricultural mandi, or a share sold on the stock market.* Pure perfect competition is a theoretical model."""),
 ]),
 sub("mono","Monopoly",[
  md("""**Meaning:** a market with a **single seller** of a product which has **no close substitutes**, and strong **barriers to entry**. (*Mono* = single, *poly* = seller.)

**Features**
1. **Single seller**, so the firm and the industry are the same.
2. **No close substitutes** (cross elasticity of demand is very low).
3. **Barriers to entry** of new firms: legal (licences, patents), control over raw material, huge capital needed, natural monopoly.
4. **Price-maker:** full control over price, **but** it can fix either price or quantity, **not both** (demand decides the other).
5. **Price discrimination** is possible: charging different prices to different buyers for the same product.
6. Firm's demand curve (AR) slopes **downward** and is relatively **less elastic**; MR < AR.

*Indian examples: Indian Railways (passenger rail), state electricity boards.*"""),
 ]),
 sub("monocomp","Monopolistic competition",[
  md("""**Meaning:** a market with a **large number of sellers** selling **differentiated products** that are close (but not perfect) substitutes. A blend of monopoly and competition.

**Features**
1. **Large number of sellers** (fewer than perfect competition). Each has a small share; limited control over price.
2. **Product differentiation:** by brand, quality, design, packaging, colour, after-sales service. Gives each firm a small "monopoly" over its own brand.
3. **Free entry and exit**, so only normal profit in the long run.
4. **Selling costs:** heavy advertising and sales promotion to attract buyers to *your* brand.
5. **Imperfect knowledge** among buyers.
6. **Partial control over price:** firm's AR curve slopes downward but is **more elastic** than under monopoly (close substitutes exist).

*Indian examples: toothpaste (Colgate, Pepsodent, Dabur Red), soaps, shampoos, restaurants, clothing brands.*"""),
 ]),
 sub("oligo","Oligopoly",[
  md("""**Meaning:** a market with **a few large sellers** who together dominate the market, and whose decisions are **interdependent**. (*Oligoi* = few.)

**Features**
1. **Few sellers**, each with a big share of the market.
2. **Interdependence:** the most important feature. Any change in price/output by one firm causes reactions from rivals, so each firm must consider rivals' reactions.
3. **Homogeneous** (pure oligopoly, e.g. cement, steel) **or differentiated** product (e.g. cars).
4. **Barriers to entry:** huge capital, economies of scale, patents.
5. **Heavy selling costs** (advertising wars).
6. **Group behaviour:** firms may collude (form a cartel) or compete; price tends to be **rigid**.
7. **Indeterminate demand curve:** a firm can't know how its sales will change since that depends on rivals' reactions.

*Indian examples: telecom (Jio, Airtel, Vi), airlines, automobiles, cola drinks.*"""),
 ]),
 sub("monopsony","Monopsony (meaning only)",[
  md("""**Monopsony** = a market with a **single buyer** of a product or factor service, facing many sellers. The buyer has power over the price it pays.

*E.g. a sugar mill that is the only buyer of sugarcane in an area; Indian Railways as the sole buyer of railway coaches/engines; a single big employer in a small town (buyer of labour).*"""),
  callout("trap","Monopoly = single SELLER. Monopsony = single BUYER. Do not mix them up."),
 ]),
 sub("compare","Comparison table",[
  table(["Basis","Perfect comp.","Monopolistic comp.","Oligopoly","Monopoly"],[
   ["No. of sellers","Very large","Large","Few","One"],
   ["Product","Homogeneous","Differentiated","Homogeneous or differentiated","No close substitute"],
   ["Entry/exit","Free","Free","Barriers","Strong barriers"],
   ["Control over price","None (price-taker)","Some","Considerable; interdependent","Full (price-maker)"],
   ["Selling cost","Nil","High","High","Little (informative only)"],
   ["Firm's demand (AR)","Horizontal, perfectly elastic","Downward, more elastic","Indeterminate","Downward, less elastic"],
   ["AR vs MR","AR = MR","MR < AR","—","MR < AR"],
   ["LR profit","Normal","Normal","Can be supernormal","Can be supernormal"]]),
  callout("exam","For 'distinguish between' questions, write 3–4 points in a two-column table using the same bases: number of sellers, product, entry, control over price, shape of demand curve."),
 ]),
 ],
 mug=[
  ("Market","Arrangement by which buyers and sellers come into contact to buy and sell a commodity; no fixed place needed."),
  ("Perfect competition: 8 features","Many buyers & sellers; homogeneous product; free entry/exit; perfect knowledge; perfect factor mobility; no transport cost; no selling cost; firm is price-taker (AR = MR horizontal)."),
  ("Why is a PC firm a price-taker?","Very large number of sellers + homogeneous product: one firm's output is too small to affect price, and charging more loses all buyers."),
  ("Monopoly: features","Single seller; no close substitutes; barriers to entry; price-maker (price OR quantity, not both); price discrimination possible; AR downward, less elastic."),
  ("Monopolistic competition: features","Large number of sellers; differentiated products; free entry/exit; heavy selling costs; imperfect knowledge; partial price control; AR downward, more elastic."),
  ("Oligopoly: features","Few large sellers; interdependence (key); homogeneous or differentiated product; barriers to entry; selling costs; group behaviour/collusion, price rigidity; indeterminate demand curve."),
  ("Monopsony","Single buyer of a product/factor."),
  ("Product differentiation","Making a product appear different from rivals' through brand, packaging, quality, design, service."),
  ("Selling costs","Expenses to promote sales: advertising, publicity, sales promotion."),
  ("Price discrimination","Charging different prices to different buyers for the same product (possible under monopoly)."),
  ("Indian examples","PC: mandi wheat · Monopolistic: toothpaste/soap brands · Oligopoly: telecom, airlines · Monopoly: Indian Railways · Monopsony: sole sugar mill buying cane"),
 ],
 questions=[
  mcq("Interdependence among firms is the main feature of:",["Perfect competition","Monopoly","Oligopoly","Monopolistic competition"],2,"With few sellers, each firm's move triggers rivals' reactions.",["oligopoly"]),
  mcq("Product differentiation is a feature of:",["Perfect competition","Monopolistic competition","Monopsony","Pure oligopoly"],1,"Brands, packaging, quality: close but not perfect substitutes.",["monopolistic"]),
  mcq("A market with a single buyer is called:",["Monopoly","Duopoly","Monopsony","Oligopoly"],2,"Mono-psony: single buyer.",["monopsony","trap"]),
  mcq("Under perfect competition, the demand curve of a firm is:",["Downward sloping","Perfectly inelastic","Perfectly elastic","Indeterminate"],2,"Horizontal at the market price: the firm can sell any quantity at that price.",["pc"]),
  mcq("Selling costs are NOT incurred under:",["Monopolistic competition","Oligopoly","Perfect competition","All of these"],2,"Products are homogeneous and buyers have perfect knowledge, so advertising is pointless.",["pc"]),
  mcq("A monopolist can fix:",["Both price and quantity","Either price or quantity","Neither","Only the price of substitutes"],1,"Demand decides the other variable.",["monopoly"]),
  mcq("The demand curve of a firm is indeterminate under:",["Monopoly","Oligopoly","Monopolistic competition","Perfect competition"],1,"Sales depend on how rivals react, which the firm can't know in advance.",["oligopoly"]),
  mcq("Which feature ensures only normal profit in the long run under perfect competition?",["Homogeneous product","Free entry and exit","Perfect knowledge","No transport cost"],1,"Supernormal profit attracts entry, losses cause exit.",["pc"]),
  mcq("Indian Railways' passenger service is an example of:",["Oligopoly","Monopoly","Monopolistic competition","Perfect competition"],1,"Single seller, no close substitute for long-distance rail.",["monopoly"]),
  mcq("Demand curve of a firm under monopolistic competition is:",["Less elastic than under monopoly","More elastic than under monopoly","Perfectly elastic","Vertical"],1,"Close substitutes exist, so buyers switch more easily if price rises.",["monopolistic"]),
  mcq("Price discrimination is possible in:",["Perfect competition","Monopoly","Both","Neither"],1,"Needs market power; a price-taker can't discriminate.",["monopoly"]),
  short("Explain any three features of perfect competition.","1. **Very large number of buyers and sellers:** each seller supplies a tiny share of total output and cannot affect price; each buyer's purchase is too small to affect it either. So price is determined by the industry and the firm is a **price-taker**.\n2. **Homogeneous product:** all units are identical, so no seller can charge more than the market price without losing all its buyers.\n3. **Free entry and exit:** firms can join or leave freely, so in the long run supernormal profits are competed away and only **normal profit** is earned.\n\n(Also accepted: perfect knowledge, perfect mobility of factors, no selling costs, no transport cost.)",3),
  short("Distinguish between monopoly and monopolistic competition (any three points).","| Monopoly | Monopolistic competition |\n|---|---|\n| Single seller | Large number of sellers |\n| No close substitutes | Differentiated products, close substitutes |\n| Strong barriers to entry | Free entry and exit |\n| Full control over price | Limited control over price |\n| AR less elastic | AR more elastic |\n| Can earn supernormal profit in LR | Only normal profit in LR |",3),
  short("Why is the demand curve under oligopoly indeterminate?","Under oligopoly there are only a few firms, so they are **interdependent**. When one firm changes its price, its sales depend on how rivals react: they may match the cut, ignore it, or start a price war. Since the firm cannot predict these reactions with certainty, it cannot know the quantity it will sell at each price, so its demand (AR) curve cannot be drawn definitely: it is indeterminate.",3),
 ])
