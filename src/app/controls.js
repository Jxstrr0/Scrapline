/* ===================== app/controls.js: driving =====================
   Turns thumbs, keys and gamepads into the sim's per-step input {throttle, steer, weapon, selfRight, slide} (throttle
   and steer -1..1; positive steer turns right). Nothing else drives the player's bot. With mecanum or swerve wheels
   (a wheel layout with strafe, 0.1.31) a Slide button shows: while it's held, steering slides sideways instead of
   turning (the sim's slide flag); Shift or Q on a keyboard, the left shoulder (LB) on a gamepad.
     direct     (Settings → Controls) a floating stick wherever the left thumb lands on the left half of the arena, a
                weapon button on the right (a spinner's says On or Off), and a self-right button above it while you're upside down. Left-handed
                swaps the sides. Spinners: the weapon button switches the disc on and off (on at the bell). Flippers and
                hammers fire on a press; a lifter lifts while it's held.
     tactical   tap the floor to drive there, tap the opponent to attack it, tap your own bot to back off. A small path
                follower turns the order into throttle and steer; attacking fires the weapon when the target is in reach.
     keyboard   W A S D or the arrow keys, space for the weapon, R to self-right (works alongside either scheme)
     gamepad    left stick, A (or the right trigger) for the weapon, Y or B to self-right
   Multi-touch: each control follows its own pointerId with setPointerCapture, so two thumbs never steal each other's input.
   ASSISTS (state.js) by driver skill apply to both schemes: auto-straighten (holds the heading when you aren't steering),
   turn damping (softens the steering, more at speed), and weapon auto-spin (a spinner spins up only when an enemy is
   near, saving battery). Settings → Driving assists turns them off. The level follows the career driver's skill (rookie,
   club, pro: TIME.levels by xp, PR 7); before the career it's the rookie's. PR 8's hired drivers have a fixed skill. */
const CTL={el:null,on:false,scheme:"direct",left:false,stick:null,wpn:null,wDown:false,wToggle:true,sr:false,slide:false,keys:{},order:null,steerS:0,stuck:null,free:null,slow:null,
  pads:false,lastPick:0};
function ctlAssist(){return ST().assists===false?ASSISTS.off:ASSISTS[CTL.skill||crLevel()]||ASSISTS.rookie;}   // crLevel: the career driver's level (app/career.js), the rookie's before the career
/* build the overlay inside the arena view; the Fight tab calls it when a fight starts with you driving */
function ctlMount(host){ctlUnmount();CTL.scheme=ST().controls==="tactical"?"tactical":"direct";CTL.left=!!ST().leftHanded;
  CTL.stick=null;CTL.wpn=null;CTL.wDown=false;CTL.wPress=false;CTL.wToggle=true;CTL.sr=false;CTL.slide=false;CTL.last=null;CTL.order=null;CTL.steerS=0;CTL.keys={};CTL.stuck=CTL.free=CTL.slow=null;
  const el=document.createElement("div");el.id="ctl";el.className="ctl "+CTL.scheme+(CTL.left?" lefty":"");
  el.innerHTML=CTL.scheme==="direct"
    ?`<div class="ctlpad" data-c="pad" aria-hidden="true"><i class="ctlbase"></i><i class="ctlknob"></i><span class="ctlhint">Drive</span></div>
      <button type="button" class="ctlbtn ctlwpn" data-c="wpn" aria-label="Weapon"><span>Weapon</span><small class="ctlst"></small></button>
      <button type="button" class="ctlbtn ctlsr" data-c="sr" aria-label="Self-right" hidden><span>Self-right</span></button>
      <button type="button" class="ctlbtn ctlsl" data-c="sl" aria-label="Slide sideways" hidden><span>Slide</span></button>`
    :`<div class="ctltap" data-c="tap" aria-hidden="true"></div><i class="ctlmark" hidden></i>
      <p class="ctlhint2">Tap the floor to drive there · tap them to attack · tap your bot to back off</p>
      <button type="button" class="ctlbtn ctlsr" data-c="sr" aria-label="Self-right" hidden><span>Self-right</span></button>`;
  host.appendChild(el);CTL.el=el;CTL.on=true;CTL.host=host;
  const pad=el.querySelector("[data-c=pad]"),wpn=el.querySelector("[data-c=wpn]"),sr=el.querySelector("[data-c=sr]"),sl=el.querySelector("[data-c=sl]"),tap=el.querySelector("[data-c=tap]");
  const cap=(e)=>{try{e.target.setPointerCapture(e.pointerId);}catch(x){}};
  if(pad){pad.addEventListener("pointerdown",e=>{if(CTL.stick)return;e.preventDefault();cap(e);const r=pad.getBoundingClientRect();
      CTL.stick={id:e.pointerId,x0:e.clientX,y0:e.clientY,x:e.clientX,y:e.clientY,rx:r.left,ry:r.top};ctlDrawStick();});
    pad.addEventListener("pointermove",e=>{const s=CTL.stick;if(!s||s.id!==e.pointerId)return;s.x=e.clientX;s.y=e.clientY;ctlDrawStick();});
    const end=e=>{const s=CTL.stick;if(!s||s.id!==e.pointerId)return;CTL.stick=null;ctlDrawStick();};
    pad.addEventListener("pointerup",end);pad.addEventListener("pointercancel",end);pad.addEventListener("lostpointercapture",end);}
  if(wpn){wpn.addEventListener("pointerdown",e=>{e.preventDefault();cap(e);CTL.wpn=e.pointerId;CTL.wDown=true;ctlPress();wpn.classList.add("down");});
    const end=e=>{if(CTL.wpn!==e.pointerId)return;CTL.wpn=null;CTL.wDown=false;wpn.classList.remove("down");};
    wpn.addEventListener("pointerup",end);wpn.addEventListener("pointercancel",end);wpn.addEventListener("lostpointercapture",end);
    wpn.addEventListener("click",e=>e.preventDefault());}
  if(sr){sr.addEventListener("pointerdown",e=>{e.preventDefault();cap(e);CTL.sr=true;sr.classList.add("down");});
    const end=()=>{CTL.sr=false;sr.classList.remove("down");};sr.addEventListener("pointerup",end);sr.addEventListener("pointercancel",end);sr.addEventListener("lostpointercapture",end);}
  if(sl){sl.addEventListener("pointerdown",e=>{e.preventDefault();cap(e);CTL.slide=true;sl.classList.add("down");});
    const end=()=>{CTL.slide=false;sl.classList.remove("down");};sl.addEventListener("pointerup",end);sl.addEventListener("pointercancel",end);sl.addEventListener("lostpointercapture",end);}
  if(tap)tap.addEventListener("pointerdown",e=>{e.preventDefault();ctlTap(e);});}
/* a press of the weapon (button or Space) counts only while the round clock runs. One made during the intro, the first-fight
   tip or a pause used to be kept for the next live step, where it switched a spinner off at the bell or spent a flipper's
   shot (0.1.81.2). A gamepad is read only on live steps, so ctlRead skips a button already held at the first of them (no CTL.last yet) */
function ctlPress(){const F=FT.F;if(F&&!F.over&&!FT.hold&&!FT.tipHold&&!FT.paused)CTL.wPress=true;}
function ctlUnmount(){if(CTL.el&&CTL.el.parentNode)CTL.el.parentNode.removeChild(CTL.el);CTL.el=null;CTL.on=false;CTL.stick=null;CTL.keys={};}
/* Controls or Hand changed in Settings from a paused fight: build the overlay again as the fight goes on (0.1.82.2) */
function ctlRemount(o){if(!CTL.el||(CTL.scheme===(ST().controls==="tactical"?"tactical":"direct")&&CTL.left===!!ST().leftHanded))return false;
  const spin=CTL.wToggle;ctlMount(CTL.host);CTL.wToggle=spin;if(o)ctlButtons(o,false);return true;}
/* the stick: knob offset from where the thumb landed, at most 56 px */
const CTL_R=56;
function ctlStickVec(){const s=CTL.stick;if(!s)return null;let dx=s.x-s.x0,dy=s.y-s.y0;const d=Math.hypot(dx,dy);if(d>CTL_R){dx*=CTL_R/d;dy*=CTL_R/d;}
  const dead=0.12,f=v=>Math.abs(v)<dead?0:(v-Math.sign(v)*dead)/(1-dead);return{x:f(dx/CTL_R),y:f(-dy/CTL_R),dx,dy};}
function ctlDrawStick(){if(!CTL.el)return;const base=CTL.el.querySelector(".ctlbase"),knob=CTL.el.querySelector(".ctlknob"),hint=CTL.el.querySelector(".ctlhint");if(!base)return;
  const s=CTL.stick;if(!s){base.style.opacity=knob.style.opacity=base.style.left=base.style.top=knob.style.left=knob.style.top="";if(hint)hint.hidden=false;return;}
  const v=ctlStickVec(),x=s.x0-s.rx,y=s.y0-s.ry;base.style.opacity=knob.style.opacity="1";if(hint)hint.hidden=true;
  base.style.left=x+"px";base.style.top=y+"px";knob.style.left=(x+v.dx)+"px";knob.style.top=(y+v.dy)+"px";}
/* tactical: what did the tap land on? */
/* where a tap lands on the floor, in sim metres: through the top-down canvas when it shows (2D, or no WebGL), else the 3D pick */
function ctlFloor(F,e){const cv=FT.view2d&&$("fCv");
  if(cv&&!cv.hidden){const q=cv.getBoundingClientRect();if(!q.width||!q.height)return null;
    const dpr=Math.min(window.devicePixelRatio||1,2),W=cv.width,H=F.arena.half,pad=10*dpr,s=(W-2*pad)/(2*H);   // DEBUGVIEW.draw's transform
    const cx=(e.clientX-q.left)*W/q.width,cy=(e.clientY-q.top)*cv.height/q.height,x=(cx-W/2)/s,y=(W/2-cy)/s;
    return Math.abs(x)<=H*1.05&&Math.abs(y)<=H*1.05?{x,y}:null;}
  if(!window.SCRAP_VIS||SCRAP_VIS.view!=="arena")return null;
  const r=CTL.el.getBoundingClientRect();return SCRAP_VIS.pick(e.clientX-r.left,e.clientY-r.top);}
function ctlTap(e){const F=FT.F;if(!F||e.isPrimary===false)return;   // a second finger down is a pinch (app/fight.js), not an order
  const r=CTL.el.getBoundingClientRect(),p=ctlFloor(F,e);if(!p)return;
  const me=F.bots[0];let hit=null,best=1e9;
  for(const o of F.bots){if(o.out)continue;const d=Math.hypot(o.x-p.x,o.y-p.y);if(d<o.rad*1.6+0.03*F.M.len&&d<best){best=d;hit=o;}}
  if(hit===me)CTL.order={k:"back",t:F.t+0.8};else if(hit&&hit.team!==me.team)CTL.order={k:"attack",v:hit.i};else CTL.order={k:"go",x:p.x,y:p.y};
  const m=CTL.el.querySelector(".ctlmark");if(m){m.hidden=false;m.className="ctlmark "+CTL.order.k;m.style.left=(e.clientX-r.left)+"px";m.style.top=(e.clientY-r.top)+"px";
    clearTimeout(ctlTap.t);ctlTap.t=setTimeout(()=>{m.hidden=true;},700);}
  buzz(6);}
/* keyboard: held keys (the Fight tab only listens while a fight is live) */
const CTL_KEYS={KeyW:"up",ArrowUp:"up",KeyS:"down",ArrowDown:"down",KeyA:"left",ArrowLeft:"left",KeyD:"right",ArrowRight:"right",Space:"wpn",KeyR:"sr",ShiftLeft:"sl",ShiftRight:"sl",KeyQ:"sl"};
document.addEventListener("keydown",e=>{if(!CTL.on)return;const k=CTL_KEYS[e.code];if(!k||e.target.closest("input,textarea,select"))return;e.preventDefault();
  if(k==="wpn"&&!CTL.keys.wpn)ctlPress();CTL.keys[k]=true;});
document.addEventListener("keyup",e=>{const k=CTL_KEYS[e.code];if(k)CTL.keys[k]=false;});
window.addEventListener("blur",()=>{CTL.keys={};});
function ctlPad(){if(!navigator.getGamepads)return null;let gp=null;try{for(const g of navigator.getGamepads())if(g&&g.connected){gp=g;break;}}catch(e){return null;}
  if(!gp)return null;const ax=v=>Math.abs(v)<0.15?0:v,b=i=>!!(gp.buttons[i]&&gp.buttons[i].pressed);
  return{x:ax(gp.axes[0]||0),y:-ax(gp.axes[1]||0),wpn:b(0)||b(7),sr:b(3)||b(1),sl:b(4)};}

/* this step's input for bot o in fight F */
function ctlRead(F,o){const out={throttle:0,steer:0,weapon:0,selfRight:0,slide:0};if(!CTL.on||!o)return out;
  /* the sim only reads the player on every inputTick-th step: between those, hold the last reading so a tap (a flipper
     shot, the spinner toggle) is kept for the next read instead of being spent on a step the sim ignores */
  if(F.n%SIM.FIGHT.inputTick&&CTL.last)return CTL.last;
  const A=ctlAssist(),W=o.b.weapon,spinner=W.type==="spinner"||W.type==="saw",foe=ctlFoe(F,o),near=foe&&Math.hypot(foe.x-o.x,foe.y-o.y)<(o.rad+foe.rad)*4;
  let thr=0,st=0,wpn=false,sr=CTL.sr,steering=false;
  const v=ctlStickVec(),K=CTL.keys,gp=ctlPad();
  if(v){thr=v.y;st=v.x;steering=Math.abs(v.x)>0;}
  if(K.up||K.down||K.left||K.right){thr=(K.up?1:0)-(K.down?1:0);st=(K.right?1:0)-(K.left?1:0);steering=st!==0;}
  if(gp){if(gp.x||gp.y){thr=gp.y;st=gp.x;steering=!!gp.x;}if(gp.wpn&&!CTL.gpW&&CTL.last)CTL.wPress=true;CTL.gpW=gp.wpn;sr=sr||gp.sr||K.sr;}else sr=sr||K.sr;
  /* Point to go (0.1.55): the push is a direction on the screen, not from the bot's seat; turn toward it and drive */
  if(steering||Math.abs(thr)>0){if(CTL.scheme!=="tactical"&&ST().stick!=="seat"&&!(CTL.slide||K.sl||(gp&&gp.sl))){const p=ctlPoint(o,st,thr);thr=p.throttle;st=p.steer;steering=true;}}
  else CTL.stuck=CTL.free=CTL.slow=null;   // hands off: start counting afresh at the next push
  const held=CTL.wDown||K.wpn||(gp&&gp.wpn);
  if(CTL.scheme==="tactical"&&CTL.order){const t=ctlTactical(F,o,CTL.order);if(t){if(!(v||K.up||K.down||K.left||K.right||(gp&&(gp.x||gp.y)))){thr=t.throttle;st=t.steer;steering=true;}if(t.weapon)wpn=true;}}
  /* the weapon */
  if(spinner){if(CTL.wPress)CTL.wToggle=!CTL.wToggle;wpn=CTL.wToggle&&(!A.autoSpin||near||CTL.order&&CTL.order.k==="attack");}
  else if(W.type==="lifter"||W.type==="grabber")wpn=wpn||held;
  else wpn=wpn||CTL.wPress||held&&W.type!=="flipper"&&W.type!=="spear";
  CTL.wPress=false;
  /* slide (mecanum, swerve): the stick's sideways push goes straight to the sim as a slide, no turn assists */
  const canSlide=o.b.wheelbase&&o.b.wheelbase.strafe>0,slide=canSlide&&(CTL.slide||K.sl||(gp&&gp.sl));
  if(slide){out.throttle=Math.max(-1,Math.min(1,thr));out.steer=Math.max(-1,Math.min(1,st));out.slide=1;CTL.steerS=0;
    out.weapon=wpn?1:0;out.selfRight=sr?1:0;CTL.last=out;ctlButtons(o,canSlide);return out;}
  /* assists: soften the steering at speed, smooth it, and hold the heading while you're not steering */
  st*=1-A.turnDamp*Math.min(1,Math.abs(thr));
  CTL.steerS+=(st-CTL.steerS)*(1-A.turnDamp*0.6);st=CTL.steerS;
  if(!steering&&Math.abs(thr)>0.2&&A.straighten>0)st=Math.max(-1,Math.min(1,st+A.straighten*o.w*0.25));
  out.throttle=Math.max(-1,Math.min(1,thr));out.steer=Math.max(-1,Math.min(1,st));out.weapon=wpn?1:0;out.selfRight=sr?1:0;
  ctlButtons(o,canSlide);CTL.last=out;return out;}
/* the self-right button shows only when it's needed; Slide only with a wheel layout that can slide */
function ctlButtons(o,canSlide){if(!CTL.el)return;const srb=CTL.el.querySelector("[data-c=sr]"),slb=CTL.el.querySelector("[data-c=sl]");
  /* 0.1.57: nothing to fire (a pusher or a plain wedge with no kicker on the back or flame nozzle on the front) means no Weapon button */
  const wb=CTL.el.querySelector("[data-c=wpn]"),t=o.b.weapon.type,dud=(t==="none"||t==="wedge")&&!(o.b.back&&o.b.back.kick)&&!o.b.flame;
  if(wb&&wb.hidden!==dud)wb.hidden=dud;
  /* a spinner's button is a switch, and it says which way it is set (0.1.81.3): one tap after the bell turned the weapon off with nothing on the screen to show it */
  const sw=t!=="spinner"&&t!=="saw"?"":CTL.wToggle?"On":"Off",ws=wb&&wb.querySelector(".ctlst");
  if(ws&&ws.textContent!==sw){ws.textContent=sw;wb.classList.toggle("off",sw==="Off");wb.setAttribute("aria-label","Weapon"+(sw?", "+sw.toLowerCase():""));}
  if(srb){const need=o.inverted&&!o.b.height.drivesInverted;if(srb.hidden===need)srb.hidden=!need;}
  if(slb&&slb.hidden===!!canSlide)slb.hidden=!canSlide;}
function ctlFoe(F,o){let best=null,bd=1e9;for(const t of F.bots)if(t.team!==o.team&&!t.out){const d=Math.hypot(t.x-o.x,t.y-o.y);if(d<bd){bd=d;best=t;}}return best;}
/* tactical orders to throttle and steer: point at the target, go when roughly facing it */
function ctlTactical(F,o,ord){let tx,ty,wpn=false;
  if(ord.k==="back"){if(F.t>ord.t){CTL.order=null;return null;}return{throttle:-1,steer:0,weapon:0};}
  if(ord.k==="attack"){const t=F.bots[ord.v];if(!t||t.out){CTL.order=null;return null;}tx=t.x;ty=t.y;
    const W=o.b.weapon;wpn=W.type==="spinner"||W.type==="saw"?true:!!SIM.zoneTouch(o,t);}
  else{tx=ord.x;ty=ord.y;if(Math.hypot(tx-o.x,ty-o.y)<o.rad*0.8){CTL.order=null;return null;}}
  const err=SIM_wrap(Math.atan2(ty-o.y,tx-o.x)-o.h),a=Math.abs(err);
  return{steer:Math.max(-1,Math.min(1,-2.2*err)),throttle:a<0.4?1:a<1.3?Math.cos(a):0,weapon:wpn};}
/* Point to go: which way on the floor is the stick's push? On the 2D map (and with no 3D) screen up is the far wall, +y.
   In 3D, pick the floor under the middle of the screen and a little way along the push, and take the difference, so it
   follows the camera wherever it looks. The bot turns toward that heading and drives once it roughly faces it. */
function ctlPoint(o,sx,sy){const m=Math.min(1,Math.hypot(sx,sy));if(m<0.05)return{throttle:0,steer:0};
  let dir=Math.atan2(sy,sx);
  if(!FT.view2d&&window.SCRAP_VIS&&SCRAP_VIS.view==="arena"&&CTL.el){const r=CTL.el.getBoundingClientRect(),cx=r.width/2,cy=r.height/2,k=Math.min(r.width,r.height)*0.12,
      a=SCRAP_VIS.pick(cx,cy),b=SCRAP_VIS.pick(cx+sx/m*k,cy-sy/m*k);
    if(a&&b&&(b.x!==a.x||b.y!==a.y))dir=Math.atan2(b.y-a.y,b.x-a.x);}
  const err=SIM_wrap(dir-o.h),a=Math.abs(err);
  const free=ctlFree(o,a);if(free)return{steer:0,throttle:m*free};
  if(ctlSlow(o,a))return{steer:-Math.sign(err),throttle:0};
  return{steer:Math.max(-1,Math.min(1,-2.2*err)),throttle:m*(a<0.4?1:a<1.3?Math.cos(a):0)};}
/* off a wall (0.1.81.6, and 0.1.82.1 for the heavier bots): a turn on the spot needs room, and a bot against a wall, or with
   another bot leaning on it, has none, so it sat there however hard you pushed. When the push asks for a turn and the bot has
   hardly turned or moved for CTL_FREE.wait seconds, it drives straight, forward or back, whichever is away from what it's
   against, until it has room to turn; if that way is blocked too it tries the other. Returns that throttle, or 0 when the bot is
   free to turn. Only for Point to go: From the seat you reverse yourself */
const CTL_FREE={wait:0.25,turn:0.4,move:0.08,   // seconds stuck; the average rad/s and share of top speed over them that count as moving
  go:0.5,block:0.3,room:1.05,gain:0.1};   // at most this long driving clear, and this long to get anywhere before trying the other way (a beetle's seconds; a bigger bot needs longer); clear is this x its radius from the walls, and getting anywhere is this x its radius
/* the bots touching o, and the way out: off each wall it's against and off each of those bots (0,0 with nothing in the way) */
const ctlTouching=(F,o)=>F.bots.filter(t=>t!==o&&!t.out&&Math.hypot(o.x-t.x,o.y-t.y)<(o.rad+t.rad)*0.95);
function ctlWayOut(F,o){const m=F.arena.half-o.rad;let nx=0,ny=0;
  if(Math.abs(o.x)>m)nx-=Math.sign(o.x);if(Math.abs(o.y)>m)ny-=Math.sign(o.y);
  for(const t of ctlTouching(F,o)){const dx=o.x-t.x,dy=o.y-t.y,d=Math.hypot(dx,dy)||1;nx+=dx/d;ny+=dy/d;}
  return[nx,ny];}
/* would driving that way (1 forward, -1 back) put it in an open pit? */
function ctlPitWay(F,o,dir){if(!F.arena.pit||!SIM.pitOpen(F))return false;const p=F.arena.pit.rect,m=o.rad*0.5;
  for(let k=0.5;k<=2.5;k+=0.5){const x=o.x+dir*k*o.rad*Math.cos(o.h),y=o.y+dir*k*o.rad*Math.sin(o.h);if(x>p[0]-m&&x<p[2]+m&&y>p[1]-m&&y<p[3]+m)return true;}
  return false;}
function ctlFree(o,a){const F=FT.F;if(!F||a<0.4){CTL.stuck=CTL.free=null;return 0;}
  const big=Math.sqrt(F.M.len),G=CTL.free;
  if(G){const gone=Math.hypot(o.x-G.x,o.y-G.y),t=F.t-G.t,clear=Math.max(Math.abs(o.x),Math.abs(o.y))<F.arena.half-o.rad*CTL_FREE.room&&!ctlTouching(F,o).length;
    if(!G.back&&t>CTL_FREE.block*big&&gone<o.rad*CTL_FREE.gain&&!ctlPitWay(F,o,-G.dir)){CTL.free={dir:-G.dir,t:F.t,x:o.x,y:o.y,back:true};return-G.dir;}
    if(!clear&&gone<o.rad&&t<CTL_FREE.go*big&&!ctlPitWay(F,o,G.dir))return G.dir;
    CTL.free=CTL.stuck=null;}
  const S=CTL.stuck;
  if(!S||Math.abs(SIM_wrap(o.h-S.h))>CTL_FREE.turn*CTL_FREE.wait||Math.hypot(o.x-S.x,o.y-S.y)>CTL_FREE.move*CTL_FREE.wait*(o.b.driveSpeed||1)){CTL.stuck={t:F.t,h:o.h,x:o.x,y:o.y};return 0;}
  if(F.t-S.t<CTL_FREE.wait)return 0;
  const[nx,ny]=ctlWayOut(F,o);if(!nx&&!ny){CTL.stuck=null;return 0;}   // nothing in the way: it's only slow to turn
  const along=nx*Math.cos(o.h)+ny*Math.sin(o.h),dir=Math.abs(along)<0.05?-1:Math.sign(along);
  if(ctlPitWay(F,o,dir))return 0;
  CTL.free={dir,t:F.t,x:o.x,y:o.y,back:false};return dir;}
/* slow to turn (0.1.82.1): a big disc at full speed fights the turn, and a bot that drives while it turns has too little left
   to beat it, so it crept across the floor facing the wrong way. In the open with a turn that isn't coming, stop driving and
   put everything into the turn until it faces the push */
function ctlSlow(o,a){const F=FT.F,n=F&&a>=0.4?ctlWayOut(F,o):null;if(!n||n[0]||n[1]){CTL.slow=null;return false;}
  let S=CTL.slow;if(!S||!S.on&&Math.abs(SIM_wrap(o.h-S.h))>CTL_FREE.turn*CTL_FREE.wait)S=CTL.slow={t:F.t,h:o.h,on:false};
  if(F.t-S.t>=CTL_FREE.wait)S.on=true;return S.on;}
const SIM_wrap=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a;};
const CONTROLS={read:ctlRead,mount:ctlMount,unmount:ctlUnmount};
