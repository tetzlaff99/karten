const $=(s,e=document)=>e.querySelector(s),$$=(s,e=document)=>[...e.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';');
const VORSCHAU=!!window.claude||/claude/.test(location.hostname)||/[?&]vorschau/.test(location.search);
const GH=window.GH_API||'https://api.github.com';

/* ---------- Speicher auf dem Gerät ---------- */
const db=new Promise(r=>{try{const q=indexedDB.open('karten-ordner',1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>r(q.result);q.onerror=()=>r(null)}catch{r(null)}});
const ram={};
const hol=async k=>{const d=await db;return k in ram?ram[k]:d?new Promise(r=>{const q=d.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>r(q.result);q.onerror=()=>r()}):undefined};
const leg=async(k,v)=>{const d=await db;if(!d){ram[k]=v;return}return new Promise((r,n)=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=()=>r();t.onerror=()=>{ram[k]=v;n(t.error)}})};

/* ---------- Zustand ---------- */
let S={v:1,e:{'s-mcmillan':{id:'s-mcmillan',karte:'base-187',var:'independence',ser:5,anz:1,u:1},'s-jaguars':{id:'s-jaguars',karte:'base-274',var:'greenfootball',ser:42,anz:1,u:1}}};
let P={stand:null,kurs:null,w:{}},E={waehrung:'eur',sort:'nr'},akt='base',seite=0,filter='alle';
let jahr=SAISONS.at(-1);
const saisonKarten=()=>KARTEN.filter(k=>k.j===jahr);
const eintraege=()=>Object.values(S.e).filter(x=>!x.del),jahrVon=e=>e.karte?K[e.karte]?.j:e.j||2026,meine=()=>eintraege().filter(e=>jahrVon(e)===jahr);
function info(e){ // alles Anzeigbare zu einem Eintrag
  const k=e.karte?K[e.karte]:null,x=e.eigen||{},v=k&&varianten(k).find(v=>v.k===e.var);
  return{k:k||{id:null,s:'extra',nr:x.nr||'',p:x.p||'Eigene Karte',t:x.t||'NFL',art:''},v:v||{k:e.var,n:x.vn||'Andere Variante',run:+x.run||0,f:'#9fb6c8'},serie:k?(k.s==='base'?'Base':INSERTS.find(i=>i[0]===k.s)[1]):x.serie||'Eigene'}}
// Ausgewertete Preise kommen aus der Nachtabfrage. Neue Karten bekommen sofort einen vorläufigen Wert.
const vorlaeufig=(k,v)=>{if(!k||!v)return null;const B=P.b?.[k.j],u=v.run?anker(v.run,k,B):paket(k,v.k,B,P.m?.[k.j]?.satz||1);return u?{u,n:0,a:v.run?'m':'g'}:null};
const nachfrage=k=>{const s=staerke(k,P.b?.[k.j]);return s>=10?'sehr hoch':s>=4?'hoch':s>=1.9?'über dem Schnitt':s>=.9?'normal':'gering'};
const wertUsd=e=>{if(!e.karte||e.var==='andere')return null;const w=P.w[e.karte+'~'+e.var],k=K[e.karte];return w&&(w.r===16||w.r===12&&w.n&&w.a==='v')?w:vorlaeufig(k,k&&varianten(k).find(v=>v.k===e.var))||w||null};
const geld=u=>{const eur=E.waehrung==='eur'&&P.kurs,x=eur?u*P.kurs:u;return new Intl.NumberFormat('de-DE',{style:'currency',currency:eur?'EUR':'USD',maximumFractionDigits:x>=100?0:2,minimumFractionDigits:x>=100?0:2}).format(x)};
const bezug=e=>{const i=info(e);return(i.v.k==='base'?'':i.v.n.replace(/ \/2026$/,''))+(i.v.run?` ${e.ser||'?'}/${i.v.run}`:'')||i.serie};
const text=e=>{const i=info(e);return[i.serie,i.v.k==='base'?'':i.v.n.replace(/ \/2026$/,'')].filter(Boolean).join(', ')+(i.v.run?` ${e.ser||'?'}/${i.v.run}`:'')};
function aendern(e){e.u=Date.now();S.e[e.id]=e;leg('sammlung',S).catch(()=>toast('Der Speicher auf dem Gerät ist voll. Bitte Abgleich prüfen.'));zeig();spaeter()}
let tt;function toast(t){const o=$('#toast');o.textContent=t;try{o.hidePopover()}catch{}try{o.showPopover()}catch{}clearTimeout(tt);tt=setTimeout(()=>{try{o.hidePopover()}catch{}},3200)}

/* ---------- Bilder ---------- */
const urls=new Map,laden=new Map;
const fname=(e,s)=>`${e.id}-${s}-${e[s==='v'?'foto':'rueck']}`;
async function bild(e,s='v'){const n=e[s==='v'?'foto':'rueck']&&fname(e,s);if(!n)return null;if(urls.has(n))return urls.get(n);
  if(!laden.has(n))laden.set(n,(async()=>{let b=await hol('bild-'+n);if(!b&&V.token)try{const r=await gh(`/contents/fotos/${n}.jpg`,{roh:1});if(r.ok){b=await r.arrayBuffer();await leg('bild-'+n,b).catch(()=>{})}}catch{}
    laden.delete(n);if(!b)return null;const u=URL.createObjectURL(new Blob([b],{type:'image/jpeg'}));urls.set(n,u);return u})());return laden.get(n)}
async function sichere(e,s,c){const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.86));e[s==='v'?'foto':'rueck']=Date.now();const n=fname(e,s);await leg('bild-'+n,await b.arrayBuffer());urls.set(n,URL.createObjectURL(b));const h=await hol('hoch')||[];h.push(n);await leg('hoch',h)}

function karteHtml(k,v,e,s='v'){const t=TEAMS[k.t]||TEAMS.NFL,n=k.p.replace(/ (Jr\.|Sr\.|II|III|IV)$/,'\u00a0$1').split(' ');const nach=n.length>1?n.pop():'',vor=nach?n.join(' '):'';
  const f=e&&e[s==='v'?'foto':'rueck']?fname(e,s):'';
  return`<div class="k${v&&v.k!=='base'?' folie':''}" style="--a:${t[1]};--b:${t[2]};--r:${v?v.f:'#e9e8e4'}"${f?` data-b="${esc(e.id)}|${s}"`:''}>${f&&urls.has(f)?`<img src="${urls.get(f)}" alt="">`:`<div class="f"><div class="tm">${k.t}</div><div class="nr${k.nr.length>3?' lang':''}">${esc(k.nr)}</div>${k.art==='rc'?'<div class="rc">RC</div>':''}<div class="nm">${esc(vor)}<b>${esc(nach||n.join(' '))}</b></div></div>`}</div>`}
function nachladen(w){for(const o of $$('[data-b]',w)){if($('img',o))continue;const [id,s]=o.dataset.b.split('|');const e=S.e[id];if(e)bild(e,s).then(u=>{if(u&&o.isConnected&&!$('img',o))o.innerHTML=`<img src="${u}" alt="">`})}}

/* ---------- Ordner ---------- */
const nrSort=(a,b)=>KARTEN.indexOf(a.k)-KARTEN.indexOf(b.k);
function ordnerListe(){const e=meine(),INS=INSERTS.filter(i=>i.j===jahr),h=new Map;for(const x of e){const i=info(x);if(i.k.s==='base'&&!i.v.run&&x.var!=='base'&&x.var!=='andere')h.set(x.var,1)}
  const serien=new Set(e.map(x=>info(x).k.s));
  return[['Sammlung',[['base','Base-Set']]],['Deine Insert-Serien',INS.filter(i=>serien.has(i[0])).map(i=>['ins:'+i[0],i[1]])],
  ['Besondere Karten',[['limit','Limitierte Karten'],...(e.some(x=>!x.karte||x.var==='andere')?[['extra','Autogramme & Sonderkarten']]:[])]],
  ['Weitere Insert-Serien',INS.filter(i=>!serien.has(i[0])).map(i=>['ins:'+i[0],i[1]])],['Varianten einzeln',VAR.filter(v=>h.has(v.k)).map(v=>['var:'+v.k,v.n])]]}
// Beim Blättern folgt auf die letzte Seite eines Ordners die erste des nächsten, in der Reihenfolge der Auswahl
const reihe=()=>ordnerListe().slice(0,4).flatMap(g=>g[1].map(x=>x[0])).filter(o=>o!=='limit'||meine().some(x=>info(x).v.run>0));
// Im selben Fach steckt die besondere Variante vorn und die normale Karte dahinter
const vorn=(a,b)=>(a.var==='base')-(b.var==='base')||!!b.foto-!!a.foto;
const kurz=v=>v.n.replace(/ \(.*| Foil$/g,'');
function faecher(o){const e=meine(),nach={};for(const x of e)if(x.karte)(nach[x.karte]??=[]).push(x);
  if(o==='limit'||o==='extra')return e.filter(x=>o==='limit'?info(x).v.run>0:!x.karte||x.var==='andere').sort((a,b)=>nrSort(info(a),info(b))).map(x=>({k:info(x).k,e:x,da:true,anz:x.anz}));
  const ist=o.startsWith('var:')?x=>x.var===o.slice(4):x=>!info(x).v.run&&x.var!=='andere',s=o.startsWith('ins:')?o.slice(4):'base';
  return saisonKarten().filter(k=>k.s===s).map(k=>{const a=nach[k.id]||[],m=a.filter(ist).sort(vorn);return{k,e:m[0],mehr:m.length>1,da:o==='base'?m.some(x=>x.var==='base'):!!m.length,anz:Math.max(0,...m.map(x=>x.anz)),hin:!m.length&&a.length?a[0]:null}})}
let F=[];const seiten=()=>Math.max(1,Math.ceil(F.length/9));
function seiteHtml(n){const o=F.slice(n*9,n*9+9),vv=akt.startsWith('var:')?VAR.find(v=>v.k===akt.slice(4)):null;let h='';
  for(let i=0;i<9;i++){const f=o[i];h+=!f?'<div class="tasche"></div>':`<button class="tasche${f.e?'':' leer'}${f.mehr?' zwei':''}" data-i="${n*9+i}" aria-label="${esc(f.k.nr+' '+f.k.p+(f.e?'':', fehlt'))}">${karteHtml(f.k,f.e?info(f.e).v:vv,f.e)}${f.hin?'<em>Variante</em>':f.e&&akt==='limit'?`<em>${f.e.ser||'?'}/${info(f.e).v.run}</em>`:f.e&&!vv&&akt!=='extra'&&f.e.var!=='base'?`<em>${esc(kurz(info(f.e).v))}</em>`:''}${f.e&&!f.da?'<i>Base fehlt</i>':''}${f.anz>1?`<span class="anz">${f.anz}×</span>`:''}</button>`}return h}
const st=$('.stapel');
function blatt(n){const d=document.createElement('div');d.className='seite';d.innerHTML=seiteHtml(n);nachladen(d);return d}
function zeigOrdner(){F=faecher(akt);seite=Math.min(seite,seiten()-1);st.replaceChildren(blatt(seite));ordText()}
function ordText(){const da=F.filter(f=>f.da).length;$('#ordZahl').innerHTML=zaehlbar(akt)?`${da}/${F.length} ${da===F.length?HAKEN:`<small>${proz(da,F.length)} %</small>`}`:da+(da===1?' Karte':' Karten');
  $('#ordWahl').innerHTML=ordnerListe().filter(g=>g[1].length).map(([g,l])=>`<optgroup label="${g}">${l.map(([k,n])=>`<option value="${k}"${k===akt?' selected':''}>${esc(n)}${zaehlbar(k)&&stand(faecher(k)).voll?' ✓':''}</option>`).join('')}</optgroup>`).join('');seitText()}
function seitText(){$('#seitText').innerHTML=`Seite ${seite+1} von ${seiten()}${zaehlbar(akt)&&seiteVoll(F,seite)?' '+HAKEN:''}`;const w=$('#seitWahl');w.max=seiten();w.value=seite+1;w.disabled=seiten()<2;$('#zur').disabled=!nachbar(-1);$('#vorw').disabled=!nachbar(1)}
function nachbar(r){const z=seite+r;if(z>=0&&z<seiten())return{o:akt,f:F,z};const l=reihe(),i=l.indexOf(akt),o=i<0?null:l[i+r];if(!o)return null;const f=faecher(o);return{o,f,z:r>0?0:Math.max(1,Math.ceil(f.length/9))-1}}
// Umblättern: die obere Seite dreht sich um die Ringe links
let zug=null;const ruhig=matchMedia('(prefers-reduced-motion:reduce)');
function beginn(r){if(zug?.lauf)return null;const zi=nachbar(r);if(!zi)return null;const z=zi.z,alt=[akt,F];[akt,F]=[zi.o,zi.f];const neu=blatt(z);[akt,F]=alt;let dreh;if(r>0){st.prepend(neu);dreh=neu.nextSibling}else{st.append(neu);dreh=neu;dreh.style.transform='rotateY(-110deg)'}return{r,z,zi,dreh,neu,p:0}}
const stell=(b,p)=>{b.p=Math.max(0,Math.min(1,p));b.dreh.style.transform=`rotateY(${-110*(b.r>0?b.p:1-b.p)}deg)`};
function ende(b,ja){b.lauf=true;zug=b;const fertig=()=>{if(b.weg)return;b.weg=1;if(ja){seite=b.z;const neuO=akt!==b.zi.o;if(neuO){akt=b.zi.o;F=b.zi.f;ordText()}for(const c of [...st.children])if(c!==b.neu)c.remove();b.neu.style.cssText='';seitText()}else b.neu.remove(),b.dreh.style&&(b.dreh.style.cssText='');zug=null};
  if(ruhig.matches)return fertig();b.dreh.style.transition='transform .32s ease-out';b.dreh.addEventListener('transitionend',fertig,{once:true});setTimeout(fertig,420);requestAnimationFrame(()=>stell(b,ja?1:0))}
function blaettere(r){const b=beginn(r);if(b){b.dreh.offsetWidth;ende(b,true)}}
const buch=$('.buch');let ab=null,schluck=0;
buch.addEventListener('pointerdown',e=>{if(!zug)ab={x:e.clientX,y:e.clientY,t:e.timeStamp,id:e.pointerId}});
buch.addEventListener('pointermove',e=>{if(!ab||e.pointerId!==ab.id)return;const d=e.clientX-ab.x;if(!ab.b){if(Math.abs(d)<9||Math.abs(d)<Math.abs(e.clientY-ab.y))return;ab.b=beginn(d<0?1:-1);if(!ab.b){ab=null;return}buch.setPointerCapture(e.pointerId)}stell(ab.b,(ab.b.r>0?-d:d)/(buch.clientWidth*.8))});
const los=e=>{if(!ab)return;const b=ab.b;if(b){schluck=Date.now();ende(b,e.type!=='pointercancel'&&(b.p>.3||(b.p>.05&&e.timeStamp-ab.t<260)))}ab=null};
buch.addEventListener('pointerup',los);buch.addEventListener('pointercancel',los);
buch.addEventListener('click',e=>{if(Date.now()-schluck<300)return;const t=e.target.closest('[data-i]');if(t){const f=F[t.dataset.i];f.k.id?details(f.k.id):eigene(f.e)}});
buch.addEventListener('keydown',e=>{if(e.key==='ArrowRight')blaettere(1);if(e.key==='ArrowLeft')blaettere(-1)});
$('#zur').onclick=()=>blaettere(-1);$('#vorw').onclick=()=>blaettere(1);
$('#seitWahl').oninput=e=>{if(zug)return;seite=e.target.value-1;st.replaceChildren(blatt(seite));seitText()};
function oeffne(o,s=0){akt=o;seite=s;ansicht('ordner');zeigOrdner()}
$('#ordWahl').onchange=e=>oeffne(e.target.value);
function ansicht(a){document.body.dataset.a=a;$('#ordKn').setAttribute('aria-pressed',a==='ordner');$('#lisKn').setAttribute('aria-pressed',a==='liste')}
$('#ordKn').onclick=()=>ansicht('ordner');$('#lisKn').onclick=()=>ansicht('liste');

/* ---------- Fortschritt ---------- */
const HAKEN='<svg class="haken" viewBox="0 0 20 20" role="img" aria-label="vollständig"><circle cx="10" cy="10" r="10"/><path d="M5.5 10.4l3 3 6-6.6"/></svg>';
const zaehlbar=o=>o!=='limit'&&o!=='extra';
// 100 % erscheint nur, wenn wirklich nichts mehr fehlt
const proz=(da,n)=>da?Math.max(1,Math.floor(da/n*100)):0;
const stand=f=>{const da=f.filter(x=>x.da).length;return{da,n:f.length,voll:f.length>0&&da===f.length}};
const seiteVoll=(f,n)=>{const s=f.slice(n*9,n*9+9);return s.length>0&&s.every(x=>x.da)};
const volleSeiten=f=>{let v=0;const n=Math.ceil(f.length/9);for(let i=0;i<n;i++)v+=seiteVoll(f,i);return[v,n]};
const KAPITEL=[['spieler','Spieler',k=>!k.art&&+k.nr<261],['future','Future Stars',k=>!k.art&&+k.nr>260],['team','Teamkarten',k=>k.art==='team'],['leader','Statistik-Beste',k=>k.art==='kombi'&&+k.nr<291],['kombi','Kombikarten',k=>k.art==='kombi'&&+k.nr>290],['rookie','Rookies',k=>k.art==='rc']];
function kapitel(id){ // Name, Ordner und Fächer eines Kapitels
  if(id.startsWith('ins:'))return{n:INSERTS.find(i=>i[0]===id.slice(4)&&i.j===jahr)[1],o:id,f:faecher(id)};
  const f=faecher('base'),c=KAPITEL.find(c=>c[0]===id);return c?{n:c[1],o:'base',f:f.filter(x=>c[2](x.k))}:{n:'Base-Set',o:'base',f}}
function kapZeile(id,gross){const {n,f}=kapitel(id),s=stand(f),p=proz(s.da,s.n),[v,m]=volleSeiten(f),mitS=id==='base'||id.startsWith('ins:');
  const nr=f.map(x=>+x.k.nr),b=!mitS?`Nr. ${nr[0]} bis ${nr.at(-1)}`:`${v} von ${m} ${m===1?'Seite':'Seiten'} voll`;
  return`<button class="kap${gross?' gross1':''}${s.voll?' voll':''}" data-kap="${id}"><b>${esc(n)}</b><span class="kp">${s.voll?HAKEN:''}${p} %</span><span class="bal"><i style="width:${s.da/s.n*100}%"></i></span><small>${s.da} von ${s.n}, ${b}</small><small class="kr">${s.voll?'vollständig':`${s.n-s.da} ${s.n-s.da===1?'fehlt':'fehlen'}`}</small></button>`}
function fortschritt(){const ins=INSERTS.filter(i=>i.j===jahr).map(i=>({id:'ins:'+i[0],s:stand(faecher('ins:'+i[0]))})),q=x=>x.s.da/x.s.n,an=ins.filter(x=>x.s.da).sort((a,b)=>q(b)-q(a)),leer=ins.filter(x=>!x.s.da),fertig=[...KAPITEL.map(c=>stand(kapitel(c[0]).f)),...ins.map(x=>x.s)].filter(s=>s.voll).length;
  fenster('Fortschritt '+jahr,`<p class="leise">${fertig} von ${KAPITEL.length+ins.length} Kapiteln vollständig. Tippe auf ein Kapitel, um zu sehen, was fehlt.</p>${kapZeile('base',1)}${KAPITEL.map(c=>kapZeile(c[0])).join('')}<h3 class="kapT">Insert-Serien</h3>${an.map(x=>kapZeile(x.id)).join('')||'<p class="leise">Noch keine Insert-Karten.</p>'}${leer.length?`<details><summary>Noch nicht begonnen (${leer.length})</summary>${leer.map(x=>kapZeile(x.id)).join('')}</details>`:''}`)}
function fehlt(id){const {n,o,f}=kapitel(id),alle=faecher(o),s=stand(f),l=f.filter(x=>!x.da),nurVar=l.filter(x=>x.e||x.hin).length,ziel=Math.max(0,Math.floor(alle.findIndex(x=>x.k.id===(l[0]||f[0]).k.id)/9));
  const zahl=Math.ceil(alle.length/9),voll=[];if(id==='base'||id.startsWith('ins:'))for(let i=0;i<zahl;i++)if(seiteVoll(alle,i))voll.push(i+1);
  fenster(n,`${kapZeile(id,1).replace('<button','<div').replace(/<\/button>$/,'</div>').replace(/ data-kap="[^"]*"/,'')}${voll.length?`<p class="leise">${voll.length===1?'Volle Seite':'Volle Seiten'}: ${voll.join(', ')} ${HAKEN}</p>`:''}${nurVar?`<p class="leise">${nurVar===1?'Eine Karte hast du':nurVar+' Karten hast du'} bisher nur als besondere Variante. ${o==='base'?'Fürs Base-Set zählt die normale Karte.':'Nummerierte Karten zählen hier nicht mit.'}</p>`:''}<div class="reihe"><button class="kn" data-fort>Alle Kapitel</button><button class="kn" data-zeig="${o}|${ziel}">Im Ordner zeigen</button></div>${l.length?`<h3 class="kapT">${l.length===1?'Diese Karte fehlt':`Diese ${l.length} Karten fehlen`}</h3><div class="fehl">${l.map(x=>`<button data-k="${x.k.id}"><span>${esc(x.k.nr)}</span><b>${esc(x.k.p)}</b><small>${x.e||x.hin?'nur Variante':x.k.art==='team'||x.k.t==='NFL'?'':x.k.t}</small></button>`).join('')}</div>`:''}`)}
$('#ordZahl').onclick=fortschritt;
$('#blatt').addEventListener('click',e=>{const t=e.target.closest('[data-kap],[data-fort],[data-zeig],.fehl [data-k]');if(!t)return;const d=t.dataset;if(d.kap)fehlt(d.kap);else if('fort' in d)fortschritt();else if(d.zeig){const [o,s]=d.zeig.split('|');$('#blatt').close();oeffne(o,+s)}else details(d.k)});

/* ---------- Liste ---------- */
function trend(w){const h=w?.h;if(!h||h.length<2)return'';const [d,u]=h.at(-1),vor=[...h].reverse().find(x=>new Date(d)-new Date(x[0])>=6*864e5)||h[0],q=(u/vor[1]-1)*100;return Math.abs(q)<3?'':`<small class="${q>0?'auf':'ab'}">${q>0?'▲':'▼'} ${Math.abs(q).toFixed(0)} %</small>`}
$('#liste').innerHTML=`<div class="summe"></div><div class="werkz"><select id="sortL" aria-label="Sortieren"><option value="nr">Sortiert nach Nummer</option><option value="name">Sortiert nach Name</option><option value="wert">Sortiert nach Wert</option><option value="neu">Neueste zuerst</option></select><div class="chips"></div></div><div id="zeilen"></div>`;
function zeigListe(){const e=meine(),alle=eintraege(),n=e.reduce((s,x)=>s+x.anz,0),mit=e.filter(wertUsd),sum=mit.reduce((s,x)=>s+wertUsd(x).u*x.anz,0),ohne=e.length-mit.length;
  $('.summe').innerHTML=`<div><span>Geschätzter Wert</span><strong>${mit.length?'ca. '+geld(sum):'–'}</strong></div><span>${n} ${n===1?'Karte':'Karten'}${ohne?`<br>${ohne} noch ohne Preis`:''}${alle.length>e.length?`<br>Alle Saisons: ca. ${geld(alle.filter(wertUsd).reduce((s,x)=>s+wertUsd(x).u*x.anz,0))}`:''}</span>`;
  $('.chips').innerHTML=[['alle','Alle'],['rc','Rookies'],['limit','Limitiert'],['dop','Doppelte']].map(([k,t])=>`<button data-f="${k}" aria-pressed="${filter===k}">${t}</button>`).join('');
  let l=e.map(x=>({x,i:info(x),w:wertUsd(x)})).filter(({x,i})=>(filter==='alle'||(filter==='rc'?i.k.art==='rc':filter==='limit'?i.v.run:x.anz>1)));
  l.sort({nr:(a,b)=>nrSort(a.i,b.i),name:(a,b)=>a.i.k.p.split(' ').slice(1).join().localeCompare(b.i.k.p.split(' ').slice(1).join()),wert:(a,b)=>(b.w?.u||0)-(a.w?.u||0),neu:(a,b)=>(b.x.neu||0)-(a.x.neu||0)}[E.sort]);
  $('#zeilen').innerHTML=l.map(({x,i,w})=>`<button class="zeile" data-e="${esc(x.id)}">${karteHtml(i.k,i.v,x)}<span><b>${esc(i.k.p)}</b><small>Nr. ${esc(i.k.nr)}, ${esc(text(x))}${x.anz>1?`, ${x.anz}×`:''}</small></span><span class="w">${w?(w.a==='v'?'':'ca. ')+geld(w.u):'–'}${trend(w)}</span></button>`).join('')||`<p class="leerhinweis">${e.length?'Keine Karte passt zu dieser Auswahl.':'Noch keine Karten. Tippe auf „Karte scannen“.'}</p>`;nachladen($('#zeilen'))}
$('#liste').addEventListener('click',e=>{const f=e.target.closest('[data-f]'),z=e.target.closest('[data-e]');if(f){filter=f.dataset.f;zeigListe()}if(z){const x=S.e[z.dataset.e];x.karte?details(x.karte):eigene(x)}});
$('#sortL').onchange=e=>{E.sort=e.target.value;leg('einst',E);zeigListe()};
function zeigStand(){const d=P.stand&&new Date(P.stand);$('#stand').innerHTML=d?`Preise: Stand<br>${d.toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'2-digit'})}, ${d.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})} Uhr`:'Noch keine<br>Preise'}
function zeigJahr(){const m=SAISONS.at(-1);$('#jahrWahl').innerHTML=[...SAISONS].reverse().map(j=>`<option value="${j}"${j===jahr?' selected':''}>Saison ${j}</option>`).join('')+`<option disabled>Saison ${m+1} (folgt)</option>`;$('.ruecken').textContent=jahr}
$('#jahrWahl').onchange=e=>{jahr=+e.target.value;akt='base';seite=0;filter='alle';leg('jahr',jahr);zeig()};
function zeig(){zeigJahr();zeigStand();zeigListe();if(!zug)zeigOrdner();if(!$('#fund').hidden)zeigFund()}

/* ---------- Fenster ---------- */
const bl=$('#blatt'),mn=$('#menu');
function fenster(titel,html){bl.innerHTML=`<div class="kopf"><h2>${esc(titel)}</h2><button class="zu" data-zu aria-label="Schließen">×</button></div>${html}`;bl.classList.remove('mitSuche','sucht');if(!bl.open)bl.showModal();bl.scrollTop=0;nachladen(bl)}
for(const d of[bl,mn])d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-zu]'))d.close()});
const varWahl=(k,s)=>{const v=varianten(k),o=l=>l.map(x=>`<option value="${x.k}"${x.k===s?' selected':''}>${esc(x.n)}${x.run&&x.run!==2026?' /'+x.run:''}</option>`).join('');return`<optgroup label="Nicht nummeriert">${o(v.filter(x=>!x.run))}</optgroup><optgroup label="Nummeriert">${o(v.filter(x=>x.run))}</optgroup><option value="andere"${s==='andere'?' selected':''}>Andere Variante …</option>`};
const formular=(k,e)=>`<div class="felder" data-form><label class="breit">Variante<select id="fVar">${varWahl(k,e?.var||'base')}</select></label><label class="breit" id="lVn">Name der Variante<input id="fVn" value="${esc(e?.eigen?.vn||'')}"></label><label id="lSer">Deine Nummer<input id="fSer" inputmode="numeric" placeholder="z. B. 5" value="${esc(e?.ser||'')}"></label><label id="lRun">Auflage<input id="fRun" inputmode="numeric" placeholder="z. B. 99" value="${esc(e?.eigen?.run||'')}"></label><label>Anzahl<input id="fAnz" inputmode="numeric" value="${e?.anz||1}"></label></div>`;
function formBind(k){const f=()=>{const a=$('#fVar').value==='andere',v=varianten(k).find(v=>v.k===$('#fVar').value);$('#lVn').hidden=$('#lRun').hidden=!a;$('#lSer').hidden=!a&&!v?.run};$('#fVar').onchange=f;f()}
function formLies(k,e){const zahl=i=>Math.max(0,parseInt($(i).value)||0),a=$('#fVar').value,v=varianten(k).find(v=>v.k===a),ser=(a==='andere'||v?.run)?zahl('#fSer'):0,run=a==='andere'?zahl('#fRun'):v.run;if(run&&ser>run){toast(`Die Nummer kann nicht größer als ${run} sein.`);return null}
  return Object.assign(e,{karte:k.id,var:a,ser,anz:Math.max(1,zahl('#fAnz')),eigen:a==='andere'?{vn:$('#fVn').value.trim()||'Andere Variante',run}:undefined})}
const neuId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const ARTEN={m:()=>'Schätzung nach Verkäufen anderer Karten mit ähnlicher Auflage',v:n=>`Berechnet aus ${n} Verkäufen`,w:n=>`Schätzung aus ${n===1?'einem Verkauf':n+' Verkäufen'} und der Nachfrage nach diesem Spieler`,s:()=>'Schätzung aus anderen Varianten dieser Karte',k:()=>'Einzeln kaum verkauft. Geschätzt nach Variante und Nachfrage nach diesem Spieler',g:()=>'Vorläufig geschätzt nach Variante und Nachfrage nach diesem Spieler'};
function kurve(w){const h=w?.h;if(!h||h.length<2)return h?'<p>Die Kurve erscheint, sobald mehrere Tage gesammelt sind.</p>':'';const W=560,H=120,t=h.map(x=>+new Date(x[0])),u=h.map(x=>x[1]),a=Math.min(...u),b=Math.max(...u),s=b-a||b||1,X=i=>4+(t[i]-t[0])/(t.at(-1)-t[0]||1)*(W-8),Y=v=>92-(v-a)/s*68,d=x=>new Date(x).toLocaleDateString('de-DE',{day:'numeric',month:'short'});
  return`<svg class="kurve" viewBox="0 0 ${W} ${H}" role="img" aria-label="Preisverlauf von ${geld(u[0])} bis ${geld(u.at(-1))}"><polyline points="${u.map((v,i)=>X(i).toFixed(1)+','+Y(v).toFixed(1)).join(' ')}" fill="none" stroke="#f1f0ec" stroke-width="3" stroke-linejoin="round"/><circle cx="${X(u.length-1)}" cy="${Y(u.at(-1))}" r="5" fill="#f1f0ec"/><g fill="#b3c6d6" font-size="17"><text x="4" y="14">Hoch ${geld(b)}, tief ${geld(a)}</text><text x="4" y="116">${d(t[0])}</text><text x="${W-4}" y="116" text-anchor="end">${d(t.at(-1))}</text></g></svg>`}
const ebay=(k,v)=>'https://www.ebay.com/sch/i.html?'+new URLSearchParams({_nkw:`${k.j} topps ${k.p}${k.s==='base'?'':' '+(INSERTS.find(i=>i[0]===k.s)?.[2]||'')}${v&&v.k!=='base'?' '+v.n.replace(/ \(.*| \/.*/g,''):''}${v?.run?' /'+v.run:''}`,LH_Sold:1,LH_Complete:1,_sop:13});
const zaehler=(v,n)=>`<div class="zaehl"><button data-m="-1" data-v="${v}" aria-label="Eine weniger"${n?'':' disabled'}>−</button><output aria-label="Anzahl">${n}</output><button data-m="1" data-v="${v}" aria-label="Eine mehr">+</button></div>`;
function menge(id,v,d){const x=eintraege().find(e=>e.karte===id&&e.var===v);if(!x)d>0&&aendern({id:neuId(),neu:Date.now(),karte:id,var:v,ser:0,anz:1});else if(x.anz+d<1)return weg(x,id);else aendern({...x,anz:x.anz+d});const o=bl.scrollTop;details(id);bl.scrollTop=o}
function weg(x,id){const vor={...x};aendern({id:x.id,del:1});details(id);$('#neu').insertAdjacentHTML('afterbegin','<p>Aus der Sammlung genommen. <button class="kn" id="undo">Rückgängig</button></p>');$('#undo').onclick=()=>{aendern(vor);details(id)}}
function details(id){const k=K[id],a=eintraege().filter(e=>e.karte===id).sort(vorn),e=a[0],i=e&&info(e),team=TEAMS[k.t][0];
  fenster(k.p,`<div class="gross${e?.quer&&e.foto?' q'+(e.quer<0?'l':'r'):''}"><button data-dreh="v" aria-label="Karte umdrehen">${karteHtml(k,i?.v,e)}</button><div><p>Nr. ${esc(k.nr)}, ${esc(k.s==='base'?'Base-Set':INSERTS.find(x=>x[0]===k.s)[1])}</p><p>${esc(team)}</p>${k.art==='rc'?'<p>Rookie-Karte</p>':''}${k.wer?`<p>Kombikarte: ${esc(k.wer)}</p>`:''}${k.art==='team'||k.art==='kombi'?'':`<p>Nachfrage: ${nachfrage(k)}</p>`}<p>${a.length?(e.rueck?'Tippe auf die Karte, um sie umzudrehen.':''):'Diese Karte fehlt dir noch.'}</p></div></div>
  ${a.map(x=>{const j=info(x),w=wertUsd(x);return`<div class="expl"><div class="oben"><h3>${esc(bezug(x))}</h3><b>${w?(w.a==='v'?'':'ca. ')+geld(w.u):'–'}</b></div><p>${w?(ARTEN[w.a]||ARTEN.s)(w.n):x.var==='andere'?'Für eigene Varianten gibt es keinen Preis.':'Der Preis kommt mit der nächsten Aktualisierung.'}</p>${w&&x.anz>1?`<p>${x.anz} Stück zusammen ca. ${geld(w.u*x.anz)}</p>`:''}${kurve(w)}<div class="reihe">${j.v.run||x.var==='andere'?'':zaehler(x.var,x.anz)}<a class="kn" target="_blank" rel="noopener" href="${esc(ebay(k,j.v))}">Letzte Verkäufe bei eBay</a><button class="kn" data-foto="${x.id}">${x.foto?'Neu scannen':'Scannen'}</button><button class="kn" data-rueck="${x.id}">Rückseite ${x.rueck?'ersetzen':'hinzufügen'}</button>${x.foto?`<button class="kn" data-quer="${x.id}">Bild drehen</button>`:''}<button class="kn" data-edit="${x.id}">Bearbeiten</button></div></div>`}).join('')}
  ${a.some(x=>x.var==='base')?'':`<div class="expl"><div class="oben" style="align-items:center"><h3>${k.s==='base'?'Base':'Normale Version'}</h3>${zaehler('base',0)}</div></div>`}
  <div class="abschnitt" id="neu"><button class="kn haupt" data-plus>Variante eintragen</button></div>`);suchKopf();
  bl.onclick=async z=>{const t=z.target.closest('button');if(!t)return;const d=t.dataset;
    if(d.m)menge(id,d.v,+d.m);else if(d.dreh&&e?.rueck){d.dreh=d.dreh==='v'?'r':'v';t.innerHTML=karteHtml(k,i.v,e,d.dreh);nachladen(t)}
    else if(d.quer){const x=S.e[d.quer];aendern({...x,quer:x.quer===-1?1:x.quer===1?0:-1});details(id)}else if(d.foto)scanne('v',S.e[d.foto]);else if(d.rueck)scanne('r',S.e[d.rueck]);
    else if('plus'in d||d.edit){const x=d.edit&&S.e[d.edit];$('#neu').innerHTML=`<h3>${x?'Eintrag bearbeiten':'Karte eintragen'}</h3>${formular(k,x)}<div class="reihe"><button class="kn haupt" data-ok>Speichern</button>${x?'<button class="kn weg" data-del>Aus der Sammlung löschen</button>':''}</div>`;formBind(k);$('#neu').scrollIntoView({block:'nearest'});
      $('[data-ok]').onclick=()=>{const y=formLies(k,x?{...x}:{id:neuId(),neu:Date.now()});if(y){x?aendern(y):zugang(y);details(id);toast('Gespeichert')}};
      if(x)$('[data-del]').onclick=()=>weg(x,id)}}}
// Doppelte ohne Seriennummer erhöhen die Anzahl, statt einen zweiten Eintrag anzulegen
function zugang(y){const da=!info(y).v.run&&y.var!=='andere'&&y.karte&&eintraege().find(e=>e.karte===y.karte&&e.var===y.var&&e.id!==y.id);if(da){const z={...da,anz:da.anz+y.anz};aendern(z);return z}aendern(y);return y}
function eigene(e){const x=e?.eigen||{},s=(l,v)=>l.map(o=>`<option${o===v?' selected':''}>${esc(o)}</option>`).join('');bl.onclick=null;
  fenster(e?x.p||'Sonderkarte':'Autogramm oder Trikotkarte',`${e?`<div class="gross">${karteHtml(info(e).k,info(e).v,e)}<div><p>${esc(text(e))}</p><p>Für Sonderkarten holt die App keine Preise.</p></div></div>`:'<p>Diese Karten stehen nicht einzeln in der Liste. Trag sie hier selbst ein.</p>'}<div class="felder"><label class="breit">Spieler<input id="xP" list="namen" value="${esc(x.p||'')}"></label><datalist id="namen">${[...new Set(KARTEN.filter(k=>!['team','kombi'].includes(k.art)).map(k=>k.p))].map(n=>`<option>${esc(n)}</option>`).join('')}</datalist><label>Art<select id="xS">${s(EXTRA,x.serie)}</select></label><label>Team<select id="xT">${Object.entries(TEAMS).map(([k,t])=>`<option value="${k}"${k===(x.t||'NFL')?' selected':''}>${t[0]}</option>`).join('')}</select></label><label>Kartennummer<input id="xN" value="${esc(x.nr||'')}" placeholder="z. B. 91A-TM"></label><label>Variante<input id="xV" value="${esc(x.vn||'')}" placeholder="z. B. Gold"></label><label>Deine Nummer<input id="xSer" inputmode="numeric" value="${e?.ser||''}"></label><label>Auflage<input id="xRun" inputmode="numeric" value="${x.run||''}"></label></div><div class="reihe"><button class="kn haupt" id="xOk">Speichern</button>${e?'<button class="kn" id="xFoto">Scannen</button><button class="kn weg" id="xDel">Löschen</button>':''}</div>`);
  $('#xP').onchange=()=>{const k=KARTEN.find(k=>k.p===$('#xP').value);if(k)$('#xT').value=k.t};
  $('#xOk').onclick=()=>{const p=$('#xP').value.trim();if(!p)return toast('Bitte trag noch den Spieler ein.');const y={...(e||{id:neuId(),neu:Date.now(),anz:1,j:jahr}),karte:null,var:'andere',ser:parseInt($('#xSer').value)||0,eigen:{p,serie:$('#xS').value,t:$('#xT').value,nr:$('#xN').value.trim(),vn:$('#xV').value.trim()||$('#xS').value,run:parseInt($('#xRun').value)||0}};aendern(y);bl.close();toast('Gespeichert')};
  if(e){$('#xFoto').onclick=()=>scanne('v',e);$('#xDel').onclick=()=>{aendern({id:e.id,del:1});bl.close();toast('Gelöscht')}}}
/* ---------- Suche: feste Leiste oben und in jedem Kartenfenster ---------- */
const serienName=k=>k.s==='base'?'Base-Set':INSERTS.find(i=>i[0]===k.s)[1];
const suchText=k=>k.st??=glatt([k.nr,k.p,k.wer||'',TEAMS[k.t][0],serienName(k),k.art==='rc'?'rookie rc':k.art==='kombi'?'kombikarte combo':k.art==='team'?'teamkarte':''].join(' '));
function kartenZu(q){q=glatt(q).trim();if(!q)return null;const w=q.split(/[^a-z0-9]+/).filter(Boolean),hab=new Map;for(const e of eintraege())if(e.karte)hab.set(e.karte,(hab.get(e.karte)||0)+e.anz);
  const nr=/^#?\d+$/.test(q)?q.replace('#',''):null;
  // Wortanfänge zählen; nur wenn das nichts ergibt, auch Treffer mitten im Wort (z. B. „jj“ für J.J.)
  const genau=k=>w.every(x=>(k.sw??=' '+suchText(k).replace(/[^a-z0-9]+/g,' ')).includes(' '+x)),grob=k=>(k.sg??=suchText(k).replace(/[^a-z0-9]+/g,'')).includes(w.join('')),passt=saisonKarten().some(genau)?genau:grob;
  return saisonKarten().filter(k=>nr?k.nr===nr||nr.length>1&&k.nr.startsWith(nr)||k.nr.endsWith('-'+nr):passt(k))
    .map(k=>({k,n:hab.get(k.id)||0})).sort((a,b)=>(nr?(b.k.nr===nr)-(a.k.nr===nr):0)||!!b.n-!!a.n||(b.k.s==='base')-(a.k.s==='base'))}
function trefferHtml(q){const l=kartenZu(q);if(!l)return'';const zeile=({k,n})=>{const e=n&&eintraege().filter(x=>x.karte===k.id).sort(vorn)[0];
    return`<div class="fund${n?'':' fehlt'}"><button data-k="${k.id}">${karteHtml(k,e?info(e).v:null,e||null)}<span><b>${esc(k.p)}</b><small>Nr. ${esc(k.nr)}, ${esc(serienName(k))}</small><small class="hab">${n?`${n}× in deiner Sammlung`:'Fehlt dir noch'}</small></span></button><button class="plus" data-p="${k.id}" aria-label="${esc(k.p)} Nr. ${esc(k.nr)} hinzufügen">+</button></div>`};
  return l.length?l.slice(0,60).map(zeile).join('')+(l.length>60?`<p>${l.length-60} weitere. Schreib mehr vom Namen.</p>`:''):'<p>Nichts gefunden. Prüfe die Schreibweise oder such nach der Kartennummer.</p>'}
// + legt eine normale Karte dazu, Varianten werden in der Karte selbst eingetragen
function dazu(id){zugang({id:neuId(),neu:Date.now(),karte:id,var:'base',ser:0,anz:1});const n=eintraege().find(e=>e.karte===id&&e.var==='base').anz;toast(`${K[id].p}, normale Karte: jetzt ${n}×`)}
const fund=$('#fund'),sf=$('#suchFest');
function zeigFund(){const q=sf.value;$('#suchWeg').hidden=!q;fund.hidden=!q.trim();if(!fund.hidden){const o=fund.scrollTop;fund.innerHTML=trefferHtml(q);fund.scrollTop=o;nachladen(fund)}}
sf.oninput=()=>{fund.scrollTop=0;zeigFund()};$('#suchWeg').onclick=()=>{sf.value='';zeigFund();sf.focus()};
sf.onkeydown=e=>{if(e.key==='Enter')sf.blur();if(e.key==='Escape'){sf.value='';zeigFund()}};fund.addEventListener('pointerdown',()=>sf.blur());
fund.onclick=e=>{const b=e.target.closest('[data-k]'),p=e.target.closest('[data-p]');if(p){dazu(p.dataset.p)}else if(b)details(b.dataset.k)};
function suche(){ansicht(document.body.dataset.a);sf.focus()}
// Suchfeld im Kartenfenster: Treffer erscheinen an Stelle der Karte
function suchKopf(){bl.querySelector('.kopf').insertAdjacentHTML('beforeend','<input id="suchK" type="search" enterkeyhint="search" placeholder="Nächste Karte suchen" aria-label="Nächste Karte suchen">');bl.classList.add('mitSuche');bl.insertAdjacentHTML('beforeend','<div id="fundK" hidden></div>');
  const i=$('#suchK'),z=$('#fundK'),f=()=>{const an=!!i.value.trim();bl.classList.toggle('sucht',an);z.hidden=!an;z.innerHTML=trefferHtml(i.value);nachladen(z)};i.oninput=()=>{bl.scrollTop=0;f()};i.onkeydown=e=>{if(e.key==='Enter')i.blur()};
  z.onclick=e=>{e.stopPropagation();const b=e.target.closest('[data-k]'),p=e.target.closest('[data-p]');if(p){dazu(p.dataset.p);f()}else if(b)details(b.dataset.k)}}
$('#menuKn').onclick=()=>{const z=o=>{const f=faecher(o);if(!zaehlbar(o))return f.length;const s=stand(f);return`${s.da}/${s.n}${s.voll?' '+HAKEN:''}`};
  mn.innerHTML=`<h2>Menü</h2><button class="p" data-m="fort">Fortschritt</button><button class="p" data-m="dop">Doppelte Karten</button><button class="p" data-m="eigene">Autogramm oder Trikotkarte eintragen</button><button class="p" data-m="einst">Einstellungen</button>${ordnerListe().filter(g=>g[1].length).map(([g,l])=>`<h3>${g}</h3>${l.map(([k,n])=>`<button class="p" data-o="${k}">${esc(n)}<span>${z(k)}</span></button>`).join('')}`).join('')}`;mn.showModal();mn.scrollTop=0};
mn.addEventListener('click',e=>{const b=e.target.closest('.p');if(!b)return;mn.close();const d=b.dataset;if(d.o)oeffne(d.o);if(d.m==='eigene')eigene();if(d.m==='einst')einstellungen();if(d.m==='fort')fortschritt();if(d.m==='dop'){filter='dop';ansicht('liste');zeigListe()}});

/* ---------- Ansagen: Namen oder Nummern nacheinander sprechen ---------- */
// Klangschrift, damit auch falsch verstandene Namen passen (Kate Klapnick -> Cade Klubnik)
const klang=s=>glatt(s).replace(/[^a-z]/g,'').replace(/sch|sh|ch(?=[^r])/g,'s').replace(/ph|v|w/g,'f').replace(/ck|ch|q|x|c(?![eiy])/g,'k').replace(/c|z/g,'s').replace(/th|d/g,'t').replace(/b/g,'p').replace(/g/g,'k').replace(/j(?=[^aeiouy]|$)/g,'i').replace(/ie|ee|ea|y/g,'i').replace(/ai|ei|ey|ae/g,'e').replace(/ou|oo|au|aw|ow/g,'o').replace(/([aeiou])h/g,'$1').replace(/(.)\1+/g,'$1');
const abst=(a,b)=>{let v=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const n=[i];for(let j=1;j<=b.length;j++){const voc=/[aeiou]/.test(a[i-1])&&/[aeiou]/.test(b[j-1]);n[j]=Math.min(v[j]+(/[aeiou]/.test(a[i-1])?.6:1),n[j-1]+(/[aeiou]/.test(b[j-1])?.6:1),v[j-1]+(a[i-1]===b[j-1]?0:voc?.45:1))}v=n}return v[b.length]};
const aehnl=(a,b)=>a&&b?1-abst(a,b)/Math.max(a.length,b.length):0;
const EXTRAWORT={leather:'football',leder:'football',ledder:'football',football:'football',rainbow:'rainbow',regenbogen:'rainbow',holo:'holo'},MALWORT={zweimal:2,doppelt:2,dreimal:3,viermal:4,twice:2};
let ansageNamen;
function namenListe(){if(ansageNamen?.j===jahr)return ansageNamen.l;const l=saisonKarten().filter(k=>k.s==='base'&&k.t!=='NFL').map(k=>{const w=k.p.replace(/ (Jr\.|Sr\.|II|III|IV)$/,'').split(' ');return{k,ganz:klang(w.join('')),vor:klang(w[0]),nach:klang(w.slice(1).join('')),teile:w.length}});ansageNamen={j:jahr,l};return l}
const treffCache=new Map;
function treffer(worte){const key=jahr+worte.join(' ');if(treffCache.has(key))return treffCache.get(key);const g=klang(worte.join('')),erst=klang(worte[0]),rest=klang(worte.slice(1).join(''));
  const l=namenListe().map(n=>{let s=aehnl(g,n.ganz);if(worte.length>1&&n.nach)s=Math.max(s*.96,.4*aehnl(erst,n.vor)+.6*aehnl(rest,n.nach));if(worte.length===1&&n.nach)s=Math.max(s,g.length>2?aehnl(g,n.nach)*.93:0);return{k:n.k,s}}).sort((a,b)=>b.s-a.s||a.k.nr-b.k.nr).slice(0,4);treffCache.set(key,l);return l}
function hoere(text){const aus=[];
  for(const satz of text.split(/[,;\n!?]+|\.(?=\s|$)|\s(?:und|and|dann|danach|weiter|nächster|nächste|nächstes|next)(?=\s|$)/i)){
    const w=satz.replace(/(\d)\s*(?:x|mal)\b/gi,'$1mal').split(/[\s]+/).map(x=>x.replace(/^[#.]+|[.]+$/g,'')).filter(x=>x&&!/^(nummer|nr|number|äh|ähm|also|noch|einmal|eine|ein|einen|den|die|der|normale|normal|von|habe|ich|karte|rookie)$/i.test(x));if(!w.length)continue;
    const n=w.length,best=Array(n+1).fill(null);best[0]={p:0,l:[]};
    const setze=(i,p,x)=>{if(!best[i]||p>best[i].p)best[i]={p,l:x}};
    for(let i=0;i<n;i++){const b=best[i];if(!b)continue;const t=w[i].toLowerCase();
      const mal=MALWORT[t]||+(t.match(/^(\d)mal$/)||[])[1];
      if(mal){setze(i+1,b.p,[...b.l,{mal}]);continue}
      if(/^\d{1,3}$/.test(t)){const k=K['base-'+ +t];setze(i+1,b.p+(k?3:0),k&&k.j===jahr?[...b.l,{l:[{k,s:1}]}]:b.l);continue}
      if(EXTRAWORT[t]&&b.l.at(-1)?.l){setze(i+1,b.p+1,[...b.l,{v:EXTRAWORT[t]}]);continue}
      setze(i+1,b.p-.6,[...b.l,{wort:w[i]}]);
      for(let m=1;m<=4&&i+m<=n;m++){const g=w.slice(i,i+m);if(g.some(x=>/\d/.test(x)))break;const l=treffer(g),s=l[0].s;if(s>=(m===1?.8:.6))setze(i+m,b.p+(s-.42)*(m===1?1.1:Math.min(3,m+.6)),[...b.l,{l,gesagt:g.join(' ')}])}}
    let mal=1;for(const x of best[n].l){if(x.mal){if(aus.length&&aus.at(-1).satz===satz)aus.at(-1).anz=x.mal;else mal=x.mal}else if(x.v){aus.at(-1).var=x.v}
      else if(x.l){aus.push({satz,k:x.l[0].k,l:x.l,s:x.l[0].s,sicher:x.l[0].s>.8&&(!x.l[1]||x.l[0].s-x.l[1].s>.07),gesagt:x.gesagt||'Nr. '+x.l[0].k.nr,anz:mal,var:'base'});mal=1}
      else{const v=aus.at(-1);if(v&&v.satz===satz&&!v.k)v.gesagt+=' '+x.wort;else aus.push({satz,k:null,l:[],gesagt:x.wort})}}}
  return aus}
function ansage(){const SR=window.SpeechRecognition||window.webkitSpeechRecognition;let an=false,rec=null,fertig='',wahl=new Map,weg=new Set,liste=[];
  fenster('Karten ansagen',`<p class="leise">Sag die Spieler nacheinander, auch Kartennummern gehen. Beispiel: „Saquon Barkley, Barion Brown Leather, 309“.</p>${SR?'<button class="kn haupt" id="aMik">Mikrofon starten</button>':''}<p class="leise" id="aInfo">${SR?'Oder tippe ins Feld und nimm das Mikrofon auf der Tastatur.':'Tippe ins Feld und dann auf das Mikrofon auf der Tastatur.'}</p><textarea id="aText" rows="3" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="Gesagte Namen" placeholder="Hier erscheint, was du sagst"></textarea><div id="aListe"></div><div class="aFuss"><button class="kn haupt" id="aOk" disabled>Eintragen</button><button class="kn" id="aLeer">Von vorn</button></div>`);
  const t=$('#aText'),info=$('#aInfo'),mik=$('#aMik');
  const mal=()=>{liste=hoere(t.value).map((x,i)=>{const id=i+'|'+x.gesagt,w=wahl.get(id);return{...x,id,...(w||{}),aus:weg.has(id)}}).filter(x=>!x.aus);const ok=liste.filter(x=>x.k),n=ok.reduce((s,x)=>s+x.anz,0);
    $('#aListe').innerHTML=[...liste].reverse().map(x=>{const da=x.k?eintraege().filter(e=>e.karte===x.k.id).reduce((s,e)=>s+e.anz,0):0;return`<div class="ans${x.k?x.sicher?'':' unsicher':' nichts'}"><div>${x.k?`<b>${esc(x.k.p)}${x.anz>1?` (${x.anz}×)`:''}</b><small>Nr. ${esc(x.k.nr)}${x.var!=='base'?', '+esc(kurz(VAR.find(v=>v.k===x.var))):''}, ${da?`hast du schon ${da}×`:'neu für dich'}</small>`:`<b>Nicht erkannt</b><small>Verstanden: „${esc(x.gesagt)}“</small>`}${x.k&&!x.sicher?`<label>Verstanden: „${esc(x.gesagt)}“. Richtig ist:<select data-w="${esc(x.id)}">${x.l.map(o=>`<option value="${o.k.id}"${o.k.id===x.k.id?' selected':''}>${esc(o.k.p)}, Nr. ${esc(o.k.nr)}</option>`).join('')}</select></label>`:''}</div><button class="zu" data-x="${esc(x.id)}" aria-label="Entfernen">×</button></div>`}).join('');
    const b=$('#aOk');b.disabled=!n;b.textContent=n?`${n} ${n===1?'Karte':'Karten'} eintragen`:'Eintragen'};
  const stop=()=>{an=false;try{rec?.stop()}catch{}rec=null;if(mik){mik.textContent='Mikrofon starten'}};
  t.oninput=mal;$('#aListe').onchange=e=>{const w=e.target.dataset.w;if(w){wahl.set(w,{k:K[e.target.value],sicher:true});mal()}};
  $('#aListe').onclick=e=>{const x=e.target.closest('[data-x]');if(x){weg.add(x.dataset.x);mal()}};
  $('#aLeer').onclick=()=>{t.value=fertig='';wahl.clear();weg.clear();mal()};
  $('#aOk').onclick=()=>{stop();const ok=liste.filter(x=>x.k);let n=0;for(const x of ok){zugang({id:neuId(),neu:Date.now()+n,karte:x.k.id,var:x.var,ser:0,anz:x.anz});n+=x.anz}t.value=fertig='';wahl.clear();weg.clear();mal();toast(`${n} ${n===1?'Karte':'Karten'} eingetragen`)};
  if(mik)mik.onclick=()=>{if(an)return stop();fertig=t.value.trim()?t.value.trim()+', ':'';an=true;mik.textContent='Mikrofon stoppen';info.textContent='Ich höre zu …';
    const los=()=>{if(!an||!bl.open)return;rec=new SR;rec.lang='en-US';rec.continuous=true;rec.interimResults=true;let mein='';
      rec.onresult=e=>{let f='',z='';for(const r of e.results){if(r.isFinal)f+=r[0].transcript.trim()+', ';else z+=r[0].transcript}mein=f;t.value=fertig+f+z;t.scrollTop=1e6;mal()};
      rec.onerror=e=>{if(/not-allowed|service-not-allowed|audio-capture|language/.test(e.error)){stop();info.textContent='Das Mikrofon geht hier nicht direkt. Tippe ins Feld und nimm das Mikrofon auf der Tastatur.';t.focus()}};
      rec.onend=()=>{fertig+=mein;if(an)setTimeout(los,150)};try{rec.start()}catch{stop();info.textContent='Tippe ins Feld und nimm das Mikrofon auf der Tastatur.'}};los()};
  bl.onclick=null;bl.addEventListener('close',stop,{once:true})}
$('#mikKn').onclick=ansage;

/* ---------- Scannen ---------- */
const sc=$('#scan'),vid=$('video',sc),rah=$('#rahmen');let strom,lauf=0,ziel={s:'v',e:null};
async function scanne(s='v',e=null){ziel={s,e};if(bl.open)bl.close();sc.showModal();$('#ohne').hidden=!!e;$('#scanText').textContent='Kamera startet …';const n=++lauf;
  try{const m=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment',width:{ideal:3840},height:{ideal:2160}},audio:false});if(n!==lauf||!sc.open){m.getTracks().forEach(t=>t.stop());return}strom=m;vid.srcObject=m;vid.style.scale='';await vid.play();
    // Aus der Nähe stellt das iPhone nicht scharf. Mit Zoom hält man die Karte weiter weg und sie wird scharf.
    const sp=m.getVideoTracks()[0],kann=sp.getCapabilities?.().zoom;let zoom=false;if(kann&&kann.max>=1.7)try{await sp.applyConstraints({advanced:[{zoom:Math.max(kann.min,1.7)}]});zoom=true}catch{}if(!zoom)vid.style.scale='1.6';
    umriss.setAttribute('points','');$('#ausl').hidden=false;wache(n)}
  catch{if(n===lauf){$('#ausl').hidden=true;$('#scanText').textContent=VORSCHAU?'In der Vorschau ist die Live-Kamera gesperrt. Mit „Foto wählen“ kannst du den Scan testen.':'Keine Kamera. Erlaube sie in den Safari-Einstellungen oder wähle ein Foto.'}}}
function stopp(){lauf++;umriss.setAttribute('points','');strom?.getTracks().forEach(t=>t.stop());strom=null;vid.srcObject=null}
sc.addEventListener('close',stopp);$('#scanZu').onclick=()=>sc.close();$('#scanKn').onclick=()=>scanne();$('#ohne').onclick=()=>{sc.close();suche()};
// Bildausschnitt rund um den Rahmen, in Pixeln des Kamerabilds
function lage(){const v=vid.getBoundingClientRect(),r=rah.getBoundingClientRect(),W=vid.videoWidth,H=vid.videoHeight,f=Math.max(v.width/W,v.height/H),ox=v.x+(v.width-W*f)/2,oy=v.y+(v.height-H*f)/2,m=.18*r.width,x=Math.max(0,(r.x-m-ox)/f),y=Math.max(0,(r.y-m*1.4-oy)/f);return{x,y,w:Math.min(W-x,(r.width+2*m)/f),h:Math.min(H-y,(r.height+2.8*m)/f),zeig:p=>[p[0]*f+ox,p[1]*f+oy]}}
const umriss=$('#umriss polygon');
async function wache(n){let reihe=[],text='',seit=0,fehlt=0,schaerfst=0,sammeln=[],start=0,daneben=0;const pause=ms=>new Promise(r=>setTimeout(r,ms)),sage=s=>{if(s!==text&&performance.now()-seit>350){text=s;seit=performance.now();$('#scanText').textContent=s}};
  const D=(a,b)=>Math.max(...a.map((p,i)=>Math.hypot(p[0]-b[i][0],p[1]-b[i][1]))),breit=e=>Math.hypot(e[1][0]-e[0][0],e[1][1]-e[0][1]);
  while(n===lauf&&strom){await pause(25);if(n!==lauf||vid.readyState<2)continue;const r=lage(),t=finde(vid,r),gut=t&&t.f[0]>.42&&t.f[1]>.6;
    if(!gut){if(++fehlt>3){reihe=[];sammeln=[];umriss.setAttribute('points','');sage(fehlt>45?'Karte ganz ins Bild, etwas weiter weg halten':'Karte in die Mitte halten')}continue}fehlt=0;
    const vor=reihe.at(-1),b=breit(t.e),nah=vor&&D(vor,t.e)<b*.11;
    // kurzer Ausreißer: Bild überspringen; bleibt die Karte weg, neu anfangen
    if(sammeln.length&&!nah&&++daneben<4)continue;
    if(!nah)sammeln=[];daneben=0;reihe=nah?[...reihe,t.e].slice(-4):[t.e];
    const m=t.e.map((_,i)=>[0,1].map(k=>{const a=reihe.slice(-3).map(e=>e[i][k]).sort((x,y)=>x-y);return a[a.length>>1]})),fest=sammeln.length||reihe.length>=3;
    umriss.setAttribute('points',m.map(p=>r.zeig(p).map(v=>v.toFixed(1)).join()).join(' '));umriss.classList.toggle('gut',!!fest);
    if(!fest){sage(b<r.w*.42?'Etwas näher ran':'Karte erkannt, kurz ruhig halten');continue}
    // Aufnahme sammeln
    const c=wache.c??=leinwand(1,1);if(c.width!==vid.videoWidth||c.height!==vid.videoHeight){c.width=vid.videoWidth;c.height=vid.videoHeight}c.getContext('2d').drawImage(vid,0,0);
    const neu=finde(c,r),e=feiner(c,c.width,c.height,neu&&D(neu.e,t.e)<b*.11?neu.e:t.e),x=e.map(p=>p[0]),y=e.map(p=>p[1]),k=grau(c,Math.min(...x),Math.min(...y),Math.max(...x)-Math.min(...x),Math.max(...y)-Math.min(...y),300),s=schaerfe(k);schaerfst=Math.max(schaerfst*.97,s);
    if(s<28){sage('Noch unscharf, etwas weiter weg');if(!sammeln.length||performance.now()-start<2600)continue}
    if(s<schaerfst*.5&&sammeln.length<3&&performance.now()-start<1500)continue;
    if(!sammeln.length)start=performance.now();const gl=glanz(k);sammeln.push({s:s*(1-Math.min(.6,gl*6)),gl,c:gerade(c,e,false),e});if(sammeln.length>8)sammeln.sort((a,b)=>b.s-a.s).pop();
    const min=Math.min(...sammeln.map(o=>o.gl)),dauer=performance.now()-start;if(min>.012&&dauer<2600){sage('Spiegelung: Handy ganz leicht kippen');continue}
    if(sammeln.length<4&&dauer<1000){sage('Aufnahme …');continue}
    const kopie=leinwand(c.width,c.height);kopie.getContext('2d').drawImage(c,0,0);roh={c:kopie,e};navigator.vibrate?.(30);return fertigBild(tonwert(ohneSpiegelung(sammeln)),true)}}
// Notfallknopf: nimmt den gefundenen Rand, sonst den Rahmen
$('#ausl').onclick=()=>{if(!strom||!vid.videoWidth)return;lauf++;const c=leinwand(vid.videoWidth,vid.videoHeight);c.getContext('2d').drawImage(vid,0,0);const r=lage(),t=finde(c,r),w=r.w/1.36,e=t?feiner(c,c.width,c.height,t.e):rechteck({x:r.x+(r.w-w)/2,y:r.y+(r.h-w*1.4)/2,w,h:w*1.4});roh={c,e};fertigBild(gerade(c,e),!!t)};
$('#datei').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;$('#scanText').textContent='Bild wird bearbeitet …';try{const u=URL.createObjectURL(f),i=new Image;i.src=u;await i.decode();const m=Math.min(1,2400/Math.max(i.naturalWidth,i.naturalHeight)),c=leinwand(Math.round(i.naturalWidth*m),Math.round(i.naturalHeight*m));c.getContext('2d').drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(u);const r=ausFoto(c,c.width,c.height);roh={c,e:r.e};fertigBild(r.c,r.ok)}catch{$('#scanText').textContent='Dieses Bild lässt sich nicht öffnen.'}};
let lageG=0,roh=null;
// Von Hand zuschneiden: vier Ecken auf dem Originalbild verschieben
function zuschneiden(){const {c}=roh,e=roh.e.map(p=>[...p]);fenster('Zuschnitt anpassen','<p>Zieh die vier Punkte auf die Ecken der Karte.</p><svg id="zug"></svg><div class="reihe"><button class="kn haupt" id="zOk">Übernehmen</button></div>');
  const s=$('#zug'),r=c.width/26;s.setAttribute('viewBox',`0 0 ${c.width} ${c.height}`);s.innerHTML=`<image href="${c.toDataURL('image/jpeg',.7)}" width="${c.width}" height="${c.height}"/><polygon fill="#ffffff1c" stroke="#fff" stroke-width="${r/6}"/>${e.map((_,i)=>`<circle data-p="${i}" r="${r}" fill="#0008" stroke="#fff" stroke-width="${r/6}"/>`).join('')}`;
  const mal=()=>{$('polygon',s).setAttribute('points',e.join(' '));$$('circle',s).forEach((o,i)=>{o.setAttribute('cx',e[i][0]);o.setAttribute('cy',e[i][1])})};mal();let a=-1,v;
  const ort=ev=>{const b=s.getBoundingClientRect(),f=c.width/b.width;return[(ev.clientX-b.x)*f,(ev.clientY-b.y)*f]};
  s.onpointerdown=ev=>{const p=ort(ev),d=e.map(q=>Math.hypot(q[0]-p[0],q[1]-p[1]));a=d.indexOf(Math.min(...d));if(d[a]>c.width/6){a=-1;return}v=[e[a][0]-p[0],e[a][1]-p[1]];s.setPointerCapture(ev.pointerId)};
  s.onpointermove=ev=>{if(a<0)return;const p=ort(ev);e[a]=[Math.max(0,Math.min(c.width,p[0]+v[0])),Math.max(0,Math.min(c.height,p[1]+v[1]))];mal()};s.onpointerup=s.onpointercancel=()=>{a=-1};
  $('#zOk').onclick=()=>{roh.e=e;fertigBild(gerade(c,e),true)}}
let bildNr=0;
async function fertigBild(c,ok){lageG=0;const nr=++bildNr;sc.close();const s=schaerfe(grau(c,0,0,c.width,c.height,320)),warn=s<45?'Das Bild wirkt unscharf. Am besten noch einmal scannen.':!ok?'Der Kartenrand war nicht klar zu sehen. Ein dunkler, einfarbiger Untergrund hilft.':'',src=c.toDataURL('image/jpeg',.85),k=`<button class="k" style="padding:0" disabled><img src="${src}" alt="Dein Scan"></button>`;bl.onclick=null;
  if(ziel.e){const {e,s:se}=ziel;fenster(se==='r'?'Rückseite':'Neuer Scan',`<div class="gross">${k}<div><p>${esc(info(e).k.p)}</p><p>${warn}</p></div></div><div class="reihe"><button class="kn haupt" id="sOk">Bild speichern</button><div class="reihe"><button class="kn" id="sNeu">Nochmal scannen</button><button class="kn" id="sZu">Zuschnitt anpassen</button></div></div>`);
    $('#sNeu').onclick=()=>scanne(se,e);$('#sZu').onclick=zuschneiden;$('#sOk').onclick=async()=>{const y={...S.e[e.id]};await sichere(y,se,c);aendern(y);y.karte?details(y.karte):bl.close();toast('Gespeichert')};return}
  fenster('Karte erkennen',`<div class="gross">${k}<div><p id="sTxt">Name wird gelesen …</p><p>${warn}</p><div class="reihe"><button class="kn" id="sNeu">Nochmal scannen</button><button class="kn" id="sZu">Zuschnitt anpassen</button></div></div></div><div class="treffer" id="sErg"></div><div id="sForm"></div>`);$('#sNeu').onclick=()=>scanne();$('#sZu').onclick=zuschneiden;
  const waehle=id=>{const k=K[id];$$('#sErg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.k===id));$('#sForm').innerHTML=formular(k)+'<div class="reihe"><button class="kn haupt" id="sOk">Speichern und weiter</button><button class="kn" id="sFertig">Speichern, fertig</button></div>';formBind(k);
    const speichern=async weiter=>{const y=formLies(k,{id:neuId(),neu:Date.now()});if(!y)return;$('#sOk').disabled=$('#sFertig').disabled=true;const z={...zugang(y)};if(!z.foto){z.quer=lageG||0;await sichere(z,'v',c);aendern(z)}toast(`${k.p} gespeichert${z.anz>1?` (${z.anz}×)`:''}`);weiter?scanne():bl.close()};$('#sOk').onclick=()=>speichern(true);$('#sFertig').onclick=()=>speichern(false)};
  const liste=l=>{const d=$('#sErg');if(!d)return;d.innerHTML=l.map(k=>`<button data-k="${k.id}"><span><b>${esc(k.p)}</b><small>Nr. ${esc(k.nr)}, ${esc(k.s==='base'?'Base-Set':INSERTS.find(i=>i[0]===k.s)[1])}</small></span></button>`).join('')+'<input id="sSuch" type="search" placeholder="Andere Karte: Name oder Nummer" aria-label="Andere Karte suchen">';
    d.onclick=e=>{const b=e.target.closest('[data-k]');if(b)waehle(b.dataset.k)};$('#sSuch').onchange=e=>{const q=glatt(e.target.value);const t=saisonKarten().filter(k=>k.nr.toLowerCase()===q||glatt(k.p).includes(q)).slice(0,12);if(q&&t.length){liste(t);if(t.length===1)waehle(t[0].id)}else toast('Nichts gefunden.')}};
  let l=[],g=0,leder='',sicher=true;try{({l,g,leder='',sicher=true}=await lesen(c))}catch{}if(nr!==bildNr||!$('#sTxt'))return;lageG=g;const da=l.filter(x=>x.s>l[0].s-1).slice(0,24).map(x=>x.c);$('#sTxt').textContent=da.length?(sicher?'Erkannt. Stimmt die Karte?':'Spieler erkannt. Wähle unten die richtige Serie.'):VORSCHAU?'Die Namenserkennung läuft erst in der fertigen App. Such die Karte hier unten.':'Den Namen konnte ich nicht lesen. Such die Karte unten.';liste(da);if(da.length){waehle(da[0].id);if(leder&&$('#fVar')){$('#fVar').value=leder;$('#fVar').onchange();$('#sTxt').textContent=leder==='football'?'Erkannt, mit braunem Lederrand. Stimmt das?':'Erkannt, mit grünem Rand. Prüf bitte Variante und Nummer.'}}}

/* ---------- Abgleich mit GitHub ---------- */
const VERSION=17; // erhöhen, wenn sich karten.js, preise.js oder preise.yml ändern
let V={},stat='';
const gh=(p,o={})=>fetch(`${GH}/repos/${V.wer}/${V.repo}${p}`,{method:o.m||'GET',cache:'no-store',headers:{Authorization:'Bearer '+V.token,Accept:o.roh?'application/vnd.github.raw+json':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},body:o.b?JSON.stringify(o.b):undefined});
const b64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)},enc=s=>new TextEncoder().encode(s);
async function setze(pfad,bytes,sha,msg){return gh('/contents/'+pfad,{m:'PUT',b:{message:msg,content:b64(bytes),...(sha?{sha}:{})}})}
async function gitSha(u){const k=enc(`blob ${u.length}\0`),a=new Uint8Array(k.length+u.length);a.set(k);a.set(u,k.length);return[...new Uint8Array(await crypto.subtle.digest('SHA-1',a))].map(x=>x.toString(16).padStart(2,'0')).join('')}
async function einrichten(){ // Programmdateien für die nächtliche Preisabfrage in den privaten Speicher legen
  for(const [von,nach] of[['karten.js','karten.js'],['preise.js','preise.js'],['preise.yml','.github/workflows/preise.yml']]){const u=new Uint8Array(await(await fetch(von,{cache:'no-store'})).arrayBuffer()),r=await gh('/contents/'+nach);let sha;if(r.ok){sha=(await r.json()).sha;if(sha===await gitSha(u))continue}
    const w=await setze(nach,u,sha,'Preisabfrage eingerichtet');if(!w.ok)throw Error(w.status===403||w.status===404?'Dem Schlüssel fehlt ein Recht. Er braucht Contents, Workflows und Actions, jeweils „Read and write“.':`GitHub meldet Fehler ${w.status} bei ${nach}.`)}}
const mische=(a,b)=>{const e={...a};for(const [k,x] of Object.entries(b))if(!e[k]||x.u>e[k].u)e[k]=x;return e};
let laeuft=null,nochmal=false,sp;const spaeter=()=>{if(!V.token)return;clearTimeout(sp);sp=setTimeout(abgleich,2500)};
function abgleich(){if(!V.token)return Promise.resolve();if(laeuft){nochmal=true;return laeuft}laeuft=(async()=>{try{
    if(await hol('einr')!==VERSION){await einrichten();await leg('einr',VERSION)}
    let offen=await hol('hoch')||[];const gut=new Set;for(const n of offen){const b=await hol('bild-'+n);if(b){const r=await setze(`fotos/${n}.jpg`,new Uint8Array(b),null,'Foto');if(!r.ok&&r.status!==422)throw Error('Ein Foto ließ sich nicht hochladen (Fehler '+r.status+').')}gut.add(n)}
    if(gut.size)await leg('hoch',(await hol('hoch')||[]).filter(n=>!gut.has(n)));
    for(let i=0;i<5;i++){const r=await gh('/contents/sammlung.json');if(r.status===401)throw Error('Der GitHub-Schlüssel ist abgelaufen oder falsch.');if(!r.ok&&r.status!==404)throw Error('GitHub meldet Fehler '+r.status+'.');
      let sha,fern={};if(r.ok){const j=await r.json();sha=j.sha;fern=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(j.content.replace(/\s/g,'')),c=>c.charCodeAt()))).e||{}}
      S.e=mische(S.e,fern);await leg('sammlung',S);const neu=Object.entries(S.e).some(([k,x])=>!fern[k]||fern[k].u!==x.u);if(!neu)break;
      const w=await setze('sammlung.json',enc(JSON.stringify(S)),sha,'Sammlung');if(w.ok)break;if(w.status!==409&&w.status!==422)throw Error('GitHub meldet Fehler '+w.status+'.');await new Promise(r=>setTimeout(r,500*(i+1)))}
    await holPreise();stat='Zuletzt abgeglichen: '+new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})+' Uhr'}
  catch(f){stat=f instanceof TypeError?'Gerade keine Verbindung. Die App gleicht später ab.':f.message;if(!(f instanceof TypeError))toast(stat)}
  finally{laeuft=null;if($('#ghStat'))$('#ghStat').textContent=stat;if(!bl.open||$('#ghStat'))zeig();else{zeigStand();zeigListe()}if(nochmal){nochmal=false;spaeter()}}})();return laeuft}
async function holPreise(){const r=await gh('/contents/preise.json',{roh:1});if(r.ok){P=await r.json();P.w??={};await leg('preise',P)}}
function einstellungen(){bl.onclick=null;const an=!!V.token;
  fenster('Einstellungen',`<div class="abschnitt"><h3>Währung</h3><select id="wae" aria-label="Währung"><option value="eur">Euro</option><option value="usd">Dollar</option></select></div>
  <div class="abschnitt"><h3>iPhone und iPad abgleichen</h3>${VORSCHAU?'<p>Das richten wir in der fertigen App ein. In der Vorschau ist es abgeschaltet.</p>':an?`<p id="ghStat">${esc(stat||'Verbunden')}</p><p>Speicher: ${esc(V.wer)}/${esc(V.repo)}</p><div class="reihe"><button class="kn haupt" id="ghJetzt">Jetzt abgleichen</button><button class="kn weg" id="ghWeg">Verbindung trennen</button></div>`:`<p>Trag hier deinen privaten GitHub-Speicher ein. Der Schlüssel bleibt auf diesem Gerät.</p><div class="felder"><label>GitHub-Name<input id="ghWer" autocapitalize="off" autocorrect="off" spellcheck="false" value="${/\.github\.io$/.test(location.hostname)?esc(location.hostname.split('.')[0]):''}"></label><label>Privater Speicher<input id="ghRepo" autocapitalize="off" autocorrect="off" spellcheck="false" value="karten-daten"></label><label class="breit">Schlüssel<input id="ghTok" type="password" autocomplete="off" placeholder="github_pat_…"></label></div><p id="ghStat" role="status"></p><button class="kn haupt" id="ghAn">Verbinden</button>`}</div>
  <div class="abschnitt"><h3>Preise</h3><p>${esc(P.meldung||(P.stand?'Aktualisierung jede Nacht gegen 2 Uhr.':'Noch keine Preise geladen.'))}</p>${an?'<button class="kn" id="prJetzt">Preise jetzt holen</button>':''}<p>Die Werte sind gerundete Schätzungen aus Verkäufen unbewerteter Karten. Einzelne Verkäufe siehst du über den eBay-Knopf bei jeder Karte.</p>${P.log?.length?`<details><summary>Protokoll der letzten Abfrage</summary><p>${P.log.map(esc).join('<br>')}</p></details>`:''}<p>App-Version ${VERSION}${P.v?`, Preisabfrage ${P.v}`:''}</p></div>
  ${VORSCHAU?'':`<div class="abschnitt"><h3>Sicherung</h3><p>Speichert deine Kartenliste ohne Fotos als Datei.</p><div class="reihe"><button class="kn" id="siAus">Sicherung speichern</button><label class="kn">Sicherung laden<input id="siEin" type="file" accept=".json,application/json" hidden></label></div></div>`}`);
  const w=$('#wae');w.value=E.waehrung;w.onchange=()=>{E.waehrung=w.value;leg('einst',E);zeig()};
  $('#ghAn')?.addEventListener('click',async()=>{const m=t=>$('#ghStat')&&($('#ghStat').textContent=t),n={wer:$('#ghWer').value.trim(),repo:$('#ghRepo').value.trim(),token:$('#ghTok').value.trim()};if(!n.wer||!n.repo||!n.token)return m('Bitte fülle alle drei Felder aus.');$('#ghAn').disabled=true;m('Verbindung wird geprüft …');V=n;
    try{const r=await gh('');if(r.status===401)throw Error('GitHub nimmt den Schlüssel nicht an. Kopiere ihn noch einmal vollständig.');if(!r.ok)throw Error('Der Speicher wurde nicht gefunden. Prüfe Name, Speicher und ob der Schlüssel für ihn freigegeben ist.');const j=await r.json();if(!j.private)throw Error('Dieser Speicher ist öffentlich. Stell ihn bei GitHub auf „Private“, sonst sind deine Fotos für alle sichtbar.');
      V.zweig=j.default_branch;m('Preisabfrage wird eingerichtet …');await einrichten();await leg('verb',V);const h=[];for(const e of eintraege()){if(e.foto)h.push(fname(e,'v'));if(e.rueck)h.push(fname(e,'r'))}const schon=[];for(const x of h)if(await hol('bild-'+x))schon.push(x);await leg('hoch',schon);await abgleich();einstellungen();toast('Verbunden')}
    catch(f){V={};m(f instanceof TypeError?'Keine Verbindung zu GitHub.':f.message);if($('#ghAn'))$('#ghAn').disabled=false}});
  $('#ghJetzt')?.addEventListener('click',()=>{$('#ghStat').textContent='Abgleich läuft …';abgleich()});
  $('#ghWeg')?.addEventListener('click',async()=>{V={};await leg('verb',{});einstellungen();toast('Getrennt. Die Karten bleiben auf dem Gerät.')});
  $('#prJetzt')?.addEventListener('click',async e=>{const b=e.target;b.disabled=true;const alt=P.stand+P.meldung;try{await abgleich();const r=await gh('/actions/workflows/preise.yml/dispatches',{m:'POST',b:{ref:V.zweig||'main'}});if(!r.ok)throw 0;b.textContent='Läuft, dauert 1 bis 3 Minuten …';for(let i=0;i<12;i++){await new Promise(r=>setTimeout(r,20000));await holPreise();if(P.stand+P.meldung!==alt)break}zeig();if(b.isConnected)einstellungen();toast(P.meldung||(P.stand+P.meldung!==alt?'Preise aktualisiert':'Noch nichts Neues. Schau später noch mal.'))}catch{b.disabled=false;b.textContent='Preise jetzt holen';toast('Start nicht möglich. Prüfe, ob der Schlüssel das Recht „Actions“ hat.')}});
  $('#siAus')?.addEventListener('click',()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(S)],{type:'application/json'}));a.download='Karten-Sicherung.json';a.click()});
  $('#siEin')?.addEventListener('change',async e=>{try{const j=JSON.parse(await e.target.files[0].text());if(!j.e||typeof j.e!=='object')throw 0;S.e=mische(S.e,j.e);await leg('sammlung',S);zeig();spaeter();toast('Sicherung geladen')}catch{toast('Das ist keine gültige Sicherung.')}})}

/* ---------- Start ---------- */
(async()=>{const s=await hol('sammlung');if(s?.e)S=s;
  // Korrektur: gemeint war Jalen McMillan (Nr. 187), nicht Tetairoa (Nr. 269)
  {const m=S.e['s-mcmillan'];if(m&&!m.del&&m.karte==='base-269'&&m.var==='independence'&&m.ser===5){const da=Object.values(S.e).some(e=>!e.del&&e!==m&&e.karte==='base-187'&&e.var==='independence');S.e[m.id]=da?{id:m.id,del:1,u:Date.now()}:{...m,karte:'base-187',u:Date.now()};await leg('sammlung',S)}}
  const jj=await hol('jahr');if(SAISONS.includes(jj))jahr=jj;Object.assign(E,await hol('einst'));P=await hol('preise')||P;if(!VORSCHAU)V=await hol('verb')||{};$('#sortL').value=E.sort;
  if(VORSCHAU){const h=(a,b)=>Array.from({length:12},(_,i)=>[new Date(Date.now()-(11-i)*7*864e5).toISOString().slice(0,10),+(a+(b-a)*i/11+Math.sin(i*1.7)*a*.07).toFixed(2)]),x=(a,b,n,t)=>{const v=h(a,b);return{u:v.at(-1)[1],n,a:t,h:v}},d=new Date;d.setHours(0,14,0,0);P={stand:d.toISOString(),kurs:.85,w:{'base-187~independence':x(14,17,4,'v'),'base-274~greenfootball':x(9,7,1,'w'),'base-269~base':x(1,1.2,9,'v')}};$('header').insertAdjacentHTML('beforebegin','<div id="vor">Vorschau: Die Preise sind erfunden.</div>');$('#app').style.gridTemplateRows='auto auto minmax(0,1fr) auto'}
  if(VORSCHAU&&S.e['s-jaguars']&&!(S.e['s-jaguars'].foto>1)&&!S.e['s-jaguars'].del){try{const r=await fetch('beispiel-jaguars.jpg');if(r.ok){const x=S.e['s-jaguars'];x.foto=1;x.quer=-1;urls.set(fname(x,'v'),URL.createObjectURL(await r.blob()))}}catch{}}
  zeig();navigator.storage?.persist?.().catch(()=>{});abgleich();addEventListener('online',abgleich);document.addEventListener('visibilitychange',()=>{if(!document.hidden)abgleich()});
  if(!VORSCHAU&&'serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{})})();
