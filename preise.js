// Läuft jede Nacht bei GitHub. Holt Verkäufe, rechnet Durchschnittswerte und speichert nur diese.
// Einzelne Verkäufe bleiben im Arbeitsspeicher, weil die Gratisstufe des Anbieters kein Speichern erlaubt.
const fs=require('fs');
const {KARTEN,K,INSERTS,TEAMS,faktorRun,varianten,fakt,anker,paket,HAEUFIG,kern,staerke}=require('./karten.js');
const API=process.env.CARD_API_URL||'https://www.thecardapi.com/api/v1/market/sales';
const EZB=process.env.EZB_URL||'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
const MAX_ZEILEN=1900; // Gratisstufe: 2000 Verkäufe pro Tag

const klein=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’.]/g,'').replace(/\s+/g,' ');
const median=a=>{a=[...a].sort((x,y)=>x-y);const m=a.length>>1;return a.length%2?a[m]:(a[m-1]+a[m])/2};
const rund=x=>{if(x>=100)return Math.round(x);const p=Math.pow(10,1-Math.floor(Math.log10(x)));return Math.max(.01,Math.round(x*p)/p)};
const RAUS=/\b(autos?|autographs?|autographed|signed|signatures?|relics?|patch|jersey|rpa|lots?|bundle|u pick|you pick|pick your|pick a|choose|complete|set break|psa|bgs|sgc|cgc|graded|slab|reprint|custom|digital|bunt|finest|cosmic|bowman|heritage|midnight|resurgence|oversized|jumbo card|now|total|royalty|motif|composite|inception|museum|tribute|triple threads|stadium club|gilded|archives|signature|mystery|repack|pack|box|case|sealed|team set|proof|sticker|x\d|\d+x)\b/;
const NICHT_BASE=/\b(chrome|1991|91|1957|57|insert|flagship collection|machines|all topps|nfl stars|1000 yard|4000 yard|wild card|pressure cookers?|billboard|struttin|greats|companion|divisional|greatest hits|big ticket|big time|all kings|profiles|conference kings|all hail|highlight reels?|ring of honor|funko|island ink)\b/;

// Für den Marktvergleich: Titel zählt nur, wenn ein Spieler oder Team aus der Checkliste vorkommt
const ANDERER_SPORT=/\b(baseball|mlb|basketball|nba|wnba|soccer|ufc|hockey|f1|series (1|2|one|two)|update)\b/;
const namen={};const spieler=(t,j)=>{if(ANDERER_SPORT.test(t))return null;return(namen[j]??=[...new Set(KARTEN.filter(k=>k.j===j&&k.s==='base'&&k.art!=='kombi').map(k=>kern(k.p)))]).find(n=>t.includes(n))};

function welche(titel,karte,nr){ // Variante aus dem Verkaufstitel, null = passt nicht sicher
  let t=' '+klein(titel)+' ';
  if(!new RegExp('\\b'+karte.j+'\\b').test(t)||!/\btopps\b/.test(t))return null;
  const ins=karte.s!=='base'&&INSERTS.find(i=>i[0]===karte.s);
  if(ins&&/^(SBOC|CEOC)$/.test(ins[0])){if(!/oversized|jumbo/.test(t))return null}else if(RAUS.test(t)&&!(ins&&ins[0]==='II'))return null;
  const name=karte.markt?'':kern(karte.p);
  if(karte.markt){const d=spieler(t,karte.j);if(!d)return null;t=t.replace(d,' ')}
  else if(karte.art==='team'||karte.art==='kombi'){if(!new RegExp('#\\s?'+karte.nr+'\\b(?!\\/)').test(t))return null;if(karte.art==='team'&&!t.includes(klein(TEAMS[karte.t][0]).split(' ').pop()))return null}
  else{if(!name.split(' ').every(w=>t.includes(w)))return null;t=t.replace(name,' ')}
  if(!ins){if(NICHT_BASE.test(t))return null;
    if(!karte.markt)for(const m of t.matchAll(/#\s?(\d+)\b(?!\s?\/)/g))if(m[1]!==karte.nr)return null}
  else{if(!ins[2].split(' ').every(w=>t.includes(w)))return null;
    if(!/chrome/.test(ins[2])&&/\bchrome\b/.test(t))return null;
    if(ins[0]==='TD'&&/machines/.test(t))return null}
  const V=varianten(karte),lauf=t.match(/(?:\b\d{1,4}\s?|\s|#|#d\s?|of\s)\/\s?(\d{1,4})\b/)||t.match(/\b1\s?of\s?(1)\b/);
  const art=/sand|glitter/.test(t)?/sand/i:/diamante/.test(t)?/diamante/i:/holo/.test(t)?/holo/i:/rainbow/.test(t)?/rainbow/i:/leather|pigskin|football parallel/.test(t)?/football/i:null;
  if(lauf){const r=+lauf[1],kand=V.filter(v=>v.run===r);if(!kand.length)return null;if(kand.length===1)return kand[0].k;
    const g=art&&kand.filter(v=>art.test(v.n));if(g&&g.length===1)return g[0].k;
    const w=kand.filter(v=>/independence|camo|canvas|vintage|clear|number|true photo/i.test(v.n)&&t.includes(klein(v.n).split(' ')[0]));return w.length===1?w[0].k:'run'+r}
  if(ins)return /pink crackle/.test(t)?'pinkcrackle':/crackle/.test(t)?'crackle':/\bpink\b/.test(t)?'pink':/refractor|parallel|foil|\/|\b(blue|green|purple|gold|orange|red|black)\b/.test(t)?null:'base';
  for(const [re,k] of [[/independence/,'independence'],[/\bcamo\b/,'camo'],[/canvas/,'canvas'],[/union jack blue/,'ujblue'],[/union jack/,'ujrainbow'],[/big ben/,'bigben'],[/tudor/,'tudor'],[/crown jewel/,'crown'],[/pink diamante/,'pinkdiamante'],[/aqua.*rainbow/,'aquarainbow'],[/aqua/,'aquaholo'],[/crackle/,'silvercrackle'],[/foilboard/,'foilboard']])if(re.test(t))return k;
  const zwei=t.match(/\b(white|purple|yellow|green|gold|orange|black) ?(&|and|\/) ?blue\b|\bblue ?(&|and|\/) ?yellow\b/);
  if(zwei)return {white:'whiteblue',purple:'purpleblue',green:'greenblue',gold:'goldblue',orange:'orangeblue',black:'blackblue'}[zwei[1]]||'blueyellow';
  if(/\b(gold|green|orange|black|red|purple|yellow|blue|pink)\b/.test(t))return null;
  if(art)return {sand:'sandglitter',diamante:'diamante',holo:'holo',rainbow:'rainbow',football:'football'}[art.source];
  return /parallel|foil|refractor|\bssp\b|\bsp\b|variation|variant|short print|vintage|clear|true photo|disco|mirror|sparkle|exclusive|walmart|target|fanatics|logo|border|color|silver|shimmer|mosaic|error|rare/.test(t)?null:
    // Als normale Karte zählt ein Verkauf nur, wenn auch die Kartennummer stimmt
    (karte.markt?/#\s?\d{1,3}\b/.test(t):new RegExp('(^|[^\\d/$])'+karte.nr+'\\b(?!\\s?/)').test(t)||nr===karte.nr)?'base':null;
}
// Mittelwert ohne Ausreißer: alles über dem 3-fachen oder unter einem Drittel des Medians fliegt raus
const mitte=p=>{const m=median(p),g=p.filter(x=>x<=m*3&&x>=m/3);return g.reduce((a,b)=>a+b,0)/g.length};

// Bei nicht nummerierten Karten verfälschen falsch beschriftete Varianten den Preis immer nach oben.
// Deshalb zählt das untere Drittel der Verkäufe statt des Durchschnitts, und wenige Verkäufe werden zum typischen Preis hingezogen.
const unten=p=>{const a=[...p].sort((x,y)=>x-y);return a[Math.floor((a.length-1)*.3)]};
function bewerte(karte,gruppen,wunsch,grund,markt,rate=0){ // gruppen: {variante:[preise]}
  const V=varianten(karte).find(v=>v.k===wunsch),eigene=[...(gruppen[wunsch]||[]),...(V&&V.run?gruppen['run'+V.run]||[]:[])].slice(0,V&&V.run?10:30);
  const andere=Object.entries(gruppen).filter(([k,p])=>k!==wunsch&&p.length&&!(V&&V.run&&k==='run'+V.run)).flatMap(([k,p])=>Array(Math.min(3,p.length)).fill((/^run/.test(k)||varianten(karte).find(v=>v.k===k)?.run?mitte(p):unten(p))/fakt(karte,k)*fakt(karte,wunsch)*(V&&V.run&&!varianten(karte).find(v=>v.k===k)?.run&&!/^run/.test(k)?.4:1))); // Einzelpreise um 1 $ sind Mindestpreise, darum nur zu 40 % hochrechnen
  // Marktvergleich: typischer Preis dieser Variante, angepasst daran, wie gefragt genau diese Karte ist
  const an=V&&V.run?anker(V.run,karte,markt?.b):null,mv=markt&&V&&V.run&&(markt[wunsch]||markt['run'+V.run]);let vergleich=null;
  if(an){const s=Math.max(.85,Math.min(5,Math.pow(staerke(karte,markt?.b),.4)));vergleich=mv?Math.pow(mv*s,.8)*Math.pow(an,.2):an}
  const schaetz=vergleich||(andere.length?median(andere):grund?grund*fakt(karte,wunsch):null);
  const n=eigene.length;
  if(!(V&&V.run)){
    let b=paket(karte,wunsch,markt?.b,markt?.satz||1)||null;
    // Laufen andere Varianten dieser Karte teurer oder billiger als geschätzt, zieht das auch diese mit
    if(b){const r=Object.entries(gruppen).filter(([k,p])=>k!==wunsch&&k!=='base'&&p.length&&varianten(karte).some(v=>v.k===k&&!v.run)).map(([k,p])=>unten(p)/paket(karte,k,markt?.b,markt?.satz||1));if(r.length)b*=Math.max(.5,Math.min(2.5,Math.sqrt(median(r))))}
    if(!n)return b?{u:rund(b),n:0,a:'k'}:andere.length?{u:rund(median(andere)),n:0,a:'s'}:null;
    // Marktpreis: die zehn neuesten Verkäufe, bei fünf ähnlichen in Folge nur diese, damit ein Sprung schnell sichtbar wird
    const neu=eigene.slice(0,10),f=neu.slice(0,5),fm=median(f),klar=f.length===5&&f.filter(p=>p>=fm/1.6&&p<=fm*1.6).length>=4;
    const x=klar?fm:[...neu].sort((p,q)=>p-q)[Math.floor((neu.length-1)*.4)],einig=klar||neu.filter(p=>p>=x/2&&p<=x*2).length>=Math.max(3,neu.length/2);
    if(!b)return{u:rund(x),n:neu.length,a:einig?'v':'w'};
    // Unter etwa 1 $ lohnt sich kein Einzelverkauf. Preise um 1 $ sagen deshalb wenig, dort zählt, wie oft die Karte im Monat verkauft wird.
    // Deutlich höhere Preise zählen voll, wenn sich mindestens drei Verkäufe einig sind.
    const nachfrage=rate/(rate+8),hoch=einig?Math.max(0,Math.min(1,(x-1)/1.5)):0,w=Math.max(nachfrage,hoch),m=einig?x:Math.min(x,3);
    if(m<b){const q=neu.length/(neu.length+1);return{u:rund(Math.pow(b,1-q)*Math.pow(m,q)),n:neu.length,a:einig?'v':'w'}}
    return{u:rund(b+w*(m-b)),n:neu.length,a:w>=.6&&einig?'v':'w'}}
  if(n>=3)return{u:rund(mitte(eigene)),n,a:'v'};
  if(n)return{u:rund(schaetz?Math.exp((Math.log(mitte(eigene))*n+Math.log(schaetz))/(n+1)):mitte(eigene)),n,a:'w'};
  if(vergleich)return{u:rund(schaetz),n:0,a:'m'};
  if(andere.length)return{u:rund(schaetz),n:0,a:'s'};
  return schaetz?{u:rund(schaetz),n:0,a:'g'}:null;
}
const lies=(f,x)=>{try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch{return x}};

async function lauf(){
  const alt=lies('preise.json',{w:{},c:{}}),preise={stand:alt.stand||null,kurs:alt.kurs||null,meldung:'',w:alt.w||{},c:alt.c||{},m:alt.m||{},b:alt.b||{},v:16,log:[]};
  const e=Object.values(lies('sammlung.json',{e:{}}).e).filter(x=>!x.del&&K[x.karte]&&x.var!=="andere");
  const bedarf={};for(const x of e)(bedarf[x.karte]??=new Set(['base'])).add(x.var);
  const heute=new Date().toISOString().slice(0,10),key=process.env.CARD_API_KEY;
  const fertig=m=>{preise.meldung=m;fs.writeFileSync('preise.json',JSON.stringify(preise));console.log(m||'fertig')};
  try{const x=await(await fetch(EZB)).text(),m=x.match(/currency=['"]USD['"]\s+rate=['"]([\d.]+)/);if(m)preise.kurs=+(1/+m[1]).toFixed(4)}catch(f){console.log('EZB-Kurs nicht erreichbar',f.message)}
  // Alte Werte aus der zu großzügigen Berechnung sofort ersetzen und Karten ohne Preis vorläufig einschätzen
  if((alt.v||0)<16){preise.c={}; // echte Verkaufspreise bleiben stehen, bis die Karte neu geprüft ist
    for(const [s,w] of Object.entries(preise.w))if(w.r===12&&w.n&&/[vw]/.test(w.a)){const [id,k]=s.split('~');w.r=16;if(w.a==='w'&&K[id]&&!varianten(K[id]).find(v=>v.k===k)?.run)w.u=Math.max(w.u,rund(paket(K[id],k,null,preise.m[K[id].j]?.satz||1)||0))}}
  if((alt.v||0)<13)preise.m={};
  for(const id in bedarf)for(const k of bedarf[id]){const v=varianten(K[id]).find(v=>v.k===k),s=id+'~'+k,w=preise.w[s];if(!v)continue;
    const B=preise.b[K[id].j];if(v.run){if(anker(v.run,K[id])&&(!w||(alt.v||0)<16&&!w.n)){preise.w[s]={u:rund(anker(v.run,K[id],B)),n:0,a:'m',r:16,h:[]};delete preise.c[id]}continue}
    const b=paket(K[id],k,B,preise.m[K[id].j]?.satz||1);if(b&&(!w||w.r!==16))preise.w[s]={u:rund(b),n:0,a:'g',r:16,h:[]}}
  if(!key)return fertig('Es fehlt noch der Preis-Schlüssel (CARD_API_KEY) bei GitHub.');
  const notiz=t=>{preise.log.push(t);console.log(t)};
  let zeilen=0,stop='',ok=0;const daten={};
  const hole=async p=>{
    const lim=Math.min(+p.limit,MAX_ZEILEN-zeilen);if(lim<5){stop='Tageslimit erreicht, der Rest folgt morgen.';return[]}
    const r=await fetch(API+'?'+new URLSearchParams({...p,limit:lim}),{headers:{'x-market-api-key':key}});
    if(r.status===401||r.status===403){stop='Der Preis-Schlüssel wird nicht angenommen. Bitte bei GitHub neu eintragen.';return[]}
    if(r.status===429){stop='Tageslimit erreicht, der Rest folgt morgen.';return[]}
    if(!r.ok){notiz(`Fehler ${r.status} bei „${p.q}“: ${(await r.text()).slice(0,120)}`);return null}
    const d=(await r.json()).data||[];zeilen+=d.length;ok++;return d};
  // Nachfrage je Spieler: alle neuen Verkäufe dieses Sets seit der letzten Nacht. Gespeichert wird nur eine Summe je Spieler, alte Summen verblassen langsam.
  for(const j of new Set(Object.keys(bedarf).map(id=>K[id].j))){if(stop)break;
    const B=preise.b[j]??={bis:'',t:0,s:{}},gestern=new Date(Date.now()-864e5).toISOString().slice(0,10);if(B.bis>=gestern)continue;
    const von=B.bis?new Date(+new Date(B.bis)+864e5).toISOString().slice(0,10):new Date(Date.now()-29*864e5).toISOString().slice(0,10);
    const rows=await hole({q:j+' topps flagship football -chrome -psa -auto -lot -box',category:'sports',date_from:von,date_to:gestern,limit:B.bis?400:700});if(!rows)continue;
    const f=B.bis?Math.pow(.97,Math.max(1,(new Date(gestern)-new Date(B.bis))/864e5)):1;B.t*=f;for(const n in B.s)if((B.s[n]*=f)<.05)delete B.s[n];
    const alle=[...new Set(KARTEN.filter(k=>k.j===j&&k.art!=='team'&&k.art!=='kombi'&&!k.p.includes('/')).map(k=>kern(k.p)))].sort((a,b)=>b.length-a.length);let z=0;
    for(const r of rows){const t=klein(r.title||''),p=+(r.price??r.sale_price);if(!(p>0)||r.grader||!t.includes('topps')||!t.includes(String(j))||ANDERER_SPORT.test(t)||RAUS.test(t)||/chrome/.test(t))continue;
      const n=alle.find(n=>t.includes(n));if(!n)continue;const g=Math.max(.7,Math.min(3,Math.sqrt(p)));B.s[n]=+((B.s[n]||0)+g).toFixed(2);B.t+=g;z++}
    B.t=+B.t.toFixed(2);if(rows.length)B.bis=gestern;
    notiz(`Nachfrage: ${rows.length} neue Verkäufe gelesen, ${z} einem Spieler zugeordnet. Vorn: ${Object.entries(B.s).sort((a,b)=>b[1]-a[1]).slice(0,5).map(x=>x[0]).join(', ')}`)}
  // Was kosten die eigenen nummerierten Varianten bei anderen Spielern? Einmal pro Woche neu, gespeichert wird nur der typische Preis.
  const typisch=(a,q=.3)=>{a=[...a].sort((x,y)=>x-y);return a[Math.floor((a.length-1)*q)]};
  for(const j of new Set(Object.keys(bedarf).filter(id=>K[id].s==='base').map(id=>K[id].j))){
    const M=preise.m[j]??={d:{}},soll=new Map([['base',null]]);
    for(const id in bedarf)if(K[id].s==='base'&&K[id].j===j)for(const k of bedarf[id]){const v=varianten(K[id]).find(v=>v.k===k);if(v&&v.run)soll.set(k,v)}
    // Maßstab für den Paketpreis: Was kostet gerade ein komplettes Set mit 400 Karten? Einmal pro Woche neu.
    if(!stop&&!(M.d.satz&&new Date(heute)-new Date(M.d.satz)<6*864e5)){
      const r=await hole({q:j+' topps flagship football complete set',category:'sports',date_from:new Date(Date.now()-30*864e5).toISOString().slice(0,10),limit:60})||[];
      const p=r.filter(x=>{const t=(x.title||'').toLowerCase();return new RegExp(j).test(t)&&/complete/.test(t)&&/set/.test(t)&&/400/.test(t)&&!/chrome|your set|pick|you choose|team set|insert|parallel|holo|lot of|1-200|1-300|201|factory|graded|psa|baseball|basketball/.test(t)}).map(x=>+(x.price??x.sale_price)).filter(p=>p>=15&&p<=400);
      if(p.length>=3){M.satz=Math.round(Math.max(.4,Math.min(5,median(p)/50))*100)/100;notiz(`Komplettes Set: ${p.length} Verkäufe, üblich ${rund(median(p))} $`)}else notiz(`Komplettes Set: nur ${p.length} Verkäufe, alter Wert bleibt`);if(!stop)M.d.satz=heute}
    for(const [k,v] of soll){if(stop)break;if((M[k]||v&&M['run'+v.run])&&M.d[k]&&new Date(heute)-new Date(M.d[k])<6*864e5)continue;
      const wort=v?' '+v.n.replace(/ (Foil|\/).*|\(.*/g,'').replace(/Football|Holo|Rainbow|Diamante|Sandglitter/g,'').trim().toLowerCase():' football';
      const seit=new Date(Date.now()-90*864e5).toISOString().slice(0,10),genau=[],lauf=[],da=new Set;let gelesen=0;
      const nimm=rows=>{gelesen+=(rows||[]).length;for(const r of rows||[]){if(da.has(r.id))continue;da.add(r.id);const p=+(r.price??r.sale_price);if(!(p>0)||r.price_confirmed===false||r.grader||(r.currency&&r.currency!=='USD'))continue;const w=welche(r.title||'',{s:'base',j,markt:1});if(!w||w==='base'&&+r.print_run>0)continue;if(w===k)genau.push(p);const vv=varianten({s:'base'}).find(x=>x.k===w);if(v&&(w==='run'+v.run||vv&&vv.run===v.run))lauf.push(p)}};
      nimm(await hole({q:j+' topps flagship'+wort,category:'sports',date_from:seit,limit:v?90:120,...(v?{print_run_min:v.run,print_run_max:v.run}:{})}));
      // zu wenig gefunden: ohne Auflagen-Filter suchen, die Auflage steht dann im Titel
      if(v&&lauf.length<5&&!stop)nimm(await hole({q:j+' topps flagship'+wort,category:'sports',date_from:seit,limit:150}));
      if(v&&lauf.length<5&&!stop)nimm(await hole({q:j+' topps football'+wort,category:'sports',date_from:seit,limit:150}));
      if(genau.length>=5)M[k]=rund(typisch(genau,v?.5:.3));else if(lauf.length>=5)M['run'+v.run]=rund(typisch(lauf,.5));
      const wert=M[k]||v&&M['run'+v.run];notiz(`Vergleich ${v?v.n+' /'+v.run:'Base'}: ${gelesen} Verkäufe gelesen, ${genau.length} genau passend, ${v?lauf.length+' mit gleicher Auflage, ':''}typisch ${wert?wert+' $':'unbekannt'}`);if(wert)M.d[k]=heute}}
  // Reihenfolge: auffällig teure Werte aus der alten Berechnung, dann Karten ohne Preis, dann die am längsten nicht geprüften
  const rang=id=>{const w=[...bedarf[id]].map(k=>preise.w[id+'~'+k]).filter(Boolean);if(w.some(x=>x.r!==16&&x.u>1.3))return 0;return preise.c[id]?2:1},teuer=id=>Math.max(0,...[...bedarf[id]].map(k=>preise.w[id+'~'+k]?.u||0));
  // Wertvollere Karten werden dreimal so oft geprüft wie Karten zum Paketpreis
  const faellig=id=>preise.c[id]?(new Date(heute)-new Date(preise.c[id]))/864e5*(teuer(id)>=.5?3:1):999;
  const reihe=Object.keys(bedarf).sort((a,b)=>rang(a)-rang(b)||(rang(a)===0?0:faellig(b)-faellig(a))||teuer(b)-teuer(a));
  for(const id of reihe){
    if(stop)break;
    const karte=K[id],neu=!preise.c[id],ins=INSERTS.find(i=>i[0]===karte.s);
    const q=karte.j+' topps '+kern(karte.p)+(karte.art==='team'||karte.art==='kombi'?' '+karte.nr:'')+(ins?' '+ins[2]:' -chrome -auto -now -psa');
    const von=new Date(Date.now()-(neu?180:30)*864e5).toISOString().slice(0,10);
    let rows=await hole({q,category:'sports',graded:'false',date_from:von,limit:30})||[];
    // Zeitraum, den diese Treffer lückenlos abdecken, höchstens 45 Tage
    const alter=s=>(Date.now()-new Date(s.sale_date||s.sold_at))/864e5,T=Math.max(3,Math.min(45,neu?180:30,rows.length>=30?Math.max(...rows.map(alter).filter(x=>x>=0),0):999)),zahl={};
    for(const r of new Set([...bedarf[id]].map(k=>varianten(karte).find(v=>v.k===k)?.run).filter(Boolean))){if(stop)break;
      rows=rows.concat(await hole({q,category:'sports',date_from:von,print_run_min:r,print_run_max:r,limit:20})||[])}
    if(stop&&!rows.length)break;
    const gesehen=new Set(),g={},wochen={};
    for(const s of rows.sort((a,b)=>String(b.sale_date||b.sold_at).localeCompare(String(a.sale_date||a.sold_at)))){
      if(gesehen.has(s.id))continue;gesehen.add(s.id);
      const preis=+(s.price??s.sale_price);if(!(preis>0)||s.price_confirmed===false||s.grader||(s.currency&&s.currency!=='USD'))continue;
      const v=welche(s.title||'',karte,String(s.card_number||'').replace(/^#/,''));if(!v||+s.print_run>0&&!/^run/.test(v)&&!varianten(karte).find(x=>x.k===v)?.run)continue;(g[v]??=[]).push(preis);if(alter(s)<=T)zahl[v]=(zahl[v]||0)+1;
      const d=new Date(s.sale_date||s.sold_at);if(isNaN(d))continue;d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
      ((wochen[v]??={})[d.toISOString().slice(0,10)]??=[]).push(preis)}
    if(preise.log.length<40)notiz(`Nr. ${karte.nr} ${karte.p}: ${rows.length} gelesen, passend: ${Object.entries(g).map(([k,p])=>k+' '+p.length).join(', ')||'keine'}`);
    daten[id]={g,wochen,T,zahl};preise.c[id]=heute;
  }
  const grundliste=Object.entries(daten).filter(([id])=>K[id].s==='base').flatMap(([,d])=>Object.entries(d.g).filter(([k])=>k==='base').map(([,p])=>mitte(p)));
  const grund=grundliste.length?median(grundliste):null;
  for(const [id,d] of Object.entries(daten))for(const k of bedarf[id]){
    const b=bewerte(K[id],d.g,k,K[id].s==='base'?grund:null,{...(K[id].s==='base'?preise.m[K[id].j]:{satz:preise.m[K[id].j]?.satz}),b:preise.b[K[id].j]},(d.zahl[k]||0)/d.T*30),s=id+'~'+k;let vor=preise.w[s];if(!b)continue;
    if(vor&&(vor.r!==16||/[sg]/.test(vor.a)&&vor.a!==b.a))vor=null; // andere Rechenweise, die alte Kurve wäre irreführend
    
    let h=vor?.h||(varianten(K[id]).find(v=>v.k===k)?.run?Object.entries(d.wochen[k]||{}):[]).filter(([w,p])=>p.length>1&&w<heute).map(([w,p])=>[w,rund(varianten(K[id]).find(v=>v.k===k)?.run?mitte(p):unten(p))]).sort();
    if(h.at(-1)?.[0]===heute)h.pop();h.push([heute,b.u]);preise.w[s]={...b,r:16,h:h.slice(-400)};
  }
  // Karten ohne eigene Verkäufe folgen jede Nacht der aktuellen Nachfrage nach dem Spieler
  for(const id in bedarf)for(const k of bedarf[id]){const w=preise.w[id+'~'+k],v=varianten(K[id]).find(v=>v.k===k);if(!w||w.n||daten[id]||!v||v.run)continue;const b=paket(K[id],k,preise.b[K[id].j],preise.m[K[id].j]?.satz||1);if(!b)continue;
    w.u=rund(b);const h=w.h||[];if(h.at(-1)?.[0]===heute)h.pop();h.push([heute,w.u]);w.h=h.slice(-400)}
  if(ok)preise.stand=new Date().toISOString();
  console.log(`${Object.keys(daten).length} von ${reihe.length} Karten geprüft, ${zeilen} Verkäufe gelesen`);
  fertig(!ok&&!stop&&reihe.length?'Der Preisanbieter hat nicht geantwortet. Nächster Versuch heute Nacht.':stop);
}
module.exports={paket,anker,welche,bewerte,mitte,rund};
if(require.main===module)lauf().catch(f=>{console.error(f);process.exit(1)});
