
/* ===================== CLOUD BACKUP (0.1.70.0) =====================
   A copy of the backup code (app/savecode.js, the same SCR1: text Back up gives) kept online, so a career survives a lost
   phone or a cleared browser. Off until the player switches it on (Shop › Saves, or Settings › Saves). Adapted from
   Prairie Engine Works src/app/cloud.js (8 December 2026).
   Server: Longlight's cloud saves Worker at saves.longlight.games (source and tests in Jxstrr0/Kelbo.Website,
   .github/worker/saves.js). PUT /v1/scrapline/<cloud code> with {savedAt, code}; GET the same address brings it back.
   The cloud code: 16 letters and numbers made on this phone (about 79 bits, so nobody can guess one). It is the only key
   to the copy, so it lives in its own key, "scr-cloud" = {code, on, last, fp}, on this phone only, like the Passport
   stamp: never in a backup code, a slot or the save (so not in buMake/buWrite or KEYS), and never sent in a body.
   Sending: save() (app/state.js) calls clSoon(); the copy goes up once things go quiet (CL_WAIT), never during a fight or
   the tutorial, and not at all when nothing changed since the last copy (fp, a fingerprint of the backup without its
   time). When the page is hidden a pending copy goes with keepalive if it is small enough to.
   Two phones on one code (0.1.82.2, after PEW 1.76.177): before a copy goes up the one already there is read (clLook). If it
   isn't the one this phone sent last, another phone has played on, so nothing is sent: backup pauses, the block says what
   is in the cloud and what is here, and the player picks with Get that game or Keep this one. As the page closes there is
   no time to look, so a copy only goes then if the last look was under CL_LOOKED ago.
   Two phones in the same second (0.1.82.4): every copy also says which one it means to replace (over: the receivedAt the
   last look or answer gave, clOver; 0 for none). If another landed in between, the Worker writes nothing and answers 409:
   clSend looks once more, and the rule above decides. An answer can get lost, so the prints of copies sent but never
   answered are kept in scr-cloud (tryFp): one of those up there is this phone's own.
   Restoring: the code typed on another phone fetches the copy, which then goes through the Restore sheet like a pasted
   code: every check (buRead, saveTrim, cleanText, crSaveGuard) and the same confirm. Only then does this phone take on
   the cloud code and back up to it.
   UI: clHtml() is the Cloud backup block, drawn in both Saves spots; every part carries a data-cl-* attribute, so one
   clRender() and one click handler serve both. Tests: `node check-savecode.js` (the cloud checks at its end).
   The itch.io copy (0.1.76.3): on itch every game runs from one shared address, so another itch game can read this
   one's storage, and could plant a cloud key of its own to have the save sent to a code it knows. So there (CL_ITCH)
   the key is never read or written, nothing is ever sent, and the block is Restore from cloud only: the code typed
   fetches the copy for the Restore sheet and is then forgotten. */
const CL_URL="https://saves.longlight.games/v1/scrapline/",CL_KEY="scr-cloud";
const CL_ABC="23456789ABCDEFGHJKMNPQRSTUVWXYZ";   // no 0, 1, I, L or O to misread
const CL_WAIT=15000,CL_RETRY=60000,CL_KEEPALIVE=60000;   // a keepalive request may carry about 64 KB at most
const CL_LOOKED=3e5;   // how long one look at the cloud is trusted when the page closes
const CL_ITCH=typeof ON_ITCH!=="undefined"&&ON_ITCH;   // app/state.js; not defined in the node checks
let CL=null,clTimer=0,clBusy=false,clErr="",clDirty=false,clForce=false,clOkAt=0,clOver,clThere=null;   // clThere: the other phone's backup, while the player decides
const clHex=v=>typeof v==="string"?v.replace(/[^0-9a-f]/g,"").slice(0,32):"";
const clNum=v=>typeof v==="number"&&isFinite(v)&&v>=0&&v<=8.64e15;
const clAt=a=>a&&clNum(a.receivedAt)&&a.receivedAt>0&&a.receivedAt%1===0?a.receivedAt:undefined;   // the Worker's own time on a copy; undefined on a very old one, and then nothing is said about over
function clClean(t){const c=String(t==null?"":t).toUpperCase().replace(/[^0-9A-Z]/g,"");
  return c.length===16&&[...c].every(ch=>CL_ABC.includes(ch))?c:null;}
const clShow=c=>c.replace(/(.{4})(?=.)/g,"$1-");   // K7QF2MXP9WCDHT4R -> K7QF-2MXP-9WCD-HT4R
function clNew(){let out="";while(out.length<16){const b=crypto.getRandomValues(new Uint8Array(24));
  for(const x of b)if(x<248&&out.length<16)out+=CL_ABC[x%31];}return out;}   // 248 = 8 x 31: every letter equally likely
/* this phone's cloud settings, read once; anything odd in the key reads as "off, no code" */
function clState(){return CL||(CL=clRead());}
function clRead(){let o=null;if(!CL_ITCH)try{o=JSON.parse(localStorage.getItem(CL_KEY)||"null");}catch(e){}   // the itch copy never reads the key: off, no code
  if(!o||typeof o!=="object"||Array.isArray(o))o={};
  const c={code:clClean(o.code),on:o.on===true,last:clNum(o.last)?o.last:0,fp:clHex(o.fp)};
  const t=[].concat(o.tryFp).map(clHex).filter(Boolean).slice(-8);if(t.length)c.tryFp=t;   // copies sent but never answered: one of them may be up there (one print, not a list, before 0.1.82.4)
  return c;}
function clStore(){if(CL_ITCH)return;try{localStorage.setItem(CL_KEY,JSON.stringify(clState()));}catch(e){}}
/* cyrb128 of the backup without its time: spots a change, nothing more (the server checks every copy on its own) */
function clFp(str){let h1=1779033703,h2=3144134277,h3=1013904242,h4=2773480762;
  for(let i=0;i<str.length;i++){const k=str.charCodeAt(i);h1=h2^Math.imul(h1^k,597399067);h2=h3^Math.imul(h2^k,2869860233);h3=h4^Math.imul(h3^k,951274213);h4=h1^Math.imul(h4^k,2716044179);}
  h1=Math.imul(h3^(h1>>>18),597399067);h2=Math.imul(h4^(h2>>>22),2869860233);h3=Math.imul(h1^(h3>>>17),951274213);h4=Math.imul(h2^(h4>>>19),2716044179);
  h1^=h2^h3^h4;h2^=h1;h3^=h1;h4^=h1;return[h1,h2,h3,h4].map(h=>(h>>>0).toString(16).padStart(8,"0")).join("");}
/* the fingerprint of a backup, the same before it goes up and after it is read back (buRead tidies the text in one) */
const clFpOf=d=>clFp(JSON.stringify(Object.assign(cleanText(JSON.parse(JSON.stringify(d))),{at:0})));
/* is the copy up there the one this phone sent last? True too when there is none, or it is damaged (nothing to lose). A
   phone that restored before 0.1.82.2 kept no fingerprint, only when that copy was made */
async function clLook(c){const to=c.code,r=await fetch(CL_URL+to,{cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"});
  if(r.status!==404&&!r.ok)throw new Error("cloud "+r.status);
  const a=r.status===404?null:await r.json();
  if(!c.on||c.code!==to)return true;   // switched off, or another code restored, while it looked: clSend stops there
  let d=null;if(a)try{d=buRead(a.code).data;}catch(e){if(e&&e.bu==="newer")throw e;}   // made by a newer version of the game: never replaced, the send waits (0.1.82.5)
  if(d){const f=clFpOf(d),tried=!!c.tryFp&&c.tryFp.includes(f);
    if(f!==c.fp&&!tried&&!(!c.fp&&clNum(a.savedAt)&&a.savedAt<=c.last)){clThere=d;return false;}
    if(tried){c.fp=f;delete c.tryFp;}}   // it did arrive, so it is the last one sent
  clOver=r.status===404?0:clAt(a);clOkAt=Date.now();return true;}
const clBusyNow=()=>(typeof TUT_ON!=="undefined"&&TUT_ON)||(typeof buFighting==="function"&&buFighting());
/* true when cloud backup is on and its last copy is newer than `days` (the backup reminder stays quiet then) */
function clFresh(days){const c=clState();return c.on&&!!c.code&&c.last>0&&Date.now()-c.last<days*864e5;}

function clSoon(){const c=clState();if(CL_ITCH||!c.on||clErr==="newer")return;
  clDirty=true;if(!clTimer)clTimer=setTimeout(()=>clSend(false),CL_WAIT);}
async function clSend(leaving){clearTimeout(clTimer);clTimer=0;const c=clState();
  if(CL_ITCH||!c.on||(!clDirty&&!clForce)||clErr==="newer")return;
  if(typeof savSt!=="undefined"&&(savSt==="other"||savSt==="unread"))return;   // this page's game isn't the one on the phone (app/state.js)
  if(!leaving&&(clBusy||clBusyNow())){clTimer=setTimeout(()=>clSend(false),CL_WAIT);return;}   // never in a fight or the tutorial
  if(leaving&&clBusyNow())return;
  let d,code;try{d=buMake();code=buCode(d);}catch(e){return;}
  const fp=clFpOf(d);
  if(fp===c.fp&&!clForce){clDirty=false;return;}
  if(leaving&&(code.length>CL_KEEPALIVE||clBusy||Date.now()-clOkAt>CL_LOOKED))return;   // too big to go as the page closes, or not sure whose copy is up there: it goes next time
  if(!c.code){c.code=clNew();clStore();}
  clDirty=false;clBusy=true;const was=clForce,to=c.code;clForce=false;
  try{for(let again=false;;again=true){
    if(!leaving&&!await clLook(c)){clErr="newer";toast("Another phone has a different game in your cloud backup. See Saves.");return;}
    if(!c.on||c.code!==to)return;
    c.tryFp=[...(c.tryFp||[]).filter(f=>f!==fp),fp].slice(-8);clStore();
    const r=await fetch(CL_URL+to,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({savedAt:Date.now(),code,over:clOver}),keepalive:leaving,cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"});
    if(r.status===409&&!leaving&&!again)continue;   // another copy landed since the look: look once more
    if(r.status===409&&leaving){clOkAt=0;clDirty=true;clForce=was;if(!clTimer)clTimer=setTimeout(()=>clSend(false),CL_WAIT);return;}   // the page is still here after all: it looks in a moment
    if(r.status===413){clErr="big";return;}
    if(!r.ok)throw new Error("cloud "+r.status);
    const a=await r.json().catch(()=>null);if(c.code!==to)return;
    c.last=Date.now();c.fp=fp;delete c.tryFp;clOver=clAt(a);clOkAt=a?Date.now():0;clErr="";clStore();return;}}
  catch(e){clDirty=true;clForce=was;clErr=navigator.onLine===false?"offline":"failed";if(!leaving)clTimer=setTimeout(()=>clSend(false),CL_RETRY);}
  finally{clBusy=false;clRender();}}

/* ---- the Cloud backup block (Shop › Saves and Settings › Saves) ---- */
function clAgo(t){const m=Math.round((Date.now()-t)/6e4);if(m<1)return"just now";if(m<60)return m+" min ago";
  const h=Math.round(m/60);if(h<24)return h+(h===1?" hour ago":" hours ago");
  return new Date(t).toLocaleDateString("en-GB",{month:"short",day:"numeric"});}
const CL_ITCH_INFO="On itch.io every game shares one storage area, so this copy keeps no cloud code and never backs up by itself. Restore from cloud brings a game over from scrapline.longlight.games. To take this one there, use a backup code.";
function clStatus(){const c=clState();if(CL_ITCH)return"Restore only";
  return !c.on?"Off":clErr==="offline"?"Offline":clErr==="newer"?"Paused":clErr?"Not sent":c.last?"Backed up "+clAgo(c.last):"On";}
function clInfo(){const c=clState();if(CL_ITCH)return CL_ITCH_INFO;
  return !c.on?(c.code?"Off. Your cloud code below still holds the last copy that went up."
      :"Keeps a copy of your backup code online, so it survives a lost phone. Only the game is sent, under a private cloud code, with nothing about you.")
    :clErr==="offline"?"Offline. It backs up once you're connected again."
    :clErr==="newer"&&clThere?`Backup is paused, because another phone sent a different game. In the cloud: ${buWhat(clThere.save)}${clNum(clThere.at)&&clThere.at?`, sent ${clAgo(clThere.at)}`:""}. On this phone: ${buWhat(S)}. Which one do you want to keep?`
    :clErr==="big"?"This game is too big for cloud backup. Use Save backup file instead."
    :clErr?"The last copy didn't go through. It tries again by itself."
    :c.code?"Keep your cloud code somewhere safe, like a note or a screenshot. It's the only way to bring this game back on a new phone."
    :"It starts with your next save.";}
const clTwo=()=>clState().on&&clErr==="newer"&&!!clThere;
function clHtml(){const c=clState(),two=clTwo();
  if(CL_ITCH)return`<p class="clst"><b data-cl-lbl>${clStatus()}</b></p><p class="hint" data-cl-info>${clInfo()}</p>
<div class="row"><button type="button" class="btn" data-cl-restore>Restore from cloud</button></div>`;   // no switch, no code, no Back up now
  return`<p class="clst"><b data-cl-lbl>${clStatus()}</b></p><p class="hint" data-cl-info>${clInfo()}</p>
<div class="seg" role="group" data-cl-seg><button type="button" data-cl="1" class="${c.on?"on":""}" aria-pressed="${c.on}">On<small>backs up as you play</small></button><button type="button" data-cl="0" class="${c.on?"":"on"}" aria-pressed="${!c.on}">Off</button></div>
<div class="clcode" data-cl-box${c.code?"":" hidden"}><span class="lb">Your cloud code</span><code data-cl-code>${c.code?clShow(c.code):""}</code><button type="button" class="btn sm" data-cl-copy>Copy</button></div>
<div class="row" data-cl-two${two?"":" hidden"}><button type="button" class="btn pri" data-cl-get>Get that game</button><button type="button" class="btn" data-cl-keep>Keep this one</button></div>
<div class="row"><button type="button" class="btn" data-cl-now${c.on&&!two?"":" hidden"}>Back up now</button><button type="button" class="btn" data-cl-restore>Restore from cloud</button></div>`;}
function clRender(){if(typeof document==="undefined")return;const c=clState();
  document.querySelectorAll("[data-cl-lbl]").forEach(el=>{el.textContent=clStatus();});
  document.querySelectorAll("[data-cl-info]").forEach(el=>{el.textContent=clInfo();});
  document.querySelectorAll("[data-cl-seg] button").forEach(b=>{const on=(b.dataset.cl==="1")===c.on;b.classList.toggle("on",on);b.setAttribute("aria-pressed",on);});
  document.querySelectorAll("[data-cl-box]").forEach(el=>{el.hidden=!c.code;});
  document.querySelectorAll("[data-cl-code]").forEach(el=>{el.textContent=c.code?clShow(c.code):"";});
  document.querySelectorAll("[data-cl-two]").forEach(el=>{el.hidden=!clTwo();});
  document.querySelectorAll("[data-cl-now]").forEach(el=>{el.hidden=!c.on||clTwo();});}
function clRestoreOpen(){
  openSheet("Restore from cloud",`<p class="hint" style="margin-top:0">Type the cloud code from your other phone (Shop › Saves there). It looks like K7QF-2MXP-9WCD-HT4R.</p>
<input class="clin" id="clIn" placeholder="XXXX-XXXX-XXXX-XXXX" maxlength="24" spellcheck="false" autocomplete="off" autocapitalize="characters" autocorrect="off" aria-label="Cloud code" aria-describedby="clErr">
<p class="hint buerr" id="clErr" role="alert"></p>
<div class="row"><button type="button" class="btn pri" id="clFind">Find my game</button></div>`);
  const inp=$("clIn"),err=$("clErr");inp.addEventListener("input",()=>{err.textContent="";});
  inp.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();clFind(inp.value,err);}});
  $("clFind").addEventListener("click",()=>clFind(inp.value,err));}
function clKeep(){if(!clThere||!confirm("Put this phone's game in the cloud? It replaces the other phone's copy there."))return;
  const c=clState();c.fp=clFpOf(clThere);clThere=null;clErr="";clStore();clForce=clDirty=true;clSend(false);clRender();}
async function clFind(text,err){const code=clClean(text);
  if(!code){err.textContent="A cloud code has 16 letters and numbers, like K7QF-2MXP-9WCD-HT4R.";return;}
  if(buFighting()){err.textContent=BU_MSG.busy;return;}
  err.textContent="Looking…";let data=null;
  try{const r=await fetch(CL_URL+code,{cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"});
    if(r.status===404){err.textContent="No game is saved under that code. Check it against the other phone.";return;}
    if(!r.ok)throw new Error("cloud "+r.status);
    data=await r.json();}
  catch(e){err.textContent=navigator.onLine===false?"You're offline. Connect and try again.":"The cloud didn't answer. Try again in a minute.";return;}
  const backup=data&&typeof data==="object"&&typeof data.code==="string"?data.code:"";
  err.textContent="";
  /* the copy is someone else's data until it passes every check: the Restore sheet reads it like a pasted code */
  buRestoreOpen();$("codeIn").value=backup;
  if(buRestore(backup||"\u0000",$("codeErr"))===true&&!CL_ITCH){const c=clState();   // the itch copy forgets the code: nothing to keep in shared storage
    c.code=code;c.on=true;c.last=clNum(data.savedAt)?Math.min(data.savedAt,Date.now()):Date.now();c.fp=clFpOf(buRead(backup).data);delete c.tryFp;clOver=clAt(data);clOkAt=Date.now();clThere=null;clErr="";clStore();clRender();}}
if(typeof document!=="undefined"){   // (check-savecode.js loads this file in node, with no page)
  document.addEventListener("click",async e=>{const t=e.target.closest&&e.target.closest("[data-cl],[data-cl-now],[data-cl-copy],[data-cl-restore],[data-cl-get],[data-cl-keep]");if(!t)return;const c=clState();
    if(CL_ITCH&&!t.hasAttribute("data-cl-restore"))return;
    if(t.dataset.cl!=null&&t.closest("[data-cl-seg]")){c.on=t.dataset.cl==="1";clErr="";clThere=null;clStore();if(c.on){clDirty=true;clSend(false);}clRender();}
    else if(t.hasAttribute("data-cl-now")){clForce=true;clDirty=true;clSend(false);document.querySelectorAll("[data-cl-lbl]").forEach(el=>{el.textContent="Sending…";});}
    else if(t.hasAttribute("data-cl-copy")){if(!c.code)return;try{await navigator.clipboard.writeText(clShow(c.code));toast("Cloud code copied");}catch(_){toast("Long-press the code to copy it");}}
    /* the other phone's game goes through the Restore sheet like any code; keeping this one sends it up */
    else if(t.hasAttribute("data-cl-get")){if(!clThere)return;clRestoreOpen();$("clIn").value=clShow(c.code);clFind(c.code,$("clErr"));}
    else if(t.hasAttribute("data-cl-keep"))clKeep();
    else if(t.hasAttribute("data-cl-restore"))clRestoreOpen();});
  /* another tab of this game sent a copy or used the switch: take on what it wrote, so its copy isn't taken for another phone's */
  addEventListener("storage",e=>{if(e.key!==CL_KEY||!e.newValue||!CL||CL_ITCH)return;delete CL.tryFp;Object.assign(CL,clRead());clRender();});
  addEventListener("pagehide",()=>{if(clDirty)clSend(true);});
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&clDirty)clSend(true);});
  addEventListener("online",()=>{if(clDirty)clSend(false);});}
