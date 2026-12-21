/* ---- vis/bot-attach.js: the swappable fronts and the back slot (buildAttach, called by buildBot, vis/bot.js). In code on every
   tier, from the same cut plates, bent sheet and turned parts as the weapons (akKit and the rest, vis/bot-arms.js). ---- */
/* ---- the swappable front and the back slot (0.1.32, b.front and b.back). Each piece fills its own box, ahead of the front edge
   or behind the back one, with the part key "front" or "back" so damage greys it. The metal that hits is bright, its brackets dark:
     wedgelets  two small bent ramps at the front corners      forks      four pointed tines on a pivot bar, low on the floor
     plow       a curved blade the whole width, taller         spike      a turned spike on a braced plate
     nozzle     a small burner on a bracket                    rearwedge  a ramp the whole width, facing back
     rearspike  two short spikes pointing back                 kicker     a plate hinged at the top of the back, sloping down
                                                                          behind; arena.js swings it up when it fires ---- */
/* one ramp: a bent sheet w wide, d deep and h tall with its lip on the floor at z - d, on dark ribs, a pivot tube along its top */
function attRamp(kit,x,w,h,z,d,u,lite){const M=V.mats,F=M.frame,t=0.0032*u,rt=0.0045*u;
  kit.put(akSheet([[-d,0.0005*u],[-d*0.48,h*0.42],[-0.004*u,h]],w,t),M.steel,x,0,z);
  const n=w>0.1*u?4:2;for(let i=0;i<n;i++){if(lite&&i&&i<n-1)continue;kit.put(akCut([[-d*0.74,0.001*u],[0.001*u,0.001*u],[0.001*u,h*0.9],[-d*0.42,h*0.4]],rt),F,x+(i/(n-1)-0.5)*(w-rt),0,z);}
  kit.put(akRod(0.0042*u,w,lite?5:12,"x"),F,x,h-0.001*u,z-0.004*u);
  if(!lite){const m=Math.max(2,Math.round(w/(0.028*u))),a=Math.atan2(h*0.58,d*0.48);for(let i=0;i<m;i++)kit.put(akTurn([[0.003*u,0],[0.003*u,0.0022*u]],6,"y"),M.steel,x+((i+0.5)/m-0.5)*w,h*0.76,z-d*0.2,-a);}}
/* one spike pointing forwards, l long from z, s across its base: a dark plate and collar, a steel point */
function attSpike(kit,x,y,z,s,l,u,lite){const M=V.mats,F=M.frame,c=lite?0:0.0008*u;
  kit.put(plateGeo(s*1.5,s*1.35,0.0065*u,c),F,x,y,z-0.003*u);
  kit.put(akTurn([[s*0.56,0.004*u],[s*0.5,l*0.2],[s*0.42,l*0.24]],lite?6:18,"-z"),F,x,y,z);
  kit.put(akTurn([[s*0.36,l*0.2],[s*0.36,l*0.34],[s*0.31,l*0.38],[s*0.17,l*0.72],[s*0.02,l]],lite?6:18,"-z"),M.steel,x,y,z);
  if(!lite)akBolts(kit,M.steel,[-1,1].flatMap(a=>[-1,1].map(b=>[x+a*s*0.62,y+b*s*0.54,z-0.006*u])),0.0024*u,"-z");}
function buildAttach(g,b,k){const M=V.mats,{pal,Wd,L,hw,clr,bh,boxTop,len,front,back,lite}=k,u=len,fr=b.front||{id:"none"},bk=b.back||{id:"none"};
  if(fr.id==="none"&&bk.id==="none")return;
  const cx=front[0],fz=front[1],bz=back[1],ch=lite?0:0.0008*u,F=pal.frame,kf=akKit(g,"front");
  /* 0.1.48.1, a front makes room for the weapon: where a spinner's disc, a drum or a crusher's jaw comes out of the front, the
     attachment parts round it (kh: half the width the weapon needs, about its mount) and is drawn in single pieces in the room
     left either side. spans: null when nothing is in the way */
  const wpn=b.weapon,wR=wpn.radiusM||0,mx=wpn.mountM?wpn.mountM[0]:0,my=wpn.mountM?wpn.mountM[1]:L/2;let kh=0;
  if(wpn.id==="hsp"||wpn.id==="under"){const dd=L/2-my;kh=wR>dd?Math.sqrt(wR*wR-dd*dd):0;}
  else if(wpn.id==="drum"||wpn.id==="beater")kh=Math.min(Wd*0.7,Math.max(wR*2,Wd*0.5))/2+0.008*len;
  else if(wpn.id==="drisk")kh=wR*0.45+0.008*len;
  else if(wpn.id==="vsp")kh=Math.max(0.005*len,wR*0.14)/2+0.008*len;
  else if(wpn.type==="crusher")kh=Wd*0.2;
  else if(wpn.type==="spear"||wpn.type==="flame")kh=0.012*len;   // 0.1.64: the spear's point comes out of the middle (0.1.66: a flamethrower's nozzle)
  const spans=kh&&fr.id!=="none"?[[-hw,Math.min(hw,mx-kh-0.006*len)],[Math.max(-hw,mx+kh+0.006*len),hw]].filter(q=>q[1]-q[0]>Wd*0.07):null,all=spans||[[-hw,hw]];
  if(fr.id==="wedgelets"){const d=L*0.12,h=clr+bh*0.45;
    for(const q of spans||[[-hw,0],[0,hw]]){const w=Math.min(Wd*0.3,q[1]-q[0]),xc=q[0]<=-hw+1e-6?-hw+w/2:hw-w/2;attRamp(kf,cx+xc,w,h,fz,d,u,lite);
      kf.put(plateGeo(w*0.6,bh*0.3,0.006*u,ch),F,cx+xc,h+bh*0.1,fz-0.002*u);}}
  else if(fr.id==="forks"){const d=L*0.18,h=clr+bh*0.35,tw=Math.min(0.0115*u,Wd*0.07);
    /* a tine: deep at the pivot, a long flat point to the floor */
    const tine=[[-d,0.0006*u],[-d*0.62,h*0.42],[-d*0.3,h*0.95],[-0.006*u,h*1.18],[-0.001*u,h*1.1],[-0.001*u,h*0.4],[-d*0.3,h*0.3],[-d*0.6,0.0006*u]];
    for(const q of all){const a=Math.max(q[0],-Wd*0.45),e=Math.min(q[1],Wd*0.45),w=e-a,n=spans?(w>=Wd*0.2?2:1):4;if(w<tw)continue;
      for(let i=0;i<n;i++){const x=cx+a+w*(i+0.5)/n;kf.put(akCut(tine,tw,ch),M.steel,x,0,fz);
        for(const s of lite?[]:[-1,1])kf.put(akCut([[0.001*u,h*0.35],[-0.011*u,h*0.5],[-0.013*u,h*0.95],[-0.007*u,h*1.3],[0.001*u,h*1.3]],0.0035*u,ch),F,x+s*(tw/2+0.0024*u),0,fz);}
      kf.put(akRod(0.004*u,w*0.98,lite?5:12,"x"),M.steel,cx+(a+e)/2,h*0.85,fz-0.0068*u);
      kf.put(plateGeo(w,bh*0.42,0.005*u,ch),F,cx+(a+e)/2,h*0.95,fz-0.002*u);
      akBolts(kf,M.steel,Array.from({length:n+1},(_,i)=>[cx+a+w*(0.03+0.94*i/n),h*1.15,fz-0.0045*u]),0.0026*u,"-z",lite);}}
  else if(fr.id==="plow"){const d=L*0.13,h=clr+bh*0.7,face=akBow([-d,0.0005*u],[-d*0.3,h*0.12],[-d*0.2,h],lite?4:9);
    for(const q of all){const a=q[0]<=-hw+1e-6?-Wd*0.52:q[0],e=q[1]>=hw-1e-6?Wd*0.52:q[1],w=e-a,x=cx+(a+e)/2;
      /* the blade: a sheet rolled up to a tube along its top, end cheeks, and dark struts back to the bot */
      kf.put(akSheet(face,w,0.0035*u),M.steel,x,0,fz);kf.put(akRod(0.0046*u,w,lite?5:12,"x"),F,x,h+0.0005*u,fz-d*0.2+0.002*u);
      const cheek=face.map(p=>[p[0]-0.0008*u,p[1]]).concat([[-d*0.1,h],[0,h*0.55],[0,0.001*u]]);for(const s of [-1,1])kf.put(akCut(cheek,0.004*u),F,x+s*(w/2-0.0022*u),0,fz);
      const n=Math.max(1,Math.round(w/(0.05*u)));if(!lite)for(let i=0;i<n;i++)kf.put(akCut([[-d*0.32,h*0.5],[-d*0.17,h*0.94],[0.001*u,h*0.94],[0.001*u,h*0.3]],0.006*u,ch),F,x+((i+0.5)/n-0.5)*w,0,fz);
      akBolts(kf,M.steel,Array.from({length:n*2},(_,i)=>[x+((i+0.5)/(n*2)-0.5)*w,h*0.13,fz-d*0.66]),0.0028*u,"y",lite);}}
  else if(fr.id==="spike"){const d=L*0.2,s=Math.min(Wd*0.22,bh*0.5);
    for(const q of spans||[[0,0]]){const s2=spans?Math.min(s,(q[1]-q[0])*0.62):s,d2=d*(0.6+0.4*s2/s);attSpike(kf,cx+(q[0]+q[1])/2,clr+bh*0.5,fz,s2,d2,u,lite);}}
  else if(fr.id==="nozzle"){const s=Math.min(Wd*0.12,bh*0.45),d=L*0.07,y=clr+bh*0.55,x=cx+(spans?(spans[spans.length-1][0]+spans[spans.length-1][1])/2:0);   // 0.1.66: a little burner, beside a weapon in the middle
    kf.put(plateGeo(s*1.35,s*1.35,0.007*u,ch),F,x,y,fz-0.003*u);akBurner(kf,pal,M.steel,x,y,fz-0.004*u,s*0.42,d*1.8-0.004*u,lite);
    /* its own small bottle, strapped across the bracket */
    kf.put(akTurn([[s*0.12,-s*0.75],[s*0.27,-s*0.6],[s*0.27,s*0.6],[s*0.12,s*0.75]],lite?5:12,"x"),pal.accent,x,y+s*0.72,fz-0.0035*u-s*0.24);
    akBolts(kf,M.steel,[-1,1].map(a=>[x+a*s*0.5,y-s*0.5,fz-0.0065*u]),0.0022*u,"-z",lite);
    flameJet(g,x,y,fz-d*1.8,(b.flame&&b.flame.reachM)||0.04,Wd*0.4,lite);}
  kf.done();
  if(bk.id==="none")return;
  if(bk.id==="kicker"){   /* hinged at the top back edge; the plate runs back and down to the floor (rotation.x > 0 lowers its tip) */
    const reach=Math.max(0.01*len,(bk.kick&&bk.kick.reachM)||0.04),hy=boxTop,pl=Math.hypot(hy,reach+0.004*len),kp=new THREE.Group();kp.userData.role="kick";
    const kk=akKit(kp,"back"),t=0.0035*u,w=Wd*0.9;
    kk.put(akFlat([[-w*0.36,0.001*u],[w*0.36,0.001*u],[w/2,pl*0.45],[w/2,pl],[-w/2,pl],[-w/2,pl*0.45]],t,lite?0:0.0007*u,lite?null:[[-w*0.36,pl*0.62,0.0065*u],[0,pl*0.62,0.0065*u],[w*0.36,pl*0.62,0.0065*u]]),M.steel);
    for(const s of [-1,1])kk.put(akCut([[-0.003*u,0],[0.002*u,0.007*u],[pl*0.72,0.0065*u],[pl*0.92,0]],0.005*u,ch),F,s*w*0.19,t*0.4,0);
    kk.put(akRod(0.0045*u,w*0.8,lite?5:12,"x"),M.steel);kk.done();
    const ks=akKit(g,"chassis");for(const s of [-1,1])ks.put(akCut([[-0.013*u,-0.004*u],[0.004*u,-0.010*u],[0.007*u,0.001*u],[0.003*u,0.007*u],[-0.005*u,0.006*u],[-0.013*u,0.001*u]],0.01*u,ch),F,back[0]+s*w*0.36,hy,bz);
    ks.done();kp.position.set(back[0],hy,bz);kp.userData.rest=Math.atan2(hy,reach+0.004*len);kp.rotation.x=kp.userData.rest;g.add(kp);return;}
  /* the rest are a front's pieces turned round */
  const R=new THREE.Group();R.position.set(back[0],0,bz);R.rotation.y=Math.PI;g.add(R);const kb=akKit(R,"back");
  if(bk.id==="rearwedge")attRamp(kb,0,Wd,clr+bh*0.6,0,L*0.12,u,lite);
  else if(bk.id==="rearspike"){const s=Math.min(Wd*0.18,bh*0.4);for(const x of [-0.3,0.3])attSpike(kb,x*Wd*0.6,clr+bh*0.5,0,s,L*0.15,u,lite);}
  kb.done();}
