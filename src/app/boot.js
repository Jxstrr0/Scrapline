/* ===================== app/boot.js: tabs, Settings, intro, start-up =====================
   showTab(t) switches the five tabs (Build, Bench, Fight, Shop, Career) and remembers the last one in S.settings.tab.
   openSettings() fills the bottom sheet (laid out by app/menu.js since 0.1.72: the Saves card, then the folds Sound, Display, Controls, Game, Help and about): graphics tier, auto-adjust, theme, motion, effects (PR 9), controls (direct /
   tactical), hand, assists, sound, voices, commentary and captions (0.1.16), the tutorial again (PR 9), saves, Dev mode (0.1.30: +€1,000 and Unlock all), install, version.
   start() runs once the whole app script has loaded (scheduled through __ldGo at the bottom of this file): it loads
   the save, starts the 3D view, draws the tabs and lifts the loading splash. */
const TABS=["build","bench","fight","shop","career"];
const TAB_RENDER={};   // tab name -> render function; each tab file adds its own (app/build.js, bench.js, fight.js, shop.js, career.js)
let curTab="build";
const tabScroll={};
function showTab(t){
  if(!TABS.includes(t))t="build";
  tabScroll[curTab]=$("panel").scrollTop;curTab=t;ST().tab=t;
  document.documentElement.setAttribute("data-tab",t);
  document.querySelectorAll("#tabs button").forEach(b=>{const on=b.dataset.tab===t;b.classList.toggle("on",on);if(on)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});
  document.querySelectorAll(".tabpage").forEach(p=>p.classList.toggle("on",p.id==="tab-"+t));
  if(t!=="fight"&&typeof SCRAP_VOICE!=="undefined")SCRAP_VOICE.stop();   // the voices belong to the Fight tab
  if(TAB_RENDER[t])TAB_RENDER[t]();
  visBot();bViewSync();
  $("panel").scrollTop=tabScroll[t]||0;
  save();}
$("tabs").addEventListener("click",e=>{const b=e.target.closest("button[data-tab]");if(b)showTab(b.dataset.tab);});

/* a tab's own pages: a strip of text tabs under the title that stays at the top of the panel (0.1.43). opts: [[value, label html]] */
function subNav(id,attr,opts,cur,label){return `<div class="subnav" id="${id}" role="group" aria-label="${label} pages">${opts.map(([v,l])=>`<button type="button" data-${attr}="${v}" class="${v===cur?"on":""}" aria-pressed="${v===cur}">${l}</button>`).join("")}</div>`;}

/* ---- feel (0.1.45) ---- */
/* pageIn: a page that was just drawn fades up; the strip and a pinned bar stay still. Nothing moves with Motion reduced. */
function pageIn(el){if(!el||reduced())return;[].forEach.call(el.children,k=>{if(!k.classList.contains("subnav")&&!k.classList.contains("fitbar"))k.classList.add("pgin");});}
/* emptyHtml: an empty page says what goes here and gives the button that fills it. btns: [[label, "tab" or "tab/page", primary]] */
const EMPTY_ICON={cup:'<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4M8.5 20h7"/>',
  film:'<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M10 9.5v5l4.5-2.5z"/>',
  tag:'<path d="M4 12V5h7l9 9-7 7z"/><circle cx="8.5" cy="8.5" r="1.3"/>',
  tools:'<path d="M14.5 6.5a3.5 3.5 0 0 0 4.6 4.6L11 19.2a2 2 0 0 1-2.9-2.9l8.2-8.1"/><path d="M5 5l4 4"/>'};
function emptyHtml(icon,title,text,btns){return`<div class="card empty"><svg viewBox="0 0 24 24" aria-hidden="true">${EMPTY_ICON[icon]||EMPTY_ICON.tools}</svg><h3>${title}</h3><p>${text}</p>${btns&&btns.length?`<div class="row">${btns.map(([l,go,pri])=>`<button type="button" class="btn${pri?" pri":""}" data-go="${go}">${l}</button>`).join("")}</div>`:""}</div>`;}
/* data-go="career/season": open a tab on one of its pages */
function goTo(dest){const[t,s]=String(dest).split("/");
  if(s){if(t==="career")CR.sub=s;else if(t==="shop")SH.sub=s;else if(t==="fight"){FT.sub=s;FT.open=null;}}
  closeSheet();   // a link inside a sheet (the first event's "Try the Bench first") goes to the page, not behind the sheet
  if(t==="settings"){openSettings();return;}
  showTab(t);$("panel").scrollTop=0;pageIn(document.querySelector("#tab-"+t+">div"));}
document.addEventListener("click",e=>{const x=e.target.closest("[data-go]");if(x&&!x.closest("#intro"))goTo(x.dataset.go);});   // the start screen's own Continue and Daily challenge are not tabs (its listener, below)
/* countTo: a number in the header counts to its new value in half a second, with the change floating under it for a moment */
function countTo(el,to,fmt,anim){const from=el._v;el._v=to;cancelAnimationFrame(el._raf||0);
  if(!anim||from==null||from===to||reduced()||document.hidden){el.textContent=fmt(to);return;}
  const t0=performance.now(),D=520;(function step(now){const k=Math.min(1,(now-t0)/D),e=1-Math.pow(1-k,3);el.textContent=fmt(Math.round(from+(to-from)*e));if(k<1)el._raf=requestAnimationFrame(step);})(t0);}
function hudDelta(d){const el=$("cashDelta");if(!el||!d)return;el.textContent=(d>0?"+":"")+fmt$(d);el.className="delta "+(d>0?"up":"dn");void el.offsetWidth;el.classList.add("on");clearTimeout(hudDelta.t);hudDelta.t=setTimeout(()=>el.classList.remove("on"),1500);}

/* ---- Settings ---- */
function segHtml(id,attr,opts,cur){return `<div class="seg" id="${id}" role="group">${opts.map(([v,l,s])=>`<button type="button" data-${attr}="${v}" class="${String(v)===String(cur)?"on":""}" aria-pressed="${String(v)===String(cur)}">${l}${s?`<small>${s}</small>`:""}</button>`).join("")}</div>`;}
function openSettings(){
  const ap=PWA.canInstall(),tip=PWA.iosTip();
  openSheet("Settings",`${mSavesCard()}<div class="card mfolds">
${mFold("sound","Sound",`<div class="field"><span class="lbl">Sound</span>${segHtml("sndSeg","snd",[["1","On"],["0","Off"]],ST().sound===false?"0":"1")}</div>
<div class="field"><span class="lbl">Voices</span>${segHtml("vocSeg","voc",[["1","On","announcer and commentator"],["0","Off"]],ST().voice===false?"0":"1")}</div>
<div class="field"><span class="lbl">Commentary</span>${segHtml("comSeg","com",[["1","On","Jess Moser on the radio"],["0","Off","announcer only"]],ST().comm===false?"0":"1")}</div>
<div class="field"><span class="lbl">Captions</span>${segHtml("capSeg","capt",[["muted","When muted","sound or voices off"],["off","Off"]],ST().captions==="off"?"off":"muted")}
<p class="hint">The calls as text at the bottom of a fight, when you can't hear them.</p></div>`)}
${mFold("display","Display",`<div class="field"><span class="lbl">Graphics</span>${segHtml("gfxSeg","gfx",[["lite","Lite","phones"],["full","Full","shadows"],["ultra","Ultra","bloom"]],gfxTier())}
<p class="hint">Lite is the phone default and always looks finished. Full and Ultra add shadows, metal reflections and glow on sparks.</p></div>
<div class="field"><span class="lbl">Auto-adjust graphics</span>${segHtml("gfxAutoSeg","gauto",[["1","On","lowers it if it stutters"],["0","Off"]],ST().gfxAuto===false?"0":"1")}</div>
<div class="field"><span class="lbl">Theme</span>${segHtml("themeSeg","theme",[["dark","Dark","night shift"],["light","Light","daylight"],["auto","Auto","follow phone"]],ST().theme||"dark")}</div>
<div class="field"><span class="lbl">Motion</span>${segHtml("reduceSeg","reduce",[["auto","Auto","follow phone"],["1","Reduced"],["0","Full"]],ST().reduce==null?"auto":ST().reduce?"1":"0")}</div>
<div class="field"><span class="lbl">Effects</span>${segHtml("fxSeg","fxl",[["full","Full","sparks, smoke, flying parts"],["reduced","Reduced","a few sparks"]],fxLow()?"reduced":"full")}
<p class="hint">Reduced keeps the fight readable with less going on: a few sparks, light smoke, no parts flying off, small steady hit rings in the 2D view. Motion covers camera shake and movement in the menus.</p></div>`)}
${mFold("controls","Controls",`<div class="field"><span class="lbl">Controls</span>${segHtml("ctlSeg","ctl",[["direct","Direct","stick and button"],["tactical","Tactical","tap where to go"]],ST().controls==="tactical"?"tactical":"direct")}
<p class="hint">Direct: a stick under your left thumb, the weapon under your right. Tactical: tap the floor to drive there, tap the opponent to attack, tap your bot to back off. Keyboard (W A S D, space, R) and gamepads work with either.</p></div>
<div class="field"><span class="lbl">Stick</span>${segHtml("stkSeg","stk",[["point","Point to go","push where to drive"],["seat","From the seat","up drives forward"]],ST().stick==="seat"?"seat":"point")}
<p class="hint">Point to go: push the stick the way you want the bot to go on the screen, and it turns and drives there. From the seat: up drives toward the bot's front and left and right turn it, like a real radio. Direct controls only.</p></div>
<div class="field"><span class="lbl">Hand</span>${segHtml("handSeg","hand",[["0","Right-handed","weapon on the right"],["1","Left-handed","weapon on the left"]],ST().leftHanded?"1":"0")}</div>
<div class="field"><span class="lbl">Driving assists</span>${segHtml("asSeg","assist",[["1","On",crLevel()],["0","Off"]],ST().assists===false?"0":"1")}
<p class="hint">Holds your heading when you aren't steering, softens the steering at speed, and spins a disc up only when they're near.</p></div>`)}
${mFold("game","Game",`<div class="field"><span class="lbl">Mode</span>${segHtml("modeSeg","mode",[["career","Career",S.career&&!S.career.over?"week "+S.career.week:"twenty seasons"],["sandbox","Sandbox","every part, free"]],S.mode==="career"?"career":"sandbox")}
<p class="hint">Each mode keeps its own garage. Saved designs are shared, so a build proven in the Sandbox loads in the career.</p></div>
<div class="field"><span class="lbl">Dev mode</span>${segHtml("devSeg","dev",[["0","Off"],["1","On","testing buttons"]],ST().dev?"1":"0")}
<div id="devBox"${ST().dev?"":" hidden"}><div class="row"><button class="btn" id="devCash">+${fmt$(DEV_CASH)}</button><button class="btn" id="devAll">Unlock all</button><button class="btn" id="devOpen">Win the Open</button></div>
<p class="hint">For testing a career. +${fmt$(DEV_CASH)} goes straight into the tin; Unlock all gives every tool, every R&amp;D project and the team HQ (its rent is ${fmt$(WORKSHOP_STAGES[WORKSHOP_STAGES.length-1].rent)} a week). Your act stays where it is, and custom work still needs a fabricator. Win the Open puts you in the Legacy act as last season's champion (tap again for another title in a row).</p></div></div>`)}
${mFold("help","Help and about",`<div class="field"><span class="lbl">Tutorial</span><div class="row"><button class="btn" id="tutAgain"${TUT_ON?" disabled":""}>Run the tutorial</button></div><p class="hint">A coached first fight on a loaner bot. Your workshop is put back as it was at the end.</p></div>
${ap||tip?`<div class="field"><span class="lbl">App</span>${ap?`<div class="row"><button class="btn" id="pwaInstall">Install app</button></div><p class="hint">Adds Scrapline to your home screen. It works offline once installed.</p>`:`<p class="hint" style="margin-top:0">On iPhone or iPad: tap Share, then <b>Add to Home Screen</b>. It works offline once installed.</p>`}</div>`:""}
${ON_ITCH?"":`<div class="field" id="anBlock"><span class="lbl">Play counts</span>${segHtml("anSeg","an",[["1","On","anonymous, no cookies"],["0","Off"]],anPref()==="off"?"0":"1")}
<p class="hint">Counts which parts of the game get played, and whether fights ran smooth, okay or slow, so the next update fixes the right thing. No cookies, nothing that says who you are, and never your save, your codes or anything you type. <a href="https://longlight.games/privacy.html" target="_blank" rel="noopener">Privacy</a></p></div>`}
${ppSupported()?`<div class="field"><span class="lbl">Longlight Passport</span><div class="row"><button class="btn" id="ppAdd" style="border-color:#D97757">Add to Longlight Passport</button></div><p class="hint">Puts your best numbers (events won, Open titles, school golds) on the Longlight Passport with the studio's other games. Opens longlight.games in a new tab.</p></div>`:""}`)}</div>
${mFoot()}`);
  MENU.view="settings";
  const pick=(id,attr,fn)=>$(id).addEventListener("click",e=>{const b=e.target.closest(`[data-${attr}]`);if(!b)return;
    fn(b.dataset[attr]);$(id).querySelectorAll("button").forEach(x=>{const on=x===b;x.classList.toggle("on",on);x.setAttribute("aria-pressed",on);});save();mSums();});
  $("modeSeg").addEventListener("click",e=>{const b=e.target.closest("[data-mode]");if(!b)return;if(setMode(b.dataset.mode))closeSheet();});
  pick("gfxSeg","gfx",v=>{ST().gfx=v;perfManual();applyGfx();});
  pick("gfxAutoSeg","gauto",v=>{ST().gfxAuto=v==="1";PERF.dropped=PERF.manual=false;perfReset(true);});
  pick("themeSeg","theme",v=>{ST().theme=v;applyTheme();});
  pick("reduceSeg","reduce",v=>{ST().reduce=v==="auto"?null:v==="1";applyReduce();});
  pick("fxSeg","fxl",v=>{ST().effects=v==="reduced"?"reduced":"full";applyReduce();});
  pick("ctlSeg","ctl",v=>{ST().controls=v;});
  pick("stkSeg","stk",v=>{ST().stick=v==="seat"?"seat":"point";});
  pick("handSeg","hand",v=>{ST().leftHanded=v==="1";});
  pick("asSeg","assist",v=>{ST().assists=v==="1";});
  pick("sndSeg","snd",v=>{ST().sound=v==="1";if(v!=="1")SCRAP_SOUND.stop();applyVoice();ftVoiceLoad();});
  pick("vocSeg","voc",v=>{ST().voice=v==="1";applyVoice();ftVoiceLoad();});
  pick("comSeg","com",v=>{ST().comm=v==="1";applyVoice();});
  pick("capSeg","capt",v=>{ST().captions=v==="off"?"off":"muted";applyVoice();});
  pick("devSeg","dev",v=>{ST().dev=v==="1";$("devBox").hidden=!ST().dev;});
  if($("anSeg"))pick("anSeg","an",v=>anSet(v==="1"));   // Play counts (app/analytics.js): not a setting in the save, this phone's own choice
  $("devCash").addEventListener("click",devCash);$("devAll").addEventListener("click",devUnlockAll);$("devOpen").addEventListener("click",devOpen);
  buStoreLine();
  $("tutAgain").addEventListener("click",()=>{closeSheet();tutStart();});
  if($("pwaInstall"))$("pwaInstall").addEventListener("click",()=>{PWA.install();closeSheet();});
  if($("ppAdd"))$("ppAdd").addEventListener("click",ppOpen);   // app/passport.js
}
/* Dev mode (Kelbo, 0.1.30): a switch in Settings (ST().dev, kept on this phone) that shows two testing buttons for a career.
   Unlock all owns every tool and R&D project and moves into the last workshop stage; the act stays (Kelbo's pick), and a
   fabricator is a hire, not an unlock */
const DEV_CASH=1000;
function devCareer(){if(TUT_ON){toast("Not during the tutorial");return null;}const c=S.mode==="career"?S.career:null;
  if(!c||c.over){toast(S.mode!=="career"?"Switch to Career mode first (Mode, above)":"Start a career first (Career tab)");return null;}return c;}
function devRedraw(){save();hud();if(["build","shop","career"].includes(curTab)&&TAB_RENDER[curTab])TAB_RENDER[curTab]();}   // not the Fight tab: a bout may be on
function devCash(){const c=devCareer();if(!c)return;c.money+=DEV_CASH;crLedger(DEV_CASH,"Dev mode");devRedraw();toast(`+${fmt$(DEV_CASH)} · ${fmt$(c.money)}`);}
function devUnlockAll(){const c=devCareer();if(!c)return;for(const t of TOOL_IDS)S.unlocks.tools[t]=true;for(const r of RND_IDS)S.unlocks.rnd[r]=true;
  const r=tmC().rnd;r.cur=null;c.stage=WORKSHOP_STAGES[WORKSHOP_STAGES.length-1].id;devRedraw();toast("Every tool, every R&D project and the team HQ");}
/* Win the Open (0.1.39): into the Legacy act as last season's champion, to test life after the Open without playing to it.
   Each tap adds the year before the earliest title, so the run (and the legend level) grows by one. */
function devOpen(){const c=devCareer();if(!c)return;if(c.day){toast("Finish the event first");return;}const T=crTitle(c);let y=c.year-1;while(c.events[y+":"+LEGACY.final])y--;
  if(T.run>=LEGACY.maxLevel+1){toast("That's every legend level");return;}
  c.events[y+":"+LEGACY.final]={place:1,prize:0,rep:0,dev:true};c.act=3;devRedraw();const N=crTitle(c);toast(`Legacy act · ${N.run} Open${N.run>1?"s":""} in a row · legend level ${N.level}`);}
$("setOpen").addEventListener("click",openSettings);
$("sheetClose").addEventListener("click",closeSheet);
$("scrim").addEventListener("click",closeSheet);
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&sheetOn()){closeSheet();e.preventDefault();}});

/* ---- the start screen (every launch since 0.1.73.0, Kelbo; the first visit picks Career or Sandbox) ---- */
/* One start screen layout in every Longlight game, each keeping its own look: one big button (Continue with where you are, or
   Career on a first visit), this game's extras (Sandbox, or the other mode and the Daily challenge), then Saves · Settings · Help,
   in that order, and the studio foot. Saves has a dot for how safe the game is: the Settings Saves card's count (mPlaces). */
const introOn=()=>document.documentElement.classList.contains("home");
function introWhere(){const c=S.mode==="career"&&S.career;
  return c?`Career · ${c.year||WORLD.startYear} week ${c.week||1} · ${fmt$(c.money||0)}`:S.mode==="career"?"Career · no season started yet":"Sandbox · every part, free to fit";}
function introPaint(){const seen=!!ST().seen,box=$("intro");
  box.classList.toggle("seen",seen);
  const btn=(attrs,b,sm)=>`<button type="button" ${attrs}><b>${b}</b><small>${sm}</small></button>`;
  if(!seen){
    $("introMain").innerHTML=btn('data-mode="career"',"Career","€2,500, hand tools and a rented corner of a machine shop. Twenty seasons to the Scrapline Open.");
    $("introMore").innerHTML=btn('data-mode="sandbox"',"Sandbox","Every part, class, arena and opponent. Free to fit, no calendar. Break things on purpose.");
  }else{
    const other=S.mode==="career"?"sandbox":"career";
    $("introMain").innerHTML=btn('data-go="continue" class="hcont"',"Continue",esc(introWhere()));
    $("introMore").innerHTML=btn(`data-mode="${other}"`,other==="career"?"Career":"Sandbox",other!=="career"?"Switch to the sandbox garage":S.career?"Switch to your career garage":"Its own garage. Twenty seasons to the Scrapline Open.")
      +btn('data-go="daily"',"Daily challenge","One fight, the same for everyone today");
  }
  $("introHint").hidden=seen;
  const m=mSafe(),dot=$("introSaves").querySelector(".hdot"),any=seen;
  dot.hidden=!any;dot.classList.toggle("ok",m.ok);
  $("introSaves").setAttribute("aria-label",any?"Saves, "+m.txt.charAt(0).toLowerCase()+m.txt.slice(1):"Saves");}
function introClose(){document.documentElement.classList.remove("home");$("intro").hidden=true;}
$("intro").addEventListener("click",e=>{
  const h=e.target.closest("[data-h]");
  if(h){const a=h.dataset.h;if(a==="saves")mSaves("phone");else if(a==="set"){MENU.open=null;openSettings();}else{MENU.open="help";openSettings();}return;}
  const g=e.target.closest("[data-go]");
  if(g){introClose();anTrack("game_started",{how:g.dataset.go==="daily"?"daily":"continue",first:false});if(g.dataset.go==="daily"){FT.sub="daily";FT.open=null;showTab("fight");}else showTab(ST().tab||"build");
    $("tabs").querySelector("button.on").focus({preventScroll:true});return;}
  const b=e.target.closest("[data-mode]");if(!b)return;
  const first=!ST().seen;
  if(!first&&!setMode(b.dataset.mode))return;   // a career fight day in progress can block the switch (it says why)
  ST().seen=true;introClose();anTrack("game_started",{how:b.dataset.mode==="career"?"career":"sandbox",first});   // app/analytics.js
  if(first)setMode(b.dataset.mode,true);
  /* a first visit's Career starts the career in that one tap (0.1.76.6, Kelbo: "Make it one tap"); later, the Career tab's
     Start a career card still asks first. crStart: app/career.js */
  if(b.dataset.mode==="career"&&!S.career){if(first)crStart();showTab("career");}bViewSync();save();
  $("tabs").querySelector("button.on").focus({preventScroll:true});if(first)setTimeout(tutOffer,250);});   // tutOffer: app/help.js

/* ---- start-up ---- */
function start(){
  loadSaved();
  applyAll();   // sets the tier before the 3D view builds, so it builds once
  try{SCRAP_VIS.init($("gl"));}catch(e){$("tag").textContent="3D view unavailable on this device";}
  $("verLbl").textContent="v"+VERSION;
  supPaint();supCheck();   // Longlight Supporter perks (app/supporter.js): this phone's answer now, a fresh one when the service replies
  $("intro").hidden=false;document.documentElement.classList.add("home");introPaint();   // the start screen, every launch
  showTab(ST().tab||"build");
  buStoreLine();
  __ldDone();
  anTrack("game_ready",{load_s:Math.round(performance.now()/100)/10});}   // the start screen is up (app/analytics.js)
__ldGo(start);
