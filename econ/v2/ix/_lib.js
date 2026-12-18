const C={bg:'#15171e',grid:'#22252f',axis:'#6b6f7d',text:'#ecebe4',mut:'#a3a6b3',y:'#f2d24b',blue:'#7aa7ff',coral:'#ff8f6b',violet:'#b49cff',mint:'#63d9a8',sky:'#5cc8e8',red:'#ff6b81',ghost:'#4a4e5c'};
const NS='http://www.w3.org/2000/svg';
function $(s){return document.querySelector(s)}
function fmt(x,d=1){const r=Math.round(x*10**d)/10**d;return (Object.is(r,-0)?0:r).toString()}
function Plot(el,o){
  const p=Object.assign({w:640,h:340,pad:[16,18,36,46],xt:5,yt:5,ticks:true},o);
  const [pt,pr,pb,pl]=p.pad;
  const svg=document.createElementNS(NS,'svg');svg.setAttribute('viewBox',`0 0 ${p.w} ${p.h}`);svg.style.width='100%';svg.style.display='block';svg.style.maxHeight=(o.maxh||'60vh');el.appendChild(svg);
  const sx=x=>pl+(x-p.x0)/(p.x1-p.x0)*(p.w-pl-pr), sy=y=>p.h-pb-(y-p.y0)/(p.y1-p.y0)*(p.h-pt-pb);
  const mk=(t,a,par)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);par.appendChild(e);return e};
  const st=mk('g',{},svg);
  const nice=(a,b,n)=>{const r=(b-a)/n,m=10**Math.floor(Math.log10(r)),f=r/m,st=(f<1.5?1:f<3?2:f<7?5:10)*m,o=[];for(let v=Math.ceil(a/st)*st;v<=b+1e-9;v+=st)o.push(+v.toFixed(6));return o};
  if(p.ticks){nice(p.x0,p.x1,p.xt).forEach(x=>{mk('line',{x1:sx(x),x2:sx(x),y1:sy(p.y0),y2:sy(p.y1),stroke:C.grid},st);mk('text',{x:sx(x),y:p.h-pb+16,fill:C.mut,'font-size':12,'text-anchor':'middle'},st).textContent=x});
  nice(p.y0,p.y1,p.yt).forEach(y=>{mk('line',{x1:sx(p.x0),x2:sx(p.x1),y1:sy(y),y2:sy(y),stroke:C.grid},st);mk('text',{x:pl-6,y:sy(y)+4,fill:C.mut,'font-size':12,'text-anchor':'end'},st).textContent=y})}
  const y0=Math.max(p.y0,0);
  mk('line',{x1:sx(p.x0),x2:sx(p.x1),y1:sy(y0),y2:sy(y0),stroke:C.axis,'stroke-width':1.5},st);
  mk('line',{x1:sx(p.x0),x2:sx(p.x0),y1:sy(p.y0),y2:sy(p.y1),stroke:C.axis,'stroke-width':1.5},st);
  if(!p.ticks)mk('text',{x:sx(p.x0)-8,y:sy(y0)+16,fill:C.mut,'font-size':13},st).textContent='O';
  if(p.xl)mk('text',{x:sx(p.x1),y:p.h-6,fill:C.mut,'font-size':13,'text-anchor':'end'},st).textContent=p.xl;
  if(p.yl)mk('text',{x:pl+6,y:pt+10,fill:C.mut,'font-size':13},st).textContent=p.yl;
  const clip='c'+Math.random().toString(36).slice(2);
  const defs=mk('defs',{},svg);const cp=mk('clipPath',{id:clip},defs);mk('rect',{x:pl,y:pt-2,width:p.w-pl-pr+2,height:p.h-pt-pb+4},cp);
  const dyn=mk('g',{'clip-path':`url(#${clip})`},svg), top=mk('g',{},svg);
  const api={svg,sx,sy,p,
    clear(){dyn.innerHTML='';top.innerHTML=''},
    pts(pts,col,o={}){const d=pts.map((q,i)=>(i?'L':'M')+sx(q[0]).toFixed(1)+','+sy(q[1]).toFixed(1)).join('');return mk('path',{d,fill:'none',stroke:col,'stroke-width':o.w||2.6,'stroke-dasharray':o.dash||'','stroke-linejoin':'round','stroke-linecap':'round',opacity:o.op??1},dyn)},
    fn(f,col,o={}){const a=o.from??p.x0,b=o.to??p.x1,n=200,ar=[];for(let i=0;i<=n;i++){const x=a+(b-a)*i/n,y=f(x);if(isFinite(y)&&y<p.y1*3&&y>p.y0-(p.y1-p.y0))ar.push([x,y])}return api.pts(ar,col,o)},
    poly(pts,col,op){return mk('polygon',{points:pts.map(q=>sx(q[0])+','+sy(q[1])).join(' '),fill:col,opacity:op??.22},dyn)},
    rect(x0,y0_,x1,y1,col,op){return api.poly([[x0,y0_],[x1,y0_],[x1,y1],[x0,y1]],col,op)},
    band(x0,x1,col,op){return mk('rect',{x:sx(x0),y:sy(p.y1),width:sx(x1)-sx(x0),height:sy(p.y0)-sy(p.y1),fill:col,opacity:op??.07},dyn)},
    vline(x,col,dash,y){return mk('line',{x1:sx(x),x2:sx(x),y1:sy(y??p.y1),y2:sy(Math.max(p.y0,0)),stroke:col||C.mut,'stroke-dasharray':dash??'4 4'},dyn)},
    hline(y,col,dash,x){return mk('line',{x1:sx(p.x0),x2:sx(x??p.x1),y1:sy(y),y2:sy(y),stroke:col||C.mut,'stroke-dasharray':dash??'4 4'},dyn)},
    seg(x1,y1,x2,y2,col,o={}){return mk('line',{x1:sx(x1),y1:sy(y1),x2:sx(x2),y2:sy(y2),stroke:col,'stroke-width':o.w||1.6,'stroke-dasharray':o.dash||'',opacity:o.op??1},dyn)},
    dot(x,y,col,r){return mk('circle',{cx:sx(x),cy:sy(y),r:r||5,fill:col,stroke:C.bg,'stroke-width':2},top)},
    text(x,y,s,col,o={}){const t=mk('text',{x:sx(x)+(o.dx||0),y:sy(y)+(o.dy||0),fill:col||C.text,'font-size':o.size||13,'font-weight':o.bold?700:500,'text-anchor':o.anchor||'start'},top);t.textContent=s;return t},
    // label at the right end of a curve
    lab(f,x,s,col,o={}){const y=f(x);return api.text(x,y,s,col,Object.assign({dx:6,dy:4,bold:1},o))}
  };return api}
// slider helper: mount into #id, calls cb(value)
function slider(el,o,cb){el.innerHTML=`<div class="ctl"><label>${o.label}</label><input type="range" min="${o.min}" max="${o.max}" step="${o.step||1}" value="${o.value}"><span class="val">${o.value}</span></div>`;
  const r=el.querySelector('input'),v=el.querySelector('.val');r.oninput=()=>{v.textContent=o.show?o.show(+r.value):r.value;cb(+r.value)};v.textContent=o.show?o.show(+o.value):o.value;return r}
// note area with lock state
function note(html,lock){const n=$('#note');n.innerHTML=html;n.classList.toggle('lock',!!lock)}
function table(el,head,rows,hi){el.innerHTML='<tr>'+head.map(h=>`<th>${h}</th>`).join('')+'</tr>'+rows.map((r,i)=>`<tr class="${i===hi?'hi':''}">`+r.map(c=>`<td>${c}</td>`).join('')+'</tr>').join('')}
let _told=false;function tell(ok){if(!ok||_told)return;_told=true;try{parent.postMessage({zb:'check',ok:true},'*')}catch(e){}}
