const C={y:'#e8c547',bg:'#101010',grid:'#20242f',axis:'#6b7285',text:'#e3e6ee',mut:'#8d94a7',a:'#7cc4ff',b:'#ffa46b',c:'#7ee2a0',d:'#d69cff',e:'#ffd166',r:'#ff6b81'};
const NS='http://www.w3.org/2000/svg';
function Plot(el,o){
  const p=Object.assign({w:460,h:300,pad:[14,14,34,42],xt:5,yt:5},o);
  const [pt,pr,pb,pl]=p.pad;
  const svg=document.createElementNS(NS,'svg');svg.setAttribute('viewBox',`0 0 ${p.w} ${p.h}`);svg.style.width='100%';svg.style.display='block';el.appendChild(svg);
  const sx=x=>pl+(x-p.x0)/(p.x1-p.x0)*(p.w-pl-pr), sy=y=>p.h-pb-(y-p.y0)/(p.y1-p.y0)*(p.h-pt-pb);
  const mk=(t,a,par)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);par.appendChild(e);return e};
  const st=mk('g',{},svg);
  for(let i=0;i<=p.xt;i++){const x=p.x0+(p.x1-p.x0)*i/p.xt;mk('line',{x1:sx(x),x2:sx(x),y1:sy(p.y0),y2:sy(p.y1),stroke:C.grid},st);mk('text',{x:sx(x),y:p.h-pb+14,fill:C.mut,'font-size':10,'text-anchor':'middle'},st).textContent=+x.toFixed(1)}
  for(let i=0;i<=p.yt;i++){const y=p.y0+(p.y1-p.y0)*i/p.yt;mk('line',{x1:sx(p.x0),x2:sx(p.x1),y1:sy(y),y2:sy(y),stroke:C.grid},st);mk('text',{x:pl-5,y:sy(y)+3,fill:C.mut,'font-size':10,'text-anchor':'end'},st).textContent=+y.toFixed(1)}
  mk('line',{x1:sx(p.x0),x2:sx(p.x1),y1:sy(Math.max(p.y0,0)),y2:sy(Math.max(p.y0,0)),stroke:C.axis,'stroke-width':1.4},st);
  mk('line',{x1:sx(p.x0),x2:sx(p.x0),y1:sy(p.y0),y2:sy(p.y1),stroke:C.axis,'stroke-width':1.4},st);
  if(p.xl)mk('text',{x:sx(p.x1),y:p.h-4,fill:C.text,'font-size':11,'text-anchor':'end'},st).textContent=p.xl;
  if(p.yl)mk('text',{x:pl+4,y:pt+8,fill:C.text,'font-size':11},st).textContent=p.yl;
  const clip='c'+Math.random().toString(36).slice(2);
  const defs=mk('defs',{},svg);const cp=mk('clipPath',{id:clip},defs);mk('rect',{x:pl,y:pt,width:p.w-pl-pr,height:p.h-pt-pb},cp);
  const dyn=mk('g',{'clip-path':`url(#${clip})`},svg), top=mk('g',{},svg);
  const api={svg,sx,sy,p,
    clear(){dyn.innerHTML='';top.innerHTML=''},
    pts(pts,col,o={}){const d=pts.map((q,i)=>(i?'L':'M')+sx(q[0]).toFixed(1)+','+sy(q[1]).toFixed(1)).join('');return mk('path',{d,fill:'none',stroke:col,'stroke-width':o.w||2.4,'stroke-dasharray':o.dash||'','stroke-linejoin':'round','stroke-linecap':'round',opacity:o.op||1},dyn)},
    fn(f,col,o={}){const a=o.from??p.x0,b=o.to??p.x1,n=160,ar=[];for(let i=0;i<=n;i++){const x=a+(b-a)*i/n,y=f(x);if(isFinite(y))ar.push([x,y])}return api.pts(ar,col,o)},
    poly(pts,col,op){return mk('polygon',{points:pts.map(q=>sx(q[0])+','+sy(q[1])).join(' '),fill:col,opacity:op??.25},dyn)},
    band(x0,x1,col,op){return mk('rect',{x:sx(x0),y:sy(p.y1),width:sx(x1)-sx(x0),height:sy(p.y0)-sy(p.y1),fill:col,opacity:op??.08},dyn)},
    vline(x,col,dash){return mk('line',{x1:sx(x),x2:sx(x),y1:sy(p.y0),y2:sy(p.y1),stroke:col||C.mut,'stroke-dasharray':dash??'4 4'},dyn)},
    hline(y,col,dash){return mk('line',{x1:sx(p.x0),x2:sx(p.x1),y1:sy(y),y2:sy(y),stroke:col||C.mut,'stroke-dasharray':dash??'4 4'},dyn)},
    seg(x1,y1,x2,y2,col,o={}){return mk('line',{x1:sx(x1),y1:sy(y1),x2:sx(x2),y2:sy(y2),stroke:col,'stroke-width':o.w||1.5,'stroke-dasharray':o.dash||''},dyn)},
    dot(x,y,col,r){return mk('circle',{cx:sx(x),cy:sy(y),r:r||4.5,fill:col,stroke:C.bg,'stroke-width':1.5},top)},
    text(x,y,s,col,o={}){const t=mk('text',{x:sx(x)+(o.dx||0),y:sy(y)+(o.dy||0),fill:col||C.text,'font-size':o.size||11,'font-weight':o.bold?700:500,'text-anchor':o.anchor||'start'},top);t.textContent=s;return t}
  };return api}
function $(s){return document.querySelector(s)}
function fmt(x,d=1){return (Math.round(x*10**d)/10**d).toString()}
