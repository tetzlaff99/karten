// Bildverarbeitung: Kanten finden, gerade ziehen, Helligkeit, Name lesen
const leinwand=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
function grau(src,x,y,w,h,zw){const zh=Math.round(h*zw/w),c=leinwand(zw,zh),g=c.getContext('2d',{willReadFrequently:true});g.drawImage(src,x,y,w,h,0,0,zw,zh);const d=g.getImageData(0,0,zw,zh).data,o=new Float32Array(zw*zh);for(let i=0;i<o.length;i++)o[i]=d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11;return{o,w:zw,h:zh,d}}
function schaerfe({o,w,h}){let s=0,q=0,n=0;for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,l=4*o[i]-o[i-1]-o[i+1]-o[i-w]-o[i+w];s+=l;q+=l*l;n++}return q/n-(s/n)**2}
// Sucht die vier Kartenkanten nahe am Rahmen r (in Pixeln von src). Gibt Ecken oder null zurück.
function ecken(src,sw,sh,r,nah=70){
  const rand=.13,x0=Math.max(0,r.x-r.w*rand),y0=Math.max(0,r.y-r.h*rand),x1=Math.min(sw,r.x+r.w*(1+rand)),y1=Math.min(sh,r.y+r.h*(1+rand));
  const b=grau(src,x0,y0,x1-x0,y1-y0,300),f=300/(x1-x0),L=(r.x-x0)*f,T=(r.y-y0)*f,R=L+r.w*f,B=T+r.h*f,tx=r.w*f*.12,ty=r.h*f*.1;
  // Farbunterschied statt Helligkeit, damit auch grün gegen grau als Kante zählt
  const ix=(x,y)=>4*(Math.min(b.h-1,Math.max(0,Math.round(y)))*b.w+Math.min(b.w-1,Math.max(0,Math.round(x)))),farb=(i,j)=>Math.max(Math.abs(b.d[i]-b.d[j]),Math.abs(b.d[i+1]-b.d[j+1]),Math.abs(b.d[i+2]-b.d[j+2]),Math.abs((b.d[i]-b.d[i+1])-(b.d[j]-b.d[j+1])),Math.abs((b.d[i+1]-b.d[i+2])-(b.d[j+1]-b.d[j+2])));
  // je Seite bis zu drei Kandidaten-Geraden: Kartenrand, Hüllenrand oder Bildrahmen
  const seite=(fest,tief,von,bis,senk,richt)=>{const pkt=[];
    for(let i=0;i<30;i++){const p=von+(bis-von)*(.1+.8*i/29);let max=0;const g=[];
      for(let d=-tief;d<=tief;d++){const q=fest+richt*d;let s=0;for(const k of[-2,0,2])s+=senk?farb(ix(q+2,p+k),ix(q-2,p+k)):farb(ix(p+k,q+2),ix(p+k,q-2));s/=3;g.push(s);if(s>max)max=s}
      if(max<9)continue;for(let j=1;j<g.length-1;j++)if(g[j]>Math.max(8,max*.22)&&g[j]>=g[j-1]&&g[j]>g[j+1])pkt.push([p,fest+richt*(j-tief),i,Math.min(1,g[j]/26)])}
    const ger=[];for(let i=0;i<pkt.length;i+=1)for(let j=i+1;j<pkt.length;j+=1){if(pkt[j][2]-pkt[i][2]<12)continue;const m=(pkt[j][1]-pkt[i][1])/(pkt[j][0]-pkt[i][0]);if(Math.abs(m)>.14)continue;const n=pkt[i][1]-m*pkt[i][0];let t=0,z=0,l=-1;for(const q of pkt)if(q[2]!==l&&Math.abs(m*q[0]+n-q[1])<1.7){z++;t+=.35+.65*q[3];l=q[2]}if(z>=15)ger.push({m,n,t})}
    ger.sort((a,b)=>b.t-a.t);const w=[],mi=(von+bis)/2;for(const g of ger){if(w.every(x=>Math.abs(x.m*mi+x.n-g.m*mi-g.n)>4)){w.push(g);if(w.length>3)break}}return w};
  const l=seite(L,tx,T,B,true,1),re=l.length?seite(R,tx,T,B,true,-1):[],o=re.length?seite(T,ty,L,R,false,1):[],u=o.length?seite(B,ty,L,R,false,-1):[];
  const s=(v,w)=>{const y=(w.m*v.n+w.n)/(1-w.m*v.m);return[(v.m*y+v.n)/f+x0,y/f+y0]},d=(a,c)=>Math.hypot(a[0]-c[0],a[1]-c[1]);let best=null;const soll=rechteck(r);
  for(const a of l)for(const b of re)for(const c of o)for(const g of u){const e=[s(a,c),s(b,c),s(b,g),s(a,g)],br=(d(e[0],e[1])+d(e[3],e[2]))/2,ho=(d(e[0],e[3])+d(e[1],e[2]))/2,v=ho/br;if(v<1.3||v>1.5)continue;const t=a.t+b.t+c.t+g.t-Math.abs(v-1.4)*160-Math.abs(a.m-b.m)*120-Math.abs(c.m-g.m)*120+br*f*.05-soll.reduce((n,p,i)=>n+d(p,e[i]),0)/r.w*nah;if(!best||t>best.t)best={e,t}}
  return best&&best.t>52?best:null}
function gerade(src,e,W=640,H=896){ // Perspektive entzerren
  const xs=e.map(p=>p[0]),ys=e.map(p=>p[1]),x0=Math.floor(Math.min(...xs)),y0=Math.floor(Math.min(...ys)),w=Math.ceil(Math.max(...xs))-x0+2,h=Math.ceil(Math.max(...ys))-y0+2;
  const f=Math.min(1,1400/w),q=leinwand(Math.round(w*f),Math.round(h*f)),g=q.getContext('2d',{willReadFrequently:true});g.drawImage(src,x0,y0,w,h,0,0,q.width,q.height);
  const S=g.getImageData(0,0,q.width,q.height).data,[A,B,C,D]=e.map(p=>[(p[0]-x0)*f,(p[1]-y0)*f]);
  const dx1=B[0]-C[0],dx2=D[0]-C[0],sx=A[0]-B[0]+C[0]-D[0],dy1=B[1]-C[1],dy2=D[1]-C[1],sy=A[1]-B[1]+C[1]-D[1],n=dx1*dy2-dx2*dy1,G=(sx*dy2-dx2*sy)/n,I=(dx1*sy-sx*dy1)/n;
  const a=B[0]-A[0]+G*B[0],b=D[0]-A[0]+I*D[0],d=B[1]-A[1]+G*B[1],k=D[1]-A[1]+I*D[1];
  const c=leinwand(W,H),z=c.getContext('2d'),o=z.createImageData(W,H),O=o.data,hist=new Uint32Array(256);
  for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i+=4){const u=(x+.5)/W,v=(y+.5)/H,t=G*u+I*v+1,px=Math.max(0,Math.min(q.width-1.01,(a*u+b*v+A[0])/t)),py=Math.max(0,Math.min(q.height-1.01,(d*u+k*v+A[1])/t)),X=px|0,Y=py|0,fx=px-X,fy=py-Y,j=(Y*q.width+X)*4,m=j+q.width*4;
    for(let r=0;r<3;r++)O[i+r]=(S[j+r]*(1-fx)+S[j+4+r]*fx)*(1-fy)+(S[m+r]*(1-fx)+S[m+4+r]*fx)*fy;O[i+3]=255;hist[(O[i]*.3+O[i+1]*.59+O[i+2]*.11)|0]++}
  let lo=0,hi=255,s=0;const N=W*H*.006;while((s+=hist[lo])<N&&lo<60)lo++;s=0;while((s+=hist[hi])<N&&hi>150)hi--;lo*=.8;const ga=Math.min(1.45,250/(hi-lo));
  for(let i=0;i<O.length;i+=4)for(let r=0;r<3;r++)O[i+r]=(O[i+r]-lo)*ga;z.putImageData(o,0,0);return c}
const rechteck=r=>[[r.x,r.y],[r.x+r.w,r.y],[r.x+r.w,r.y+r.h],[r.x,r.y+r.h]];
function ausFoto(bild,w,h){let best=null,groß=null;for(const f of[1,.94,.88,.82,.76,.7,.64,.58,.52,.46]){const rw=Math.min(w,h*5/7)*f,rh=rw*1.4,r={x:(w-rw)/2,y:(h-rh)/2,w:rw,h:rh};groß??=r;const e=ecken(bild,w,h,r,25);if(e&&(!best||e.t>best.t))best=e}const e=best?best.e:rechteck(groß);return{c:gerade(bild,e),e,ok:!!best}}

let leser;
const holeLeser=()=>leser??=(async()=>{await new Promise((ja,nein)=>{if(self.Tesseract)return ja();const s=document.createElement('script');s.src='tesseract.min.js';s.onload=ja;s.onerror=nein;document.head.append(s)});
  const u=f=>new URL(f,document.baseURI).href,w=await Tesseract.createWorker('eng',1,{workerPath:u('worker.min.js'),corePath:u('tesseract-core-simd-lstm.wasm.js'),langPath:u('.').replace(/\/$/,''),gzip:true});
  await w.setParameters({tessedit_pageseg_mode:'11'});return w})().catch(f=>{leser=null;throw f});
const glatt=s=>s.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]+/g,m=>/[-\s/]/.test(m)?' ':'').trim();
function abstand(a,b){if(Math.abs(a.length-b.length)>2)return 9;let v=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const n=[i];for(let j=1;j<=b.length;j++)n[j]=Math.min(n[j-1]+1,v[j]+1,v[j-1]+(a[i-1]===b[j-1]?0:1));v=n}return v[b.length]}
function zuordnen(text){ // gelesener Text -> passende Karten, beste zuerst
  const w=glatt(text.replace(/\n/g,' ')).split(/\s+/).filter(x=>x.length>1),paare=w.slice(0,-1).map((x,i)=>x+w[i+1]),alle=[...new Set([...w,...paare])],satz=' '+w.join(' ')+' ';
  const aehn=t=>{let b=0;for(const x of alle){const d=abstand(t,x),s=1-d/Math.max(t.length,x.length);if(s>b)b=s}return b};
  const namen=new Map;for(const c of saisonKarten())if(c.art!=='kombi'&&!namen.has(c.p)){const t=glatt(c.p).split(/\s+/).filter(x=>!/^(jr|sr|ii|iii|iv)$/.test(x)&&x.length>1);let s=0,l=0,min=1;for(const x of t){const a=aehn(x);min=Math.min(min,a);s+=a*a*x.length;l+=x.length}namen.set(c.p,l?s/l-(min<.6?.3:0):0)}
  const ord=[...namen].filter(x=>x[1]>.5).sort((a,b)=>b[1]-a[1]).slice(0,4);
  return ord.flatMap(([p,s])=>saisonKarten().filter(c=>c.p===p).map(c=>{const i=c.s!=='base'&&INSERTS.find(x=>x[0]===c.s);return{c,s:s+(i?(i[2].split(' ').every(z=>satz.includes(z))?.05:-.2):0)}})).sort((a,b)=>b.s-a.s)}
const gedreht=(c,g)=>{const q=leinwand(c.height,c.width),x=q.getContext('2d');x.translate(q.width/2,q.height/2);x.rotate(g*Math.PI/2);x.drawImage(c,-c.width/2,-c.height/2);return q};
function streifen(c,th,von=.74,bis=.96,hoch=260){ // Namenszeile unten ausschneiden, weiße Schrift schwarz auf weiß stellen
  const sh=c.height*(bis-von),f=hoch/sh,z=leinwand(Math.round(c.width*f),hoch),g=z.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.drawImage(c,0,c.height*von,c.width,sh,0,0,z.width,z.height);
  if(th){const d=g.getImageData(0,0,z.width,z.height),a=d.data;for(let i=0;i<a.length;i+=4)a[i]=a[i+1]=a[i+2]=255-Math.max(0,Math.min(255,(Math.min(a[i],a[i+1],a[i+2])-th)*4));g.putImageData(d,0,0)}return z}
// Liest den Namen. Querformat-Karten stecken gedreht im Rahmen, deshalb werden drei Lagen probiert.
async function lesen(c){const w=await holeLeser(),lage=[{g:0,c},{g:-1},{g:1}];let best={l:[],g:0};
  const los=async(x,psm,bild)=>{await w.setParameters({tessedit_pageseg_mode:psm});const l=zuordnen((await w.recognize(bild)).data.text);if(l.length&&(!best.l.length||l[0].s>best.l[0].s+.01))best={l,g:x.g};return best.l[0]?.s>.93};
  for(const runde of[[['6',150],['11',150]],[['6',0],['11',120],['6',180]]])for(const x of lage){x.c??=gedreht(c,x.g);for(const [psm,th] of runde)if(await los(x,psm,streifen(x.c,th)))return best}
  if(!best.l.length)for(const x of lage){const z=leinwand(x.c.width*1.5|0,x.c.height*1.5|0);z.getContext('2d').drawImage(x.c,0,0,z.width,z.height);if(await los(x,'11',z))break}
  return best}
