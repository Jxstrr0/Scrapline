/* ---- vis/bot-wheels.js: what a bot stands on. buildWheels (called by buildBot, vis/bot.js) draws the wheels, tracks or legs of
   the build's layout and the guards over tall wheels; it returns the guards, [x, y, half width, half length] each in build
   coords, so the deck keeps clear of them. The wells and arches cut in the body for them are here too (wheelWells,
   wellNotch, wellArch), with the tracks, the shuffler legs and the wheel layouts' extra parts.
   Models: models/bot-detail.glb (tyres, hubs, track links), models/bot-wheels.glb (mecanum, swerve, caster),
   models/bot-odd.glb (the leg). Lite draws all of it in code. ---- */
const DETAIL_TYRE={foam:"dt_tyre_foam",rubber:"dt_tyre_block",pu:"dt_tyre_pu",solid:"dt_tyre_solid"};
function buildWheels(g,b,k){const M=V.mats,{P,add,wheels,wells,wp,wl,wr,ww,hw,hl,cx,cy,clr,H,L,len,seg,lite,D,body,bodyH,boxTop,drop,domed,drum,allRound,wt,wtl,lid,aMat,th,A,cfg,pal}=k;
  /* wheels (or tracks), from the layout */
  const Wh=!lite&&!wp.tracks&&wl.id!=="std"&&wl.id!=="six"&&wl.id!=="eight"?botWheels():null;   // the Blender wheel parts (models/bot-wheels.glb)
  const wx=p=>Math.sign(p.pos[0]||1)*(hw-ww/2-0.001*len);
  if(Wh&&wl.id==="mecanum")for(const p of wheels){const q=P(p.pos[0],p.pos[1]);   // Full / Ultra: the Blender mecanum wheel, both pieces turn
    for(const [n,m] of [["wh_mec_hub",M.alu],["wh_mec_rollers",M.rubber]]){const o=shellAdd(g,Wh,n,m,p.key,wx(p)-cx,wr,q[1],ww,wr,wr);if(o)o.traverse(x=>{if(x.isMesh)x.userData.wheel=1;});}}
  else if(wl.legs)botLegs(g,wheels,{P,wr,ww,hw,cx,lite,lh:Math.max(wr*2,clr+bodyH*0.75),Wh:!lite?botOdd():null});   // 0.1.34: shuffler legs where the wheels would be
  else if(wp.tracks&&D)botTracks(g,D,{hw,ww,wr,cx,cy,L,len});   // Full / Ultra: links round two sprockets, and they run (app/arena)
  else if(wp.tracks){for(const s of [-1,1]){const t=add(new THREE.BoxGeometry(ww,wr*2,L*0.8),M.rubber,s*(hw-ww/2)-cx,wr,cy,s<0?"wheel0":"wheel1");t.userData.wheel=1;}}
  else if(lite){const wg=new THREE.CylinderGeometry(wr,wr,ww,seg);wg.rotateZ(Math.PI/2);const hg=new THREE.CylinderGeometry(wr*0.58,wr*0.58,ww*1.05,12);hg.rotateZ(Math.PI/2);
    for(const p of wheels){const q=P(p.pos[0],p.pos[1]),x=Math.sign(p.pos[0]||1)*(hw-ww/2-0.001*len);
      const w=add(wg,M.rubber,x-cx,wr,q[1],p.key);w.userData.wheel=1;if(wells){const h=add(hg,M.alu,x-cx,wr,q[1],p.key);h.userData.wheel=1;}}}   // a hub, now the wheel shows in its arch
  else if(D){   /* Full and Ultra (0.1.41): a Blender tyre for the wheel type (lugs, foam, grooves, a knurled band) on a spoked hub or a solid disc */
    const ty=DETAIL_TYRE[cfg.wheels]||"dt_tyre_block",solid=cfg.wheels==="solid";
    for(const p of wheels){const q=P(p.pos[0],p.pos[1]);
      for(const [n,m] of [[ty,M.rubber],[solid?"dt_hub_disc":"dt_hub_spoke",M.alu]]){const o=shellAdd(g,D,n,m,p.key,wx(p)-cx,wr,q[1],ww,wr,wr);if(o)o.traverse(x=>{if(x.isMesh)x.userData.wheel=1;});}}}
  else{   /* until the kit lands: a tyre (the tread runs round it: the cylinder's own UVs, repeated) on a brushed hub with a face */
    const tg=new THREE.CylinderGeometry(wr,wr,ww,seg,1,true);uvRepeat(tg,Math.max(2,Math.round(2*Math.PI*wr/(SURF.tile*0.5))),1);tg.rotateZ(Math.PI/2);
    const hg=new THREE.CylinderGeometry(wr*0.62,wr*0.62,ww*1.04,seg);hg.rotateZ(Math.PI/2);
    for(const p of wheels){const q=P(p.pos[0],p.pos[1]),x=Math.sign(p.pos[0]||1)*(hw-ww/2-0.001*len);
      const w=add(tg,M.rubber,x-cx,wr,q[1],p.key);w.userData.wheel=1;const h=add(hg,M.alu,x-cx,wr,q[1],p.key);h.userData.wheel=1;}}
  botWheelParts(g,b,wl,Wh,{P,add,wheels,wx,wr,ww,hw,hl,cx,clr,len,seg,lite});
  /* wheel guards (0.1.48.1, every tier): where a wheel stands taller than the top beside it (the low end of a wedge, the
     deck round a dome, big wheels on the dial) it used to poke straight through the plate. Now an arch in the side plate's
     material covers the part that shows, like a mudguard. Not for tracks or legs, under a slab's skirts, in a scrap frame
     (its wheels stand bare between the rails), for swerve pods or under an all-round weapon */
  const guards=[];
  if(!wp.tracks&&!wl.legs&&wl.id!=="swerve"&&body!=="slab"&&body!=="scrap"&&!drum&&!allRound)for(const p of wheels){const q=P(p.pos[0],p.pos[1]),sd=p.pos[0]<0?"left":"right";
    const hs=body==="wedge"?H-drop/2-p.pos[1]*Math.tan(wtl)+wt:domed?boxTop:H+lid;if(2*wr-hs<0.003*len)continue;
    const R=wr*1.13,ri=wr*1.04,w=ww+0.003*len,a0=Math.asin(Math.max(-0.45,Math.min(0.9,(hs-0.001*len-wr)/R))),a1=Math.PI-a0,sh=new THREE.Shape();
    sh.absarc(0,0,R,a0,a1,false);sh.absarc(0,0,ri,a1,a0,true);sh.closePath();
    const ge=new THREE.ExtrudeGeometry(sh,{depth:w,bevelEnabled:false,curveSegments:lite?6:14});ge.rotateY(Math.PI/2);ge.translate(-w/2,0,0);
    add(ge,th(sd)?aMat(A[sd].id):chassisMat(cfg.chassis),wx(p)-cx,wr,q[1],th(sd)?"armour_"+sd:"chassis");
    guards.push([wx(p),p.pos[1],w/2,R]);}
  /* a track the same way: one cover over the top run and round both ends, where the track stands above the top (a wedge's slope) */
  if(wp.tracks&&body!=="slab"&&body!=="scrap"&&!allRound){const zs=Math.max(wr*0.2,0.4*L-wr),hs=body==="wedge"?H-drop/2-zs*Math.tan(wtl)+wt:domed?boxTop:H+lid;
    if(2*wr-hs>=0.003*len)for(const sg of [-1,1]){const sd=sg<0?"left":"right",R=wr*1.13,ri=wr*1.04,w=ww+0.003*len,sh=new THREE.Shape();
      sh.moveTo(zs+R,0);sh.absarc(zs,0,R,0,Math.PI/2,false);sh.absarc(-zs,0,R,Math.PI/2,Math.PI,false);sh.lineTo(-zs-ri,0);sh.absarc(-zs,0,ri,Math.PI,Math.PI/2,true);sh.absarc(zs,0,ri,Math.PI/2,0,true);sh.closePath();
      const ge=new THREE.ExtrudeGeometry(sh,{depth:w,bevelEnabled:false,curveSegments:lite?5:10});ge.rotateY(Math.PI/2);ge.translate(-w/2,0,0);
      add(ge,th(sd)?aMat(A[sd].id):chassisMat(cfg.chassis),sg*(hw-ww/2-0.001*len)-cx,wr,cy,th(sd)?"armour_"+sd:"chassis");guards.push([sg*(hw-ww/2),0,w/2,zs+R]);}}
  return guards;}

/* the wheel wells: per side, [{y0, y1 (build coords along the bot), ax: [axle y...], track}], d deep and g clear of the tyre.
   Wheels close together share a well; a well keeps clear of the body's ends and is dropped where it would meet the bay */
function wheelWells(k){const {wheels,wr,ww,hw,hl,len,L,tracks,reg,poly}=k,g=Math.max(0.0035*len,wr*0.14),d=ww+0.004*len,out={d,g,left:[],right:[]};
  const side=poly.filter(p=>Math.abs(Math.abs(p[0])-hw)<1e-6).map(p=>p[1]),lim=[Math.min.apply(null,side)+0.012*len,Math.max.apply(null,side)-0.012*len];
  for(const s of [-1,1]){const ax=tracks?[-(0.4*L-wr),0.4*L-wr]:wheels.filter(p=>Math.sign(p.pos[0]||1)===s).map(p=>p.pos[1]).sort((a,b)=>a-b),list=[];
    if(tracks)list.push({y0:ax[0]-wr-g,y1:ax[1]+wr+g,ax,track:1});
    else for(const y of ax){const last=list[list.length-1];if(last&&y-wr-g<last.y1+0.012*len){last.y1=y+wr+g;last.ax.push(y);}else list.push({y0:y-wr-g,y1:y+wr+g,ax:[y]});}
    for(const w of list){w.y0=Math.max(lim[0],w.y0);w.y1=Math.min(lim[1],w.y1);if(w.y1-w.y0<wr)continue;
      const xa=s<0?-hw-0.01*len:hw-d-0.006*len,xb=s<0?-hw+d+0.006*len:hw+0.01*len;
      if(reg&&rectHitsPoly(xa,w.y0-0.006*len,xb,w.y1+0.006*len,reg))continue;
      out[s<0?"left":"right"].push(w);}}
  return out.left.length||out.right.length?out:null;}
/* an outline with the wells notched into its edges on the body's sides */
function wellNotch(outline,W,hw){if(!W)return outline;const out=[],n=outline.length;
  for(let i=0;i<n;i++){const a=outline[i],b=outline[(i+1)%n];out.push(a);
    for(const s of [-1,1]){const x=s*hw;if(Math.abs(a[0]-x)>1e-6||Math.abs(b[0]-x)>1e-6)continue;
      const lo=Math.min(a[1],b[1]),hi=Math.max(a[1],b[1]),dir=b[1]>a[1]?1:-1;
      for(const w of (s<0?W.left:W.right).filter(w=>w.y0>lo+1e-5&&w.y1<hi-1e-5).sort((p,q)=>dir*(p.y0-q.y0))){
        const ya=dir>0?w.y0:w.y1,yb=dir>0?w.y1:w.y0;out.push([x,ya],[x-s*W.d,ya],[x-s*W.d,yb],[x,yb]);}}}
  return out;}
/* the arch over a side's wells, in mesh z: h(z) the opening's height there (-Infinity where the plate runs to its bottom
   edge) and cuts, the [z0, z1] spans to sample finely. Round over each wheel; a track's is flat between its end wheels */
function wellArch(list,W,wr,cy,y0,y1){const R=wr+W.g,min=(y1-y0)*0.06,cuts=[];
  for(const w of list){if(w.track)cuts.push([cy-w.ax[1]-R,cy-w.ax[1]],[cy-w.ax[1],cy-w.ax[0]],[cy-w.ax[0],cy-w.ax[0]+R]);else for(const a of w.ax)cuts.push([cy-a-R,cy-a+R]);}
  const h=z=>{let v=-Infinity;for(const w of list){const y=cy-z;if(y<w.y0||y>w.y1)continue;
      if(w.track&&y>=w.ax[0]&&y<=w.ax[1])v=Math.max(v,wr+R);
      for(const a of w.ax){const dz=Math.abs(y-a);if(dz<R)v=Math.max(v,wr+Math.sqrt(R*R-dz*dz));}}
    return v>y1-min?y1:v;};
  return{h,cuts:cuts.map(c=>[Math.max(c[0],-1e9),c[1]])};}

/* tracks: links round a sprocket at each end and road wheels between. Each side's belt is four merged sections that move a
   link's pitch and snap back (the two runs slide, the two ends turn), so the belt runs with the bot (app/arena reads
   userData.tk: kind, p the pitch or the angle between links, z0 a run's rest place, r a wheel's radius) */
function botTracks(g,D,k){const M=V.mats,{hw,ww,wr,cx,cy,L,len}=k,lt=wr*0.2,ri=wr-lt,zs=Math.max(wr*0.2,0.4*L-wr),p0=wr*0.42;
  const nA=Math.max(5,Math.round(Math.PI*(ri+lt*0.5)/p0)),nR=Math.max(1,Math.round(2*zs/p0)),pR=2*zs/nR,pA=Math.PI/nA,X=new THREE.Vector3(1,0,0);
  const T=(rx,y,z,sz)=>new THREE.Matrix4().compose(new THREE.Vector3(0,y,z),new THREE.Quaternion().setFromAxisAngle(X,rx),new THREE.Vector3(ww,lt,sz));
  for(const s of [-1,1]){const x=s*(hw-ww/2-0.001*len)-cx,key=s<0?"wheel0":"wheel1";
    const sec=(tk,items,y,z)=>{const G=new THREE.Group();G.userData.role="trk";tk.z0=z;G.userData.tk=tk;G.position.set(x,y,z);
      const m=new THREE.Mesh(detailMerge(D,items),M.rubber);m.userData.part=key;G.add(m);g.add(G);};
    const run=[];for(let i=0;i<nR;i++)run.push(-zs+(i+0.5)*pR);
    sec({kind:"top",p:pR},run.map(z=>({n:"dt_trk_link",m:T(0,0,z,pR)})),wr+ri,cy);
    sec({kind:"bot",p:pR},run.map(z=>({n:"dt_trk_link",m:T(Math.PI,0,z,pR)})),wr-ri,cy);
    for(const e of [-1,1]){const items=[];   // the front end (-z) turns the top run down; the back end brings the bottom run up
      for(let i=0;i<nA;i++){const th=(i+0.5)*pA+(e>0?Math.PI:0),m=new THREE.Matrix4().makeRotationX(-th).multiply(T(0,ri,0,ri*pA*1.05));items.push({n:"dt_trk_link",m});}
      sec({kind:"arc",p:pA,pr:pR},items,wr,cy+e*zs);}
    const wheel=(z,r,y)=>{const G=new THREE.Group();G.userData.role="trk";G.userData.tk={kind:"spr",r};G.position.set(x,y,z);shellAdd(G,D,"dt_trk_wheel",M.alu,key,0,0,0,ww*0.86,r,r);g.add(G);};
    wheel(cy-zs,ri,wr);wheel(cy+zs,ri,wr);
    const nM=Math.max(0,Math.min(3,Math.floor(2*zs/(ri*1.5))-1)),rm=ri*0.5;for(let i=1;i<=nM;i++)wheel(cy-zs+2*zs*i/(nM+1),rm,wr-ri+rm);}}

/* ---- shuffler legs (0.1.34, wheelbase legs): at each wheel's place a cam on the axle, a strut and a flat foot, in a
   group (role "leg") that app/arena lifts and swings in turn as the bot walks (B.wheelA). Full / Ultra: the Blender
   leg (models/bot-odd.glb, tools/blender-bot-odd.py) where it is loaded ---- */
function botLegs(g,wheels,k){const M=V.mats,{P,ww,cx,lite,Wh}=k;
  wheels.forEach((p,i)=>{const q=P(p.pos[0],p.pos[1]),x=Math.sign(p.pos[0]||1)*(k.hw+ww*0.8)-cx,G=new THREE.Group();G.userData.role="leg";
    G.userData.ph=(i%2?Math.PI:0)+(p.pos[0]<0?Math.PI:0);G.position.set(x,0,q[1]);g.add(G);
    const put=(geo,mat,y,z)=>{const m=new THREE.Mesh(geo,mat);m.position.set(0,y,z||0);m.userData.part=p.key;G.add(m);return m;};
    if(Wh&&shellAdd(G,Wh,"odd_leg",M.alu,p.key,0,0,0,ww,k.lh,k.lh))return;
    const h=k.lh,f=h*0.6;
    put(new THREE.BoxGeometry(ww*1.6,h*0.08,f*1.4),M.rubber,h*0.04);                          // the foot
    put(new THREE.BoxGeometry(ww*0.5,h*0.85,ww*0.5),M.alu,h*0.47);                            // the strut
    const cam=new THREE.CylinderGeometry(h*0.2,h*0.2,ww*0.9,lite?10:20);cam.rotateZ(Math.PI/2);put(cam,M.steel,h*0.82,h*0.06);});}

/* ---- the wheel layouts' extra parts (0.1.31, PARTS.wheelbase): Lite draws them in code, Full and Ultra use the Blender
   pieces (models/bot-wheels.glb, tools/blender-bot-wheels.py) once loaded.
     mecanum  Lite: angled roller bars on each tyre, children of it so they turn with it (Full / Ultra: the whole Blender
              wheel in place of the tyre, drawn by buildBot)
     swerve   a fork and a turntable over each wheel
     caster   a small wheel (it turns) at the back, under a swivel fork that reaches up to the chassis ---- */
function botWheelParts(g,b,wl,Wh,k){const M=V.mats,{P,add,wheels,wx,wr,ww,cx,clr,len,seg,lite}=k;
  if(wl.id==="mecanum"&&!Wh){const n=lite?6:8,rg=new THREE.BoxGeometry(ww*1.05,wr*0.14,wr*0.32);
    for(const m of g.children.slice()){if(!m.userData.wheel||m.material!==M.rubber||!/^wheel/.test(m.userData.part||""))continue;
      for(let i=0;i<n;i++){const a=2*Math.PI*i/n,r=new THREE.Mesh(rg,M.alu);r.position.set(0,Math.cos(a)*wr*1.02,Math.sin(a)*wr*1.02);
        r.rotation.set(a,0,0);r.rotateY(Math.PI/4*(m.position.x<0?1:-1));r.userData.part=m.userData.part;m.add(r);}}}
  if(wl.id==="swerve")for(const p of wheels){const q=P(p.pos[0],p.pos[1]),x=wx(p)-cx;
    if(Wh&&shellAdd(g,Wh,"wh_swerve",M.alu,p.key,x,wr,q[1],ww/0.8,wr,wr))continue;
    const lg=new THREE.BoxGeometry(ww*0.12,wr*1.3,wr*0.6);
    for(const s of [-1,1])add(lg,M.alu,x+s*ww*0.68,wr*1.5-wr*0.95,q[1],p.key);
    add(new THREE.BoxGeometry(ww*1.5,wr*0.12,wr*0.9),M.alu,x,wr*2.24,q[1],p.key);
    add(new THREE.CylinderGeometry(wr*0.5,wr*0.5,wr*0.12,lite?12:24),M.steel,x,wr*2.36,q[1],p.key);}
  const c=b.parts.find(p=>p.caster);if(!c)return;
  const cr=Math.max(wr*0.35,Math.min(wr*0.7,clr/1.68)),q=P(0,c.pos[1]),cw=cr*0.62;
  const wg=new THREE.CylinderGeometry(cr,cr,cw,lite?14:seg);wg.rotateZ(Math.PI/2);const w=add(wg,M.rubber,-cx,cr,q[1],"caster");w.userData.wheel=1;
  const sy=Math.max(1,clr/(1.68*cr));   // stretched up to the chassis when it rides high
  if(Wh&&shellAdd(g,Wh,"wh_caster",M.steel,"caster",-cx,cr,q[1],cr,cr*sy,cr))return;
  const lg=new THREE.BoxGeometry(cr*0.1,cr*1.4*sy,cr*0.4);for(const s of [-1,1])add(lg,M.steel,-cx+s*cr*0.41,cr+cr*0.6*sy,q[1]-cr*0.2,"caster");
  add(new THREE.BoxGeometry(cr*1.1,cr*0.1,cr*1.1),M.steel,-cx,cr+cr*1.64*sy,q[1]-cr*0.35,"caster");}
