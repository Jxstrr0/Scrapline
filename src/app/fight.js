/* ===================== app/fight.js: the Fight tab (sparring) =====================
   Sparring: your fitted bot in the class you're building against any opponent in that class (a named one from
   SIM.OPPONENTS with its own driver, or a test build), in any arena (the class's own first), one on one or a four-bot
   rumble, or a best of three with a pit window between rounds (app/pit.js: you fix your bot under a 60 s clock with the
   kit you picked; their crew fixes theirs; damage carries from round to round). You drive it yourself (app/controls.js)
   or hand it to SCRAP_SIM's AI in a style you pick and watch. No stakes and nothing saved: free practice, before the
   career and during it (Kelbo, PR 7). A career event's bouts (app/career.js) run here too: ftEvent starts one with the
   day's damage, the bell hands the result straight to the career, and the pit window after it carries to the next fight. After the bell: the post-mortem (app/report.js) and Replay, which re-runs the sim
   from the log (seed, builds, your recorded inputs) in the same arena view; the scrub bar jumps by re-running the sim
   from the start to that moment (a round is a few thousand steps, a blink), so it works on every tier.
   Fight mode: the 3D view grows to fill the screen (#app.fighting hides the panel and the tab bar) and an overlay (#fov)
   carries the clock, a strip per bot (damage silhouette, weapon speed, battery, heat), the controls, Pause and a 2D
   toggle (app/debugview.js's top-down view, also the fallback where WebGL isn't there). At the bell a banner offers a
   rematch or the results: who won and how, the judges' table, every bot's state, and the fight log in words.
   Feedback: the sim's fx events go to SCRAP_VIS (sparks, shake, a part flying off when one is destroyed), SCRAP_SOUND
   (clangs and motor whine, if Settings → Sound is on) and buzz() (scaled by the hit, only for hits on or by you).
   The frame loop steps the sim at its fixed 60 Hz with an accumulator clamped to 5 steps a frame, so a stall never
   fast-forwards the round, and pauses when the page is hidden (visibilitychange). The 2D view draws at 30 fps on Lite. */
/* A quiet link to the studio's tip page, under the buttons on the Paused card and the end-of-round card (Kelbo, 8 December:
   a Support Longlight button on every game's end or pause screen). It opens in a new tab, so the fight stays as it was. */
const FT_SUPPORT='<a class="fsup" href="https://longlight.games/support.html" target="_blank" rel="noopener" data-why="" data-plain="Support Longlight">Support Longlight</a>';   // data-why turns it into a why-support line (app/supporter.js)
const FT={F:null,opp:"",arena:"auto",style:"you",mode:"duel",kit:"basic",rounds:[],rv:0,bout:null,rp:null,speed:1,paused:false,raf:0,last:0,lastDraw:0,acc:0,flashes:[],logN:0,hudT:0,fights:0,
  you:false,on:false,view2d:false,partN:0,buzzT:0,
  sub:"spar",open:null,   // the Fight tab's page (spar / daily / school / reel / codes) and its open row (a picker, or "sc:<drill>")
  ext:null};   // ext: the shown fight isn't a spar of your fitted bot: {kind:"daily", day, bring, res} or {kind:"code", ver} (app/daily.js), {kind:"bench"} or {kind:"school", id, demo, res} (app/school.js)
const ftArena=cls=>FT.arena==="auto"?SIM.CLASSES[cls].arenaId:FT.arena;
const ftAuto=(cfg,cls)=>SIM.autoStyle(SIM.evalBuild(cfg),ftArena(cls));
const ftGL=()=>!!(window.SCRAP_VIS&&SCRAP_VIS._state&&SCRAP_VIS._state.r);
/* the opponent picked: a named one in this class, else a test build */
/* 0.1.57: until one is picked, a spar is against the class's first named spinner (a club bot at club skill that trades
   hits), not the wedge at 0.7, which pinned a starter bot for most of the round */
function ftOppDef(cls){const o=SIM.OPPONENTS.find(o=>o.cls===cls&&SIM.part("weapon",SIM.opponentCfg(o).weapon).type==="spinner");return o?o.id:"hsp";}
function ftOpp(cls,id){id=id||FT.opp||ftOppDef(cls);const op=SIM.OPPONENTS.find(o=>o.id===id&&o.cls===cls);
  if(op)return{id,name:op.name,cfg:SIM.opponentCfg(op),driver:Object.assign({},op.driver),op,livery:lvOpp("op:"+id)};
  const t=SIM.TEST_BUILDS.find(x=>x.id===id)||SIM.TEST_BUILDS[0],cfg=Object.assign({},t.cfg,{cls});
  return{id:t.id,name:lvOppName("tb:"+t.id,t.name),cfg,driver:{style:"auto",skill:0.9},livery:lvOpp("tb:"+t.id)};}   // a test build fights as a club regular (0.1.24; 0.9 from 0.1.68, as hard as the old AI at 0.7)
/* a rumble's other two bots: picked from the class's named opponents and the test builds by the seed */
function ftRumble(cls,seed,skip){const pool=SIM.OPPONENTS.filter(o=>o.cls===cls).map(o=>o.id).concat(SIM.TEST_BUILDS.filter(t=>t.id!=="sloppy").map(t=>t.id)).filter(id=>id!==skip),out=[];
  let k=seed>>>3;while(out.length<2&&pool.length){const id=pool.splice(k%pool.length,1)[0];out.push(ftOpp(cls,id));k=(k*2654435761>>>7)+1;}return out;}

/* a spar's rules for newFight: in a career the season's spinner energy cap, for every bot in it, as at an event; none in the
   Sandbox (0.1.82.3, Kelbo). They go into the fight's log, so its replay and its code keep the cap it was fought under */
const ftSparRules=cls=>{const capJ=crCapJ(cls);return capJ?{capJ}:undefined;};
function ftStart(){const bot=bBot(),cls=bCls();if(!bot.cfg)return;
  const opp=ftOpp(cls),you=FT.style==="you";
  const seed=((Date.now()&0x7fffffff)^(++FT.fights*0x9E3779B1))>>>0;   // the app picks the seed; the sim is deterministic from it
  const bots=[{cfg:bot.cfg,name:lvBotName(cls),livery:lvMine(),driver:you?null:{style:FT.style,skill:0.9}},{cfg:opp.cfg,name:opp.name,livery:opp.livery,driver:opp.driver}];
  if(FT.mode==="rumble")for(const o of ftRumble(cls,seed,opp.id))bots.push({cfg:o.cfg,name:o.name,livery:o.livery,driver:o.driver});
  lvField(bots);
  FT.you=you;FT.sig=bnSig(bot.cfg);FT.oppKey=metOppId(opp);FT.rounds=[];FT.rv=0;FT.rp=null;FT.ext=null;
  const kit=()=>Object.assign({},PIT_KITS[FT.kit].allow);
  const rules=ftSparRules(cls);
  FT.bout=FT.mode==="bo3"?{seed,rules,bots,kit:FT.kit,wins:{0:0,1:0},n:0,dmg:[{},{}],flags:[{},{}],left:[kit(),kit()],pits:[],over:false}:null;
  ftGo(SIM.newFight({seed,fx:true,arena:ftArena(cls),rules,bots}));}
/* a fight (a round, or a replay) into fight mode */
function ftGo(F){FT.F=F;FT.flashes=[];FT.logN=0;FT.acc=0;FT.paused=false;FT.last=performance.now();FT.partN=0;FT.flung={};FT.spin={};FT.whl={};FT.crowdT=0;ftFrame.done=null;flReset();
  ftEnter();ftVoiceBegin(F);ftLoop();}
/* ---- who you have met (UI round two, release D, 0.1.61): S.met, inside scr-save (SAVE_V 20) ----
   {<key>: {w, l, n, last: {won, why, you, them}}}. The key is the mode ("c" career, "s" sandbox), the class and the bot
   ("op:" a named opponent, "tb:" a club regular, "rv:" a rival), so the two garages keep apart the way S.reel's lists do.
   won is true, false or null (a draw); why is the fight's reason ("forfeit" for a stopped career bout); you and them are
   the judges' totals when it went to them; n counts up, so the oldest entry goes once there are more than MET_MAX.
   Written by ftRecord for a one-on-one spar (not a rumble, a replay, a daily, a drill or a bench run) and by crRecord for
   a career bout. The matchup card (ftMatchHtml) shows an opponent's numbers only once there is an entry. */
const MET_MAX=60;
function metAll(){if(!buObjS(S.met))S.met={};return S.met;}
const metKey=(cls,id)=>(S.mode==="career"?"c":"s")+":"+cls+":"+id;
const metOppId=o=>(o.op?"op:":"tb:")+o.id;
function metGet(cls,id){const m=metAll()[metKey(cls,id)];return buObjS(m)&&buObjS(m.last)?m:null;}
function metMeet(cls,id,F,won,why){const M=metAll(),k=metKey(cls,id),m=buObjS(M[k])?M[k]:(M[k]={w:0,l:0});
  let top=0;for(const x in M)top=Math.max(top,buObjS(M[x])?+M[x].n||0:0);
  m.w=(m.w|0)+(won===true?1:0);m.l=(m.l|0)+(won===false?1:0);m.n=top+1;
  const last={won,why:why||F.reason};
  if(F.judge&&F.judge.scores&&!why){const sc=F.judge.scores,me=String(F.bots[0].team),ot=Object.keys(sc).find(t=>t!==me);
    if(sc[me]&&ot!=null){last.you=Math.round(sc[me].total*10)/10;last.them=Math.round(sc[ot].total*10)/10;}}
  m.last=last;
  const ks=Object.keys(M);if(ks.length>MET_MAX)ks.sort((a,b)=>((buObjS(M[a])?+M[a].n:0)||0)-((buObjS(M[b])?+M[b].n:0)||0)).slice(0,ks.length-MET_MAX).forEach(x=>{delete M[x];});}
function metCareerReset(){const M=metAll();for(const k in M)if(k.slice(0,2)==="c:")delete M[k];}
/* a finished round goes into the list the results show; in a best of three it scores and carries its damage */
function ftRecord(F){if(F.recorded||FT.rp)return;F.recorded=true;FT.rounds.push({F,log:null});FT.rv=FT.rounds.length-1;if(FT.ext&&FT.ext.kind==="daily")dlRecord(F);if(FT.ext&&FT.ext.kind==="school")scRecord(F);
  if(!FT.ext&&!(FT.bout&&FT.bout.ev)&&S.mode!=="career"){rlConsider(F,{});save();}
  if(!FT.ext&&!FT.watch&&!(FT.bout&&FT.bout.ev)&&FT.oppKey&&F.over&&F.reason!=="stopped"&&F.bots.filter(o=>!o.mini).length===2){metMeet(F.cls,FT.oppKey,F,F.winner==null?null:F.winner===F.bots[0].team);save();}   // a one-on-one spar goes on the record (0.1.61)
  const B=FT.bout;if(!B)return;if(B.ev)F.ev=true;
  F.bots.forEach((o,i)=>{if(o.mini)return;B.dmg[i]=SIM.damageTaken(o.b,o.st);B.flags[i]={bent:!!o.flags.bent,smoke:!!o.flags.smoke,cell:!!o.flags.cell,esc:o.flags.esc||null};});   // a stopped round's damage counts too (an event takes it home)
  if(F.reason==="stopped"){B.over=true;B.stopped=true;ftEvDone(B,F);return;}
  B.n++;if(F.winner!=null)B.wins[F.winner]=(B.wins[F.winner]||0)+1;
  const need=B.need||2,max=B.max||3;if(Object.keys(B.wins).some(t=>B.wins[t]>=need)||B.n>=max)B.over=true;
  ftEvDone(B,F);}
/* a career event's bout is over (or stopped): the career records it at once and hands back the bell's banner */
function ftEvDone(B,F){if(B.over&&B.ev&&!B.reported){B.reported=true;ftFrontBack(B);B.banner=B.ev.onDone(B,F);}}
/* a front swapped in the pit (0.1.32) was the bout's own spare: the fitted front goes home with the damage it had */
function ftFrontBack(B){const f=B.front0;if(!f||B.bots[0].cfg.front===f.id)return;if(f.dmg==null)delete B.dmg[0].front;else B.dmg[0].front=f.dmg;}
function ftBoutWinner(B){const a=B.wins[0]||0,b=B.wins[1]||0;return a>b?0:b>a?1:null;}
/* the pit between rounds: you fix yours (PIT.open), their crew fixes theirs (pitAuto), then the next round */
function ftPit(){const B=FT.bout,F=FT.F;if(!B||B.over)return;const e=$("fEnd");if(e)e.hidden=true;
  const theirs=pitAuto(F.bots[1].b,B.dmg[1],B.flags[1],B.left[1]);
  if(!PIT_KITS[B.kit]){B.pits.push({mine:[],lost:null,theirs});ftNextRound();return;}   // an event entered with no kit: nothing to work with
  const fronts=pitFronts(B.bots[0].cfg),onFront=id=>{if(!B.front0)B.front0={id:B.bots[0].cfg.front||"none",dmg:B.dmg[0].front};   // 0.1.32: a front swap, for the rest of the bout
    B.bots=B.bots.slice();B.bots[0]=Object.assign({},B.bots[0],{cfg:Object.assign({},B.bots[0].cfg,{front:id})});
    if(B.front0.id===id&&B.front0.dmg!=null)B.dmg[0].front=B.front0.dmg;else delete B.dmg[0].front;};
  /* 0.1.33: a dial turned for the rest of the bout (the fitted bot keeps its own) */
  const onTune=(k,v)=>{B.bots=B.bots.slice();const c=B.bots[0].cfg;B.bots[0]=Object.assign({},B.bots[0],{cfg:Object.assign({},c,{tune:Object.assign({},SIM.normTune(c.tune),{[k]:v})})});};
  PIT.open({host:$("fov"),b:F.bots[0].b,dmg:B.dmg[0],flags:B.flags[0],kit:B.kit,left:B.left[0],fronts,onFront,tunes:pitTunes(B.bots[0].cfg),onTune,cfg:()=>B.bots[0].cfg,title:`Pit window · round ${B.n+1} next`,
    onDone:r=>{B.pits.push({mine:r.done,lost:r.lost,theirs});ftNextRound();}});}
function ftNextRound(){const B=FT.bout;const seed=B.ev?B.ev.seedN(B.n):(B.seed+Math.imul(B.n,0x9E3779B1))>>>0;
  const bots=B.bots.map((b,i)=>Object.assign({},b,{damage:clone(B.dmg[i]),flags:Object.assign({},B.flags[i])}));
  ftGo(SIM.newFight({seed,fx:true,arena:B.ev?B.ev.arena:ftArena(FT.F.cls),rules:B.ev?B.ev.rules:B.rules,bots}));
  const t=B.pits[B.pits.length-1].theirs;toast(`${FT.F.bots[1].name}'s crew: ${t.length?t.map(x=>PIT_NAMES[x.kind].toLowerCase()).join(", "):"nothing to fix"}`);}
/* ---- career events (app/career.js) ----
   ftEvent(o): one of your bouts at an event, driven by you. o: {bots (newFight specs, with the day's damage), seed,
   seedN(n) (round n's seed), arena, rules (the season's, app/team.js crFightRules), bo (1 or 3), teams, kit, left (each bot's kit counts, shared with the day), label,
   title, onDone(B, F) (records it; returns the bell's banner {t, s, cls, pit}), pit() (the pit window after the bout
   when you have another fight: {dmg, flags, kit, left, title}, or null)}. */
function ftEvent(o){const cls=o.bots[0].cfg.cls,bot=bBot(cls);FT.you=true;FT.sig=bnSig(bot.cfg);FT.rounds=[];FT.rv=0;FT.rp=null;
  FT.bout={seed:o.seed,bots:o.bots,kit:o.kit,wins:{},n:0,dmg:o.bots.map(b=>clone(b.damage||{})),flags:o.bots.map(b=>Object.assign({},b.flags||{})),left:o.left,pits:[],over:false,need:Math.ceil(o.bo/2),max:o.bo,ev:o};
  ftGo(SIM.newFight({seed:o.seed,fx:true,arena:o.arena,rules:o.rules,bots:o.bots}));}
/* a quick-simmed bout's fights, to look at on the Fight tab (results, post-mortem, replay) */
function ftShowSim(Fs,res,day,nx){FT.rounds=Fs.map(F=>{F.recorded=true;F.ev=true;return{F,log:null};});FT.rv=Fs.length-1;FT.rp=null;FT.sig=bnSig(bBot(day.cls).cfg);
  FT.bout=nx.bo>1?{wins:res.wins,n:Fs.length,over:true,pits:[],stopped:false}:null;}
/* ---- watching a simmed bout (0.1.29): the career sims and records the match first, so a reload can't change it; then
   each round plays back from its log like a live fight (the announcer's intro, live calls, no scrub bar), with the
   score at each bell and the career's banner at the last. FT.watch: {k (the round playing), banner, voice} ---- */
function ftWatch(banner,voice){if(FT.on||!FT.rounds.length){toastHold(false);return;}FT.watch={k:-1,banner,voice};ftWatchNext();}
function ftWatchNext(){const W=FT.watch;if(!W)return;const e=$("fEnd");if(e)e.hidden=true;
  const R=FT.rounds[++W.k];if(!R||!ftReplayOk(R.F)){FT.watch=null;toastHold(false);if(FT.on)ftExit();else ftRender();toast("That fight can't be played back: see the results");return;}
  if(W.k)W.voice=Object.assign({},W.voice,{first:false});
  const F=ftRpFight(R.log,0);FT.rp={i:W.k,log:R.log,steps:R.log.steps,speed:FT.rp?FT.rp.speed:1,slow:ftSlowPlan(R.log,F.M.mass),watch:true};FT.you=false;ftGo(F);}
/* your rounds and theirs so far in the watched bout */
function ftWatchScore(){const k=FT.watch?FT.watch.k:FT.rounds.length-1,me=FT.rounds[0].F.bots[0].team;let a=0,b=0;
  for(let j=0;j<=k&&j<FT.rounds.length;j++){const w=FT.rounds[j].F.winner;if(w==null)continue;if(w===me)a++;else b++;}return{me:a,them:b};}
function ftEvPit(){const B=FT.bout,sp=B&&B.ev&&B.ev.pit(),F=FT.F;if(!sp){ftEvBack();return;}const e=$("fEnd");if(e)e.hidden=true;
  PIT.open({host:$("fov"),b:F.bots[0].b,dmg:sp.dmg,flags:sp.flags,kit:sp.kit,left:sp.left,title:sp.title,onDone:()=>{save();ftEvBack();}});}
function ftEvBack(){ftExit();CR.sub="week";showTab("career");}
/* the round shown on the results card */
const ftShown=()=>FT.rounds[FT.rv]?FT.rounds[FT.rv].F:null;
/* ---- replay: the same fight again from its log ---- */
const ftReplayOk=F=>{const R=FT.rounds.find(x=>x.F===F);if(!R)return false;if(!R.log)R.log=SIM.fightResult(F).log;return!R.log.noReplay;};
function ftRpFight(log,n){const play={};for(const k in log.inputs||{})play[k]=SIM.unpackInputs(log.inputs[k]);
  const F=SIM.newFight({seed:log.seed,arena:log.arena,rules:log.rules,drill:log.drill,bots:log.bots,play,fx:true});F.fxq=null;
  while(F.n<n&&!F.over)SIM.stepFight(F,null);F.fxq=[];
  if(F.n>=log.steps&&!F.over){F.over=true;F.endT=F.t;F.reason="stopped";}   // a jump to the end of a stopped round ends there
  return F;}
function ftReplay(i){const R=FT.rounds[i];if(!R||!ftReplayOk(R.F))return;
  const F=ftRpFight(R.log,0);FT.rp={i,log:R.log,steps:R.log.steps,speed:1,slow:ftSlowPlan(R.log,F.M.mass)};FT.you=false;ftGo(F);}
/* ---- slow-motion replays (0.1.25): the replay eases to a crawl for the big hits, a part or the weapon failing and the
   knockout, then picks the pace back up. The windows come from the fight log (seconds into the fight), so a scrub lands
   on the same pace; the manual speed multiplies it. Pure timing: the sim is stepped the same way, only less often. ---- */
const FT_SLOW={hitEn:70,hit:[0.1,0.5,0.35],fail:[0.15,0.8,0.3],ko:[1.3,0.5,0.25],gap:1.5,maxS:2.5,easeIn:0.15,easeOut:0.4,noKo:["judges","draw","stopped"]};
function ftSlowPlan(log,mass){const W=[],mm=Math.max(mass,1e-6),add=(t,c)=>{const a=t-c[0],b=t+c[1],L=W[W.length-1];
    if(L&&a<L.b+FT_SLOW.gap){if(L.b-L.a<FT_SLOW.maxS){L.b=Math.max(L.b,b);L.f=Math.min(L.f,c[2]);}}else W.push({a,b,f:c[2]});};
  for(const e of log.entries||[]){
    if(e.k==="fail"&&(e.what==="part"||e.what==="weapon"||e.what==="esc"))add(e.t,FT_SLOW.fail);
    else if(e.k==="hit"&&e.E/mm>=FT_SLOW.hitEn)add(e.t,FT_SLOW.hit);
    else if(e.k==="end"&&FT_SLOW.noKo.indexOf(e.why)<0)add(e.t,FT_SLOW.ko);}
  return W;}
/* the share of full pace at fight time t: 1 outside the windows, eased down to the window's pace inside */
function ftSlowAt(W,t){let f=1;for(const w of W){const a=w.a-FT_SLOW.easeIn,b=w.b+FT_SLOW.easeOut;if(t<a||t>b)continue;
    const k=t<w.a?(t-a)/FT_SLOW.easeIn:t>w.b?1-(t-w.b)/FT_SLOW.easeOut:1;f=Math.min(f,1-(1-w.f)*k);}return f;}
function ftSeek(n){const rp=FT.rp;if(!rp)return;const F=ftRpFight(rp.log,Math.max(rp.s0||0,Math.min(rp.steps,n|0)));
  FT.F=F;FT.flashes=[];FT.partN=F.log.length;FT.flung={};FT.spin={};FT.whl={};FT.acc=0;FT.last=performance.now();ftFrame.done=null;
  SCRAP_VOICE.stop();if(F.n===0)ftVoiceBegin(F,true);else SCRAP_VOICE.seek(F);
  const e=$("fEnd");if(e)e.hidden=true;
  if(ftGL())SCRAP_VIS.setFight(F,true);if(FT.view2d)DEBUGVIEW.draw($("fCv"),F,[],performance.now());
  ftOverlay();ftLoop();}
/* ---- the voices (sound/voice.js): the announcer's intro, the live calls, the bell, the post-mortem line, captions ----
   Voice reads the fight log and the app's state, never the sim. The intro holds the fight (FT.hold) until it ends or
   Skip is pressed; muted, the same calls come up as captions (#fCap) and nothing waits. */
const ftVoiceOn=()=>ST().sound!==false&&ST().voice!==false;
function ftVoiceLoad(){if(curTab==="fight"&&ST().sound!==false)SCRAP_SOUND.prep();if(curTab==="fight"&&ftVoiceOn())SCRAP_VOICE.load();}   // prep: the effects pack
const ftVKind=F=>{const M=F.bots.filter(o=>!o.mini);if(M.length<=2)return"duel";return new Set(M.map(o=>o.team)).size===M.length?"rumble":"tag";};
const ftVName=F=>F.bots.filter(o=>!o.mini&&o.team!==F.bots[0].team).length===1?F.bots.find(o=>!o.mini&&o.team!==F.bots[0].team):null;
function ftVoiceBegin(F,again){FT.hold=false;const sk=$("fSkip");if(sk)sk.hidden=true;
  if(F.drill){SCRAP_VOICE.stop();if(!FT.rp&&!again&&ST().sound!==false)SCRAP_SOUND.sfx("bell",0.7);return;}   // a drill has no announcer: the bell, and off you go
  const W=FT.rp&&FT.rp.watch?FT.watch:null,rp=!!FT.rp&&!W,B=FT.bout,vc=W?W.voice||null:!rp&&B&&B.ev?B.ev.voice||null:null,src=FT.rp&&FT.rounds[FT.rp.i]?FT.rounds[FT.rp.i].F:null;   // W: a watched sim, voiced like a live bout
  const rivals=FT.rp?(src&&src.vRiv)||{}:vc?vc.rivals||{}:{};F.vRiv=rivals;const kind=ftVKind(F);
  SCRAP_VOICE.begin(F,{speed:FT.rp?FT.rp.speed:FT.you?1:FT.speed,replay:rp,rivals,kind});
  if(W&&again){if(F.n)SCRAP_VOICE.seek(F);return;}
  if(rp){if(FT.rp.reel){SCRAP_VOICE.seek(F);if(FT.reel&&FT.reel.k===0)SCRAP_VOICE.seq(["pm:replay"]);}else if(!again)SCRAP_VOICE.seq(["pm:replay"]);return;}   // seq, not say: it cuts off the result calls still playing from the card (0.1.56.1)
  /* the intro: the day's welcome (first bout of an event day), the round, the two corners, the countdown */
  const cues=[],round=W?W.k:B?B.n:0,opp=ftVName(F),rv=opp?rivals[opp.i]:null;
  const opt=q=>({opt:q});   // a call the announcer leaves out when the intro would run long (INTRO_MAX in sound/voice.js)
  if(vc&&vc.first&&!round){const c=S.career;cues.push(opt("intro"));if(vc.season)cues.push(opt("career:season"));
    if(c&&c.act>(c.actSaid|0)){if(c.act===1)cues.push("career:act1");else if(c.act===2)cues.push("career:act2");c.actSaid=c.act;}
    if(c&&c.act===3&&crTitle(c).held)cues.push(opt("career:defend"));   // only while the title is yours (0.1.39)
    cues.push("venue:"+vc.venue,"event:"+vc.event,opt(vc.venue==="eisenhalle"?"c:tv":"c:intro"),opt("class:"+vc.cls),opt("kind:"+vc.kind));}
  else if(!vc&&!round&&kind!=="duel")cues.push("kind:"+kind);
  if(!round){if(vc&&vc.fmt==="bracket")cues.push(opt("round:"+vc.label));
    if(kind==="duel"){cues.push("name:you");if(rv&&SCRAP_VOICE.pool("name:rv:"+rv).length)cues.push({opt:"rival:"+rv,alt:"name:rv:"+rv});else if(opp&&SCRAP_VOICE.pool("name:"+opp.name).length)cues.push("name:"+opp.name);
      if(vc&&vc.grudge)cues.push("grudge");}}   // a grudge match (0.1.67.1): billed after the corners, never left out
  else if(W){if(round===2)cues.push("bo3:decider");}
  else if(B){if(PIT_KITS[B.kit])cues.push("pitclose");if(Object.keys(B.wins).length>=2&&Object.values(B.wins).every(w=>w===1))cues.push("bo3:decider");}
  if(TUT_ON)cues.length=0;   // the coached first fight gets to the driving: the countdown and the bell
  cues.push("countdown");
  const bell=()=>{if(ST().sound!==false&&FT.F===F&&FT.on&&!FT.paused&&!F.over&&!document.hidden&&curTab==="fight")SCRAP_SOUND.sfx("bell",0.7);};   // the bell opens the round (sounds/sfx/, every tier); not when a pause, a scrub or leaving cut the intro short
  if(SCRAP_VOICE.intro(cues,()=>{FT.hold=false;FT.last=performance.now();FT.acc=0;const k=$("fSkip");if(k)k.hidden=true;bell();})){FT.hold=true;const k=$("fSkip");if(k)k.hidden=false;}
  else{SCRAP_VOICE.seq(cues.map(q=>q.alt||q).filter(q=>!q.opt).slice(-2));bell();}}   // nothing to hear yet (still loading) or muted: the fight starts at once, with captions for the last two calls only (the names and the countdown), so they are gone before the live ones start
/* the bell: the result calls, then (in a career) a first win or the Open title */
function ftVoiceEnd(F,reveal){if(F.reason==="stopped"||F.drill){if(reveal)reveal();return;}const B=FT.bout,rp=!!FT.rp,extra=[],me=F.bots[0].team;
  const bout=FT.watch&&FT.rounds.length>1?Object.assign(ftWatchScore(),{over:FT.watch.k>=FT.rounds.length-1}):!rp&&B&&B.wins?{me:B.wins[me]||0,them:Object.keys(B.wins).filter(t=>String(t)!==String(me)).reduce((a,t)=>a+(B.wins[t]||0),0),over:!!B.over}:null;
  if(!rp&&B&&B.ev&&B.over&&!B.stopped&&crOn()){const c=S.career,vc=B.ev.voice||{},won=(B.wins[me]||0)>=(B.need||1);
    if(won&&!c.fw){c.fw=true;extra.push("career:first");}
    if(won&&vc.event==="Scrapline Open Final"&&vc.label==="final")extra.push("career:open");save();}
  SCRAP_VOICE.end(F,{kind:ftVKind(F),bout,extra,reveal});}
/* the post-mortem line for the round on the results card, once (after the bell's calls) */
function ftVoicePm(F){if(F.pmSaid||F.drill||!F.over||F.reason==="stopped"||FT.on)return;F.pmSaid=true;const k=rpHint(F).kind||"gen";SCRAP_VOICE.seq([["pm:"+k,"pm:gen"]],{queue:true,soon:true});}   // soon: left out when the bell's calls would keep it waiting too long
/* a caption: the line at the bottom of the fight for a few seconds (only when sound or voices are off) */
SCRAP_VOICE.onCap=(text,who)=>{const el=$("fCap");if(!el||!FT.on)return;el.textContent=(who==="a"?"Duncan: ":"Jess: ")+text;el.hidden=false;el.classList.toggle("fcom",who!=="a");
  clearTimeout(ftVoicePm.t);ftVoicePm.t=setTimeout(()=>{el.hidden=true;},Math.max(2200,text.length*70));};
function ftLoop(){if(!FT.raf)FT.raf=requestAnimationFrame(ftFrame);}
function ftPause(on){const F=FT.F;if(!F||F.over)return;FT.paused=on;if(on){SCRAP_SOUND.stop();SCRAP_VOICE.stop();}else{if(FT.on&&FT.you&&ctlRemount(F.bots[0]))ftInsets();FT.last=performance.now();FT.acc=0;ftLoop();}
  const p=$("fPause");if(p){p.hidden=!on||!!FT.rp;if(on){mPauseFill();const r=p.querySelector("[data-fv=resume]");if(r)r.focus({preventScroll:true});}}const b=document.querySelector('[data-fv="pause"]');if(b)b.setAttribute("aria-pressed",on);if(FT.on)ftOverlay();}
function ftFrame(now){FT.raf=0;const F=FT.F;if(!F)return;
  if(curTab!=="fight"||document.hidden){if(!F.over&&!FT.paused)ftPause(true);return;}
  if((FT.hold||FT.tipHold||now<FL.stopT)&&!FT.paused&&!F.over)FT.last=now;   // the announcer's intro, the first-fight tip, or something just came off (app/feel.js): the clock waits
  else if(!FT.paused&&!F.over){let dt=(now-FT.last)/1000;FT.last=now;if(!(dt>0))dt=0;const sp=FT.rp?FT.rp.speed:FT.you?1:FT.speed,slow=FT.rp&&FT.rpAuto!==false&&FT.rp.slow?ftSlowAt(FT.rp.slow,F.t):1;FT.acc+=Math.min(dt,0.25)*sp*slow;
    if(FT.rp&&(slow<0.9)!==!!FT.rp.dip){FT.rp.dip=slow<0.9;const rb=$("fRp");if(rb)rb.classList.toggle("slow",FT.rp.dip);}
    let k=0;while(FT.acc>=1/60&&k<5&&!F.over){SIM.stepFight(F,FT.you&&FT.on&&!FT.rp?{0:CONTROLS.read(F,F.bots[0])}:null);FT.acc-=1/60;k++;
      if(FT.rp&&F.n>=FT.rp.steps&&!F.over){F.over=true;F.endT=F.t;if(!F.reason)F.reason="stopped";}}   // a stopped fight's replay ends where it was stopped
    if(k===5)FT.acc=Math.min(FT.acc,1/60);   // clamped: a slow frame loses time instead of catching up
    if(k&&!F.over)SCRAP_VOICE.tick(F,sp*slow);   // the pace on the screen, slow-motion included, so the calls keep real time
    ftFeedback(now);
    if(!FT.rp&&FT.on&&ftGL())anFps(SCRAP_VIS.fps());}   // how smoothly the fight is drawing, for the play counts (app/analytics.js): a reading the 3D view makes anyway
  FT.flashes=FT.flashes.filter(f=>now-f.t0<500);
  if(FT.on&&FT.view2d&&(gfxTier()!=="lite"||now-FT.lastDraw>=31||F.over)){DEBUGVIEW.draw($("fCv"),F,FT.flashes,now);FT.lastDraw=now;}
  if(now-FT.hudT>120||F.over){FT.hudT=now;ftOverlay();}
  if(F.over&&ftFrame.done!==F){ftFrame.done=F;ftEnd();}
  if((!FT.paused&&!F.over)||FT.flashes.length)ftLoop();}
document.addEventListener("visibilitychange",()=>{if(document.hidden&&FT.F&&!FT.F.over&&!FT.paused)ftPause(true);});

/* ---- feedback: sparks and shake (SCRAP_VIS), clangs (SCRAP_SOUND), buzz ---- */
function ftFeedback(now){const F=FT.F,q=F.fxq,mm=Math.max(F.M.mass,1e-6),snd=ST().sound!==false,me=F.bots[0];
  if(q&&q.length){const ev=[];let bz=0;
    for(const e of q){const En=(e.E||0)/mm;if(e.k==="ram"&&En<=2)continue;FT.flashes.push(Object.assign({t0:now},e));ev.push(e);
      if(snd&&(e.k!=="land"||En>4)&&e.what!=="flame")SCRAP_SOUND.hit(Math.sqrt(Math.min(1,En/140)),e.k==="hit"||e.k==="flip"||e.k==="clash"?"hit":e.k);
      const mine=e.v===0||F.bots.filter(o=>!o.mini).length===2||Math.hypot(e.x-me.x,e.y-me.y)<me.rad*1.5;
      if(mine&&(e.k==="hit"||e.k==="clash"||e.k==="flip"||e.k==="haz"||En>20))bz=Math.max(bz,Math.round(12+40*Math.min(1,En/140)));}
    if(bz&&now-FT.buzzT>140){FT.buzzT=now;buzz(bz);}
    if(FT.on&&!FT.view2d)SCRAP_VIS.fx(ev);q.length=0;}
  /* a destroyed part or a broken plate flies off */
  const L=F.log,parts=[];for(let n=FT.partN;n<L.length;n++){const e=L[n];
    let key=null;if(e.k==="fail"&&(e.what==="part"||e.what==="weapon"))key=e.key||"weapon";
    else if((e.k==="hit"||e.k==="grind"||e.k==="haz")&&e.pb)key="armour_"+e.f;
    if(key&&!FT.flung[e.v+":"+key]){FT.flung[e.v+":"+key]=1;parts.push({k:"part",v:e.v,key});}   // each part flies off once
    if(snd)ftSfx(F,e,now);}
  if(parts.length)flTorn(F,parts,now);
  FT.partN=L.length;if(parts.length&&snd&&!SCRAP_SOUND.sfx("partoff",0.8))SCRAP_SOUND.hit(0.8,"part");   // recorded only (Full / Ultra); Lite stays silent here as before
  if(parts.length&&FT.on&&!FT.view2d)SCRAP_VIS.fx(parts);}

/* ---- the effects pack (sound/synth.js sfx, sounds/sfx/): one fight log entry's sounds. The weapon's own sound (a hammer,
   a crusher, a flipper, a lifter), a layer for what the hit landed on (the plate's material, or the chassis's; a tyre when a
   wheel took it), metal giving way, hazards, the pit, the crowd's ooh and groan (every tier, one every 3.5 s at most).
   synth.js drops the Full / Ultra ones on Lite. ---- */
const FT_MAT={ply:"ply",hdpe:"hdpe",hdpe6:"hdpe",hdpe10:"hdpe",hdpe15:"hdpe",ti:"ti"};   // anything else metal rings as steel ("ar")
const FT_BED={regional:"reg",stahl:"reg",eisenau:"reg",grauwald:"reg",eisenhalle:"big"};   // the crowd bed by arena; the rest are a club crowd
const FT_SPIN={hsp:"spin_h",vsp:"spin_v",drum:"spin_drum",beater:"spin_drum",drisk:"spin_v",saw:"spin_saw",under:"spin_under",shell:"spin_shell",ring:"spin_shell",melty:"spin_shell",thwack:"spin_shell"};
function ftSfx(F,e,now){const SS=SCRAP_SOUND,mm=Math.max(F.M.mass,1e-6),A=e.a!=null&&e.a>=0?F.bots[e.a]:null,V=e.v!=null&&e.v>=0?F.bots[e.v]:null,wid=A?A.b.cfg.weapon:"";
  const crowd=k=>{if(now-(FT.crowdT||0)<3500)return;if(SS.sfx(k,0.55))FT.crowdT=now;};
  if(e.k==="hit"&&V){const En=(e.E||0)/mm,v=0.25+0.5*Math.min(1,En/140);
    if(wid==="hammer")SS.sfx("hammer",0.7);else if(wid==="crusher")SS.sfx("crush",0.7);else if(wid==="spear")SS.sfx("kick",0.7);
    const pl=V.b.armourMapJ[e.f],id=pl&&pl.id!=="none"?pl.id:V.b.cfg.chassis;
    SS.sfx(e.x&&e.x.some(q=>/^wheel/.test(q[0]))?"tyre":FT_MAT[id]||"ar",v*0.8);
    if(En>60&&!V.mini)crowd("ooh");}
  else if(e.k==="clash"){if(e.a<e.v){SS.sfx("ar",0.9);if((e.E||0)/mm>60)crowd("ooh");}}   // weapon on weapon rings as steel; logged once each way, heard once
  else if(e.k==="flip"&&e.a!=null)SS.sfx(wid==="flipper2"?"fliphp":"flip",0.75);
  else if(e.k==="lift")SS.sfx("lifter",0.6);
  else if(e.k==="grab")SS.sfx("grab",0.7);
  else if(e.k==="kick"&&!e.heavy)SS.sfx("kick",0.7);
  else if(e.k==="stab")SS.sfx("kick",0.6);   // 0.1.64: a spear's stab into thin air
  else if(e.k==="slip"&&(e.w==="flip"||e.w==="kick"))SS.sfx(e.w==="kick"?"kick":"flip",0.6);   // 0.1.66: it fired, and skated off a saucer
  else if(e.k==="fire")SS.sfx("flame",0.6);   // 0.1.66: a flamethrower or a nozzle lights
  else if(e.k==="under"||e.k==="grind")SS.sfx("scrape",0.45);
  else if(e.k==="haz"){if(e.what!=="flame")SS.sfx(e.what==="pusher"?"pusher":"floorspin",0.6);}
  else if(e.k==="flame")SS.sfx("flame",0.55);
  else if(e.k==="pitopen")SS.sfx("pitopen",0.7);
  else if(e.k==="right")SS.sfx("selfright",0.6);
  else if(e.k==="self"&&e.what==="sync")SS.sfx("warble",0.6);
  else if(e.k==="self"&&(e.what==="bent"||e.what==="shear")){SS.sfx(e.what==="bent"?"bend":"snap",0.7);crowd("groan");}
  else if(e.k==="fail"){if(e.what==="bend"||e.what==="crumple")SS.sfx("bend",0.5);else if(e.what==="smoke")SS.sfx("smoke",0.55);else if(e.what==="dead"||e.what==="flat"||e.what==="cell"){SS.sfx("powerdown",0.6);if(V&&!V.mini)crowd("groan");}
    else if(e.what==="weapon")crowd("groan");}
  else if(e.k==="land"&&(e.E||0)/mm>30)SS.sfx("land",0.5);
  else if(e.k==="wall"&&(e.E||0)/mm>40)SS.sfx("thud",0.5);}
/* a spinner coming up to speed (its share of full speed climbs past a third from under a tenth): its spin-up, once each time */
function ftSpinUp(F,o,i){const id=FT_SPIN[o.b.cfg.weapon];if(!id)return;const w=o.b.weapon,r=o.out||!o.fx.weaponOk?0:o.wp.om/(w.omega||1),m=FT.spin||(FT.spin={});
  if(r<0.1)m[i]=1;else if(r>0.33&&m[i]){m[i]=0;SCRAP_SOUND.sfx(id,i===0?0.5:0.35);}}
/* the wheel layouts (0.1.31, Full / Ultra): a mecanum or swerve bot starting a slide, a caster bot changing direction, a walker setting off (0.1.34) */
function ftWheelSfx(F,o,i){const wb=o.b.wheelbase;if(!wb||o.out)return;const m=FT.whl||(FT.whl={}),s=m[i]||(m[i]={sl:0,dir:0,t:-9}),v=i===0?0.45:0.3;
  if(wb.strafe>0){const sl=Math.abs((o.input&&o.input.strafe)||0)>0.3;if(sl&&!s.sl&&F.t-s.t>0.6){s.t=F.t;SCRAP_SOUND.sfx(wb.id==="swerve"?"swerve":"mecanum",v);}s.sl=sl;}
  else if(wb.legs){const sp=Math.hypot(o.vx,o.vy),go=sp>0.3*Math.max(o.b.driveSpeed,0.1)?1:0;   // shuffler legs (0.1.34): a clank as it sets off
    if(go&&!s.dir&&F.t-s.t>1.0){s.t=F.t;SCRAP_SOUND.sfx("legs",v*0.9);}s.dir=go;}
  else if(wb.caster){const vf=Math.cos(o.h)*o.vx+Math.sin(o.h)*o.vy,d=Math.abs(vf)>0.2*Math.max(o.b.driveSpeed,0.1)?Math.sign(vf):0;
    if(d&&s.dir&&d!==s.dir&&F.t-s.t>0.8){s.t=F.t;SCRAP_SOUND.sfx("caster",v*0.8);}if(d)s.dir=d;}}
/* ---- fight mode: the overlay on the 3D view ---- */
/* ---- first-fight tips (0.1.49): what a play-tester had to find out the hard way. The stick steers from the bot's seat
   (up drives toward its front, wherever that points on the screen), and 2D is a map from above. Shown once each, as plain
   text: a card that holds the clock before your first driven fight with the stick (FT.tipHold), or a small note under
   the top bar when only the map is news. Got it (or pressing 2D) is remembered in settings.tips, inside scr-save. ---- */
function ftTips(){const s=ST();if(!buObjS(s.tips))s.tips={};return s.tips;}
function ftTipWant(){if(FT.rp||TUT_ON)return null;   // not in a replay; the tutorial has its own line about the stick
  const T=ftTips(),drive=FT.you&&ST().controls!=="tactical"&&!T.drive,map=ftGL()&&!T.map;return drive||map?{drive,map}:null;}
function ftTipHtml(tip){if(!tip)return"";
  return`<div class="ftip${tip.drive?"":" dock"}" id="fTip" role="${tip.drive?"alertdialog":"note"}" aria-labelledby="fTipT"><b id="fTipT">${tip.drive?"Before you drive":"A map from above"}</b>
    ${tip.drive?(ST().stick==="seat"?`<p>The stick steers from <b>the bot's seat</b>. <b>Up</b> drives toward its front, the weapon end, wherever that points on the screen. <b>Left</b> and <b>right</b> turn it.</p><p>The pale arrow on the floor shows which way is forward.</p>`:`<p>Push the stick <b>the way you want to go</b> on the screen. The bot turns to face that way and drives there. Let go to stop.</p><p>The pale arrow on the floor shows which way its front, the weapon end, points. Settings › Stick has the radio-style stick.</p>`):""}
    ${tip.map?`<p><b>2D</b>, top right, swaps to a map from above. Tap it again for the arena.</p>`:""}
    <button type="button" class="btn pri" data-fv="tipok">${tip.drive?"Got it, start":"Got it"}</button></div>`;}
function ftTipDone(all){const el=$("fTip"),T=ftTips(),was=!!FT.tipHold;
  if(all&&el){T.map=true;if(!el.classList.contains("dock"))T.drive=true;}else T.map=true;   // all: Got it (both lines were read); else 2D was pressed
  if(el&&(all||el.classList.contains("dock")))el.remove();
  const b=document.querySelector('.fbtn[data-fv="2d"]');if(b)b.classList.remove("nudge");
  if(all&&was){FT.tipHold=false;FT.last=performance.now();FT.acc=0;}save();if(FT.on)ftOverlay();}
function ftEnter(){const F=FT.F;FT.on=true;if(window.SCRAP_VIS)SCRAP_VIS.setRun({paused:false});FT.view2d=!ftGL()||!!ST().map2d;const tip=ftTipWant();FT.tipHold=!!(tip&&tip.drive);$("app").classList.add("fighting");
  document.documentElement.classList.add("infight");   // no backup reminder or update bar over a fight (savecode.js, css)
  const old=$("fov");if(old)old.remove();
  const el=document.createElement("div");el.id="fov";el.className="fov";
  el.innerHTML=`<div class="fovtop"><span class="fclock readout" id="fClock" role="timer" aria-label="Round clock">${ftT(F.rules.roundS)}</span><span class="fnote" id="fNote" role="status" aria-live="polite"></span>
      ${ftGL()?`<button type="button" class="fbtn${tip&&tip.map?" nudge":""}" data-fv="2d" aria-pressed="${FT.view2d}">2D</button>`:""}${FT.rp&&ftGL()&&!F.drill?`<button type="button" class="fbtn" data-fv="ring" id="fRing" aria-pressed="${FT.ring!==false}"${FT.view2d?" hidden":""}>Ringside</button>`:""}<button type="button" class="fbtn" data-fv="skip" id="fSkip" hidden>Skip intro</button>${FT.rp?'<button type="button" class="fbtn" data-fv="results">Close</button>':'<button type="button" class="fbtn" data-fv="pause" aria-pressed="false">Pause</button>'}</div>
    <div class="fbots${F.bots.filter(o=>!o.mini).length>2?" many":""}" id="fBots">${F.bots.filter(o=>!o.mini).map((o,n)=>`<div class="fbot${n%2?" r":""}" data-i="${o.i}" style="--tc:${ftTeamCol(o)}"><canvas class="fmap" aria-hidden="true"></canvas><div class="fbinfo"><b>${o.livery?lvBadge(o.livery,18,"in"):""}${esc(o.name)}</b>
      ${ftArmed(o)?'<span class="fbl">Weapon</span><span class="fbar"><i data-b="w"></i></span>':'<span class="fbl" data-nil="1">Weapon</span><span class="fnil">none</span>'}<span class="fbl">Drive</span><span class="fbar"><i data-b="dr"></i></span><span class="fbl">Battery</span><span class="fbar"><i data-b="bat"></i></span>
      <small data-b="worst"></small><small class="fbst" data-b="st"></small></div></div>`).join("")}</div>
    <canvas id="fCv" class="fcv" role="img" aria-label="Top-down view of the fight"${FT.view2d?"":" hidden"}></canvas>
    ${mPauseHtml()}
    <p class="fcap" id="fCap" aria-live="polite" hidden></p>${ftTipHtml(tip)}
    <div class="fend" id="fEnd" hidden role="alertdialog" aria-labelledby="fEndT"><b id="fEndT"></b><p id="fEndS"></p><div class="row" id="fEndBtns"></div>${FT_SUPPORT}</div>
    ${FT.rp?`<div class="frp" id="fRp"><button type="button" class="fbtn" data-fv="rpplay" aria-pressed="false">Pause</button>
      <input type="range" id="fRpPos"${FT.rp.watch?" hidden":""} min="${FT.rp.s0||0}" max="${FT.rp.steps}" step="15" value="${FT.rp.s0||0}" aria-label="Replay position"><span class="readout" id="fRpT">${ftT(Math.max(0,FT.F.rules.roundS-FT.F.t))}</span>
      <button type="button" class="fbtn" data-fv="rpspeed" aria-label="Replay speed">${ftSpLbl(FT.rp.speed)}</button>
      <button type="button" class="fbtn" data-fv="rpslow" aria-pressed="${FT.rpAuto!==false}" aria-label="Automatic slow motion on big moments">Slow-mo</button>${FT.reel&&FT.reel.k<FT.reel.list.length-1?'<button type="button" class="fbtn" data-fv="rlnext" aria-label="Next highlight">Next</button>':""}</div>`:""}${FT.reel?rlBanner():""}`;
  $("view").appendChild(el);el.addEventListener("click",ftOvClick);
  const dpr=Math.min(window.devicePixelRatio||1,2);el.querySelectorAll(".fmap").forEach(cv=>{const w=cv.clientWidth||56;cv.width=cv.height=Math.round(w*dpr);});
  ftPinchOn();
  const pos=$("fRpPos");if(pos){pos.addEventListener("pointerup",()=>{if(FT.rp)FT.rp.drag=false;});pos.addEventListener("blur",()=>{if(FT.rp)FT.rp.drag=false;});
    pos.addEventListener("input",()=>{FT.rp.drag=true;$("fRpT").textContent=ftT(Math.max(0,FT.F.rules.roundS-pos.value/SIM.STEP_HZ));});
    pos.addEventListener("change",()=>{FT.rp.drag=false;ftSeek(+pos.value);});}
  if(window.SCRAP_VIS)SCRAP_VIS.setRun({reduce:reduced(),fxLow:fxLow(),mark:FT.you&&!FT.rp?0:null,ring:!!FT.rp&&FT.ring!==false});   // mark: the forward arrow on the bot you drive (vis/arena.js fwdMark); ring: a replay is seen from the low ringside camera (vis/cam.js) until Ringside is switched off
  if(ftGL()){SCRAP_VIS.setFight(F);SCRAP_VIS.setView("arena");}
  if(FT.you){CONTROLS.mount(el);if(FT.F&&FT.F.bots[0])ctlButtons(FT.F.bots[0],false);}   // 0.1.57: the buttons fit the bot from the first frame (no Weapon on a pusher)
  if(tip){const ok=el.querySelector("[data-fv=tipok]");if(ok&&tip.drive)ok.focus({preventScroll:true});}
  ftOverlay();ftInsets();}
/* the band of the screen the HUD leaves clear, for the camera: below the bot cards, above the controls or the replay bar */
function ftInsets(){if(!FT.on)return;const v=$("view"),b=$("fBots");if(!v)return;const r=v.getBoundingClientRect();
  const q=b&&b.getBoundingClientRect(),c=b&&b.querySelector(".fbot"),cw=c?c.getBoundingClientRect().width:0;
  /* cards in the corners of a wide screen leave the middle clear: count half of them */
  const t=!q?56:Math.max(0,(q.bottom-r.top)*(r.width-2*cw>r.width*0.3?0.55:1)),bt=FT.rp?72:FT.you&&ST().controls!=="tactical"?Math.min(130,r.height*0.2):16;
  ftCvFit(r,t,bt);const ov=$("fov");if(ov)ov.style.setProperty("--fbt",Math.round(q?q.bottom-r.top:56)+"px");   // where the bot cards end, for the count and the calls (app/feel.js)
  if(window.SCRAP_VIS)SCRAP_VIS.setRun({inset:{t,b:bt}});}
/* the 2D map (0.1.55) fills the same clear band as big as it will go, a square between the bot cards and the controls */
function ftCvFit(r,t,bt){const cv=$("fCv");if(!cv)return;const side=Math.round(Math.max(160,Math.min(r.width-16,r.height-t-bt-12)));
  cv.style.width=cv.style.height=side+"px";cv.style.maxHeight="none";cv.style.top=Math.round(t+(r.height-t-bt)/2)+"px";}
/* pinch (or the mouse wheel) nudges the camera in and out. It listens on the whole view, so it works over the arena,
   the tap layer and between the controls; a finger that lands on a button, the stick or a card isn't counted */
function ftPinchOn(){const v=$("view");if(!v||FT.pinch)return;const P=FT.ptrs=new Map();let d0=0,z0=1;
  const skip=e=>!!e.target.closest("button,input,[data-c=pad],.fbot,.fpit,.fend,.fpause");
  const dist=()=>{const [a,b]=[...P.values()];return Math.hypot(a.x-b.x,a.y-b.y);};
  const set=z=>{FT.zoom=Math.max(0.55,Math.min(1.8,z));if(window.SCRAP_VIS)SCRAP_VIS.setRun({zoom:FT.zoom});};
  const down=e=>{if(e.isPrimary)P.clear();if(!FT.on||skip(e))return;P.set(e.pointerId,{x:e.clientX,y:e.clientY});if(P.size===2){d0=dist();z0=FT.zoom||1;}};
  const move=e=>{const p=P.get(e.pointerId);if(!p)return;p.x=e.clientX;p.y=e.clientY;if(P.size===2&&d0>0)set(z0*d0/Math.max(dist(),1));};
  const up=e=>{P.delete(e.pointerId);if(P.size<2)d0=0;};
  const wheel=e=>{if(!FT.on||skip(e))return;e.preventDefault();set((FT.zoom||1)*(1+Math.sign(e.deltaY)*0.08));};
  v.addEventListener("pointerdown",down);v.addEventListener("pointermove",move);v.addEventListener("pointerup",up);v.addEventListener("pointercancel",up);v.addEventListener("wheel",wheel,{passive:false});
  FT.pinch=()=>{v.removeEventListener("pointerdown",down);v.removeEventListener("pointermove",move);v.removeEventListener("pointerup",up);v.removeEventListener("pointercancel",up);v.removeEventListener("wheel",wheel);P.clear();};}
function ftExit(){const rl=!!FT.reel;FT.reel=null;FT.tipHold=false;if(FT.watch)toastHold(false);FT.watch=null;clearTimeout(RL.t);if(FT.rp||(FT.F&&FT.F.reason==="stopped"))SCRAP_VOICE.stop();FT.on=false;if(FT.pinch){FT.pinch();FT.pinch=null;}PIT.close();CONTROLS.unmount();if(FT.rp){FT.rp=null;FT.F=ftShown();}SCRAP_SOUND.stop();$("app").classList.remove("fighting");document.documentElement.classList.remove("infight");bViewSync();const el=$("fov");if(el)el.remove();
  if(window.SCRAP_VIS){SCRAP_VIS.setView("workshop");SCRAP_VIS.setFight(null);}
  FT.sub=rl?"reel":ftResSub();
  ftRender();const r=$(rl?"rlCard":"ftResCard");if(r)r.scrollIntoView({block:"start"});}
function ftOvClick(e){const b=e.target.closest("[data-fv]");if(!b)return;const a=b.dataset.fv,F=FT.F;
  if(a==="pause")ftPause(!FT.paused);
  else if(a==="tipok")ftTipDone(true);
  else if(a==="skip")SCRAP_VOICE.skip();
  else if(a==="reveal"){const rv=FT.rev;if(rv&&rv.fn){const f=rv.fn;rv.fn=null;rv.done=true;f();}}   // the judges' result now; the voices carry on
  else if(a==="resume")ftPause(false);
  else if(a==="psaves"||a==="pset"||a==="phelp")mPauseClick(a);   // app/menu.js
  else if(a==="quit"){const ev=FT.bout&&FT.bout.ev;if(F&&!F.over){FT.paused=false;F.over=true;F.endT=F.t;F.reason="stopped";ftRecord(F);}if(ev)ftEvBack();else ftExit();}
  else if(a==="evpit")ftEvPit();
  else if(a==="evback")ftEvBack();
  else if(a==="again"){const dl=FT.ext&&FT.ext.kind==="daily",sc=FT.ext&&FT.ext.kind==="school"?FT.ext.id:null;ftExit();if(sc)scStart(sc);else if(dl)dlStart();else ftStart();}
  else if(a==="pit")ftPit();
  else if(a==="endbout"){const B=FT.bout;if(B&&!B.over){B.over=true;B.stopped=true;ftEvDone(B,F);}if(B&&B.ev)ftEvBack();else ftExit();}
  else if(a==="rpagain")ftSeek(0);
  else if(a==="wnext")ftWatchNext();
  else if(a==="rpplay"){if(F.over){ftSeek(0);return;}ftPause(!FT.paused);b.textContent=FT.paused?"Play":"Pause";b.setAttribute("aria-pressed",FT.paused);}
  else if(a==="rpspeed"){const sp=[1,2,0.5,0.25],k=(sp.indexOf(FT.rp.speed)+1)%sp.length;FT.rp.speed=sp[k];b.textContent=ftSpLbl(sp[k]);}
  else if(a==="rlnext"){const e=$("fEnd");if(e)e.hidden=true;rlNext();}
  else if(a==="rlagain")rlAgain();
  else if(a==="rpslow"){FT.rpAuto=FT.rpAuto===false;b.setAttribute("aria-pressed",FT.rpAuto!==false);}
  else if(a==="ring"){FT.ring=FT.ring===false;b.setAttribute("aria-pressed",FT.ring);if(window.SCRAP_VIS)SCRAP_VIS.setRun({ring:FT.ring});}   // like Slow-mo: kept for the visit, not saved
  else if(a==="results")ftExit();
  else if(a==="2d"){if(!ftTips().map)ftTipDone(false);FT.view2d=!FT.view2d;ST().map2d=FT.view2d;save();b.setAttribute("aria-pressed",FT.view2d);$("fCv").hidden=!FT.view2d;if($("fRing"))$("fRing").hidden=FT.view2d;ftInsets();if(FT.view2d)DEBUGVIEW.draw($("fCv"),F,[],performance.now());}}
const ftSpLbl=v=>(v===0.5?"½":v===0.25?"¼":v)+"×";
/* the strip per bot, the clock and the notes, a few times a second */
function ftOverlay(){const F=FT.F;if(!F||!FT.on)return;
  if(FT.rp&&!FT.rp.drag){const p=$("fRpPos"),t=$("fRpT");if(p)p.value=F.n;if(t)t.textContent=ftT(Math.max(0,F.rules.roundS-F.t));const pb=document.querySelector('[data-fv="rpplay"]');if(pb){const l=F.over?"Again":FT.paused?"Play":"Pause";if(pb.textContent!==l)pb.textContent=l;}}const snd=ST().sound!==false&&!FT.paused&&!F.over;
  const c=$("fClock");if(c)c.textContent=F.drill?scClock(F):ftT(Math.max(0,F.rules.roundS-F.t));
  const many=F.bots.filter(o=>!o.mini).length>2;
  F.bots.forEach((o,i)=>{const el=document.querySelector(`.fbot[data-i="${i}"]`);if(!el){if(o.mini&&FT.on&&!FT.view2d)SCRAP_VIS.damage(i,SIM.partStates(o.b,o.st));return;}   // a minibot has no strip, but greys in the arena
    const w=o.b.weapon,h=o.b.heat,states=SIM.partStates(o.b,o.st);
    const bat=o.b.power.batteryWs>0?o.bat/o.b.power.batteryWs:0,heat=Math.max(h.drive.budgetJ>0?o.heat.d/h.drive.budgetJ:0,h.weapon&&h.weapon.budgetJ>0?o.heat.w/h.weapon.budgetJ:0);
    const ws=!o.fx.weaponOk?0:w.type==="spinner"||w.type==="saw"?o.wp.om/(w.omega||1):w.type==="flipper"||w.type==="spear"?o.wp.shots/(w.shots||1):w.type==="flame"?o.fl.fuel/(o.b.flame.fuelS||1):w.type==="none"||w.type==="wedge"?0:1;
    if(o.flags.bent&&states.weapon==="intact")states.weapon="damaged";
    /* three bars: how long is how ready (disc speed, shots left; drive left on each side; charge), the colour is how damaged */
    const set=(k,v,cls)=>{const x=el.querySelector(`[data-b="${k}"]`);if(!x)return;const p=Math.round(Math.max(0,Math.min(1,v))*100)+"%";if(x.style.width!==p)x.style.width=p;if(x.className!==cls)x.className=cls;};
    const dr=ftDrive(o,states),bs=o.flags.smoke||states.battery==="destroyed"?"broke":states.battery==="damaged"||bat<0.2?"worn":"ok";
    set("w",ftArmed(o)?ws:0,!o.fx.weaponOk?"broke":FT_ST[states.weapon]||"ok");set("dr",dr.v,dr.cls);set("bat",bat,bs);
    const st=o.out?(o.out==="ko"?"Counted out":"In the pit"):o.fx.dead?"Dead":o.flat?"Battery flat":o.immobileS>0?`Immobile ${Math.ceil(F.rules.koS-o.immobileS)}`:o.inverted?"Upside down":o.held!=null?"Lifted":o.under?"Wedged: no grip":heat>0.85?"Overheating":Math.abs(o.fx.pull||0)>=0.25?`Pulls ${(o.fx.pull>0)!==o.inverted?"left":"right"}`:"";
    const sx=el.querySelector('[data-b="st"]');if(sx&&sx.textContent!==st)sx.textContent=st;
    /* where the status line is hidden (a rumble, a phone on its side), the status takes the worst part's place */
    const wo=st&&(many||FT_SHORT.matches)?{t:st,cls:"stw"}:ftWorst(o,states),wx=el.querySelector('[data-b="worst"]');if(wx){if(wx.textContent!==wo.t)wx.textContent=wo.t;if(wx.className!==wo.cls)wx.className=wo.cls;}el.classList.toggle("out",!!o.out);
    ftMap(el.querySelector(".fmap"),o,states);
    if(FT.on&&!FT.view2d)SCRAP_VIS.damage(i,states);
    if(snd&&i<4){SCRAP_SOUND.whine(i,o.out?0:o.wp.om/(w.omega||1),o.out?0:Math.hypot(o.vx,o.vy)/Math.max(o.b.driveSpeed||1,0.1));if(!F.over&&!FT.paused){ftSpinUp(F,o,i);ftWheelSfx(F,o,i);}}});
  if(snd&&!F.over&&!FT.paused)SCRAP_SOUND.crowd(FT_BED[F.arena.id]||"club");   // the crowd under the fight (every tier)
  const n=$("fNote");if(n){const me=F.bots[0],t=F.arena.pit&&!SIM.pitOpen(F)?`Pit opens in ${Math.ceil(F.arena.pit.openS-F.t)} s`:"";
    const s=FT.tipHold&&!F.over?"Starts when you tap Got it":F.drill?scNote(F):FT.hold&&!F.over?(ftGrudge()?`Grudge match, ${ftGrudge()}: controls unlock at the bell`:"Intro: the controls unlock at the bell"):FT.you&&me.release>F.t?"Pin limit: backing off":FT.you&&me.inverted&&!me.b.height.drivesInverted&&me.fx.righter?"Upside down: self-right":ftGrudge()&&F.t<6&&!F.over?`Grudge match, ${ftGrudge()}`:t;if(n.textContent!==s)n.textContent=s;
    const ov=$("fov"),hd=!F.over&&!!(FT.tipHold||FT.hold);if(ov&&ov.classList.contains("hold")!==hd)ov.classList.toggle("hold",hd);}   // .hold gives the note a line of its own on a phone (0.1.51); the intro holds the clock: say so (a play-tester thought the fight had hung)
  flTick(F);
  if(!snd)SCRAP_SOUND.stop();}
/* a career bout's grudge match (0.1.67, crGrudgeOf in app/career.js): the record going in, "you 1–1", or "" */
function ftGrudge(){const B=FT.bout,W=FT.rp&&FT.rp.watch?FT.watch:null,v=W?W.voice:B&&B.ev?B.ev.voice:null,g=v&&v.grudge;return g?`you ${g.w}–${g.l}`:"";}
/* the bell at the end, and the crowd: a cheer for a knockout or the pit, applause for the judges (every tier) */
function ftEndSfx(F){if(F.reason==="stopped"||ST().sound===false)return;SCRAP_SOUND.sfx("bell",0.7);if(F.drill){if(F.drill.medal)SCRAP_SOUND.sfx("cheer",0.5);return;}
  if(F.reason==="judges"||F.reason==="draw")SCRAP_SOUND.sfx("clap",0.6);else SCRAP_SOUND.sfx("cheer",0.6);}
/* a bot's damage silhouette: the faces as its outline, the parts as dots where the layout put them, green / amber / cool red */
const FT_SC={intact:"#4CC38A",damaged:"#E2A93B",destroyed:"#E5484D"};
function ftSil(cv,o,states,W,ox,oy){if(!cv)return;W=W||44;const g=cv.getContext("2d"),k=W/44,b=o.b,s=36*k/Math.max(b.widthM,b.lengthM),hw=b.widthM/2*s,hl=b.lengthM/2*s,cx=W/2+(ox||0),cy=W/2+(oy||0);   // ox, oy: where the W square sits on a wider canvas (the post-mortem's drawing, 0.1.60)
  g.clearRect(0,0,Math.max(W,cv.width),Math.max(W,cv.height));g.lineWidth=3*k;g.lineCap="round";
  const face=(k,x0,y0,x1,y1)=>{g.strokeStyle=FT_SC[states["armour_"+k]||"intact"];g.globalAlpha=b.armourMapJ[k]&&b.armourMapJ[k].id!=="none"?1:0.35;g.beginPath();g.moveTo(cx+x0,cy+y0);g.lineTo(cx+x1,cy+y1);g.stroke();};
  face("front",-hw,-hl,hw,-hl);face("back",-hw,hl,hw,hl);face("left",-hw,-hl,-hw,hl);face("right",hw,-hl,hw,hl);g.globalAlpha=1;
  g.fillStyle=FT_SC[states.chassis||"intact"];g.globalAlpha=0.18;g.fillRect(cx-hw,cy-hl,2*hw,2*hl);g.globalAlpha=1;
  for(const p of b.parts){if(!p.pos)continue;g.fillStyle=FT_SC[states[p.key]||"intact"];g.beginPath();g.arc(cx+p.pos[0]*s,cy-p.pos[1]*s,(p.key==="weapon"?3:2.2)*k,0,7);g.fill();}
  return{cx,cy,s,hw,hl};}
/* ---- the bot cards (0.1.15.4): a bot map per bot, three labelled bars, the worst part named ---- */
const FT_ST={intact:"ok",damaged:"worn",destroyed:"broke"};
const FT_SHORT=window.matchMedia?matchMedia("(max-height:560px) and (orientation:landscape)"):{matches:false};   // the status line is hidden there (style.css)
const ftArmed=o=>o.b.weapon.type!=="none"&&o.b.weapon.type!=="wedge";   // a wedge or a pusher has no weapon bar
function ftTeamCol(o){return o.livery?dvCol(o):DV_COL.bots[(o.team!=null?o.team:o.i)%DV_COL.bots.length];}   // its team's main colour (0.1.24), else the colour of its ring and stripe in the arena
/* drive: what is left of the motors and wheels on each side (a side whose controller is dead counts as none) */
function ftDrive(o,states){const b=o.b,side={left:[0,0],right:[0,0]};let worst=0;
  for(const p of b.parts){if(p.slot!=="drive"&&p.slot!=="wheels"||!(p.hpJ>0))continue;const s=side[p.pos&&p.pos[0]<0?"left":"right"];s[0]+=Math.max(0,o.st.parts[p.key]);s[1]+=p.hpJ;
    worst=Math.max(worst,["intact","damaged","destroyed"].indexOf(states[p.key]||"intact"));}
  const v=k=>o.fx.sides&&o.fx.sides[k]&&o.fx.sides[k].out?0:side[k][1]>0?side[k][0]/side[k][1]:1,l=v("left"),r=v("right");
  return{v:(l+r)/2,cls:!l||!r?"broke":["ok","worn","broke"][worst]};}
const FT_FACE_N={front:"Front",back:"Rear",left:"Left",right:"Right",top:"Top"};
function ftPartName(b,key){if(key.startsWith("armour_"))return`${FT_FACE_N[key.slice(7)]||key.slice(7)} plate`;if(key==="chassis")return"Chassis";
  const p=b.parts.find(q=>q.key===key);if(!p)return key;
  if(p.caster)return"Caster";
  if(p.slot==="drive"||p.slot==="wheels"){const x=p.pos||[0,0],same=b.parts.filter(q=>q.slot===p.slot&&!q.caster&&(q.pos&&q.pos[0]<0)===(x[0]<0)).map(q=>q.pos[1]).sort((u,v)=>v-u),
      i=same.indexOf(x[1]),n=same.length,where=n<2?"":n===2?(i===0?" front":" rear"):n===3?[" front"," middle"," rear"][i]:[" front"," second"," third"," rear"][i]||"";
    return`${x[0]<0?"Left":"Right"}${where} ${p.slot==="drive"?"motor":"wheel"}`;}
  return{weapon:"Weapon",battery:"Battery",electronics:"Electronics",armour:"Armour",selfright:"Self-righter"}[p.slot]||(p.slot.charAt(0).toUpperCase()+p.slot.slice(1));}
/* the part in the worst shape: anything destroyed first (the weapon, electronics and battery before the rest), then the
   most worn */
const FT_RANK=["weapon","electronics","battery","drive","wheels"];
function ftWorst(o,states){const b=o.b;let best=null,bk=-1;
  for(const key in states){const s=states[key];if(s==="intact")continue;const p=b.parts.find(q=>q.key===key),slot=p?p.slot:key.startsWith("armour_")?"armour":"chassis";
    const hp=p?p.hpJ:key.startsWith("armour_")?b.armourMapJ[key.slice(7)].hpJ:0,left=p?o.st.parts[key]:key.startsWith("armour_")?o.st.armour[key.slice(7)]:o.st.chassis,share=hp>0?Math.max(0,left)/hp:0;
    const r=FT_RANK.indexOf(slot),k=(s==="destroyed"?2:1)*10+(r<0?0:(FT_RANK.length-r)/FT_RANK.length)+(1-share)*0.5;if(k>bk){bk=k;best={key,s};}}
  if(!best)return{t:"No damage",cls:"none"};
  const n=ftPartName(b,best.key);return{t:`${n} ${best.s==="destroyed"?best.key.startsWith("armour_")?"gone":"broken":"worn"}`,cls:best.s==="destroyed"?"broke":"worn"};}
/* the bot map: the chassis outline with each face's plate coloured, every part in its layout cells, the wheels at the
   sides, green / amber / cool red; a broken part is crossed out as well, so the colour isn't the only sign */
const FT_MC={intact:"#4CC38A",damaged:"#E2A93B",destroyed:"#E5484D"};
function ftMap(cv,o,states){if(!cv)return;const W=cv.width,g=cv.getContext("2d"),b=o.b,c=SIM.CLASSES[b.cfg.cls]||{},cell=b.widthM/(c.gridW||4);   // evalBuild: the width is the grid's
  const sig=JSON.stringify(states)+(o.out?1:0);if(cv._sig===sig&&cv.width===cv._w)return;cv._sig=sig;cv._w=W;   // redraw only when something changed
  const wx=b.widthM+cell*0.7,s=W*0.9/Math.max(wx,b.lengthM),X=x=>W/2+x*s,Y=y=>W/2-y*s,lw=Math.max(2,W/26);
  g.clearRect(0,0,W,W);
  const poly=b.polygon||[[-b.widthM/2,b.lengthM/2],[b.widthM/2,b.lengthM/2],[b.widthM/2,-b.lengthM/2],[-b.widthM/2,-b.lengthM/2]];
  g.beginPath();poly.forEach((p,i)=>i?g.lineTo(X(p[0]),Y(p[1])):g.moveTo(X(p[0]),Y(p[1])));g.closePath();g.fillStyle="#2A2925";g.fill();
  g.globalAlpha=0.22;g.fillStyle=FT_MC[states.chassis||"intact"];g.fill();g.globalAlpha=1;
  /* the parts, cell by cell (wheels share the motors' cells, so they are drawn on the sides instead) */
  const gw=c.gridW||4,gh=c.gridH||6,cx=x=>((x+0.5)-gw/2)*cell,cy=y=>(gh/2-(y+0.5))*cell,gap=Math.max(1,W/60);
  for(const p of b.parts){if(p.slot==="wheels"||!p.cells||!(p.hpJ>0))continue;const st=states[p.key]||"intact";g.fillStyle=FT_MC[st];g.globalAlpha=p.key==="weapon"?0.95:0.7;
    let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
    for(const q of p.cells){const a=X(cx(q[0])-cell/2)+gap,bb=Y(cy(q[1])+cell/2)+gap,sz=cell*s-2*gap;g.fillRect(a,bb,sz,sz);x0=Math.min(x0,a);y0=Math.min(y0,bb);x1=Math.max(x1,a+sz);y1=Math.max(y1,bb+sz);}
    g.globalAlpha=1;
    if(st!=="intact"){g.strokeStyle="#121518";g.lineWidth=Math.max(1.5,W/40);g.beginPath();g.moveTo(x0+2,y1-2);g.lineTo(x1-2,y0+2);if(st==="destroyed"){g.moveTo(x0+2,y0+2);g.lineTo(x1-2,y1-2);}g.stroke();}   // worn: one stroke, gone: a cross
    const lab={weapon:"W",battery:"B",electronics:"E"}[p.slot];if(lab&&Math.min(x1-x0,y1-y0)>=W/9){g.fillStyle="#121518";g.font=`700 ${Math.round(Math.min(x1-x0,y1-y0)*0.6)}px ${FT.font||(FT.font=getComputedStyle(document.documentElement).getPropertyValue("--font")||"sans-serif")}`;g.textAlign="center";g.textBaseline="middle";g.fillText(lab,(x0+x1)/2,(y0+y1)/2+1);}}
  /* the armour, one stroke per edge of the outline, coloured by the face it belongs to */
  g.lineCap="round";g.lineWidth=lw;
  /* each edge's outward normal (away from the middle, whichever way the outline winds) picks its face */
  poly.forEach((p,i)=>{const q=poly[(i+1)%poly.length],dx=q[0]-p[0],dy=q[1]-p[1],out=dy*(p[0]+q[0])-dx*(p[1]+q[1])>=0,nx=out?dy:-dy,ny=out?-dx:dx,f=Math.abs(nx)>Math.abs(ny)?nx>0?"right":"left":ny>0?"front":"back";
    const A=b.armourMapJ[f],has=A&&A.id!=="none",st=states["armour_"+f]||"intact";g.strokeStyle=has?FT_MC[st]:"#6B665D";g.globalAlpha=has?1:0.6;
    g.setLineDash(!has?[lw,lw*1.2]:st==="damaged"?[lw*3,lw*2]:st==="destroyed"?[lw*0.2,lw*2.4]:[]);   // the line breaks up as the plate does, so the state never rests on colour alone (0.1.83)
    g.beginPath();g.moveTo(X(p[0]),Y(p[1]));g.lineTo(X(q[0]),Y(q[1]));g.stroke();});
  g.setLineDash([]);g.globalAlpha=1;
  /* the wheels */
  const tw=cell*0.46,tl=cell*0.82;
  for(const p of b.parts){if(p.slot!=="wheels"||!p.pos)continue;const st=states[p.key]||"intact",x=X(p.pos[0]),y=Y(p.pos[1]);
    g.fillStyle=FT_MC[st];g.strokeStyle="#121518";g.lineWidth=Math.max(1,W/100);g.beginPath();if(g.roundRect)g.roundRect(x-tw*s/2,y-tl*s/2,tw*s,tl*s,tw*s*0.35);else g.rect(x-tw*s/2,y-tl*s/2,tw*s,tl*s);g.fill();g.stroke();
    if(st==="destroyed"){g.beginPath();g.moveTo(x-tw*s/2,y-tl*s/2);g.lineTo(x+tw*s/2,y+tl*s/2);g.stroke();}}
}
function ftEnd(){const F=FT.F;SCRAP_SOUND.stop();if(FT.rp&&FT.rp.reel){if(F.reason!=="stopped")ftEndSfx(F);rlClipEnd();return;}ftEndSfx(F);CONTROLS.unmount();flClear();if(!FT.rp&&F.drill)buzz([20,40,20]);
  /* a judges' decision with the voices on (0.1.56.2): the card says "To the judges" and keeps the winner, the buttons
     and the day's toasts back until Duncan has named the winner (rv.fn), or Show the result is tapped. Not in a replay. */
  const rv=FT.rev={done:false,fn:null},jh=F.reason==="judges"&&ftVoiceOn()&&(!FT.rp||!!FT.watch),tq=jh&&!toast.hold,bq=!jh&&!toast.hold&&flBeats(F);if(tq||bq)toastHold(true);   // bq: the day's toasts wait for the finish stamp too (app/feel.js)
  ftRecord(F);ftVoiceEnd(F,jh?()=>{rv.done=true;if(rv.fn){const f=rv.fn;rv.fn=null;f();}}:null);
  const hold=jh&&!rv.done,beat=flFinish(F);if(tq&&!hold)toastHold(false);
  const e=$("fEnd");if(!e||!FT.on){if((tq&&hold)||bq)toastHold(false);return;}const B=FT.bout;let r=ftResult(F),btns='<button type="button" class="btn pri" data-fv="again">Rematch</button><button type="button" class="btn" data-fv="results">Results</button>';
  if(!FT.rp&&FT.ext&&FT.ext.kind==="daily"){const x=FT.ext.res;if(x)r={t:r.t,s:`${r.s} · ${x.score.toLocaleString("en-GB")} points${x.newBest?", today's best":""}`,cls:r.cls};btns=btns.replace(">Rematch<",">Try again<");}
  if(!FT.rp&&F.drill)btns='<button type="button" class="btn pri" data-fv="again">Again</button><button type="button" class="btn" data-fv="results">Back to the school</button>';
  if(FT.rp&&FT.watch){const W=FT.watch,sc=ftWatchScore();
    if(W.k>=FT.rounds.length-1){if(!hold)toastHold(false);const x=W.banner;r={t:x.t,s:x.s,cls:x.cls};btns='<button type="button" class="btn pri" data-fv="evback">Back to the event</button><button type="button" class="btn" data-fv="results">Results</button>';}
    else{r={t:`Round ${W.k+1}: ${r.t}`,s:`${r.s} · ${sc.me}–${sc.them} in the bout.`,cls:r.cls};btns=`<button type="button" class="btn pri" data-fv="wnext">Round ${W.k+2}</button><button type="button" class="btn" data-fv="evback">Back to the event</button>`;}}
  else if(FT.rp){r={t:(F.drill&&FT.ext&&FT.ext.demo?"":"Replay: ")+r.t,s:r.s,cls:r.cls};btns='<button type="button" class="btn pri" data-fv="rpagain">Watch again</button><button type="button" class="btn" data-fv="results">Close</button>';}
  else if(B&&B.ev&&B.over&&B.banner){const x=B.banner;r={t:x.t,s:x.s,cls:x.cls};
    btns=x.pit?'<button type="button" class="btn pri" data-fv="evpit">To the pit crew</button><button type="button" class="btn" data-fv="evback">Back to the event</button>':'<button type="button" class="btn pri" data-fv="evback">Back to the event</button><button type="button" class="btn" data-fv="results">Results</button>';}
  else if(B&&F.reason!=="stopped"){const sc=`${B.wins[0]||0}–${B.wins[1]||0}`,w=ftBoutWinner(B);
    if(B.over)r={t:w==null?`Bout drawn ${sc}`:w===0?`You win the bout ${sc}`:`${F.bots[1].name} wins the bout ${sc}`,s:`Round ${B.n}: ${r.t}. ${r.s}`,cls:w==null?"":w===0?"ok":"broke"};
    else{r={t:`Round ${B.n}: ${r.t}`,s:`${r.s} · ${sc} in the bout. Sixty seconds in the pit, then round ${B.n+1}.`,cls:r.cls};
      btns=`<button type="button" class="btn pri" data-fv="pit">${PIT_KITS[B.kit]?"To the pit crew":"Next round"}</button><button type="button" class="btn" data-fv="endbout">${B.ev?"Forfeit the bout":"Stop the bout"}</button>`;}}
  /* a fight or a whole bout you win (not a replay, a drill or a round mid-bout): the why-support line, once a visit (app/supporter.js) */
  const wl=!FT.rp&&!F.drill&&F.reason!=="stopped"&&r.cls==="ok"&&(!B||B.over)&&!TUT_ON&&typeof whyWinTake==="function"&&whyWinTake();
  /* a fight or a whole bout played to its end (not a replay, a drill or a round mid-bout): one anonymous note (app/analytics.js) */
  if(!FT.rp&&!F.drill&&F.reason!=="stopped"&&(!B||B.over))anTrack("fight_finished",Object.assign({won:r.cls==="ok",how:String(F.reason||""),kind:TUT_ON?"tutorial":FT.ext?String(FT.ext.kind):B&&B.ev?"event":"spar"},anRan(false)));
  const show=(r,btns,win)=>{flClear();$("fEndT").textContent=r.t;$("fEndT").className=r.cls;$("fEndS").textContent=r.s;$("fEndBtns").innerHTML=btns;e.hidden=false;
    const a=e.querySelector(".fsup");if(a&&typeof whyOne==="function"){a.dataset.why=win?"win":"";whyOne(a);}
    const btn=e.querySelector(".btn.pri");if(btn)btn.focus({preventScroll:true});};
  if(hold){show({t:"To the judges",s:"Time is up. Duncan has the decision.",cls:""},'<button type="button" class="btn pri" data-fv="reveal">Show the result</button>');
    rv.fn=()=>{if(tq||(FT.watch&&FT.rev===rv&&FT.watch.k>=FT.rounds.length-1))toastHold(false);if(FT.rev===rv&&FT.F===F&&FT.on)show(r,btns,wl);};}
  else if(beat){   // the stamp has the screen to itself for a beat, then the card; a tap brings it now (app/feel.js)
    const ov=$("fov"),go=()=>{clearTimeout(FL.t);ov.classList.remove("beat");ov.removeEventListener("click",go);if(bq)toastHold(false);if(FT.F===F&&FT.on&&ov.isConnected)show(r,btns,wl);};
    ov.classList.add("beat");ov.addEventListener("click",go);FL.t=setTimeout(go,beat);}
  else show(r,btns,wl);
  const p=$("fPause");if(p)p.hidden=true;}
function ftResult(F){if(F.reason==="stopped")return{t:F.drill?"Drill stopped":"Fight stopped",s:"",cls:""};
  if(F.drill)return scResult(F);
  const win=F.winner==null?null:F.bots.find(o=>o.team===F.winner);
  if(!win)return{t:"Draw",s:`After ${ftT(F.endT)}, too close for the judges to split`,cls:""};
  return{t:win.i===0?"You win":`${win.name} wins`,s:`${F.reason==="ko"?"By knockout":F.reason==="pit"?"Into the pit":"On the judges' decision"} after ${ftT(F.endT)}`,cls:win.i===0?"ok":"broke"};}
document.addEventListener("keydown",e=>{if(!FT.on||e.key!=="Escape"||sheetOn())return;const F=FT.F;if(F&&!F.over){ftPause(!FT.paused);e.preventDefault();}});

/* ---- the results card under the setup: what happened, each bot's state, the judges ---- */
function ftBar(v,cls){return`<span class="ftbar"><i class="${cls||""}" style="width:${Math.round(Math.max(0,Math.min(1,v))*100)}%"></i></span>`;}
function ftHud(F){const el=$("ftHud");if(!F||!el)return;
  el.innerHTML=F.bots.filter(o=>!o.mini).map(o=>{const w=o.b.weapon,lost=SIM.damageShare(o.b,o.st),bat=o.b.power.batteryWs>0?o.bat/o.b.power.batteryWs:0;
    const st=o.out?`<span class="broke">${o.out==="ko"?"counted out":"in the pit"}</span>`:o.fx.dead?`<span class="broke">dead: ${esc(o.fx.dead)}</span>`:o.flat?`<span class="broke">battery flat</span>`:
      [o.inverted?"upside down":"",!o.fx.weaponOk&&w.type!=="none"?"weapon gone":"",o.fx.sides.left.out?"left side out":"",o.fx.sides.right.out?"right side out":""].filter(Boolean).map(s=>`<span class="worn">${s}</span>`).join(" · ");
    return`<div class="ftbot"><b style="color:${DV_COL.bots[o.i%DV_COL.bots.length]}">●</b> <b>${esc(o.name)}</b> <small>${esc(SIM.part("weapon",o.cfg.weapon).name)}</small>
      <div class="ftrow"><span>battery ${ftBar(bat,bat<0.2?"lo":"")}</span><span>damage <span class="${lost>0.5?"broke":lost>0.15?"worn":"ok"}">${Math.round(lost*100)}%</span></span><span>hits landed <span class="readout">${o.stats.hits}</span></span></div>${st?`<div class="ftrow">${st}</div>`:""}</div>`;}).join("");
  const r=$("ftRes");if(r){const x=ftResult(F);r.textContent=x.t+(x.s?": "+x.s.charAt(0).toLowerCase()+x.s.slice(1):"");r.className="ftres "+x.cls;}
  const j=$("ftJudge");if(j)j.innerHTML=ftJudges(F);}
/* the judges' three scores, out of 100 between the teams, when the bell decided it */
function ftJudges(F){if(!F.over||!F.judge)return"";const sc=F.judge.scores,teams=Object.keys(sc),nm=k=>{const o=F.bots.find(b=>String(b.team)===k);return o.i===0?"You":esc(o.name);};
  const W=SIM.JUDGE_WEIGHTS,row=(lbl,key,max)=>`<tr><th scope="row">${lbl}${max?` <small>/${max}</small>`:""}</th>${teams.map(k=>`<td class="readout">${sc[k][key].toFixed(1)}<span class="jbar" aria-hidden="true"><i style="width:${Math.round(Math.max(0,Math.min(1,sc[k][key]/(max||100)))*100)}%;background:${ftTeamCol(F.bots.find(b=>String(b.team)===k))}"></i></span></td>`).join("")}</tr>`;
  return`<table class="ftjudge"><caption>The judges</caption><thead><tr><th></th>${teams.map(k=>`<th scope="col">${nm(k)}</th>`).join("")}</tr></thead><tbody>
    ${row("Damage","damage",W.damage*100)}${row("Aggression","aggression",W.aggression*100)}${row("Control","control",W.control*100)}${row("Total","total",0)}</tbody></table>`;}
const FT_HOLD=SIM.FIGHT.holdMaxS;
const ftT=t=>{t=Math.round(t);return`${Math.floor(t/60)}:${String(t%60).padStart(2,"0")}`;};

/* ---- the log in words ---- */
function ftName(F,i,poss){if(i==null||i<0)return poss?"the":"the arena";const o=F.bots[i];return o.i===0?(poss?"your":"you"):esc(poss?o.name+"'s":o.name);}
const ftCap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const FT_FACE={front:"front",back:"rear",left:"left side",right:"right side",top:"top"};
function ftParts(F,v,x){return(x||[]).map(p=>`${esc(SIM.benchPartName(F.bots[v].b,p[0]))} ${p[2]?'<span class="broke">destroyed</span>':`−${Math.round(p[1])} J`}`).join(", ");}
function ftLine(F,e){const a=e.a,v=e.v,N=(i,p)=>ftName(F,i,p),J=x=>`<span class="readout">${Math.round(x)} J</span>`,
    V=(i,three,two)=>i===0?two:three;   // "you hit", "Wedge hits"
  switch(e.k){
    case"hit":case"grind":{const plate=e.pb?` · ${N(v,1)} ${FT_FACE[e.f]} plate gives`:e.p>0.5?` · plate −${Math.round(e.p)} J`:"";
      return`${ftCap(N(a))} ${e.k==="grind"?V(a,"grinds","grind"):V(a,"hits","hit")} ${N(v,1)} ${FT_FACE[e.f]||e.f}: ${J(e.E)}${e.n>1?` <small>(${e.n} small hits)</small>`:""}${e.gl?" <small>(glancing)</small>":""}${e.bay?` <small>(into the open weapon bay${e.bay===2?" underneath":""})</small>`:""}${plate}${e.x?" · "+ftParts(F,v,e.x):""}`;}
    case"clash":return a<v?`${ftCap(N(a,1))} weapon and ${N(v,1)} clash: ${J(e.E)}. Both bots are thrown back and both weapons lose speed`:null;   // logged once each way
    case"ram":case"wall":return e.x||e.pb?`${e.k==="wall"?ftCap(N(v))+" "+V(v,"slams","slam")+" into the wall":"Hard knock on "+N(v,1)+" "+FT_FACE[e.f]}: ${J(e.E)}${e.x?" · "+ftParts(F,v,e.x):""}`:null;
    case"under":return`${ftCap(N(a))} ${V(a,"gets","get")} under ${N(v)}`;
    case"flip":return v<0?`${ftCap(N(a))} ${V(a,"fires and misses","fire and miss")}`:e.heavy?`${ftCap(N(a))} can't lift ${N(v)}: too heavy`:`${ftCap(N(a))} ${V(a,"flips","flip")} ${N(v)} ${Math.round(e.h*100)} cm up`;
    case"lift":return`${ftCap(N(a))} ${V(a,"lifts","lift")} ${N(v)}`;
    case"drop":return e.h!=null?`${ftCap(N(a))} ${V(a,"drops","drop")} ${N(v)} from ${Math.max(1,Math.round(e.h*100))} cm up${e.r?` (${FT_HOLD} s hold limit)`:""}`   // 0.1.65: a clamp and lift lets go
      :`${ftCap(N(a))} ${V(a,"lets","let")} ${N(v)} down (${FT_HOLD} s hold limit)`;
    case"release":return`${ftCap(N(a))} ${V(a,"backs","back")} off ${N(v)} (${FT_HOLD} s pin limit)`;
    case"slip":return e.rim?`${ftCap(N(a,1))} ${({flip:"flipper",kick:"kicker",grab:"jaw",lift:"lifter"})[e.w]||"lip"} skates off ${N(v,1)} rim`:null;   // 0.1.66: a saucer
    case"fire":return`${ftCap(N(a))} ${V(a,"lights","light")} ${a===0?"your":"its"} ${F.bots[a].b.flame&&F.bots[a].b.flame.src==="front"?"nozzle":"flamethrower"}${v>=0?" on "+N(v):""}`;   // 0.1.66
    case"burn":return e.x?`The flame burns ${N(v,1)} ${FT_FACE[e.f]||e.f||"armour"} · ${ftParts(F,v,e.x)}`:null;   // only when it costs a part
    case"tip":return`${ftCap(N(a))} ${V(a,"tips","tip")} ${N(v)} ${e.inv?"over":"off the lifter"}`;
    case"inv":return e.inv?`${ftCap(N(v))} ${V(v,"lands","land")} upside down`:`${ftCap(N(v))} ${V(v,"lands","land")} back on ${v===0?"your":"its"} wheels`;
    case"land":{const x=e.x||[],tot=x.reduce((q,p)=>q+p[1],0),dead=x.filter(p=>p[2]);if(!dead.length&&tot<2*F.M.mass)return null;
      return`${e.n>1?"Hard landings":"Hard landing"} for ${N(v)}: ${J(tot)} into ${e.inv?"the top":"the wheels and drive"}${dead.length?" · "+dead.map(p=>`${esc(SIM.benchPartName(F.bots[v].b,p[0]))} <span class="broke">destroyed</span>`).join(", "):""}`;}
    case"right":return`${ftCap(N(v))} ${V(v,"self-rights","self-right")}`;
    case"heat":return`${ftCap(N(v,1))} ${e.what==="drive"?"drive motors":"weapon motor"} overheat: half power until they cool`;
    case"self":return e.what==="sync"?`${ftCap(N(v,1))} meltybrain loses its sync on the hit: it wobbles for a second while it finds its heading again`:e.what==="flip"?`${ftCap(N(v))} ${V(v,"throws itself","throw yourself")} over on the recoil`:e.what==="bent"?`${ftCap(N(v,1))} disc bends on that ${J(e.E)} hit: half the energy from now on`:`${ftCap(N(v,1))} weapon shaft shears!`;
    case"fail":{const P=N(v,1);switch(e.what){
      case"part":return e.key==="weapon"?null:`${ftCap(P)} ${esc(SIM.benchPartName(F.bots[v].b,e.key))} is <span class="broke">destroyed</span>`;
      case"side":return`${ftCap(P)} ${e.side} side is out`;
      case"esc":return`A speed controller in ${P} bot dies: the ${e.side} side is out`;
      case"shock":return`That hit shakes ${P} electronics loose`;
      case"smoke":return`${ftCap(P)} battery is smoking: power down`;
      case"cell":return`${ftCap(P)} battery is gone, but the failsafe keeps one cell going`;
      case"dead":return`${ftCap(N(v))} ${V(v,"is","are")} <span class="broke">dead</span> (${e.why==="battery"?"battery":e.why==="electronics"?"speed controllers":"chassis broken"})`;
      case"motor":return`${ftCap(P)} weapon motor dies`;
      case"weapon":return`${ftCap(P)} weapon is <span class="broke">wrecked</span>`;
      case"righter":return`${ftCap(N(v))} can't self-right any more`;
      case"bend":return`${ftCap(P)} ${e.side} wheels are <span class="worn">bent</span>: it pulls to the ${e.side}`;
      case"crumple":return`${ftCap(P)} ${FT_FACE[e.f]} plate has <span class="worn">crumpled</span>: it soaks up less`;
      case"flex":return`${ftCap(P)} chassis is flexing: the armour soaks up less`;
      case"flat":return`${ftCap(P)} battery is flat`;}
      return null;}
    case"ko":return`${ftCap(N(v))} ${V(v,"is","are")} <span class="broke">counted out</span>`;
    case"pit":return`${ftCap(N(v))} ${V(v,"goes","go")} into the pit`;
    case"pitopen":return"The pit opens";
    case"haz":{if(e.what==="flame")return e.n?`The flames catch ${N(v)}${e.x?" · "+ftParts(F,v,e.x):""}`:null;   // one line a burn, not one a lick
      const what=e.what==="pusher"?`The wall pusher shoves ${N(v)}`:`The floor spinner throws ${N(v)}`;
      return`${what}: ${J(e.E)}${e.x?" · "+ftParts(F,v,e.x):""}`;}
    case"end":return e.why==="judges"||e.why==="draw"?`Time: it goes to the judges${e.j&&e.j[0]?` · you ${Math.round(e.j[0].total)}, ${esc(F.bots[1].name)} ${Math.round((e.j[1]||{}).total||0)}`:""}`:null;}
  return null;}
function ftLog(F){const el=$("ftLog");if(!F||!el)return;const L=F.log;el.innerHTML="";let html="";
  for(let n=0;n<L.length;n++){const s=ftLine(F,L[n]);if(s)html+=`<li data-n="${n}"><span class="ftt">${L[n].t.toFixed(1)}</span>${s}</li>`;}
  el.innerHTML=html;FT.logN=L.length;}

/* ---- the tab ---- */
/* The tab is five short pages behind a strip (0.1.43; School from 0.1.47): Spar, Daily, School, Highlights, Codes (FT.sub). A shown result sits
   under the page it came from; ftExit picks that page when a fight ends. On Spar the pickers are rows that open one
   at a time (FT.open), like the Build tab's, and the Fight bar stays pinned at the bottom of the panel. */
const FT_SUBS=[["spar","Spar"],["daily","Daily"],["school","School"],["reel","Highlights"],["codes","Codes"]];
function ftResSub(){return FT.ext?FT.ext.kind==="daily"?"daily":FT.ext.kind==="code"?"codes":FT.ext.kind==="school"?"school":"spar":"spar";}
function ftRow(id,t,sum,body){const o=FT.open===id;return`<div class="acc${o?" open":""}" data-ftrow="${id}"><button type="button" class="acch" aria-expanded="${o}"><span class="t">${t}</span><span class="sum" data-ftsum="${id}">${sum}</span><span class="chev"></span></button><div class="accb">${body}</div></div>`;}
/* what each closed row says, and the Fight bar's two lines */
function ftSum(id){const cls=bCls(),c=SIM.CLASSES[cls];
  if(id==="opp"){const o=ftOpp(cls);return esc(o.name);}
  if(id==="format")return FT.mode==="bo3"?"Best of three · "+esc(PIT_KITS[FT.kit].name.toLowerCase()):FT.mode==="rumble"?"Rumble · four bots":"One on one";
  if(id==="arena")return esc(SIM.ARENAS[FT.arena==="auto"?c.arenaId:FT.arena].name);
  if(id==="driver")return FT.style==="you"?"You drive":(FT.style==="auto"?"AI: auto":"AI: "+esc(SIM.AI_STYLES[FT.style].name.toLowerCase()))+" · "+FT.speed+"×";
  return"";}
function ftBarName(){const cls=bCls();return`${esc(lvBotName(cls))} vs ${ftSum("opp")}`;}
function ftBarText(){const cls=bCls();return`<b>${esc(lvBotName(cls))} vs ${ftSum("opp")}</b>${ftSum("format")} · ${ftSum("arena")}${FT.style==="you"?"":" · AI drives"}`;}
function ftSums(){document.querySelectorAll("#ftBody [data-ftsum]").forEach(x=>{x.innerHTML=ftSum(x.dataset.ftsum);});const b=$("ftBarT");if(b)b.innerHTML=ftBarText();const m=$("ftMatch");if(m)m.outerHTML=ftMatchHtml(bCls());}
function ftRender(){const el=$("ftBody");if(!el)return;ftVoiceLoad();const bot=bBot(),cls=bCls(),c=SIM.CLASSES[cls];
  if(!FT_SUBS.some(x=>x[0]===FT.sub))FT.sub="spar";
  const sub=FT.sub,ext=!!(FT.ext&&ftShown());
  const D=dlState(),nav=subNav("ftSub","ftsub",FT_SUBS.map(x=>x[0]==="daily"&&D.last!==dlDay()?[x[0],x[1]+'<i class="dot" aria-hidden="true"></i><span class="vh"> (not fought today)</span>']:x),sub,"Fight");
  const chips=`<div class="seg bncls" role="group" aria-label="Weight class">${SIM.CLASS_IDS.map(id=>`<button type="button" data-ftcls="${id}" class="${id===cls?"on":""}" aria-pressed="${id===cls}">${SIM.CLASSES[id].name.replace("weight","")}</button>`).join("")}</div>`;
  if(!bot.cfg&&!ext){FT.F=null;FT.rounds=[];FT.bout=null;}
  if(bot.cfg){const R0=ftShown()||FT.F;if(R0&&!FT.on&&!FT.ext&&(R0.cls!==cls||FT.sig!==bnSig(bot.cfg))){FT.F=null;FT.rounds=[];FT.bout=null;}}   // a refit ends the old fight
  const R=ftShown(),res=R&&ftResSub()===sub&&sub!=="school"?ftResHtml(R):"";   // a drill's result is a line in its own row (app/school.js)
  let h="";
  if(sub==="daily")h=dlCard()+res;
  else if(sub==="school")h=scCard();
  else if(sub==="reel")h=rlCard();
  else if(sub==="codes")h=rcCard()+res;
  else if(!bot.cfg)h=chips+`<div class="card empty"><svg viewBox="0 0 24 24" aria-hidden="true">${EMPTY_ICON.tools}</svg><h3>Nothing fitted in the ${c.name} yet</h3><p>A fight uses the bot you've fitted, not the draft on the Build tab. Fit the draft first.</p>
    <div class="row"><button type="button" class="btn pri" data-ft="fit">Fit the draft</button><button type="button" class="btn" data-ft="build">Open Build</button></div></div>`+res;
  else{const drafted=!(bot.draft&&bnSig(bot.draft)===bnSig(bot.cfg)),you=FT.style==="you";
    h=chips+`${drafted?'<p class="hint ftnote">Your draft on the Build tab has changes that aren\'t fitted. The fight uses what\'s fitted. <button type="button" class="lnk" data-ft="build">Open Build</button></p>':""}
    ${ftMatchHtml(cls)}
    ${ftRow("opp","Opponent",ftSum("opp"),ftPicker(cls))}
    ${ftRow("format","Format",ftSum("format"),`<div class="field">${segHtml("ftMode","ftmode",[["duel","One on one"],["bo3","Best of three","pit between"],["rumble","Rumble","four bots"]],FT.mode)}</div>
      <div class="field" id="ftKitF"${FT.mode==="bo3"?"":" hidden"}><span class="lbl">Pit kit</span>${ftChips("ftkit","Pit kit",Object.keys(PIT_KITS).map(k=>[k,esc(PIT_KITS[k].name)]),FT.kit)}
      <p class="hint" id="ftKitLine">${ftKitLine()}</p></div>`)}
    ${ftRow("arena","Arena",ftSum("arena"),`<div class="field">${ftChips("ftarena","Arena",[["auto",`${esc(SIM.ARENAS[c.arenaId].name)} <small>(class)</small>`]].concat(SIM.ARENA_IDS.filter(id=>id!==c.arenaId).map(id=>[id,esc(SIM.ARENAS[id].name)])),FT.arena)}</div>`)}
    ${ftRow("driver","Driver",ftSum("driver"),`<div class="field">${ftChips("ftstyle","Driver",[["you","You drive"],["auto",`AI: auto <small>(${esc(SIM.AI_STYLES[ftAuto(bot.cfg,cls)].name.toLowerCase())})</small>`]].concat(SIM.AI_STYLE_IDS.map(id=>[id,"AI: "+esc(SIM.AI_STYLES[id].name.toLowerCase())])),FT.style)}
      <p class="hint" id="ftDrvHint">${ftDrvHint()}</p></div>
      <div class="field" id="ftSpeedF"${you?" hidden":""}><span class="lbl">Speed</span>${segHtml("ftSpeed","ftspeed",[["1","1×"],["2","2×"],["4","4×"]],String(FT.speed))}</div>`)}
    <div class="fitbar gobar"><span class="ft" id="ftBarT">${ftBarText()}</span><button type="button" class="btn sm" data-ft="chopp" aria-label="Change opponent">Change</button><button type="button" class="btn pri" data-ft="go">Fight</button></div>
    <p class="hint ftnote">Sparring is free practice: fresh every time, and the repair bill is shown, never charged.</p>
    ${res}`;}
  el.innerHTML=nav+ftEvCard()+h;
  if(res)ftResPost(R);}
/* ---- the matchup card (UI round two, release D, 0.1.61; docs/SCRAPLINE-UI-PLAN.md section 7) ----
   Above the Spar rows: the two corners (badge, bot, team, weapon, weight), the tale of the tape, the last meeting and at
   most one line of advice. Your side of the tape is sheetNum (a bench reading where the test has run, tagged Bench);
   their side is dashes until S.met has a meeting with them, then evalBuild of their build. Hit energy is the energy the
   weapon stores on both sides, so the two numbers are the same measurement. A bar each side meets in the middle, scaled
   to the larger number; a row in words has none. In a rumble the card is the picked opponent, with "and two more".
   - MATCH_ROWS: [sheet row id, label, their number from evalBuild (null: none), format]
   - MATCH_ADVICE: first match wins: {test (the bench test the button opens), when(me, them, done), text(me, them)};
     me and them are {b, wt (weapon type), wn (weapon name)}; done is the list of bench tests run on the fitted bot. */
const MATCH_ROWS=[
  ["speed","Top speed",b=>b.driveSpeed,v=>sh2(v)+" m/s"],
  ["hit","Hit energy",b=>b.weapon.energyJ>=1&&b.weapon.type!=="flame"?b.weapon.energyJ:null,v=>sh0(v)+" J"],
  ["runtime","Runtime",b=>b.runtimeS==null||!isFinite(b.runtimeS)?null:b.runtimeS,v=>sh0(v)+" s"],
  ["weak","Weakest face",b=>FACE_LBL[b.weakestFace],null]];
const MATCH_NONE={hit:b=>b.weapon.type==="none"?"no weapon":b.weapon.type==="flame"?"a flame":"no spinner",runtime:()=>"no limit"};
const MATCH_ADVICE=[
  {test:"gauge",when:(me,th,done)=>["wedge","lifter","flipper"].indexOf(th.wt)>=0&&done.indexOf("gauge")<0,
    text:(me,th)=>`<b>Front edge not gauged.</b> ${Math.round(me.b.height.frontEdgeMm*10)/10} mm on the sheet, and they run a ${esc(th.wn)}.`},
  {test:"impact",when:(me,th,done)=>th.wt==="spinner"&&done.indexOf("impact")<0,
    text:(me,th)=>`<b>Armour not tested.</b> They run a ${esc(th.wn)}, and the sheet says your weakest face is the ${esc(FACE_LBL[me.b.weakestFace].toLowerCase())}.`},
  {test:"endurance",when:me=>me.b.runtimeS!=null&&isFinite(me.b.runtimeS)&&me.b.runtimeS<SIM.FIGHT.roundS,
    text:me=>`<b>The battery won't last the round.</b> ${sh0(me.b.runtimeS)} s on the sheet, and a round is ${SIM.FIGHT.roundS} s.`}];
const MATCH_WHY={ko:"by knockout",pit:"into the pit",judges:"on the judges",forfeit:"by forfeit",draw:"a draw"};
function ftMatchHtml(cls){const bot=S.bots[cls];if(!bot||!bot.cfg)return"";
  const o=ftOpp(cls),mine=lvMine(),mb=bnBuild(bot.cfg).b,tb=SIM.evalBuild(o.cfg),met=metGet(cls,metOppId(o)),done=bnDone(bot);
  const wp=cfg=>SIM.part("weapon",cfg.weapon),g=b=>Math.round(b.totalG).toLocaleString("en-GB")+" g";
  const corner=(L,name,team,cfg,b,extra,r)=>`<div class="mc${r?" r":""}">${L?lvBadge(L,36,"in"):""}<b>${esc(name)}</b>${team?`<small>${esc(team)}</small>`:""}<small>${esc(wp(cfg).name)}${extra?" · "+extra:""}</small><span class="readout">${g(b)}</span></div>`;
  const colA=mine.main||"var(--acc)",colB=o.livery&&o.livery.main?o.livery.main:"var(--dim)";
  const rows=MATCH_ROWS.map(([id,label,get,fmt])=>{
    let a,at,tag=false;
    if(id==="hit"){a=get(mb);at=a==null?MATCH_NONE.hit(mb):fmt(a);}
    else{const n=sheetNum(cls,id);a=n?n.v:null;tag=!!(n&&n.bench);at=n?(typeof n.v==="string"?n.v.split(",")[0]:n.v==null?"–":n.text):"–";if(typeof a!=="number")a=null;}
    let t=null,tt="–";if(met){const v=get(tb);if(typeof v==="number"){t=v;tt=fmt(v);}else tt=v==null?(MATCH_NONE[id]?MATCH_NONE[id](tb):"–"):v;}
    const mx=Math.max(a||0,t||0),bar=fmt&&met&&mx>0?`<span class="mbar" aria-hidden="true"><i style="width:${Math.round((a||0)/mx*50)}%;background:${colA}"></i><i style="width:${Math.round((t||0)/mx*50)}%;background:${colB}"></i></span>`:"";
    return`<tr><td class="mono">${esc(at)}${tag?'<small>Bench</small>':""}</td><th scope="row">${label}${bar}</th><td class="mono">${esc(tt)}</td></tr>`;}).join("");
  let last="";
  if(met){const l=met.last,sc=l.you!=null&&l.them!=null?`<span class="readout">${l.you.toFixed(1)} to ${l.them.toFixed(1)}</span>, `:"",R=ftShown(),
      shown=R&&!FT.ext&&!(FT.bout&&FT.bout.ev)&&FT.oppKey===metOppId(o)&&R.bots.length===2&&R.cls===cls;
    last=`<div class="mlast"><p><b>Last meeting</b> <span class="${l.won===true?"ok":l.won===false?"broke":""}">${l.won===true?"Won":l.won===false?"Lost":"Drew"}</span> ${sc}${MATCH_WHY[l.why]||"on the judges"} · ${met.w|0} won, ${met.l|0} lost</p>${shown?'<button type="button" class="btn sm" data-ft="pm">Post-mortem</button>':""}</div>`;}
  const me={b:mb,wt:wp(bot.cfg).type,wn:wp(bot.cfg).name.toLowerCase()},th={b:tb,wt:wp(o.cfg).type,wn:wp(o.cfg).name.toLowerCase()};
  const ad=MATCH_ADVICE.find(x=>x.when(me,th,done));let adv="";
  if(ad){const t=SIM.BENCH_TESTS.find(x=>x.id===ad.test),h=bnHours([ad.test]);
    adv=`<div class="madv"><p>${ad.text(me,th)}</p>${done.indexOf(ad.test)<0?`<button type="button" class="btn sm" data-ft="test" data-test="${ad.test}" aria-label="Open the Bench at the ${esc(t.name.toLowerCase())}">${esc(t.name)} · ${h?h+" h":"free"}</button>`:""}</div>`;}
  return`<div class="card match" id="ftMatch"><h3 class="vh">The matchup</h3>
    <div class="mtop">${corner(mine,lvBotName(cls),mine.name,bot.cfg,mb,"",false)}<span class="mvs" aria-hidden="true">VS</span>${corner(o.livery,o.name,o.livery?o.livery.name:"",o.cfg,tb,o.op?"drives "+esc(SIM.AI_STYLES[o.driver.style].name.toLowerCase()):"",true)}</div>
    ${FT.mode==="rumble"?'<p class="mmore">and two more, drawn at the bell</p>':""}
    <table class="mtape"><caption>Tale of the tape <small>your side: bench readings where a test has run</small></caption>
      <thead class="vh"><tr><th scope="col">You</th><td></td><th scope="col">${esc(o.name)}</th></tr></thead><tbody>${rows}</tbody></table>
    ${met?"":'<p class="mmore">Fight them once to see their numbers.</p>'}${last}${adv}</div>`;}
/* the shown fight's result, post-mortem and log (a spar, a daily round or a pasted replay code) */
function ftResHtml(R){const h=FT.ext?FT.ext.kind==="daily"?"Daily challenge":FT.ext.kind==="bench"?"Bench: the test dummy":"From a replay code":FT.bout?(FT.bout.ev?"Your career fight":"The bout"):"Last fight";
  return`<div class="card" id="ftResCard"><h3>${h}</h3>${ftBoutHtml()}<p class="ftres" id="ftRes" role="status"></p><div id="ftJudge"></div><div id="ftHud"></div></div>
    ${rpHtml(R)}
    <div class="card"><h3>Fight log</h3><ol class="ftlog" id="ftLog" aria-label="Fight log"></ol></div>`;}
function ftResPost(R){ftHud(R);ftLog(R);rpDraw(R);ftVoicePm(R);}
/* while a career event is on: the way back to it */
function ftEvCard(){const c=S.career;if(!crOn()||!(c.day||CR.end))return"";const nm=c.day?crEv(c.day.ev).name:CR.end.name;
  return`<div class="card crback"><h3>${esc(nm)}</h3><p>${c.day?"You're at an event.":"The event is over."} Sparring here is free practice and changes nothing.</p><div class="row"><button type="button" class="btn pri" data-ft="career">Back to the event</button></div></div>`;}
function ftKitLine(){const k=PIT_KITS[FT.kit],c=SIM.CLASSES[bCls()];return`${esc(k.line)} Free when sparring; ${fmt$(Math.round(k.price*c.prizeScale))} at a career event.`;}
/* the bout's score, the pit work between rounds, and a chip per round to look at */
function ftBoutHtml(){const B=FT.bout,n=FT.rounds.length;let h="";
  if(B&&n&&B.banner)h+=`<p class="ftres ${B.banner.cls||""}">${esc(B.banner.t)}</p>`;   // an event bout: the career's own line (rumbles and tag count by team)
  else if(B&&n){const w=ftBoutWinner(B),opp=FT.rounds[0].F.bots[1].name;
    h+=`<p class="ftres ${B.over&&!B.stopped?w===0?"ok":w==null?"":"broke":""}">${B.stopped||!B.over?"Bout stopped":w==null?"Bout drawn":w===0?"You win the bout":esc(opp)+" wins the bout"} <span class="readout">${B.wins[0]||0}–${B.wins[1]||0}</span></p>`;
    if(B.pits.length)h+=`<ul class="ftpits">${B.pits.map((p,i)=>`<li>Pit ${i+1}: you ${p.mine.length?p.mine.map(x=>PIT_NAMES[x.kind].toLowerCase()).join(", "):"fixed nothing"}${p.lost?` <span class="worn">(the ${PIT_NAMES[p.lost.kind].toLowerCase()} wasn't finished)</span>`:""} · their crew ${p.theirs.length?p.theirs.map(x=>PIT_NAMES[x.kind].toLowerCase()).join(", "):"nothing"}</li>`).join("")}</ul>`;}
  if(n>1)h+=`<div class="seg ftrounds" role="group" aria-label="Round">${FT.rounds.map((r,i)=>`<button type="button" data-ftrv="${i}" class="${i===FT.rv?"on":""}" aria-pressed="${i===FT.rv}">Round ${i+1}</button>`).join("")}</div>`;
  return h;}
function ftDrvHint(){if(FT.style!=="you")return"The AI drives your bot; you watch.";
  return ST().controls==="tactical"?"Tactical controls: tap the floor to drive there, tap them to attack, tap your bot to back off. Change it in Settings.":"Direct controls: a stick under your left thumb, the weapon button under your right. "+(ST().stick==="seat"?"The stick steers from the bot's seat: up drives toward its front.":"Push the stick the way you want to go and the bot turns and drives there.")+" Change it in Settings.";}
/* chip rows (wrap on a phone): [[value, label html]] */
function ftChips(attr,label,items,cur){return`<div class="ftopp" role="group" aria-label="${label}">${items.map(it=>`<button type="button" data-${attr}="${it[0]}" class="${it[0]===cur?"on":""}" aria-pressed="${it[0]===cur}">${it[1]}</button>`).join("")}</div>`;}
function ftPicker(cls){const ops=SIM.OPPONENTS.filter(o=>o.cls===cls),cur=ftOpp(cls);
  return`<div class="field"><span class="lbl">Opponent</span>${ops.length?ftChips("ftopp","Named opponents",ops.map(o=>[o.id,esc(o.name)]),cur.id):""}
    ${ftChips("ftopp","Club regulars",SIM.TEST_BUILDS.map(t=>[t.id,`${esc(lvOppName("tb:"+t.id,t.name))} <small>${esc(t.name.toLowerCase())}</small>`]),cur.id)}
    <p class="hint" id="ftOppLine">${ftOppLine(cur)}</p></div>`;}
function ftOppLine(o){const tm=o.livery?`${lvBadge(o.livery,22,"in")}<b>${esc(o.name)}</b> · ${esc(o.livery.name)}`:`<b>${esc(o.name)}</b>`;
  if(!o.op)return`${tm}. A club regular's take on the ${esc(SIM.TEST_BUILDS.find(t=>t.id===o.id).name.toLowerCase())} test build, driven ${esc(SIM.AI_STYLES[SIM.autoStyle(SIM.evalBuild(o.cfg),ftArena(o.cfg.cls)) ].name.toLowerCase())}.`;
  const v=WORLD.venues[o.op.from];return`${tm}${v?` · ${esc(v.name)}`:""} · ${esc(SIM.part("weapon",o.cfg.weapon).name.toLowerCase())}, drives ${esc(SIM.AI_STYLES[o.driver.style].name.toLowerCase())}. ${esc(o.op.line)}`;}
function ftClick(e){const t=e.target;let x;
  if((x=t.closest("[data-ftsub]"))){FT.sub=x.dataset.ftsub;ftRender();$("panel").scrollTop=0;pageIn($("ftBody"));return;}
  if((x=t.closest("[data-ftrow]>.acch"))){const id=x.parentNode.dataset.ftrow,was=FT.open===id;FT.open=was?null:id;
    document.querySelectorAll("#ftBody [data-ftrow]").forEach(r=>{const o=r.dataset.ftrow===FT.open;r.classList.toggle("open",o);r.querySelector(".acch").setAttribute("aria-expanded",o);});
    if(!was){const P=$("panel"),top=x.getBoundingClientRect().top-P.getBoundingClientRect().top;if(top<0||top>P.clientHeight*0.5)P.scrollTo({top:P.scrollTop+top-64,behavior:document.documentElement.classList.contains("reduce")?"auto":"smooth"});}
    return;}
  if((x=t.closest("[data-ft]"))){const a=x.dataset.ft;
    if(a==="go")ftStart();
    else if(a==="chopp"){FT.open="opp";document.querySelectorAll("#ftBody [data-ftrow]").forEach(r=>{const o=r.dataset.ftrow===FT.open;r.classList.toggle("open",o);r.querySelector(".acch").setAttribute("aria-expanded",o);});
      const r=document.querySelector('#ftBody [data-ftrow="opp"]');if(r){r.scrollIntoView({block:"start",behavior:"auto"});r.querySelector(".acch").focus({preventScroll:true});}}
    else if(a==="pm"){const c=$("rpCard");if(c)c.scrollIntoView({block:"start",behavior:"auto"});}
    else if(a==="replay")ftReplay(FT.rv);
    else if(a==="build")showTab("build");
    else if(a==="rcode")rcShareOpen();
    else if(a==="test"){const id=x.dataset.test,R=ftShown();if(R&&R.cls)ST().buildCls=R.cls;BN.pick=[id];showTab("bench");const c=document.querySelector(`#bnBody [data-test="${id}"]`);if(c)c.scrollIntoView({block:"start",behavior:"auto"});}
    else if(a==="fix"){const id=x.dataset.sec;B.open={[id]:true};B.page="parts";B.pageCls=bCls();showTab("build");requestAnimationFrame(()=>{const r=document.querySelector(`#bRows [data-sec="${id}"]`);if(r){const P=$("panel"),bar=$("bwBar");P.scrollTo({top:P.scrollTop+r.getBoundingClientRect().top-(bar?bar.getBoundingClientRect().bottom:P.getBoundingClientRect().top)-8,behavior:document.documentElement.classList.contains("reduce")?"auto":"smooth"});const h=r.querySelector(".acch");if(h)h.focus({preventScroll:true});}});}
    else if(a==="career"){CR.sub="week";showTab("career");}
    else if(a==="fit"){const r=bEval();if(!r.valid){toast(r.totalG>r.limitG?"The draft is over the limit: fix it on the Build tab":"The draft can't be fitted: see the Build tab");return;}bFitOpen();}
    return;}
  if((x=t.closest("[data-ftcls]"))){ST().buildCls=x.dataset.ftcls;B.sel=null;B.delKey=null;FT.F=null;FT.rounds=[];FT.bout=null;FT.ext=null;save();ftRender();visBot();return;}
  if((x=t.closest("[data-ftopp]"))){FT.opp=x.dataset.ftopp;ftOn("ftopp",x);const l=$("ftOppLine");if(l)l.innerHTML=ftOppLine(ftOpp(bCls()));ftSums();return;}
  if((x=t.closest("[data-ftarena]"))){FT.arena=x.dataset.ftarena;ftRender();return;}
  if((x=t.closest("[data-ftstyle]"))){FT.style=x.dataset.ftstyle;ftOn("ftstyle",x);const s=$("ftSpeedF");if(s)s.hidden=FT.style==="you";const h=$("ftDrvHint");if(h)h.textContent=ftDrvHint();ftSums();return;}
  if((x=t.closest("[data-ftmode]"))){FT.mode=x.dataset.ftmode;ftSeg("ftMode",x);const k=$("ftKitF");if(k)k.hidden=FT.mode!=="bo3";ftSums();return;}
  if((x=t.closest("[data-ftkit]"))){FT.kit=x.dataset.ftkit;ftOn("ftkit",x);const l=$("ftKitLine");if(l)l.innerHTML=ftKitLine();ftSums();return;}
  if((x=t.closest("[data-ftrv]"))){FT.rv=+x.dataset.ftrv;ftRender();const c=$("ftResCard");if(c)c.scrollIntoView({block:"start"});return;}
  if((x=t.closest("[data-rpcopy]"))){const R=ftShown();if(R)rpCopy(R,+x.dataset.rpcopy);return;}
  if((x=t.closest("[data-ftspeed]"))){FT.speed=+x.dataset.ftspeed;ftSeg("ftSpeed",x);ftSums();return;}}
function ftOn(attr,b){document.querySelectorAll(`[data-${attr}]`).forEach(x=>{const on=x===b;x.classList.toggle("on",on);x.setAttribute("aria-pressed",on);});}
function ftSeg(id,b){$(id).querySelectorAll("button").forEach(x=>{const on=x===b;x.classList.toggle("on",on);x.setAttribute("aria-pressed",on);});}
TAB_RENDER.fight=function(){
  if(!ftRender.bound){ftRender.bound=true;$("tab-fight").addEventListener("click",ftClick);
    let rt=0;window.addEventListener("resize",()=>{clearTimeout(rt);rt=setTimeout(()=>{if(FT.on)ftInsets();if(FT.on&&FT.view2d&&FT.F)DEBUGVIEW.draw($("fCv"),FT.F,FT.flashes,performance.now());},150);});}
  ftRender();};
