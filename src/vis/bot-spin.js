/* ---- vis/bot-spin.js: the weapons that spin. buildSpinner (called by buildWeapon, vis/bot-arms.js) draws the horizontal, vertical
   and undercutter discs, the drum, the eggbeater, the drisk, the saw, the shell, the ring, the meltybrain's tooth and the
   thwackbot's tail, with what holds them and the blur that shows at speed. The sim sets every size (weapon.radiusM and
   mountM): a drawn tooth reaches as far as it hits. Since the December 2026 pass all of it is code on every tier, so one to
   five teeth (the Tooth count dial) all get the real shape; Lite has fewer sides and leaves out bolts and chamfers.
   Colours (docs/BOT-LOOK.md): what hits is bright (M.disc), its body steel, what holds it pal.frame, the hub the accent.
   The toolkit at the bottom (spTurn, spCut, spMesh) makes the shapes; wpPiece hands the Blender pieces to vis/bot-arms.js. ---- */
function buildSpinner(g,b,k){const M=V.mats,w=b.weapon,id=w.id,{P,pal,hl,H,clr,bodyH,len,front}=k,lite=V.tier==="lite";
  const r=Math.max(0.01*len,w.radiusM||0.04),nT=w.teeth||2,n=lite?18:44,bev=lite?0:0.0007*len;
  const mount=w.mountM?P(w.mountM[0],id==="drisk"?Math.max(w.mountM[1],hl-r*0.65):w.mountM[1]):front;   // the drisk sits forward (as its bay, sim/build.js bayOf)
  const spin=new THREE.Group();spin.userData.role="spin";spin.userData.axis="y";g.add(spin);   /* the axis is set for every weapon: without one the shell and the ring never turned in a fight */
  g.userData.melty=!!(w.melty||w.thwack);   /* the whole bot spins, and vis/arena.js turns the mesh */
  const S={M,pal,lite,r,nT,n,bev,spin,mount,len};
  if(w.thwack)spThwack(g,b,k,S);
  else if(id==="shell")spShell(g,k,S);
  else if(id==="ring")spRing(g,b,k,S);
  else if(id==="melty")spMelty(g,b,k,S);
  else if(id==="hsp"||id==="under"){const thick=Math.max(0.004*len,r*0.08);
    spDisc(S,thick,"y");
    const wd=k.wellD||0,dy=id==="under"?(wd?clr+Math.max(thick*0.6,wd*0.45):clr+thick):wd?k.boxTop-wd+thick*0.5+0.0015*len:clr+bodyH*0.55;
    spin.position.set(mount[0],dy,mount[1]);
    const y0=wd?(id==="under"?dy:k.boxTop-wd):clr+bodyH*0.05,y1=wd?(id==="under"?clr+wd:dy):dy;   /* the post, from the well's floor (the recess's roof) to the disc */
    if(y1-y0>1e-4&&(wd||id==="hsp"))spMesh(g,[new THREE.CylinderGeometry(r*0.2,r*0.2,y1-y0,lite?8:16).translate(mount[0],(y0+y1)/2,mount[1])],pal.frame);
    spBlur(g,new THREE.RingGeometry(r*0.55,r*1.01,n).rotateX(-Math.PI/2),mount[0],dy+thick*0.8,mount[1]);}
  else{spin.userData.axis="x";   /* on its side: the vertical disc, the drum, the eggbeater, the drisk and the saw */
    const wide=id==="drum"||id==="beater",width=wide?Math.min(b.widthM*0.7,Math.max(r*2,b.widthM*0.5)):id==="drisk"?r*0.9:Math.max(0.005*len,r*0.14);
    const cyH=id==="saw"?H+r*0.6:r+Math.max(0.001,(b.height.frontEdgeMm||2)/1000);
    spin.position.set(mount[0],cyH,mount[1]);
    /* the plates that hold it stand against the walls of its slot or pocket (sim/build.js bayOf), clear of the teeth */
    const xs=wide?width/2+0.0005*len:id==="drisk"?r*0.5+0.0005*len:r*0.15+0.0005*len;
    if(id==="drum")spDrum(S,width-0.006*len);else if(id==="beater")spBeater(S,width-0.006*len);else if(id==="drisk")spDrisk(S,width);else if(id==="saw"){const t=Math.max(0.0026*len,r*0.045);spSaw(S,t);spSawArm(g,k,S,t,cyH);}else spDisc(S,width,"x");
    if(id!=="saw")spUprights(g,k,S,xs,cyH);
    const bl=wide||id==="drisk"?new THREE.CylinderGeometry(r,r,width*(wide?0.94:1),n,1,true).rotateZ(Math.PI/2):new THREE.RingGeometry(r*0.55,r*1.01,n).rotateY(Math.PI/2);
    spBlur(g,bl,mount[0],cyH,mount[1]);}}

/* ---- the discs and drums. Outlines are [u, forward] (axis y: u to the right) or [forward, up] (axis x), and turn is the way
   the weapon spins in them: 1 anticlockwise, -1 clockwise (vis/arena.js: a vertical weapon's top comes forward) ---- */
/* a point at radius q and angle a, measured the way the weapon turns */
function spPt(q,a,turn){return[q*Math.cos(a),turn*q*Math.sin(a)];}
/* a disc: one plate that climbs to each tooth and drops off its hooked face, slots cut through it, a thicker bright block at each tooth */
function spDisc(S,t,axis){const {M,r,nT,n,bev,spin,lite,len}=S,turn=axis==="x"?-1:1,A0=axis==="x"?-1.9:0.35,TP=2*Math.PI/nT,sp=Math.min(TP*0.55,1.5),rb=0.79,o=[],blocks=[],holes=[];
  const add=(q,a)=>o.push(spPt(q*r,A0+a,turn));
  for(let i=0;i<nT;i++){const a0=i*TP,a1=a0+TP,st=Math.max(2,Math.round(n*(TP-0.4-sp)/(2*Math.PI))),up=lite?4:8;
    add(rb*0.82,a0+0.03);add(rb*0.86,a0+0.15);add(rb*0.96,a0+0.28);
    for(let j=0;j<=st;j++)add(rb,a0+0.4+(TP-0.4-sp)*j/st);
    for(let j=1;j<=up;j++){const u=j/up;add(rb+(0.985-rb)*u*u*(3-2*u),a1-sp+(sp-0.1)*u);}
    add(1,a1-0.02);add(1,a1+0.02);add(0.86,a1-0.01);
    blocks.push(spCut([[0.62,-0.3],[0.8,-0.44],[0.94,-0.4],[1,-0.16],[1,0.03],[0.84,-0.012],[0.62,0]].map(q=>spPt(q[0]*r,A0+a1+q[1],turn)),t*1.5,axis,bev));}
  const m=lite?4:nT===3||nT===5?nT:6,h=lite?2:5;
  for(let i=0;i<m;i++){const c=A0+(i+0.5)*2*Math.PI/m,d=Math.PI/m*0.62,q=[];
    for(let j=0;j<=h;j++)q.push(spPt(r*0.63,c-d+2*d*j/h,turn));for(let j=h;j>=0;j--)q.push(spPt(r*0.41,c-d*0.8+1.6*d*j/h,turn));holes.push(q);}
  spMesh(spin,[spCut(o,t,axis,bev,holes),...blocks],M.disc,"weapon",r,axis);
  spHub(S,axis,axis==="x"?t/2+0.0012*len:t*0.7,0.3,0.17);}
/* the hub: a dark flange with an accent cap and, on Full and Ultra, a ring of bolts; hh half its height, q0 and q1 the two radii over r */
function spHub(S,axis,hh,q0,q1){const {M,pal,r,n,spin,lite}=S,c=hh*0.25,e=r*0.03;
  spMesh(spin,[lite?spRod(q0*r,2*hh,9,axis):spTurn([[0,-hh],[q0*r-c,-hh],[q0*r,-hh+c],[q0*r,hh-c],[q0*r-c,hh],[0,hh]],28,axis)],pal.frame,"weapon");
  spMesh(spin,[lite?spRod(q1*r,2*(hh+e),7,axis):spTurn([[0,-hh-e],[q1*r*0.85,-hh-e],[q1*r,-hh],[q1*r,hh],[q1*r*0.85,hh+e],[0,hh+e]],20,axis)],pal.hub,"weapon");
  if(!lite){const L=[];for(let i=0;i<6;i++)for(const s of [-1,1])L.push(spBolt(...spOn(axis,(q0+q1)/2*r,i*Math.PI/3,s*hh),r*0.035,axis));spMesh(spin,L,M.steel,"weapon");}}
/* the drum: a barrel with grooves, and striker blocks in rows, two in one row and three in the next so they cover the width */
function spDrum(S,W){const {M,pal,r,nT,n,bev,spin,lite}=S,h=W/2,q=0.77*r,c=0.05*r,p=[[0.5*r,-h],[q-c*2,-h],[q,-h+c*2]];
  if(!lite)for(const g of [-0.5,0,0.5])p.push([q,(g-0.05)*W*0.62],[q-c,(g-0.035)*W*0.62],[q-c,(g+0.035)*W*0.62],[q,(g+0.05)*W*0.62]);
  p.push([q,h-c*2],[q-c*2,h],[0.5*r,h]);
  spMesh(spin,[spTurn(p,lite?16:n,"x")],pal.frame,"weapon");
  spMesh(spin,[-1,1].map(s=>spRod(0.52*r,0.04*r,lite?12:28,"x").translate(s*h,0,0)),pal.hub,"weapon");
  const L=[],Q=[];for(let i=0;i<nT;i++){const a=Math.PI/2+i*2*Math.PI/nT;
    for(const [x,w] of i%2?[[-0.36,0.22],[0,0.22],[0.36,0.22]]:[[-0.24,0.36],[0.24,0.36]]){
      L.push(spCut(spTooth([[-0.3,0.68],[-0.3,0.82],[-0.04,1],[0.2,0.98],[0.14,0.68]],a,r),w*W,"x",bev).translate(x*W,0,0));
      if(!lite)Q.push(new THREE.CylinderGeometry(r*0.05,r*0.05,r*0.03,6).translate(0,r*0.925,r*0.14).rotateX(-(a-Math.PI/2)).translate(x*W,0,0));}}
  spMesh(spin,L,M.disc,"weapon",r,"x");if(Q.length)spMesh(spin,Q,M.steel,"weapon");}
/* a tooth's outline [ahead, out] (over r; ahead is the way it turns) at the angle a of a weapon on its side, as [forward, up] */
function spTooth(o,a,r){const c=Math.cos(a),s=Math.sin(a);return o.map(q=>[(q[1]*c+q[0]*s)*r,(q[1]*s-q[0]*c)*r]);}
/* the eggbeater: two cheeks with an arm to each bar, open between them; one bar gets a counterweight across from it */
function spBeater(S,W){const {M,pal,r,nT,bev,spin,lite}=S,h=W/2,ct=Math.max(0.09*r,0.05*W),o=[],bars=[],TP=2*Math.PI/nT;
  for(let i=0;i<nT;i++){const a=Math.PI/2-i*TP,at=(q,d)=>o.push([Math.cos(a-d)*q*r,Math.sin(a-d)*q*r]);
    at(0.95,-0.2);at(0.99,0);at(0.96,0.17);const d=Math.min(0.75,TP*0.32);
    at(0.55,d);if(nT===1){at(0.42,1.6);at(0.62,2.5);at(0.66,Math.PI);at(0.62,-2.5);at(0.42,-1.6);}else at(nT===2?0.36:0.46,TP/2);
    at(0.55,TP-d);
    bars.push(spCut(spTooth([[-0.2,0.72],[-0.2,0.9],[-0.02,1],[0.19,0.98],[0.12,0.72]],a,r),W-ct,"x",bev));}
  spMesh(spin,[-1,1].map(s=>spCut(o,ct,"x",bev).translate(s*(h-ct/2),0,0)),M.steel,"weapon");
  spMesh(spin,bars,M.disc,"weapon",r,"x");
  spMesh(spin,[-1,1].map(s=>spRod(0.2*r,0.12*r,lite?8:20,"x").translate(s*(h-ct),0,0)),pal.hub,"weapon");}
/* the drisk: two hooked plates either side of a solid core, a disc almost as thick as its radius */
function spDrisk(S,W){const {M,r,nT,n,bev,spin,lite}=S,TP=2*Math.PI/nT,o=[],t=W*0.34,rb=0.82,L=[];
  for(let i=0;i<nT;i++){const st=Math.max(3,Math.round(n*0.6/nT)),sp=Math.min(TP*0.5,1.1),at=(q,a)=>o.push(spPt(q*r,-1.9+i*TP+a,-1));
    at(0.72,0.05);at(0.76,0.2);for(let j=0;j<=st;j++)at(rb,0.36+(TP-0.36-sp)*j/st);
    at(rb+0.05,TP-sp*0.7);at(0.95,TP-sp*0.35);at(1,TP-0.1);at(1,TP+0.03);
    L.push(spCut([[0.7,-0.42],[0.96,-0.42],[1.0,-0.14],[1.0,0.032],[0.72,0.03]].map(q=>spPt(q[0]*r,-1.9+(i+1)*TP+q[1],-1)),W,"x",bev));}
  spMesh(spin,[-1,1].map(s=>spCut(o,t,"x",bev).translate(s*(W-t)/2*0.96,0,0)).concat([spRod(0.74*r,W*0.4,lite?12:n,"x")]),M.steel,"weapon");
  spMesh(spin,L,M.disc,"weapon",r,"x");
  spHub(S,"x",W/2+0.0004*S.len,0.46,0.26);}
/* the saw: a thin blade of raked teeth with a gullet each, slotted, between two flanges */
function spSaw(S,t){const {M,r,spin,lite,len}=S,N=lite?14:28,o=[],holes=[];
  for(let i=0;i<N;i++){const s=2*Math.PI/N,a=i*s;for(const [q,d] of lite?[[0.86,0.1],[1,1]]:[[0.86,0.06],[0.85,0.26],[0.92,0.55],[1,0.98]])o.push(spPt(q*r,a+d*s,-1));}
  if(!lite)for(let i=0;i<4;i++){const c=i*Math.PI/2+0.5,q=[];for(const [e,d] of [[0.72,-0.05],[0.72,0.05],[0.42,0.32],[0.42,0.2]])q.push(spPt(e*r,c+d,-1));holes.push(q);}
  spMesh(spin,[spCut(o,t,"x",0,holes)],M.disc,"weapon",r,"x");
  spHub(S,"x",t/2+0.0012*len,0.3,0.15);}

/* ---- what holds them ---- */
/* a pair of dark plates: round over the axle, straight down at the front, a brace running back into the body; and the axle's painted ends */
function spUprights(g,k,S,x,cyH){const {M,pal,r,mount,lite,bev,len}=S,t=0.005*len,q=0.32*r,yb=Math.min(-q,k.clr-cyH+0.0005*len),yd=Math.min(-q*0.4,k.H-cyH-0.12*r),o=[[q,yb]],m=lite?5:12;
  for(let i=0;i<=m;i++){const a=Math.PI*0.72*i/m;o.push([Math.cos(a)*q,Math.sin(a)*q]);}
  o.push([-0.86*r,yd],[-0.86*r,yb]);
  spMesh(g,[-1,1].map(s=>spCut(o,t,"x",bev).translate(mount[0]+s*x,cyH,mount[1])),pal.frame);
  spMesh(g,[-1,1].map(s=>spRod(0.19*r,t*1.45,lite?6:20,"x").translate(mount[0]+s*x,cyH,mount[1])),M.steel);}
/* the saw's arm: two dark arms from a pivot block on the deck up to the axle, and a guard in the team's accent over the back of the blade */
function spSawArm(g,k,S,t,cyH){const {M,pal,r,mount,lite,bev,len}=S,at=r*0.12,q=0.24*r,o=[],hx=t/2+0.0016*len+at/2,m=lite?3:10,top=k.H+(k.th("top")||0.0015*len),py=top-cyH+0.2*r,pz=-1.02*r;
  /* a bar with round ends from the axle (0, 0) back to the pivot (pz, py) */
  const a0=Math.atan2(py,pz);for(const [cx,cy,qq,s] of [[0,0,q,a0-Math.PI*1.5],[pz,py,q*0.8,a0-Math.PI/2]])for(let i=0;i<=m;i++){const a=s+Math.PI*i/m;o.push([cx+Math.cos(a)*qq,cy+Math.sin(a)*qq]);}
  spMesh(g,[-1,1].map(s=>spCut(o,at,"x",bev).translate(mount[0]+s*hx,cyH,mount[1])).concat([new THREE.BoxGeometry(0.62*r,0.3*r,0.42*r).translate(mount[0],top+0.13*r,mount[1]-pz)]),pal.frame);
  /* the guard: a band from just ahead of the top to level with the axle at the back */
  spMesh(g,[spCut(spBand(1.06*r,1.17*r,Math.PI*0.42,Math.PI*0.98,lite?5:16),2*hx+at,"x",bev).translate(mount[0],cyH,mount[1])],pal.hub);
  spMesh(g,[spRod(0.12*r,2*hx+at*1.4,lite?6:16,"x").translate(mount[0],cyH,mount[1]),
    spRod(0.1*r,0.7*r,lite?6:16,"x").translate(mount[0],cyH+py,mount[1]-pz)],M.steel);}

/* ---- the odd ones: all round the bot, at its middle ---- */
/* the shell: a steel skirt with two bolted teeth, and over it a cone in the team's colour under steel ribs, with the badge on its crown.
   Sized so the box's corners stay inside the wall, and the crown clears a dome under it (0.1.48.1) */
function spShell(g,k,S){const {M,pal,r,n,bev,spin,lite,len}=S,c=k.P(0,0),y0=k.clr*0.6,R=r*1.08,h1=(k.H-y0)*1.05+0.003*len,hh=Math.max(h1+0.35*(k.H-y0),(k.crown||k.H)-y0+0.004*len),rc=0.56*R,yw=h1*0.6;
  const steel=[spTurn([[0,0],[R,0],[R,yw-h1*0.04],[R*0.988,yw],[R*0.96,yw]],n,"y")];
  /* eight ribs lie along the cone, from the crown to the shoulder: rise and run of the slope between them */
  const qa=rc*1.01,qb=R*0.95,fall=(hh*0.985-h1)/(R*0.955-rc),dy=fall*(qb-qa),ym=h1+fall*(R*0.955-(qa+qb)/2);
  for(let i=0;i<8;i++)steel.push(new THREE.BoxGeometry(Math.hypot(qb-qa,dy),0.024*R,0.055*R).rotateZ(-Math.atan2(dy,qb-qa)).translate((qa+qb)/2,ym,0).rotateY((i+0.5)*Math.PI/4));
  if(!lite)for(let i=0;i<16;i++)steel.push(spBolt(Math.cos(i*Math.PI/8+0.2)*R,yw*0.5,Math.sin(i*Math.PI/8+0.2)*R,0.016*R,"y",-(i*Math.PI/8+0.2)));
  spMesh(spin,steel,M.steel,"weapon");
  spMesh(spin,[spTurn([[R*0.975,yw-h1*0.02],[R*0.975,h1*0.93],[R*0.955,h1],[rc,hh*0.985]],n,"y")],pal.main,"weapon");
  spMesh(spin,[spTurn([[rc,hh*0.95],[rc,hh*0.995],[rc*0.97,hh],[0,hh]],n,"y")],pal.accent,"weapon");
  const teeth=[],feet=[];for(const a of [0,Math.PI]){
    teeth.push(spCut([[0.97,-0.2],[1.035,-0.17],[1.09,0.1],[1.075,0.16],[0.97,0.13]].map(q=>[q[0]*R,q[1]*R]),h1*0.8,"y",bev*1.5).translate(0,h1*0.48,0).rotateY(a));
    feet.push(spCut([[0.96,-0.3],[1.02,-0.29],[1.02,0.24],[0.96,0.25]].map(q=>[q[0]*R,q[1]*R]),h1*0.62,"y",bev).translate(0,h1*0.42,0).rotateY(a));}
  spMesh(spin,teeth,M.disc,"weapon",R,"y");spMesh(spin,feet,pal.frame,"weapon");
  if(k.liv){const s=rc*1.6,bd=new THREE.Mesh(new THREE.PlaneGeometry(s,s),badgeMat(k.liv));bd.position.y=hh+0.0008*len;bd.rotation.set(-Math.PI/2,0,Math.PI);bd.userData.role="decal";spin.add(bd);}
  spin.position.set(c[0],y0,c[1]);
  spBlur(g,new THREE.CylinderGeometry(R*1.09,R*1.09,h1*0.8,n,1,true),c[0],y0+h1*0.48,c[1]);}
/* the ring: a flat machined band with three teeth, running on rollers at the ends of arms from the body */
function spRing(g,b,k,S){const {M,pal,r,n,bev,spin,lite,len}=S,c=k.P(0,0),y=k.clr+k.bodyH*0.45,h=Math.max(0.003*len,r*0.07),ri=0.935*r,ro=1.03*r,e=0.018*r,p=[[ri,-h],[ro-e,-h],[ro,-h+e]];
  if(!lite)p.push([ro,-h*0.35],[ro-e,-h*0.2],[ro-e,h*0.2],[ro,h*0.35]);
  p.push([ro,h-e],[ro-e,h],[ri,h],[ri,-h]);
  spMesh(spin,[spTurn(p,lite?24:64,"y")],M.steel,"weapon");
  const T=[],F=[];
  for(let i=0;i<3;i++){const a=i*2*Math.PI/3;
    T.push(spCut([[0.95,-0.17],[1.04,-0.17],[1.115,0.04],[1.12,0.1],[0.95,0.08]].map(q=>[q[0]*r,q[1]*r]),h*2.6,"y",bev).rotateY(a));
    F.push(spCut(spBand(ri+e*0.6,ro-e*1.4,0.42,2*Math.PI/3-0.42,lite?6:10),h*2.12,"y",0).rotateY(a));}   /* a painted band between the teeth, so you can see it turn */
  spMesh(spin,T,M.disc,"weapon",r,"y");spMesh(spin,F,pal.accent,"weapon");
  spin.position.set(c[0],y,c[1]);
  const q=0.075*r,rr=ri-q,arms=[],rol=[],pins=[],legs=b.wheelbase&&b.wheelbase.legs,m=lite?7:18;
  for(const d of [90-26,90+26,270-26,270+26].concat(legs?[]:[0,180])){const a=d*Math.PI/180,s0=Math.min(k.hw/Math.max(1e-6,Math.abs(Math.cos(a))),k.hl/Math.max(1e-6,Math.abs(Math.sin(a)))),l=rr-s0;if(l<q*0.4)continue;
    const put=ge=>ge.rotateY(a).translate(c[0],y,c[1]),wa=0.05*r;
    for(const s of lite?[1]:[-1,1])arms.push(put(spCut([[s0-0.03*r,-wa*1.6],[rr,-wa*0.8],[rr+wa*0.6,0],[rr,wa*0.8],[s0-0.03*r,wa*1.6]],h*0.35,"y",0).translate(0,s*h*0.95,0)));
    rol.push(put(lite?spRod(q,h*1.4,m,"y").translate(rr,0,0):spTurn([[0,-h*0.75],[q,-h*0.75],[q*0.82,-h*0.3],[q*0.82,h*0.3],[q,h*0.75],[0,h*0.75]],m,"y").translate(rr,0,0)));
    if(!lite)pins.push(put(new THREE.CylinderGeometry(q*0.35,q*0.35,h*2.5,6).translate(rr,0,0)));}
  spMesh(g,arms,pal.frame);spMesh(g,rol,pal.hub);if(pins.length)spMesh(g,pins,M.steel);
  spBlur(g,new THREE.CylinderGeometry(1.1*r,1.1*r,h*2.4,n,1,true),c[0],y,c[1]);}
/* the meltybrain's tooth: a claw the height of the bot on its front right corner, held by a dark strap bolted round the corner. The
   whole bot spins (vis/arena.js turns the mesh), so the "spin" is only its blur */
function spMelty(g,b,k,S){const {M,pal,r,n,bev,spin,lite,len}=S,c=k.P(0,0),{hw,hl,clr,H,bodyH}=k,f=k.th("front")+0.0005*len,s=k.th("right")*0.1+0.001*len,t=0.028*r;
  const X=hw+s,Y=hl+f,q=1.04*r/Math.hypot(X-0.16*r,Y+0.14*r),tip=[(X-0.16*r)*q,(Y+0.14*r)*q],y0=clr*0.5,y1=H+0.16*bodyH;
  spMesh(g,[spCut([[X-0.02*r,Y-0.02*r],[X-0.02*r,Y-0.2*r],[X+t*1.5,Y-0.2*r],[X+t*1.5,Y-0.04*r],tip,[X-0.2*r,Y+t*1.5],[X-0.32*r,Y+t*1.5],[X-0.32*r,Y-0.02*r]],y1-y0,"y",bev*1.5).translate(c[0],(y0+y1)/2,c[1])],M.disc,"weapon",r,"y");
  const ya=clr+bodyH*0.45,ht=bodyH*0.5;
  spMesh(g,[spCut([[X-0.5*r,hl],[X-0.5*r,Y+t],[X-0.25*r,Y+t],[X+t,Y-0.12*r],[X+t,Y-0.3*r],[hw-0.001*len,Y-0.3*r],[hw-0.001*len,hl]],ht,"y",0).translate(c[0],ya,c[1])],pal.frame,"weapon");
  if(!lite){const L=[];for(const u of [0.44,0.33])for(const v of [-1,1])L.push(spBolt(c[0]+X-u*r,ya+v*ht*0.28,c[1]-Y-t,0.02*r,"y",Math.PI/2));
    for(const v of [-1,1])L.push(spBolt(c[0]+X+t,ya+v*ht*0.28,c[1]-Y+0.24*r,0.02*r,"y",0));spMesh(g,L,M.steel,"weapon");}
  spin.position.set(c[0],clr+bodyH*0.5,c[1]);
  spBlur(g,new THREE.RingGeometry(r*0.8,r*1.03,n).rotateX(-Math.PI/2),c[0],clr+bodyH*0.5,c[1]);}
/* the thwackbot's tail (0.1.63): a yoke on the back face, a truss boom, and a double-ended hammer that hits either way round. The whole bot
   spins about its centre of mass, as a meltybrain does */
function spThwack(g,b,k,S){const {M,pal,r,n,bev,spin,lite,len}=S,{P,hl,clr,bodyH}=k,w=b.weapon,c=P(w.mountM[0],w.mountM[1]),o=P(0,0),y=clr+bodyH*0.45,y0=-hl-k.th("back"),y1=-hl-(w.boomM||0.1*len),L=y0-y1,bt=Math.max(0.006*len,bodyH*0.2),W=b.widthM;
  const put=ge=>ge.translate(o[0],y,o[1]),w0=0.03*len,w1=0.011*len,wd=f=>w0+(w1-w0)*f,holes=[],m=3;
  for(let i=0;i<m;i++){const f0=0.12+i*0.24,f1=f0+0.2,e=0.0042*len,q=f=>[wd(f)-e,y0-L*f];if(wd(f1)>e*1.6)holes.push([[-q(f0)[0],q(f0)[1]],q(f0),q(f1),[-q(f1)[0],q(f1)[1]]]);}
  spMesh(g,[put(spCut([[-w0,y0],[w0,y0],[w1,y1],[-w1,y1]],bt,"y",bev,holes))],M.alu,"weapon");
  const ya=y0-0.007*len,dk=[new THREE.BoxGeometry(W*0.62,bodyH*0.62,0.007*len).translate(0,0,-y0+0.0035*len)];   /* the yoke's plate, a stay each side and the collar at the head */
  for(const s of [-1,1])dk.push(spCut([[s*W*0.29,ya],[s*(W*0.29-0.012*len),ya],[s*(wd(0.62)-0.001*len),y0-L*0.62],[s*(wd(0.62)+0.001*len),y0-L*0.7]],bt*0.7,"y",0));
  dk.push(new THREE.BoxGeometry(0.02*len,bodyH*0.92,0.02*len).translate(0,0,-(y1+0.004*len)));
  spMesh(g,dk.map(put),pal.frame,"weapon");
  const hd=0.0155*len,hx=0.05*len,hy=w.mountM[1]-r+hd;   /* its outer face is at the sim's reach */
  spMesh(g,[put(spCut([[-hx,hy+hd*0.3],[-hx,hy-hd*0.3],[-hx*0.62,hy-hd],[hx*0.62,hy-hd],[hx,hy-hd*0.3],[hx,hy+hd*0.3],[hx*0.62,hy+hd],[-hx*0.62,hy+hd]],bodyH*0.78,"y",bev*2))],M.disc,"weapon",r,"y");
  if(!lite){const B=[];for(const s of [-1,1])for(const v of [-1,1])B.push(put(spBolt(s*W*0.25,v*bodyH*0.2,-y0+0.007*len,0.0036*len,"y",-Math.PI/2)));spMesh(g,B,M.steel,"weapon");}
  spin.position.set(c[0],y,c[1]);
  spBlur(g,new THREE.RingGeometry(r*0.72,r,n).rotateX(-Math.PI/2),c[0],y,c[1]);}

/* ---- the toolkit. Each maker returns a geometry in the bot's metres; spMesh joins a list of them into one mesh ---- */
/* a profile [[radius, along], ...] turned round an axis: from the bottom of the axis out, up and back in, so it faces outward */
function spTurn(prof,n,axis){const ge=new THREE.LatheGeometry(prof.map(p=>new THREE.Vector2(p[0],p[1])),n);if(axis==="x")ge.rotateZ(-Math.PI/2);return ge;}
/* a plain rod, l long about its middle */
function spRod(q,l,n,axis){const ge=new THREE.CylinderGeometry(q,q,l,n);if(axis==="x")ge.rotateZ(Math.PI/2);return ge;}
/* a plate cut to an outline, t thick about its middle, c its chamfer. Axis "y" lies flat, points [right, forward]; axis "x" stands on
   edge along the bot, points [forward, up] */
function spCut(pts,t,axis,c,holes){const ge=shapeGeo(pts,holes,t,0,0,-t/2,t<c*4?0:c);if(axis==="x")ge.rotateX(Math.PI/2).rotateY(Math.PI/2);return ge;}
/* the outline of a band from radius q0 to q1, over the angles a0 to a1 in m steps */
function spBand(q0,q1,a0,a1,m){const o=[];for(const [q,f] of [[q1,0],[q0,1]])for(let i=0;i<=m;i++){const a=a0+(a1-a0)*Math.abs(f-i/m);o.push([Math.cos(a)*q,Math.sin(a)*q]);}return o;}
/* a hex bolt head at a point, along an axis; with a turn it lies on its side, facing out at that angle round y (0: to the right) */
function spBolt(x,y,z,q,axis,turn){const ge=new THREE.CylinderGeometry(q,q,q*1.1,6);if(axis==="x")ge.rotateZ(Math.PI/2);else if(turn!=null)ge.rotateZ(-Math.PI/2).rotateY(turn);return ge.translate(x,y,z);}
/* the point at radius q, angle a and height h of a weapon on that axis */
function spOn(axis,q,a,h){return axis==="x"?[h,Math.sin(a)*q,Math.cos(a)*q]:[Math.cos(a)*q,h,Math.sin(a)*q];}
/* one mesh from a list of geometries. Normals are smooth over a curve and sharp over an edge of 30 degrees or more. M.disc's turning
   marks are rings round the hub, so what is drawn in it gets flat UVs about its axis (R its radius), a few rings wide, not the 22 of a whole tile */
function spMesh(par,list,mat,part,R,axis){let n=0;
  const A=list.map(q=>{const a=(q.index?q.toNonIndexed():q).attributes.position.array;n+=a.length;return a;}),pos=new Float32Array(n),nor=new Float32Array(n);let o=0;
  for(const a of A){pos.set(a,o);spNormals(a,nor,o);o+=a.length;}
  const ge=new THREE.BufferGeometry();ge.setAttribute("position",new THREE.BufferAttribute(pos,3));ge.setAttribute("normal",new THREE.BufferAttribute(nor,3));
  if(R&&V.tier!=="lite"){const uv=new Float32Array(n/3*2),i0=axis==="x"?2:0,i1=axis==="x"?1:2;for(let i=0;i<n/3;i++){uv[i*2]=0.5+0.09*pos[i*3+i0]/R;uv[i*2+1]=0.5+0.09*pos[i*3+i1]/R;}ge.setAttribute("uv",new THREE.BufferAttribute(uv,2));}
  const m=new THREE.Mesh(ge,mat);if(part)m.userData.part=part;par.add(m);}
function spNormals(a,out,o){const nf=a.length/9,F=new Float32Array(nf*4),at=new Map(),keys=new Array(nf*3);let big=0;for(const v of a)big=Math.max(big,Math.abs(v));const s=1e5/(big||1);
  for(let f=0;f<nf;f++){const i=f*9,ux=a[i+3]-a[i],uy=a[i+4]-a[i+1],uz=a[i+5]-a[i+2],vx=a[i+6]-a[i],vy=a[i+7]-a[i+1],vz=a[i+8]-a[i+2],x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,l=Math.hypot(x,y,z);
    F.set([x,y,z,l],f*4);if(!(l>0))continue;
    for(let c=0;c<3;c++){const j=i+c*3,key=Math.round(a[j]*s)+","+Math.round(a[j+1]*s)+","+Math.round(a[j+2]*s);keys[f*3+c]=key;const q=at.get(key);if(q)q.push(f);else at.set(key,[f]);}}
  for(let f=0;f<nf;f++){const l=F[f*4+3];if(!(l>0))continue;
    for(let c=0;c<3;c++){let x=0,y=0,z=0;for(const h of at.get(keys[f*3+c])){const k=h*4;if(F[k]*F[f*4]+F[k+1]*F[f*4+1]+F[k+2]*F[f*4+2]>0.866*F[k+3]*l){x+=F[k];y+=F[k+1];z+=F[k+2];}}
      const d=Math.hypot(x,y,z)||1,j=o+f*9+c*3;out[j]=x/d;out[j+1]=y/d;out[j+2]=z/d;}}}
/* the blur at speed: the path the teeth sweep, see-through (vis/arena.js sets its opacity each frame) */
function spBlur(g,ge,x,y,z){const m=new THREE.Mesh(ge,V.mats.blur.clone());m.userData.role="blur";m.userData.own=true;m.position.set(x,y,z);g.add(m);}   // its own material copy: freed with the cached source
/* Full and Ultra: a Blender piece (models/bot-weapons.glb, tools/blender-bot-weapons.py; loaded by botWeapons in vis/props.js) for the
   weapons of vis/bot-arms.js, modelled in its own unit box and stretched to the coded box it replaces, so the sim's sizes still rule */
function wpPiece(par,W,name,mat,part,x,y,z,sx,sy,sz){return shellAdd(par,W,name,mat,part,x,y,z,sx,sy,sz);}
