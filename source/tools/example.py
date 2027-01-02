import json
ix = r'''<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;background:#15171e;color:#ecebe4;font:14px/1.5 Inter,system-ui,sans-serif}
.w{display:grid;grid-template-columns:1fr 230px;gap:14px;padding:12px}
svg{width:100%;height:auto;display:block}
label{display:block;margin:10px 0 2px;color:#a3a6b3;font-size:13px}
input[type=range]{width:100%;accent-color:#f2d24b}
.card{background:#1c1f29;border:1px solid #2a2e3b;border-radius:12px;padding:12px}
.big{font:800 26px Inter,system-ui;letter-spacing:-.02em}
.say{margin-top:10px;padding:10px;border-radius:10px;background:#2f2b17;color:#f2d24b;font-weight:600}
button{margin-top:10px;background:#232736;color:#ecebe4;border:1px solid #383d4d;border-radius:8px;padding:6px 10px;cursor:pointer}
@media(max-width:560px){.w{grid-template-columns:1fr}}
</style></head><body><div class="w"><svg id="g" viewBox="0 0 420 300"></svg><div>
<div class="card"><div style="color:#a3a6b3;font-size:12px">Equilibrium</div><div class="big" id="eq"></div><div id="say" class="say"></div></div>
<label>Demand shifter (income, tastes) <b id="dv"></b></label><input id="d" type="range" min="-30" max="30" value="0">
<label>Supply shifter (costs, tech) <b id="sv"></b></label><input id="s" type="range" min="-30" max="30" value="0">
<button id="r">Reset</button></div></div>
<script>
const g=document.getElementById('g'),d=document.getElementById('d'),s=document.getElementById('s');
const X=q=>40+q*3.6,Y=p=>262-p*2.5;
function draw(){const a=100+ +d.value, b=10- +s.value*0.5; // Qd = a - P ; Qs = P - b  => P* = (a+b)/2
 const P=(a+b)/2, Q=a-P;
 let h='';for(let i=1;i<=6;i++)h+=`<line x1="40" x2="400" y1="${Y(i*16)}" y2="${Y(i*16)}" stroke="#2a2e3b"/>`;
 h+=`<path d="M40 262H400M40 262V8" stroke="#6c7080" fill="none"/>`;
 h+=`<line x1="${X(0)}" y1="${Y(a)}" x2="${X(a)}" y2="${Y(0)}" stroke="#7aa7ff" stroke-width="3"/><text x="${Math.min(X(a)-6,392)}" y="${Y(4)}" fill="#7aa7ff" font-weight="700">D</text>`;
 h+=`<line x1="${X(0)}" y1="${Y(b)}" x2="${X(100)}" y2="${Y(100+b)}" stroke="#ff8f6b" stroke-width="3"/><text x="${X(96)}" y="${Math.max(Y(100+b)+16,16)}" fill="#ff8f6b" font-weight="700">S</text>`;
 h+=`<line x1="${X(Q)}" y1="${Y(P)}" x2="${X(Q)}" y2="262" stroke="#f2d24b" stroke-dasharray="4 4"/><line x1="40" y1="${Y(P)}" x2="${X(Q)}" y2="${Y(P)}" stroke="#f2d24b" stroke-dasharray="4 4"/><circle cx="${X(Q)}" cy="${Y(P)}" r="7" fill="#f2d24b"/>`;
 h+=`<text x="400" y="286" fill="#6c7080" text-anchor="end" font-size="12">Quantity</text><text x="34" y="16" fill="#6c7080" text-anchor="end" font-size="12">Price</text>`;
 g.innerHTML=h;document.getElementById('eq').textContent=`P = ₹${P.toFixed(0)} · Q = ${Q.toFixed(0)}`;
 document.getElementById('dv').textContent=d.value;document.getElementById('sv').textContent=s.value;
 const dd=+d.value,ss=+s.value;let t='Both curves at home. Price and quantity chill.';
 if(dd>0&&ss==0)t='Demand up: price ↑ and quantity ↑. Classic.';if(dd<0&&ss==0)t='Demand down: price ↓ and quantity ↓.';
 if(ss>0&&dd==0)t='Supply up: price ↓ but quantity ↑. Cheaper and more stuff.';if(ss<0&&dd==0)t='Supply down: price ↑ and quantity ↓. Ouch.';
 if(dd&&ss)t='Both moved: one of P or Q is now “depends on which shift is bigger”. Examiners love this.';
 document.getElementById('say').textContent=t;}
d.oninput=s.oninput=draw;document.getElementById('r').onclick=()=>{d.value=0;s.value=0;draw()};addEventListener('resize',draw);draw();
</script></body></html>'''
m = {"zb":1,"id":"example-demand-supply","board":"Any","class":"XI","subject":"Economics (example)","title":"Example: Demand and supply in 10 minutes","version":"1.0",
 "about":"A tiny example module. Steal its shape for your own: one lesson with a draggable diagram, a comparison table, mug cards, a glossary and four kinds of questions.",
 "syllabus":[{"unit":"Market equilibrium","marks":6,"text":"Meaning of equilibrium; effect of shifts in demand and supply on equilibrium price and quantity.","in_module":True}],
 "priorities":[{"topic":"Shifts in demand and supply","chapter":"eq","marks":"4-6","level":"high","why":"Shows up with a diagram almost every year. Draw the old and new curves, label E1 and E2."}],
 "glossary":[{"term":"Equilibrium","aliases":["equilibrium price"],"def":"The price where quantity demanded equals quantity supplied, so nobody has a reason to change anything.","md":"**Equilibrium** is the price at which quantity demanded equals quantity supplied. At any other price there's a surplus or a shortage that pushes price back."},
             {"term":"Shift in demand","def":"The whole demand curve moves because something other than the good's own price changed (income, tastes, prices of related goods).","md":"A **shift in demand** happens when a factor *other than the good's own price* changes. The whole curve moves right (increase) or left (decrease)."}],
 "chapters":[{"id":"eq","title":"Market equilibrium","unit":"Market equilibrium","marks":6,"priority":"high","syllabus":"Meaning of equilibrium; effect of shifts in demand and supply on equilibrium price and quantity.",
   "lessons":[{"id":"shifts","title":"Shifts, and what they do to P and Q","minutes":8,"covers":["Meaning of equilibrium","effect of shifts in demand and supply on equilibrium price and quantity"],"blocks":[
     {"type":"screen","title":"What moves the price?"},
     {"type":"callout","tone":"tip","md":"tl;dr: drag the sliders. Whatever moves, the yellow dot tells you the new price and quantity. That's literally the whole chapter."},
     {"type":"predict","stem":"Incomes rise and the good is normal. Before you touch anything: what happens to the price?","options":["It rises","It falls","Nothing, price is stubborn"],"answer":0,"feedback":["Yep. More buyers, same stuff, so the price climbs.","That would need supply to grow, and nobody built a new factory.","Price is a lot of things, but stubborn it is not."],"reveal":"Demand shifts right, so P and Q both go up. Now drag the slider and check yourself."},
     {"type":"interactive","title":"Shift demand and supply, watch the equilibrium move","height":360,"html":ix},
     {"type":"screen","title":"The four cases, and the classic trap"},
     {"type":"table","head":["What happens","Price","Quantity"],"rows":[["Demand increases","↑","↑"],["Demand decreases","↓","↓"],["Supply increases","↓","↑"],["Supply decreases","↑","↓"]]},
     {"type":"callout","tone":"trap","md":"A change in the good's **own price** is a movement *along* the curve, not a shift. Write \"shift\" for that and you lose the mark. But noooooo, everyone still does it."},
     {"type":"mcq","stem":"The price of tea itself falls. What happens to the demand curve for tea?","options":["It shifts right","No shift, it's a movement along it","It shifts left"],"answer":1,"feedback":["Classic trap. Own price never shifts the curve.","Correct. Own price slides you along the curve.","Own price changes move you along the curve, not the curve itself."],"solution":"Only factors other than the good's own price shift the curve."},
     {"type":"steps","title":"Drawing it in the exam","steps":["Draw D and S, mark E1, P1, Q1.","Draw the new curve (D2 or S2) parallel to the old one.","Mark E2, P2, Q2 and draw arrows showing the change.","Write one line: what shifted, why, and what happened to P and Q."]}]}],
   "mug":[{"q":"Define equilibrium price","a":"The price at which quantity demanded equals quantity supplied."},{"q":"Shift in demand","a":"A movement of the entire demand curve due to a change in a factor other than the good's own price."}],
   "questions":[
     {"id":"eq-q01","kind":"mcq","marks":1,"stem":"Income rises and the good is normal. What happens?","options":["P ↑, Q ↑","P ↓, Q ↑","P ↑, Q ↓","Nothing"],"answer":0,"feedback":["Right: demand shifts right, both go up.","That's what a supply increase does, not demand.","Price and quantity never move opposite ways when only demand shifts.","Something definitely happens. Income moved demand."],"solution":"**How to solve:** decide which curve moves (income → demand), which way (normal good → right), then read P and Q.\n\nDemand shifts right, so price and quantity both rise.","tags":["demand shift"],"concept_tags":["demand shift"],"expected_latency_ms":25000,"source":"Original"},
     {"id":"eq-q02","kind":"numerical","marks":2,"stem":"Qd = 100 − P and Qs = P − 10. Find the equilibrium price.","answer":55,"unit":"₹","solution":"**How to solve:** set Qd = Qs.\n\n100 − P = P − 10 → 2P = 110 → **P = 55**.","tags":["equilibrium"],"concept_tags":["equilibrium"],"expected_latency_ms":60000,"source":"Original"},
     {"id":"eq-q03","kind":"short","marks":2,"stem":"Distinguish between a movement along the demand curve and a shift in demand.","solution":"**How to solve:** one line each, plus the cause.\n\n- Movement along: caused by a change in the good's own price.\n- Shift: caused by any other factor (income, tastes, related prices); the whole curve moves.","tags":["demand shift"],"concept_tags":["demand shift"],"expected_latency_ms":90000,"source":"Original"},
     {"id":"eq-q04","kind":"long","marks":4,"stem":"With a diagram, explain the effect of an increase in supply on equilibrium price and quantity.","solution":"**How to solve:** diagram first (2 marks), then 3 lines of explanation.\n\n1. Draw D and S1, mark E1.\n2. S shifts right to S2: at P1 there is excess supply.\n3. Sellers cut prices until new equilibrium E2.\n4. Price falls (P2 < P1), quantity rises (Q2 > Q1).","tags":["supply shift"],"concept_tags":["supply shift"],"expected_latency_ms":240000,"source":"Original"}]}]}
json.dump(m, open('assets/example-demand-supply.zbmod.json','w'), ensure_ascii=False, indent=1)
print('ok')
