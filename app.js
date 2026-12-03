// Kelime Atölyesi — Firebase sürümü
// Kelime listesi words.js'de, Firebase ayarları firebase-config.js'de.
'use strict';

// ---------- Yardımcılar ----------
const INT=[0,1,3,7,14,30], TYPES=['mc','mcr','spell','dict','fill','fill'];
const TTS_OK=(()=>{try{return 'speechSynthesis' in window&&typeof SpeechSynthesisUtterance!=='undefined';}catch(e){return false;}})();
// LISTEN: bu çalışmada dinleme (sesli) soruları olsun mu? Oturum başında kullanıcıya sorulur.
// Hayır denirse ya da tarayıcı sesli okumayı desteklemiyorsa "dinle ve yaz" yerine "yaz" sorusu gelir.
let LISTEN=true;
const ty=t=>(t==='dict'&&(!TTS_OK||!LISTEN))?'spell':t;
const CACHE='kelime-atolyesi-v2-';
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const fmt=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const todayStr=()=>fmt(new Date());
const addDays=n=>{const d=new Date();d.setDate(d.getDate()+n);return fmt(d);};
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const norm=s=>String(s).trim().toLowerCase().replace(/̇/g,'').replace(/\s+/g,' ');
const hl=s=>esc(s).replace(/\{(.+?)\}/,'<mark>$1</mark>');
const blank=s=>esc(s).replace(/\{(.+?)\}/,'<span class="blank"></span>');
const plain=s=>s.replace(/\{(.+?)\}/,'$1');
function weekKey(d){const x=d?new Date(d):new Date();x.setHours(12,0,0,0);x.setDate(x.getDate()-((x.getDay()+6)%7));return fmt(x);}
function weekLabel(k){const a=new Date(k+'T12:00:00'),b=new Date(a);b.setDate(b.getDate()+6);const o={day:'numeric',month:'short'},loc=LANG==='en'?'en-GB':'tr-TR';return a.toLocaleDateString(loc,o)+' – '+b.toLocaleDateString(loc,o);}

// Eski sürümün (tek dosyalık site) kelime sırası — eski yedek kodlarını içe aktarmak için.
const LEGACY_WORDS=["allocate","budget","revenue","expense","profit","loss","invest","asset","liability","interest","inflation","forecast","shareholder","dividend","audit","debt","collateral","mortgage","fluctuate","bankrupt","manufacture","inventory","supplier","capacity","assembly","shortage","output","maintenance","schedule","bottleneck","defect","inspect","standard","comply","reliable","improve","efficient","waste","consistent","measure","deadline","delegate","negotiate","strategy","objective","priority","resource","performance","evaluate","implement","achieve","approach","assume","benefit","challenge","consider","crucial","decline","essential","significant","obtain","require","indicate","estimate","contribute","ensure","issue","adequate","avoid","sufficient","reluctant","anticipate","establish","mention","persuade","reveal","suffer","tend","widespread","urgent","gather","attempt","occur","previous","purchase","maintain","minimum","rapidly","relevant","accurate","overcome","currently","apparent","concern","eventually","sensible","compensate","tolerate","valid","thorough"];
const LEGACY_PHRASES=["as soon as possible","on the other hand","in other words","take into account","as a result of","in terms of","due to","in accordance with","with regard to","make a decision","take responsibility for","keep in mind","come up with","carry out","point out","set up","deal with","figure out","rely on","focus on","lead to","result in","in the long run","in the short term","on a regular basis","for the time being","in line with","give rise to","take advantage of","to sum up"];

// ---------- Veri ----------
// Çalışırken kelimeler sayı (dizi sırası) ile tutulur; kaydederken kelimenin kendisine çevrilir.
// Böylece words.js değişse de (yeni kelimeler, yeni sıra) ilerleme kaybolmaz.
let storageOk=true;
let LANG=(()=>{try{return localStorage.getItem('ka-lang')==='en'?'en':'tr';}catch(e){return 'tr';}})();
function L(en,tr){return LANG==='en'?en:tr;}
function np(n){return{name:n||'Ben',batchSize:10,reviewCap:40,levels:null,topics:null,prefsSet:false,eapToday:null,listenMode:'ask',remind:true,today:null,words:{},log:{},phraseToday:null,phrases:{},orphW:{},orphP:{}};}
function freshDB(name){return{profiles:{me:np(name)},custom:[],customPhrases:[],customOrder:[],lang:LANG,points:{total:0,weekly:{},awarded:{}}};}
let DB=freshDB(), P='me', V={name:'boot'}, S=null;
let WORDS=BASE_WORDS.slice(), PHRASES=BASE_PHRASES.slice(), BW_MAP={}, BP_MAP={};
function rebuildWords(){WORDS=BASE_WORDS.concat(DB.custom||[]);BW_MAP={};BASE_WORDS.forEach((w,i)=>{const k=norm(w[0]);if(!(k in BW_MAP))BW_MAP[k]=i;});}
function rebuildPhrases(){PHRASES=BASE_PHRASES.concat(DB.customPhrases||[]);BP_MAP={};BASE_PHRASES.forEach((w,i)=>{const k=norm(w[0]);if(!(k in BP_MAP))BP_MAP[k]=i;});}
const prof=()=>DB.profiles.me;
function wKey(i){return i<BASE_WORDS.length?'b:'+norm(BASE_WORDS[i][0]):'c:'+(i-BASE_WORDS.length);}
function pKey(i){return i<BASE_PHRASES.length?'b:'+norm(BASE_PHRASES[i][0]):'c:'+(i-BASE_PHRASES.length);}
function wIdx(k){k=String(k);if(k.startsWith('c:')){const n=parseInt(k.slice(2));return n>=0&&n<(DB.custom||[]).length?BASE_WORDS.length+n:-1;}const i=BW_MAP[k.slice(2)];return i===undefined?-1:i;}
function pIdx(k){k=String(k);if(k.startsWith('c:')){const n=parseInt(k.slice(2));return n>=0&&n<(DB.customPhrases||[]).length?BASE_PHRASES.length+n:-1;}const i=BP_MAP[k.slice(2)];return i===undefined?-1:i;}
function okWd(w){if(!w||typeof w!=='object')return null;const r={box:Math.min(5,Math.max(0,parseInt(w.box)||0)),due:String(w.due||todayStr()),ok:parseInt(w.ok)||0,bad:parseInt(w.bad)||0};if(w.known)r.known=1;return r;}
function ser(){
  const p=prof(),o={};
  const mapOut=(obj,keyFn,orph)=>{const r=Object.assign({},orph||{});for(const i in obj)r[keyFn(+i)]=obj[i];return r;};
  const dayOut=(d,keyFn)=>d?Object.assign({},d,{ids:d.ids.map(keyFn)}):null;
  o.v=2;
  o.profile={name:p.name,batchSize:p.batchSize,reviewCap:p.reviewCap,levels:p.levels,topics:p.topics,prefsSet:p.prefsSet,listenMode:p.listenMode,remind:p.remind,log:p.log,words:mapOut(p.words,wKey,p.orphW),phrases:mapOut(p.phrases,pKey,p.orphP),today:dayOut(p.today,wKey),eapToday:dayOut(p.eapToday,wKey),phraseToday:dayOut(p.phraseToday,pKey)};
  o.custom=DB.custom;o.customPhrases=DB.customPhrases;o.customOrder=DB.customOrder;o.lang=DB.lang;o.points=DB.points;
  return o;
}
function deser(d){
  if(!d||typeof d!=='object')d={};
  const db=freshDB();
  db.custom=Array.isArray(d.custom)?d.custom.filter(w=>Array.isArray(w)&&w.length>=5):[];
  db.customPhrases=Array.isArray(d.customPhrases)?d.customPhrases.filter(w=>Array.isArray(w)&&w.length>=5):[];
  let co=Array.isArray(d.customOrder)?d.customOrder.filter(n=>Number.isInteger(n)&&n>=0&&n<db.custom.length):[];
  const seen=new Set(co);for(let i=0;i<db.custom.length;i++)if(!seen.has(i)){co.push(i);seen.add(i);}
  db.customOrder=co;db.lang=d.lang==='en'?'en':'tr';
  const pts=d.points&&typeof d.points==='object'?d.points:{};
  db.points={total:parseInt(pts.total)||0,weekly:(pts.weekly&&typeof pts.weekly==='object')?pts.weekly:{},awarded:(pts.awarded&&typeof pts.awarded==='object')?pts.awarded:{}};
  DB=db;rebuildWords();rebuildPhrases();
  const s=d.profile||{},p=np(String(s.name||'Ben').slice(0,20));
  p.batchSize=Math.min(50,Math.max(1,parseInt(s.batchSize)||10));
  const strArr=a=>Array.isArray(a)?a.filter(x=>typeof x==='string').slice(0,50):null;
  p.levels=strArr(s.levels);p.topics=strArr(s.topics);p.prefsSet=!!s.prefsSet;
  p.listenMode=['ask','on','off'].includes(s.listenMode)?s.listenMode:'ask';
  p.remind=s.remind!==false;
  p.reviewCap=s.reviewCap===0?0:Math.min(500,Math.max(5,parseInt(s.reviewCap)||40));
  p.log=(s.log&&typeof s.log==='object')?s.log:{};
  const mapIn=(obj,idxFn,dst,orph)=>{if(!obj||typeof obj!=='object')return;for(const k in obj){const w=okWd(obj[k]);if(!w)continue;const i=idxFn(k);if(i<0)orph[k]=w;else if(!dst[i]||dst[i].box<w.box)dst[i]=w;}};
  mapIn(s.words,wIdx,p.words,p.orphW);mapIn(s.phrases,pIdx,p.phrases,p.orphP);
  const dayIn=(x,idxFn)=>{if(!x||typeof x!=='object'||!Array.isArray(x.ids))return null;const ids=x.ids.map(idxFn).filter(i=>i>=0);if(!ids.length&&!x.introduced)return null;return{date:String(x.date||todayStr()),ids,introduced:!!x.introduced,practiced:!!x.practiced};};
  p.today=dayIn(s.today,wIdx);p.eapToday=dayIn(s.eapToday,wIdx);p.phraseToday=dayIn(s.phraseToday,pIdx);
  db.profiles.me=p;
  return db;
}
// Eski (v1) yedek kodunu v2 biçimine çevirir. pk: 'p1' ya da 'p2'.
function legacyToV2(d,pk){
  const src=(d.profiles&&d.profiles[pk])||{};
  const nW=LEGACY_WORDS.length,nP=LEGACY_PHRASES.length;
  const wk=i=>{i=+i;return i<nW?'b:'+norm(LEGACY_WORDS[i]):'c:'+(i-nW);};
  const pk2=i=>{i=+i;return i<nP?'b:'+norm(LEGACY_PHRASES[i]):'c:'+(i-nP);};
  const m=(obj,f)=>{const r={};if(obj&&typeof obj==='object')for(const k in obj)r[f(k)]=obj[k];return r;};
  const day=(x,f)=>x&&Array.isArray(x.ids)?Object.assign({},x,{ids:x.ids.map(f)}):null;
  return{v:2,profile:{name:src.name,batchSize:src.batchSize,log:src.log,words:m(src.words,wk),phrases:m(src.phrases,pk2),today:day(src.today,wk),phraseToday:day(src.phraseToday,pk2)},custom:d.custom,customPhrases:d.customPhrases,customOrder:d.customOrder,lang:d.lang};
}

// ---------- Seviye ve ilgi alanı ----------
const LEVEL_LIST=(Array.isArray(window.LEVELS)&&LEVELS.length)?LEVELS:[{id:'A1'},{id:'A2'},{id:'B1'},{id:'B2'},{id:'C1'},{id:'C2'}];
const TOPIC_LIST=Array.isArray(window.TOPICS)?TOPICS:[];
const lvName=id=>{const x=LEVEL_LIST.find(l=>l.id===id);return x?(LANG==='en'?(x.en||x.id):(x.tr||x.id)):id;};
const tpName=id=>{const x=TOPIC_LIST.find(t=>t.id===id);return x?(LANG==='en'?(x.en||x.id):(x.tr||x.id)):id;};
function wordLevel(i){return i<BASE_WORDS.length?String(BASE_WORDS[i][5]||''):'';}
function wordTopics(i){return i<BASE_WORDS.length?String(BASE_WORDS[i][6]||'').split('|').map(s=>s.trim()).filter(Boolean):[];}
// Kendi eklediğin kelimeler her zaman dahil; etiketi olmayan kelimeler de filtreye takılmaz.
// ---------- Bölümler: genel kelimeler ve EAP Exam Vocab ----------
// DECK hangi bölümde çalışıldığını gösterir. İki bölümün günlük paketi ve tekrarları ayrıdır;
// iki bölümde de bulunan bir kelimenin ilerlemesi ortaktır.
let DECK='gen';
function isEap(i){return i<BASE_WORDS.length&&wordTopics(i).includes('eap');}
function eapOnly(i){if(i>=BASE_WORDS.length)return false;const t=wordTopics(i);return t.length===1&&t[0]==='eap';}
function deckOk(i){return DECK==='eap'?isEap(i):!eapOnly(i);}
function TD(p){return DECK==='eap'?p.eapToday:p.today;}
function setTD(p,v){if(DECK==='eap')p.eapToday=v;else p.today=v;}
function eapIds(){const r=[];for(let i=0;i<BASE_WORDS.length;i++)if(isEap(i))r.push(i);return r;}
function deckHome(){return DECK==='eap'?'eap':'home';}
function matchesSel(levels,topics,i){
  if(i>=BASE_WORDS.length)return true;
  if(eapOnly(i))return false;
  const lv=wordLevel(i);
  if(levels&&levels.length&&lv&&!levels.includes(lv))return false;
  const tp=wordTopics(i);
  if(topics&&topics.length&&tp.length&&!tp.some(t=>topics.includes(t)))return false;
  return true;
}
function matchesPrefs(p,i){return matchesSel(p.levels,p.topics,i);}
function deckPick(p,i){return DECK==='eap'?isEap(i):matchesPrefs(p,i);}
function poolIds(p){const r=[];for(let i=0;i<WORDS.length;i++)if(matchesPrefs(p,i))r.push(i);return r;}
function prefsSummary(p){
  const l=(p.levels&&p.levels.length&&p.levels.length<LEVEL_LIST.length)?p.levels.join(', '):L('all levels','tüm seviyeler');
  const t=(p.topics&&p.topics.length&&p.topics.length<TOPIC_LIST.length)?p.topics.map(tpName).join(', '):L('all topics','tüm konular');
  return l+' · '+t;
}

// ---------- Puan / lig ----------
// Bir kelime (ya da kalıp) ilk kez "öğrenildi" seviyesine (en az 1 nokta) çıktığında 1 puan.
// Aynı kelime için puan bir kez verilir; sıfırlama ya da içe aktarma tekrar puan kazandırmaz.
function award(kind,id,wd){
  if(!wd||wd.box<1)return;
  const k=(kind==='phrase'?'p|'+pKey(id):'w|'+wKey(id));
  if(DB.points.awarded[k])return;
  DB.points.awarded[k]=1;
  DB.points.total++;
  const wk=weekKey();DB.points.weekly[wk]=(DB.points.weekly[wk]||0)+1;
}
function markExistingAwarded(){
  const p=prof();
  for(const i in p.words)if(p.words[i].box>=1)DB.points.awarded['w|'+wKey(+i)]=1;
  for(const i in p.phrases)if(p.phrases[i].box>=1)DB.points.awarded['p|'+pKey(+i)]=1;
  for(const k in p.orphW)if(p.orphW[k].box>=1)DB.points.awarded['w|'+k]=1;
  for(const k in p.orphP)if(p.orphP[k].box>=1)DB.points.awarded['p|'+k]=1;
}
function weekPts(points,wk){return(points&&points.weekly&&parseInt(points.weekly[wk||weekKey()]))||0;}

// ---------- Kayıt ve senkronizasyon ----------
const CFG=window.FIREBASE_CONFIG||{};
const DEMO=!CFG.apiKey||/^BURAYA/.test(CFG.apiKey);
// Firebase JS SDK sürümü (yapay zekâ modülü firebase-ai.js için 11.8 ve üstü gerekir).
const SDK_BASE='https://www.gstatic.com/firebasejs/'+(window.FIREBASE_SDK_VERSION||'13.4.0')+'/';
let FB=null, UID=null, USER=null, OTHERS={}, UNSUB=[], writeTimer=null, MY_REVS=new Set(), SYNC='', LAST_SUM='', FRIEND={}, CONTACT_SENT='';
// Yönetici: hatırlatma e-postalarını gönderen kişi. Diğer kullanıcıların e-postalarını sadece o görebilir
// (Firestore kurallarındaki "contacts" bölümüyle aynı olmalı).
const ADMIN_EMAILS=(Array.isArray(window.ADMIN_EMAILS)?window.ADMIN_EMAILS:['acagil@gmail.com']).map(s=>String(s).toLowerCase());
function isAdmin(){return DEMO||!!(USER&&USER.email&&ADMIN_EMAILS.includes(USER.email.toLowerCase()));}
function lastActive(p){const k=Object.keys(p.log||{}).filter(d=>p.log[d]&&p.log[d].answered>0).sort();return k.length?k[k.length-1]:'';}
function recentWeeks(w){const o={},keys=Object.keys(w||{}).sort().slice(-12);keys.forEach(k=>o[k]=w[k]);return o;}
function readCache(){try{const r=localStorage.getItem(CACHE+UID);return r?JSON.parse(r):null;}catch(e){storageOk=false;return null;}}
function save(){
  if(!UID)return;
  try{localStorage.setItem(CACHE+UID,JSON.stringify(ser()));}catch(e){storageOk=false;}
  if(DEMO||!FB)return;
  setSync('wait');
  clearTimeout(writeTimer);writeTimer=setTimeout(pushCloud,2500);
}
async function pushCloud(){
  clearTimeout(writeTimer);writeTimer=null;
  if(DEMO||!FB||!UID)return;
  const rev=Date.now().toString(36)+Math.random().toString(36).slice(2,7);
  MY_REVS.add(rev);
  const p=prof(),st=stats(p);
  // Lig özeti ayrı ve küçük bir kayıtta: herkesin ekranı sadece bunu dinler, böylece
  // biri soru çözdükçe diğerleri büyük ilerleme kayıtlarını tekrar tekrar indirmez.
  const summary={name:p.name,points:{total:DB.points.total,weekly:recentWeeks(DB.points.weekly)},learned:st.learned,mastered:st.mastered,lastActive:lastActive(p)};
  const sumKey=JSON.stringify(summary);
  try{
    const jobs=[FB.fs.setDoc(FB.fs.doc(FB.db,'users',UID),{blob:JSON.stringify(ser()),rev,updatedAt:FB.fs.serverTimestamp()})];
    if(sumKey!==LAST_SUM)jobs.push(FB.fs.setDoc(FB.fs.doc(FB.db,'league',UID),Object.assign({updatedAt:FB.fs.serverTimestamp()},summary)));
    await Promise.all(jobs);
    LAST_SUM=sumKey;
    setSync('ok');return null;
  }catch(e){setSync('err',e&&e.code);return(e&&e.code)||'error';}
}
function setSync(s,code){
  SYNC=s;
  const el=$('#sync');if(!el)return;
  el.className='sync'+(s==='err'?' err':'');
  el.textContent=syncText(code);
}
function syncText(code){
  if(DEMO)return L('Demo mode — saved on this device only','Demo modu — sadece bu cihaza kaydediliyor');
  if(SYNC==='wait')return L('Saving…','Kaydediliyor…');
  if(SYNC==='ok')return L('✓ Saved to cloud','✓ Buluta kaydedildi');
  if(SYNC==='err')return L('⚠ Could not reach the cloud — saved on this device, will retry','⚠ Buluta ulaşılamadı — bu cihaza kaydedildi, tekrar denenecek')+(code?' ('+code+')':'');
  return '';
}
window.addEventListener('online',()=>{if(SYNC==='err')pushCloud();});
window.addEventListener('beforeunload',()=>{if(writeTimer)pushCloud();});

async function initFirebase(){
  const base=SDK_BASE;
  const [appM,au,fs]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);
  const app=appM.initializeApp(CFG);
  const auth=au.getAuth(app);
  let db;
  try{db=fs.initializeFirestore(app,{localCache:fs.persistentLocalCache()});}catch(e){db=fs.getFirestore(app);}
  FB={app,auth,db,au,fs};
  au.getRedirectResult(auth).catch(e=>{V.loginError=loginErr(e);if(V.name==='login')render();});
  au.onAuthStateChanged(auth,u=>{onUser(u);});
}
function loginErr(e){
  const c=e&&e.code||'';
  if(c==='auth/unauthorized-domain')return L('This site address is not authorized in Firebase. Add it under Authentication → Settings → Authorized domains.','Bu site adresi Firebase\'de yetkili değil. Authentication → Settings → Authorized domains kısmına ekle.');
  if(c==='auth/network-request-failed')return L('No internet connection.','İnternet bağlantısı yok.');
  return L('Sign-in failed','Giriş yapılamadı')+(c?' ('+c+')':'');
}
async function signIn(){
  if(!FB)return;
  V.loginError=null;
  const prov=new FB.au.GoogleAuthProvider();
  try{await FB.au.signInWithPopup(FB.auth,prov);}
  catch(e){
    const c=e&&e.code;
    if(c==='auth/popup-blocked'||c==='auth/operation-not-supported-in-this-environment'){try{await FB.au.signInWithRedirect(FB.auth,prov);}catch(e2){V.loginError=loginErr(e2);render();}return;}
    if(c==='auth/popup-closed-by-user'||c==='auth/cancelled-popup-request')return;
    V.loginError=loginErr(e);render();
  }
}
async function signOut(){
  if(writeTimer)await pushCloud();
  stopSubs();
  if(DEMO){UID=null;OTHERS={};go('login');return;}
  try{await FB.au.signOut(FB.auth);}catch(e){}
}
// Hatırlatma e-postaları için: kendi e-postanı ve tercihini kaydet (sadece yönetici okuyabilir).
async function writeContact(){
  if(DEMO||!FB||!UID||!USER||!USER.email)return;
  const p=prof(),data={email:USER.email,name:p.name,remind:p.remind!==false};
  const key=JSON.stringify(data);
  if(key===CONTACT_SENT)return;
  try{await FB.fs.setDoc(FB.fs.doc(FB.db,'contacts',UID),Object.assign({updatedAt:FB.fs.serverTimestamp()},data));CONTACT_SENT=key;}catch(e){}
}
function stopSubs(){UNSUB.forEach(f=>{try{f();}catch(e){}});UNSUB=[];LAST_SUM='';FRIEND={};}
// Arkadaşın kelimeleri sadece ekranı açılınca bir kez indirilir.
async function loadFriend(uid){
  if(DEMO){FRIEND[uid]={blob:OTHERS[uid]&&OTHERS[uid].blob};if(V.name==='friend')render();return;}
  FRIEND[uid]={loading:true};
  try{const s=await FB.fs.getDoc(FB.fs.doc(FB.db,'users',uid));FRIEND[uid]={blob:s.exists()?s.data().blob:'{}'};}
  catch(e){FRIEND[uid]={error:(e&&e.code)||'error'};}
  if(V.name==='friend'&&V.uid===uid)render();
}
async function onUser(u){
  stopSubs();OTHERS={};
  if(!u){UID=null;USER=null;S=null;if(V.name!=='login')go('login');else render();return;}
  USER=u;UID=u.uid;go('loading');
  const ref=FB.fs.doc(FB.db,'users',UID);
  try{
    const snap=await FB.fs.getDoc(ref);
    if(snap.exists()&&snap.data().blob){
      deser(JSON.parse(snap.data().blob));
      if(snap.data().rev)MY_REVS.add(snap.data().rev);
      setSync('ok');
    }else{
      const c=readCache();
      if(c)deser(c);else{DB=freshDB(((u.displayName||'').split(' ')[0]||'Ben').slice(0,20));rebuildWords();rebuildPhrases();}
      const err=await pushCloud();
      if(err==='permission-denied'){noAccess();return;}
    }
  }catch(e){
    if(e&&e.code==='permission-denied'){noAccess();return;}
    const c=readCache();
    if(c){deser(c);setSync('err',e&&e.code);}
    else{V={name:'login',loginError:L('Could not load your data','Verilerin yüklenemedi')+(e&&e.code?' ('+e.code+')':'')};render();return;}
  }
  LANG=DB.lang;
  subscribe(ref);
  writeContact();
  seedAccess();
  S=null;go('home');
  save(); // lig özetinin güncel olduğundan emin ol
}
function subscribe(ref){
  UNSUB.push(FB.fs.onSnapshot(ref,snap=>{
    if(snap.metadata.hasPendingWrites||!snap.exists())return;
    const d=snap.data();
    if(!d.rev||MY_REVS.has(d.rev)||!d.blob)return;
    MY_REVS.add(d.rev);
    // Başka bir cihazdan gelen güncelleme. Soru çözerken araya girmeyelim.
    if(['task','learn','plearn'].includes(V.name)||writeTimer)return;
    try{deser(JSON.parse(d.blob));LANG=DB.lang;try{localStorage.setItem(CACHE+UID,JSON.stringify(ser()));}catch(e){}render();}catch(e){}
  },e=>{if(e&&e.code==='permission-denied')noAccess();}));
  UNSUB.push(FB.fs.onSnapshot(FB.fs.collection(FB.db,'league'),qs=>{
    const o={};qs.forEach(doc=>{if(doc.id!==UID)o[doc.id]=doc.data();});
    OTHERS=o;
    if(['league','friend'].includes(V.name))render();
  },e=>{}));
}
function startDemo(){
  UID='demo';
  const c=readCache();
  if(c)deser(c);else{DB=freshDB(L('Me','Ben'));rebuildWords();rebuildPhrases();}
  LANG=DB.lang;
  // Örnek bir rakip: ligi ve "arkadaşın kelimeleri" ekranını denemek için.
  const fw={},wk=weekKey();
  for(let i=0;i<Math.min(35,BASE_WORDS.length);i++)fw['b:'+norm(BASE_WORDS[i][0])]={box:i<6?4:i<20?2:1,due:todayStr(),ok:3,bad:i%4};
  const last=weekKey(new Date(Date.now()-7*864e5));
  OTHERS={demo_friend:{name:L('Demo friend','Demo Arkadaş'),points:{total:35,weekly:{[wk]:12,[last]:23}},learned:35,mastered:6,lastActive:fmt(new Date(Date.now()-2*864e5)),blob:JSON.stringify({v:2,profile:{name:'Demo',words:fw,phrases:{}},custom:[],customPhrases:[]})}};
  go('home');
}
function setLang(l){
  LANG=l;try{localStorage.setItem('ka-lang',l);}catch(e){}
  if(UID){DB.lang=l;save();}
  render();
}

// ---------- Giriş / durum ekranları ----------
function langBtns(){
  return '<div style="display:flex;justify-content:flex-end"><div class="btnrow" style="margin-top:0"><button class="btn '+(LANG==='tr'?'primary':'')+'" style="padding:6px 12px" onclick="setLang(\'tr\')">TR</button><button class="btn '+(LANG==='en'?'primary':'')+'" style="padding:6px 12px" onclick="setLang(\'en\')">EN</button></div></div>';
}
function loginView(){
  let h=langBtns();
  h+='<h1>'+L('Word Workshop','Kelime Atölyesi')+'</h1><p class="sub">'+L('New words every day — meaning, spelling and use in a sentence. Compete with friends in the weekly league.','Her gün yeni kelimeler — anlamı, yazımı ve cümle içinde kullanımı. Haftalık ligde arkadaşlarınla yarış.')+'</p>';
  h+='<div class="card big">';
  if(DEMO){
    h+='<b>'+L('Demo mode','Demo modu')+'</b><p class="sub">'+L('Firebase is not set up yet (firebase-config.js still has placeholder values). You can try the site; progress is saved only in this browser and the league shows a sample friend.','Firebase henüz ayarlanmadı (firebase-config.js içinde hâlâ örnek değerler var). Siteyi deneyebilirsin; ilerleme sadece bu tarayıcıda saklanır, ligde örnek bir arkadaş görünür.')+'</p><div class="btnrow"><button class="btn primary" onclick="startDemo()">'+L('Try the demo','Demoyu dene')+'</button></div>';
  }else{
    h+='<p class="sub" style="margin-top:0">'+L('Sign in with your Google account. Your progress is kept in the cloud and works on every computer.','Google hesabınla giriş yap. İlerlemen bulutta saklanır, her bilgisayarda çalışır.')+'</p>';
    h+='<div class="btnrow"><button class="btn primary gbtn" '+(FB?'':'disabled')+' onclick="signIn()"><span style="font-weight:800">G</span> '+(FB?L('Sign in with Google','Google ile giriş yap'):L('Connecting…','Bağlanıyor…'))+'</button></div>';
    if(V.loginError)h+='<div class="hint" style="color:var(--bad)">'+esc(V.loginError)+'</div>';
  }
  return h+'</div>';
}
function loadingView(){return '<div class="card big" style="text-align:center;margin-top:60px"><div class="sub">'+L('Loading your progress…','İlerlemen yükleniyor…')+'</div></div>';}
function bootView(){
  if(V.bootError)return langBtns()+'<h1>'+L('Word Workshop','Kelime Atölyesi')+'</h1><div class="card big"><b style="color:var(--bad)">'+L('Could not connect','Bağlanılamadı')+'</b><p class="sub">'+esc(V.bootError)+'</p><div class="btnrow"><button class="btn primary" onclick="location.reload()">'+L('Try again','Tekrar dene')+'</button></div></div>';
  return loadingView();
}
function deniedView(){
  const em=USER&&USER.email?USER.email:'';
  return '<h1>'+L('Word Workshop','Kelime Atölyesi')+'</h1><div class="card big"><b>'+L('This account is not on the list','Bu hesap listede yok')+'</b><p class="sub">'+L('Only invited people can use this site. Ask the site owner to add this e-mail address:','Bu siteyi sadece davet edilen kişiler kullanabilir. Site sahibinden şu e-posta adresini eklemesini iste:')+'</p><p><b>'+esc(em)+'</b></p><p class="sub">'+L('Signed in with the wrong account? Sign out and choose another one.','Yanlış hesapla mı girdin? Çıkış yapıp başka bir hesap seç.')+'</p><div class="btnrow"><button class="btn" onclick="signOut()">'+L('Sign out','Çıkış yap')+'</button><button class="btn ghost" onclick="location.reload()">'+L('Try again','Tekrar dene')+'</button></div></div>';
}

// ---------- Lig ----------
function leagueRows(wk){
  const me={uid:UID,me:true,name:prof().name,points:{total:DB.points.total,weekly:DB.points.weekly},learned:stats(prof()).learned};
  const all=[me].concat(Object.keys(OTHERS).map(u=>{const o=OTHERS[u]||{};return{uid:u,name:String(o.name||L('Someone','Biri')).slice(0,20),points:o.points||{},learned:parseInt(o.learned)||0};}));
  all.forEach(r=>r.w=weekPts(r.points,wk));
  all.sort((a,b)=>b.w-a.w||(parseInt(b.points.total)||0)-(parseInt(a.points.total)||0)||a.name.localeCompare(b.name));
  return all;
}
function myRank(){const rows=leagueRows();return{rank:rows.findIndex(r=>r.me)+1,count:rows.length,pts:weekPts(DB.points)};}
function leagueCard(){
  const r=myRank();
  let h='<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><div><h3>🏆 '+L('Weekly league','Haftalık lig')+'</h3><div class="sub">'+L('This week: ','Bu hafta: ')+'<b>'+r.pts+' '+L('pts','puan')+'</b>'+(r.count>1?' · '+L('rank ','sıralama ')+r.rank+' / '+r.count:'')+'</div></div><button class="btn primary" onclick="go(\'league\')">'+L('Open','Aç')+'</button></div>';
  return h+'<div class="sub" style="margin-top:8px">'+L('1 point for every word or phrase you learn (when it passes its first practice). Resets every Monday.','Öğrendiğin her kelime ya da kalıp için 1 puan (ilk pratiğini geçtiğinde). Her pazartesi sıfırlanır.')+'</div></div>';
}
function leagueView(){
  const wk=weekKey();
  let h='<div class="top"><button class="link" onclick="go(\'home\')">'+L('‹ Back','‹ Geri')+'</button><div class="ttl">🏆 '+L('Weekly league','Haftalık lig')+'</div><span></span></div>';
  h+='<p class="sub">'+esc(weekLabel(wk))+' · '+L('1 point per word or phrase learned. Tap a name to see their words.','Öğrenilen her kelime/kalıp 1 puan. Kelimelerini görmek için bir isme dokun.')+'</p>';
  if(isAdmin())h+='<div class="btnrow" style="margin-top:0"><button class="btn" onclick="go(\'remind\')">📣 '+L('Send reminder','Hatırlatma gönder')+'</button></div>';
  const rows=leagueRows(wk),medal=['🥇','🥈','🥉'];
  h+='<div class="card">'+rows.map((r,i)=>'<div class="lg'+(r.me?' me':'')+'" style="cursor:pointer" onclick="'+(r.me?'go(\'words\')':'openFriend(\''+esc(r.uid)+'\')')+'"><div class="rank">'+(r.w>0&&i<3?medal[i]:(i+1))+'</div><div style="flex:1;min-width:0"><b>'+esc(r.name)+(r.me?' '+L('(you)','(sen)'):'')+'</b><div class="sub">'+r.learned+' '+L('words learned','kelime öğrendi')+' · '+(parseInt(r.points.total)||0)+' '+L('total pts','toplam puan')+'</div></div><div class="pts">'+r.w+'</div></div>').join('')+'</div>';
  if(rows.length<2)h+='<div class="card sub">'+L('No one else has joined yet. When your friend signs in on the site, they appear here automatically.','Henüz başka katılan yok. Arkadaşın siteye giriş yaptığında burada otomatik görünür.')+'</div>';
  // Geçmiş haftalar
  const past=[];
  for(let k=1;k<=8;k++){
    const w=weekKey(new Date(Date.now()-k*7*864e5));
    const rs=leagueRows(w).filter(r=>r.w>0);
    if(rs.length)past.push({w,top:rs[0],tie:rs.length>1&&rs[1].w===rs[0].w});
  }
  if(past.length){
    h+='<div class="card"><h3>'+L('Past weeks','Geçmiş haftalar')+'</h3>'+past.map(x=>'<div class="row"><div><b>'+esc(weekLabel(x.w))+'</b><div class="sub">'+(x.tie?L('Tie','Berabere'):'🏆 '+esc(x.top.name))+'</div></div><div class="lv"><b>'+x.top.w+'</b> <span class="sub">'+L('pts','puan')+'</span></div></div>').join('')+'</div>';
  }
  return h;
}

// ---------- Arkadaşın kelimeleri ----------
function openFriend(uid){go('friend',{uid});loadFriend(uid);}
function friendWords(o){
  let d={};try{d=JSON.parse(o.blob||'{}');}catch(e){}
  const pr=d.profile||{},custom=Array.isArray(d.custom)?d.custom:[];
  const out=[];
  for(const k in (pr.words||{})){
    const w=pr.words[k]||{};let txt,meaning='',pos='';
    if(k.startsWith('c:')){const c=custom[parseInt(k.slice(2))];if(!Array.isArray(c))continue;txt=c[0];pos=c[1];meaning=c[2];}
    else{const i=BW_MAP[k.slice(2)];if(i!==undefined){txt=BASE_WORDS[i][0];pos=BASE_WORDS[i][1];meaning=BASE_WORDS[i][2];}else txt=k.slice(2);}
    const mineI=k.startsWith('b:')?BW_MAP[k.slice(2)]:undefined;
    out.push({txt:String(txt),pos:String(pos||''),meaning:String(meaning||''),box:Math.min(5,parseInt(w.box)||0),ok:parseInt(w.ok)||0,bad:parseInt(w.bad)||0,mine:mineI!==undefined&&!!prof().words[mineI]});
  }
  return out;
}
function friendView(){
  const o=OTHERS[V.uid];
  let h='<div class="top"><button class="link" onclick="go(\'league\')">'+L('‹ League','‹ Lig')+'</button><div class="ttl">'+(o?esc(String(o.name||'').slice(0,20)):'')+'</div><span></span></div>';
  const fr=FRIEND[V.uid];
  if(!o||!fr||fr.loading)return h+'<div class="card">'+L('Loading…','Yükleniyor…')+'</div>';
  if(fr.error)return h+'<div class="card">'+L('Could not load their words','Kelimeleri yüklenemedi')+' ('+esc(fr.error)+') <button class="btn" onclick="loadFriend(V.uid)">'+L('Try again','Tekrar dene')+'</button></div>';
  const list=friendWords(fr);
  const f=V.filter||'all';
  const shown=list.filter(x=>f==='all'||(f==='new'&&!x.mine)).sort((a,b)=>b.box-a.box||a.txt.localeCompare(b.txt));
  const newCount=list.filter(x=>!x.mine).length;
  h+='<div class="grid2" style="margin-top:6px"><div class="stat"><div class="num">'+list.length+'</div><div class="lbl">'+L('Words learned','Öğrenilen kelime')+'</div></div><div class="stat"><div class="num">'+weekPts(o.points)+'</div><div class="lbl">'+L('Points this week','Bu haftaki puan')+'</div></div></div>';
  h+='<div class="btnrow"><button class="btn '+(f==='all'?'primary':'')+'" onclick="V.filter=\'all\';render()">'+L('All','Hepsi')+' ('+list.length+')</button><button class="btn '+(f==='new'?'primary':'')+'" onclick="V.filter=\'new\';render()">'+L("Ones you haven't learned",'Senin henüz öğrenmediklerin')+' ('+newCount+')</button></div>';
  if(!shown.length)return h+'<div class="card sub">'+L('Nothing here yet.','Burada henüz bir şey yok.')+'</div>';
  h+='<div class="card">'+shown.map(x=>'<div class="row"><div><b>'+esc(x.txt)+'</b> <span class="pos">'+esc(x.pos)+'</span>'+(x.mine?' <span class="sub">✓ '+L('you too','sen de')+'</span>':'')+'<div class="sub">'+esc(x.meaning)+'</div></div><div class="lv">'+dots(x.box)+'<div class="sub">'+x.ok+' '+L('correct','doğru')+' · '+x.bad+' '+L('wrong','yanlış')+'</div></div></div>').join('')+'</div>';
  return h;
}

// ---------- Hesap, yedek, içe aktarma ----------
function accountCard(){
  const p=prof();
  let h='<div class="card"><h3>'+L('Account','Hesap')+'</h3>';
  if(V.rename){
    h+='<div style="display:flex;gap:8px;margin-top:8px"><input type="text" id="rn" maxlength="20" value="'+esc(p.name)+'" aria-label="'+L('Name','Ad')+'"><button class="btn primary" onclick="saveName()">'+L('Save','Kaydet')+'</button></div>';
  }else{
    h+='<div class="sub">'+L('Name shown in the league: ','Ligde görünen adın: ')+'<b>'+esc(p.name)+'</b>'+(USER&&USER.email?' · '+esc(USER.email):'')+'</div>';
    h+='<div class="btnrow"><button class="btn" onclick="V.rename=true;render()">'+L('Change name','Adı değiştir')+'</button><button class="btn ghost" onclick="signOut()">'+L('Sign out','Çıkış yap')+'</button></div>';
  }
  h+='<label style="display:flex;gap:10px;align-items:center;margin-top:12px;cursor:pointer"><input type="checkbox" '+(p.remind!==false?'checked':'')+' onchange="setRemind(this.checked)" style="width:20px;height:20px;accent-color:var(--accent)"><span>📧 '+L('Send me reminder e-mails','Bana hatırlatma e-postası gönderilebilir')+'</span></label>';
  h+='<details style="margin-top:14px"'+(V.importPick?' open':'')+'><summary>'+L('Backup / import old progress','Yedek / eski ilerlemeyi içe aktar')+'</summary>';
  h+='<p class="sub">'+L('Your progress is saved to the cloud automatically. You can still copy a backup code:','İlerlemen otomatik olarak buluta kaydedilir. Yine de bir yedek kodu kopyalayabilirsin:')+'</p><textarea id="bk" readonly></textarea><div class="btnrow"><button class="btn" onclick="copyBk()">'+L('Copy code','Kodu kopyala')+'</button></div><div class="msg" id="bkmsg"></div>';
  h+='<p class="sub" style="margin-top:16px">'+L('Paste a backup code here — from this site or from the old Kelime Atölyesi. It replaces your current progress (league points are kept, and imported words don\'t earn points again).','Yedek kodunu buraya yapıştır — bu siteden ya da eski Kelime Atölyesi\'nden olabilir. Mevcut ilerlemenin yerine geçer (lig puanların korunur, içe aktarılan kelimeler tekrar puan kazandırmaz).')+'</p><textarea id="rs"></textarea>';
  if(V.importPick){
    h+='<div class="warn" style="margin-top:10px">'+L('This is a backup from the old site with two profiles. Which one is yours?','Bu, eski siteden iki profilli bir yedek. Hangisi senin?')+'</div><div class="btnrow">'+V.importPick.map(x=>'<button class="btn primary" onclick="doImport(\''+x.k+'\')">'+esc(x.name)+' ('+x.n+' '+L('words','kelime')+')</button>').join('')+'<button class="btn ghost" onclick="V.importPick=null;V.importRaw=null;render()">'+L('Cancel','Vazgeç')+'</button></div>';
  }else h+='<div class="btnrow"><button class="btn" onclick="restore()">'+L('Import','İçe aktar')+'</button></div>';
  h+='<div class="msg" id="rsmsg"></div></details>';
  return h+'</div>';
}
function saveName(){
  const v=($('#rn').value||'').trim().slice(0,20);
  prof().name=v||prof().name;V.rename=false;save();writeContact();render();
}
function setRemind(on){prof().remind=!!on;save();writeContact();}
function copyBk(){
  const b=$('#bk');b.select();
  let ok=false;
  try{ok=document.execCommand('copy');}catch(e){}
  if(!ok&&navigator.clipboard){navigator.clipboard.writeText(b.value).then(()=>{$('#bkmsg').textContent=L('Copied.','Kopyalandı.');}).catch(()=>{});return;}
  $('#bkmsg').textContent=ok?L('Copied.','Kopyalandı.'):L('Could not copy, select the text in the box manually and copy it.','Kopyalanamadı, kutudaki metni elle seçip kopyala.');
}
function restore(){
  const ta=$('#rs');const v=(ta&&ta.value||'').trim();
  const fail=()=>{const m=$('#rsmsg');if(m){m.style.color='var(--bad)';m.textContent=L('This doesn\'t look like a valid backup code.','Bu kod geçerli bir yedek gibi görünmüyor.');}};
  let d;try{d=JSON.parse(v);}catch(e){return fail();}
  if(!d||typeof d!=='object')return fail();
  if(d.v===2&&d.profile){applyImport(d);return;}
  if(d.profiles&&(d.profiles.p1||d.profiles.p2)){
    V.importRaw=d;
    V.importPick=['p1','p2'].filter(k=>d.profiles[k]).map(k=>({k,name:String(d.profiles[k].name||k).slice(0,20),n:Object.keys(d.profiles[k].words||{}).length}));
    render();return;
  }
  fail();
}
function doImport(k){const d=V.importRaw;V.importPick=null;V.importRaw=null;if(d)applyImport(legacyToV2(d,k));}
function applyImport(v2){
  const keepPts=DB.points,keepName=prof().name;
  deser(v2);
  DB.points=keepPts;
  if(!v2.profile||!v2.profile.name)prof().name=keepName;
  markExistingAwarded();
  LANG=DB.lang;save();
  V={name:'home',msg:L('Progress imported.','İlerleme içe aktarıldı.')};render();window.scrollTo(0,0);
}

// ---------- Seviye ve ilgi alanı seçimi ----------
function prefsView(first){
  const p=prof();
  if(!V.selL)V.selL=(p.levels&&p.levels.length)?p.levels.slice():[];
  if(!V.selT)V.selT=(p.topics&&p.topics.length)?p.topics.slice():TOPIC_LIST.map(t=>t.id);
  const sl=V.selL,st=V.selT;
  // Her seçenek için, diğer seçim sabitken kaç kelime olduğunu göster.
  const countL=id=>{let n=0;for(let i=0;i<BASE_WORDS.length;i++)if(wordLevel(i)===id&&matchesSel(null,st,i))n++;return n;};
  const countT=id=>{let n=0;for(let i=0;i<BASE_WORDS.length;i++)if(wordTopics(i).includes(id)&&matchesSel(sl,null,i))n++;return n;};
  let total=0;for(let i=0;i<BASE_WORDS.length;i++)if(matchesSel(sl,st,i))total++;
  let h='';
  if(first)h+=langBtns()+'<h1>'+L('Welcome, ','Hoş geldin, ')+esc(p.name)+'</h1><p class="sub">'+L("Let's tailor the words to you. You can change this any time from Settings.",'Kelimeleri sana göre ayarlayalım. Bunu istediğin zaman Ayarlar\'dan değiştirebilirsin.')+'</p>';
  else h+='<div class="top"><button class="link" onclick="V.selL=null;V.selT=null;go(\'home\')">'+L('‹ Back','‹ Geri')+'</button><div class="ttl">'+L('Level & interests','Seviye ve ilgi alanları')+'</div><span></span></div>';
  h+='<div class="card"><h3>1. '+L('Your level','Seviyen')+'</h3><div class="sub">'+L('Pick your level and the one above it — words you already know can be skipped with one tap.','Kendi seviyeni ve bir üstünü seçmeni öneririz — zaten bildiğin kelimeleri tek dokunuşla atlayabilirsin.')+'</div><div class="btnrow">';
  h+=LEVEL_LIST.map(l=>{const on=sl.includes(l.id),n=countL(l.id);return '<button class="btn '+(on?'primary':'')+'" onclick="togglePref(\'L\',\''+esc(l.id)+'\')">'+esc(lvName(l.id))+' <span style="opacity:.7;font-weight:400">('+n+')</span></button>';}).join('');
  h+='</div></div>';
  h+='<div class="card"><h3>2. '+L('Interests','İlgi alanların')+'</h3><div class="sub">'+L('Which areas do you want words from? Choose as many as you like.','Hangi alanlardan kelime öğrenmek istersin? İstediğin kadar seçebilirsin.')+'</div><div class="btnrow">';
  h+=TOPIC_LIST.map(t=>{const on=st.includes(t.id),n=countT(t.id);return '<button class="btn '+(on?'primary':'')+'" onclick="togglePref(\'T\',\''+esc(t.id)+'\')">'+(t.icon?esc(t.icon)+' ':'')+esc(tpName(t.id))+' <span style="opacity:.7;font-weight:400">('+n+')</span></button>';}).join('');
  h+='</div><div class="btnrow"><button class="link" onclick="V.selT=TOPIC_LIST.map(t=>t.id);render()">'+L('Select all','Hepsini seç')+'</button></div></div>';
  const ok=sl.length>0&&st.length>0;
  h+='<div class="card" style="text-align:center"><div class="sub">'+L('Words matching your selection','Seçimine uyan kelime sayısı')+'</div><div class="score" style="font-size:2.4rem">'+total+'</div>';
  if(!sl.length)h+='<div class="hint">'+L('Choose at least one level.','En az bir seviye seç.')+'</div>';
  else if(!st.length)h+='<div class="hint">'+L('Choose at least one interest.','En az bir ilgi alanı seç.')+'</div>';
  else if(!total)h+='<div class="hint">'+L('There are no words for this selection yet — new words are coming soon. Add a nearby level or another topic for now.','Bu seçime uygun kelime henüz yok — yeni kelimeler yakında eklenecek. Şimdilik yakın bir seviye ya da başka bir konu ekle.')+'</div>';
  h+='<div class="btnrow" style="justify-content:center"><button class="btn primary" '+(ok&&total?'':'disabled')+' onclick="savePrefs()">'+(first?L('Start learning →','Öğrenmeye başla →'):L('Save','Kaydet'))+'</button></div></div>';
  return h;
}
function togglePref(kind,id){
  const a=kind==='L'?V.selL:V.selT,i=a.indexOf(id);
  if(i>=0)a.splice(i,1);else a.push(id);
  render();
}
function savePrefs(){
  const p=prof();
  p.levels=V.selL.slice();p.topics=V.selT.slice();p.prefsSet=true;
  // Henüz başlanmamış bugünkü paketi yeni seçime göre yeniden oluştur.
  if(p.today&&!p.today.introduced)p.today=null; // genel bölüm
  V.selL=null;V.selT=null;
  save();go('home');
}

// ---------- Yapay zekâ ile kelime ekleme (Firebase AI Logic + Gemini) ----------
// Kullanıcı kelime listesi yazar ya da notlarının fotoğrafını yükler; Gemini anlam, tür, seviye
// ve örnek cümle hazırlar. Kullanıcı önizlemede düzeltir, sonra kendi listesine ekler.
const AI_MODELS=(Array.isArray(window.AI_MODELS)&&window.AI_MODELS.length)?window.AI_MODELS:['gemini-3.8-flash','gemini-3.5-flash-lite'];
const AI_MAX=40;
let AIM=null;
async function aiModule(){
  if(AIM)return AIM;
  if(DEMO||!FB)throw{code:'demo'};
  const m=await import(SDK_BASE+'firebase-ai.js');
  const ai=m.getAI(FB.app,{backend:new m.GoogleAIBackend()});
  AIM={m,ai};return AIM;
}
function parseAIJSON(txt){
  let s=String(txt||'').trim().replace(/^```(?:json)?/i,'').replace(/```$/,'').trim();
  try{return JSON.parse(s);}catch(e){}
  const a=s.indexOf('['),b=s.lastIndexOf(']');
  if(a>=0&&b>a){try{return JSON.parse(s.slice(a,b+1));}catch(e){}}
  throw{code:'bad_json'};
}
async function aiGenerate(parts){
  const A=await aiModule();
  let last=null;
  for(const name of AI_MODELS){
    try{
      const model=A.m.getGenerativeModel(A.ai,{model:name,generationConfig:{responseMimeType:'application/json',temperature:0.4}});
      const r=await model.generateContent(parts);
      return parseAIJSON(r.response.text());
    }catch(e){
      last=e;
      const msg=String(e&&(e.message||e.code)||'');
      // Model bulunamadıysa/desteklenmiyorsa sıradakini dene; diğer hatalarda dur.
      if(!/not.?found|404|not supported|unsupported|is not available/i.test(msg))break;
    }
  }
  throw last||{code:'unknown'};
}
const AI_FIELDS='Her öğe için şu alanları içeren bir JSON dizisi döndür (başka hiçbir metin yazma):\n'+
  '- word: İngilizce kelime ya da kalıp (küçük harf; özel isimse olduğu gibi)\n'+
  '- pos: kısa tür: n. / v. / adj. / adv. / phr. / prep. / conj.\n'+
  '- meaning: kısa ve doğru Türkçe anlamı (en fazla 4-5 kelime; birden fazla anlam varsa en yaygın 1-2 tanesi, virgülle)\n'+
  '- level: CEFR seviyesi tahmini: A1, A2, B1, B2, C1 ya da C2\n'+
  '- sentence: kelimeyi doğal kullanan, 6-14 kelimelik, kelimenin seviyesine uygun bir İngilizce cümle; cümledeki kelimeyi {süslü parantez} içine al\n'+
  '- tr: o cümlenin doğal Türkçe çevirisi\n'+
  'Örnek: [{"word":"negotiate","pos":"v.","meaning":"müzakere etmek, pazarlık etmek","level":"B2","sentence":"We need to {negotiate} a better price with the supplier.","tr":"Tedarikçiyle daha iyi bir fiyat için pazarlık yapmamız gerekiyor."}]';
function aiTextPrompt(words){
  return 'Sen Türk öğrencilere İngilizce öğreten deneyimli bir öğretmensin. Aşağıdaki İngilizce kelime/kalıpların her biri için bir sözlük kartı hazırla. Yazım hatası varsa doğru yazımı kullan. İngilizce olmayan ya da anlamsız girişleri atla.\n\n'+AI_FIELDS+'\n\nKelimeler:\n'+words.join('\n');
}
const AI_PHOTO_PROMPT='Sen Türk öğrencilere İngilizce öğreten deneyimli bir öğretmensin. Bu fotoğraf bir öğrencinin İngilizce kelime notları, defteri, ders kitabı sayfası ya da bir metin olabilir. '+
  'Fotoğraftaki öğrenilmek istenen İngilizce kelime ve kalıpları çıkar (en fazla '+AI_MAX+'). El yazısını dikkatle oku. Notta kelimenin yanında Türkçe anlam yazılmışsa ve doğruysa o anlamı kullan. '+
  'Düz bir metin sayfasıysa öğrenci için öğrenmeye değer, temel olmayan kelimeleri seç (the, and, is gibi çok temel kelimeleri alma). Okunamayan kelimeleri atla, tahmin uydurma.\n\n'+AI_FIELDS;

// Fotoğrafı küçült (en uzun kenar 1600 px, JPEG) ve base64'e çevir.
function imageToPart(file){
  return new Promise((resolve,reject)=>{
    const img=new Image(),url=URL.createObjectURL(file);
    img.onload=()=>{
      const k=Math.min(1,1600/Math.max(img.width,img.height));
      const c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
      c.getContext('2d').drawImage(img,0,0,c.width,c.height);
      URL.revokeObjectURL(url);
      const data=c.toDataURL('image/jpeg',0.85).split(',')[1];
      resolve({inlineData:{data,mimeType:'image/jpeg'}});
    };
    img.onerror=()=>{URL.revokeObjectURL(url);reject({code:'bad_image'});};
    img.src=url;
  });
}
function aiErrText(e){
  const c=String(e&&(e.code||'')),m=String(e&&e.message||'');
  if(c==='demo')return L('AI features work only on the real site (not in demo mode).','Yapay zekâ özellikleri sadece gerçek sitede çalışır (demo modunda değil).');
  if(c==='bad_image')return L('This image could not be read. Try a JPG or PNG photo.','Bu görsel okunamadı. JPG ya da PNG bir fotoğraf dene.');
  if(c==='bad_json'||c==='empty')return L('The AI response could not be understood. Please try again.','Yapay zekânın cevabı anlaşılamadı. Lütfen tekrar dene.');
  if(/429|quota|resource.?exhausted|rate/i.test(m))return L('The free AI limit is busy right now. Wait a minute and try again.','Ücretsiz yapay zekâ sınırı şu an dolu. Bir dakika bekleyip tekrar dene.');
  if(/api.?not.?enabled|has not been used|disabled|PERMISSION_DENIED|403/i.test(m))return L('AI Logic is not enabled in Firebase yet (Firebase → AI Logic → Gemini Developer API).','Firebase\'de AI Logic henüz açılmamış (Firebase → AI Logic → Gemini Developer API).');
  if(/network|failed to fetch|import/i.test(m))return L('Could not connect. Check your internet connection.','Bağlanılamadı. İnternet bağlantını kontrol et.');
  return L('AI request failed','Yapay zekâ isteği başarısız oldu')+(m?' ('+m.slice(0,140)+')':'');
}
function normalizeAI(data){
  if(!Array.isArray(data))throw{code:'bad_json'};
  const lv=['A1','A2','B1','B2','C1','C2'],seen=new Set(),out=[];
  for(const o of data){
    if(!o||!o.word||!o.meaning||!o.sentence)continue;
    const w=String(o.word).trim().slice(0,60);if(!w)continue;
    const k=norm(w);if(seen.has(k))continue;seen.add(k);
    const dup=findWordMatch(w)>-1;
    out.push({w,pos:String(o.pos||'—').slice(0,12),meaning:String(o.meaning).slice(0,120),level:lv.includes(String(o.level).toUpperCase())?String(o.level).toUpperCase():'',sentence:wrapWordInSentence(w,String(o.sentence).slice(0,300)),tr:String(o.tr||'').slice(0,300),keep:!dup,dup});
    if(out.length>=AI_MAX)break;
  }
  if(!out.length)throw{code:'empty'};
  return out;
}
async function aiFromText(){
  const ta=$('#ai-text');const raw=(ta&&ta.value||'').trim();
  V.aiText=raw;
  const words=raw.split(/[\n,;]+/).map(s=>s.trim()).filter(Boolean);
  if(!words.length){V.aiError=L('Write at least one word.','En az bir kelime yaz.');render();return;}
  if(words.length>AI_MAX){V.aiError=L('At most '+AI_MAX+' words at a time.','Bir seferde en fazla '+AI_MAX+' kelime.');render();return;}
  V.aiLoading=true;V.aiError=null;render();
  try{V.aiPreview=normalizeAI(await aiGenerate([aiTextPrompt(words)]));}
  catch(e){V.aiError=aiErrText(e);}
  V.aiLoading=false;render();
}
async function aiFromPhoto(input){
  const f=input&&input.files&&input.files[0];if(!f)return;
  V.aiLoading=true;V.aiError=null;render();
  try{const part=await imageToPart(f);V.aiPreview=normalizeAI(await aiGenerate([AI_PHOTO_PROMPT,part]));}
  catch(e){V.aiError=aiErrText(e);}
  V.aiLoading=false;render();
}
function aiEdit(i,field,el){const x=V.aiPreview&&V.aiPreview[i];if(!x)return;if(field==='keep')x.keep=el.checked;else x[field]=el.value;}
function aiAccept(startNow){
  const list=(V.aiPreview||[]).filter(x=>x.keep&&x.w.trim()&&x.meaning.trim());
  if(!list.length){V.aiError=L('Select at least one word.','En az bir kelime seç.');render();return;}
  addCustomEntries(list.map(x=>[x.w.trim(),x.pos,x.meaning.trim(),wrapWordInSentence(x.w.trim(),x.sentence),x.tr,'ai','',x.level]));
  const n=list.length;
  V.aiPreview=null;V.aiOpen=false;V.aiText='';V.aiError=null;
  save();
  if(startNow){startFromSource('ai');return;}
  V.msg=L(n+' words added. They will come first in your next batches.',n+' kelime eklendi. Sonraki paketlerinde öncelikli olarak gelecek.');
  render();window.scrollTo(0,0);
}
function aiCard(){
  let h='<div style="margin:12px 0 16px;padding:14px;border:1px solid var(--accent);border-radius:14px;background:var(--soft)">';
  h+='<b>✨ '+L('Add with AI','Yapay zekâ ile ekle')+'</b><div class="sub">'+L('Write the words or upload a photo of your notes — meaning, level and an example sentence are prepared automatically.','Kelimeleri yaz ya da notlarının fotoğrafını yükle — anlamı, seviyesi ve örnek cümlesi otomatik hazırlanır.')+'</div>';
  if(DEMO)h+='<div class="sub" style="margin-top:6px">'+L('(Works only on the real site, not in demo mode.)','(Sadece gerçek sitede çalışır, demo modunda değil.)')+'</div>';
  if(V.aiLoading){
    return h+'<div class="hint" style="color:var(--accent);margin-top:10px">⏳ '+L('Preparing words… this can take 10–30 seconds.','Kelimeler hazırlanıyor… 10-30 saniye sürebilir.')+'</div></div>';
  }
  if(V.aiPreview){
    const pv=V.aiPreview,dupN=pv.filter(x=>x.dup).length;
    h+='<div class="sub" style="margin-top:10px">'+L('Check the list. Fix anything that was read wrong, untick what you don\'t want.','Listeyi kontrol et. Yanlış okunanları düzelt, istemediklerinin işaretini kaldır.')+(dupN?' '+L(dupN+' already in your list are unticked.',dupN+' tanesi zaten listende olduğu için işaretsiz.'):'')+'</div>';
    h+='<div style="margin-top:8px">'+pv.map((x,i)=>'<div class="row" style="align-items:flex-start;gap:10px"><input type="checkbox" '+(x.keep?'checked':'')+' onchange="aiEdit('+i+',\'keep\',this)" style="width:20px;height:20px;margin-top:10px;accent-color:var(--accent)"><div style="flex:1;min-width:0;display:grid;gap:6px"><div style="display:flex;gap:6px"><input type="text" value="'+esc(x.w)+'" oninput="aiEdit('+i+',\'w\',this)" style="flex:1;padding:8px 10px;font-weight:700" aria-label="'+L('Word','Kelime')+'"><span class="pos" style="align-self:center">'+esc(x.pos)+(x.level?' · '+esc(x.level):'')+'</span></div><input type="text" value="'+esc(x.meaning)+'" oninput="aiEdit('+i+',\'meaning\',this)" style="padding:8px 10px" aria-label="'+L('Meaning','Anlam')+'"><div class="sub">'+hl(x.sentence)+'<br>'+esc(x.tr)+(x.dup?'<br><span style="color:var(--warn)">'+L('Already in your list','Zaten listende var')+'</span>':'')+'</div></div></div>').join('')+'</div>';
    if(V.aiError)h+='<div class="hint">'+esc(V.aiError)+'</div>';
    h+='<div class="btnrow"><button class="btn primary" onclick="aiAccept(true)">'+L('Add and learn now','Ekle ve hemen öğren')+'</button><button class="btn" onclick="aiAccept(false)">'+L('Just add','Sadece ekle')+'</button><button class="btn ghost" onclick="V.aiPreview=null;V.aiError=null;render()">'+L('Cancel','Vazgeç')+'</button></div>';
    return h+'</div>';
  }
  h+='<textarea id="ai-text" style="margin-top:10px;font-family:inherit;font-size:.95rem" placeholder="'+L('e.g. negotiate, reluctant, take over, thrive (one per line or comma-separated, max '+AI_MAX+')','örn. negotiate, reluctant, take over, thrive (her satıra bir tane ya da virgülle, en fazla '+AI_MAX+')')+'">'+esc(V.aiText||'')+'</textarea>';
  h+='<div class="btnrow"><button class="btn primary" onclick="aiFromText()">✨ '+L('Prepare from list','Listeden hazırla')+'</button>';
  h+='<label class="btn" style="cursor:pointer">📷 '+L('From a photo','Fotoğraftan')+'<input type="file" accept="image/*" style="display:none" onchange="aiFromPhoto(this)"></label></div>';
  if(V.aiError)h+='<div class="hint">'+esc(V.aiError)+'</div>';
  return h+'</div>';
}

// ---------- 📘 EAP Exam Vocab (ayrı sayfa) ----------
function eapStats(p){
  const ids=eapIds(),learned=ids.filter(i=>p.words[i]);
  return{total:ids.length,learned:learned.length,mastered:learned.filter(i=>p.words[i].box>=4).length};
}
function eapCard(p){
  const st=eapStats(p),pct=st.total?Math.round(st.learned/st.total*100):0;
  let h='<div class="card" style="border-color:var(--accent);cursor:pointer" onclick="go(\'eap\')"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><div><h3>📘 EAP Exam Vocab</h3><div class="sub">'+L('Exam vocabulary — ','Sınav kelimeleri — ')+'<b>'+st.learned+' / '+st.total+'</b> '+L('learned','öğrenildi')+'</div></div><button class="btn primary" onclick="event.stopPropagation();go(\'eap\')">'+L('Open','Aç')+' →</button></div>';
  return h+'<div class="bar"><i style="width:'+pct+'%"></i></div></div>';
}
function eapView(){
  const p=prof();
  if(ensureToday(p))save();
  const st=eapStats(p),t=p.eapToday,due=dueIds(p).length,pct=st.total?Math.round(st.learned/st.total*100):0;
  const left=reviewLeft(p);
  let h='<div class="top"><button class="link" onclick="go(\'home\')">'+L('‹ Home','‹ Ana sayfa')+'</button><span class="sub">'+L('Easy → hard','Kolaydan zora')+'</span></div>';
  h+='<h1>📘 EAP Exam Vocab</h1><p class="sub">'+L('Academic exam vocabulary. This section has its own daily batch and reviews, separate from your general words.','Akademik sınav kelimeleri. Bu bölümün günlük paketi ve tekrarları genel kelimelerinden ayrıdır.')+'</p>';
  if(V.msg)h+='<div class="msg">'+esc(V.msg)+'</div>';
  h+='<div class="grid2" style="margin-top:12px"><div class="stat"><div class="num">'+st.learned+'<span class="sub"> / '+st.total+'</span></div><div class="lbl">'+L('Words learned','Öğrenilen kelime')+'</div></div><div class="stat"><div class="num">'+st.mastered+'</div><div class="lbl">'+L('Words mastered','Ustalaşılan kelime')+'</div></div></div>';
  h+='<div class="bar"><i style="width:'+pct+'%"></i></div><div class="sub">'+L('EAP progress','EAP ilerlemesi')+' %'+pct+'</div>';
  // Seviyelere göre ilerleme
  const byLv={};eapIds().forEach(i=>{const lv=wordLevel(i)||'—';(byLv[lv]=byLv[lv]||{n:0,l:0}).n++;if(p.words[i])byLv[lv].l++;});
  h+='<div class="card"><h3>'+L('Progress by level','Seviyelere göre ilerleme')+'</h3>'+Object.keys(byLv).sort().map(lv=>{const x=byLv[lv],q=Math.round(x.l/x.n*100);return '<div style="display:flex;align-items:center;gap:10px;margin-top:8px"><b style="width:34px">'+esc(lv)+'</b><div class="bar" style="flex:1;margin:0"><i style="width:'+q+'%"></i></div><span class="sub" style="width:70px;text-align:right">'+x.l+' / '+x.n+'</span></div>';}).join('')+'</div>';
  h+='<div class="card"><h3>'+L('Study plan','Çalışma planı')+'</h3>';
  if(!t||!t.ids.length){
    h+='<p class="sub">'+L("You've learned every EAP word. Keep them fresh with reviews and practice.",'Tüm EAP kelimelerini öğrendin. Tekrar ve antrenmanla taze tut.')+'</p>';
  }else{
    const title=LANG==='en'?('Learn '+t.ids.length+' new word'+(t.ids.length===1?'':'s')):(t.ids.length+' yeni kelimeyi öğren');
    h+=step(1,title,L('Meaning, spelling and example sentence','Anlam, yazılış ve örnek cümle'),t.practiced,true,t.practiced?L('Review','Tekrar bak'):L('Start','Başla'),'go(\'learn\')');
    h+=step(2,L('Practice','Pratik yap'),L('Meaning, spelling and sentence use','Anlam, yazım ve cümle içinde kullanım')+' ('+(t.ids.length*3)+' '+L('questions','soru')+')',t.practiced,t.introduced,t.practiced?L('Done','Tamamlandı'):L('Start','Başla'),'askListen(\'practice\')');
    if(t.practiced&&hasMoreWords(p))h+='<div class="step done"><div class="sn">✓</div><div class="sb"><b>'+L('Move to '+(p.batchSize||10)+' new words','Yeni '+(p.batchSize||10)+' kelimeye geç')+'</b><div class="sub">'+L('Continue right away, no waiting','Beklemeden hemen devam et')+'</div></div><button class="btn primary" onclick="nextBatch()">'+L('Continue','Devam et')+'</button></div>';
  }
  h+=step(t&&t.ids.length?3:1,L('Review','Tekrar'),L('EAP words due: ','Zamanı gelen EAP kelimeleri: ')+due+(left===0&&due>0?L(' · daily limit reached, the rest tomorrow',' · günlük sınıra ulaştın, kalanlar yarın'):(p.reviewCap&&due>left?L(' · '+left+' left today',' · bugün '+left+' hakkın kaldı'):'')),false,due>0&&left>0,L('Review now','Tekrar et'),'askListen(\'review\')');
  h+=step(t&&t.ids.length?4:2,L('General practice','Genel antrenman'),L('Mixed practice with the '+st.learned+' EAP words you know','Öğrendiğin '+st.learned+' EAP kelimesiyle karışık çalışma'),false,st.learned>0,L('Start','Başla'),'askListen(\'general\')');
  h+='</div>';
  h+='<div class="btnrow"><button class="btn block" onclick="go(\'words\',{deck:\'eap\'})">📘 '+L('My EAP words','EAP kelimelerim')+' ('+st.learned+')</button></div>';
  h+='<p class="sub" style="margin-top:14px">'+L('Words you learn here also count in the weekly league (1 point each). Batch size and the daily review limit are shared with Settings on the home page.','Burada öğrendiğin kelimeler de haftalık ligde sayılır (her biri 1 puan). Paket büyüklüğü ve günlük tekrar sınırı ana sayfadaki Ayarlar ile ortaktır.')+'</p>';
  return h;
}

// ---------- Dinleme sorusu: çalışmanın başında ----------
// Kelime çalışması (pratik, tekrar, genel antrenman) başlamadan önce kullanıcıya
// dinleme soruları için uygun ortamda olup olmadığı sorulur.
const STARTERS={practice:()=>startPractice(),review:()=>startReview(),general:()=>startGeneral()};
function askListen(kind){
  const p=prof(),f=STARTERS[kind];
  if(!f)return;
  if(!TTS_OK){LISTEN=false;f();return;}
  if(p.listenMode==='on'){LISTEN=true;f();return;}
  if(p.listenMode==='off'){LISTEN=false;f();return;}
  go('listen',{next:kind});
}
function chooseListen(v){
  const f=STARTERS[V.next];
  LISTEN=!!v;
  if(f)f();
  if(V.name==='listen')goHome(); // başlatılacak soru yoksa geri dön
}
function listenView(){
  let h='<div class="top"><button class="link" onclick="goHome()">'+L('‹ Back','‹ Geri')+'</button><div class="ttl">'+(DECK==='eap'?'📘 EAP':'')+'</div><span></span></div>';
  h+='<div class="card big" style="text-align:center;margin-top:24px"><div style="font-size:3rem;line-height:1">🎧</div>';
  h+='<h2 style="margin-top:12px">'+L('Can you listen right now?','Dinleme için uygun bir ortamda mısın?')+'</h2>';
  h+='<p class="sub" style="margin:10px auto 0;max-width:460px">'+L('In this session some words will be read aloud and you\'ll write what you hear. Choose "Yes" if you have headphones or you are somewhere quiet.','Bu çalışmada bazı kelimeler sesli okunacak ve duyduğunu yazman istenecek. Kulaklığın varsa ya da sessiz bir yerdeysen "Evet"i seç.')+'</p>';
  h+='<div class="btnrow" style="justify-content:center;margin-top:18px"><button class="btn primary" onclick="chooseListen(true)">🎧 '+L('Yes, I can listen','Evet, dinleyebilirim')+'</button><button class="btn" onclick="chooseListen(false)">🔇 '+L('No, study silently','Hayır, sessiz çalışayım')+'</button></div>';
  h+='<div style="margin-top:14px"><button class="link" onclick="speak(\'Hello! Can you hear me?\')">🔊 '+L('Test the sound','Sesi dene')+'</button></div>';
  h+='<p class="sub" style="margin-top:10px">'+L('If you choose "No", writing questions replace the listening ones.','"Hayır" dersen dinleme soruları yerine yazma soruları gelir.')+'</p></div>';
  h+='<p class="sub" style="text-align:center">'+L('Don\'t want this question every time? Change it under Settings → Listening questions.','Bu soruyu her seferinde görmek istemezsen Ayarlar → Dinleme soruları kısmından değiştirebilirsin.')+'</p>';
  return h;
}

// ---------- 📣 Hatırlatma e-postası (sadece yönetici) ----------
// Yönetici tek tıkla Gmail'i (ya da e-posta uygulamasını) hazır mesajla açar.
// Alıcılar gizli alıcı (BCC) olur; kimse diğerlerinin adresini görmez.
let CONTACTS=null; // [{uid,email,name,remind}]
function siteUrl(){return location.origin+location.pathname.replace(/index\.html$/,'');}
async function loadContacts(force){
  if(CONTACTS&&!force)return;
  V.rmLoading=true;V.rmError=null;
  if(DEMO){
    CONTACTS=[{uid:'demo',email:'ben@example.com',name:prof().name,remind:true},{uid:'demo_friend',email:'arkadas@example.com',name:L('Demo friend','Demo Arkadaş'),remind:true}];
    V.rmLoading=false;if(V.name==='remind')render();return;
  }
  try{
    const qs=await FB.fs.getDocs(FB.fs.collection(FB.db,'contacts'));
    const list=[];qs.forEach(d=>{const x=d.data()||{};if(x.email)list.push({uid:d.id,email:String(x.email),name:String(x.name||''),remind:x.remind!==false});});
    CONTACTS=list;
  }catch(e){
    V.rmError=(e&&e.code==='permission-denied')
      ?L('No permission to read e-mail addresses. Update the Firestore rules (contacts section) as described.','E-posta adreslerini okuma izni yok. Firestore kurallarını (contacts bölümü) anlatıldığı gibi güncelle.')
      :L('Could not load the addresses','Adresler yüklenemedi')+(e&&e.code?' ('+e.code+')':'');
  }
  V.rmLoading=false;if(V.name==='remind')render();
}
// Herkesin adı, son çalışma günü ve haftalık puanı (lig kayıtları + kendi verin).
function remindPeople(){
  const wk=weekKey(),rows=[];
  const me={uid:UID,name:prof().name,lastActive:lastActive(prof()),w:weekPts(DB.points,wk),total:DB.points.total};
  const byUid={};byUid[UID]=me;
  for(const u in OTHERS){const o=OTHERS[u]||{};byUid[u]={uid:u,name:String(o.name||'').slice(0,20),lastActive:String(o.lastActive||''),w:weekPts(o.points,wk),total:parseInt(o.points&&o.points.total)||0};}
  for(const c of (CONTACTS||[])){const b=byUid[c.uid]||{uid:c.uid,name:c.name,lastActive:'',w:0,total:0};rows.push(Object.assign({},b,{email:c.email,remind:c.remind,name:b.name||c.name||c.email}));}
  const noEmail=Object.values(byUid).filter(b=>!(CONTACTS||[]).some(c=>c.uid===b.uid));
  return{rows,noEmail};
}
function daysAgo(d){if(!d)return null;const a=new Date(d+'T12:00:00'),b=new Date(todayStr()+'T12:00:00');return Math.round((b-a)/864e5);}
function agoText(d){const n=daysAgo(d);if(n===null)return L('no study yet','henüz çalışmadı');if(n===0)return L('today','bugün');if(n===1)return L('yesterday','dün');return n+' '+L('days ago','gün önce');}
function leagueLines(n){
  const rows=leagueRows().filter(r=>r.w>0).slice(0,n||100),medal=['🥇','🥈','🥉'];
  if(!rows.length)return L('No points yet this week — be the first!','Bu hafta henüz puan alan yok — ilk sen ol!');
  return rows.map((r,i)=>(medal[i]||((i+1)+'.'))+' '+r.name+' — '+r.w+' '+L('pts','puan')).join('\n');
}
function msgDaily(){
  const subj=L('Your words are waiting for you today 📚','Kelime Atölyesi — bugünkü kelimelerin seni bekliyor 📚');
  const body=L('Hi! 👋','Merhaba! 👋')+'\n\n'+
    L("You haven't studied on Kelime Atölyesi today yet. Spend just 10 minutes on your new words and reviews — and keep your streak going! 🔥",'Bugün henüz Kelime Atölyesi\'nde çalışmadın. Sadece 10 dakika ayırıp yeni kelimelerini öğrenebilir ve tekrarlarını yapabilirsin — serini bozma! 🔥')+'\n\n'+
    '🏆 '+L("This week's league so far:",'Bu haftanın ligi şu an:')+'\n'+leagueLines(3)+'\n\n'+
    '👉 '+siteUrl()+'\n\n'+L('See you there!','Görüşmek üzere!')+'\n'+prof().name;
  return{subj,body};
}
function msgWeekly(){
  const subj=L('Weekly league results 🏆','Kelime Atölyesi — haftalık lig sonuçları 🏆');
  const top=leagueRows().filter(r=>r.w>0);
  const body=L('Hi everyone! 👋','Merhaba herkese! 👋')+'\n\n'+
    L("Here is this week's league:",'Bu haftanın lig sıralaması:')+' ('+weekLabel(weekKey())+')\n\n'+leagueLines(100)+'\n\n'+
    (top.length?L('Congratulations ','Tebrikler ')+top[0].name+'! 🎉\n\n':'')+
    L('A new week starts on Monday — every word you learn is 1 point.','Yeni hafta pazartesi başlıyor — öğrendiğin her kelime 1 puan.')+'\n\n'+
    '👉 '+siteUrl()+'\n\n'+prof().name;
  return{subj,body};
}
function remindTargets(kind){
  const {rows}=remindPeople();
  const ok=rows.filter(r=>r.remind!==false&&r.email&&allowedEmail(r.email));
  return kind==='daily'?ok.filter(r=>daysAgo(r.lastActive)!==0):ok;
}
function myEmail(){return (USER&&USER.email)||'';}
function rmCompose(kind,how){
  const t=remindTargets(kind),m=kind==='daily'?msgDaily():msgWeekly();
  const me=myEmail().toLowerCase();
  const bcc=t.map(r=>r.email).filter(e=>e.toLowerCase()!==me);
  if(!bcc.length&&!t.length){V.rmMsg=L('Nobody to send to.','Gönderilecek kimse yok.');render();return;}
  const enc=encodeURIComponent;
  if(how==='gmail'){
    const url='https://mail.google.com/mail/?view=cm&fs=1&to='+enc(myEmail())+'&bcc='+enc(bcc.join(','))+'&su='+enc(m.subj)+'&body='+enc(m.body);
    window.open(url,'_blank');
  }else{
    location.href='mailto:'+enc(myEmail())+'?bcc='+enc(bcc.join(','))+'&subject='+enc(m.subj)+'&body='+enc(m.body);
  }
}
function rmCopy(kind,what){
  const t=remindTargets(kind),m=kind==='daily'?msgDaily():msgWeekly();
  const text=what==='emails'?t.map(r=>r.email).join(', '):(m.subj+'\n\n'+m.body);
  const done=()=>{V.rmMsg=what==='emails'?L('Addresses copied — paste them into BCC.','Adresler kopyalandı — gizli alıcı (BCC) kısmına yapıştır.'):L('Message copied.','Mesaj kopyalandı.');render();};
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(text).then(done).catch(()=>fallbackCopy(text,done));}else fallbackCopy(text,done);
}
function fallbackCopy(text,done){const ta=document.createElement('textarea');ta.value=text;document.body.appendChild(ta);ta.select();try{document.execCommand('copy');}catch(e){}ta.remove();done();}
function remindCard(){
  return '<div class="card" style="border-style:dashed"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><div><h3>📣 '+L('Send a reminder','Hatırlatma gönder')+'</h3><div class="sub">'+L('Only you can see this.','Bunu sadece sen görüyorsun.')+'</div></div><button class="btn" onclick="go(\'remind\')">'+L('Open','Aç')+'</button></div></div>';
}
function rmButtons(kind,n){
  if(!n)return '';
  return '<div class="btnrow"><button class="btn primary" onclick="rmCompose(\''+kind+'\',\'gmail\')">📧 '+L('Open in Gmail','Gmail\'de aç')+'</button><button class="btn" onclick="rmCompose(\''+kind+'\',\'mailto\')">'+L('Open in mail app','E-posta uygulamasında aç')+'</button></div>'+
    '<div class="btnrow" style="margin-top:6px"><button class="link" onclick="rmCopy(\''+kind+'\',\'emails\')">📋 '+L('Copy addresses','Adresleri kopyala')+'</button><button class="link" onclick="rmCopy(\''+kind+'\',\'msg\')">📋 '+L('Copy message','Mesajı kopyala')+'</button></div>';
}
function remindView(){
  let h='<div class="top"><button class="link" onclick="go(\'home\')">'+L('‹ Back','‹ Geri')+'</button><div class="ttl">📣 '+L('Reminders','Hatırlatmalar')+'</div><span></span></div>';
  if(!isAdmin())return h+'<div class="card">'+L('Only the site owner can send reminders.','Hatırlatmaları sadece site sahibi gönderebilir.')+'</div>';
  if(!CONTACTS&&!V.rmLoading&&!V.rmError){V.rmLoading=true;setTimeout(()=>{loadContacts();if(!ACCESS)loadAccess().then(()=>{if(V.name==='remind')render();}).catch(()=>{});},0);}
  h+='<p class="sub">'+L('Recipients are added as BCC, so nobody sees the others\' addresses. Nothing is sent until you press Send in your mail app.','Alıcılar gizli alıcı (BCC) olarak eklenir, kimse diğerlerinin adresini görmez. Mail uygulamasında "Gönder"e basmadan hiçbir şey gitmez.')+'</p>';
  if(V.rmMsg)h+='<div class="msg">'+esc(V.rmMsg)+'</div>';
  if(V.rmLoading||(!CONTACTS&&!V.rmError))return h+'<div class="card">'+L('Loading addresses…','Adresler yükleniyor…')+'</div>';
  if(V.rmError)return h+'<div class="card"><b style="color:var(--bad)">'+esc(V.rmError)+'</b><div class="btnrow"><button class="btn" onclick="CONTACTS=null;V.rmError=null;loadContacts(true)">'+L('Try again','Tekrar dene')+'</button></div></div>';
  const {rows,noEmail}=remindPeople();
  const daily=remindTargets('daily'),all=remindTargets('weekly');
  // 1) Bugün çalışmayanlar
  h+='<div class="card"><h3>1. '+L("Haven't studied today",'Bugün çalışmayanlar')+' ('+daily.length+')</h3><div class="sub">⏰ '+L('Suggested: every day at 19:00.','Önerilen: her gün 19:00.')+'</div>';
  if(!daily.length)h+='<p>'+L('Everyone has studied today 🎉','Bugün herkes çalıştı 🎉')+'</p>';
  else h+='<div style="margin-top:8px">'+daily.map(r=>'<div class="row"><div><b>'+esc(r.name)+'</b><div class="sub">'+esc(r.email)+'</div></div><div class="lv sub">'+L('last study: ','son çalışma: ')+esc(agoText(r.lastActive))+'</div></div>').join('')+'</div>';
  h+=rmButtons('daily',daily.length)+'</div>';
  // 2) Haftalık lig özeti
  h+='<div class="card"><h3>2. '+L('Weekly league summary','Haftalık lig özeti')+' ('+all.length+')</h3><div class="sub">⏰ '+L('Suggested: Sunday evening, to everyone.','Önerilen: pazar akşamı, herkese.')+'</div>';
  h+='<pre style="white-space:pre-wrap;background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:12px;font:inherit;font-size:.9rem;margin-top:10px">'+esc(leagueLines(100))+'</pre>';
  h+=rmButtons('weekly',all.length)+'</div>';
  // Uyarılar
  const off=rows.filter(r=>r.remind===false);
  if(off.length)h+='<p class="sub">🔕 '+L('Turned reminders off: ','Hatırlatmayı kapatanlar: ')+off.map(r=>esc(r.name)).join(', ')+'</p>';
  if(noEmail.length)h+='<p class="sub">ℹ️ '+L('No e-mail saved yet (they need to open the updated site once): ','E-postası henüz kayıtlı değil (güncel siteyi bir kez açmaları gerekiyor): ')+noEmail.map(r=>esc(r.name||'?')).join(', ')+'</p>';
  h+='<div class="btnrow"><button class="link" onclick="CONTACTS=null;loadContacts(true)">↻ '+L('Refresh list','Listeyi yenile')+'</button></div>';
  return h;
}

// ---------- 👥 Kullanıcılar ve erişim (sadece yönetici) ----------
// Siteye kimlerin girebileceği Firestore'daki config/access kaydında tutulur:
// { emails:[...], open:true/false }. Firestore kuralları listeyi buradan okur, yani yönetici
// e-posta ekleyip çıkarmak için artık kuralları düzenlemek zorunda değil.
// config/status { open } giriş yapan herkes tarafından okunabilir: site kapalıyken
// kullanıcıya "site geçici olarak kapalı" demek için.
const DEFAULT_ALLOWED=['basdurakabdullah@gmail.com','asinurcvdr@gmail.com','basarerses@gmail.com','aysefeyzayildirim34@gmail.com'];
const EMAIL_RE=/^[^\s@,;'"]+@[^\s@,;'"]+\.[^\s@,;'"]+$/;
let ACCESS=null; // {emails:[], open:true}
function accessRef(){return FB.fs.doc(FB.db,'config','access');}
function statusRef(){return FB.fs.doc(FB.db,'config','status');}
function cleanEmail(e){return String(e||'').trim().toLowerCase();}
function allowedEmail(e){e=cleanEmail(e);if(DEMO&&e==='ben@example.com')return true;return ADMIN_EMAILS.includes(e)||!ACCESS||ACCESS.emails.includes(e);}
async function loadAccess(force){
  if(ACCESS&&!force)return ACCESS;
  if(DEMO){ACCESS=ACCESS||{emails:DEFAULT_ALLOWED.concat(['arkadas@example.com']),open:true};return ACCESS;}
  const s=await FB.fs.getDoc(accessRef());
  if(s.exists()){
    const d=s.data()||{};
    ACCESS={emails:(Array.isArray(d.emails)?d.emails:[]).map(cleanEmail).filter(Boolean),open:d.open!==false};
  }else{
    // İlk kez: önceki listedeki herkesi geri yükle.
    ACCESS={emails:DEFAULT_ALLOWED.slice(),open:true};
    await saveAccess();
  }
  return ACCESS;
}
async function saveAccess(){
  if(DEMO)return;
  const t=FB.fs.serverTimestamp();
  await FB.fs.setDoc(accessRef(),{emails:ACCESS.emails,open:ACCESS.open,updatedAt:t});
  await FB.fs.setDoc(statusRef(),{open:ACCESS.open,updatedAt:t});
}
// Yönetici giriş yaptığında liste yoksa oluşturulur (kurallar henüz güncellenmediyse sessizce geçer).
function seedAccess(){if(isAdmin()&&!DEMO)loadAccess().catch(()=>{});}
// Erişim reddedildiğinde: site mi kapalı, yoksa kişi listede mi yok?
async function noAccess(){
  let closed=false;
  try{const s=await FB.fs.getDoc(statusRef());closed=s.exists()&&s.data().open===false;}catch(e){}
  go(closed?'closed':'denied');
}
function closedView(){
  return '<h1>'+L('Word Workshop','Kelime Atölyesi')+'</h1><div class="card big" style="text-align:center"><div style="font-size:2.6rem">🔒</div><h2 style="margin-top:8px">'+L('The site is temporarily closed','Site geçici olarak kapalı')+'</h2><p class="sub">'+L('Your progress is safe. Please check back a bit later.','İlerlemen güvende. Lütfen biraz sonra tekrar dene.')+'</p><div class="btnrow" style="justify-content:center"><button class="btn" onclick="location.reload()">'+L('Try again','Tekrar dene')+'</button><button class="btn ghost" onclick="signOut()">'+L('Sign out','Çıkış yap')+'</button></div></div>';
}
function adminCard(){
  return '<div class="card" style="border-style:dashed"><h3>🛠️ '+L('Admin','Yönetim')+'</h3><div class="sub">'+L('Only you can see this.','Bunu sadece sen görüyorsun.')+'</div><div class="btnrow"><button class="btn primary" onclick="go(\'users\')">👥 '+L('Users & access','Kullanıcılar ve erişim')+'</button><button class="btn" onclick="go(\'remind\')">📣 '+L('Send reminder','Hatırlatma gönder')+'</button></div></div>';
}
function acRun(p,ok){
  V.acBusy=true;V.acError=null;render();
  return Promise.resolve(p).then(()=>{V.acBusy=false;if(ok)V.acMsg=ok;render();}).catch(e=>{
    V.acBusy=false;
    V.acError=(e&&e.code==='permission-denied')
      ?L('No permission. Update the Firestore rules as described first.','İzin yok. Önce Firestore kurallarını anlatıldığı gibi güncelle.')
      :L('Could not save','Kaydedilemedi')+(e&&e.code?' ('+e.code+')':'');
    render();
  });
}
function acAdd(){
  const el=$('#ac-email'),raw=el?el.value:'';
  const list=raw.split(/[\s,;]+/).map(cleanEmail).filter(Boolean);
  V.acMsg=null;V.acError=null;V.acAdded=null;
  if(!list.length){V.acError=L('Write an e-mail address.','Bir e-posta adresi yaz.');render();return;}
  const bad=list.filter(e=>!EMAIL_RE.test(e));
  if(bad.length){V.acError=L('Not a valid e-mail: ','Geçerli bir e-posta değil: ')+bad.join(', ');V.acDraft=raw;render();return;}
  const fresh=list.filter(e=>!ACCESS.emails.includes(e)&&!ADMIN_EMAILS.includes(e));
  if(!fresh.length){V.acError=L('Already on the list.','Zaten listede var.');render();return;}
  const before=ACCESS.emails.slice();
  ACCESS.emails=ACCESS.emails.concat(fresh);
  V.acDraft='';V.acAdded=fresh;
  acRun(saveAccess(),fresh.length===1?L(fresh[0]+' added.',fresh[0]+' eklendi.'):L(fresh.length+' people added.',fresh.length+' kişi eklendi.')).then(()=>{if(V.acError){ACCESS.emails=before;V.acAdded=null;render();}});
}
async function acRemoveConfirm(email,alsoLeague){
  const before=ACCESS.emails.slice();
  ACCESS.emails=ACCESS.emails.filter(e=>e!==email);
  V.acRemove=null;V.acAdded=null;
  const job=(async()=>{
    await saveAccess();
    if(alsoLeague&&!DEMO){
      const c=(CONTACTS||[]).find(x=>cleanEmail(x.email)===email);
      if(c){try{await FB.fs.deleteDoc(FB.fs.doc(FB.db,'league',c.uid));delete OTHERS[c.uid];}catch(e){}}
    }
    if(alsoLeague&&DEMO){const c=(CONTACTS||[]).find(x=>cleanEmail(x.email)===email);if(c)delete OTHERS[c.uid];}
  })();
  await acRun(job,L(email+' removed.',email+' çıkarıldı.'));
  if(V.acError){ACCESS.emails=before;render();}
}
function acSetOpen(open){
  const before=ACCESS.open;
  ACCESS.open=!!open;V.acConfirmClose=false;
  acRun(saveAccess(),open?L('The site is open again.','Site tekrar açıldı.'):L('The site is closed. Only you can sign in.','Site kapatıldı. Sadece sen girebilirsin.')).then(()=>{if(V.acError){ACCESS.open=before;render();}});
}
function inviteMsg(){
  const subj=L("You're invited to Kelime Atölyesi 📚",'Kelime Atölyesi\'ne davetlisin 📚');
  const body=L('Hi! 👋','Merhaba! 👋')+'\n\n'+
    L("I've added you to Kelime Atölyesi, where we learn English words together. Sign in with your Google account (this e-mail address):",'Seni birlikte İngilizce kelime çalıştığımız Kelime Atölyesi\'ne ekledim. Bu e-posta adresinin Google hesabıyla giriş yapabilirsin:')+'\n\n'+
    '👉 '+siteUrl()+'\n\n'+
    L('After signing in, choose your level and interests and start. See you in the weekly league! 🏆','Giriş yapınca seviyeni ve ilgi alanlarını seçip başlayabilirsin. Haftalık ligde görüşürüz! 🏆')+'\n\n'+prof().name;
  return{subj,body};
}
function acInvite(emails){
  const m=inviteMsg(),enc=encodeURIComponent;
  window.open('https://mail.google.com/mail/?view=cm&fs=1&to='+enc(emails.join(','))+'&su='+enc(m.subj)+'&body='+enc(m.body),'_blank');
}
function acCopyLink(){
  const t=siteUrl(),done=()=>{V.acMsg=L('Link copied.','Link kopyalandı.');render();};
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(done).catch(()=>fallbackCopy(t,done));else fallbackCopy(t,done);
}
function usersView(){
  let h='<div class="top"><button class="link" onclick="go(\'home\')">'+L('‹ Back','‹ Geri')+'</button><div class="ttl">👥 '+L('Users & access','Kullanıcılar ve erişim')+'</div><span></span></div>';
  if(!isAdmin())return h+'<div class="card">'+L('Only the site owner can manage users.','Kullanıcıları sadece site sahibi yönetebilir.')+'</div>';
  if(!ACCESS&&!V.acLoading&&!V.acLoadError){
    V.acLoading=true;
    setTimeout(()=>{loadAccess().then(()=>{V.acLoading=false;render();}).catch(e=>{V.acLoading=false;V.acLoadError=(e&&e.code)||'error';render();});if(!CONTACTS)loadContacts();},0);
  }
  if(V.acLoading||(!ACCESS&&!V.acLoadError))return h+'<div class="card">'+L('Loading…','Yükleniyor…')+'</div>';
  if(V.acLoadError)return h+'<div class="card"><b style="color:var(--bad)">'+(V.acLoadError==='permission-denied'?L('No permission to read the user list. Update the Firestore rules first (see the instructions).','Kullanıcı listesini okuma izni yok. Önce Firestore kurallarını güncelle (talimatlara bak).'):L('Could not load the list','Liste yüklenemedi')+' ('+esc(V.acLoadError)+')')+'</b><div class="btnrow"><button class="btn" onclick="V.acLoadError=null;ACCESS=null;render()">'+L('Try again','Tekrar dene')+'</button></div></div>';
  if(V.acMsg)h+='<div class="msg">'+esc(V.acMsg)+'</div>';
  if(V.acError)h+='<div class="hint" style="color:var(--bad)">'+esc(V.acError)+'</div>';
  const dis=V.acBusy?'disabled':'';
  // 1) Site durumu
  h+='<div class="card"><h3>'+L('Site status','Site durumu')+'</h3>';
  if(ACCESS.open){
    h+='<p>🟢 <b>'+L('Open','Açık')+'</b> — '+L('everyone on the list can sign in.','listedeki herkes girebilir.')+'</p>';
    if(V.acConfirmClose)h+='<div class="warn">'+L('Close the site? Nobody except you will be able to use it until you open it again. No data is deleted.','Site kapatılsın mı? Tekrar açana kadar senin dışında kimse kullanamaz. Hiçbir veri silinmez.')+'</div><div class="btnrow"><button class="btn" style="color:var(--bad)" '+dis+' onclick="acSetOpen(false)">'+L('Yes, close it','Evet, kapat')+'</button><button class="btn ghost" onclick="V.acConfirmClose=false;render()">'+L('Cancel','Vazgeç')+'</button></div>';
    else h+='<div class="btnrow"><button class="btn" '+dis+' onclick="V.acConfirmClose=true;V.acMsg=null;render()">🔒 '+L('Close the site temporarily','Siteyi geçici kapat')+'</button></div>';
  }else{
    h+='<p>🔴 <b>'+L('Closed','Kapalı')+'</b> — '+L('only you can sign in. Others see "temporarily closed".','sadece sen girebilirsin. Diğerleri "geçici olarak kapalı" mesajını görür.')+'</p><div class="btnrow"><button class="btn primary" '+dis+' onclick="acSetOpen(true)">🔓 '+L('Open the site','Siteyi aç')+'</button></div>';
  }
  h+='</div>';
  // 2) Kullanıcı ekle
  h+='<div class="card"><h3>➕ '+L('Add a user','Kullanıcı ekle')+'</h3><div class="sub">'+L('Write the Google (Gmail) address they will sign in with. You can add several at once, separated by commas.','Giriş yapacağı Google (Gmail) adresini yaz. Virgülle ayırarak birden fazla ekleyebilirsin.')+'</div>';
  h+='<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><input type="text" id="ac-email" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="ornek@gmail.com" value="'+esc(V.acDraft||'')+'" style="flex:1;min-width:200px" onkeydown="if(event.key===\'Enter\')acAdd()"><button class="btn primary" '+dis+' onclick="acAdd()">'+L('Add','Ekle')+'</button></div>';
  if(V.acAdded&&V.acAdded.length){
    const arr=JSON.stringify(V.acAdded).replace(/"/g,'&quot;');
    h+='<div class="warn" style="margin-top:12px;border-color:var(--good)">✅ '+L('Added. Now let them know:','Eklendi. Şimdi haber ver:')+'</div><div class="btnrow"><button class="btn primary" onclick="acInvite('+arr+')">📧 '+L('Send invite in Gmail','Gmail\'de davet gönder')+'</button><button class="btn" onclick="acCopyLink()">📋 '+L('Copy site link','Site linkini kopyala')+'</button></div>';
  }
  h+='</div>';
  // 3) Liste
  const joined=e=>(CONTACTS||[]).find(c=>cleanEmail(c.email)===e);
  h+='<div class="card"><h3>'+L('People with access','Erişimi olanlar')+' ('+(ACCESS.emails.length+ADMIN_EMAILS.length)+')</h3>';
  h+=ADMIN_EMAILS.map(e=>'<div class="row"><div><b>'+esc(e)+'</b><div class="sub">'+L('Admin (you) — always has access','Yönetici (sen) — her zaman erişebilir')+'</div></div></div>').join('');
  h+=ACCESS.emails.map(e=>{
    const c=joined(e);
    let r='<div class="row" style="align-items:center"><div style="min-width:0"><b style="word-break:break-all">'+esc(e)+'</b><div class="sub">'+(c?'✓ '+esc(c.name||'')+' · '+L('signed in before','giriş yaptı'):L('has not signed in yet','henüz giriş yapmadı'))+'</div></div>';
    if(V.acRemove===e){
      r+='</div><div class="warn">'+L('Remove '+e+'? They will no longer be able to sign in. Their progress is kept, so if you add them again they continue where they left off.',e+' çıkarılsın mı? Artık giriş yapamaz. İlerlemesi silinmez; tekrar eklersen kaldığı yerden devam eder.')+'<label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="ac-league" checked style="width:18px;height:18px;accent-color:var(--accent)"> '+L('Also remove from the league','Ligden de kaldır')+'</label></div><div class="btnrow" style="margin-bottom:8px"><button class="btn" style="color:var(--bad)" '+dis+' onclick="acRemoveConfirm(\''+esc(e)+'\',!!($(\'#ac-league\')||{}).checked)">'+L('Yes, remove','Evet, çıkar')+'</button><button class="btn ghost" onclick="V.acRemove=null;render()">'+L('Cancel','Vazgeç')+'</button></div>';
    }else{
      r+='<button class="btn ghost" style="flex:none;padding:8px 12px" '+dis+' onclick="V.acRemove=\''+esc(e)+'\';V.acMsg=null;V.acError=null;render()">'+L('Remove','Çıkar')+'</button></div>';
    }
    return r;
  }).join('');
  if(!ACCESS.emails.length)h+='<p class="sub">'+L('Nobody else yet. Add someone above.','Henüz başka kimse yok. Yukarıdan ekleyebilirsin.')+'</p>';
  h+='</div>';
  h+='<p class="sub">'+L('Changes apply within seconds. Someone who is removed sees "This account is not on the list".','Değişiklikler birkaç saniyede geçerli olur. Çıkarılan kişi "Bu hesap listede yok" mesajını görür.')+'</p>';
  return h;
}
// ---------- Mantık ----------
function learningOrder(){
  const custom=DB.custom||[];
  const order=(DB.customOrder&&DB.customOrder.length===custom.length)?DB.customOrder:custom.map((_,i)=>i);
  const customIds=order.map(i=>BASE_WORDS.length+i);
  const baseIds=[];
  for(let i=0;i<BASE_WORDS.length;i++)baseIds.push(i);
  return customIds.concat(baseIds);
}
function addCustomEntries(entries){
  if(!entries||!entries.length)return;
  DB.custom=DB.custom||[];
  DB.customOrder=(DB.customOrder&&DB.customOrder.length===DB.custom.length)?DB.customOrder:DB.custom.map((_,i)=>i);
  const start=DB.custom.length;
  DB.custom=DB.custom.concat(entries);
  for(let i=0;i<entries.length;i++)DB.customOrder.push(start+i);
  rebuildWords();
}
let cwDrag=null;
function customOrderArr(){
  const custom=DB.custom||[];
  return(DB.customOrder&&DB.customOrder.length===custom.length)?DB.customOrder.slice():custom.map((_,i)=>i);
}
function isCustomLearned(p,idx){
  return!!(p&&p.words&&p.words[BASE_WORDS.length+idx]);
}
function unlearnedCustomOrder(p){
  return customOrderArr().filter(idx=>!isCustomLearned(p,idx));
}
function mergeCustomOrder(fullOrder,newUnlearned,p){
  const q=newUnlearned.slice();
  return fullOrder.map(idx=>isCustomLearned(p,idx)?idx:q.shift());
}
function customListHTML(orderArr,activeIdx){
  const custom=DB.custom||[];
  return orderArr.map((idx,pos)=>{
    const w=custom[idx];
    const active=idx===activeIdx;
    return '<div class="row" style="align-items:center;'+(active?'background:var(--soft);border-radius:10px;box-shadow:0 0 0 2px var(--accent) inset':'')+'"><div><b>'+esc(w[0])+'</b> <span class="pos">'+esc(w[1])+'</span><div class="sub">'+esc(w[2])+'</div></div><div style="cursor:grab;touch-action:none;padding:6px 10px;color:var(--muted);font-size:1.3rem;flex:none;user-select:none" onpointerdown="cwDragStart(event,'+pos+')" aria-label="'+L('Drag','Sürükle')+'">⠿</div></div>';
  }).join('');
}
function cwDragStart(e,pos){
  e.preventDefault();
  const p=prof();
  const full=customOrderArr();
  const order=full.filter(idx=>!isCustomLearned(p,idx));
  cwDrag={pos,order,full,idx:order[pos]};
  $('#cw-list').innerHTML=customListHTML(cwDrag.order,cwDrag.idx);
  document.addEventListener('pointermove',cwDragMove);
  document.addEventListener('pointerup',cwDragEnd);
}
function cwDragMove(e){
  if(!cwDrag)return;
  const list=$('#cw-list');
  if(!list)return;
  const rows=[...list.children];
  for(let i=0;i<rows.length;i++){
    const r=rows[i].getBoundingClientRect();
    if(e.clientY>=r.top&&e.clientY<=r.bottom&&i!==cwDrag.pos){
      const[moved]=cwDrag.order.splice(cwDrag.pos,1);
      cwDrag.order.splice(i,0,moved);
      cwDrag.pos=i;
      list.innerHTML=customListHTML(cwDrag.order,cwDrag.idx);
      break;
    }
  }
}
function cwDragEnd(){
  if(!cwDrag)return;
  const p=prof();
  DB.customOrder=mergeCustomOrder(cwDrag.full,cwDrag.order,p);
  save();
  cwDrag=null;
  document.removeEventListener('pointermove',cwDragMove);
  document.removeEventListener('pointerup',cwDragEnd);
  render();
}
function pickNextIds(p,n){
  const learned=new Set(Object.keys(p.words).map(Number));
  // Diğer bölümün henüz başlanmamış paketindeki kelimeler de tekrar seçilmesin.
  const pending=new Set([].concat(...[p.today,p.eapToday].filter(x=>x&&!x.introduced).map(x=>x.ids)));
  const picked=[];
  for(const id of learningOrder()){
    if(picked.length>=n)break;
    if(learned.has(id)||pending.has(id)||!deckPick(p,id))continue;
    picked.push(id);
  }
  return picked;
}
function hasMoreWords(p){return pickNextIds(p,1).length>0;}
function ensureToday(p){
  const t=todayStr();
  if(TD(p)&&TD(p).date===t)return false;
  if(TD(p)&&!TD(p).introduced&&TD(p).ids.length){TD(p).date=t;TD(p).practiced=false;return true;}
  const n=p.batchSize||10;
  const ids=pickNextIds(p,n);
  setTD(p,{date:t,ids,introduced:false,practiced:false});
  return true;
}
function nextBatch(){
  const p=prof();
  const n=p.batchSize||10;
  const ids=pickNextIds(p,n);
  if(!ids.length)return;
  setTD(p,{date:todayStr(),ids,introduced:false,practiced:false});
  save();
  goHome();
}
function sourceIds(source){
  const custom=DB.custom||[];
  return customOrderArr().filter(idx=>custom[idx]&&custom[idx][5]===source).map(idx=>BASE_WORDS.length+idx);
}
function availableSourceIds(p,source){
  const learned=new Set(Object.keys(p.words).map(Number));
  const pending=new Set((TD(p)&&!TD(p).introduced)?TD(p).ids:[]);
  return sourceIds(source).filter(id=>!learned.has(id)&&!pending.has(id));
}
function startFromSource(source){
  const p=prof(),n=p.batchSize||10;
  const avail=availableSourceIds(p,source);
  if(!avail.length)return;
  const ids=avail.slice(0,n);
  setTD(p,{date:todayStr(),ids,introduced:false,practiced:false});
  save();
  V.wordSourceOpen=false;
  go('home');
}
function setListenMode(m){prof().listenMode=m;save();render();}
function setReviewCap(n){prof().reviewCap=n;save();render();}
function setBatchSize(n){
  n=Math.min(50,Math.max(1,parseInt(n)||1));
  const p=prof();
  p.batchSize=n;
  V.editBatch=false;
  save();render();
}
function pickNextPhraseIds(p,n){
  const learned=new Set(Object.keys(p.phrases).map(Number));
  const pending=new Set((p.phraseToday&&!p.phraseToday.introduced)?p.phraseToday.ids:[]);
  const out=[];
  for(let i=0;i<PHRASES.length&&out.length<n;i++)if(!learned.has(i)&&!pending.has(i))out.push(i);
  return out;
}
function ensurePhraseToday(p){
  const t=todayStr();
  if(p.phraseToday&&p.phraseToday.date===t)return false;
  if(p.phraseToday&&!p.phraseToday.introduced&&p.phraseToday.ids.length){p.phraseToday.date=t;p.phraseToday.practiced=false;return true;}
  p.phraseToday={date:t,ids:pickNextPhraseIds(p,p.batchSize||10),introduced:false,practiced:false};
  return true;
}
function nextPhraseBatch(){
  const p=prof();
  const ids=pickNextPhraseIds(p,p.batchSize||10);
  if(!ids.length)return;
  p.phraseToday={date:todayStr(),ids,introduced:false,practiced:false};
  save();
  go('home');
}
function phraseDueIds(p){
  const t=todayStr();
  const lock=(p.phraseToday&&p.phraseToday.date===t&&!p.phraseToday.practiced)?p.phraseToday.ids.map(String):[];
  return Object.keys(p.phrases).filter(i=>p.phrases[i].due<=t&&!lock.includes(i)).map(Number);
}
function introducePhrase(){
  const p=prof(),t=p.phraseToday;
  if(t.introduced)return;
  let n=0;
  t.ids.forEach(id=>{if(!p.phrases[id]){p.phrases[id]={box:0,due:todayStr(),ok:0,bad:0};n++;}});
  logOf(p).learned+=n;
  t.introduced=true;
  save();
}
function dueIds(p){
  const t=todayStr();
  const lock=(TD(p)&&TD(p).date===t&&!TD(p).practiced)?TD(p).ids.map(String):[];
  return Object.keys(p.words).filter(i=>p.words[i].due<=t&&!lock.includes(i)&&deckOk(+i)).map(Number);
}
function streak(p){
  let d=new Date(),s=0;
  const has=x=>p.log[fmt(x)]&&p.log[fmt(x)].answered>0;
  if(!has(d))d.setDate(d.getDate()-1);
  while(has(d)){s++;d.setDate(d.getDate()-1);}
  return s;
}
function stats(p){
  const ids=Object.keys(p.words);
  return{learned:ids.length,mastered:ids.filter(i=>p.words[i].box>=4).length,streak:streak(p),due:dueIds(p).length};
}
function phraseStats(p){
  const ids=Object.keys(p.phrases);
  return{learned:ids.length,mastered:ids.filter(i=>p.phrases[i].box>=4).length,due:phraseDueIds(p).length};
}
function logOf(p){const t=todayStr();return p.log[t]||(p.log[t]={learned:0,answered:0,correct:0});}
function introduce(){
  const p=prof(),t=TD(p);
  if(t.introduced)return;
  let n=0;
  t.ids.forEach(id=>{if(!p.words[id]){p.words[id]={box:0,due:todayStr(),ok:0,bad:0};n++;}});
  logOf(p).learned+=n;
  t.introduced=true;
  save();
}

// ---------- Ekran yönetimi ----------
function go(name,extra){V=Object.assign({name},extra||{});render();window.scrollTo(0,0);}
function goHome(){S=null;go(deckHome());}
function sp(id){speak(WORDS[id][0]);}
function spS(id){speak(plain(WORDS[id][3]));}
function spP(id){speak(PHRASES[id][0]);}
function spSP(id){speak(plain(PHRASES[id][3]));}
function curArr(){return S&&S.kind==='phrase'?PHRASES:WORDS;}
function curProg(p){return S&&S.kind==='phrase'?p.phrases:p.words;}
function tsp(id){const a=curArr();speak(a[id][0]);}
function tspS(id){const a=curArr();speak(plain(a[id][3]));}
function speak(t,rate){try{const u=new SpeechSynthesisUtterance(t);u.lang='en-GB';u.rate=rate||.9;speechSynthesis.cancel();speechSynthesis.speak(u);}catch(e){}}
function speakSlow(id){speak(curArr()[id][0],.55);}
function dots(b){let h='<span class="dots">';for(let i=1;i<=5;i++)h+='<i class="'+(b>=i?'on':'')+'"></i>';return h+'</span>';}

function render(){
  document.documentElement.lang=LANG;
  document.title=L('Word Workshop','Kelime Atölyesi');
  let h='';
  if(!storageOk)h+='<div class="warn">'+L('Saving seems to be disabled in this browser. Progress may be lost when you close the page. Remember to take a backup.','Bu tarayıcıda kayıt kapalı görünüyor. İlerleme sayfayı kapatınca silinebilir. Yedek almayı unutma.')+'</div>';
  if(V.name==='boot')h+=bootView();
  else if(V.name==='login')h+=loginView();
  else if(V.name==='loading')h+=loadingView();
  else if(V.name==='denied')h+=deniedView();
  else if(V.name==='closed')h+=closedView();
  else if(!UID)h+=loginView();
  else if(V.name==='home'){DECK='gen';h+=homeView();}
  else if(V.name==='eap'){DECK='eap';h+=eapView();}
  else if(V.name==='league')h+=leagueView();
  else if(V.name==='prefs')h+=prefsView(false);
  else if(V.name==='listen')h+=listenView();
  else if(V.name==='remind')h+=remindView();
  else if(V.name==='users')h+=usersView();
  else if(V.name==='friend')h+=friendView();
  else if(V.name==='learn')h+=learnView();
  else if(V.name==='plearn')h+=phraseLearnView();
  else if(V.name==='task')h+=taskView();
  else if(V.name==='words')h+=wordsView();
  else if(V.name==='phrases')h+=phrasesView();
  $('#app').innerHTML='<div class="wrap">'+h+'</div>';
  if(V.name==='home'){const b=$('#bk');if(b)b.value=JSON.stringify(ser());const r=$('#rn');if(r)r.focus();}
  if(V.name==='task'){const i=$('#ans');if(i)i.focus({preventScroll:true});if(S&&S.i<S.tasks.length){const t=S.tasks[S.i];if(t.type==='dict'&&!S.locked&&!t.spoken){t.spoken=true;setTimeout(()=>tsp(t.id),250);}}}
}

// ---------- Ana sayfa ----------
function chart(p){
  const days=[];
  for(let i=13;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);const k=fmt(d);days.push({k,n:(p.log[k]&&p.log[k].answered)||0,d});}
  const mx=Math.max(1,...days.map(x=>x.n));
  return '<div class="chart">'+days.map(x=>'<div class="col" title="'+x.k+': '+x.n+' soru"><div class="bw"><div class="b'+(x.n?'':' zero')+'" style="height:'+Math.round(x.n/mx*100)+'%"></div></div><span>'+x.d.getDate()+'</span></div>').join('')+'</div>';
}
function step(n,title,sub,done,enabled,label,click){
  return '<div class="step '+(done?'done':'')+'"><div class="sn">'+(done?'✓':n)+'</div><div class="sb"><b>'+title+'</b><div class="sub">'+sub+'</div></div><button class="btn '+(done?'ghost':'primary')+'" '+(enabled?'':'disabled')+' onclick="'+click+'">'+label+'</button></div>';
}
function customWordsCard(){
  let h='<div class="card"><h3>'+L('Add your own words','Kendi kelimeni ekle')+'</h3><div class="sub">'+L('Add any word you like to the bank — it will automatically show up in future batches.','Kelime bankasına istediğin kelimeyi ekle — eklediklerin ileriki paketlerde otomatik karşına çıkar.')+'</div>';
  h+=aiCard();
  h+='<div class="btnrow"><button class="btn '+(V.addWord?'':'primary')+'" onclick="V.addWord=!V.addWord;V.cwError=null;V.cwDupWord=null;V.cwDupMsg=null;V.cwPending=null;render()">'+(V.addWord?L('Cancel','Vazgeç'):'+ '+L('Add word','Kelime ekle'))+'</button></div>';
  if(V.addWord){
    if(V.cwDupWord){
      h+='<div class="warn" style="margin-top:10px">'+esc(V.cwDupMsg)+' <b>"'+esc(V.cwDupWord)+'"</b>. '+L('Do you still want to add it?','Yine de eklemek istiyor musun?')+'</div>';
      h+='<div class="btnrow"><button class="btn primary" onclick="confirmAddDupWord()">'+L('Yes, add it anyway','Evet, yine de ekle')+'</button><button class="btn" onclick="cancelDupWord()">'+L('Cancel','Vazgeç')+'</button></div>';
    }else{
      h+='<div style="display:grid;gap:8px;margin-top:10px">';
      h+='<input type="text" id="cw-word" placeholder="'+L('English word (e.g. negotiate)','İngilizce kelime (örn. negotiate)')+'">';
      h+='<input type="text" id="cw-pos" placeholder="'+L('Type — n. / v. / adj. / adv. (optional)','Tür — n. / v. / adj. / adv. (opsiyonel)')+'">';
      h+='<input type="text" id="cw-meaning" placeholder="'+L('Meaning (in Turkish)','Türkçe anlamı')+'">';
      h+='<input type="text" id="cw-sentence" placeholder="'+L('Example sentence — mark the word with {like this}','Örnek cümle — kelimeyi {böyle} işaretle')+'">';
      h+='<input type="text" id="cw-tr" placeholder="'+L('Turkish translation of the sentence','Cümlenin Türkçesi')+'">';
      if(V.cwError)h+='<div class="hint">'+esc(V.cwError)+'</div>';
      h+='<button class="btn primary" onclick="addCustomWord()">'+L('Save','Kaydet')+'</button></div>';
    }
  }
  h+='<div style="margin-top:18px;padding-top:14px;border-top:1px dashed var(--line)">';
  h+='<div class="btnrow"><button class="btn '+(V.bulkAdd?'':'primary')+'" onclick="V.bulkAdd=!V.bulkAdd;V.bulkError=null;V.bulkDupList=null;V.bulkRawCache=null;render()">'+(V.bulkAdd?L('Cancel','Vazgeç'):'+ '+L('Add words in bulk','Toplu kelime ekle'))+'</button></div>';
  if(V.bulkAdd){
    h+='<p class="sub" style="margin-top:8px">'+L('Write one word per line in this format:','Her satıra bir kelime, şu formatta yaz:')+'<br><code>'+L('word | type | meaning | example sentence | translation','kelime | tür | anlam | örnek cümle | çevirisi')+'</code></p>';
    h+='<textarea id="cw-bulk" placeholder="'+'negotiate | v. | müzakere etmek | We will {negotiate} the price. | Fiyatı müzakere edeceğiz.'+'" '+(V.bulkLoading?'disabled':'')+'>'+(V.bulkRawCache?esc(V.bulkRawCache):'')+'</textarea>';
    if(V.bulkDupList&&V.bulkDupList.length){
      h+='<div class="warn" style="margin-top:10px">'+L('You already have these words: ','Bu kelimeler zaten listende var: ')+'<b>'+V.bulkDupList.map(esc).join(', ')+'</b>. '+L('Add them again too, or skip them?','Bunları da tekrar ekleyeyim mi, yoksa atlayayım mı?')+'</div>';
      h+='<div class="btnrow"><button class="btn primary" onclick="confirmBulkDup()">'+L('Add them anyway','Yine de hepsini ekle')+'</button><button class="btn" onclick="skipBulkDup()">'+L('Skip these words','Bu kelimeleri atla')+'</button><button class="btn ghost" onclick="cancelBulkDup()">'+L('Cancel','Vazgeç')+'</button></div>';
    }else{
      if(V.bulkError)h+='<div class="hint">'+esc(V.bulkError)+'</div>';
      h+='<div class="btnrow"><button class="btn primary" '+(V.bulkLoading?'disabled':'')+' onclick="bulkAddWords()">'+(V.bulkLoading?L('Preparing…','Hazırlanıyor…'):L('Add','Ekle'))+'</button></div>';
    }
  }
  h+='</div>';
  const custom=DB.custom||[];
  const p=prof();
  const order=unlearnedCustomOrder(p);
  if(custom.length){
    if(order.length){
      h+='<p class="sub" style="margin-top:14px">'+L('Drag the ⠿ handle to change the order — items at the top are taught first. Words disappear from this list once you\'ve learned them.','Sırayı değiştirmek için ⠿ simgesinden tutup sürükle — en üsttekiler önce öğretilir. Öğrendiğin kelimeler bu listeden otomatik kalkar.')+'</p>';
      h+='<div id="cw-list" style="margin-top:6px">'+customListHTML(order)+'</div>';
    }else{
      h+='<p class="sub" style="margin-top:14px">'+L('You\'ve learned all the words you added — nice work! Add more above.','Eklediğin tüm kelimeleri öğrendin — tebrikler! Yukarıdan yenilerini ekleyebilirsin.')+'</p>';
    }
  }
  return h+'</div>';
}
function findWordMatch(w){
  const target=norm(w);
  for(let i=0;i<WORDS.length;i++){
    if(norm(WORDS[i][0])===target)return i;
  }
  return -1;
}
function wordDupMessage(idx){
  const p=prof();
  if(p&&p.words&&p.words[idx])return L('You already learned this word before:','Bu kelimeyi daha önce öğrenmiştin:');
  return L('This word is already in your word bank:','Bu kelime zaten kelime bankanda var:');
}
function addCustomWord(){
  const g=id=>{const el=$('#'+id);return el?el.value.trim():'';};
  const w=g('cw-word'),pos=g('cw-pos')||'—',meaning=g('cw-meaning');
  let sentence=g('cw-sentence');const tr=g('cw-tr');
  if(!w||!meaning||!sentence||!tr){V.cwError=L('Please fill in the word, meaning, example sentence and its translation.','Lütfen kelime, anlam, örnek cümle ve Türkçesini doldur.');render();return;}
  if(!/\{.+\}/.test(sentence)){
    const esc2=w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const re=new RegExp('('+esc2+')','i');
    sentence=re.test(sentence)?sentence.replace(re,'{$1}'):sentence+' ({'+w+'})';
  }
  const dupIdx=findWordMatch(w);
  if(dupIdx>-1){
    V.cwDupMsg=wordDupMessage(dupIdx);
    V.cwDupWord=w;
    V.cwPending={w,pos,meaning,sentence,tr};
    render();
    return;
  }
  addCustomEntries([[w,pos,meaning,sentence,tr,'manual']]);
  save();
  V.addWord=false;V.cwError=null;
  render();
}
function confirmAddDupWord(){
  const d=V.cwPending;
  if(!d)return;
  addCustomEntries([[d.w,d.pos,d.meaning,d.sentence,d.tr,'manual']]);
  save();
  V.addWord=false;V.cwError=null;V.cwPending=null;V.cwDupWord=null;V.cwDupMsg=null;
  render();
}
function cancelDupWord(){
  V.cwPending=null;V.cwDupWord=null;V.cwDupMsg=null;
  render();
}
function wrapWordInSentence(w,sentence){
  if(/\{.+\}/.test(sentence))return sentence;
  const esc2=w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const re=new RegExp('('+esc2+')','i');
  return re.test(sentence)?sentence.replace(re,'{$1}'):sentence+' ({'+w+'})';
}
function bulkAddWords(dupAction){
  const prevDupList=V.bulkDupList||[];
  const ta=$('#cw-bulk');
  const raw=((ta&&ta.value.trim())||V.bulkRawCache||'').trim();
  if(!raw){V.bulkError=L('Enter at least one word or line first.','Önce en az bir kelime veya satır gir.');render();return;}
  V.bulkRawCache=raw;
  const lines=raw.split('\n').map(l=>l.trim()).filter(Boolean);
  let manual=[],needAI=[];
  for(const line of lines){
    const parts=line.split('|').map(s=>s.trim());
    if(parts.length>=5&&parts.slice(0,5).every(Boolean)){
      const [w,pos,meaning,sentence,tr]=parts;
      manual.push([w,pos,meaning,wrapWordInSentence(w,sentence),tr,'manual']);
    }else{
      line.split(',').map(s=>s.trim()).filter(Boolean).forEach(w=>needAI.push(w));
    }
  }
  if(!dupAction){
    const dupSet=new Set();
    manual.forEach(e=>{if(findWordMatch(e[0])>-1)dupSet.add(e[0]);});
    needAI.forEach(w=>{if(findWordMatch(w)>-1)dupSet.add(w);});
    if(dupSet.size){
      V.bulkDupList=[...dupSet];
      V.bulkError=null;
      render();
      return;
    }
  }
  V.bulkDupList=null;
  if(dupAction==='skip'){
    const dupLower=new Set(prevDupList.map(w=>norm(w)));
    manual=manual.filter(e=>!dupLower.has(norm(e[0])));
    needAI=needAI.filter(w=>!dupLower.has(norm(w)));
  }
  if(needAI.length){V.bulkError=L('Some lines are not in the full format: ','Bazı satırlar tam formatta değil: ')+needAI.slice(0,5).join(', ')+(needAI.length>5?'…':'')+L('. Use "word | type | meaning | example sentence | translation" — or send the words to Claude to add them to the list.','. "kelime | tür | anlam | örnek cümle | çevirisi" formatını kullan — ya da kelimeleri listeye eklemesi için Claude\'a gönder.');render();return;}
  addCustomEntries(manual);save();
  V.bulkAdd=false;V.bulkError=null;V.bulkRawCache=null;V.bulkDupList=null;
  render();
}
function confirmBulkDup(){bulkAddWords('add');}
function skipBulkDup(){bulkAddWords('skip');}
function cancelBulkDup(){V.bulkDupList=null;V.bulkRawCache=null;render();}
function settingsCard(p){
  const cur=p.batchSize||10, presets=[5,10,15,20];
  let h='<div class="card"><h3>'+L('Settings','Ayarlar')+'</h3>';
  h+='<div class="sub">'+L('Level and interests','Seviye ve ilgi alanları')+': <b>'+esc(prefsSummary(p))+'</b></div><div class="btnrow" style="margin-top:6px;margin-bottom:14px"><button class="btn" onclick="go(\'prefs\')">🎯 '+L('Change','Değiştir')+'</button></div>';
  h+='<div class="sub">'+L('How many new words do you want to study at a time?','Her seferinde kaç yeni kelime çalışmak istersin?')+'</div>';
  h+='<div class="btnrow">'+presets.map(n=>'<button class="btn '+(cur===n?'primary':'')+'" onclick="setBatchSize('+n+')">'+n+'</button>').join('');
  h+='<button class="btn '+(presets.includes(cur)?'':'primary')+'" onclick="V.editBatch=!V.editBatch;render()">'+(presets.includes(cur)?L('Other','Diğer'):cur+L(' (custom)',' (özel)'))+'</button></div>';
  if(V.editBatch){
    h+='<div style="margin-top:10px;display:flex;gap:8px"><input type="text" inputmode="numeric" id="bsz" placeholder="'+L('Enter a number (1-50)','Sayı gir (1-50)')+'" value="'+(presets.includes(cur)?'':cur)+'"><button class="btn primary" onclick="setBatchSize($(\'#bsz\').value)">'+L('Save','Kaydet')+'</button></div>';
  }
  const lm=p.listenMode||'ask';
  h+='<div class="sub" style="margin-top:16px">🎧 '+L('Listening (audio) questions','Dinleme (sesli) soruları')+(TTS_OK?'':' — '+L('this browser cannot read words aloud, so they are off.','bu tarayıcı sesli okumayı desteklemediği için kapalı.'))+'</div>';
  h+='<div class="btnrow">'+[['ask',L('Ask at the start','Başta sor')],['on',L('Always on','Her zaman açık')],['off',L('Always off','Her zaman kapalı')]].map(x=>'<button class="btn '+(lm===x[0]?'primary':'')+'" onclick="setListenMode(\''+x[0]+'\')">'+x[1]+'</button>').join('')+'</div>';
  const rc=p.reviewCap;
  h+='<div class="sub" style="margin-top:16px">'+L('Daily review limit (words + phrases). Reviews over the limit wait until tomorrow, so they never pile up into one huge session.','Günlük tekrar sınırı (kelime + kalıp). Sınırı aşan tekrarlar ertesi güne kalır; böylece hiçbir gün dev bir tekrar yığını oluşmaz.')+'</div>';
  h+='<div class="btnrow">'+[20,40,60,0].map(n=>'<button class="btn '+(rc===n?'primary':'')+'" onclick="setReviewCap('+n+')">'+(n?n:L('No limit','Sınırsız'))+'</button>').join('')+'</div>';
  return h+'</div>';
}
function homeView(){
  const p=prof();
  if(!p.prefsSet)return prefsView(true);
  const ch1=ensureToday(p),ch2=ensurePhraseToday(p);if(ch1||ch2)save();
  const pool=poolIds(p),inPool=pool.filter(i=>p.words[i]).length;
  const st=stats(p),t=TD(p),dlog=p.log[todayStr()]||{answered:0,correct:0};
  const pst=phraseStats(p),pt=p.phraseToday;
  const acc=dlog.answered?Math.round(dlog.correct/dlog.answered*100)+'%':'—';
  const pct=pool.length?Math.round(inPool/pool.length*100):0;
  const dateTxt=new Date().toLocaleDateString(LANG==='en'?'en-US':'tr-TR',{weekday:'long',day:'numeric',month:'long'});
  let h='<div class="top"><span class="sub">'+esc(dateTxt)+'</span>'+langBtns()+'</div>';
  h+='<h1>'+L('Hello, ','Merhaba, ')+esc(p.name)+'</h1><div id="sync" class="sync'+(SYNC==='err'?' err':'')+'">'+syncText()+'</div>';
  if(V.msg)h+='<div class="msg">'+esc(V.msg)+'</div>';
  h+='<div class="grid2" style="margin-top:14px"><div class="stat"><div class="num">'+inPool+'<span class="sub"> / '+pool.length+'</span></div><div class="lbl">'+L('Words learned (your selection)','Öğrenilen kelime (seçimin)')+'</div></div><div class="stat"><div class="num">'+st.mastered+'</div><div class="lbl">'+L('Words mastered','Ustalaşılan kelime')+'</div></div><div class="stat"><div class="num">'+st.streak+'</div><div class="lbl">'+L('Day streak','Gün serisi')+'</div></div><div class="stat"><div class="num">'+acc+'</div><div class="lbl">'+L("Today's accuracy",'Bugünkü doğruluk')+'</div></div></div>';
  h+='<div class="bar"><i style="width:'+pct+'%"></i></div><div class="sub">'+L('Overall progress','Genel ilerleme')+' %'+pct+'</div>';
  h+=leagueCard();
  h+=eapCard(p);
  h+='<div class="card"><h3>'+L('Study plan','Çalışma planı')+'</h3>';
  h+='<div class="sub" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">🎯 '+esc(prefsSummary(p))+'<button class="link" onclick="go(\'prefs\')">'+L('Change','Değiştir')+'</button></div>';
  if(!t.ids.length){
    h+='<p class="sub">'+L("You've learned every word in your selected levels and topics. Add more levels or topics to keep going — and keep reinforcing with reviews.",'Seçtiğin seviye ve konulardaki tüm kelimeleri öğrendin. Devam etmek için seviye ya da konu ekle; tekrarlarla pekiştirmeyi de sürdür.')+'</p><div class="btnrow"><button class="btn primary" onclick="go(\'prefs\')">'+L('Change levels & topics','Seviye ve konuları değiştir')+'</button></div>';
  }else{
    const learnTitle=LANG==='en'?('Learn '+t.ids.length+' new word'+(t.ids.length===1?'':'s')):(t.ids.length+' yeni kelimeyi öğren');
    h+=step(1,learnTitle,L('Meaning, spelling and example sentence','Anlam, yazılış ve örnek cümle'),t.practiced,true,t.practiced?L('Review','Tekrar bak'):L('Start','Başla'),'go(\'learn\')');
    h+=step(2,L('Practice','Pratik yap'),L('Meaning, spelling and sentence use','Anlam, yazım ve cümle içinde kullanım')+' ('+(t.ids.length*3)+' '+L('questions','soru')+')',t.practiced,t.introduced,t.practiced?L('Done','Tamamlandı'):L('Start','Başla'),'askListen(\'practice\')');
    if(t.practiced&&hasMoreWords(p)){
      h+='<div class="step done"><div class="sn">✓</div><div class="sb"><b>'+L('Move to '+(p.batchSize||10)+' new words','Yeni '+(p.batchSize||10)+' kelimeye geç')+'</b><div class="sub">'+L('Continue right away, no waiting','Beklemeden hemen devam et')+'</div></div><button class="btn primary" onclick="nextBatch()">'+L('Continue','Devam et')+'</button></div>';
    }
  }
  {
    const manualAvail=availableSourceIds(p,'manual').length;
    const catAvail=availableSourceIds(p,'category').length;
    const aiAvail=availableSourceIds(p,'ai').length;
    if(manualAvail||catAvail||aiAvail){
      h+='<div style="margin-top:14px;padding-top:14px;border-top:1px dashed var(--line)"><div class="sub" style="margin-bottom:8px">'+L('Which words do you want to study today?','Bugün hangi kelimelerden çalışmak istersin?')+'</div><div class="btnrow">';
      if(manualAvail)h+='<button class="btn" onclick="startFromSource(\'manual\')">📝 '+L('My manual words','Manuel eklediklerim')+' ('+manualAvail+')</button>';
      if(aiAvail)h+='<button class="btn" onclick="startFromSource(\'ai\')">✨ '+L('Added with AI','Yapay zekâyla eklediklerim')+' ('+aiAvail+')</button>';
      if(catAvail)h+='<button class="btn" onclick="startFromSource(\'category\')">📂 '+L('My category words','Kategori kelimelerim')+' ('+catAvail+')</button>';
      h+='</div></div>';
    }
  }
  const left=reviewLeft(p);
  h+=step(t.ids.length?3:1,L('Review','Tekrar'),L('Words due: ','Zamanı gelen kelimeler: ')+st.due+(left===0&&st.due>0?L(' · daily limit reached, the rest tomorrow',' · günlük sınıra ulaştın, kalanlar yarın'):(p.reviewCap&&st.due>left?L(' · '+left+' left today',' · bugün '+left+' hakkın kaldı'):'')),false,st.due>0&&left>0,L('Review now','Tekrar et'),'askListen(\'review\')');
  h+=step(t.ids.length?4:2,L('General practice','Genel antrenman'),L('Mixed practice with the '+st.learned+' words you\'ve learned so far','Şu ana kadar öğrendiğin '+st.learned+' kelimeyle karışık çalışma'),false,st.learned>0,L('Start','Başla'),'askListen(\'general\')');
  h+='</div>';
  h+='<div class="card"><h3>'+L('Set phrases','Kalıp cümleler')+'</h3><div class="sub" style="margin-bottom:8px">'+L('Learn ready-made set phrases like "as soon as possible" or "on the other hand", together with how they\'re used in a sentence.','"as soon as possible", "on the other hand" gibi hazır kalıp ifadeleri, cümle içinde nasıl kullanıldığıyla birlikte öğren.')+'</div>';
  if(!pt.ids.length){
    h+='<p class="sub">'+L("You've completed every phrase in the bank. You can keep reinforcing them with reviews.",'Kalıp cümle bankasındaki tüm ifadeleri tamamladın. Tekrarla pekiştirmeye devam edebilirsin.')+'</p>';
  }else{
    const plearnTitle=LANG==='en'?('Learn '+pt.ids.length+' new phrase'+(pt.ids.length===1?'':'s')):(pt.ids.length+' yeni kalıp cümleyi öğren');
    h+=step(1,plearnTitle,L('Meaning and use in an example sentence','Anlamı ve örnek cümlede kullanımı'),pt.practiced,true,pt.practiced?L('Review','Tekrar bak'):L('Start','Başla'),'go(\'plearn\')');
    h+=step(2,L('Practice','Pratik yap'),L('Meaning and sentence use','Anlam ve cümle içinde kullanım')+' ('+(pt.ids.length*3)+' '+L('questions','soru')+')',pt.practiced,pt.introduced,pt.practiced?L('Done','Tamamlandı'):L('Start','Başla'),'startPhrasePractice()');
  }
  const morePhrases=(()=>{const learned=new Set(Object.keys(p.phrases).map(Number));const pending=new Set((p.phraseToday&&!p.phraseToday.introduced)?p.phraseToday.ids:[]);for(let i=0;i<PHRASES.length;i++)if(!learned.has(i)&&!pending.has(i))return true;return false;})();
  if(pt.practiced&&morePhrases){
    h+='<div class="step done"><div class="sn">✓</div><div class="sb"><b>'+L('Move to '+(p.batchSize||10)+' new phrases','Yeni '+(p.batchSize||10)+' kalıp cümleye geç')+'</b><div class="sub">'+L('Continue right away, no waiting','Beklemeden hemen devam et')+'</div></div><button class="btn primary" onclick="nextPhraseBatch()">'+L('Continue','Devam et')+'</button></div>';
  }
  h+=step(pt.ids.length?3:1,L('Review','Tekrar'),L('Phrases due: ','Zamanı gelen kalıp cümleler: ')+pst.due+(reviewLeft(p)===0&&pst.due>0?L(' · daily limit reached',' · günlük sınıra ulaştın'):''),false,pst.due>0&&reviewLeft(p)>0,L('Review now','Tekrar et'),'startPhraseReview()');
  h+='</div>';
  h+=settingsCard(p);
  h+=customWordsCard();
  if(isAdmin())h+=adminCard();
  h+=accountCard();
  h+='<div class="card"><h3>'+L('Last 14 days','Son 14 gün')+'</h3><div class="sub">'+L('Questions answered per day','Günlük cevaplanan soru sayısı')+'</div>'+chart(p)+'</div>';
  h+='<div class="btnrow"><button class="btn block" onclick="go(\'words\')">'+L('My words','Kelimelerim')+' ('+st.learned+')</button><button class="btn block" onclick="go(\'phrases\')">'+L('My set phrases','Kalıp cümlelerim')+' ('+pst.learned+')</button></div>';
  h+='<div style="margin-top:28px">';
  if(V.resetAsk){
    h+='<div class="card"><b>'+L('Are you sure?','Emin misin?')+'</b><div class="sub">'+L('All your word progress will be deleted. League points are kept.','Tüm kelime ilerlemen silinir. Lig puanların korunur.')+'</div><div class="btnrow"><button class="btn" style="color:var(--bad)" onclick="doReset()">'+L('Yes, reset','Evet, sıfırla')+'</button><button class="btn ghost" onclick="V.resetAsk=false;render()">'+L('Cancel','Vazgeç')+'</button></div></div>';
  }else{
    h+='<button class="link sub" onclick="V.resetAsk=true;render()">'+L('Reset my progress','İlerlememi sıfırla')+'</button>';
  }
  return h+'</div>';
}
function doReset(){const o=prof(),p=np(o.name);['batchSize','reviewCap','levels','topics','prefsSet','listenMode','remind'].forEach(k=>p[k]=o[k]);DB.profiles.me=p;save();V={name:'home'};render();}

// ---------- Öğrenme kartları ----------
function learnView(){
  if(!TD(prof())||!TD(prof()).ids.length){V={name:deckHome()};return DECK==='eap'?eapView():homeView();}
  const p=prof(),t=TD(p),id=t.ids[V.i||0],w=WORDS[id],i=V.i||0,last=i===t.ids.length-1;
  let h='<div class="top"><button class="link" onclick="go(deckHome())">'+L('‹ Back','‹ Geri')+'</button><div class="ttl">'+(DECK==='eap'?'📘 EAP · ':'')+L('New words','Yeni kelimeler')+'</div><span class="sub">'+(i+1)+' / '+t.ids.length+'</span></div>';
  h+='<div class="bar"><i style="width:'+Math.round((i+1)/t.ids.length*100)+'%"></i></div>';
  h+='<div class="card big"><div class="wordrow"><h2 class="word">'+esc(w[0])+'</h2><button class="icon" onclick="sp('+id+')" aria-label="'+L('Listen','Dinle')+'">🔊</button></div>';
  h+='<div class="pos">'+esc(w[1])+'</div><div class="spell">'+esc(w[0].split('').join(' '))+'</div>';
  h+='<div class="meaning">'+esc(w[2])+'</div>';
  h+='<div class="ex"><div class="en">'+hl(w[3])+' <button class="icon" style="width:32px;height:32px;font-size:.85rem" onclick="spS('+id+')" aria-label="'+L('Listen to sentence','Cümleyi dinle')+'">🔊</button></div><div class="tr">'+esc(w[4])+'</div></div>';
  if(!t.introduced)h+='<div style="margin-top:16px;padding-top:12px;border-top:1px dashed var(--line);text-align:center"><button class="btn ghost" onclick="skipWord(\'word\')">✓ '+L('I already know this — skip','Bu kelimeyi biliyorum, atla')+'</button></div>';
  h+='</div>';
  if(V.skipMsg)h+='<div class="msg" style="text-align:center">'+esc(V.skipMsg)+'</div>';
  h+='<div class="btnrow"><button class="btn" '+(i===0?'disabled':'')+' onclick="V.i='+(i-1)+';V.skipMsg=null;render()">'+L('‹ Previous','‹ Önceki')+'</button>';
  if(last)h+='<button class="btn primary" style="flex:1" onclick="finishLearn()">'+(t.practiced?L('Back to home','Ana sayfaya dön'):L('Go to practice →','Pratiğe geç →'))+'</button>';
  else h+='<button class="btn primary" style="flex:1" onclick="V.i='+(i+1)+';V.skipMsg=null;render()">'+L('Next ›','Sonraki ›')+'</button>';
  return h+'</div>';
}
// "Biliyorum, atla": kelime öğrenilmiş sayılır (puan vermez), birkaç gün sonra tekrarda kontrol edilir,
// yerine sıradaki yeni kelime gelir.
function skipWord(kind){
  const p=prof(),ph=kind==='phrase',t=ph?p.phraseToday:TD(p),i=V.i||0,id=t&&t.ids[i];
  if(!t||t.introduced||id===undefined)return;
  const arr=ph?PHRASES:WORDS,prog=ph?p.phrases:p.words;
  prog[id]={box:3,due:addDays(INT[3]),ok:0,bad:0,known:1};
  DB.points.awarded[(ph?'p|'+pKey(id):'w|'+wKey(id))]=1;
  t.ids.splice(i,1);
  const rep=ph?pickNextPhraseIds(p,1):pickNextIds(p,1);
  if(rep.length)t.ids.push(rep[0]);
  const lg=logOf(p);lg.skipped=(lg.skipped||0)+1;
  save();
  if(!t.ids.length){goHome();return;}
  V.i=Math.min(i,t.ids.length-1);
  V.skipMsg='"'+arr[id][0]+'" '+(rep.length?L('skipped — a new one was added to the end of the batch.','atlandı — yerine paketin sonuna yeni bir tane eklendi.'):L('skipped.','atlandı.'));
  render();
}
function finishLearn(){
  introduce();
  const p=prof();
  if(!TD(p).practiced)askListen('practice');else goHome();
}
function phraseLearnView(){
  if(!prof().phraseToday||!prof().phraseToday.ids.length){V={name:'home'};return homeView();}
  const p=prof(),t=p.phraseToday,id=t.ids[V.i||0],w=PHRASES[id],i=V.i||0,last=i===t.ids.length-1;
  let h='<div class="top"><button class="link" onclick="go(\'home\')">'+L('‹ Back','‹ Geri')+'</button><div class="ttl">'+L('New set phrases','Yeni kalıp cümleler')+'</div><span class="sub">'+(i+1)+' / '+t.ids.length+'</span></div>';
  h+='<div class="bar"><i style="width:'+Math.round((i+1)/t.ids.length*100)+'%"></i></div>';
  h+='<div class="card big"><div class="wordrow"><h2 class="word" style="font-size:1.7rem">'+esc(w[0])+'</h2><button class="icon" onclick="spP('+id+')" aria-label="'+L('Listen','Dinle')+'">🔊</button></div>';
  h+='<div class="meaning">'+esc(w[2])+'</div>';
  h+='<div class="ex"><div class="en">'+hl(w[3])+' <button class="icon" style="width:32px;height:32px;font-size:.85rem" onclick="spSP('+id+')" aria-label="'+L('Listen to sentence','Cümleyi dinle')+'">🔊</button></div><div class="tr">'+esc(w[4])+'</div></div>';
  h+='<div class="ex"><div class="en">'+hl(w[5])+' <button class="icon" style="width:32px;height:32px;font-size:.85rem" onclick="speak(plain(PHRASES['+id+'][5]))" aria-label="'+L('Listen to sentence','Cümleyi dinle')+'">🔊</button></div><div class="tr">'+esc(w[6])+'</div></div>';
  if(w[7])h+='<div class="hint" style="color:var(--accent);margin-top:12px">💡 '+esc(w[7])+'</div>';
  if(!t.introduced)h+='<div style="margin-top:16px;padding-top:12px;border-top:1px dashed var(--line);text-align:center"><button class="btn ghost" onclick="skipWord(\'phrase\')">✓ '+L('I already know this — skip','Bu kalıbı biliyorum, atla')+'</button></div>';
  h+='</div>';
  if(V.skipMsg)h+='<div class="msg" style="text-align:center">'+esc(V.skipMsg)+'</div>';
  h+='<div class="btnrow"><button class="btn" '+(i===0?'disabled':'')+' onclick="V.i='+(i-1)+';V.skipMsg=null;render()">'+L('‹ Previous','‹ Önceki')+'</button>';
  if(last)h+='<button class="btn primary" style="flex:1" onclick="finishPhraseLearn()">'+(t.practiced?L('Back to home','Ana sayfaya dön'):L('Go to practice →','Pratiğe geç →'))+'</button>';
  else h+='<button class="btn primary" style="flex:1" onclick="V.i='+(i+1)+';V.skipMsg=null;render()">'+L('Next ›','Sonraki ›')+'</button>';
  return h+'</div>';
}
function finishPhraseLearn(){
  introducePhrase();
  const p=prof();
  if(!p.phraseToday.practiced)startPhrasePractice();else go('home');
}

// ---------- Soru oturumu ----------
function startPractice(){
  const p=prof(),ids=TD(p).ids.slice();
  // 1) İngilizce → Türkçe seçmeli  2) Türkçe → İngilizce yazma ya da dinleyip yazma  3) cümlede boşluk doldurma
  const tasks=[].concat(shuffle(ids).map(id=>({id,type:'mc'})),shuffle(ids).map((id,k)=>({id,type:ty(k%2?'dict':'spell')})),shuffle(ids).map(id=>({id,type:'fill'})));
  S={mode:'practice',kind:'word',tasks,i:0,locked:false,last:null,miss:{},ok:0,total:0,missed:new Set()};
  go('task');
}
function startGeneral(){
  const p=prof(),ids=shuffle(Object.keys(p.words).map(Number).filter(deckOk));
  if(!ids.length)return;
  const tasks=ids.map(id=>({id,type:ty(['mc','mcr','spell','dict','fill'][Math.floor(Math.random()*5)])}));
  S={mode:'general',kind:'word',tasks,i:0,locked:false,last:null,miss:{},ok:0,total:0,missed:new Set()};
  go('task');
}
function reviewLeft(p){
  if(!p.reviewCap)return Infinity;
  const d=p.log[todayStr()];
  return Math.max(0,p.reviewCap-((d&&d.reviewed)||0));
}
function startReview(){
  const p=prof(),ids=shuffle(dueIds(p)).slice(0,Math.min(30,reviewLeft(p)));
  if(!ids.length)return;
  const tasks=ids.map(id=>({id,type:ty(TYPES[Math.min(5,p.words[id].box)])}));
  S={mode:'review',kind:'word',tasks,i:0,locked:false,last:null,miss:{},ok:0,total:0,missed:new Set()};
  go('task');
}
function startPhrasePractice(){
  DECK='gen';
  const p=prof(),ids=p.phraseToday.ids.slice();
  const tasks=[].concat(shuffle(ids).map(id=>({id,type:'mc'})),shuffle(ids).map(id=>({id,type:'fill',variant:1})),shuffle(ids).map(id=>({id,type:'fill',variant:2})));
  S={mode:'practice',kind:'phrase',tasks,i:0,locked:false,last:null,miss:{},ok:0,total:0,missed:new Set()};
  go('task');
}
function startPhraseReview(){
  DECK='gen';
  const p=prof(),ids=shuffle(phraseDueIds(p)).slice(0,Math.min(30,reviewLeft(p)));
  if(!ids.length)return;
  const tasks=ids.map(id=>{const b=p.phrases[id].box;return{id,type:b===0?'mc':b===1?'mcr':'fill',variant:Math.random()<0.5?1:2};});
  S={mode:'review',kind:'phrase',tasks,i:0,locked:false,last:null,miss:{},ok:0,total:0,missed:new Set()};
  go('task');
}
function makeOpts(t){
  const arr=curArr();
  const w=arr[t.id],mine=new Set(w[2].split(', '));
  const cands=arr.map((x,i)=>i).filter(i=>i!==t.id&&!arr[i][2].split(', ').some(x=>mine.has(x)));
  const same=shuffle(cands.filter(i=>arr[i][1]===w[1])),other=shuffle(cands.filter(i=>arr[i][1]!==w[1]));
  t.opts=shuffle([t.id].concat(same.concat(other).slice(0,3)));
}
function sentIdx(t){return t.variant===2?5:3;}
function taskView(){
  if(S.i>=S.tasks.length)return endView();
  const arr=curArr();
  const t=S.tasks[S.i],w=arr[t.id];
  const modeLabel=S.mode==='practice'?L('Practice','Pratik'):S.mode==='review'?L('Review','Tekrar'):L('General practice','Genel Antrenman');
  let h='<div class="top"><button class="link" onclick="goHome()">'+L('‹ Exit','‹ Çık')+'</button><div class="ttl">'+modeLabel+(S.kind==='phrase'?' · '+L('Set phrase','Kalıp cümle'):'')+(DECK==='eap'&&S.kind!=='phrase'?' · 📘 EAP':'')+'</div><span class="sub">'+(S.i+1)+' / '+S.tasks.length+'</span></div>';
  h+='<div class="bar"><i style="width:'+Math.round(S.i/S.tasks.length*100)+'%"></i></div><div class="card big">';
  if(t.type==='mc'||t.type==='mcr'){
    if(!t.opts)makeOpts(t);
    const rev=t.type==='mcr';
    if(rev)h+='<div class="qlabel">'+L('Which English '+(S.kind==='phrase'?'phrase':'word')+' means this?','Bu anlama gelen İngilizce '+(S.kind==='phrase'?'ifade':'kelime')+' hangisi?')+'</div><div class="meaning">'+esc(w[2])+'</div><div class="pos">'+esc(w[1])+'</div><div class="opts">';
    else h+='<div class="qlabel">'+L('What is the Turkish meaning?','Türkçe karşılığı nedir?')+'</div><div class="wordrow"><h2 class="word" style="'+(S.kind==='phrase'?'font-size:1.5rem':'')+'">'+esc(w[0])+'</h2><button class="icon" onclick="tsp('+t.id+')" aria-label="'+L('Listen','Dinle')+'">🔊</button></div><div class="pos">'+esc(w[1])+'</div><div class="opts">';
    h+=t.opts.map(o=>{let c='opt';if(S.locked){if(o===t.id)c+=' good';else if(o===S.last.val)c+=' bad';}return '<button class="'+c+'" '+(S.locked?'disabled':'')+' onclick="answer('+o+')">'+esc(arr[o][rev?0:2])+'</button>';}).join('')+'</div>';
  }else if(t.type==='dict'){
    h+='<div class="qlabel">'+L('Listen and write what you hear','Dinle ve duyduğunu yaz')+'</div><div style="display:flex;align-items:center;gap:12px;margin:8px 0"><button class="icon" style="width:64px;height:64px;font-size:1.6rem" onclick="tsp('+t.id+')" aria-label="'+L('Listen','Dinle')+'">🔊</button><button class="link" onclick="speakSlow('+t.id+')">🐢 '+L('Slower','Yavaş')+'</button></div><div class="pos">'+w[0].length+' '+L('letters','harf')+'</div>';
    if(!S.locked)h+=inputArea();
  }else if(t.type==='spell'){
    h+='<div class="qlabel">'+L('Write it correctly in English','İngilizcesini doğru yaz')+'</div><div class="meaning">'+esc(w[2])+'</div><div class="pos">'+esc(w[1])+' · '+w[0].length+' '+L('letters','harf')+'</div> <button class="icon" onclick="tsp('+t.id+')" aria-label="'+L('Listen','Dinle')+'">🔊</button>';
    if(!S.locked)h+=inputArea();
  }else{
    const si=sentIdx(t);
    h+='<div class="qlabel">'+L('Write the word that fits the blank','Boşluğa uygun ifadeyi yaz')+'</div><div class="sent">'+blank(w[si])+'</div><div class="tr">'+esc(w[si+1])+'</div><div class="pos">'+esc(w[1])+'</div>';
    if(!S.locked)h+=inputArea();
  }
  if(S.locked)h+=feedback(t,w);
  return h+'</div>';
}
function inputArea(){
  return '<div style="margin-top:16px"><input type="text" id="ans" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" lang="en" placeholder="'+L('Write your answer','Cevabını yaz')+'" aria-label="'+L('Answer','Cevap')+'"><div class="hint" id="hint"></div><div class="btnrow"><button class="btn primary" onclick="submit()">'+L('Check','Kontrol et')+'</button><button class="btn ghost" onclick="hint()">'+L('Hint','İpucu')+'</button></div></div>';
}
function hint(){
  const t=S.tasks[S.i],w=curArr()[t.id][0];
  $('#hint').textContent=L('Hint: ','İpucu: ')+w[0]+' '+'_ '.repeat(w.length-1).trim();
  const i=$('#ans');if(i)i.focus({preventScroll:true});
}
function diff(a,b){
  a=norm(a);let o='';
  for(let i=0;i<b.length;i++)o+=(a[i]===b[i])?esc(b[i]):'<span class="miss">'+esc(b[i])+'</span>';
  return o;
}
function feedback(t,w){
  const ok=S.last.ok;
  const si=t.type==='fill'?sentIdx(t):3;
  let h='<div class="fb '+(ok?'good':'bad')+'"><b class="'+(ok?'g':'r')+'">'+(ok?L('Correct!','Doğru!'):L('Incorrect','Yanlış'))+'</b>';
  if(!ok&&t.type!=='mc'&&t.type!=='mcr'){
    h+='<div style="margin-top:6px">'+L('Your answer: ','Senin cevabın: ')+'<s>'+esc(S.last.val)+'</s></div><div>'+L('Correct: ','Doğrusu: ')+'<b>'+diff(S.last.val,w[0])+'</b></div>';
    if(/[ıİşŞçÇğĞöÖüÜ]/.test(S.last.val))h+='<div class="sub" style="margin-top:4px">'+L('Note: you used a letter that isn\'t in the English alphabet (ı, ş, ç, ğ, ö, ü).','Not: İngilizce alfabede olmayan bir harf kullandın (ı, ş, ç, ğ, ö, ü).')+'</div>';
  }
  if(!ok&&(t.type==='mc'||t.type==='mcr'))h+='<div style="margin-top:6px">'+L('Correct answer: ','Doğru cevap: ')+'<b>'+esc(w[t.type==='mcr'?0:2])+'</b></div>';
  h+='<div class="ex"><div class="en"><b>'+esc(w[0])+'</b> · '+esc(w[2])+'</div><div class="en" style="margin-top:6px">'+hl(w[si])+' <button class="icon" style="width:32px;height:32px;font-size:.85rem" onclick="tspS('+t.id+')" aria-label="'+L('Listen to sentence','Cümleyi dinle')+'">🔊</button></div><div class="tr">'+esc(w[si+1])+'</div></div>';
  if(w[7])h+='<div class="hint" style="color:var(--accent)">💡 '+esc(w[7])+'</div>';
  if(!ok)h+='<div class="sub" style="margin-top:8px">'+L("You'll see this question again at the end of the session.",'Bu soruyu oturumun sonunda tekrar göreceksin.')+'</div>';
  h+='<div class="btnrow"><button class="btn primary" style="flex:1" onclick="next()">'+L('Continue →','Devam →')+'</button></div></div>';
  return h;
}
function submit(){const i=$('#ans');if(!i)return;const v=i.value;if(!v.trim())return;answer(v);}
function answer(val){
  if(!S||S.locked)return;
  const t=S.tasks[S.i],w=curArr()[t.id];
  const ok=(t.type==='mc'||t.type==='mcr')?val===t.id:norm(val)===norm(w[0]);
  S.locked=true;S.last={ok,val};
  if(!t.retry)record(t,ok);
  if(!ok)S.tasks.push({id:t.id,type:t.type,retry:true,opts:t.opts});
  render();
}
function record(t,ok){
  const p=prof(),dlog=logOf(p),prog=curProg(p);
  const wd=prog[t.id]||(prog[t.id]={box:0,due:todayStr(),ok:0,bad:0});
  dlog.answered++;S.total++;
  if(S.mode==='review')dlog.reviewed=(dlog.reviewed||0)+1;
  if(ok){dlog.correct++;wd.ok++;S.ok++;}else{wd.bad++;S.missed.add(t.id);S.miss[t.id]=(S.miss[t.id]||0)+1;}
  if(S.mode==='review'||S.mode==='general'){
    if(ok){wd.box=Math.min(5,wd.box+1);wd.due=addDays(INT[wd.box]);}
    else{wd.box=Math.max(0,wd.box-2);wd.due=todayStr();}
    award(S.kind,t.id,wd);
  }
  save();
}
function next(){
  if(!S||!S.locked)return;
  S.i++;S.locked=false;S.last=null;
  if(S.i>=S.tasks.length&&!S.done)finalize();
  render();
  window.scrollTo(0,0);
}
function finalize(){
  S.done=true;
  if(S.mode==='practice'){
    const p=prof();
    const todayObj=S.kind==='phrase'?p.phraseToday:TD(p);
    const prog=S.kind==='phrase'?p.phrases:p.words;
    todayObj.ids.forEach(id=>{
      const wd=prog[id];if(!wd)return;
      if(!S.miss[id]){wd.box=Math.max(wd.box,1);wd.due=addDays(1);award(S.kind,id,wd);}
      else{wd.box=0;wd.due=todayStr();}
    });
    todayObj.practiced=true;
    save();
  }
}
function endView(){
  const p=prof(),arr=curArr(),due=S.kind==='phrase'?phraseDueIds(p).length:dueIds(p).length,pct=S.total?Math.round(S.ok/S.total*100):0;
  let h='<div class="top"><span></span><div class="ttl">'+L('Session done','Oturum bitti')+'</div><span></span></div><div class="card big" style="text-align:center"><div class="sub">'+L('Correct on first try','İlk denemede doğru')+'</div><div class="score">%'+pct+'</div><div class="sub">'+S.ok+' / '+S.total+' '+L('questions','soru')+'</div></div>';
  if(S.missed.size){
    h+='<div class="card"><h3>'+L('Words to review','Tekrar etmen gerekenler')+'</h3>'+[...S.missed].map(id=>'<div class="row"><div><b>'+esc(arr[id][0])+'</b><div class="sub">'+esc(arr[id][2])+'</div></div></div>').join('')+'</div>';
  }else h+='<div class="card">'+L("You made no mistakes, great session.",'Hiç hata yapmadın, harika bir oturum.')+'</div>';
  h+='<div class="btnrow">';
  if(due>0)h+='<button class="btn primary" style="flex:1" onclick="'+(S.kind==='phrase'?'startPhraseReview()':'askListen(\'review\')')+'">'+L('Go to review','Tekrara geç')+' ('+due+')</button>';
  h+='<button class="btn" style="flex:1" onclick="goHome()">'+(DECK==='eap'?'📘 EAP':L('Home','Ana sayfa'))+'</button></div>';
  return h;
}

// ---------- Kelimelerim ----------
function wordsView(){
  const eap=V.deck==='eap';
  const p=prof(),ids=Object.keys(p.words).map(Number).filter(i=>eap?isEap(i):true).sort((a,b)=>a-b);
  let h='<div class="top"><button class="link" onclick="go(\''+(eap?'eap':'home')+'\')">'+L('‹ Back','‹ Geri')+'</button><div class="ttl">'+(eap?'📘 EAP · ':'')+L('My words','Kelimelerim')+'</div><span></span></div>';
  h+='<p class="sub">'+L('Dots show your level: 5 dots means you know the word very well. The spaced-repetition system schedules the next review based on your level.','Noktalar seviyeyi gösterir: 5 nokta, kelimeyi çok iyi bildiğin anlamına gelir. Aralıklı tekrar sistemi seviyeye göre bir sonraki tekrarı planlar.')+'</p>';
  if(!ids.length)return h+'<div class="card">'+L("You haven't learned any words yet. Start with today's words from the home screen.",'Henüz kelime öğrenmedin. Ana sayfadan bugünün kelimelerine başla.')+'</div>';
  h+='<div class="card">'+ids.map(id=>{const w=WORDS[id],d=p.words[id];return '<div class="row"><div><b>'+esc(w[0])+'</b> <span class="pos">'+esc(w[1])+'</span>'+(d.known?' <span class="sub">· '+L('already knew','biliyordum')+'</span>':'')+'<div class="sub">'+esc(w[2])+'</div></div><div class="lv">'+dots(d.box)+'<div class="sub">'+d.ok+' '+L('correct','doğru')+' · '+d.bad+' '+L('wrong','yanlış')+'</div></div></div>';}).join('')+'</div>';
  return h;
}
function phrasesView(){
  const p=prof(),ids=Object.keys(p.phrases).map(Number).sort((a,b)=>a-b);
  let h='<div class="top"><button class="link" onclick="go(\'home\')">'+L('‹ Back','‹ Geri')+'</button><div class="ttl">'+L('My set phrases','Kalıp cümlelerim')+'</div><span></span></div>';
  h+='<p class="sub">'+L('Dots show your level: 5 dots means you know the phrase very well.','Noktalar seviyeyi gösterir: 5 nokta, kalıbı çok iyi bildiğin anlamına gelir.')+'</p>';
  if(!ids.length)return h+'<div class="card">'+L("You haven't learned any set phrases yet. Start from the home screen.",'Henüz kalıp cümle öğrenmedin. Ana sayfadan başla.')+'</div>';
  h+='<div class="card">'+ids.map(id=>{const w=PHRASES[id],d=p.phrases[id];return '<div class="row"><div><b>'+esc(w[0])+'</b><div class="sub">'+esc(w[2])+'</div></div><div class="lv">'+dots(d.box)+'<div class="sub">'+d.ok+' '+L('correct','doğru')+' · '+d.bad+' '+L('wrong','yanlış')+'</div></div></div>';}).join('')+'</div>';
  return h;
}

// ---------- Klavye kısayolları ----------
document.addEventListener('keydown',e=>{
  if(e.key!=='Enter'||e.repeat||V.name!=='task'||!S||S.i>=S.tasks.length)return;
  if(e.target&&e.target.tagName==='BUTTON')return;
  if(S.locked){e.preventDefault();next();}
  else if($('#ans')){e.preventDefault();submit();}
});

// ---------- Başlat ----------
render();
if(DEMO){V={name:'login'};render();}
else initFirebase().then(()=>{if(V.name==='boot'){/* onAuthStateChanged birazdan çağrılır */}}).catch(e=>{V={name:'boot',bootError:L('Firebase could not be loaded. Check your internet connection and the values in firebase-config.js.','Firebase yüklenemedi. İnternet bağlantını ve firebase-config.js içindeki değerleri kontrol et.')+(e&&e.message?' ('+e.message+')':'')};render();});
