/* ---- vis/cam.js: the fight camera (moved out of vis/arena.js, unchanged, in 0.1.80). camTick(F, dt, now) runs at the end of
   arenaTick, once the bots are where the sim says, and moves V.cam. AR.cam holds where it is (x, z, d, shake). ---- */
/* the fight camera's feel (0.1.50): near, how much of the near side's narrowing the zoom allows for; band, how much closer
   the bots must be before it zooms back in; out and inn, how fast it pulls out and closes in (per second); edge, the
   margin (a share of the half screen) the bot you drive is kept inside */
const CAM={near:0.85,band:0.14,out:4,inn:1.1,edge:0.07};
function camTick(F,dt,now){const U=AR.U;
  /* camera: frame the box round the bots still in it (minibots don't count), in the band the HUD leaves clear */
  let live=AR.bots.filter(B=>!B.o.out&&!B.o.mini);if(!live.length)live=AR.bots.filter(B=>!B.o.out);
  const H=F.arena.half*U,pitch=0.98,sp=Math.sin(pitch),c=AR.cam;let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9,rM=0.3;
  for(const B of live){const x=B.o.x*U,z=-B.o.y*U,r=botR(B.o)*U*1.25;rM=Math.max(rM,r);x0=Math.min(x0,x-r);x1=Math.max(x1,x+r);z0=Math.min(z0,z-r);z1=Math.max(z1,z+r);}
  /* a drill (0.1.47): the ring you're on, the one after it and the hold ring are in the frame too, so you can see where to go */
  if(F.drill&&live.length){const D=F.drill,inc=(px,py,r)=>{const x=px*U,z=-py*U,q=r*U;x0=Math.min(x0,x-q);x1=Math.max(x1,x+q);z0=Math.min(z0,z-q);z1=Math.max(z1,z+q);};
    for(let i=D.k;i<D.k+2&&i<D.steps.length;i++){const q=D.steps[i];if(q.go)inc(q.go[0],q.go[1],q.r);}if(D.zone)inc(D.zone[0],D.zone[1],D.zone[2]);
    if(D.steps[D.k]&&D.steps[D.k].pit&&F.arena.pit){const r=F.arena.pit.rect;inc((r[0]+r[2])/2,(r[1]+r[3])/2,(r[2]-r[0])/2);}}
  if(!live.length){x0=z0=-H;x1=z1=H;}
  const pad=rM*1.1,minS=Math.max(2.2,rM*4.6),maxS=2*H+1.5,spX=Math.max(minS,Math.min(maxS,x1-x0+2*pad)),spZ=Math.max(minS*0.8,Math.min(maxS,z1-z0+2*pad));
  const lim=H*0.95;let cx=Math.max(-lim,Math.min(lim,(x0+x1)/2)),cz=Math.max(-lim,Math.min(lim,(z0+z1)/2));
  const vh=V.h||1,vw=V.w||1,ins=V.run.inset||{},it=Math.max(0,ins.t||0),ib=Math.max(0,ins.b||0),fh=Math.max(0.4,(vh-it-ib)/vh);
  const tH=Math.tan(V.cam.fov*Math.PI/360),tW=tH*vw/vh,zoom=Math.max(0.5,Math.min(2,V.run.zoom||1));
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
  /* name tags keep their size on screen: 22 CSS px tall (18 in a rumble of more than two) */
  const tagPx=AR.bots.filter(B=>B.tag).length>2?18:22,tagS=tagPx/vh*2*tH;for(const B of AR.bots)if(B.tag)B.tag.scale.set(tagS*B.tag.userData.asp,tagS,1);
  V.cam.position.set(c.x+sx,Math.sin(pitch)*d+sy,c.z+Math.cos(pitch)*d);V.cam.lookAt(c.x+sx*0.5,0,c.z);}
