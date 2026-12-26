/* ===================== app/feel.js: the moments that matter in a fight (0.1.79) =====================
   What the driver should feel, laid over the fight by app/fight.js. Looks, sound and timing only: the sim is never
   touched, so a fight, its replay and its result are the same with or without this file.
     the finish    a stamp (Knockout, In the pit, Time) and a wash of colour the moment a fight ends, held for a beat
                   before the result card (FEEL.beat), a knockout or the pit from ringside (V.run.ring, vis/cam.js). The result itself is already recorded: only the card waits, and a tap
                   brings it now. Off for a replay, a drill and a stopped fight.
     the count-out the last FEEL.countS seconds of a bot being counted out, big under the bot cards, with a drum on each
     the last ten  the round clock turns red and ticks
     torn off      a weapon, wheel or plate destroyed gets a line ("Their weapon is out") and, in a live fight, the
                   picture stops dead for FEEL.stopMs
     coaching      the tutorial's two fights: one line at a time that waits for you to do it (FL_COACH, FL_COACH2)
   Motion reduced: no stop, no shake, and the stamp and the count fade in instead of landing. */
const FEEL={beat:{ko:1500,pit:1500,judges:800,draw:800},countS:5,lastS:10,stopMs:90,callMs:1500,callGap:900,coachS:2};
const FL={stopT:0,callT:0,cnt:"",tick:0,coach:-1,coachT:-9,t:0};
function flReset(){clearTimeout(FL.t);Object.assign(FL,{stopT:0,callT:0,cnt:"",tick:0,coach:-1,coachT:-9,t:0});}
const flSnd=()=>ST().sound!==false;
const flLive=()=>!FT.rp||!!FT.watch;   // a watched sim plays like a live bout

/* the finish: stamps it and returns how long the card should wait (0: no beat) */
const flBeats=F=>FEEL.beat[F.reason]>0&&!F.drill&&flLive()&&FT.on&&!!$("fov");
function flFinish(F){if(!flBeats(F))return 0;const ms=FEEL.beat[F.reason],el=$("fov");
  const me=F.bots[0].team,win=F.winner==null?null:F.bots.find(o=>o.team===F.winner),mine=!!win&&win.team===me,big=F.reason==="ko"||F.reason==="pit";
  const d=document.createElement("div");d.className="fstamp "+(!big?"":mine?"won":"lost");d.setAttribute("aria-hidden","true");   // the card that follows says it to a screen reader
  d.innerHTML=`<b>${F.reason==="ko"?"Knockout":F.reason==="pit"?"In the pit":"Time"}</b><span>${big?esc(win.name)+" wins":"It goes to the judges"}</span>`;el.appendChild(d);
  if(big){const o=F.bots.filter(o=>!o.mini&&o.team!==F.winner&&o.out).sort((a,b)=>b.outAt-a.outAt)[0];
    if(o&&!FT.view2d)SCRAP_VIS.fx([{k:"finish",v:o.i}]);
    if(!FT.rp&&!reduced()&&window.SCRAP_VIS)SCRAP_VIS.setRun({ring:true});   // down to ringside for the finish; the next fight starts high again (ftEnter)
    if(!FT.rp)buzz(mine?[40,60,40,60,120]:[160]);}
  else if(!FT.rp)buzz([20,40,20]);
  return ms;}
function flClear(){const el=$("fov");if(el)el.querySelectorAll(".fstamp,.fcount,.fcall,.fcoach").forEach(x=>x.remove());}

/* a few times a second, from ftOverlay: the count-out, the last ten seconds and the coaching */
function flTick(F){const el=$("fov");if(!el)return;const run=!F.over&&!FT.paused&&!FT.hold&&!FT.tipHold;
  let o=null;if(!F.over)for(const b of F.bots)if(!b.mini&&!b.out&&b.immobileS>=F.rules.koS-FEEL.countS&&(!o||b.immobileS>o.immobileS))o=b;
  const n=o?Math.max(1,Math.ceil(F.rules.koS-o.immobileS)):0,key=o?o.i+":"+n:"";
  if(key!==FL.cnt){FL.cnt=key;const old=el.querySelector(".fcount");if(old)old.remove();
    if(o){const d=document.createElement("div");d.className="fcount"+(o.i===0?" me":"");d.setAttribute("aria-hidden","true");   // the bot's card has the same count as text
      d.innerHTML=`<b>${n}</b><span>${esc(o.name)} isn't moving</span>`;el.appendChild(d);
      if(run){if(flSnd())SCRAP_SOUND.drum(1-n/(FEEL.countS*2));if(o.i===0&&!FT.rp)buzz(18);}}}
  const left=F.rules.roundS-F.t,last=!F.drill&&!F.over&&left<=FEEL.lastS&&left>0,c=$("fClock");if(c)c.classList.toggle("last",last);
  if(last&&run&&Math.ceil(left)!==FL.tick){FL.tick=Math.ceil(left);if(flSnd())SCRAP_SOUND.tick();}
  if(TUT_ON&&!FT.rp)flCoach(F,run);}

/* parts torn off this frame ([{v, key}], from ftFeedback): the line names the one that matters most */
function flTorn(F,parts,now){if(!FT.on||F.over||!flLive())return;
  const rank=k=>k==="weapon"?0:/^wheel|^drive/.test(k)?1:k==="battery"||k==="electronics"?2:3,P=parts.filter(p=>!F.bots[p.v].mini).sort((a,b)=>rank(a.key)-rank(b.key))[0];if(!P)return;
  if(!FT.rp&&!reduced())FL.stopT=now+FEEL.stopMs;
  if(now-FL.callT<FEEL.callGap)return;FL.callT=now;const el=$("fov"),o=F.bots[P.v],mine=o.team===F.bots[0].team;if(!el)return;
  const old=el.querySelector(".fcall");if(old)old.remove();
  const d=document.createElement("div");d.className="fcall"+(mine?" me":"");d.setAttribute("aria-hidden","true");
  d.textContent=`${o.i===0?"Your":F.bots.filter(b=>!b.mini).length>2?o.name+"'s":"Their"} ${ftPartName(o.b,P.key).toLowerCase()} ${P.key==="electronics"?"are out":P.key.startsWith("armour_")?"is off":"is out"}`;
  el.appendChild(d);setTimeout(()=>d.remove(),FEEL.callMs);}

/* ---- the first fight, coached: each line waits for its done(F, me, them) and stays FEEL.coachS seconds at least, and doing a later one skips the earlier ---- */
const FL_COACH=[
  {x:()=>ST().controls==="tactical"?"Tap them to attack.":ST().stick==="seat"?"Push the stick up to drive toward your bot's front.":"Push the stick toward them.",
    done:(F,me)=>Math.hypot(me.x-FL.x0,me.y-FL.y0)>me.b.lengthM*2},
  {x:()=>"Get your front edge under them and keep pushing.",done:F=>F.log.some(e=>e.k==="under"&&e.a===0)},
  {x:()=>"You're under them: no grip. Now shove them into a wall.",done:(F,me,o)=>{const h=F.arena.half-Math.max(o.rad||0,me.rad||0)*1.4;return Math.max(Math.abs(o.x),Math.abs(o.y))>h&&Math.hypot(me.x-o.x,me.y-o.y)<(me.rad+o.rad)*1.3;}},
  {x:F=>F.arena.pit&&SIM.pitOpen(F)?"The pit is open. Push them in to win, and stay out of it yourself.":"That's how a wedge wins. Keep your front on them until the bell."}];
/* the second one, in the spinner you fitted (0.1.82.0) */
const flSpin=me=>me.b.weapon.omega>0?me.wp.om/me.b.weapon.omega:0;
const FL_COACH2=[
  {x:()=>"Your weapon is at the front. Drive it into them.",done:F=>F.log.some(e=>(e.k==="hit"||e.k==="clash")&&e.a===0)},
  {x:()=>"That's a hit. It slows your weapon, so let it get back up to speed.",done:(F,me)=>flSpin(me)>0.9},
  {x:F=>F.arena.pit&&SIM.pitOpen(F)?"The pit is open. Knock them in to win, and stay out of it yourself.":"Up to speed. Hit them again, and keep your rear turned away."}];
function flCoach(F,run){const el=$("fov"),me=F.bots[0],o=F.bots.find(b=>b.team!==me.team&&!b.mini);if(!el||!o)return;const L=me.b.weapon.type==="spinner"?FL_COACH2:FL_COACH;
  if(FL.coach<0){FL.coach=0;FL.coachT=F.t;FL.x0=me.x;FL.y0=me.y;}
  if(run&&F.t-FL.coachT>=FEEL.coachS)for(let i=L.length-2;i>=FL.coach;i--)if((L===FL_COACH||i===FL.coach)&&L[i].done(F,me,o)){FL.coach=i+1;FL.coachT=F.t;ftTips().drive=true;break;}   // you've driven it: the Before you drive card has nothing to add
  let d=el.querySelector(".fcoach");const tx=!run?"":L===FL_COACH2&&!CTL.wToggle?"Your weapon is off. Tap Weapon to switch it back on.":L[FL.coach].x(F);
  if(!tx){if(d)d.remove();return;}
  if(!d){d=document.createElement("p");d.className="fcoach";d.setAttribute("role","status");el.appendChild(d);}
  if(d.textContent!==tx){d.textContent=tx;d.classList.remove("new");void d.offsetWidth;d.classList.add("new");}}
