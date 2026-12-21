/* ---- vis/bot-attach.js: the swappable fronts and the back slot (buildAttach, called by buildBot, vis/bot.js).
   Models: models/bot-attach.glb. ---- */
/* ---- the swappable front and the back slot (0.1.32, b.front and b.back). Each piece is drawn in its own box, ahead of
   the front edge or behind the back one, with the part key "front" or "back" so damage greys it. Full and Ultra use the
   Blender pieces (models/bot-attach.glb, tools/blender-bot-attach.py) stretched to the same box; Lite draws them in code:
     wedgelets  two small ramps at the front corners           forks      four tines low on the floor
     plow       a ramp the whole width, taller                 spike      a cone pointing forwards
     rearwedge  a ramp the whole width, facing back            rearspike  two cones pointing back
     kicker     a plate hinged at the top of the back, sloping down behind; arena.js swings it up when it fires ---- */
let ATT_WEDGE=null;   // a unit ramp (tip low at -z, tall at +z), shared by every bot and never disposed
function attWedge(){if(!ATT_WEDGE){const s=new THREE.Shape();s.moveTo(-0.5,-0.5);s.lineTo(0.5,-0.5);s.lineTo(0.5,0.5);s.closePath();
  const e=new THREE.ExtrudeGeometry(s,{depth:1,bevelEnabled:false});e.rotateY(-Math.PI/2);e.translate(0.5,0,0);ATT_WEDGE=e;}return ATT_WEDGE;}
function buildAttach(g,b,k){const M=V.mats,{Wd,L,hw,clr,bh,boxTop,len,front,back,lite}=k,fr=b.front||{id:"none"},bk=b.back||{id:"none"};
  if(fr.id==="none"&&bk.id==="none")return;
  const A=lite?null:botAttach();
  /* one piece: the Blender one in its box when loaded, else the coded mesh (geo a unit-box geometry), scaled to the box */
  const piece=(par,name,geo,mat,part,x,y,z,sx,sy,sz,flipZ)=>{if(A&&shellAdd(par,A,name,mat,part,x,y,z,sx,sy,sz))return;
    const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);if(flipZ)m.rotation.y=Math.PI;m.userData.part=part;if(geo===ATT_WEDGE)m.userData.keep=1;par.add(m);};
  const cone=back=>{const c=new THREE.ConeGeometry(0.5,1,lite?10:20);c.rotateX(back?Math.PI/2:-Math.PI/2);return c;};
  const fz=front[1],bz=back[1],W=attWedge();
  /* 0.1.48.1, a front makes room for the weapon: where a spinner's disc, a drum or a crusher's jaw comes out of the front, the
     attachment parts round it (kh: half the width the weapon needs, about its mount) and is drawn in single pieces
     (at_wedgelet, at_tine, a plow or a spike per side) in the room left either side. spans: null when nothing is in the way */
  const wpn=b.weapon,wR=wpn.radiusM||0,mx=wpn.mountM?wpn.mountM[0]:0,my=wpn.mountM?wpn.mountM[1]:L/2;let kh=0;
  if(wpn.id==="hsp"||wpn.id==="under"){const dd=L/2-my;kh=wR>dd?Math.sqrt(wR*wR-dd*dd):0;}
  else if(wpn.id==="drum"||wpn.id==="beater")kh=Math.min(Wd*0.7,Math.max(wR*2,Wd*0.5))/2+0.008*len;
  else if(wpn.id==="drisk")kh=wR*0.45+0.008*len;
  else if(wpn.id==="vsp")kh=Math.max(0.005*len,wR*0.14)/2+0.008*len;
  else if(wpn.type==="crusher")kh=Wd*0.2;
  else if(wpn.type==="spear"||wpn.type==="flame")kh=0.012*len;   // 0.1.64: the spear's point comes out of the middle (0.1.66: a flamethrower's nozzle)
  const spans=kh&&fr.id!=="none"?[[-hw,Math.min(hw,mx-kh-0.006*len)],[Math.max(-hw,mx+kh+0.006*len),hw]].filter(q=>q[1]-q[0]>Wd*0.07):null;
  if(fr.id==="wedgelets"){const d=L*0.12,h=clr+bh*0.45,w=Wd*0.3;
    if(spans)for(const q of spans){const ww=Math.min(w,q[1]-q[0]),xc=q[0]<=-hw+1e-6?-hw+ww/2:hw-ww/2;piece(g,"at_wedgelet",W,M.steel,"front",front[0]+xc,h/2,fz-d/2,ww,h,d);}
    else if(!(A&&shellAdd(g,A,"at_wedgelets",M.steel,"front",front[0],h/2,fz-d/2,Wd,h,d)))
      for(const s of [-1,1])piece(g,"",W,M.steel,"front",front[0]+s*(hw-w/2),h/2,fz-d/2,w,h,d);}
  else if(fr.id==="forks"){const d=L*0.18,h=clr+bh*0.35,tw=A?Wd*0.13:Wd*0.08;
    if(spans)for(const q of spans){const a=Math.max(q[0],-Wd*0.45),e=Math.min(q[1],Wd*0.45),n=e-a>=Wd*0.2?2:1;if(e-a<tw*0.6)continue;
      for(let i=0;i<n;i++)piece(g,"at_tine",W,M.steel,"front",front[0]+a+(e-a)*(i+0.5)/n,h/2,fz-d/2,Math.min(tw,(e-a)/n),h,d);}
    else if(!(A&&shellAdd(g,A,"at_forks",M.steel,"front",front[0],h/2,fz-d/2,Wd*0.9,h,d)))
      for(const x of [-0.375,-0.125,0.125,0.375])piece(g,"",W,M.steel,"front",front[0]+x*Wd*0.9,h/2,fz-d/2,Wd*0.08,h,d);}
  else if(fr.id==="plow"){const d=L*0.13,h=clr+bh*0.7;
    if(spans)for(const q of spans){const a=q[0]<=-hw+1e-6?-Wd*0.52:q[0],e=q[1]>=hw-1e-6?Wd*0.52:q[1];piece(g,"at_plow",W,M.steel,"front",front[0]+(a+e)/2,h/2,fz-d/2,e-a,h,d);}
    else piece(g,"at_plow",W,M.steel,"front",front[0],h/2,fz-d/2,Wd*1.04,h,d);}
  else if(fr.id==="spike"){const d=L*0.2,s=Math.min(Wd*0.22,bh*0.5);
    if(spans)for(const q of spans){const s2=Math.min(s,(q[1]-q[0])*0.85),d2=d*(0.6+0.4*s2/s);piece(g,"at_spike",cone(false),M.steel,"front",front[0]+(q[0]+q[1])/2,clr+bh*0.5,fz-d2/2,s2,s2,d2);}
    else piece(g,"at_spike",cone(false),M.steel,"front",front[0],clr+bh*0.5,fz-d/2,s,s,d);}
  else if(fr.id==="nozzle"){const s=Math.min(Wd*0.12,bh*0.45),d=L*0.07,y=clr+bh*0.55,x=front[0]+(spans?(spans[spans.length-1][0]+spans[spans.length-1][1])/2:0);   // 0.1.66: a little burner, beside a weapon in the middle
    const nb=new THREE.Mesh(new THREE.BoxGeometry(s,s,d),M.steel);nb.position.set(x,y,fz-d/2);nb.userData.part="front";g.add(nb);
    const ng=new THREE.CylinderGeometry(s*0.18,s*0.28,d*0.8,lite?8:12);ng.rotateX(Math.PI/2);const nm=new THREE.Mesh(ng,M.steel);nm.position.set(x,y,fz-d-d*0.4);nm.userData.part="front";g.add(nm);
    flameJet(g,x,y,fz-d*1.8,(b.flame&&b.flame.reachM)||0.04,Wd*0.4,lite);}
  if(bk.id==="rearwedge"){const d=L*0.12,h=clr+bh*0.6;piece(g,"at_rearwedge",W,M.steel,"back",back[0],h/2,bz+d/2,Wd,h,d,true);}
  else if(bk.id==="rearspike"){const d=L*0.15,s=Math.min(Wd*0.18,bh*0.4);
    if(!(A&&shellAdd(g,A,"at_rearspike",M.steel,"back",back[0],clr+bh*0.5,bz+d/2,Wd*0.6,s,d))){const c=cone(true);
      for(const x of [-0.3,0.3])piece(g,"",c,M.steel,"back",back[0]+x*Wd*0.6,clr+bh*0.5,bz+d/2,s,s,d);}}
  else if(bk.id==="kicker"){   /* hinged at the top back edge; the plate runs back and down to the floor (rotation.x > 0 lowers its tip) */
    const reach=Math.max(0.01*len,(bk.kick&&bk.kick.reachM)||0.04),hy=boxTop,pl=Math.hypot(hy,reach+0.004*len),t=0.004*len,kp=new THREE.Group();kp.userData.role="kick";
    piece(kp,"at_kick",new THREE.BoxGeometry(1,1,1),M.alu,"back",0,0,pl/2,Wd*0.9,t*2,pl);
    kp.position.set(back[0],hy,bz);kp.userData.rest=Math.atan2(hy,reach+0.004*len);kp.rotation.x=kp.userData.rest;g.add(kp);}}
