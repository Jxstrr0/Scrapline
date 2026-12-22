/* ---- vis/cam.js: the fight camera (moved out of vis/arena.js in 0.1.80). camTick(F, dt, now) runs at the end of
   arenaTick, once the bots are where the sim says, and moves V.cam. AR.cam holds where it is (x, z, d, shake).
     the fight view   high, tilted top-down: every fight you drive, unchanged since 0.1.50
     ringside         (0.1.80) low, beside the bots, over the near kerb (the wall with no screen): replays and the moment of
                      a knockout. The app asks for it (V.run.ring); a drill never has it (its rings need the high view).
                      camRing picks the angle and AR.cam.ring holds where it is; AR.cam.mix is how far the camera has swept
                      from the high view (0) to the low one (1). It never leaves the open side, so no screen, post or
                      stand comes between it and the bots. Under reduced motion it cuts, keeps one angle and never circles.
   Reads the fight, never changes it. ---- */
/* the fight camera's feel (0.1.50): near, how much of the near side's narrowing the zoom allows for; band, how much closer
   the bots must be before it zooms back in; out and inn, how fast it pulls out and closes in (per second); edge, the
   margin (a share of the half screen) the bot you drive is kept inside */
const CAM={near:0.85,band:0.14,out:4,inn:1.1,edge:0.07,fov:50};
/* ringside: fov, a longer lens than the fight's; pitch and pitchMax, how low it sits and how far it climbs to see over the
   near kerb or past a bot in front of the other; yaw, the furthest it goes round; edge, the margin round the bots; sweep,
   seconds from the high view to the low one; turn, how fast it changes angle at most (radians a second); keep, how much better another angle must be (a share of its cost); hold, how long it keeps an angle at least;
   circle, the slow drift round a knockout; low, how far down a tall screen the bots sit; band, where a finished fight sits on the screen (shares of its height kept clear
   above and below: the stamp and the card are above it) */
const RING={fov:42,pitch:0.2,pitchMax:0.75,yaw:0.95,edge:0.1,sweep:0.6,turn:0.8,keep:0.2,hold:2.5,circle:0.16,low:0.3,band:[0.46,0.1]};
function camTick(F,dt,now){const U=AR.U;
  /* camera: frame the box round the bots still in it (minibots don't count), in the band the HUD leaves clear */
  let live=AR.bots.filter(B=>(!B.o.out||B.o.out==="pit"&&B.fall<1)&&!B.o.mini);if(!live.length)live=AR.bots.filter(B=>!B.o.out);   // a bot going down the pit stays in the frame until it is gone (0.1.80)
  const H=F.arena.half*U,pitch=0.98,sp=Math.sin(pitch),cot=1/Math.tan(pitch),c=AR.cam;let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9,rM=0.3;
  /* a thrown bot (0.1.80) shows as far up the screen as the floor cot x its height behind it: frame the top of its flight as soon as it leaves the floor */
  const top=o=>o.air?Math.max(0,(o.z||0)+Math.max(0,o.vz||0)**2/19.62):0;
  for(const B of live){const x=B.o.x*U,z=-B.o.y*U,r=botR(B.o)*U*1.25;rM=Math.max(rM,r);x0=Math.min(x0,x-r);x1=Math.max(x1,x+r);z0=Math.min(z0,z-r-top(B.o)*U*cot);z1=Math.max(z1,z+r);}
  /* a drill (0.1.47): the ring you're on, the one after it and the hold ring are in the frame too, so you can see where to go */
  if(F.drill&&live.length){const D=F.drill,inc=(px,py,r)=>{const x=px*U,z=-py*U,q=r*U;x0=Math.min(x0,x-q);x1=Math.max(x1,x+q);z0=Math.min(z0,z-q);z1=Math.max(z1,z+q);};
    for(let i=D.k;i<D.k+2&&i<D.steps.length;i++){const q=D.steps[i];if(q.go)inc(q.go[0],q.go[1],q.r);}if(D.zone)inc(D.zone[0],D.zone[1],D.zone[2]);
    if(D.steps[D.k]&&D.steps[D.k].pit&&F.arena.pit){const r=F.arena.pit.rect;inc((r[0]+r[2])/2,(r[1]+r[3])/2,(r[2]-r[0])/2);}}
  if(!live.length){x0=z0=-H;x1=z1=H;}
  const pad=rM*1.1,minS=Math.max(2.2,rM*4.6),maxS=2*H+1.5,spX=Math.max(minS,Math.min(maxS,x1-x0+2*pad)),spZ=Math.max(minS*0.8,Math.min(maxS,z1-z0+2*pad));
  const lim=H*0.95;let cx=Math.max(-lim,Math.min(lim,(x0+x1)/2)),cz=Math.max(-lim,Math.min(lim,(z0+z1)/2));
  const vh=V.h||1,vw=V.w||1,ins=V.run.inset||{},it=Math.max(0,ins.t||0),ib=Math.max(0,ins.b||0),fh=Math.max(0.4,(vh-it-ib)/vh);
  const tH=Math.tan(CAM.fov*Math.PI/360),tW=tH*vw/vh,zoom=Math.max(0.5,Math.min(2,V.run.zoom||1));
  const cp=Math.cos(pitch),wantD=Math.max(spX/2/tW+cp*spZ/2*CAM.near,spZ*1.15*sp/2/(tH*fh))*zoom;   // 1.15: the near side looks bigger in perspective; cp*spZ/2: and it is narrower, so a wide box needs more room (0.1.50)
  /* a calmer zoom (0.1.50): the distance it settles on follows the bots out at once, but only comes back in when they
     are a good deal closer (CAM.band), so it stops breathing in and out with every shove */
  if(!(c.wd>0)||wantD>c.wd||wantD<c.wd*(1-CAM.band))c.wd=wantD;
  const kd=Math.min(1,dt*(c.wd>c.d?CAM.out:CAM.inn)),k=Math.min(1,dt*4);   // pull out quickly when they split, close in gently
  c.d+=(c.wd-c.d)*kd;
  cz-=((it-ib)/vh)*c.d*tH/sp;   // aim past the middle so the bots sit in the clear band, not under the cards
  c.x+=(cx-c.x)*k;c.z+=(cz-c.z)*k;
  /* the bot you drive is never off the screen (0.1.50; V.run.mark, live fights only): if the smoothed frame would cut it
     off at a side, or put it under the cards or the controls, the frame moves over by just that much, this frame.
     A point dz toward the camera from the aim sits at depth d-cp*dz, so the view is narrower there. */
  {const me=V.run.mark!=null?AR.bots.find(B=>B.o.i===V.run.mark&&!B.o.out):null;
    if(me){const mx=me.o.x*U,mz=-me.o.y*U,r=botR(me.o)*U*1.25,m=CAM.edge,D=c.d;
      const dzAt=y=>-y*D*tH/(sp-y*cp*tH),yT=1-2*it/vh-m,yB=-1+2*ib/vh+m;   // how far from the aim a screen height (-1..1) is on the floor
      if(yT>yB){const lo=dzAt(yT)+r,hi=dzAt(yB)-r;if(lo<hi){const dz=mz-c.z;if(dz<lo)c.z=mz-lo;else if(dz>hi)c.z=mz-hi;}}
      const half=Math.max(0.05,(D-cp*(mz-c.z))*tW*(1-m)-r),dx=mx-c.x;if(dx>half)c.x=mx-half;else if(dx<-half)c.x=mx+half;}}
  const d=c.d;
  let sx=0,sy=0;if(c.shake>0&&!V.run.reduce){sx=(Math.sin(now*0.091)+Math.sin(now*0.137))*c.shake;sy=(Math.cos(now*0.083)+Math.sin(now*0.121))*c.shake;}
  c.shake=Math.max(0,c.shake-dt*c.shake*6-dt*0.01);
  /* where the high view is and what it looks at; then the low one, and how far between the two we are */
  const P=[c.x+sx,Math.sin(pitch)*d+sy,c.z+Math.cos(pitch)*d],A=[c.x+sx*0.5,0,c.z],want=V.run.ring&&!F.drill?1:0;
  if(c.mix==null||V.run.reduce)c.mix=want;else c.mix+=Math.max(-dt/RING.sweep,Math.min(dt/RING.sweep,want-c.mix));
  let fov=CAM.fov;
  if(c.mix>0){const q=camRing(F,dt),e=c.mix*c.mix*(3-2*c.mix);fov+=(RING.fov-fov)*e;
    q.P[0]+=sx*0.5;q.P[1]+=sy*0.5;for(let i=0;i<3;i++){P[i]+=(q.P[i]-P[i])*e;A[i]+=(q.A[i]-A[i])*e;}}
  else c.ring=null;
  if(AR.back)AR.back.visible=c.mix>0;   // Lite's hall (vis/arena.js hallBack): drawn only while the low view can see it
  if(V.cam.fov!==fov){V.cam.fov=fov;V.cam.updateProjectionMatrix();}
  /* name tags keep their size on screen: 22 CSS px tall (18 in a rumble of more than two) */
  const tagPx=AR.bots.filter(B=>B.tag).length>2?18:22,tagS=tagPx/vh*2*Math.tan(fov*Math.PI/360);for(const B of AR.bots)if(B.tag)B.tag.scale.set(tagS*B.tag.userData.asp,tagS,1);
  V.cam.position.set(P[0],P[1],P[2]);V.cam.lookAt(A[0],A[1],A[2]);}

/* the ringside camera: {P, A}, where it is and what it looks at. Yaw 0 looks straight in from the near side (+z), positive
   from the right. The yaws it may use are the ones that see every bot through the open side; of those it takes the one that
   needs the least distance with no bot hidden behind another, and stays put unless another is a good deal better. */
function camRing(F,dt){const U=AR.U,H=F.arena.half*U,c=AR.cam,snap=!c.ring,L=c.ring||(c.ring={yaw:0,t:0,held:0}),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  /* who is in the picture: the bots still in it. At the end, the one that was counted out and the winner if it is near; or,
     with the loser down the pit, the bot that put it there and the hole if it is near */
  let on=AR.bots.filter(B=>!B.o.out&&!B.o.mini);
  if(F.over){const last=AR.bots.filter(B=>B.o.out&&!B.o.mini).sort((a,b)=>b.o.outAt-a.o.outAt)[0];
    if(last){const gap=B=>Math.hypot(B.o.x-last.o.x,B.o.y-last.o.y)/(botR(B.o)+botR(last.o)),by=on.sort((a,b)=>gap(a)-gap(b))[0],near=by&&gap(by)<2.2;
      on=last.o.out==="pit"&&by?(near?[by,last]:[by]):near?[last,by]:[last];}}
  if(!on.length)on=AR.bots.filter(B=>!B.o.mini);
  const pts=on.map(B=>{const o=B.o,h=(B.mesh.userData.H||0.05)*U;return{x:o.x*U,y:(o.z||0)*U+h/2,z:-o.y*U,r:botR(o)*U*1.15,h};});
  const mid=k=>(Math.min(...pts.map(p=>p[k]-p.r))+Math.max(...pts.map(p=>p[k]+p.r)))/2,to={x:mid("x"),z:mid("z"),y:Math.max(0.1,pts.reduce((a,p)=>a+p.y,0)/pts.length)};
  const ease=(k,v,rate)=>{L[k]=snap||L[k]==null?v:L[k]+(v-L[k])*Math.min(1,dt*rate);};
  ease("x",to.x,5);ease("y",to.y,5);ease("z",to.z,5);
  /* the clear band of the screen, as in the fight view; a finished fight sits low, under the stamp and the card */
  const vh=V.h||1,ins=V.run.inset||{},it=F.over?vh*RING.band[0]:Math.max(0,ins.t||0),ib=F.over?vh*RING.band[1]:Math.max(0,ins.b||0),fh=Math.max(0.3,(vh-it-ib)/vh);
  const tall=F.over?0:clamp(vh/(V.w||1)-1,0,1)*RING.low*fh;   // on a tall screen the bots sit below the middle: the hall over them, not bare floor under them
  const tH=Math.tan(RING.fov*Math.PI/360),tW=tH*(V.w||1)/vh,m=1-RING.edge;
  /* the distance that holds every bot from a yaw and a pitch, aimed at (x, y, z) */
  const need=(yaw,pit,at)=>{const s=Math.sin(yaw),k=Math.cos(yaw),sp=Math.sin(pit),cp=Math.cos(pit);let d=2;
    for(const p of pts){const x=p.x-at.x,y=p.y-at.y,z=p.z-at.z,f=x*s+z*k,u=x*k-z*s,w=f*cp+y*sp,v=y*cp-f*sp;
      d=Math.max(d,w+(Math.abs(u)+p.r)/(tW*m),w+(Math.abs(v)+p.h/2+p.r*sp)/(tH*fh*m));}return d;};
  /* 0 when every bot is clear of the others from this yaw, 1 when one is right behind another */
  const hid=yaw=>{let q=0;for(let i=0;i<pts.length;i++)for(let j=0;j<i;j++){const a=pts[i],b=pts[j],u=Math.abs((a.x-b.x)*Math.cos(yaw)-(a.z-b.z)*Math.sin(yaw));q=Math.max(q,1-u/(0.75*(a.r+b.r)));}return Math.max(0,q);};
  /* true when a wall ram stands between a bot and the camera */
  const ram=(yaw,d)=>{const X=to.x+Math.sin(yaw)*d,Z=to.z+Math.cos(yaw)*d,Y=to.y+d*0.2;
    return AR.haz.some(z=>z.reach&&pts.some(p=>{for(let i=1;i<12;i++){const t=i*0.06;if(Math.abs(p.x+(X-p.x)*t-z.base.x)<z.w/2&&Math.abs(p.z+(Z-p.z)*t-z.base.z)<z.d/2&&p.y+(Y-p.y)*t<z.ht)return true;}return false;}));};
  /* the open side: how far round it can go before a side wall comes between it and a bot (a wide screen sees further round, so it goes less far) */
  const wide=clamp(1.3-Math.atan(tW),0.25,RING.yaw);let lo=-wide,hi=wide;
  for(const p of pts){const g=H+0.3-p.z;hi=Math.min(hi,Math.atan2(H-0.2-p.x,g));lo=Math.max(lo,-Math.atan2(H-0.2+p.x,g));}
  lo=Math.min(0,lo);hi=Math.max(0,hi);
  const cost=yaw=>{const d=need(yaw,RING.pitch,to);return d+5*hid(yaw)+(ram(yaw,d)?6:0)+Math.max(0,Math.abs(to.x+Math.sin(yaw)*d)-H-1)*3;};   // the last: not in among the side stands
  if(V.run.reduce)L.want=0;
  else if((L.held+=dt)>RING.hold||snap){let best=0,bc=1e9;for(let i=0;i<=12;i++){const y=lo+(hi-lo)*i/12,q=cost(y);if(q<bc){bc=q;best=y;}}   // looks round only when it may move
    if(snap||cost(clamp(L.want,lo,hi))*(1-RING.keep)>bc){L.want=best;L.held=0;}}
  let yaw=clamp(L.want,lo,hi);
  if(F.over&&!V.run.reduce){L.t+=dt;yaw=clamp(yaw+RING.circle*L.t*(yaw>0?-1:1),lo,hi);}   // a slow drift round the knockout
  {const was=L.yaw,q=RING.turn*dt;ease("yaw",yaw,V.run.reduce?1e3:2.5);if(!snap&&!V.run.reduce)L.yaw=clamp(L.yaw,was-q,was+q);}
  /* low, but over the near kerb (0.35 high) to at least the bottom third of each bot, and higher when one bot hides another */
  let pit=RING.pitch+0.22*hid(L.yaw);for(const p of pts)pit=Math.max(pit,Math.atan2(0.35-Math.max(0,p.y-p.h/6),Math.max(0.15,(H-p.z)/Math.cos(L.yaw))));
  ease("pit",Math.min(RING.pitchMax,pit),3);
  const wd=need(L.yaw,L.pit,L)*clamp(V.run.zoom||1,0.5,2);ease("d",wd,wd>(L.d||0)?6:1.4);
  const s=Math.sin(L.yaw),k=Math.cos(L.yaw),sp=Math.sin(L.pit),cp=Math.cos(L.pit),up=((it-ib)/vh+tall)*tH*L.d;   // up: slide the picture so the bots sit in the clear band
  const A=[L.x-s*sp*up,L.y+cp*up,L.z-k*sp*up],P=[A[0]+s*cp*L.d,Math.max(0.5,A[1]+sp*L.d),A[2]+k*cp*L.d];
  return{P,A};}
