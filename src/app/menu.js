/* ===================== app/menu.js: the shared Longlight menu layout (0.1.72) =====================
   Kelbo, 8 December 2026: every Longlight game's pause and settings menus share one layout (the mockup he picked,
   "Yes, as shown"); each game keeps its own colours and fonts. In Scrapline that means:
   - Settings opens on a Saves card that says where the game is kept (On this phone, Backup code, Cloud backup) with a
     "Safe in N places" or "Only on this phone" badge; a tap on a line opens the Saves page in the same sheet.
   - Then folds, one open at a time, in the shared order: Sound, Display, Controls, Game, Help and about. Each closed
     fold says what is set (mFoldSum). The settings themselves are built in openSettings (app/boot.js).
   - The fight's Paused card: Resume, Forfeit or Stop the fight, Sound and Voices switches, then Saves, Settings, Help
     (app/fight.js calls mPauseHtml and mPauseClick).
   mSaves(part) is the Saves page: the slots (shSlots, app/shop.js), the backup code and cloud backup, the same three
   parts as Shop › Saves, in that order. Its Back button returns to Settings. */
const MENU={view:null,open:null};
const SUPPORT_URL="https://longlight.games/support.html";
function mPlaces(){let n=savSt?0:1;const c=clState();if(c.on&&c.code&&c.last>0&&!clErr)n++;
  if(S&&buNum(S.lastBackup)&&S.lastBackup>0&&Date.now()-S.lastBackup<30*864e5)n++;return n;}
/* the badge's words; ok when a copy is kept somewhere besides this phone. Not saving: savSt, app/state.js */
function mSafe(){const n=mPlaces();return savSt?{ok:false,txt:"Not saving"}:n>1?{ok:true,txt:`Safe in ${n} places`}:{ok:false,txt:"Only on this phone"};}
function mBadge(){const m=mSafe();return`<span class="mbadge ${m.ok?"ok":"worn"}">${m.txt}</span>`;}
function mCodeNote(){const t=S&&buNum(S.lastBackup)&&S.lastBackup>0?S.lastBackup:0;if(!t)return"Not made yet";
  const d=Math.floor((Date.now()-t)/864e5);return d<1?"Made today":d<2?"Made yesterday":`Made ${d} days ago`;}
function mPhoneNote(){if(savSt)return{other:"Saved in another tab since. Reload to carry on.",unread:"The saved game couldn't be read",fail:"This phone isn't saving right now"}[savSt];return"Saved as you play"+(S&&S.mode==="career"&&S.career?" · "+buWhat(S).replace(/, €.*$/,""):"");}
const mChev='<svg class="mchev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
function mSavesCard(){const c=clState();
  return`<div class="card msaves"><div class="mhd"><h3>Saves</h3>${mBadge()}</div>
<button type="button" class="mrow" data-msv="phone"><span><b>On this phone</b><small>${esc(mPhoneNote())}</small></span>${mChev}</button>
<button type="button" class="mrow" data-msv="code"><span><b>Backup code</b><small>${mCodeNote()}</small></span>${mChev}</button>
<button type="button" class="mrow" data-msv="cloud"><span><b>Cloud backup</b>${CL_ITCH?"<small>Restore only on itch.io</small>":`<small class="${c.on?"ok":"worn"}">${c.on?esc(clStatus()):"Off · keeps a free copy online"}</small>`}</span>${mChev}</button></div>`;}
/* one fold of Settings: a <details> whose summary says what is set */
function mFold(id,name,body){return`<details class="mfold" data-mf="${id}"${MENU.open===id?" open":""}><summary><span><b>${name}</b><small data-mfs="${id}">${mFoldSum(id)}</small></span>${mChev}</summary><div class="mfb">${body}</div></details>`;}
function mFoldSum(id){const s=ST(),on=v=>v===false?"off":"on";
  if(id==="sound")return s.sound===false?"Off":`On · voices ${on(s.voice)} · commentary ${on(s.comm)}`;
  if(id==="display")return`${({lite:"Lite",full:"Full",ultra:"Ultra"})[gfxTier()]||"Lite"} graphics · ${({dark:"dark",light:"light",auto:"follows phone"})[s.theme||"dark"]}`;
  if(id==="controls")return`${s.controls==="tactical"?"Tactical":s.stick==="seat"?"From the seat":"Point to go"} · ${s.leftHanded?"left":"right"} hand · assists ${on(s.assists)}`;
  if(id==="game")return`${S.mode==="career"?"Career":"Sandbox"}${s.dev?" · dev mode on":""}`;
  if(id==="help")return"Tutorial, install, Passport";
  return"";}
function mSums(){document.querySelectorAll("[data-mfs]").forEach(e=>{e.textContent=mFoldSum(e.dataset.mfs);});}
function mFoot(){return`<div class="mfoot">${ON_ITCH?"":`<a href="${SUPPORT_URL}" target="_blank" rel="noopener">Support Longlight</a>`}
<p class="hint llsup" data-supline="thanks">${supLineHtml(true)}</p>
<p class="hint">Scrapline ${VERSION} · © ${new Date().getFullYear()} Kelbo / Longlight Interactive</p></div>`;}
/* the sheet's Back button: shown on the Saves page, back to Settings */
function mBack(on,label){const b=$("sheetPrev");if(!b)return;b.hidden=!on;if(on)b.querySelector("span").textContent=label||"Settings";}
function mSaves(part){SH.ask=null;
  openSheet("Saves",`${shSlots()}
<div class="card" id="mCode"><h3>Backup code</h3><p>One code holds your whole game. Keep it in your notes and paste it into Restore on any phone.</p>
<div class="row"><button class="btn pri" data-bu="backup">Back up</button><button class="btn pri" data-bu="restore">Restore</button></div>
<div class="row"><button class="btn" data-bu="file">Save backup file</button><button class="btn" data-bu="load">Load backup file</button></div><p class="hint" data-bk-store hidden></p></div>
<div class="card" id="mCloud"><h3>Cloud backup</h3>${clHtml()}</div>`);
  MENU.view="saves";mBack(true,"Settings");buStoreLine();
  const el=part==="code"?$("mCode"):part==="cloud"?$("mCloud"):null;if(el)setTimeout(()=>el.scrollIntoView({block:"start"}),0);}
/* Sound and Voices, shared by Settings and the Paused card */
function mSetSound(on){ST().sound=on;if(!on)SCRAP_SOUND.stop();applyVoice();ftVoiceLoad();save();mSums();}
function mSetVoice(on){ST().voice=on;applyVoice();ftVoiceLoad();save();mSums();}
function mSeg2(k,label,on){return`<div class="mq"><span>${label}</span><div class="seg" role="group" aria-label="${label}"><button type="button" data-mq="${k}" data-v="1" class="${on?"on":""}" aria-pressed="${on}">On</button><button type="button" data-mq="${k}" data-v="0" class="${on?"":"on"}" aria-pressed="${!on}">Off</button></div></div>`;}
/* the fight's Paused card (app/fight.js ftEnter) */
function mPauseHtml(){const s=ST();
  return`<div class="fpause" id="fPause" hidden role="dialog" aria-labelledby="fPauseT"><p id="fPauseT">Paused</p><small class="fpctx readout" id="fPctx"></small>
<button type="button" class="btn pri fpres" data-fv="resume">Resume</button>
<button type="button" class="btn" data-fv="quit">${FT.bout&&FT.bout.ev?"Forfeit":"Stop the fight"}</button>
<div class="fpq">${mSeg2("snd","Sound",s.sound!==false)}${mSeg2("voc","Voices",s.voice!==false)}</div>
<div class="fpnav"><button type="button" class="mrow" data-fv="psaves"><span><b>Saves</b><small data-fpsv></small></span>${mChev}</button><button type="button" class="mrow" data-fv="pset"><span><b>Settings</b></span>${mChev}</button><button type="button" class="mrow" data-fv="phelp"><span><b>Help</b></span>${mChev}</button></div>
${typeof whyLink==="function"?whyLink("menu","fsup","Support Longlight"):FT_SUPPORT}</div>`;}
function mPauseFill(){const p=$("fPctx"),c=$("fClock");if(p)p.textContent=c?c.textContent+" left on the clock":"";
  const m=mSafe(),s=document.querySelector("[data-fpsv]");if(s){s.textContent=m.txt;s.className=m.ok?"ok":"worn";}}
function mPauseClick(a){if(a==="psaves")mSaves("phone");else if(a==="pset"){MENU.open=null;openSettings();}else if(a==="phelp"){MENU.open="help";openSettings();}}
document.addEventListener("click",e=>{
  const q=e.target.closest&&e.target.closest("[data-mq]");
  if(q){const on=q.dataset.v==="1";if(q.dataset.mq==="snd")mSetSound(on);else mSetVoice(on);
    q.parentNode.querySelectorAll("button").forEach(x=>{const y=x===q;x.classList.toggle("on",y);x.setAttribute("aria-pressed",y);});return;}
  const r=e.target.closest&&e.target.closest("#sheetBody [data-msv]");if(r){mSaves(r.dataset.msv);return;}
  const sl=e.target.closest&&e.target.closest("#sheetBody [data-shsave],#sheetBody [data-shload]");
  if(sl&&MENU.view==="saves"){const top=$("sheetBody").scrollTop;shClick(e);
    if(sheetOn()&&MENU.view==="saves"){const ul=$("sheetBody").querySelector(".card");if(ul)ul.outerHTML=shSlots();$("sheetBody").scrollTop=top;}}});
/* one fold open at a time */
document.addEventListener("toggle",e=>{const d=e.target;if(!d.classList||!d.classList.contains("mfold"))return;
  if(d.open){MENU.open=d.dataset.mf;document.querySelectorAll("details.mfold[open]").forEach(x=>{if(x!==d)x.open=false;});}
  else if(MENU.open===d.dataset.mf)MENU.open=null;},true);
$("sheetPrev").addEventListener("click",()=>openSettings());
