/* ---- vis/pose.js: where a bot is drawn and how it sits (0.1.80; the plain version was in vis/arena.js). botPose(B, dt, now)
   runs for each bot each frame, before its wheels and weapon are animated; false when it is down the pit. Looks only: it
   reads the sim's bot (B.o) and never changes it, so a fight, its replay and its result are the same with or without it.
     tumble   the sim fixes how a flight ends when it starts (o.vz, o.flipNext), so the bot turns over during the flight
              and is the right way round the moment it lands. It goes over in the direction it was thrown; a long flight
              gets an extra turn, a short one that lands on its wheels only rocks
     lean     a spring (B.lean: pitch, + nose up; roll, + right side up) that follows: the nose lifts under power and dips
              under brakes; a spun-up vertical disc fights the turn and lifts the outside wheels, from the disc's own
              numbers; the side a wedge or an arm is under rides up; a landing rocks it
     floor    a tilted bot stands on its lowest edge, so nothing sinks into the floor
     pit      it goes over the edge in the direction it was moving
   Reduced motion: no extra turns, no rocking and no lean but the one a wedge or an arm gives it. ---- */
const POSE={g:9.81,rate:12,        // an extra turn only when the flight is long enough to stay under this, rad/s
  rock:0.45,rockAt:1,              // a flight that lands as it left rocks up to this (rad), all of it from this many body lengths up
  spring:17,damp:0.45,             // the lean's spring: rad/s, and the share of critical damping
  power:0.1,brake:0.06,            // nose up at full grip forwards, nose down at full grip on the brakes
  gyro:0.3,gyroAt:0.35,            // the most a disc tips its bot, and the share of the bot's weight it must carry before it shows
  under:0.12,held:0.35,land:1.1,   // tilts on a wedge and in an arm; a landing's rock (rad/s per m/s of fall, x 1 / sqrt len)
  foot:0.44,pit:1.2};              // where a tilted bot stands (x its size, from the middle); how far it tips into the pit
const PZ={y:new THREE.Vector3(0,1,0),z:new THREE.Vector3(0,0,1),a:new THREE.Vector3(),v:new THREE.Vector3(),q:new THREE.Quaternion(),e:new THREE.Euler()};
/* a replay seek, or a new fight: nothing carried over (a seek into a flight turns over in what is left of it) */
function poseReset(B){const o=B.o;B.fall=0;B.inv=o.inverted?1:0;B.tum=null;B.vz=0;B.pv=null;B.lean=[0,0];B.lv=[0,0];}
/* a flight starts: its length, the axis it turns about (the bot's own frame: x right, -z ahead) and how many half turns */
function poseLaunch(B){const o=B.o,g=POSE.g,z=Math.max(0,o.z),T=Math.max(0.05,(o.vz+Math.sqrt(o.vz*o.vz+2*g*z))/g);
  const c=Math.cos(o.h),s=Math.sin(o.h),f=o.vx*c+o.vy*s,r=o.vx*s-o.vy*c,l=Math.hypot(f,r);
  const ax=l>0.05?-f/l:-1,az=l>0.05?-r/l:0;   // over its leading edge: thrown forwards it goes nose down, thrown right it rolls right
  const fast=k=>k*Math.PI/T<POSE.rate&&!V.run.reduce;let n=o.flipNext?(fast(3)?3:1):(fast(2)?2:0);
  /* half a turn end over end leaves it facing the other way; the sim keeps its heading, so that comes back as a twist, the
     way that takes some of its spin off */
  let tw=n%2?-2*Math.atan2(ax,az):0;tw-=Math.round(tw/(2*Math.PI))*2*Math.PI;if(Math.abs(tw)>2&&tw*o.w>0)tw-=Math.sign(tw)*2*Math.PI;
  const h=(z+(o.vz>0?o.vz*o.vz/(2*g):0))/(o.b.lengthM||0.1);
  B.inv=Math.round(B.inv);B.tum={v0:o.vz,T,ax,az,n,tw,rock:n||V.run.reduce?0:POSE.rock*Math.min(1,h/POSE.rockAt)};}
/* the tilt a bot is after, [pitch, roll], from what the sim has it doing */
function poseWant(B,dt){const o=B.o,b=o.b;let p=0,r=0;
  const by=o.held!=null?AR.F.bots[o.held]:o.under?AR.F.bots[o.under.by]:null;
  if(by){const k=o.held!=null?POSE.held:POSE.under,a=Math.atan2(by.y-o.y,by.x-o.x)-o.h;return[k*Math.cos(a),-k*Math.sin(a)];}   // the side it is under rides up
  if(V.run.reduce||o.out)return[0,0];
  const vF=o.vx*Math.cos(o.h)+o.vy*Math.sin(o.h),full=Math.max(0.1,b.grip||0.6)*POSE.g;
  if(B.pv!=null&&dt>0&&!o.inverted){const a=Math.max(-1,Math.min(1,(vF-B.pv)/dt/full));p=a*(a*vF>=0?POSE.power:POSE.brake);}B.pv=vF;
  const W=b.weapon;if(W.id!=="ring"&&B.mesh.userData.spin&&B.mesh.userData.spin.userData.axis==="x"&&W.inertia>0){
    const load=W.inertia*(o.wp.om||0)*o.w/(o.m*POSE.g*(b.trackM||b.widthM)/2),k=Math.abs(load);   // 1: the disc carries all the weight off one side
    if(k>POSE.gyroAt)r=Math.sign(load)*Math.min(1,(k-POSE.gyroAt)/(1-POSE.gyroAt))*POSE.gyro;}
  return[p,r];}
function botPose(B,dt,now){const o=B.o,m=B.mesh,u=m.userData,U=AR.U,Q=PZ;if(!B.lean)poseReset(B);
  /* falling into the pit: over the edge, down and gone in half a second */
  if(o.out==="pit"){if(!B.fall)B.fq=m.quaternion.clone();B.fall=Math.min(1,B.fall+dt*2);m.position.y=-B.fall*3;m.visible=B.fall<1;if(B.blob)B.blob.visible=false;
    const l=Math.hypot(o.vx,o.vy);if(l>0.02&&!V.run.reduce)m.quaternion.setFromAxisAngle(Q.a.set(-o.vy/l,0,-o.vx/l),POSE.pit*B.fall).multiply(B.fq);return false;}
  /* the flight: a new one shows as the bot leaving the floor, or as a climb that starts again between two frames */
  if(o.air){if(!B.tum||o.vz>B.vz+0.01)poseLaunch(B);B.vz=o.vz;}
  else if(B.tum){const t=B.tum;B.inv=t.n?(o.inverted?1:0):B.inv;   // down: the turn is done, and the landing rocks it
    if(!V.run.reduce){const k=Math.min(4,POSE.land*Math.abs(B.vz)/Math.sqrt(o.M.len));B.lv[0]+=k*t.ax;B.lv[1]+=k*t.az;}B.tum=null;B.pv=null;}
  const t=B.tum,k=t?Math.min(1,Math.max(0,(t.v0-o.vz)/POSE.g/t.T)):0;
  if(!t||!t.n)B.inv+=((o.inverted?1:0)-B.inv)*Math.min(1,dt*10);   // rolls over where it lies when it rights itself
  const w=t?[0,0]:poseWant(B,dt),n=Math.max(1,Math.ceil(dt*60)),h=dt/n;
  for(let i=0;i<n;i++)for(const j of [0,1]){B.lv[j]+=((w[j]-B.lean[j])*POSE.spring*POSE.spring-2*POSE.damp*POSE.spring*B.lv[j])*h;B.lean[j]+=B.lv[j]*h;}
  /* heading, lean, the turn over, which way up, and a meltybrain's own spin (0.1.34: at its weapon's speed, capped like a disc's) */
  if(u.melty&&!(o.fx&&o.fx.weaponOk===false))B.meltA=((B.meltA||0)+Math.min(o.wp.om,45)*dt)%(2*Math.PI);
  const q=m.quaternion.setFromAxisAngle(Q.y,o.h-Math.PI/2+(t?t.tw*k:0));
  q.multiply(Q.q.setFromEuler(Q.e.set(B.lean[0],0,B.lean[1])));
  if(t)q.multiply(Q.q.setFromAxisAngle(Q.a.set(t.ax,0,t.az),t.n?t.n*Math.PI*k:t.rock*Math.sin(Math.PI*k)));
  q.multiply(Q.q.setFromAxisAngle(Q.z,B.inv*Math.PI));if(u.melty)q.multiply(Q.q.setFromAxisAngle(Q.y,B.meltA||0));
  /* it turns about its middle, which is never lower than its lowest edge allows */
  const H=u.H||0.05,ex=Q.v.set(1,0,0).applyQuaternion(q).y,ey=Q.v.set(0,1,0).applyQuaternion(q).y,ez=Q.v.set(0,0,1).applyQuaternion(q).y;
  const low=Math.abs(ey)*H/2+(Math.abs(ex)*o.b.widthM+Math.abs(ez)*o.b.lengthM)*POSE.foot,y=Math.max((o.z||0)+H/2,low);
  Q.v.set(0,H/2,0).applyQuaternion(q);m.position.set((o.x-Q.v.x)*U,(y-Q.v.y)*U,(-o.y-Q.v.z)*U);
  if(B.blob){const bl=B.blob,up=(o.z||0)*U;bl.visible=m.visible;bl.position.x=o.x*U;bl.position.z=-o.y*U;bl.rotation.y=o.h-Math.PI/2;bl.material.opacity=bl.userData.op/(1+up*2.5);}   // fainter the higher the bot is thrown
  return true;}
