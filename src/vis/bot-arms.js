/* ---- vis/bot-arms.js: the weapons that lift, strike, squeeze, stab and burn. buildWeapon (called by buildBot, vis/bot.js) hands
   the spinning ones to buildSpinner (vis/bot-spin.js) and draws the rest: the wedge's ramp, the lifter, the flippers, the
   hammer, the crusher, the grabber and the clamp (grabJaw), the piston spear and the flamethrower (flameJet).
   vis/arena.js moves the groups by their userData.role (forks, flip, arm, jaw, spear, flame): keep the roles, and each
   group's origin at its hinge. Models: models/bot-weapons.glb, models/bot-attach.glb (the jaw), models/bot-arms.glb
   through botArms() (vis/props.js). ---- */
function buildWeapon(g,b,k){const M=V.mats,w=b.weapon,T=w.type,id=w.id,{P,add,hw,hl,H,clr,bodyH,len,seg,front,bh,lift}=k;
  if(T==="spinner"||T==="saw"){buildSpinner(g,b,k);return;}
  const r=Math.max(0.01*len,w.radiusM||0.04),mat=M.disc;
  const mount=w.mountM?P(w.mountM[0],id==="drisk"?Math.max(w.mountM[1],hl-r*0.65):w.mountM[1]):front;   // the drisk sits forward (as its bay, sim/build.js bayOf)
  /* Full and Ultra: a Blender piece (models/bot-weapons.glb, wpPiece) where one is loaded, else null and the coded box */
  const Wp=V.tier!=="lite"?botWeapons():null,pc=(par,name,m,x,y,z,sx,sy,sz,part)=>Wp?wpPiece(par,Wp,name,m,part,x,y,z,sx,sy,sz):null;
  if(T==="wedge"||T==="lifter"||T==="flipper"||T==="grabber"){
    /* a ramp from the front edge to the floor ahead of the bot */
    const reach=Math.max(0.01*len,(w.reachM||0.04)),top=clr+bh*0.95,run=reach+0.004*len,slope=Math.atan2(top,run),rl=Math.hypot(top,run),rm=T==="wedge"?M.steel:M.alu;
    const ramp=pc(g,"wp_ramp",rm,front[0],top/2,front[1]-run/2,b.widthM,0.003*len,rl,"weapon")||new THREE.Mesh(new THREE.BoxGeometry(b.widthM,0.003*len,rl),rm);
    ramp.position.set(front[0],top/2,front[1]-run/2);ramp.rotation.x=-slope;ramp.userData.part=ramp.isMesh?"weapon":undefined;
    if(T==="wedge"){g.add(ramp);return;}
    if(T==="lifter"||T==="grabber"){const f=new THREE.Group();f.userData.role="forks";
      for(const s of [-1,1]){const fl=reach+bodyH;if(!pc(f,"wp_fork",M.steel,s*b.widthM*0.25,0,-fl/2,0.006*len,0.004*len,fl,"weapon")){
        const fk=new THREE.Mesh(new THREE.BoxGeometry(0.006*len,0.004*len,fl),M.steel);fk.position.set(s*b.widthM*0.25,0,-fl/2);fk.userData.part="weapon";f.add(fk);}}
      f.position.set(front[0],clr+0.002*len,front[1]+bodyH*0.3);f.userData.len=reach+bodyH;g.add(f);
      ramp.scale.z*=0.4;ramp.position.set(front[0],top*0.8,front[1]-run*0.2);g.add(ramp);
      if(T==="grabber")grabJaw(g,b,k,pc,reach,!!w.clamp);
      return;}
    /* flipper: the ramp is the plate, hinged at the top front, swinging up when it fires */
    const f=new THREE.Group();f.userData.role="flip";const pl=b.lengthM*0.55;
    if(!pc(f,"wp_flip",M.alu,0,0,0,b.widthM*0.9,pl,pl,"weapon")){const plate=new THREE.Mesh(new THREE.BoxGeometry(b.widthM*0.9,0.003*len,pl),M.alu);
      plate.position.set(0,0,-pl/2);plate.userData.part="weapon";f.add(plate);}   // hinged at the back, the tip at the front edge
    f.position.set(front[0],H+lift+0.003*len,front[1]+b.lengthM*0.55);g.add(f);g.add(ramp);return;}
  if(T==="hammer"||T==="crusher"){const arm=new THREE.Group();arm.userData.role="arm";
    const al=T==="hammer"?b.lengthM*0.7:b.lengthM*0.45;
    if(!pc(arm,"wp_beam",M.alu,0,0,0,0.008*len,0.008*len,al,"weapon")){const beam=new THREE.Mesh(new THREE.BoxGeometry(0.008*len,0.008*len,al),M.alu);beam.position.set(0,0,-al/2);beam.userData.part="weapon";arm.add(beam);}
    const hd=T==="hammer"?[0.03*len,0.02*len,0.016*len]:[0.012*len,0.025*len,0.03*len],hy=T==="hammer"?-0.008*len:-0.012*len;
    if(!pc(arm,T==="hammer"?"wp_hammer_head":"wp_beak",M.steel,0,hy,-al,hd[0],hd[1],hd[2],"weapon")){
      const head=new THREE.Mesh(new THREE.BoxGeometry(hd[0],hd[1],hd[2]),M.steel);head.position.set(0,hy,-al);head.userData.part="weapon";arm.add(head);}
    arm.position.set(0,H+lift+0.012*len,T==="hammer"?hl*0.3:front[1]+al*0.6);g.add(arm);
    if(T==="crusher"&&!pc(g,"wp_jaw",M.steel,front[0],clr+0.003*len,front[1]-0.012*len,b.widthM*0.4,0.004*len,0.03*len)){
      const jaw=new THREE.Mesh(new THREE.BoxGeometry(b.widthM*0.4,0.004*len,0.03*len),M.steel);jaw.position.set(front[0],clr+0.003*len,front[1]-0.012*len);g.add(jaw);}
    return;}
  /* 0.1.64, the piston spear: the gas ram in a housing along the deck, and the rod with its point out of the middle of the
     front at half height. The rod and the point are one group (role "spear") that arena.js shoots forward the stroke when
     a shot goes. Coded on every tier (Lite has fewer sides) */
  if(T==="spear"){const rr=0.005*len,tl=0.024*len,y=clr+bodyH*0.5,rl=0.05*len,sides=Math.max(8,seg>>1);
    const hs=new THREE.CylinderGeometry(0.011*len,0.011*len,b.lengthM*0.5,sides);hs.rotateX(Math.PI/2);
    add(hs,M.alu,mount[0],H+lift+0.011*len,front[1]+b.lengthM*0.3);
    const sp=new THREE.Group();sp.userData.role="spear";sp.userData.stroke=w.strokeM||0.04;
    const rg=new THREE.CylinderGeometry(rr,rr,rl,sides);rg.rotateX(Math.PI/2);const rod=new THREE.Mesh(rg,M.steel);rod.position.z=rl/2-0.002*len;rod.userData.part="weapon";sp.add(rod);
    const cg=new THREE.ConeGeometry(rr*1.9,tl,sides);cg.rotateX(-Math.PI/2);const tip=new THREE.Mesh(cg,M.steel);tip.position.z=-0.002*len-tl/2;tip.userData.part="weapon";sp.add(tip);
    const fa=b.armourMapJ&&b.armourMapJ.front,ft=fa&&fa.id!=="none"?Math.max(0.002*len,(fa.thickMm||0)/1000):0,z0=front[1]-ft;   // clear of the front plate
    sp.position.set(mount[0],y,z0);sp.userData.z0=z0;g.add(sp);return;}
  /* 0.1.66, the flamethrower: a gas tank along the deck and a nozzle out of the middle of the front at half height, with
     its flame (flameJet, hidden until arena.js lights it). Coded on every tier (Lite has fewer sides) */
  if(T==="flame"){const sides=Math.max(8,seg>>1),tr=0.012*len,tl=b.lengthM*0.4,pr=0.004*len,pl=0.03*len,y=clr+bodyH*0.55;
    const tg=new THREE.CylinderGeometry(tr,tr,tl,sides);tg.rotateX(Math.PI/2);add(tg,M.alu,mount[0],H+lift+tr,front[1]+b.lengthM*0.32,"weapon");
    const ng=new THREE.CylinderGeometry(pr*0.8,pr,pl,sides);ng.rotateX(Math.PI/2);add(ng,M.steel,mount[0],y,front[1]-pl/2+0.004*len,"weapon");
    flameJet(g,mount[0],y,front[1]-pl+0.004*len,(b.flame&&b.flame.reachM)||0.05,b.widthM*0.6,V.tier==="lite");return;}
  /* a pusher: a plain plate on the front */
  if(!k.th("front"))add(new THREE.BoxGeometry(b.widthM,bodyH*0.7,0.003*len),M.hdpe,front[0],clr+bodyH*0.4,front[1]-0.0015*len);}

/* ---- the grabber's top jaw (0.1.32): hinged over the front of the deck, its toothed tip reaching down past the forks.
   arena.js swings it: open while it hunts, shut on a bot it holds (o.wp.grab). A clamp and lift's (cl, 0.1.65) is wider and
   longer, with a tower either side of its hinge, and arena.js raises it and the forks with the bot they hold. Full and Ultra: gr_jaw from
   models/bot-attach.glb; Lite: two side arms and a tip bar in code ---- */
function grabJaw(g,b,k,pc,reach,cl){const M=V.mats,{hl,H,clr,bodyH,len,front,lift}=k,A=V.tier!=="lite"?botAttach():null;
  const j=new THREE.Group();j.userData.role="jaw";const jw=b.widthM*(cl?0.8:0.7),jh=Math.max(0.01*len,H+lift-clr)*(cl?1.1:0.95),jl=reach+bodyH*(cl?1.2:0.9);j.userData.len=jl;
  if(!(A&&shellAdd(j,A,"gr_jaw",M.alu,"weapon",0,-jh*0.4,-jl*0.4,jw,jh,jl))){const t=0.004*len;
    for(const s of [-1,1]){const a=new THREE.Mesh(new THREE.BoxGeometry(t,t,jl),M.alu);a.position.set(s*jw*0.4,0,-jl/2);a.userData.part="weapon";j.add(a);}
    const tip=new THREE.Mesh(new THREE.BoxGeometry(jw,jh*0.7,t*1.2),M.steel);tip.position.set(0,-jh*0.35,-jl);tip.userData.part="weapon";j.add(tip);}
  j.position.set(front[0],H+lift+0.003*len,front[1]+bodyH*0.3);j.rotation.x=0.35;g.add(j);
  /* 0.1.65, the clamp and lift: the arm's motor tower, two steel cheeks either side of the hinge, on every tier */
  if(cl)for(const s of [-1,1]){const c=new THREE.Mesh(new THREE.BoxGeometry(0.005*len,0.02*len,0.02*len),M.steel);
    c.position.set(front[0]+s*jw*0.45,H+lift+0.008*len,front[1]+bodyH*0.3+0.004*len);c.userData.part="weapon";g.add(c);}}

/* 0.1.66: a flame out of a nozzle at (x, y, z), reaching forward (-z) reach and w wide at its end: see-through cones (Full and
   Ultra two, added together, the inner one yellow; Lite one plain cone and fewer sides), hidden until arena.js lights it (role "flame") */
function flameJet(g,x,y,z,reach,w,lite){const C=c=>new THREE.Color(c).convertSRGBToLinear(),fj=new THREE.Group();fj.userData.role="flame";
  const mk=(col,op)=>{const m=new THREE.MeshBasicMaterial({color:C(col),transparent:true,opacity:lite?0.6:op,depthWrite:false,fog:false});if(!lite)m.blending=THREE.AdditiveBlending;return m;};
  for(const [col,op,s] of lite?[[0xff7a1a,0.6,1]]:[[0xff7a1a,0.55,1],[0xffd66b,0.7,0.55]]){const geo=new THREE.ConeGeometry(w/2*s,reach*(0.6+0.4*s),lite?6:10,1,true);
    geo.rotateX(Math.PI/2);geo.translate(0,0,-reach*(0.6+0.4*s)/2);const c=new THREE.Mesh(geo,mk(col,op));c.userData.own=true;fj.add(c);}   // the cone's point at the nozzle, opening forward
  fj.position.set(x,y,z);fj.visible=false;g.add(fj);return fj;}
