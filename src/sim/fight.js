/* ---- fight.js: the fight, plan section 7a. N bots at a fixed 60 Hz step, deterministic from a seed.
     newFight({bots, arena, seed, rules, fx})   bots: [{cfg, team, name, livery, driver, damage}]. driver {style, skill} is an AI
                                            (sim/ai.js); driver null is the player, who hands in inputs each step.
                                            livery: the team's looks (0.1.24), carried for the view and the log, never read here.
                                            damage: J already taken per key (S.bots[cls].damage), or nothing for fresh.
                                            flags: {bent, smoke, cell, esc} carries failures in (a best-of-three
                                            round after a pit window that didn't fix them).
                                            fx: keep F.fxq, where hits and landings happened, for a view to flash.
     stepFight(F, inputs)                   one step. inputs: {botIndex: {throttle, steer, weapon, selfRight, slide}} for the
                                            player bots (throttle and steer -1..1, weapon, selfRight and slide 0 or 1; with
                                            slide held a strafing drive slides sideways on the steer instead of turning)
     runFight(opts)                         newFight, then step to the end (AI against AI, or a replay): the result
     replayFight(log)                       the same fight again from its log: seed + builds + the player's inputs
     fightResult(F)                         {over, winner (team or null), reason, timeS, bots:[...], log}
   Every bot is a 2D rigid body (evalBuild's outline, mass, yaw inertia) with a cheap height axis (z, vz, inverted) for
   lifts, flips and landings. Drive is tank steering: each side's wheels push F0/2 x (command - wheel speed / v0), capped
   by grip, less per wheel or pod lost. Bots collide as convex polygons with impulses; a weapon hits when its working
   zone touches another bot (spinners, flippers, lifters, hammers, crushers), and WEDGE_RULES decides who gets under whom.
   A hit from above (hammer, crusher, saw) can come down into an open weapon bay (b.bay, inBay) and skip the top plate.
   Damage goes through sim/damage.js; every hit, failure, flip and landing goes in the fight log, which is also the
   replay (the player's inputs are stored one byte per axis, run-length coded; AI inputs come back from the seed).
   Coordinates: the arena is a square centred on the origin; a bot's heading h points its front along (cos h, sin h),
   and its own frame has +x right and +y forward, like evalBuild's. ---- */
const STEP_HZ=60;
/* WEDGE_RULES: who gets under whom. When a bot's front touches another bot, it gets under if its front edge is lower than
   the edge it meets (the other's front edge, or its ground clearance on any other face) by more than tolMm (beetle scale,
   x edge in other classes; the bench's wedge gauge reads it too). Front to front within tolMm is a tie: a skid plate wins
   it, then the harder edge. The bot that is under loses grip and push, its weapon bites less, and hits from the bot
   under it skip its armour's deflect. */
const WEDGE_RULES={
  tolMm:0.3,
  underGrip:0.2,    // the lifted bot keeps this share of its grip
  underGripClass:{feather:0.4,heavy:0.45},   // ... more in these classes (the feather and heavy wedges sat over the balance target: PR 4b, 0.1.12.0)
  underBite:0.5,    // and its own weapon lands this share of its energy ...
  underBiteBy:{vsp:0.9,drum:0.75,beater:0.8,drisk:0.85},   // ... except a vertical disc, which still bites the wedge it's sitting on
  discGuard:{vsp:0.5,drum:0.6,beater:0.6,drisk:0.55},   // a vertical disc or drum spinning above this share of full speed meets a wedge first:
                    // nothing gets under its front, and the disc bites the wedge's lip instead (plan 8e: vertical beats wedge)
  allGuard:{shell:0.35,ring:0.5,melty:0.35,thwack:0.5},   // 0.1.34: a shell, ring or meltybrain (0.1.63: or a thwackbot) spinning above this share guards every face
  holdS:0.25,       // it stays lifted this long after the contact ends
  liftMm:12         // how high it rides up the wedge (beetle scale, x len), for the views
};
/* FIGHT: the fight's tuning numbers (beetle scale where it says so; tools/fight-test.js is where they get tuned) */
const FIGHT={
  roundS:90, koS:10,          // a round, and how long a bot may be immobile before it is counted out
  arenaM:2.4,                 // the side of the plain test box (beetle scale, x len) when no arena is given
  restitution:0.25, contactMu:0.3, wallE:0.35,
  scrub:0.6,                  // a skid-steer's tyres scrub against turning: x grip x weight x half the track
  latGrip:1,                  // tyres resist sliding sideways: x grip x g
  deadDrag:3,                 // a bot with no drive rolls this x harder (motors and gearboxes back-driven)
  slideMu:0.35,               // a bot that can't drive at all (knocked out, or on its lid) slides on metal: x weight, the same every way (0.1.56)
  maxSpin:40,                 // rad/s: yaw rate cap after a big hit
  /* weapons */
  hitGapS:0.25,               // a weapon can't hit the same bot twice within this (a spinner: x its tooth count's gap, DISC_PROFILES.teeth)
  minSpin:0.25,               // a spinner below this share of top rpm doesn't bite (x its tooth count's spin, DISC_PROFILES.teeth)
  spinDrag:0.03,              // with the weapon off, the disc slows with this share of its motor's torque
  biteJitter:0.2,             // each hit's bite varies by up to this share
  glance:0.3,                 // a deflected hit lands this share of its energy (and takes that share off the disc)
  slope:{wedge:0.6,flipper:0.2,lifter:0.2,grabber:0.2},   // a sloped front adds this to the chance a horizontal disc's hit glances off it
                              // (a fitted front, 0.1.32, adds its own slope instead: b.front.slope)
  horizontal:{hsp:1,under:1}, // the spinners whose hits a sloped front turns (a vertical bites the edge instead) ...
  lip:{vsp:1.8,drum:1.3,beater:1.3,drisk:1.6},     // ... and a vertical that hits a sloped front catches its lip: this x the energy, no glance
  gyro:{vsp:0.3,drum:0.24,beater:0.2,drisk:0.32,ring:0.25},   // a vertical disc at full speed fights turning: this share of the steering is lost, x rpm share ...
                              // (0.1.56: a shell had 0.5, the most of all; a disc that spins flat, about the axis the bot turns on, doesn't
                              // fight the turn, so it has none. A ring keeps its share: without it Ringelnatter won 76% of its fights)
  gyroClass:{heavy:1.2},gyroFloor:1.02,   // ... x this in a class (0.1.56: 1.35 until then, a spun-up heavyweight took 4.7 s to turn round, now 2.6;
                              // at 1 its verticals won 76% of their fights, so this is a balance number, not physics); 0.1.35: whatever the gyro
                              // takes, full lock keeps gyroFloor x the scrub (it can always pivot, slowly)
  selfFlip:{vsp:0.01,drum:0.005,beater:0.006,drisk:0.01},   // a full-power hit can throw a vertical spinner onto its back: this chance x the hit's share of full energy
  damageShare:0.42,           // a spinner hit's energy that goes into damage ...
  damageBy:{hsp:0.45,under:0.6,drum:0.74,beater:0.65,shell:0.35,ring:0.3,melty:0.6,thwack:0.3},   // ... x this for these weapons, the ones that gained most when
                              // hits began to bend things: they land on sides, where the wheels are (balance, not physics)
  throwShare:0.15,            // ... and into throwing the target ...
  throwLen:0.8,               // ... the lift of it x len^this above a beetle (0.1.56): the same tip speed in every class lifted every target the
                              // same 0.37 m, a third of a heavyweight's length; now about one body length in every class above a beetle (x 3 in
                              // a heavyweight). The sideways throw is as it was: scaled too, an undercutter won 78% of its featherweight fights
  recoilShare:0.5,            // the attacker takes this x the throw impulse x the weapon's recoil, the other way
  up:{hsp:0,vsp:0.6,drum:0.5,beater:0.5,drisk:0.55,under:0.3,saw:0,shell:0.1,ring:0.05,melty:0,thwack:0.15},   // share of a spinner's throw that goes upward
  /* weapon against weapon: when two spinning weapons' zones meet, both at speed, the teeth hit each other and not a bot.
     An equal and opposite blow at the two tips (exch x their combined tip speed x the lighter-weighted mean of their tip
     masses, up to jitter either way) slows both, the lighter disc the most and never by more than maxLoss of its speed.
     Of the energy that goes, kick throws the two bots apart (equal and opposite; side of it round the rim when a flat disc
     is in it) and wear goes into each weapon, no plate in the way. Neither can bite the other until its next tooth, but
     for an all-round weapon (WEDGE_RULES.allGuard): that one is also the bot's outside, so the blow still lands on it.
     Both must be above minSpin of full speed: below it the quicker weapon knocks the slow one aside and bites the bot,
     which is what winning a clash is worth. flat: a vertical disc or drum catches a flat disc by its edge, which costs the
     flat one this x the speed and the wear, and the vertical one 1 / this. roundP: an all-round weapon is mostly smooth
     rim between its teeth, so it meets another weapon tooth to tooth this often; otherwise both land ordinary hits */
  clash:{minSpin:0.5,exch:0.35,jitter:0.2,maxLoss:0.8,kick:0.12,side:0.5,wear:0.025,flat:2,roundP:0.35},
  flipDmg:0.15,               // a flipper's arm hit: this x launchJ x bite in damage
  flipFwd:1,                  // m/s forward a flipped bot carries (x sqrt len)
  flipThrow:{ant:1.6,beetle:1.8,hobby:1.8},   // 0.1.17.5: a flipper's own flip throws this much further again (m/s, x sqrt len), in the
                              // classes where flippers fell short: a flip near the pit or a wall can finish the fight
  flipStunS:{ant:0.6,beetle:0.6,hobby:0.5},   // ... and a bot that lands from a flipper's flip has no drive for this long (wheels and
                              // nerve both rattled), so the flipper can follow up
  invertM:[0.08,0.25],        // a flip or throw this high (m, x len) may land the bot upside down, rising to ...
  invertMax:0.85,             // ... this chance at the top of the range
  holdMaxS:10,                // the league's rule: a lift or a pin lets go after this long ...
  releaseS:2, releaseThr:0.7,   // ... and a pin (under a wedge or against a wall) is broken by the pinner backing off this long, at this throttle
  pinClearS:4,                // 0.1.57: after the rule breaks a pin, that pinner can't get under that bot again for this long (it can still shove it)
  liftGrip:0.1,               // a bot held up on a lifter or in a crusher keeps this share of grip
  tipS:0.8, tipM:0.05, tipP:0.75,   // a lifter that holds a bot this long and lifts this high (m, x len) tips it over this often
  crushS:1, crushOpenS:0.6, crushAbsorb:0.5,   // a crusher's bite, opening again, and the share of absorb its point leaves
  hammerShare:1.0,            // share of a hammer blow that goes into damage
  /* 0.1.64, the piston spear: share of a stab's energy that goes into damage, the share of the face's absorb its point
     leaves (like the crusher's), the share that shoves the bot away along the spear, the attacker's kick back (x that
     shove), and how much the chance of glancing off a sloped front grows (x the slope) */
  spear:{share:0.9,absorb:0.5,shove:0.15,recoil:0.3,slope:0.5},
  lethal:{ant:1,beetle:1,hobby:1,feather:1,heavy:1.2},   // weapon damage x this in each class (heavies' discs spin up slower and land fewer full hits)
  /* a spinner hit with at least minShare of its full energy can shake the electronics loose (a lead out, an ESC off its
     mount) whatever the armour: this chance per class (failsafe electronics halve it). Plan 8e: single-hit knockouts
     3-8% of fights in the heavier classes, fewer in ant and beetle. */
  shock:{minShare:0.6,p:{ant:0.0005,beetle:0.001,hobby:0.003,feather:0.006,heavy:0.0075}},
  rightS:1.2,                 // seconds to self-right
  hazCtrlS:3,                 // the judges count a shove into a hazard as this many seconds of control for whoever pushed
  flameCap:1.15,              // a flame grate (0.1.37) heats a bot's drive and weapon to this many heat budgets at most
  flipCtrlS:{ant:2,beetle:2,hobby:2},   // ... and a flip that sends a bot up (0.1.17.5) as this many for the flipper, in the classes
                              // where flippers fell short (feather and heavy flippers were already level)
  /* the judges' bookkeeping: closing at this share of the bot's top speed counts as aggression (away from the enemy at it,
     as retreating); pinned against a wall means slower than pinV x top speed with an enemy on it */
  judge:{closeV:0.2,pinV:0.3,driveV:0.25,
    /* each term is shared as (what a team did + ref) / the total, so a scratch against nothing is a small lead, not the
       whole term: damage in shares of a bot's hp, aggression and control in shares of the round */
    ref:{damage:0.1,aggression:0.1,control:0.05}},
  ramShare:0.3, ramMinJ:0.5,  // collisions (bots and walls): this share of the energy lost is damage, above ramMinJ (x mass)
  airM:0.03,                  // a spinner's throw that lifts a bot less than this (m, x len) is a jolt, not a flight
  microJ:1,                   // log entries under this (J, x mass) are merged into the last one
  logMaxB:20000,              // a round's log, inputs included, stays under this many bytes
  inputTick:2,                // the player's inputs are read every 2nd step (30 Hz) ...
  inputLevels:31,             // ... each stick axis to -31..31 (one byte) ...
  inputHyst:2,                // ... and the recorded value follows only once the stick has moved 2 levels (full and centre always count)
  /* weapon working zones, in the bot's frame: circle (around the disc), or a box ahead of the front face, w x the weapon's
     footprint width (full: the chassis width), reach x the bot's length (or the weapon's own reachM); top: it hits the
     top of what it lands on */
  zone:{hsp:{circle:1},vsp:{w:0.7},drum:{w:1},beater:{w:0.9},drisk:{w:0.65},under:{w:0.8},saw:{w:0.4,top:1},flipper:{w:1},lifter:{w:1},
    hammer:{w:0.7,reach:0.3,top:1},crusher:{w:1,reach:0.25,top:1},grabber:{w:1},spear:{w:1},   // 0.1.64: a spear's box is its one cell wide, out to the stroke
    shell:{circle:1},ring:{circle:1},melty:{circle:1},thwack:{circle:1}},   // 0.1.34: the all-round ones, a circle round the middle (mountM [0, 0]); 0.1.63: a thwackbot's round its centre of mass
  /* 0.1.32: a kicker (the back-up flipper, b.back.kick) works a box behind the back face, kickW x the width; it throws
     backwards and kickFwd m/s (x sqrt len) further. A grabber's clamp does grabJ (x mass) to what it closes on, and it
     carries what it holds at its front: the pair drive as one, at the grabber's push over both their masses */
  kickW:0.8,kickFwd:0.8,grabJ:2,grabHoldS:3,grabRechargeS:4,grabCloseS:0.5,grabSlip:0.6,grabDrag:0.8,
  /* 0.1.34, the odd bodies. slick: a shell or meltybrain spinning above this share of full speed can't be lifted, grabbed
     or crushed (the jaws skate off). melty: a spun-up meltybrain steers its heading light at turn rad/s, drives along it
     at speed x top speed, picking up speed at accel x grip x g and holding its line sideways with lat x the usual grip;
     a hit of syncJ (x mass) or more knocks it out of sync for syncS, when its heading wanders by up to wobble rad/s */
  slick:{shell:0.35,melty:0.35},
  melty:{turn:3.5,speed:0.7,accel:0.45,lat:0.4,syncJ:6,syncS:1.4,wobble:9},
  /* 0.1.63: a thwackbot spun up drives the same way, its tail sweeping round, only slower and less sharply: a long boom
     swinging round makes a poor platform (and there is no sync to lose: it never had one) */
  thwack:{turn:2.5,speed:0.45,accel:0.35,lat:0.5},
  /* 0.1.65, the clamp and lift (a grabber with weapon.clamp): the jaws close in closeS, the arm raises what it holds to its
     full lift in liftS, and it carries it with drag x the held bot's weight in drag (it is off the floor: little). It holds
     to the league's limit (holdMaxS), then backs off as from a pin (releaseS, pinClearS). A mobile bot wriggles free at slip
     a second while the arm is still going up, never once it is clear of the floor; let go, it drops what it holds from where the arm has it,
     landing it upside down flipP of the time at full height (less lower down), and the arm is ready again in rechargeS */
  clamp:{closeS:0.8,liftS:1,slip:1.5,drag:0.1,carryV:0.35,flipP:0.35,rechargeS:2},
  /* 0.1.66, the flamethrower and the flame nozzle (b.flame, sim/build.js): held, the flame burns a box past the front w x
     the bot's width (the weapon's cone, the nozzle's) out to its reach. What is in it takes heat into its drive and weapon
     (b.flame.heatFrac of each heat budget a second, up to FIGHT.flameCap budgets, as on a flame grate), a burn every
     tickS through absorb x its plate's absorb (heat goes through armour), and the burner's judges count the time as
     contact (aggression). The fuel runs down only while it burns; a nozzle lights only with a bot in front of it */
  flame:{w:{weapon:0.6,front:0.4},tickS:0.5,absorb:0,judge:1},
  /* 0.1.66, the saucer (b.round): its rim (height.rimMm) is the edge anything trying to get under it meets; pushes slide
     off its curve (mu x the contact friction, its own and what it pushes); a lifter, a grabber, a flipper or a kicker
     slips off it this often (the lip skates off the rim; a flipper's or a kicker's shot is spent) */
  saucer:{mu:0.85,slipP:0.15}
};
const clamp1=v=>v<-1?-1:v>1?1:v;
const wrapA=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a;};

/* ---- geometry: convex polygons as [[x,y]..] ---- */
function polyCentre(P){let x=0,y=0;for(const p of P){x+=p[0];y+=p[1];}return[x/P.length,y/P.length];}
/* separating axes: null, or {nx, ny, depth} with the normal pointing from A to B */
function sat(A,B){let best=1e9,nx=0,ny=0;
  for(const P of [A,B])for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length];let ax=p[1]-q[1],ay=q[0]-p[0];const l=Math.hypot(ax,ay);if(l<1e-12)continue;ax/=l;ay/=l;
    let a0=1e9,a1=-1e9,b0=1e9,b1=-1e9;for(const v of A){const d=v[0]*ax+v[1]*ay;if(d<a0)a0=d;if(d>a1)a1=d;}for(const v of B){const d=v[0]*ax+v[1]*ay;if(d<b0)b0=d;if(d>b1)b1=d;}
    const o=Math.min(a1-b0,b1-a0);if(o<=0)return null;if(o<best){best=o;nx=ax;ny=ay;}}
  const ca=polyCentre(A),cb=polyCentre(B);if((cb[0]-ca[0])*nx+(cb[1]-ca[1])*ny<0){nx=-nx;ny=-ny;}
  return{nx,ny,depth:best};}
function inPoly(P,x,y){let s=0;for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length],c=(q[0]-p[0])*(y-p[1])-(q[1]-p[1])*(x-p[0]);
  if(Math.abs(c)<1e-12)continue;const g=c>0?1:-1;if(!s)s=g;else if(g!==s)return false;}return true;}
function closestOnPoly(P,x,y){let bx=P[0][0],by=P[0][1],bd=1e18;
  for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length],dx=q[0]-p[0],dy=q[1]-p[1],l=dx*dx+dy*dy;let t=l>0?((x-p[0])*dx+(y-p[1])*dy)/l:0;t=t<0?0:t>1?1:t;
    const cx=p[0]+t*dx,cy=p[1]+t*dy,d=(cx-x)*(cx-x)+(cy-y)*(cy-y);if(d<bd){bd=d;bx=cx;by=cy;}}
  return[bx,by,Math.sqrt(bd)];}
/* a contact point for two overlapping polygons: the corners of each inside the other, else B's deepest corner */
function contactPoint(A,B,n){let x=0,y=0,k=0;for(const v of B)if(inPoly(A,v[0],v[1])){x+=v[0];y+=v[1];k++;}for(const v of A)if(inPoly(B,v[0],v[1])){x+=v[0];y+=v[1];k++;}
  if(k)return[x/k,y/k];let best=null,bd=1e9;for(const v of B){const d=v[0]*n.nx+v[1]*n.ny;if(d<bd){bd=d;best=v;}}return[best[0],best[1]];}

/* ---- a bot's frame ---- */
function toWorld(o,lx,ly){const c=Math.cos(o.h),s=Math.sin(o.h);return[o.x+lx*s+ly*c,o.y-lx*c+ly*s];}
function toLocal(o,wx,wy){const c=Math.cos(o.h),s=Math.sin(o.h),dx=wx-o.x,dy=wy-o.y;return[dx*s-dy*c,dx*c+dy*s];}
function worldPoly(o,P){const c=Math.cos(o.h),s=Math.sin(o.h);return P.map(p=>[o.x+p[0]*s+p[1]*c,o.y-p[0]*c+p[1]*s]);}
/* which face of bot o a world point is on (chassis frame, so an off-centre COM doesn't tilt it); upside down, left and
   right swap */
function faceAt(o,wx,wy){const l=toLocal(o,wx,wy);let x=(l[0]+o.b.com.x)/(o.b.widthM/2),y=(l[1]+o.b.com.y)/(o.b.lengthM/2);if(o.inverted)x=-x;
  return Math.abs(x)>Math.abs(y)?(x<0?"left":"right"):(y>0?"front":"back");}
function impulseAt(o,jx,jy,px,py){if(!(o.m>0))return;o.vx+=jx/o.m;o.vy+=jy/o.m;o.w+=((px-o.x)*jy-(py-o.y)*jx)/o.I;
  if(o.w>FIGHT.maxSpin)o.w=FIGHT.maxSpin;else if(o.w<-FIGHT.maxSpin)o.w=-FIGHT.maxSpin;}

/* ---- the working zone of a bot's weapon, in its frame around the COM: {circle, x, y, r} or {x0, x1, y0, y1}, plus top ---- */
function weaponZone(b){const w=b.weapon;if(w.type==="flame")return flameZone(b);
  const Z=FIGHT.zone[w.id]||FIGHT.zone[w.type];if(!Z||w.type==="none"||w.type==="wedge")return null;
  const cx=b.com.x,cy=b.com.y,hl=b.lengthM/2,mx=w.mountM?w.mountM[0]:0;
  if(Z.circle)return{circle:true,x:mx-cx,y:(w.mountM?w.mountM[1]:hl)-cy,r:w.radiusM||0.05,top:false};
  const f=footprints(b.cfg).find(q=>q.key==="weapon"),ww=f?f.w*CLASSES[b.cls].cellMm/1000:b.widthM;
  const width=Z.full?b.widthM:ww*Z.w,reach=Z.reach!=null?Z.reach*b.lengthM:(w.reachM||0.04),back=0.02*b.lengthM;
  return{circle:false,x0:mx-width/2-cx,x1:mx+width/2-cx,y0:hl-back-cy,y1:hl+reach-cy,top:!!Z.top};}
/* a flame's zone (0.1.66): a box past the front, round the weapon's mount (a nozzle's round the middle), or null */
function flameZone(b){const fl=b.flame;if(!fl)return null;const hl=b.lengthM/2,mx=fl.src==="weapon"&&b.weapon.mountM?b.weapon.mountM[0]:0,
    w=b.widthM*(FIGHT.flame.w[fl.src]||0.5)/2,cx=b.com.x,cy=b.com.y;
  return{circle:false,x0:mx-w-cx,x1:mx+w-cx,y0:hl-0.02*b.lengthM-cy,y1:hl+fl.reachM-cy,top:false};}
/* a kicker's zone (0.1.32): a box behind the back face, in the same frame, or null */
function kickZone(b){const k=b.back&&b.back.kick;if(!k)return null;const hl=b.lengthM/2,w=b.widthM*FIGHT.kickW/2,cx=b.com.x,cy=b.com.y;
  return{circle:false,x0:-w-cx,x1:w-cx,y0:-hl-k.reachM-cy,y1:-hl+0.02*b.lengthM-cy,top:false};}
/* does bot o's weapon zone (or zone Z) touch bot t? null, or {px, py} (the point on t it meets) */
function zoneTouch(o,t,Zin){const Z=Zin||o.zone;if(!Z||o.air||t.air||t.out==="pit")return null;const P=t.pw;
  if(Z.circle){const c=toWorld(o,Z.x,Z.y),q=closestOnPoly(P,c[0],c[1]);if(q[2]<=Z.r||inPoly(P,c[0],c[1]))return{px:q[0],py:q[1]};return null;}
  const R=worldPoly(o,[[Z.x0,Z.y1],[Z.x1,Z.y1],[Z.x1,Z.y0],[Z.x0,Z.y0]]);if(!sat(R,P))return null;
  const c=toWorld(o,(Z.x0+Z.x1)/2,(Z.y0+Z.y1)/2),q=closestOnPoly(P,c[0],c[1]);return{px:q[0],py:q[1]};}

/* ---- setting up ---- */
/* an arena at the class's scale, turned by k x 90 degrees (k from the seed: sim/arenas.js) */
function arenaOf(a,cls,seed){const M=classMult(cls),L=M.len;let A=typeof a==="string"?ARENAS[a]:a&&typeof a==="object"?a:null;
  if(!A)A={id:"box",name:"Test box",sizeM:FIGHT.arenaM};
  const k=((seed>>>0)>>>4)&3,rot=(x,y)=>{for(let i=0;i<k;i++){const t=x;x=-y;y=t;}return[x,y];};
  const rect=r=>{const p=rot(r[0],r[1]),q=rot(r[2],r[3]);return[Math.min(p[0],q[0])*L,Math.min(p[1],q[1])*L,Math.max(p[0],q[0])*L,Math.max(p[1],q[1])*L];};
  const side=(A.sizeM||FIGHT.arenaM)*L,P=A.pit?(Array.isArray(A.pit)?{rect:A.pit,openS:0}:A.pit):null;
  const haz=(A.hazards||[]).map(h=>{const o=Object.assign({},h);if(h.rect)o.rect=rect(h.rect);if(h.n)o.n=rot(h.n[0],h.n[1]);
    if(h.at){const p=rot(h.at[0],h.at[1]);o.at=[p[0]*L,p[1]*L];}if(h.rM)o.rM=h.rM*L;return o;});
  return{id:A.id||"custom",name:A.name||"Arena",half:side/2,wallE:A.wallE!=null?A.wallE:FIGHT.wallE,
    pit:P?{rect:rect(P.rect),openS:P.openS||0}:null,haz,turn:k,def:A};}
function newBot(spec,i,F){const b=evalBuild(spec.cfg),cfg=b.cfg,M=classMult(b.cls);
  const o={i,team:spec.team!=null?spec.team:i,name:spec.name||b.className,livery:spec.livery||null,cfg,b,driver:spec.driver||null,M,
    x:0,y:0,h:0,vx:0,vy:0,w:0,z:0,vz:0,zPeak:0,air:false,inverted:false,flipNext:false,
    m:b.massKg,I:Math.max(b.moi,1e-6),poly:b.polygon.map(p=>[p[0]-b.com.x,p[1]-b.com.y]),pw:null,rad:0,
    zone:weaponZone(b),kz:kickZone(b),fz:flameZone(b),fl:{fuel:b.flame?b.flame.fuelS:0,on:false,hit:{}},kick:{shots:b.back.kick?b.back.kick.shots:0,recharge:0},st:damageState(b,spec.damage),flags:Object.assign({esc:null,smoke:false,cell:false,bent:false},carryFlags(spec.flags)),fx:null,
    wp:{om:0,shots:b.weapon.shots||0,recharge:0,phase:0,t:0,held:null,last:{}},
    heat:{d:0,w:0,dDer:false,wDer:false},bat:b.power.batteryWs,flat:false,
    under:null,held:null,righting:0,immobileS:0,out:null,outAt:null,dazed:-1,stunNext:0,
    input:{throttle:0,steer:0,weapon:0,selfRight:0},cmd:[0,0],touch:{},wallT:null,pin:null,release:-1,releaseFrom:-1,airBy:null,invBy:null,
    stats:{dealt:0,taken:0,hits:0,landed:0,failHits:0},jd:{close:0,contact:0,retreat:0,ctrl:0}};
  o.rad=Math.max(...o.poly.map(p=>Math.hypot(p[0],p[1])));
  o.fx=damageEffects(b,o.st,o.flags);
  /* a season's spinner energy cap (rules.capJ, PR 8): the disc's top speed comes down until it stores no more than that */
  const w=b.weapon,cap=F&&F.rules.capJ;
  if(cap>0&&(w.type==="spinner"||w.type==="saw")&&w.storedJ>cap){const k=Math.sqrt(cap/w.storedJ);
    o.b=Object.assign({},b,{weapon:Object.assign({},w,{omega:w.omega*k,rpm:w.rpm*k,tipSpeed:w.tipSpeed*k,storedJ:cap,energyJ:cap,capped:true})});}
  return o;}
/* a bot's minibot (sim/parts.js MINIBOT): dropped off behind it at the bell, on its team, AI-driven at its parent's
   skill (0.5 for the player's). Only when the parent's minibot part isn't destroyed. */
function newMini(F,o){const cls=MINIBOT.cls[o.b.cls];if(!cls||o.cfg.extras.indexOf("minibot")<0)return null;
  if(partStates(o.b,o.st).minibot==="destroyed")return null;
  const sk=o.driver&&o.driver.skill!=null?o.driver.skill:0.5,i=F.bots.length;
  const m=newBot({cfg:Object.assign({},MINIBOT.cfg,{cls}),team:o.team,name:o.name+"'s minibot",livery:o.livery,driver:Object.assign({},MINIBOT.driver,{skill:sk})},i,F);
  m.mini=true;m.parent=o.i;const d=o.rad+m.rad+0.01*F.M.len;
  m.x=o.x-Math.cos(o.h)*d;m.y=o.y-Math.sin(o.h)*d;m.h=o.h;m.pw=worldPoly(m,m.poly);
  m.ai=aiNew(m,(F.seed^Math.imul(0x85EBCA6B,i+1))>>>0,F);return m;}
/* the bots that count (minibots don't, for knockouts or the judges) */
const mainBots=F=>F.bots.filter(o=>!o.mini);
function newFight(opts){opts=opts||{};const seed=(opts.seed>>>0)||1,specs=(opts.bots||[]).filter(s=>s&&s.cfg);
  const drill=opts.drill&&drillOf(opts.drill)?opts.drill:null;   // a driving-school drill (sim/school.js): its own floor and starts, and a bot may be alone
  if(specs.length<(drill?1:2))throw new Error("newFight needs two bots or more");
  const cls=normCfg(specs[0].cfg).cls,rules=Object.assign({roundS:FIGHT.roundS,koS:FIGHT.koS},opts.rules||{});
  const F={seed,rng:rng(seed),t:0,n:0,dt:1/STEP_HZ,cls,M:classMult(cls),arena:arenaOf(drill?drillOf(drill).arena:opts.arena,cls,seed),rules,bots:[],
    log:[],over:false,winner:null,reason:null,endT:null,rec:{},play:opts.play||null,fxq:opts.fx?[]:null,
    spec:{arena:opts.arena&&typeof opts.arena==="object"?opts.arena:(opts.arena||"box"),rules:opts.rules||{},drill,
      bots:specs.map(s=>({cfg:normCfg(s.cfg),team:s.team!=null?s.team:null,name:s.name||null,livery:s.livery?Object.assign({},s.livery):null,
        driver:s.driver?Object.assign({},s.driver):null,damage:s.damage?Object.assign({},s.damage):null,flags:carryFlags(s.flags)}))}};   // copies: the log is the fight as it started
  F.bots=specs.map((s,i)=>newBot(s,i,F));F.hz=F.arena.haz.map(()=>({ready:0,until:-1,hit:{},ph:0}));
  /* start: spread on a ring, facing the middle, a little jitter from the seed */
  const n=F.bots.length,R=F.arena.half*0.6;
  /* the ring is turned so the pit and the floor spinners are as far as they can be from the nearest start (distance to
     the pit's centre, or to a spinner's rim); in a 1v1, both bots equally far */
  const keep=[];if(F.arena.pit){const r=F.arena.pit.rect;keep.push([(r[0]+r[2])/2,(r[1]+r[3])/2,0]);}
  for(const h of F.arena.haz)if(h.type==="spinner")keep.push([h.at[0],h.at[1],h.rM]);   // (a flame grate is cold at the bell, so a start may sit on one)
  let off=-Math.PI/2;if(keep.length){let best=-1e9;
    for(let k=0;k<8;k++){const a0=-Math.PI/2+k*Math.PI/4/n;let m=1e9;for(let i=0;i<n;i++){const a=a0+2*Math.PI*i/n;for(const q of keep)m=Math.min(m,Math.hypot(R*Math.cos(a)-q[0],R*Math.sin(a)-q[1])-q[2]);}
      if(m>best+1e-9){best=m;off=a0;}}}
  F.bots.forEach((o,i)=>{const a=off+2*Math.PI*i/n+rRange(F.rng,-0.04,0.04);o.x=R*Math.cos(a);o.y=R*Math.sin(a);
    if(F.arena.pit){const r=F.arena.pit.rect,e=o.rad*1.2;for(let k=0;k<20&&o.x>r[0]-e&&o.x<r[2]+e&&o.y>r[1]-e&&o.y<r[3]+e;k++){o.x*=0.9;o.y*=0.9;}}   // never start over the pit
    o.h=wrapA(a+Math.PI+rRange(F.rng,-0.08,0.08));o.pw=worldPoly(o,o.poly);
    if(o.driver)o.ai=aiNew(o,(seed^Math.imul(0x9E3779B1,i+1))>>>0,F);
    else F.rec[i]={v:[[],[],[]],last:[FIGHT.inputLevels+1,FIGHT.inputLevels+1,0]};});
  /* minibots go on the end, so every main bot keeps its index (and the player is still bot 0) */
  for(const o of F.bots.slice()){const m=newMini(F,o);if(m)F.bots.push(m);}
  if(drill)drillSetup(F,drill);
  return F;}

/* ---- the log ---- */
const r2=v=>Math.round(v*100)/100;
/* where things happened, for a view to flash (newFight({fx:true}) only; the view drains it; never in the log) */
/* the vis's events (only with fx on); a hit or hazard carries what it damaged from damageBot (F.fxHit): keys, the parts it hurt, d, the share of the bot's health it took, and a, the bot that did it (none: -1) */
function fxPush(F,e){if(!F.fxq)return;const h=F.fxHit;F.fxHit=null;if(h&&e.v===h.v){e.keys=h.keys;e.d=h.d;e.a=h.a;}F.fxq.push(e);if(F.fxq.length>64)F.fxq.shift();}
/* failure flags carried in from an earlier round (a best of three): a bent disc, a smoking battery, a failsafe cell
   keeping a dead battery going, a dead speed-controller side. Only the ones set, or null */
function carryFlags(f){if(!f||typeof f!=="object")return null;const o={};if(f.bent)o.bent=true;if(f.smoke)o.smoke=true;if(f.cell)o.cell=true;
  if(f.esc==="left"||f.esc==="right")o.esc=f.esc;return Object.keys(o).length?o:null;}
function logIt(F,e){e.t=r2(F.t);F.log.push(e);return e;}
/* a hit (or a landing): a small one that destroys nothing is merged into a matching entry from the last half second
   (same kind, attacker, victim and face, and both in the weapon bay or both not), so grinding contact and little
   bounces stay one line. bay:1 marks a hit that came down into the open weapon bay (0.1.15.3); bay:2, into the bay underneath a bot
   upside down */
function logHit(F,k,a,v,face,E,res,bay){const small=E<FIGHT.microJ*F.M.mass&&!(res&&res.parts.some(p=>p.destroyed));
  if(small)for(let i=F.log.length-1,n=0;i>=0&&n<6;i--,n++){const L=F.log[i];if(F.t-L.t>=0.5)break;
    if(L.k===k&&L.a===a&&L.v===v&&L.f===face&&(L.bay||0)===(bay||0)&&!(L.x&&L.x.some(q=>q[2]))){L.E=r2(L.E+E);L.n=(L.n||1)+1;
      if(res){L.p=r2((L.p||0)+(res.plate||0));for(const p of res.parts){const q=L.x&&L.x.find(z=>z[0]===p.key);if(q)q[1]=r2(q[1]+p.dmg);else(L.x=L.x||[]).push([p.key,r2(p.dmg),0]);}}
      return L;}}
  const e={k,a,v,f:face,E:r2(E)};if(bay)e.bay=bay;if(res){e.p=r2(res.plate||0);if(res.plateBroken)e.pb=1;if(res.parts.length)e.x=res.parts.map(p=>[p.key,r2(p.dmg),p.destroyed?1:0]);}
  return logIt(F,e);}

/* ---- damage to a bot, and the failures it sets off ---- */
function fxDiff(F,o,before){const a=before,b=o.fx,n0=F.log.length,L=(k,extra)=>logIt(F,Object.assign({k:"fail",v:o.i,what:k},extra||{}));
  for(const s of ["left","right"])if(!a.sides[s].out&&b.sides[s].out)L("side",{side:s});
  if(a.power===1&&b.power<1&&b.power>0&&o.flags.smoke&&!o.flags.cell)L("smoke");
  if(!a.dead&&b.dead)L("dead",{why:b.dead});
  if(a.motorOk&&!b.motorOk&&b.weaponOk)L("motor");
  if(a.weaponOk&&!b.weaponOk)L("weapon");
  if(a.righter&&!b.righter)L("righter");
  if(!a.flexing&&b.flexing)L("flex");
  const n=F.log.length-n0;   // what broke; what only bent is logged but isn't a failure
  for(const s of ["left","right"])if(a.sides[s].bend<DAMAGE.bendLog&&b.sides[s].bend>=DAMAGE.bendLog&&!b.sides[s].out)L("bend",{side:s});
  for(const f of b.crumpled)if(a.crumpled.indexOf(f)<0)L("crumple",{f});
  return n;}
/* does a hit from above on bot t come down into its open weapon bay? The bay's share of the top (its share of the
   underside when t is upside down) x DAMAGE.bayMul. Draws from the fight's generator only when there is a share, so a
   bot with no open bay leaves the fight's sequence exactly as it was. Never for a landing (damageBot's caller decides). */
function inBay(F,t){const y=t.b.bay,p=y?(t.inverted?y.belowFrac:y.topFrac)*DAMAGE.bayMul:0;return p>0&&F.rng()<p;}
function damageBot(F,o,face,E,kind,att,opts){opts=opts||{};F.fxHit=null;if(E<=0||o.out==="pit")return null;const before=o.fx;
  const st=o.st,hadBat=st.parts.battery,hadEl=st.parts.electronics,bay=opts.bay&&kind!=="land"&&!opts.below?(o.inverted?2:1):0;   // 2: into the bay underneath, upside down
  const s0=F.fxq&&(kind==="hit"||kind==="haz")?damageShare(o.b,st):-1;   // fx only: the damage number over the bot
  const res=kind==="land"||opts.below?landHit(o.b,st,E,opts.inverted):hitFace(o.b,face,E,st,o.fx.absorbMul*(opts.absorbMul!=null?opts.absorbMul:1),bay||kind==="clash");   // a clash lands on the weapon itself
  /* a meltybrain hit hard while it spins loses its heading for a moment (0.1.34) */
  const mw=o.b.weapon;if(mw.melty&&kind!=="land"&&E>=FIGHT.melty.syncJ*F.M.mass&&o.wp.om>=FIGHT.minSpin*mw.omega&&!(o.desync>F.t)){o.desync=F.t+FIGHT.melty.syncS;logIt(F,{k:"self",v:o.i,what:"sync"});}
  if(opts.shock&&st.parts.electronics>0&&F.rng()<opts.shock*(o.b.cfg.electronics==="failsafe"?0.5:1)){st.parts.electronics=0;logIt(F,{k:"fail",v:o.i,what:"shock"});}
  if(res.hit){res.plate=res.hit.plate;res.plateBroken=res.hit.plateBroken;res.through=res.hit.through;}
  if(res.through>0)st.chassis=Math.max(0,st.chassis-res.through);
  if(res.plate==null)res.plate=0;
  const taken=(res.plate||0)+res.parts.reduce((a,p)=>a+p.dmg,0)+(res.through||0);o.stats.taken+=taken;if(att>=0&&F.bots[att]&&!o.mini)F.bots[att].stats.dealt+=taken;   // what's done to a minibot doesn't impress the judges
  /* the rolled parts of a failure */
  if(hadBat>0&&st.parts.battery<hadBat){if(st.parts.battery<=0){if(o.b.cfg.electronics==="failsafe"&&F.rng()<DAMAGE.cellSave){o.flags.cell=true;logIt(F,{k:"fail",v:o.i,what:"cell"});}}
    else if(!o.flags.smoke&&F.rng()<DAMAGE.smokeP)o.flags.smoke=true;}
  const elHp=(o.b.parts.find(p=>p.key==="electronics")||{}).hpJ||0;
  if(hadEl>0&&!o.flags.esc&&st.parts.electronics>0&&st.parts.electronics<elHp*DAMAGE.escSideAt){
    const ep=(o.b.parts.find(p=>p.key==="electronics")||{}).pos||[0,0];o.flags.esc=ep[0]<-1e-6?"left":ep[0]>1e-6?"right":F.rng()<0.5?"left":"right";
    logIt(F,{k:"fail",v:o.i,what:"esc",side:o.flags.esc});}
  o.fx=damageEffects(o.b,st,o.flags);
  if(s0>=0){const keys=res.parts.filter(p=>p.dmg>0).map(p=>p.key);if(res.plate>0&&FACES.includes(face))keys.push("armour_"+face);if(res.through>0)keys.push("chassis");
    F.fxHit={v:o.i,a:att,keys,d:damageShare(o.b,st)-s0};}
  const e=logHit(F,kind,kind==="land"?-1:att,o.i,kind==="land"?(opts.inverted?"top":"under"):face,opts.logE!=null?opts.logE:E,res,bay);
  if(kind==="land")e.inv=opts.inverted?1:0;if(!e.x)delete e.x;if(opts.gl)e.gl=1;if(!e.p)delete e.p;if(opts.tag)Object.assign(e,opts.tag);
  let broke=0;for(const p of res.parts)if(p.destroyed){broke++;logIt(F,{k:"fail",v:o.i,what:"part",key:p.key});}
  if(fxDiff(F,o,before)+broke>0)o.stats.failHits++;   // a hit that broke something (lethality: tools/fight-test.js)
  return res;}

/* ---- each step ---- */
function mobile(o){const f=o.fx;return!o.out&&!f.dead&&!o.flat&&!(f.sides.left.out&&f.sides.right.out)&&!(o.inverted&&!o.b.height.drivesInverted);}
function powerOf(o){return o.fx.power*(o.flat?0:1);}
function readInput(F,o,inputs){let u;
  if(o.ai)u=aiThink(F,o);
  else if(F.n%FIGHT.inputTick)return;   // the player's input holds between ticks
  else if(F.play&&F.play[o.i]){const p=F.play[o.i],k=Math.max(0,Math.min(F.n/FIGHT.inputTick|0,p.n-1)),Q=FIGHT.inputLevels,
      at=c=>{const v=p.ch[c]&&p.ch[c][k];return v>=0?v:c<2?Q+1:0;};   // a missing or damaged stream reads as hands off
    u={throttle:clamp1((at(0)-Q-1)/Q),steer:clamp1((at(1)-Q-1)/Q),weapon:at(2)&1,selfRight:(at(2)>>1)&1,slide:(at(2)>>2)&1};}
  else{const raw=(inputs&&inputs[o.i])||{},rec=F.rec[o.i],Q=FIGHT.inputLevels,q=v=>{v=+v||0;return Math.round(clamp1(v)*Q)+Q+1;};
    let qt=q(raw.throttle),qs=q(raw.steer);const fl=(raw.weapon?1:0)|(raw.selfRight?2:0)|(raw.slide?4:0);
    const h=(v,l)=>(Math.abs(v-l)<FIGHT.inputHyst&&v!==1&&v!==2*Q+1&&v!==Q+1)?l:v;qt=h(qt,rec.last[0]);qs=h(qs,rec.last[1]);
    rec.last=[qt,qs,fl];for(let c=0;c<3;c++)rec.v[c].push(rec.last[c]);
    u={throttle:(qt-Q-1)/Q,steer:(qs-Q-1)/Q,weapon:fl&1,selfRight:(fl>>1)&1,slide:(fl>>2)&1};}
  /* slide held (0.1.31, a strafing drive): the stick's left and right slide the bot sideways instead of turning it */
  if(u.slide){u={throttle:u.throttle,steer:0,strafe:u.steer,weapon:u.weapon,selfRight:u.selfRight};}
  o.input=u;}

function stepWeapon(F,o){const w=o.b.weapon,u=o.input,dt=F.dt,f=o.fx,p=powerOf(o)*(o.heat.wDer?BENCH.derate:1),wp=o.wp;
  if(wp.recharge>0)wp.recharge-=dt;
  const upright=!o.inverted||(o.b.height.drivesInverted&&(w.type==="spinner"||w.type==="saw"));
  if(w.type==="spinner"||w.type==="saw"){if(!(w.inertia>0))return 0;const wm=w.omega,P=w.spinPowerW*p*(f.motorOk?1:0)*(o.flags.bent?DAMAGE.bentPower:1);
    const tau0=BENCH.spinTorque*w.spinPowerW/wm,c=BENCH.windage*w.spinPowerW/(wm*wm*wm);let tq=-c*wp.om*wp.om,draw=0;
    if(u.weapon&&P>0){tq+=Math.min(tau0*p,wp.om>0?P/wp.om:tau0*p);draw=o.b.power.weaponW*o.b.powerScale*p*(wp.om<0.98*wm?1:BENCH.windage*3);}
    else tq-=FIGHT.spinDrag*tau0;
    wp.om=Math.max(0,Math.min(wm,wp.om+tq/w.inertia*dt));return draw;}
  if(w.type==="flipper"){if(u.weapon&&f.motorOk&&wp.shots>0&&wp.recharge<=0&&!o.air&&upright){wp.shots--;wp.recharge=w.rechargeS||1;fireFlipper(F,o);}return 0;}
  if(w.type==="spear"){if(u.weapon&&f.motorOk&&wp.shots>0&&wp.recharge<=0&&!o.air){wp.shots--;wp.recharge=w.rechargeS||1;fireSpear(F,o);}return 0;}   // either way up
  if(w.type==="lifter"||w.type==="grabber"){const h=wp.held,grab=w.type==="grabber",cl=!!w.clamp;
    /* a grabber (0.1.32) clamps what it lifts and carries it (grabCarry, each step); it never tips it, and only lets go when
       the button does, the power goes, or the league's hold limit is up. A clamp and lift (0.1.65) drops it from the arm */
    if(h!=null){const t=F.bots[h];if(!u.weapon||!f.motorOk||f.dead||!(p>0)||t.out||(!grab&&!zoneTouch(o,t))||t.air||o.air){
        if(cl&&!t.out&&!t.air)clampDrop(F,o,t);else{t.held=null;wp.held=null;if(grab){wp.grab=null;wp.recharge=FIGHT.grabRechargeS*Math.min(1,wp.t/FIGHT.grabHoldS);}}}
      else if((wp.t+=dt)>=(cl?FIGHT.holdMaxS:grab?Math.min(FIGHT.grabHoldS,FIGHT.holdMaxS):FIGHT.holdMaxS)){if(cl)clampDrop(F,o,t,true);else{t.held=null;wp.held=null;wp.grab=null;wp.recharge=grab?FIGHT.grabRechargeS:2;logIt(F,{k:"drop",a:o.i,v:t.i});}}
      else if(grab&&mobile(t)&&(!cl||wp.t<FIGHT.clamp.liftS)&&F.rng()<(cl?FIGHT.clamp.slip:FIGHT.grabSlip)*dt){t.held=null;wp.held=null;wp.grab=null;wp.recharge=FIGHT.grabRechargeS;logIt(F,{k:"slip",a:o.i,v:t.i});}
      else{if(!grab&&wp.t>=FIGHT.tipS&&w.liftM>=FIGHT.tipM*o.M.len){const flip=F.rng()<FIGHT.tipP;t.held=null;wp.held=null;
        launch(F,t,1.5*Math.sqrt(o.M.len),flip,o);logIt(F,{k:"tip",a:o.i,v:t.i,inv:flip?1:0});}}}
    else if(u.weapon&&f.motorOk&&upright&&!o.air&&!(wp.recharge>0)){let near=false;
      for(const t of F.bots)if(t!==o&&t.team!==o.team&&!t.out&&t.held==null&&t.m<=w.canLiftKg&&!slick(t)&&!(cl&&t.pinClear&&t.pinClear.by===o.i&&F.t<t.pinClear.until)&&zoneTouch(o,t)){near=true;
      if(grab&&(wp.ct=(wp.ct||0)+dt)<(cl?FIGHT.clamp.closeS:FIGHT.grabCloseS))break;   // the jaws take a moment to close: it has to stay in reach
      if(rimSlip(F,t)){wp.ct=0;wp.recharge=grab?FIGHT.grabCloseS:0.5;logIt(F,{k:"slip",a:o.i,v:t.i,rim:1,w:grab?"grab":"lift"});break;}   // 0.1.66: the lip skates off a saucer's rim
      wp.held=t.i;wp.ct=0;wp.t=0;t.held=o.i;
      if(grab){const l=toLocal(o,t.x,t.y);wp.grab={lx:l[0],ly:l[1],dh:wrapA(t.h-o.h)};t.under=null;
        const c=zoneTouch(o,t);if(c){damageBot(F,t,faceAt(t,c.px,c.py),FIGHT.grabJ*o.M.mass*lethalOf(F),"hit",o.i);fxPush(F,{k:"grab",x:c.px,y:c.py,E:FIGHT.grabJ*o.M.mass,v:t.i});}
        logIt(F,{k:"grab",a:o.i,v:t.i});}
      else logIt(F,{k:"lift",a:o.i,v:t.i});break;}
      if(!near)wp.ct=0;}
    return u.weapon&&f.motorOk?o.b.power.weaponW*o.b.powerScale*p:0;}
  if(w.type==="hammer"||w.type==="crusher"){const S=w.type==="hammer"?(w.swingS||0.7):FIGHT.crushS/Math.max(o.b.powerScale,0.2),
      O=w.type==="hammer"?S/2:FIGHT.crushOpenS;
    if(wp.phase===0){if(u.weapon&&f.motorOk&&upright&&!o.air){wp.phase=1;wp.t=0;
      if(w.type==="crusher")for(const t of F.bots)if(t!==o&&t.team!==o.team&&!t.out&&t.held==null&&!slick(t)&&zoneTouch(o,t)){wp.held=t.i;t.held=o.i;break;}}}
    else if(wp.phase===1){wp.t+=dt;if(wp.t>=(w.type==="hammer"?S/2:S)){strike(F,o);wp.phase=2;wp.t=0;if(wp.held!=null){F.bots[wp.held].held=null;wp.held=null;}}}
    else{wp.t+=dt;if(wp.t>=O){wp.phase=0;wp.t=0;}}
    return wp.phase===1?o.b.power.weaponW*o.b.powerScale*p:0;}
  return 0;}

/* 0.1.66: a lip that gets to a saucer slips off its rim this often (FIGHT.saucer.slipP) */
function rimSlip(F,t){return!!t.b.round&&F.rng()<FIGHT.saucer.slipP;}
/* a shell or meltybrain spun up (0.1.34): nothing can get a grip on it */
function slick(t){const s=FIGHT.slick[t.b.weapon.id];return!!s&&t.b.weapon.omega>0&&t.wp.om>=s*t.b.weapon.omega;}
/* a bot sent up: vz, a forward push, and whether it will land upside down */
/* how high a held bot is: half a lifter's or a grabber's lift, all of a clamp's once its arm is up (0.1.65) */
function heldZ(F,o){const a=F.bots[o.held],W=a.b.weapon;return W.clamp?W.liftM*Math.min(1,(a.wp.t||0)/FIGHT.clamp.liftS):((W.liftM)||0.02)*0.5;}
function launch(F,t,vz,flip,by,att,fwd){t.air=true;t.stunNext=0;t.vz=vz;t.z=Math.max(t.z,0.001);t.zPeak=t.z;t.flipNext=!!flip;t.under=null;t.held=null;
  t.airBy=by?by.i:att!=null?att:null;
  if(by){const f=[Math.cos(by.h),Math.sin(by.h)],v=(FIGHT.flipFwd+(fwd||0))*Math.sqrt(by.M.len);t.vx+=f[0]*v;t.vy+=f[1]*v;t.w+=rRange(F.rng,-6,6);}}
function invertChance(F,hM){const a=FIGHT.invertM[0]*F.M.len,b=FIGHT.invertM[1]*F.M.len;return FIGHT.invertMax*Math.max(0,Math.min(1,(hM-a)/(b-a)));}
function fireFlipper(F,o){const w=o.b.weapon,stroke=part("weapon",o.b.cfg.weapon).strokeMm*o.M.len/1000;let hit=false;
  for(const t of F.bots){if(t===o||t.team===o.team||t.out)continue;const c=zoneTouch(o,t);if(!c)continue;hit=true;
    if(t.m>w.canLiftKg){logIt(F,{k:"flip",a:o.i,v:t.i,h:0,heavy:1});continue;}
    if(rimSlip(F,t)){logIt(F,{k:"slip",a:o.i,v:t.i,rim:1,w:"flip"});continue;}   // 0.1.66: the plate skates off a saucer's rim
    const h=Math.max(0,w.launchJ*K.flipEff/(t.m*K.g)-stroke),flip=F.rng()<invertChance(F,h);if(!o.mini&&!t.mini)o.jd.ctrl+=FIGHT.flipCtrlS[F.cls]||0;
    launch(F,t,Math.sqrt(2*K.g*h),flip,o,null,FIGHT.flipThrow[F.cls]||0);t.stunNext=FIGHT.flipStunS[F.cls]||0;logIt(F,{k:"flip",a:o.i,v:t.i,h:r2(h),inv:flip?1:0});
    damageBot(F,t,faceAt(t,c.px,c.py),w.launchJ*FIGHT.flipDmg*(w.bite||1)*lethalOf(F),"hit",o.i);fxPush(F,{k:"flip",x:c.px,y:c.py,E:w.launchJ,v:t.i});o.stats.hits++;}
  if(!hit)logIt(F,{k:"flip",a:o.i,v:-1});}
const deflectOf=(t,face)=>t.b.armourMapJ[face].deflect*crumpleMul(t.b,t.st,face);   // a crumpled plate turns less aside
function lethalOf(F){return FIGHT.lethal[F.cls]||1;}
/* the piston spear (0.1.64): the first bot in the stroke's box takes the stab on the face it meets, through part of that
   face's absorb, and a shove away along the spear; a sloped front can turn the point aside */
function fireSpear(F,o){const w=o.b.weapon,S=FIGHT.spear;
  for(const t of F.bots){if(t===o||t.team===o.team||t.out)continue;const c=zoneTouch(o,t);if(!c)continue;
    const face=faceAt(t,c.px,c.py),E0=w.energyJ*(w.bite||1)*(1+FIGHT.biteJitter*(2*F.rng()-1)),sl=face==="front"&&!t.inverted?slopeOf(t):0;
    const dfl=F.rng()<Math.min(0.9,deflectOf(t,face)+S.slope*sl),E=E0*S.share*(dfl?FIGHT.glance:1)*lethalOf(F);
    damageBot(F,t,face,E,"hit",o.i,{absorbMul:S.absorb,gl:dfl});fxPush(F,{k:"hit",x:c.px,y:c.py,E,v:t.i});o.stats.hits++;o.wp.last[t.i]=F.t;
    const J=Math.sqrt(2*t.m*E0*S.shove*(dfl?FIGHT.glance:1)),dx=Math.cos(o.h),dy=Math.sin(o.h);
    impulseAt(t,dx*J,dy*J,c.px,c.py);impulseAt(o,-dx*J*S.recoil,-dy*J*S.recoil,c.px,c.py);
    if(t.under&&t.under.by===o.i)t.under=null; /* the stab knocks it off our own wedge: a front holds it for one shot, not twenty */
    return;}
  logIt(F,{k:"stab",a:o.i,v:-1});}
/* the kicker (0.1.32, b.back.kick): on the weapon button, a bot touching the back is flicked up and away behind it.
   Its own gas: shots and a recharge of its own */
function stepKick(F,o){const k=o.b.back.kick,q=o.kick;if(!k)return;if(q.recharge>0)q.recharge-=F.dt;
  if(!o.input.weapon||q.shots<=0||q.recharge>0||o.air||o.inverted||o.fx.dead||!(o.st.parts.back>0)||!(powerOf(o)>0))return;
  let hit=null;for(const t of F.bots){if(t===o||t.team===o.team||t.out||t.held!=null)continue;const c=zoneTouch(o,t,o.kz);if(c){hit=[t,c];break;}}
  if(!hit)return;q.shots--;q.recharge=k.rechargeS;const[t,c]=hit;
  if(t.m>k.canLiftKg){logIt(F,{k:"kick",a:o.i,v:t.i,h:0,heavy:1});return;}
  if(rimSlip(F,t)){logIt(F,{k:"slip",a:o.i,v:t.i,rim:1,w:"kick"});return;}
  const h=Math.max(0,k.launchJ*K.flipEff/(t.m*K.g)-k.strokeM),flip=F.rng()<invertChance(F,h);
  launch(F,t,Math.sqrt(2*K.g*h),flip,null,o.i);t.stunNext=FIGHT.flipStunS[F.cls]||0;if(!o.mini&&!t.mini)o.jd.ctrl+=(FIGHT.flipCtrlS[F.cls]||0)/2;const v=FIGHT.kickFwd*Math.sqrt(o.M.len);t.vx-=Math.cos(o.h)*v;t.vy-=Math.sin(o.h)*v;t.w+=rRange(F.rng,-5,5);
  logIt(F,{k:"kick",a:o.i,v:t.i,h:r2(h),inv:flip?1:0});
  damageBot(F,t,faceAt(t,c.px,c.py),k.launchJ*FIGHT.flipDmg*lethalOf(F),"hit",o.i);fxPush(F,{k:"kick",x:c.px,y:c.py,E:k.launchJ,v:t.i});o.stats.hits++;}
/* a flame (0.1.66, b.flame): on the weapon button, while there is fuel, it burns what is in its zone (FIGHT.flame). Either
   way up. A nozzle lights only with a bot in front of it; a flamethrower burns whenever it is held. The log has "fire" when
   it lights and "burn" for each burn (merged like small hits) */
function stepBurn(F,o){const fl=o.b.flame,q=o.fl;if(!fl)return;const was=q.on;q.on=false;
  if(!o.input.weapon||q.fuel<=0||o.air||o.fx.dead||!(powerOf(o)>0)||(fl.src==="weapon"?!o.fx.weaponOk:!(o.st.parts.front>0)))return;
  const T=[];for(const t of F.bots){if(t===o||t.team===o.team||t.out||t.air)continue;const c=zoneTouch(o,t,o.fz);if(c)T.push([t,c]);}
  if(fl.src==="front"&&!T.length)return;
  q.on=true;q.fuel=Math.max(0,q.fuel-F.dt);if(!was)logIt(F,{k:"fire",a:o.i,v:T.length?T[0][0].i:-1});
  const G=FIGHT.flame,k=fl.heatFrac*F.dt;
  for(const[t,c]of T){const hb=t.b.heat,h=t.heat;
    if(hb&&hb.drive)h.d=Math.max(h.d,Math.min(hb.drive.budgetJ*FIGHT.flameCap,h.d+k*hb.drive.budgetJ));
    if(hb&&hb.weapon)h.w=Math.max(h.w,Math.min(hb.weapon.budgetJ*FIGHT.flameCap,h.w+k*hb.weapon.budgetJ));
    if(!o.mini&&!t.mini&&!(t.touch[o.i]!=null&&F.t-t.touch[o.i]<0.1))o.jd.contact+=F.dt*G.judge;   // touching, stepJudge counts it already
    if(F.t<(q.hit[t.i]||0))continue;q.hit[t.i]=F.t+G.tickS;
    const face=faceAt(t,c.px,c.py),E=fl.burnJps*G.tickS*lethalOf(F);
    damageBot(F,t,face,E,"burn",o.i,{absorbMul:G.absorb});fxPush(F,{k:"burn",x:c.px,y:c.py,E,v:t.i});}}
/* a grabber carrying what it holds (0.1.32): the held bot is put back where it was clamped, in the grabber's frame, and
   moves with it */
function grabCarry(F,o){const g=o.wp.grab,h=o.wp.held;if(!g||h==null)return;const t=F.bots[h];if(!t||t.held!==o.i){o.wp.grab=null;return;}
  const p=toWorld(o,g.lx,g.ly);t.x=p[0];t.y=p[1];t.h=wrapA(o.h+g.dh);t.vx=o.vx-o.w*(p[1]-o.y);t.vy=o.vy+o.w*(p[0]-o.x);t.w=o.w;t.pw=worldPoly(t,t.poly);}
/* a clamp and lift lets go (0.1.65): what it holds falls from the arm's height, and may land on its back */
function clampDrop(F,o,t,rule){const wp=o.wp,C=FIGHT.clamp,hM=t.z||0,top=o.b.weapon.liftM||1,flip=F.rng()<C.flipP*Math.min(1,hM/top);
  t.held=null;wp.held=null;wp.grab=null;wp.recharge=C.rechargeS;launch(F,t,0,flip,null,o.i);logIt(F,{k:"drop",a:o.i,v:t.i,h:r2(hM),r:rule?1:0});
  if(rule){o.release=F.t+FIGHT.releaseS;o.releaseFrom=t.i;t.pinClear={by:o.i,until:F.t+FIGHT.releaseS+FIGHT.pinClearS};}}   // the hold rule, as for a pin (0.1.57): back off, and no grabbing it straight back
/* the grabber holding o, if one is */
function grabberOf(F,o){if(o.held==null)return null;const a=F.bots[o.held];return a&&a.b.weapon.type==="grabber"&&a.wp.held===o.i?a:null;}
function strike(F,o){const w=o.b.weapon,isC=w.type==="crusher";
  for(const t of F.bots){if(t===o||t.team===o.team||t.out)continue;const c=zoneTouch(o,t);if(!c)continue;
    let E=w.energyJ*(w.bite||1)*(1+FIGHT.biteJitter*(2*F.rng()-1))*(isC?1:FIGHT.hammerShare)*(o.under?WEDGE_RULES.underBite:1)*lethalOf(F);
    const bay=inBay(F,t),dfl=!bay&&!isC&&!(t.under&&t.under.by===o.i)&&F.rng()<deflectOf(t,"top");if(dfl)E*=FIGHT.glance;   // into the bay: no plate to glance off
    damageBot(F,t,"top",E,"hit",o.i,{absorbMul:isC?FIGHT.crushAbsorb:1,gl:dfl,bay});fxPush(F,{k:"hit",x:c.px,y:c.py,E,v:t.i});o.stats.hits++;o.wp.last[t.i]=F.t;return;}}
/* two spinning weapons that meet (FIGHT.clash). A saw comes down from above, so it never clashes */
function clashReady(o){const w=o.b.weapon;return w.type==="spinner"&&w.inertia>0&&!!o.zone&&!o.zone.top&&o.fx.weaponOk&&!o.air&&!o.out&&
  !(o.inverted&&!o.b.height.drivesInverted)&&o.wp.om>=FIGHT.clash.minSpin*w.omega;}
/* where two weapon zones overlap: [x, y] in the world, or null */
function zonesMeet(A,B){const p=A.zone,q=B.zone,box=(o,Z)=>worldPoly(o,[[Z.x0,Z.y1],[Z.x1,Z.y1],[Z.x1,Z.y0],[Z.x0,Z.y0]]);
  if(p.circle&&q.circle){const a=toWorld(A,p.x,p.y),b=toWorld(B,q.x,q.y),d=Math.hypot(b[0]-a[0],b[1]-a[1]);if(d>p.r+q.r)return null;
    const k=p.r/(p.r+q.r);return[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k];}
  if(p.circle||q.circle){const C=p.circle?A:B,R=p.circle?B:A,c=toWorld(C,C.zone.x,C.zone.y),P=box(R,R.zone),m=closestOnPoly(P,c[0],c[1]);
    return m[2]<=C.zone.r||inPoly(P,c[0],c[1])?[m[0],m[1]]:null;}
  const P=box(A,p),Q=box(B,q),n=sat(P,Q);return n?contactPoint(P,Q,n):null;}
function weaponClash(F,A,B){if(A.team===B.team||!clashReady(A)||!clashReady(B))return;
  const dx=B.x-A.x,dy=B.y-A.y,far=A.rad+B.rad+A.b.weapon.radiusM*2+B.b.weapon.radiusM*2;if(dx*dx+dy*dy>far*far)return;
  const gap=(o,t)=>o.wp.last[t.i]!=null&&F.t-o.wp.last[t.i]<FIGHT.hitGapS*(o.b.weapon.hitGap||1);if(gap(A,B)||gap(B,A))return;
  const c=zonesMeet(A,B);if(!c)return;const C=FIGHT.clash,round=WEDGE_RULES.allGuard;
  if(round[A.b.weapon.id]||round[B.b.weapon.id]){const m=A.wp.miss||(A.wp.miss={});   // rolled once a pass, not once a step
    if(F.t<(m[B.i]||0))return;if(F.rng()>=C.roundP){m[B.i]=F.t+FIGHT.hitGapS;return;}}
  const fa=!!FIGHT.horizontal[A.b.weapon.id],fb=!!FIGHT.horizontal[B.b.weapon.id],ka=fa===fb?1:fa?C.flat:1/C.flat;   // ka: how much more of it A's weapon takes, 1 / ka for B's
  const tip=(o,k)=>{const w=o.b.weapon,r=Math.max(w.radiusM,1e-3);return{m:w.inertia/(r*r),v:o.wp.om*r,r,k};},a=tip(A,ka),b=tip(B,1/ka);
  const J=C.exch*(1+C.jitter*(2*F.rng()-1))*(a.v+b.v)*a.m*b.m/(a.m+b.m);let E=0;
  for(const[o,q]of[[A,a],[B,b]]){const v=q.v-Math.min(q.v*C.maxLoss,J/q.m*q.k);E+=0.5*q.m*(q.v*q.v-v*v);o.wp.om=v/q.r;}
  for(const[o,t]of[[A,B],[B,A]]){if(!round[t.b.weapon.id])o.wp.last[t.i]=F.t;o.stats.hits++;}
  /* thrown apart along the line between them, and round the rim when a flat disc is in it: the pair's momentum is kept */
  const l=Math.hypot(dx,dy)||1,flat=fa||fb?C.side:0,fl=Math.hypot(1,flat),
    nx=(dx/l-flat*dy/l)/fl,ny=(dy/l+flat*dx/l)/fl,K0=Math.sqrt(2*E*C.kick*A.m*B.m/(A.m+B.m));
  impulseAt(A,-nx*K0,-ny*K0,c[0],c[1]);impulseAt(B,nx*K0,ny*K0,c[0],c[1]);
  fxPush(F,{k:"clash",x:c[0],y:c[1],E,v:B.i,a:A.i});
  for(const[o,t,q]of[[A,B,b],[B,A,a]])damageBot(F,t,faceAt(t,c[0],c[1]),E*C.wear*q.k*lethalOf(F),"clash",o.i,{logE:E});}
/* spinner hits: whenever the disc's zone touches another bot and the disc is up to speed */
function spinnerHits(F,o){const w=o.b.weapon,wp=o.wp;if(!(w.type==="spinner"||w.type==="saw")||!(w.inertia>0)||!o.fx.weaponOk||o.air)return;
  if(o.inverted&&!o.b.height.drivesInverted)return;
  for(const t of F.bots){if(t===o||t.team===o.team||t.out||t.air)continue;const c=zoneTouch(o,t);if(!c)continue;
    const face=o.zone.top?"top":faceAt(t,c.px,c.py);
    if(w.type==="saw"&&wp.om>=0.5*w.omega&&w.sawJps>0){const gb=wp.grBay||(wp.grBay={}),q=gb[t.i];   /* the grind rolls for the bay once a half second, so its log lines merge */
      const bay=q&&F.t-q.t<0.5?q.b:(gb[t.i]={t:F.t,b:inBay(F,t)}).b;damageBot(F,t,"top",w.sawJps*F.dt,"grind",o.i,{bay});}
    if(wp.om<FIGHT.minSpin*(w.minSpin||1)*w.omega||(wp.last[t.i]!=null&&F.t-wp.last[t.i]<FIGHT.hitGapS*(w.hitGap||1)))continue;
    const stored=0.5*w.inertia*wp.om*wp.om,full=wp.om>=0.98*w.omega;
    let bite=Math.min(0.98,w.bite*(1+FIGHT.biteJitter*(2*F.rng()-1)))*(o.under?(WEDGE_RULES.underBiteBy[w.id]||WEDGE_RULES.underBite):1);
    const sl=face==="front"&&!t.inverted?slopeOf(t):0,slope=FIGHT.horizontal[w.id]?sl:0;
    const lip=sl>0&&FIGHT.lip[w.id]||1;
    const bay=face==="top"&&inBay(F,t),dfl=lip===1&&!bay&&!(t.under&&t.under.by===o.i)&&F.rng()<Math.min(0.9,deflectOf(t,face)+slope);if(dfl)bite*=FIGHT.glance;
    const E=stored*Math.min(0.98,bite*lip)*(o.flags.bent?DAMAGE.bentMul:1);wp.om*=Math.sqrt(Math.max(0,1-bite));wp.last[t.i]=F.t;o.stats.hits++;
    const shock=E>=FIGHT.shock.minShare*0.5*w.inertia*w.omega*w.omega?FIGHT.shock.p[F.cls]||0:0;
    damageBot(F,t,face,E*FIGHT.damageShare*(FIGHT.damageBy[w.id]||1)*lethalOf(F),"hit",o.i,{logE:E,gl:dfl,shock,bay});fxPush(F,{k:"hit",x:c.px,y:c.py,E,v:t.i});
    /* the throw: away from the disc (hsp: round the rim), part of it upward; the attacker takes recoil */
    const J=Math.sqrt(2*t.m*E*FIGHT.throwShare);let dx,dy;
    if(o.zone.circle){const cc=toWorld(o,o.zone.x,o.zone.y),rx=c.px-cc[0],ry=c.py-cc[1],l=Math.hypot(rx,ry)||1;dx=0.3*rx/l-0.7*ry/l;dy=0.3*ry/l+0.7*rx/l;}
    else{dx=Math.cos(o.h);dy=Math.sin(o.h);}
    const l=Math.hypot(dx,dy)||1,up=FIGHT.up[w.id]!=null?FIGHT.up[w.id]:0,jh=J*Math.sqrt(1-up*up);dx/=l;dy/=l;
    impulseAt(t,dx*jh,dy*jh,c.px,c.py);
    if(up>0){const vz=J*up/t.m*Math.sqrt(Math.pow(Math.max(1,F.M.len),FIGHT.throwLen)),hM=vz*vz/(2*K.g);if(hM>=FIGHT.airM*t.M.len)launch(F,t,vz,F.rng()<invertChance(F,hM),null,o.i);}   // a smaller hop is a jolt, not a flight
    const kick=jh*FIGHT.recoilShare*(w.recoil||0);impulseAt(o,-dx*kick,-dy*kick,c.px,c.py);
    /* a vertical spinner can throw itself over on a big hit */
    const sf=FIGHT.selfFlip[w.id];if(sf&&!o.air&&F.rng()<sf*Math.min(1,E/(0.5*w.inertia*w.omega*w.omega))){const h=FIGHT.invertM[0]*o.M.len;
      launch(F,o,Math.sqrt(2*K.g*h),true,null,null);logIt(F,{k:"self",v:o.i,what:"flip"});}
    /* self-damage: a big hit bends the disc; a huge one at full speed shears the shaft */
    if(!o.flags.bent&&E>w.bendJ*(0.85+0.3*F.rng())){o.flags.bent=true;o.fx=damageEffects(o.b,o.st,o.flags);logIt(F,{k:"self",v:o.i,what:"bent",E:r2(E)});}
    if(full&&E>w.shearJ*(0.8+0.4*F.rng())&&o.st.parts.weapon>0){const before=o.fx;o.st.parts.weapon=0;o.fx=damageEffects(o.b,o.st,o.flags);logIt(F,{k:"self",v:o.i,what:"shear",E:r2(E)});fxDiff(F,o,before);}}}

/* backing off after the pin limit: drive straight away from the bot it pinned, forwards or backwards, whichever face
   is nearer to away (a pin made with the rear drives off forwards; side-on it slides off along its heading) */
function releaseInput(F,o){const v=F.bots[o.releaseFrom];if(!v)return{throttle:-FIGHT.releaseThr,steer:0,weapon:0,selfRight:0};
  const c=Math.cos(o.h)*(o.x-v.x)+Math.sin(o.h)*(o.y-v.y);return{throttle:(c<0?-1:1)*FIGHT.releaseThr,steer:0,weapon:0,selfRight:0};}
function stepDrive(F,o){const dt=F.dt,b=o.b,d=b.drive,f=o.fx,g=K.g,u=o.release>F.t?releaseInput(F,o):o.input;let draw=0;
  const fw=[Math.cos(o.h),Math.sin(o.h)],rt=[Math.sin(o.h),-Math.cos(o.h)];
  if(o.air||grabberOf(F,o)){o.cmd=[0,0];return 0;}   // carried in a grabber (0.1.32): its wheels are off the floor
  const go=mobile(o)&&!o.righting&&!(o.dazed>F.t),p=powerOf(o)*(o.heat.dDer?BENCH.derate:1);
  const wb=b.wheelbase,gripMul=o.held!=null?FIGHT.liftGrip:o.under?Math.min(1,((WEDGE_RULES.underGripClass[F.cls]||WEDGE_RULES.underGrip)+(o.under.grip||0))*wb.underMul):1;
  const vF=o.vx*fw[0]+o.vy*fw[1],half=b.trackM/2||b.widthM/2,v0=d.v0*Math.sqrt(Math.max(p,0.01))*(b.weapon.clamp&&o.wp.grab&&o.wp.held!=null?FIGHT.clamp.carryV:1),N=o.m*g;
  /* a bot that can't drive (knocked out, flat, both sides gone, or on its lid) isn't on its tyres as far as the floor cares:
     it slides on metal, the same lengthways, sideways and round (0.1.56; it slid like a bot on wheels, easy one way only) */
  if(!mobile(o)){o.cmd=[0,0];const sp=Math.hypot(o.vx,o.vy),dv=FIGHT.slideMu*g*gripMul*dt,k=sp>dv?1-dv/sp:0;o.vx*=k;o.vy*=k;
    const sc=FIGHT.slideMu*N*half*gripMul/o.I*dt;o.w=Math.abs(o.w)<=sc?0:o.w-Math.sign(o.w)*sc;return 0;}
  /* a meltybrain spun up (0.1.34): the whole bot is the weapon, so it can't skid-steer; it drives by pulsing its wheels once
     a turn. Its heading is the light the driver steers by: steer turns it at FIGHT.melty.turn, the throttle drives along
     it. Out of sync (a hard hit) the heading wanders */
  if((b.weapon.melty||b.weapon.thwack)&&b.weapon.omega>0&&o.wp.om>=FIGHT.minSpin*b.weapon.omega){const Mt=b.weapon.thwack?FIGHT.thwack:FIGHT.melty;o.w=0;o.cmd=[0,0];
    if(go){o.h=wrapA(o.h-clamp1(u.steer)*Mt.turn*dt);if(o.desync>F.t)o.h=wrapA(o.h+(2*F.rng()-1)*Mt.wobble*dt);}
    const vt=go?clamp1(u.throttle)*v0*Mt.speed:0,am=Mt.accel*b.grip*g*gripMul*dt,dv=Math.max(-am,Math.min(am,vt-vF));o.vx+=fw[0]*dv;o.vy+=fw[1]*dv;
    const vL=o.vx*rt[0]+o.vy*rt[1],lt=Math.min(Math.abs(vL),FIGHT.latGrip*Mt.lat*b.grip*g*gripMul*dt);o.vx-=rt[0]*Math.sign(vL)*lt;o.vy-=rt[1]*Math.sign(vL)*lt;
    return go?b.power.driveW*b.powerScale*p*Math.abs(u.throttle)/2:0;}
  let cL=go?clamp1(u.throttle+u.steer):0,cR=go?clamp1(u.throttle-u.steer):0;
  o.cmd=[cL,cR];let FL=0,FR=0;
  const sL=o.inverted?f.sides.right:f.sides.left,sR=o.inverted?f.sides.left:f.sides.right;   // upside down, the chassis's left wheels are on the right
  for(const s of [0,1]){const sd=s?sR:sL,cmd=s?cR:cL,vs=vF+(s?1:-1)*o.w*half;
    if(sd.out||!go)continue;
    let Fs=d.f0/2*p*sd.push*(cmd-(v0>0?vs/v0:0));const T=b.grip*N/2*sd.grip*gripMul;Fs=Fs>T?T:Fs<-T?-T:Fs;
    if(s)FR=Fs;else FL=Fs;draw+=b.power.driveW*b.powerScale*p*Math.abs(cmd)/2;}
  /* rolling resistance (harder with dead motors), never past a standstill */
  const crr=K.crr*N*(go?1:FIGHT.deadDrag)*gripMul*wb.crrMul*f.drag,Fr=Math.abs(vF)*o.m/dt<crr?-vF*o.m/dt:-Math.sign(vF)*crr;
  /* carrying (0.1.32): the push moves both, and the held bot's back end drags on the floor */
  const cb=o.wp.grab&&o.wp.held!=null?F.bots[o.wp.held]:null,cw=cb?o.m/(o.m+cb.m):1,
    cd=cb?(b.weapon.clamp?FIGHT.clamp.drag:FIGHT.grabDrag)*cb.m*g:0,Fc=!cd?0:Math.abs(vF)*(o.m+cb.m)/dt<cd?-vF*(o.m+cb.m)/dt:-Math.sign(vF)*cd;
  const aF=(FL+FR+Fr+Fc)/o.m*cw;o.vx+=fw[0]*aF*dt;o.vy+=fw[1]*aF*dt;
  /* tyres don't slide sideways easily (mecanum rollers do: latMul). A strafing drive (0.1.31: mecanum, swerve) drives the
     sideways speed to what it's asked for instead of to nothing, as hard as its grip allows; upside down, right is left */
  let vT=0,lg=FIGHT.latGrip*b.grip*g*gripMul*wb.latMul*dt;
  if(wb.strafe>0&&go&&u.strafe){const sl=f.sides.left.out||f.sides.right.out?0.5:1;vT=clamp1(u.strafe)*v0*wb.strafe*sl*Math.min(1,f.sides.left.push+f.sides.right.push);
    lg=Math.max(lg,FIGHT.latGrip*b.grip*g*gripMul*dt*wb.strafe);draw+=b.power.driveW*b.powerScale*p*Math.abs(u.strafe)*0.5;}
  const vL=o.vx*rt[0]+o.vy*rt[1]-vT,lat=Math.min(Math.abs(vL),lg);o.vx-=rt[0]*Math.sign(vL)*lat;o.vy-=rt[1]*Math.sign(vL)*lat;
  /* a bent wheel steers: the bot curves towards its more bent side as it rolls (upside down, that side is on the other hand) */
  if(f.pull)o.h=wrapA(o.h+DAMAGE.pull*(o.inverted?-f.pull:f.pull)*vF*dt/b.lengthM);
  /* yaw: the two sides' difference, less the scrub of turning a skid-steer */
  const gy=FIGHT.gyro[b.weapon.id]&&b.weapon.omega>0?1-Math.min(0.9,FIGHT.gyro[b.weapon.id]*(FIGHT.gyroClass[F.cls]||1))*Math.min(1,o.wp.om/b.weapon.omega):1;
  const scrubT=FIGHT.scrub*b.grip*N*half*gripMul*wb.scrubMul*f.drag;
  /* never so much that full lock can't beat the scrub (0.1.35: a spun-up shell, or a heavyweight's disc, could not turn at all) */
  const gyF=gy<1?Math.max(gy,Math.min(1,FIGHT.gyroFloor*scrubT/Math.max(1e-9,2*half*Math.min(d.f0/2*p,b.grip*N/2*gripMul)))):1;
  o.w+=(FR-FL)*half/o.I*dt*gyF*cw;const scrub=scrubT/o.I*dt*cw;o.w=Math.abs(o.w)<=scrub?0:o.w-Math.sign(o.w)*scrub;
  return draw;}

function stepHeat(F,o,driveW,weaponW){const h=o.b.heat,q=o.heat,dt=F.dt,full=o.b.power;
  q.d=Math.max(0,q.d+(h.drive.rateW*(full.driveW>0?driveW/(full.driveW*o.b.powerScale):0)-h.drive.coolW)*dt);
  if(!q.dDer&&q.d>=h.drive.budgetJ){q.dDer=true;logIt(F,{k:"heat",v:o.i,what:"drive"});}else if(q.dDer&&q.d<=BENCH.recoverAt*h.drive.budgetJ)q.dDer=false;
  if(h.weapon){q.w=Math.max(0,q.w+(h.weapon.rateW*(full.weaponW>0?weaponW/(full.weaponW*o.b.powerScale):0)-h.weapon.coolW)*dt);
    if(!q.wDer&&q.w>=h.weapon.budgetJ){q.wDer=true;logIt(F,{k:"heat",v:o.i,what:"weapon"});}else if(q.wDer&&q.w<=BENCH.recoverAt*h.weapon.budgetJ)q.wDer=false;}
  o.bat-=(driveW+weaponW+full.idleW)*dt;if(o.bat<=0&&!o.flat){o.bat=0;o.flat=true;logIt(F,{k:"fail",v:o.i,what:"flat"});}}

/* bots touching: push apart, bounce, rub; the wedge rule; small damage from hard knocks */
function collide(F,A,B){if(A.air||B.air||A.out==="pit"||B.out==="pit")return;
  if(grabberOf(F,A)===B||grabberOf(F,B)===A){A.touch[B.i]=F.t;B.touch[A.i]=F.t;return;}   // a grabber and what it carries move as one
  const dx=B.x-A.x,dy=B.y-A.y;if(dx*dx+dy*dy>(A.rad+B.rad)*(A.rad+B.rad))return;
  const n=sat(A.pw,B.pw);if(!n)return;const cp=contactPoint(A.pw,B.pw,n),px=cp[0],py=cp[1];
  A.touch[B.i]=F.t;B.touch[A.i]=F.t;
  const ima=1/A.m,imb=1/B.m,corr=Math.max(0,n.depth-0.0005)*0.8/(ima+imb);
  A.x-=n.nx*corr*ima;A.y-=n.ny*corr*ima;B.x+=n.nx*corr*imb;B.y+=n.ny*corr*imb;
  const ra=[px-A.x,py-A.y],rb=[px-B.x,py-B.y];
  const va=[A.vx-A.w*ra[1],A.vy+A.w*ra[0]],vb=[B.vx-B.w*rb[1],B.vy+B.w*rb[0]],vr=[vb[0]-va[0],vb[1]-va[1]],vn=vr[0]*n.nx+vr[1]*n.ny;
  const fa=faceAt(A,px,py),fb=faceAt(B,px,py);
  wedgeRule(F,A,B,fa,fb);
  if(vn<0){const ca=ra[0]*n.ny-ra[1]*n.nx,cb=rb[0]*n.ny-rb[1]*n.nx,km=ima+imb+ca*ca/A.I+cb*cb/B.I;
    const jn=-(1+FIGHT.restitution)*vn/km;impulseAt(A,-n.nx*jn,-n.ny*jn,px,py);impulseAt(B,n.nx*jn,n.ny*jn,px,py);
    const tx=-n.ny,ty=n.nx,vt=vr[0]*tx+vr[1]*ty,ta=ra[0]*ty-ra[1]*tx,tb=rb[0]*ty-rb[1]*tx,kt=ima+imb+ta*ta/A.I+tb*tb/B.I;
    let jt=-vt/kt;const lim=FIGHT.contactMu*jn*(A.b.round||B.b.round?FIGHT.saucer.mu:1);   // 0.1.66: pushes slide off a saucer's curve
    jt=jt>lim?lim:jt<-lim?-lim:jt;impulseAt(A,-tx*jt,-ty*jt,px,py);impulseAt(B,tx*jt,ty*jt,px,py);
    const mu=1/(ima+imb),Elost=0.5*mu*vn*vn*(1-FIGHT.restitution*FIGHT.restitution)*FIGHT.ramShare;
    if(Elost>FIGHT.ramMinJ*F.M.mass){const foe=A.team!==B.team;   // a knock from a teammate still hurts but earns nothing with the judges
      damageBot(F,A,fa,Elost*ramOf(B,fb),"ram",foe?B.i:-1);damageBot(F,B,fb,Elost*ramOf(A,fa),"ram",foe?A.i:-1);fxPush(F,{k:"ram",x:px,y:py,E:Elost});}}}
/* the edge a face meets the floor with: the front's (its fitted front's while that lasts, 0.1.32), a rear wedge's on the
   back while it lasts, else the clearance */
function edgeOf(o,face){const h=o.b.height;
  if(face==="front")return o.b.front.id!=="none"&&!(o.st.parts.front>0)?h.frontBareMm:h.frontEdgeMm;
  if(face==="back")return o.b.back.id!=="none"&&o.st.parts.back>0?h.backEdgeMm:h.clearanceMm;
  return h.clearanceMm;}
/* how sloped a bot's front is to a disc (FIGHT.slope by weapon, or its fitted front's slope while that lasts) */
function slopeOf(t){const f=t.b.front;return f.slope>0&&t.st.parts.front>0?f.slope:FIGHT.slope[t.b.weapon.type]||0;}
/* x the damage a ram with this face does (a spike, 0.1.32, while it lasts) */
function ramOf(o,face){const q=face==="front"?o.b.front:face==="back"?o.b.back:null;return q&&q.ramMul!==1&&o.st.parts[face]>0?q.ramMul:1;}
function wedgeRule(F,A,B,fa,fb){const tol=WEDGE_RULES.tolMm*F.M.edge,hold=WEDGE_RULES.holdS;
  const guard=(Y,fy)=>{const g=fy==="front"&&WEDGE_RULES.discGuard[Y.b.weapon.id]||WEDGE_RULES.allGuard[Y.b.weapon.id];return!!g&&Y.b.weapon.omega>0&&Y.wp.om>=g*Y.b.weapon.omega;};
  const can=(X,Y,fy)=>!(X.inverted&&!X.b.height.drivesInverted)&&!guard(Y,fy);
  const rim=(Y,fy)=>{const e=edgeOf(Y,fy),r=Y.b.height.rimMm;return r!=null&&r<e?r:e;};   // 0.1.66: a saucer meets it with its rim
  const under=(X,Y,fy)=>can(X,Y,fy)&&edgeOf(X,"front")<rim(Y,fy)-tol;
  const underBack=(X,Y,fy)=>X.b.back.id!=="none"&&can(X,Y,fy)&&edgeOf(X,"back")<rim(Y,fy)-tol;   // a rear wedge (0.1.32) gets under too
  let win=null,by="front";
  if(fa==="front"&&under(A,B,fb))win=[A,B];else if(fb==="front"&&under(B,A,fa))win=[B,A];
  else if(fa==="back"&&underBack(A,B,fb)){win=[A,B];by="back";}else if(fb==="back"&&underBack(B,A,fa)){win=[B,A];by="back";}
  else if(fa==="front"&&fb==="front"&&Math.abs(edgeOf(A,"front")-edgeOf(B,"front"))<=tol){
    const sc=o=>(o.cfg.extras.indexOf("skid")>=0?2:0)+(["wedge","lifter","flipper"].indexOf(o.b.weapon.type)>=0?part("weaponMaterial",o.cfg.weaponMaterial).hp/1000:part("chassis",o.cfg.chassis).hp/1000);
    const a=sc(A),b=sc(B);if(Math.abs(a-b)>1e-9)win=a>b?[A,B]:[B,A];if(win&&!can(win[0],win[1],"front"))win=null;}
  if(!win||win[0].team===win[1].team)return;const[X,Y]=win;
  if(Y.pinClear&&Y.pinClear.by===X.i&&F.t<Y.pinClear.until)return;   // the pin rule just broke this pair up: no getting straight back under
  const seen=Y.underLog||(Y.underLog={});if(!(seen[X.i]>F.t-1.5))logIt(F,{k:"under",a:X.i,v:Y.i});seen[X.i]=F.t;   // one line per spell under
  Y.under={by:X.i,until:F.t+hold,grip:by==="front"&&X.st.parts.front>0?X.b.front.underGrip:0};if(X.under&&X.under.by===Y.i)X.under=null;}
function walls(F,o){const H=F.arena.half,gr=grabberOf(F,o);
  if(gr){for(const v of o.pw)for(const ax of [0,1]){const p=Math.abs(v[ax])-H;if(p>0){const sg=Math.sign(v[ax]);   // carried into a wall: the pair stop there
      if(ax){o.y-=sg*p;gr.y-=sg*p;if(gr.vy*sg>0)gr.vy=0;}else{o.x-=sg*p;gr.x-=sg*p;if(gr.vx*sg>0)gr.vx=0;}o.pw=worldPoly(o,o.poly);gr.pw=worldPoly(gr,gr.poly);o.wallT=F.t;}}
    return;}
  for(const ax of [0,1])for(const sg of [-1,1]){let pen=0,pt=null;for(const v of o.pw){const p=v[ax]*sg-H;if(p>pen){pen=p;pt=v;}}
    if(!pt)continue;o.wallT=F.t;if(ax)o.y-=sg*pen;else o.x-=sg*pen;o.pw=worldPoly(o,o.poly);
    const nx=ax?0:-sg,ny=ax?-sg:0,r=[pt[0]-o.x,pt[1]-o.y],v=[o.vx-o.w*r[1],o.vy+o.w*r[0]],vn=v[0]*nx+v[1]*ny;
    if(vn<0){const cn=r[0]*ny-r[1]*nx,km=1/o.m+cn*cn/o.I,j=-(1+F.arena.wallE)*vn/km;impulseAt(o,nx*j,ny*j,pt[0],pt[1]);
      const tx=-ny,ty=nx,vt=v[0]*tx+v[1]*ty,ct=r[0]*ty-r[1]*tx,kt=1/o.m+ct*ct/o.I;let jt=-vt/kt;const lim=FIGHT.contactMu*j;jt=jt>lim?lim:jt<-lim?-lim:jt;impulseAt(o,tx*jt,ty*jt,pt[0],pt[1]);
      const E=0.5/km*vn*vn*(1-F.arena.wallE*F.arena.wallE)*FIGHT.ramShare;if(E>FIGHT.ramMinJ*F.M.mass&&!o.air){damageBot(F,o,faceAt(o,pt[0],pt[1]),E,"wall",-1);fxPush(F,{k:"wall",x:pt[0],y:pt[1],E});}}}}
/* the pit (from PR 4b's arenas): a bot whose centre is over it on the ground falls in */
function pitOpen(F){const P=F.arena.pit;return!!P&&F.t>=P.openS;}
function pitCheck(F,o){if(!pitOpen(F)||o.air||o.out)return;const P=F.arena.pit.rect;if(o.x>P[0]&&o.x<P[2]&&o.y>P[1]&&o.y<P[3])outBot(F,o,"pit");}
/* hazards (sim/arenas.js): a bot on the ground in the zone triggers it; while it is active it hits each bot in the zone once
   (a pusher, a floor spinner; a flame grate runs on its own clock, stepFlame) */
function inHaz(h,o){if(h.type==="spinner")return Math.hypot(o.x-h.at[0],o.y-h.at[1])<h.rM+o.rad*0.3;
  const r=h.rect;return o.pw.some(v=>v[0]>r[0]&&v[0]<r[2]&&v[1]>r[1]&&v[1]<r[3]);}
/* a flame grate's clock (0.1.37): 0 cold, 1 the pilot light (warnS before it burns), 2 burning. It runs on the clock from
   startS, whoever is on it */
function flamePhase(F,h){const c=F.t-(h.startS||0);if(c<0)return 0;const u=c%h.periodS;return u<h.warnS?1:u<h.warnS+h.activeS?2:0;}
/* while it burns, a bot on the grate takes heat into its drive and weapon (heatFrac of each budget a second, up to
   FIGHT.flameCap budgets: stay and the motors derate, stepHeat) and a lick of damage from below every tickS (the log's
   "haz" events with what "flame"; n marks a bot's first of a burn). The burn starting is logged as "flame" */
function stepFlame(F,h,i,s){const ph=flamePhase(F,h);if(ph===2&&s.ph!==2){s.hit={};s.until=F.t+h.activeS;logIt(F,{k:"flame",h:i});}s.ph=ph;if(ph!==2)return;
  for(const o of F.bots){if(o.out||o.air||!inHaz(h,o))continue;const hb=o.b.heat,q=o.heat,k=h.heatFrac*F.dt;
    if(hb&&hb.drive)q.d=Math.max(q.d,Math.min(hb.drive.budgetJ*FIGHT.flameCap,q.d+k*hb.drive.budgetJ));
    if(hb&&hb.weapon)q.w=Math.max(q.w,Math.min(hb.weapon.budgetJ*FIGHT.flameCap,q.w+k*hb.weapon.budgetJ));
    if(F.t<s.hit[o.i])continue;const first=s.hit[o.i]==null,by=first?hazBy(F,o):null,E=h.Jps*h.tickS*F.M.mass;s.hit[o.i]=F.t+h.tickS;
    damageBot(F,o,"under",E,"haz",-1,{below:1,inverted:o.inverted,tag:first?{h:i,what:"flame",n:1}:{h:i,what:"flame"}});
    if(by&&!o.mini&&!by.mini)by.jd.ctrl+=FIGHT.hazCtrlS;fxPush(F,{k:"haz",what:"flame",x:o.x,y:o.y,E,v:o.i});}}
function stepHazards(F){const H=F.arena.haz;
  for(let i=0;i<H.length;i++){const h=H[i],s=F.hz[i];if(h.type==="flame"){stepFlame(F,h,i,s);continue;}if(F.t<(h.startS||0))continue;
    if(F.t>=s.until&&F.t>=s.ready&&F.bots.some(o=>!o.out&&!o.air&&inHaz(h,o))){s.until=F.t+h.activeS;s.ready=F.t+h.periodS;s.hit={};}
    if(F.t>=s.until)continue;
    for(const o of F.bots)if(!o.out&&!o.air&&!s.hit[o.i]&&inHaz(h,o)){s.hit[o.i]=1;hazHit(F,h,i,o);}}}
/* the enemy that shoved o into a hazard: the last one touching it within a second */
function hazBy(F,o){let best=null,bt=-1;for(const k in o.touch){const t=F.bots[k];if(t&&t.team!==o.team&&!t.out&&F.t-o.touch[k]<1&&o.touch[k]>bt){bt=o.touch[k];best=t;}}return best;}
function hazHit(F,h,i,o){const sq=Math.sqrt(F.M.len),E=h.J*F.M.mass,by=hazBy(F,o),tag={h:i,what:h.type};let nx,ny;
  if(h.type==="pusher"){nx=h.n[0];ny=h.n[1];damageBot(F,o,faceAt(o,o.x-nx*o.rad,o.y-ny*o.rad),E,"haz",-1,{tag});}
  else{const a=F.rng()*2*Math.PI;nx=Math.cos(a);ny=Math.sin(a);damageBot(F,o,"under",E,"haz",-1,{below:1,inverted:o.inverted,tag});
    o.w=Math.max(-FIGHT.maxSpin,Math.min(FIGHT.maxSpin,o.w+(F.rng()<0.5?-1:1)*h.spinRad));}
  o.vx+=nx*h.kickMs*sq;o.vy+=ny*h.kickMs*sq;
  if(h.vzMs>0){const vz=h.vzMs*sq,hM=vz*vz/(2*K.g);if(hM>=FIGHT.airM*o.M.len)launch(F,o,vz,F.rng()<invertChance(F,hM),null,by?by.i:null);}
  if(by&&!o.mini&&!by.mini)by.jd.ctrl+=FIGHT.hazCtrlS;fxPush(F,{k:"haz",x:o.x,y:o.y,E,v:o.i});}
/* the judges' bookkeeping, each step (JUDGE_WEIGHTS, sim/arenas.js) */
function stepJudge(F){const dt=F.dt,G=FIGHT.judge;
  for(const o of F.bots){if(o.out||o.mini)continue;let t=null,bd=1e9;   // minibots neither score nor are scored against
    for(const q of F.bots)if(q.team!==o.team&&!q.out&&!q.mini){const d=Math.hypot(q.x-o.x,q.y-o.y);if(d<bd){bd=d;t=q;}}
    if(!t)continue;const J=o.jd,vs=Math.max(o.b.driveSpeed||0,0.1),touching=o.touch[t.i]!=null&&F.t-o.touch[t.i]<0.1,
      vt=bd>1e-6?((t.x-o.x)*o.vx+(t.y-o.y)*o.vy)/bd:0,mob=mobile(o)&&!o.air;
    if(touching)J.contact+=dt;else if(mob&&vt>G.closeV*vs)J.close+=dt;else if(mob&&vt<-G.closeV*vs)J.retreat+=dt;
    /* o held, under, upside down (and stuck that way) or pinned: whoever is doing it gets the time (a wedge only while it's
       driving the bot about: sat still underneath is not control) */
    const pinBy=o.held!=null?null:o.under?F.bots[o.under.by]:
      !o.inverted&&touching&&o.wallT!=null&&F.t-o.wallT<0.1&&Math.hypot(o.vx,o.vy)<G.pinV*vs?t:null;
    let by=null;
    if(o.held!=null)by=F.bots[o.held];
    else if(o.under){const u=pinBy;if(u&&Math.hypot(u.vx,u.vy)>G.driveV*Math.max(u.b.driveSpeed||0,0.1))by=u;}
    else if(o.inverted&&!o.b.height.drivesInverted)by=o.invBy!=null?F.bots[o.invBy]:t;
    else by=pinBy;
    if(by&&by.team!==o.team&&!by.out&&!by.mini)by.jd.ctrl+=dt;
    /* the pin rule: under a wedge or pinned for holdMaxS in one spell (gaps under 0.3 s don't break it), the pinner backs off */
    if(pinBy&&pinBy.team!==o.team&&!pinBy.out){if(!(o.pin&&o.pin.by===pinBy.i&&F.t-o.pin.last<0.3))o.pin={by:pinBy.i,t0:F.t,last:F.t};
      o.pin.last=F.t;if(F.t-o.pin.t0>=FIGHT.holdMaxS){pinBy.release=F.t+FIGHT.releaseS;pinBy.releaseFrom=o.i;o.pin=null;o.under=null;o.pinClear={by:pinBy.i,until:F.t+FIGHT.releaseS+FIGHT.pinClearS};logIt(F,{k:"release",a:pinBy.i,v:o.i});}}}}
/* a bot is out (knocked out or in the pit): any hold it is part of ends, whichever end of it the bot was on */
function outBot(F,o,why,quiet){o.out=why;o.outAt=F.t;
  if(o.wp.held!=null){const t=F.bots[o.wp.held];if(t&&t.held===o.i)t.held=null;o.wp.held=null;o.wp.grab=null;}
  if(o.held!=null){const a=F.bots[o.held];if(a&&a.wp.held===o.i){a.wp.held=null;a.wp.grab=null;}o.held=null;}
  if(!quiet)logIt(F,{k:why,v:o.i});
  if(!o.mini)for(const m of F.bots)if(m.mini&&m.parent===o.i&&!m.out)outBot(F,m,"parent",true);}   // a minibot stops with its parent

function stepFight(F,inputs){if(F.over)return F;const dt=F.dt;
  for(const o of F.bots)if(!o.out)readInput(F,o,inputs);else o.input={throttle:0,steer:0,weapon:0,selfRight:0};
  for(const o of F.bots){if(o.out==="pit")continue;
    /* a knocked-out bot still rolls to a stop (its drive is dead, so it draws nothing) but no longer heats or drains */
    const wW=o.out?0:stepWeapon(F,o),dW=stepDrive(F,o);if(!o.out){stepHeat(F,o,dW,wW);stepKick(F,o);stepBurn(F,o);}else o.fl.on=false;
    /* self-righting */
    if(o.inverted&&!o.air&&!o.out){if(o.righting>0){o.righting-=dt;if(o.righting<=0){o.righting=0;o.inverted=false;o.invBy=null;logIt(F,{k:"right",v:o.i});}}
      else if(o.input.selfRight&&o.fx.righter&&!o.fx.dead&&!o.flat){const by=o.fx.righterBy;
        if(by==="weapon"&&o.b.weapon.type==="flipper"){if(o.wp.shots>0&&o.wp.recharge<=0){o.wp.shots--;o.wp.recharge=o.b.weapon.rechargeS||1;o.righting=0.3;}}
        else o.righting=FIGHT.rightS;}}
    else o.righting=0;
    /* the height axis */
    if(o.air){o.vz-=K.g*dt;o.z+=o.vz*dt;if(o.z>o.zPeak)o.zPeak=o.z;
      if(o.z<=0&&o.vz<0){o.z=0;o.vz=0;o.air=false;if(o.stunNext){o.dazed=F.t+o.stunNext;o.stunNext=0;}if(o.flipNext){o.inverted=!o.inverted;o.flipNext=false;o.invBy=o.inverted?o.airBy:null;logIt(F,{k:"inv",v:o.i,inv:o.inverted?1:0});}
        damageBot(F,o,"top",o.m*K.g*o.zPeak*BENCH.dropShare,"land",-1,{inverted:o.inverted});fxPush(F,{k:"land",x:o.x,y:o.y,E:o.m*K.g*o.zPeak,v:o.i});o.stats.landed++;o.zPeak=0;}}
    else o.z=o.under?WEDGE_RULES.liftMm*o.M.len/1000:o.held!=null?heldZ(F,o):0;
    if(o.under&&F.t>o.under.until)o.under=null;
    o.x+=o.vx*dt;o.y+=o.vy*dt;o.h=wrapA(o.h+o.w*dt);o.pw=worldPoly(o,o.poly);}
  for(const o of F.bots)if(o.wp.grab)grabCarry(F,o);
  for(let i=0;i<F.bots.length;i++)for(let j=i+1;j<F.bots.length;j++)weaponClash(F,F.bots[i],F.bots[j]);   // weapon meets weapon first: then neither lands on the bot
  for(const o of F.bots)if(!o.out)spinnerHits(F,o);
  for(let i=0;i<F.bots.length;i++)for(let j=i+1;j<F.bots.length;j++){const A=F.bots[i],B=F.bots[j];collide(F,A,B);A.pw=worldPoly(A,A.poly);B.pw=worldPoly(B,B.poly);}
  for(const o of F.bots)if(o.out!=="pit"){walls(F,o);pitCheck(F,o);}
  if(F.arena.pit&&F.arena.pit.openS>0&&!F.pitLogged&&pitOpen(F)){F.pitLogged=true;logIt(F,{k:"pitopen"});}
  if(F.arena.haz.length)stepHazards(F);
  stepJudge(F);
  /* knockouts: immobile for koS seconds. Upside down and unable to right counts; being knocked about doesn't stop the
     count (an immobile bot thrown by a spinner is still immobile); getting mobile again (righted) does */
  for(const o of F.bots){if(o.out)continue;const still=!mobile(o)&&!(o.righting>0&&o.fx.righter);
    o.immobileS=still?o.immobileS+dt:0;if(o.immobileS>=F.rules.koS)outBot(F,o,"ko");}
  F.t+=dt;F.n++;
  if(F.drill){drillStep(F);return F;}   // a drill ends by its own rules (sim/school.js)
  const teams=[...new Set(mainBots(F).filter(o=>!o.out).map(o=>o.team))];
  if(teams.length<=1){F.over=true;F.endT=F.t;F.winner=teams.length?teams[0]:null;
    const last=mainBots(F).filter(o=>o.out).sort((a,b)=>b.outAt-a.outAt)[0];F.reason=teams.length?(last?last.out:"ko"):"draw";}
  else if(F.t>=F.rules.roundS-1e-9){F.over=true;F.endT=F.t;judgeFight(F);}
  if(F.over){const e=logIt(F,{k:"end",w:F.winner,why:F.reason});if(F.judge)e.j=F.judge.scores;}
  return F;}
/* time up: the judges (JUDGE_WEIGHTS, sim/arenas.js). Among the teams still in it, each term is shared in proportion to
   what each did plus FIGHT.judge.ref (evenly when nobody did any), x 100 x its weight, so the scores add up to 100. A
   draw only when the totals are within half a point. */
function hpTotal(b){return Object.values(b.armourMapJ).reduce((a,f)=>a+(f.hpJ||0),0)+b.parts.reduce((a,p)=>a+(p.hpJ||0),0)+chassisHp(b);}
/* v rounded to whole tenths that add up to exactly want tenths (largest remainder; ties to the earlier team) */
function tenths(v,want){const f=v.map(x=>Math.floor(x*10+1e-9)),left=want-f.reduce((a,x)=>a+x,0);
  const ord=v.map((x,i)=>i).sort((a,b)=>(v[b]*10-f[b])-(v[a]*10-f[a])||a-b);for(let k=0;k<left&&k<ord.length;k++)f[ord[k]]++;return f;}
function judgeFight(F){const W=JUDGE_WEIGHTS,R=FIGHT.judge.ref,raw={},B=mainBots(F),hp=B.reduce((a,o)=>a+hpTotal(o.b),0)/B.length,T=Math.max(F.t,1);
  for(const o of B){const s=raw[o.team]||(raw[o.team]={damage:0,aggression:0,control:0});
    s.damage+=o.stats.dealt/hp;s.aggression+=Math.max(0,o.jd.close+o.jd.contact-o.jd.retreat)/T;s.control+=o.jd.ctrl/T;}
  const ks=Object.keys(raw).filter(k=>B.some(o=>String(o.team)===k&&!o.out)),sc={},tot={};
  for(const k of ks){sc[k]={damage:0,aggression:0,control:0,total:0};tot[k]=0;}
  for(const term of ["damage","aggression","control"]){const sum=ks.reduce((a,k)=>a+raw[k][term]+R[term],0);
    const v=ks.map(k=>100*W[term]*(raw[k][term]+R[term])/sum),t=tenths(v,Math.round(1000*W[term]));
    ks.forEach((k,i)=>{sc[k][term]=t[i]/10;tot[k]+=v[i];});}
  for(const k of ks)sc[k].total=Math.round((sc[k].damage+sc[k].aggression+sc[k].control)*10)/10;   // the rows the table shows, so it adds up
  const order=ks.slice().sort((a,b)=>tot[b]-tot[a]);F.judge={scores:sc,raw};
  if(order.length>1&&tot[order[0]]-tot[order[1]]<0.5){F.winner=null;F.reason="draw";}
  else{F.winner=B.find(o=>String(o.team)===order[0]).team;F.reason="judges";}}

/* ---- the player's inputs, packed: three channels (throttle, steer, buttons), one value per input tick (30 Hz). Each
   channel is a list of tokens: a byte with the top bit set is a small step, value += ((b >> 3) & 15) - 7, held for
   (b & 7) + 1 ticks; any other byte starts a literal: its low 6 bits are run - 1 (bit 6: more run bytes follow, as a
   varint), then the value byte. The lot goes into one base64url string. A stick that never rests costs about a byte a
   tick per axis; one that does, almost nothing. ---- */
const B64C="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
function b64e(by){let s="";for(let i=0;i<by.length;i+=3){const a=by[i],b=by[i+1],c=by[i+2],n=(a<<16)|((b||0)<<8)|(c||0);
  s+=B64C[n>>18&63]+B64C[n>>12&63]+(i+1<by.length?B64C[n>>6&63]:"")+(i+2<by.length?B64C[n&63]:"");}return s;}
function b64d(s){const o=[];let n=0,bits=0;for(const ch of s){const v=B64C.indexOf(ch);if(v<0)continue;n=((n<<6)|v)&0xFFFFFF;bits+=6;if(bits>=8){bits-=8;o.push((n>>bits)&255);}}return o;}
function packInputs(rec){const by=[];
  for(const vals of rec.v){let prev=null,i=0;
    while(i<vals.length){const v=vals[i];let run=1;while(i+run<vals.length&&vals[i+run]===v)run++;
      const d=prev==null?99:v-prev;
      if(d>=-7&&d<=7&&run<=8){by.push(0x80|((d+7)<<3)|(run-1));}
      else{let r=run-1;by.push((r&63)|(r>63?64:0));r>>>=6;while(r>0){by.push((r&127)|(r>127?128:0));r>>>=7;}by.push(v);}
      prev=v;i+=run;}}
  return{n:rec.v[0].length,d:b64e(by)};}
function unpackInputs(p){const by=b64d(p.d),n=p.n;let i=0;const ch=[];
  for(let c=0;c<3;c++){const arr=new Uint8Array(Math.max(n,1));let k=0,v=c<2?FIGHT.inputLevels+1:0;
    while(k<n&&i<by.length){const b=by[i++];let run;
      if(b&128){v+=((b>>3)&15)-7;run=(b&7)+1;}
      else{run=b&63;if(b&64){let sh=6,x;do{x=by[i++];run|=(x&127)<<sh;sh+=7;}while(x&128&&i<by.length);}run++;v=by[i++];}
      for(let q=0;q<run&&k<n;q++)arr[k++]=v;}
    while(k<arr.length)arr[k++]=v;ch.push(arr);}
  return{n,ch};}

/* ---- the result and the log ---- */
function fightLog(F){const L={v:1,seed:F.seed,cls:F.cls,arena:F.spec.arena,rules:F.spec.rules,steps:F.n,bots:F.spec.bots,
    entries:F.log,inputs:{}};
  if(F.spec.drill)L.drill=F.spec.drill;
  for(const i in F.rec)L.inputs[i]=packInputs(F.rec[i]);
  /* stay under the cap. Dropped first: hits that broke nothing, then small landings, then the repeatable moments (under,
     flips, lifts, self-rights, overheating), then hits that damaged parts, smallest first. Failures, knockouts, the end
     and the player's inputs (the replay) are never dropped, unless the inputs alone can't fit beside the entries that
     are kept (only a stick shaken flat out every tick gets there): then the story stays and the replay goes. */
  const tier=e=>{switch(e.k){case"hit":case"clash":case"ram":case"wall":case"grind":case"burn":return e.x?3:0;case"land":return e.x&&e.x.some(p=>p[2])?9:1;
    case"under":case"lift":case"grab":case"drop":case"tip":case"right":case"heat":case"inv":case"flip":case"kick":case"fire":case"slip":return 2;default:return 9;}};
  let sz=JSON.stringify(L).length;
  if(sz>FIGHT.logMaxB&&JSON.stringify(Object.assign({},L,{entries:L.entries.filter(e=>tier(e)===9),trimmed:L.entries.length})).length>FIGHT.logMaxB-64){
    L.inputs={};L.noReplay=1;sz=JSON.stringify(L).length;}
  if(sz>FIGHT.logMaxB){const small=L.entries.map((e,i)=>({e,i,t:tier(e)})).filter(q=>q.t<9).sort((a,b)=>a.t-b.t||(a.e.E||0)-(b.e.E||0));
    const drop=new Set(),cap=FIGHT.logMaxB-64,all=L.entries;let k=0;   // estimate down to a margin, then measure
    for(;k<small.length&&sz>cap;k++){drop.add(small[k].i);sz-=JSON.stringify(small[k].e).length+1;}
    L.trimmed=0;L.entries=all.filter((e,i)=>!drop.has(i));L.trimmed=drop.size;
    while(JSON.stringify(L).length>FIGHT.logMaxB&&k<small.length){drop.add(small[k++].i);L.entries=all.filter((e,i)=>!drop.has(i));L.trimmed=drop.size;}}
  return L;}
function fightResult(F){return{over:F.over,winner:F.winner,reason:F.reason,timeS:r2(F.endT!=null?F.endT:F.t),judge:F.judge||null,
  bots:F.bots.map(o=>({i:o.i,name:o.name,team:o.team,mini:!!o.mini,out:o.out,inverted:o.inverted,damage:damageTaken(o.b,o.st),states:resStates(o),
    flags:Object.assign({},o.flags),
    share:r2(damageShare(o.b,o.st)),bend:{left:r2(o.fx.sides.left.bend),right:r2(o.fx.sides.right.bend)},stats:{dealt:r2(o.stats.dealt),taken:r2(o.stats.taken),hits:o.stats.hits,landed:o.stats.landed,failHits:o.stats.failHits},
    judge:{close:r2(o.jd.close),contact:r2(o.jd.contact),retreat:r2(o.jd.retreat),control:r2(o.jd.ctrl)},style:o.ai?o.ai.style:null})),
  log:fightLog(F)};}
/* part states; a bent disc has its hp but still needs the pit */
function resStates(o){const s=partStates(o.b,o.st);if(o.flags.bent&&s.weapon==="intact")s.weapon="damaged";return s;}
function runFight(opts){const F=newFight(opts),cap=Math.ceil(F.rules.roundS*STEP_HZ)+2;let k=0;
  while(!F.over&&k++<cap)stepFight(F,opts&&opts.inputs?opts.inputs(F):null);
  return fightResult(F);}
/* the same fight from its log: seed, builds, arena, rules and the player's recorded inputs */
function replayFight(log){if(!log||log.noReplay)return null;const play={};for(const i in log.inputs||{})play[i]=unpackInputs(log.inputs[i]);
  const r=runFight({seed:log.seed,arena:log.arena,rules:log.rules,drill:log.drill,bots:log.bots.map(b=>Object.assign({},b,{team:b.team})),play});
  r.log.inputs=JSON.parse(JSON.stringify(log.inputs||{}));   // the replay's log replays too
  return r;}
