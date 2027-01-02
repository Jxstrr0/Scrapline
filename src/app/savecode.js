/* ===================== app/savecode.js: SAVE CODES, Back up / Restore =====================
   One code holds everything this game keeps in the browser, so a player can move to another phone or browser, or keep
   a copy somewhere safe. All of it lives in localStorage on this device; nothing is ever sent anywhere.
     save    the current game ("scr-save"), taken live with snapshot(). Settings ride in it, under save.settings.
     slots   the 3 save slots ("scr-slot1" .. "scr-slot3"), null for an empty one
   Code = "SCR1:" + body + a 6-character checksum. body = that object as JSON -> UTF-8 bytes -> LZW (9..16-bit codes) ->
   base64url (A-Z a-z 0-9 - _ only), so it survives notes apps, email and chat. Same shape as PEW's PEW1: codes.
   Restore checks everything before it writes anything: checksum, unpack, JSON, the shape of every save and a trial
   hydrate() of each one. Then buWrite() writes all four keys and puts the old values back if any write fails, so a bad
   paste can never leave a half-restored game. The next version of this format is SCR2:.
   A new localStorage key must be added to buMake and buWrite (and to KEYS in check-savecode.js), or backups won't carry it.
   UI: Shop tab -> Saves and Settings -> Saves. Buttons carry data-bu="backup" | "restore" | "file" | "load" and are picked
   up by one click listener at the bottom of this file; status lines carry data-bk-store.
   Tests: `node check-savecode.js` in the repo root. */
const BU_V=1,BU_PREFIX="SCR"+BU_V+":";
const BU_B64="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_",BU_MAXCODES=65536;
/* The most a code may unpack to, in bytes. A browser keeps about 5 million characters per site, so no real backup (or
   replay code, which unpacks through the same function) comes near this; a code built to unpack to gigabytes (a few
   thousand characters can) is stopped here and reads as damaged. */
const BU_UNZIP_MAX=16e6;
const BU_KEY="scr-save";
const BU_MSG={
  empty:"Paste a backup code into the box first.",
  damaged:"That code is damaged or cut off. Copy the whole code again, from SCR1: right to the end, and paste it here.",
  newer:"That code was made by a newer version of the game. Reload the page to update, then try again.",
  other:"That's a save code from a different game. Scrapline backup codes start with \"SCR1:\".",
  notcode:"That doesn't look like a save code. Backup codes start with \"SCR1:\".",
  bad:"That code opened, but the save inside doesn't look right, so nothing was changed.",
  store:"This browser wouldn't let the game save (storage may be full or blocked), so nothing was changed.",
  busy:"Let the fight finish first, then restore.",
  replay:"That's a replay code, not a backup. Paste it on the Fight tab, under Replay codes."
};
const buFail=k=>{const e=new Error(BU_MSG[k]);e.bu=k;return e;};   // an error with a message that's fine to show the player

/* ---- packing: bytes <-> base64url text ---- */
function buBits(n){let b=1;while(n>=2){n>>>=1;b++;}return b;}   // how many bits it takes to write n
/* LZW over bytes. Bits go MSB-first into 6-bit base64url characters and the tail is zero-padded. A code's width is the
   bit length of the largest code the reader could see next, so both sides always agree on it. */
function buZip(bytes){
  const out=[];let acc=0,nacc=0;
  const put=(v,w)=>{for(let i=w-1;i>=0;i--){acc=acc<<1|(v>>>i&1);if(++nacc===6){out.push(BU_B64[acc]);acc=0;nacc=0;}}};
  if(!bytes.length)return"";
  const dict=new Map();let next=256,cur=bytes[0];
  for(let i=1;i<bytes.length;i++){
    const key=cur*256+bytes[i],hit=dict.get(key);
    if(hit!==undefined){cur=hit;continue;}
    put(cur,buBits(next-1));
    if(next<BU_MAXCODES)dict.set(key,next++);
    cur=bytes[i];}
  put(cur,buBits(next-1));
  if(nacc)out.push(BU_B64[acc<<(6-nacc)]);
  return out.join("");}
function buUnzip(str){
  let pos=0;const total=str.length*6,out=[];
  const read=w=>{let v=0;for(let i=0;i<w;i++,pos++){const d=BU_B64.indexOf(str[pos/6|0]);if(d<0)throw buFail("damaged");v=v*2+(d>>(5-pos%6)&1);}return v;};
  if(total<8)return out;
  const prefix=[],suffix=[],first=[];for(let i=0;i<256;i++){prefix.push(-1);suffix.push(i);first.push(i);}
  let size=256;
  const emit=code=>{const at=out.length;while(code>=0){out.push(suffix[code]);code=prefix[code];}   // the bytes come out backwards
    for(let a=at,b=out.length-1;a<b;a++,b--){const t=out[a];out[a]=out[b];out[b]=t;}};
  let prev=read(8);emit(prev);
  for(;;){
    const w=buBits(Math.min(size,BU_MAXCODES-1));
    if(total-pos<w)break;   // what's left is padding
    const code=read(w);let fb;
    if(code<size)fb=first[code];
    else if(code===size)fb=first[prev];   // the code being defined right now (the classic LZW "KwKwK" case)
    else throw buFail("damaged");
    if(size<BU_MAXCODES){prefix.push(prev);suffix.push(fb);first.push(first[prev]);size++;}
    emit(code);prev=code;
    if(out.length>BU_UNZIP_MAX)throw buFail("damaged");}   // see BU_UNZIP_MAX: not a real backup
  return out;}
/* FNV-1a of the body, as 6 base64url characters: a missing, extra or changed character almost surely won't match */
function buHash(s,a,b,h=2166136261){for(let i=a;i<b;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}return h;}
function buSumTxt(h){let s="";for(let i=0;i<6;i++){s+=BU_B64[h&63];h=Math.floor(h/64);}return s;}
function buSum(body){return buSumTxt(buHash(body,0,body.length));}

/* ---- making a code ---- */
function buStored(k){try{const j=localStorage.getItem(k);if(!j)return null;const o=JSON.parse(j);return o&&typeof o==="object"&&!Array.isArray(o)?o:null;}catch(e){return null;}}
function buMake(){const slots=[];for(let i=1;i<=SLOTS;i++){const o=buStored(slotKey(i));slots.push(o?saveTrim(o):null);}   // saveTrim: a slot edited in storage takes no stray field into the code (state.js)
  return{v:BU_V,at:Date.now(),ver:VERSION,save:buGame(),slots};}
/* the game to back up: during the tutorial S is the loaner, so it is the real game put aside (TUT.bak, app/help.js)
   with this phone's settings */
function buGame(){if(typeof TUT_ON!=="undefined"&&TUT_ON&&TUT.bak){const o=JSON.parse(JSON.stringify(TUT.bak));o.settings=clone(ST());if(TUT.cls)o.settings.buildCls=TUT.cls;return o;}return snapshot();}
function buCode(d){const body=buZip(new TextEncoder().encode(JSON.stringify(d||buMake())));return BU_PREFIX+body+buSum(body);}

/* ---- checking a save before anything is written ---- */
const buObj=o=>!!o&&typeof o==="object"&&!Array.isArray(o);
const buNum=v=>typeof v==="number"&&isFinite(v);
function buSaveOk(o){
  if(!buObj(o)||!buNum(o.v)||!buObj(o.settings)||!buObj(o.bots))return false;
  for(const k of ["designs","unlocks","rivals","parked","daily","school","met"])if(k in o&&o[k]!=null&&!buObj(o[k]))return false;
  if("mode" in o&&o.mode!=null&&o.mode!=="career"&&o.mode!=="sandbox")return false;
  for(const k of ["staff","sponsors"])if(k in o&&o[k]!=null&&!Array.isArray(o[k]))return false;
  /* the career's shape is crFresh()'s (app/career.js). Saves before v5 (0.1.8.0) had none: MIGRATE[4] empties it */
  if("career" in o&&o.career!=null){const c=o.career;if(!buObj(c))return false;
    if(o.v>=5){
      for(const k of ["results","ledger","seasons","offers","trophies"])if(k in c&&!Array.isArray(c[k]))return false;
      for(const k of ["events","loan"])if(k in c&&!buObj(c[k]))return false;
      for(const k of ["money","year","week","season","act","hours","driverXp","rep"])if(k in c&&!buNum(c[k]))return false;}}
  return buTry(o);}
/* load a copy the way the game would (hydrate), then put the running game back exactly as it was */
function buTry(o){const keep=S;let ok=false;
  try{ok=hydrate(JSON.parse(JSON.stringify(o)))===true;}catch(e){ok=false;}
  finally{S=keep;}
  return ok;}
function buFullOk(d){return buObj(d)&&d.v===BU_V&&buSaveOk(d.save)&&Array.isArray(d.slots)&&d.slots.length<=SLOTS
  &&d.slots.every(o=>o===null||buSaveOk(o));}

/* a code out of a pasted text: {s: the text with its spaces and line breaks gone, m: the match of re (its first group is the
   format number), body: the packed part, or null when no checksum fits}. A long code may arrive broken over several lines, so
   the pieces are joined first; text on a line under it (a mail's footer) is then glued to its end. So when the whole doesn't
   check out, the breaks after the code are tried as its end, the last 200 of them, from the end back (0.1.82.2). */
function buPick(text,re){const parts=String(text==null?"":text).split(/[\s\u200B-\u200D\u2060\uFEFF]+/),s=parts.join(""),m=re.exec(s);if(!m)return{s,m:null,body:null};
  const from=m.index+m[0].length,run=from+s.slice(from).search(/[^A-Za-z0-9_-]|$/),ends=new Set();   // run: drop quotes or punctuation pasted after it
  let n=0;for(const p of parts){n+=p.length;if(n>from)ends.add(Math.min(n,run));}
  const tries=[...ends].slice(-200).filter(e=>e-from>=7);let h,at=from,body=null;
  for(const e of tries){h=buHash(s,at,e-6,h);at=e-6;   // one walk through the text for all of them, or a long damaged paste stops the page (0.1.82.5)
    if(buSumTxt(h)===s.slice(e-6,e))body=s.slice(from,e-6);}   // the last that fits
  return{s,m,body};}
/* ---- reading a code: {kind:"full",data}. Spaces, line breaks and text around the code are fine.
   Throws buFail(...) with a message for the player. ---- */
function buRead(text){
  const{s,m,body}=buPick(text,/SCR(\d+):/);
  if(!s)throw buFail("empty");
  if(!m){
    if(/SCRRP\d+:/.test(s))throw buFail("replay");
    if(/(^|[^A-Za-z0-9])[A-Za-z]{2,8}\d+:[A-Za-z0-9_-]/.test(s))throw buFail("other");   // e.g. PEW1:... from another game
    throw buFail("notcode");}
  const n=+m[1];
  if(n!==BU_V)throw buFail(n>BU_V?"newer":"notcode");
  if(body==null)throw buFail("damaged");
  let d;try{d=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(new Uint8Array(buUnzip(body))));}catch(e){throw buFail("damaged");}
  if(buObj(d)&&[d.save].concat(d.slots).some(o=>buObj(o)&&o.v>SAVE_V))throw buFail("newer");   // a good game, only too new for this version
  if(!buFullOk(d))throw buFail("bad");
  cleanText(d);   // nothing in a restored game or its slots can open a tag (state.js)
  saveTrim(d.save);for(const o of d.slots)if(o)saveTrim(o);   // and each keeps only the fields the game has (state.js), so a stray one isn't written to storage
  return{kind:"full",data:d};}

/* ---- writing a checked backup: all four keys, or none of them ---- */
function buWrite(d){
  const keys=[[BU_KEY,d.save]];for(let i=1;i<=SLOTS;i++)keys.push([slotKey(i),d.slots[i-1]||null]);
  const old=[];
  try{for(const [k] of keys)old.push([k,localStorage.getItem(k)]);}catch(e){return false;}
  try{for(const [k,v] of keys){if(v==null)localStorage.removeItem(k);else localStorage.setItem(k,JSON.stringify(v));}return true;}
  catch(e){   // put the old values back: clear all four first, so a full storage has room for what fitted before
    try{for(const [k] of old)localStorage.removeItem(k);for(const [k,v] of old)if(v!=null)localStorage.setItem(k,v);}catch(_){}
    return false;}}

/* ---- the two sheets ---- */
function buSelect(ta){try{ta.select();ta.setSelectionRange(0,ta.value.length);}catch(e){}}
async function buCopy(ta){
  try{await navigator.clipboard.writeText(ta.value);buMarkBackup();toast("Copied. Paste it somewhere safe.");return;}catch(e){}   // no clipboard access: select it instead
  ta.focus();buSelect(ta);let ok=false;try{ok=document.execCommand("copy");}catch(e){}
  if(ok)buMarkBackup();
  toast(ok?"Copied. Paste it somewhere safe.":"Code selected. Long-press it and tap Copy.");}
function buBackupOpen(){let code="";try{code=buCode();}catch(e){}
  if(!code){toast("Couldn't make a backup code on this device");return;}
  openSheet("Back up",`<p class="hint" style="margin-top:0">This code is your whole game: the current game, all 3 save slots and your settings. Keep it in your notes, then paste it into <b>Restore</b> on any phone or browser.</p>
<textarea class="code" id="codeOut" readonly spellcheck="false" aria-label="Your backup code"></textarea>
<p class="hint">${code.length.toLocaleString("en-GB")} characters, starting with ${BU_PREFIX}</p>
<div class="row"><button class="btn pri" id="copyCode">Copy code</button></div>`);
  const ta=$("codeOut");ta.value=code;ta.addEventListener("focus",()=>buSelect(ta));
  $("copyCode").addEventListener("click",()=>buCopy(ta));}
function buRestoreOpen(){
  openSheet("Restore",`<p class="hint" style="margin-top:0">Paste a backup code (it starts with ${BU_PREFIX}). Restoring replaces your current game and all 3 save slots on this device.</p>
<textarea class="code" id="codeIn" placeholder="${BU_PREFIX}…" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" aria-label="Backup code to restore" aria-describedby="codeErr"></textarea>
<p class="hint buerr" id="codeErr" role="alert"></p>
<div class="row"><button class="btn pri" id="doImport">Restore</button></div>`);
  const ta=$("codeIn"),err=$("codeErr");
  ta.addEventListener("input",()=>{err.textContent="";});
  $("doImport").addEventListener("click",()=>buRestore(ta.value,err));
  if(window.matchMedia&&matchMedia("(hover:hover) and (pointer:fine)").matches)ta.focus({preventScroll:true});}   // no surprise keyboard on phones
function buWhat(o){const c=o.career;return c?`Career, ${Math.round(svNum(c.year))||WORLD.startYear} week ${Math.round(svNum(c.week))||1}, ${fmt$(svNum(c.money))}`:"No career started yet";}   // real numbers only: a doctored slot read "€NaN" (red-team round, 9 Dec 2026)
function buAsk(d){const when=buNum(d.at)?new Date(d.at).toLocaleString("en-GB",{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"}):"";
  const n=d.slots.filter(Boolean).length;
  return `Restore this backup?\n\n${when?"Made "+when+"\n":""}${buWhat(d.save)}\n${n} of ${SLOTS} save slots used\n\nIt replaces your current game and all ${SLOTS} save slots on this device.`;}
function buRestore(text,err){
  const say=k=>{err.textContent=BU_MSG[k]||BU_MSG.damaged;err.scrollIntoView&&err.scrollIntoView({block:"nearest"});};
  err.textContent="";
  if(buFighting()){say("busy");return;}
  let r;try{r=buRead(text);}catch(e){say(e&&e.bu||"damaged");return;}
  {const o=r.data.save,bk=S&&buNum(S.lastBackup)?S.lastBackup:0;if(bk>(buNum(o.lastBackup)?o.lastBackup:0))o.lastBackup=bk;}   // this device's last-backup time survives a restore
  if(!confirm(buAsk(r.data)))return;
  if(!buWrite(r.data)){say("store");return;}
  if(typeof savMark==="function")savMark();   // the save just written is this page's own (app/state.js)
  closeSheet();applyLoaded(r.data.save,"Backup restored");buPersist();return true;}   // true: restored (the cloud restore, app/cloud.js, needs to know)

/* ===================== SAVE SAFETY: backup files, keep-my-storage, the backup reminder (after PEW 1.76.66) =====================
   Scrapline has its own address (scrapline.longlight.games), so its own browser storage; saves from before the move stay
   on jxstrr0.github.io. When a phone runs short of space the browser may still clear a site's storage. Three things guard
   against that:
     buPersist()   asks the browser to keep this site's storage (navigator.storage.persist). Once per page load, only after a
                   save write with progress (save() in app/state.js calls buSaved) or after a backup / restore. Firefox may
                   ask the player; Chrome and Safari decide quietly. Missing API: nothing happens.
     buFileSave()  the same SCR1: code as Back up, in a text file. Share sheet with the file where the browser can
                   (iPhone: "Save to Files", also from the Home Screen app), else a normal download.
     buFileLoad()  reads a backup file and runs it through the Restore sheet, so the same checks and the same confirm happen.
   S.lastBackup = when the last backup was taken (a code copied or a file saved). It rides in the save (scr-save), so no new
   localStorage key; a restore keeps whichever time is newer. buRemind() shows a quiet bar (once per session, at a calm
   moment) when there is real progress and no backup in BU_REMIND_DAYS days. Nothing here touches anything outside scr-. */
const BU_REMIND_DAYS=14,BU_FILE_MAX=4e6;
let buPersistAsked=false,buReminded=false;
/* a fight or a pit window is running (app/fight.js and app/pit.js set html.infight): no restores, no reminder */
function buFighting(){return typeof document!=="undefined"&&document.documentElement.classList.contains("infight");}
/* something worth keeping: a career past its first weeks, a bot fitted, or a couple of saved designs */
function buProgress(){if(!S)return false;
  const c=S.career,nd=Object.values(S.designs||{}).reduce((n,a)=>n+(Array.isArray(a)?a.length:0),0);
  return !!(c&&(+c.week||1)>=4)||nd>=2||!c&&Object.keys(S.bots||{}).length>0;}   // 0.1.57: in a career a fitted bot alone is not yet progress worth a reminder (it showed seconds in); week 4 is
function buSaved(){if(!buPersistAsked&&buProgress())buPersist();}   // save() calls this after each good write
function buPersist(){if(buPersistAsked)return;buPersistAsked=true;
  try{const st=typeof navigator!=="undefined"&&navigator.storage;if(!st||!st.persist||!st.persisted)return;
    st.persisted().then(p=>p||st.persist()).then(()=>buStoreLine(),()=>{});}catch(e){}}
/* the status line in each Saves spot: is the storage kept, and when was the last backup */
function buStoreLine(){if(typeof document==="undefined")return;const els=document.querySelectorAll("[data-bk-store]");if(!els.length)return;
  const last=S&&buNum(S.lastBackup)&&S.lastBackup>0?"Last backup "+new Date(S.lastBackup).toLocaleDateString("en-GB",{month:"short",day:"numeric"})+".":"No backup yet.";
  const put=t=>els.forEach(el=>{el.textContent=t;el.hidden=false;});
  let st=null;try{st=navigator.storage;}catch(e){}
  if(!st||!st.persisted){put(last);return;}
  st.persisted().then(p=>put((p?"Storage: kept on this device. ":"Storage: the browser may clear saves if the phone runs low. Keep a backup file. ")+last),()=>put(last));}
function buMarkBackup(){if(!S)return;S.lastBackup=Date.now();if(TUT_ON&&TUT.bak)TUT.bak.lastBackup=S.lastBackup;try{save();}catch(e){}buPersist();buStoreLine();buRemindHide();}
function buFileName(d){d=d||new Date();const p=n=>String(n).padStart(2,"0");return`scrapline-backup-${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}.txt`;}   // local date
async function buFileSave(){let code="";try{code=buCode();}catch(e){}
  if(!code){toast("Couldn't make a backup on this device");return;}
  const name=buFileName(),text=code+"\n";
  let file=null;try{file=new File([text],name,{type:"text/plain"});}catch(e){}
  if(file&&navigator.canShare&&navigator.share){let can=false;try{can=navigator.canShare({files:[file]});}catch(e){}
    if(can){try{await navigator.share({files:[file]});buMarkBackup();toast("Backup file saved");return;}
      catch(e){if(e&&e.name==="AbortError")return;}}}   // cancelled: not saved. Any other refusal falls back to a download
  try{const url=URL.createObjectURL(new Blob([text],{type:"text/plain"})),a=document.createElement("a");
    a.href=url;a.download=name;a.style.display="none";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
    buMarkBackup();toast("Backup file saved: "+name);}
  catch(e){toast("Couldn't save a file here. Use Back up and copy the code.");}}
let buInput=null;
function buFileLoad(){if(buFighting()){toast("Let the fight finish first");return;}
  if(!buInput){buInput=document.createElement("input");buInput.type="file";buInput.accept=".txt,text/plain";buInput.hidden=true;
    buInput.addEventListener("change",()=>buFileRead(buInput));document.body.appendChild(buInput);}
  buInput.value="";buInput.click();}
async function buFileRead(inp){const f=inp.files&&inp.files[0];inp.value="";if(!f)return;
  let text="";
  if(f.size>BU_FILE_MAX)text="\u0000";   // far too big to be a backup: the Restore sheet says it isn't a code
  else{try{text=await f.text();}catch(e){text=await new Promise(res=>{try{const r=new FileReader();r.onload=()=>res(String(r.result||""));r.onerror=()=>res("");r.readAsText(f);}catch(_){res("");}});}}
  text=String(text).trim();
  buRestoreOpen();$("codeIn").value=text;
  buRestore(text||"\u0000",$("codeErr"));}
/* the reminder: real progress and no backup in BU_REMIND_DAYS days. Once per session, never over a fight, a sheet or
   the intro; it tries again later if busy. */
function buRemindDue(){if(typeof clFresh==="function"&&clFresh(BU_REMIND_DAYS))return false;   // cloud backup on and recent (app/cloud.js)
  return !TUT_ON&&buProgress()&&(!buNum(S.lastBackup)||!S.lastBackup||Date.now()-S.lastBackup>=BU_REMIND_DAYS*864e5);}
function buBusy(){return buFighting()||sheetOn()||!$("intro").hidden||!!document.querySelector("#pwaBar.on,#svBar.on");}
function buRemind(tries){if(buReminded||!buRemindDue())return;
  if(buBusy()){if((tries|0)<20)setTimeout(()=>buRemind((tries|0)+1),30000);return;}
  buReminded=true;
  let bar=$("bkBar");
  if(!bar){bar=document.createElement("div");bar.id="bkBar";bar.setAttribute("role","status");
    bar.innerHTML='<span id="bkBarTxt"></span><button type="button" class="btn sm pri" id="bkBarGo">Saves</button><button type="button" class="pwalater" id="bkBarLater" aria-label="Dismiss the backup reminder">Later</button>';
    ($("app")||document.body).appendChild(bar);
    $("bkBarLater").addEventListener("click",buRemindHide);
    $("bkBarGo").addEventListener("click",()=>{buRemindHide();if(buBusy())return;SH.sub="saves";showTab("shop");
      const c=$("savesCard");if(c)c.scrollIntoView({block:"center",behavior:reduced()?"auto":"smooth"});});}
  const d=buNum(S.lastBackup)&&S.lastBackup>0?Math.floor((Date.now()-S.lastBackup)/864e5):-1;
  $("bkBarTxt").textContent=d<0?"No backup yet. Keep a copy off this phone.":`Last backup ${d} days ago. Time for a fresh one.`;
  requestAnimationFrame(()=>bar.classList.add("on"));
  clearTimeout(buRemind.t);buRemind.t=setTimeout(buRemindHide,20000);}
function buRemindHide(){const b=typeof document!=="undefined"&&document.getElementById("bkBar");if(b)b.classList.remove("on");}
if(typeof document!=="undefined"){   // (check-savecode.js loads this file in node, with no page)
  document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-bu]");if(!b)return;
    const k=b.dataset.bu;if(k==="backup")buBackupOpen();else if(k==="restore")buRestoreOpen();else if(k==="file")buFileSave();else if(k==="load")buFileLoad();});
  window.addEventListener("load",()=>setTimeout(buRemind,4000));}
