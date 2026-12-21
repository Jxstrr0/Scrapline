/* ---- vis/bot.js: the robot mesh, made from the build (an evalBuild() result the app passes in; the vis only looks up the
   wheel size in SCRAP_SIM's parts table). Everything is code, on every tier:
     chassis   the build's polygon, extruded from the clearance to the chassis height, in the chassis material
     armour    a panel per face, as thick as the plate (drawn at least 2 mm so it reads), in the plate's material
     hull      most bodies (HULLED) wear the shaped hull instead of a square box and plates: hullBody, vis/bot-body.js
     wheels    one per wheel part, at its place in the layout; tracks as a belt
     weapon    by type: horizontal disc, vertical disc, drum, eggbeater, drisk, undercutter, saw on an arm, hammer arm, crusher jaw,
               flipper plate, lifter forks, a wedge's ramp (a pusher has a plain front)
               (on Full and Ultra the Blender pieces from models/bot-weapons.glb, stretched to the same boxes: wpPiece)
     bay       the weapon bay (b.bay, 0.1.15.3): a slot, pocket or well cut out of the chassis, its front plate and the top
               (a notch or hole by polyMinus, the chassis in layers round it), a recess from below for an undercutter, a
               deck where a raised top is cut away for an arm or a flipper; walls under a raised top so it isn't hollow.
               On Full and Ultra the shells have slotted variants for the default layout (shellVariant); a bay they
               don't have falls back to these coded shapes
   The mesh is in metres with its origin at the centre of mass (where the sim puts the bot), front along -z; the app's view
   scales it. On Full and Ultra the materials carry maps (vis/surface.js): buildBot ends by projecting UVs over the whole
   mesh (uvProject, one tile every SURF.tile metres), the wheels become a tyre with a tread round a brushed hub, and the
   Blender shells get their geometry copied per bot so they take the projection too. botDamage() greys out dented parts and hides destroyed ones, from SCRAP_SIM.partStates() (on Full and Ultra the grey is graded by hp lost, with scars and crooked plates: vis/wear.js). Meshes are cached
   by build hash (a few at a time) and their geometry and materials are disposed when they drop out of the cache. A team
   colour paints the side panels: signal yellow for you, teal, green and blue for the others. Your bot (the workshop's, and bot 0
   in a fight) also wears your sponsors' colours (SCRAP_VIS.setPaint, PR 8): a panel on each side, a patch on the top. ---- */
const BOT_TEAM=[0xffc21a,0x3fb8af,0x4cc38a,0x7fb3e6];
const BOT_CACHE=new Map();   // hash -> group; kept to BOT_CACHE_MAX, oldest first out
const BOT_CACHE_MAX=6;
function botHash(b,team,paint,liv){return JSON.stringify(b.cfg)+"|"+(team||0)+"|"+V.tier+shellsReady()+"|"+(paint?(paint.side||"")+(paint.top||""):"")+"|"+badgeKey(liv);}
/* a sponsor colour ("#rrggbb") as a material, shared and never disposed with a bot (core.js makeMats clears them) */
function spMat(hex){let m=V.spMats[hex];if(!m)m=V.spMats[hex]=V.spMatte(parseInt(String(hex).slice(1),16)||0x888888,.45);return m;}
function disposeTree(g){g.traverse(o=>{if(o.geometry&&!o.userData.keep)o.geometry.dispose();if(o.material&&o.userData.own){(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose());}});}
/* a clone leaving the scene: its geometry belongs to the cached source, only its own (damage-tinted) materials go */
function disposeClone(g){if(g.parent)g.parent.remove(g);g.traverse(o=>{if(o.material&&o.userData.own)o.material.dispose();});}
/* a mesh from the cache, or a new one. The workshop and the arena each get their own clone (same geometry, shared materials) */
function botMesh(b,team,paint,liv){const k=botHash(b,team,paint,liv);let g=BOT_CACHE.get(k);
  if(g){BOT_CACHE.delete(k);BOT_CACHE.set(k,g);}   // most recently used last
  else{g=buildBot(b,team,paint,liv);BOT_CACHE.set(k,g);
    while(BOT_CACHE.size>BOT_CACHE_MAX){const [k0,g0]=BOT_CACHE.entries().next().value;BOT_CACHE.delete(k0);disposeTree(g0);}}   // a clone still on screen re-uploads it
  return cloneBot(g);}
function botCacheClear(){for(const g of BOT_CACHE.values())disposeTree(g);BOT_CACHE.clear();}
/* clone keeps geometry shared; part materials that get tinted by damage are cloned per instance (userData.own) */
function cloneBot(src){const g=src.clone(true);g.userData=Object.assign({},src.userData,{parts:{},spin:null,arm:null,forks:null,flip:null,jaw:null,kick:null,wheels:[],legs:[],trk:[],lamp:null});
  g.traverse(o=>{if(!o.isMesh)return;const u=o.userData;
    if(u.part){o.material=o.material.clone();o.userData={part:u.part,own:true,base:o.material.color.clone()};(g.userData.parts[u.part]||(g.userData.parts[u.part]=[])).push(o);}
    else if(u.role==="blur"){o.material=o.material.clone();o.userData={role:"blur",own:true};g.userData.blur=o;}
    else if(u.role==="lamp"){o.material=o.material.clone();o.userData={role:"lamp",own:true};g.userData.lamp=o;}
    if(u.wheel)g.userData.wheels.push(o);});
  g.traverse(o=>{const r=o.userData.role;if(r==="spin")g.userData.spin=o;else if(r==="arm")g.userData.arm=o;else if(r==="forks")g.userData.forks=o;else if(r==="flip")g.userData.flip=o;else if(r==="jaw")g.userData.jaw=o;else if(r==="kick")g.userData.kick=o;else if(r==="spear")g.userData.spear=o;else if(r==="flame")g.userData.flame=o;else if(r==="leg")g.userData.legs.push(o);else if(r==="trk")g.userData.trk.push(o);});
  return g;}
function chassisMat(id){const M=V.mats;return id==="ply"?M.ply:id==="hdpe"?M.hdpe:id==="steel"?M.steel:id==="ti"?M.ti:id==="custom"?M.botPlate||M.plate:M.alu;}
function armourMat(id){const M=V.mats;return/^hdpe/.test(id)?M.hdpe:id==="alu"?M.alu:id==="ti"?M.ti:id==="ar500"?M.botPlate||M.plate:M.steel;}

/* the bot's colours (the 0.1.78 visual pass), one set every file of the bot draws from, so a team reads as one team:
     main, accent   the livery's two colours as paint (no livery: the team colour and dark grey)
     dye            main as coloured HDPE: a plastic plate is cut from sheet in the team's own colour, matte, where a metal
                    plate stays metal. This is what tells two bots apart from the fight camera
     trim           what goes on top of a dyed plate: the accent
     frame          dark satin metal for brackets, uprights and hinges, so the bright steel is left for what hits
     hub            the accent, for the small turning parts (a wheel's centre)
   Weapon steel (M.disc, M.steel) is never painted: the part that hits is always bare metal */
function botPal(team,liv){const hex=n=>"#"+n.toString(16).padStart(6,"0"),main=liv?liv.main:hex(BOT_TEAM[team%BOT_TEAM.length]),accent=liv?liv.accent:"#2b2b2a";
  return{main:spMat(main),accent:spMat(accent),dye:dyeMat(main),trim:spMat(accent),frame:V.mats.frame,hub:spMat(accent)};}
/* HDPE in a colour, kept with the sponsor paints (core.js makeMats clears them) */
function dyeMat(hex){const k="dye"+hex;return V.spMats[k]||(V.spMats[k]=V.dye(parseInt(String(hex).slice(1),16)||0x888888));}

function buildBot(b,team,sp,liv){
  const M=V.mats,g=new THREE.Group(),lite=V.tier==="lite",seg=lite?20:40,cfg=b.cfg,cx=b.com.x,cy=b.com.y;
  const L=b.lengthM,Wd=b.widthM,hw=Wd/2,hl=L/2,len=L/0.27;   // len: rough class scale from the length, for small fixed sizes
  const clr=Math.max(0.001,b.height.clearanceMm/1000),H=Math.max(clr+0.01,b.height.heightMm/1000),bodyH=H-clr;
  const P=(x,y)=>[x-cx,-(y-cy)];   // build coords (m, y forward) to mesh (x, z), origin at the centre of mass
  const add=(geo,mat,x,y,z,part)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);if(part)m.userData.part=part;g.add(m);return m;};
  const body=cfg.body||"plain",drop=body==="wedge"?bodyH*0.6:0,bh=bodyH-drop,boxTop=clr+bh;   /* bh: the box height under a wedge shell's slope */
  /* 0.1.66, the saucer: drawn as a flatter dome (domed) on its eight-sided chassis, plates only along the straight sides (rp:
     the corners evalBuild cuts), and a rim round the bottom */
  const sau=body==="saucer",drum=body==="cylinder",domed=body==="dome"||sau,rp=sau&&b.polygon.length===8?Math.max(0,b.polygon[0][0]+hw):0;
  SURF.tile=lite?0:0.09*len;
  const wp=(typeof SCRAP_SIM!=="undefined"&&SCRAP_SIM.part("wheels",cfg.wheels))||{radiusMm:28},   /* SCRAP_SIM is a top-level const, so it is not on window (0.1.41: this lookup never found it, and tracks were drawn as wheels) */
    ws=b.wheelRadiusMm>0&&wp.radiusMm?b.wheelRadiusMm/(wp.radiusMm*len):1,   // the wheel-size dial (0.1.33): evalBuild's radius over the stock one
    wr=body==="cylinder"&&b.wheelRadiusMm>0?b.wheelRadiusMm/1000:Math.min(H*0.55*ws,(wp.radiusMm||28)/1000*len*ws),ww=Math.max(0.006*len,wr*(wp.tracks&&!lite?1.1:0.55));   // a track is twice a tyre's width (Lite keeps its thin box)
  /* (a two-wheel drum's wheels, 0.1.63, are evalBuild's own radius: they stand taller than it) */
  const wheels0=b.parts.filter(p=>/^wheel\d/.test(p.key)),wl=b.wheelbase||{id:"std"};   // evalBuild's wheel layout (vis never reads SCRAP_SIM's tables for it)
  /* 0.1.63, the two-wheel drum: one big wheel a side at the middle. The sim keeps a wheel part per pod; the first on each side carries the drawn wheel */
  const wheels=drum?[-1,1].map(s=>{const p=wheels0.find(q=>(q.pos[0]<0?-1:1)===s);return p?Object.assign({},p,{pos:[p.pos[0],0]}):null;}).filter(Boolean):wheels0;
  const D=lite?null:botDetail(),allRound=["shell","ring","melty"].indexOf(b.weapon.id)>=0;   // the Blender detail parts (models/bot-detail.glb, 0.1.41)
  const bolts=[],bolt=(host,n,x,y,z,r,ax)=>{if(D&&host)bolts.push({host,n,x,y,z,r,ax});};   // fasteners, merged into one mesh per plate at the end   /* the surfaces' grain: one tile every 9 cm at beetle scale (vis/surface.js; 0 skips the projection) */
  /* the weapon bay (0.1.15.3): evalBuild's b.bay. A slot, pocket or well is cut out of the chassis, its front plate and
     the top over it; a deck is a flat plate on the box top where a raised top (a wedge lid, a dome, a shell) is cut away
     for an arm or a flipper. span: the opening's height in the box, from its bottom */
  let bay=b.bay&&b.bay.rect&&b.bay.kind!=="none"?b.bay:null,bk=bay?bay.kind:"none",reg=bay?bayRegion(bay,hw,hl,Math.max(Wd,L)*0.06,seg):null;
  let wr0=Math.max(0.01*len,b.weapon.radiusM||0.04),dep=bay?Math.min(bh*0.8,bay.depthM||0):0;
  const span=!reg?null:bk==="slot"?(b.weapon.id==="saw"?[bh-Math.min(bh*0.8,wr0*0.5),bh]:[0,bh]):bk==="pocket"?[0,bh]:bk==="well"?[bh-dep,bh]:bk==="underwell"?[0,dep]:null;
  const ext=(outline,holes,y0,y1,mat,part)=>y1-y0>1e-5?add(shapeGeo(outline,holes,y1-y0,cx,cy,y0),mat,0,0,0,part):null;
  /* chassis: the polygon extruded (in layers round a bay), a little inset so the armour panels sit on it */
  const pal=botPal(team||0,liv),aMat=id=>/^hdpe/.test(id)?pal.dye:armourMat(id);
  const cm=chassisMat(cfg.chassis),cut=span?polyMinus(b.polygon,reg):null;
  /* the armour: how thick each face's plate is drawn (at least 2 mm at beetle scale, so it reads on a phone; 0: none) */
  const A=b.armourMapJ||{},th=f=>A[f]&&A[f].id!=="none"?Math.max(0.002*len,(A[f].thickMm||0)/1000):0;
  const topKey=th("top")?"armour_top":"chassis",tt=Math.max(th("top"),0.0015*len),topMat=th("top")?aMat(A.top.id):chassisMat(cfg.chassis);
  const front=P(0,hl),back=P(0,-hl),sloped=["wedge","lifter","flipper","grabber"].indexOf(b.weapon.type)>=0;
  /* wheel wells (0.1.41, every tier: it is a few hundred triangles): the chassis side is notched at each wheel (one long notch for a track) and the side
     plate over it gets an arch, so the wheels show in the bot's side instead of hiding inside the box. Not under a slab's
     skirts or for legs (they stand outside); a wheel whose well would run into the weapon bay stays inside as before */
  const topCut=!!cut&&(bk==="slot"||bk==="pocket"||bk==="well"),deco=b.weapon.id!=="shell";   /* deco: under a shell spinner there is no paint at all */
  /* the shaped hull (hullBody, vis/bot-body.js): chassis, plates and top in one go. The other bodies, and a hull with a bay
     nothing can be cut round, are drawn below */
  const hull=HULLED[body]?hullBody(g,b,{pal,cfg,cx,cy,H,clr,bh,L,Wd,hw,hl,len,lite,th,aMat,cm,reg:cut?reg:null,span:cut?span:null,bay,bk:cut?bk:"none",topCut,sloped,wheels,wr,ww,tracks:!!wp.tracks,legs:!!wl.legs,tt,topKey,topMat,lidMat:domed&&topMat===pal.dye?pal.trim:topMat,top:!!th("top")||body==="invert"||((domed||drum)&&bk!=="deck"),bolt,allRound,rp,stripe:deco&&(body==="plain"||body==="invert")}):null;
  const wells=hull?hull.wells:body==="slab"||wl.legs?null:wheelWells({wheels,wr,ww,hw,hl,len,L,tracks:!!wp.tracks,reg:cut?reg:null,poly:b.polygon});
  const NW=o=>wellNotch(o,wells,hw);
  if(!hull&&cut){ext(NW(b.polygon),null,clr,clr+span[0],cm,"chassis");ext(NW(cut.outline),cut.holes,clr+span[0],clr+span[1],cm,"chassis");ext(NW(b.polygon),null,clr+span[1],boxTop,cm,"chassis");}
  else if(!hull)ext(NW(b.polygon),null,clr,boxTop,cm,"chassis");
  if(span&&!cut){reg=null;dep=0;}   /* a bay the outline can't be cut round (a big moved disc over a corner): draw the bot uncut, the weapon on top */
  /* armour panels, per face; thickness drawn at least 2 mm (x class) so a plate reads on a phone. The front plate parts
     round a bay that opens at the front */
  /* a plate's bolts: one near each corner and more along the top and bottom of a long one (dir: -1 a front plate, 1 a back one) */
  const rb=0.0034*len,plateBolts=(m,w,h,t,dir)=>{if(!D||!m||w<rb*5||h<rb*5)return m;const ix=Math.min(w*0.2,rb*2.6),iy=Math.min(h*0.22,rb*2.6),n=Math.max(1,Math.round((w-2*ix)/(0.06*len)));
    for(let i=0;i<=n;i++)for(const sy of [-1,1])bolt(m,"dt_hex",m.position.x-w/2+ix+(w-2*ix)*i/n,m.position.y+sy*(h/2-iy),m.position.z+dir*t/2,rb,dir<0?"-z":"+z");return m;};
  if(!hull&&th("front")&&!sloped){const t=th("front"),fm=aMat(A.front.id),ya=bh*0.02,yb=bh*0.94,xa=cut?frontGap(bay,hw,hl):null;
    const piece=(x0,x1,y0,y1)=>{if(x1-x0>1e-4&&y1-y0>1e-4)plateBolts(add(plateGeo(x1-x0,y1-y0,t,lite?0:0.0012*len),fm,(x0+x1)/2-cx,clr+(y0+y1)/2,front[1]-t/2,"armour_front"),x1-x0,y1-y0,t,-1);};
    if(xa){piece(-hw+rp,xa[0],ya,yb);piece(xa[1],hw-rp,ya,yb);piece(xa[0],xa[1],ya,Math.min(yb,span[0]));piece(xa[0],xa[1],Math.max(ya,span[1]),yb);}
    else piece(-hw+rp,hw-rp,ya,yb);}
  if(!hull&&th("back"))plateBolts(add(plateGeo(Wd-2*rp,bodyH*0.92,th("back"),lite?0:0.0012*len),aMat(A.back.id),back[0],clr+bodyH*0.48,back[1]+th("back")/2,"armour_back"),Wd-2*rp,bodyH*0.92,th("back"),1);
  /* the side plates stand a hair proud of the chassis (their faces used to share its plane and flicker); with wells, each
     is one plate with the wheel arches cut out of its bottom edge and a chamfer along its top */
  const proud=0.0007*len;
  for(const s of ["left","right"])if(!hull&&th(s)){const sg=s==="left"?-1:1,x=sg*(hw+proud)-cx,t=th(s),W=wells&&wells[s],y0=clr+bh*0.02,y1=clr+bh*0.94,Ls=L-2*rp,z0=cy-Ls*0.48,z1=cy+Ls*0.48;
    if(!W){const m=add(new THREE.BoxGeometry(t,bh*0.92,Ls*0.96),aMat(A[s].id),x-sg*t/2,clr+bh*0.48,cy,"armour_"+s);
      if(D&&body!=="slab"){const n=Math.max(1,Math.round(Ls*0.9/(0.06*len)));for(let i=0;i<=n;i++)for(const sy of [-1,1])bolt(m,"dt_hex",x,m.position.y+sy*(bh*0.46-rb*2.6),z0+Ls*0.03+Ls*0.9*i/n,rb,sg<0?"-x":"+x");}
      continue;}
    const ar=wellArch(W,wells,wr,cy,y0,y1),m=add(sidePlateGeo(z0-cy,z1-cy,y0-(y0+y1)/2,y1-(y0+y1)/2,t,sg,z=>ar.h(z+cy)-(y0+y1)/2,ar.cuts.map(c=>[c[0]-cy,c[1]-cy]),lite?0:Math.min(t*0.5,0.0015*len),lite?7:14),aMat(A[s].id),x,(y0+y1)/2,cy,"armour_"+s);
    if(D){const n=Math.max(1,Math.round(Ls*0.9/(0.06*len))),yb=y0+rb*2.6,yt=y1-rb*2.6;
      for(let i=0;i<=n;i++){const z=z0+Ls*0.03+Ls*0.9*i/n,hz=Math.max(ar.h(z-rb*2),ar.h(z),ar.h(z+rb*2));
        if(hz<yt-rb*2)bolt(m,"dt_hex",x,yt,z,rb,sg<0?"-x":"+x");if(hz<y0+1e-6)bolt(m,"dt_hex",x,yb,z,rb,sg<0?"-x":"+x");}}}
  const S0=lite?null:botShells(),sideMat=s=>th(s)?aMat(A[s].id):chassisMat(cfg.chassis),sideKey=s=>th(s)?"armour_"+s:"chassis";
  /* a shell with a bay needs the slotted variant made for it; a bay the shells don't have (the weapon moved in the layout)
     falls back to the coded shapes, which cut any bay */
  const sv=S0&&SHELL_TOPS[body]?shellVariant(bay,b.weapon,body):null,S=S0&&(!SHELL_TOPS[body]||sv)?S0:null;
  const domeL=hull&&!reg?L*0.93:L;   /* a whole dome stays inside the hull's nose and tail; one with a bay keeps the size its cut was made for */
  const sk={domeL,pal,M,cx,cy,H,clr,bodyH,Wd,L,hw,hl,len,tt:th("top")?tt:0,topKey,topMat,sideMat,sideKey,sv:sv&&sv.top,svb:sv&&sv.bottom};
  const raisedCut=!!reg&&(topCut||bk==="deck");   /* a deck cuts only a raised top */
  if(body==="scrap"){const wt=b.weapon.type,wid=b.weapon.id,up=topCut||["hammer","crusher","flipper","lifter","grabber","saw","spear","flame"].indexOf(wt)>=0;   /* what the scrap frame has to clear (scrapFrame) */
    sk.fr={none:wid==="shell",noPosts:wid==="ring",gap:topCut?frontGap(bay,hw,hl):null,over:up&&!(bay&&bay.rect[1]<-0.3*L)?1:0,cross:0};}
  const deck=bk==="deck"&&(S&&SHELL_TOPS[body]||(!S&&(body==="wedge"||domed)));
  const bev=lite?0:Math.min(tt*0.4,0.0012*len),extB=(outline,holes,y0,y1,mat,part)=>y1-y0>1e-5?add(shapeGeo(outline,holes,y1-y0,cx,cy,y0,bev),mat,0,0,0,part):null;
  const flat=(w,l,y0,mat,part,c)=>{const p=rectPts(w,l),d=c?polyMinus(p,reg):null;return d?extB(d.outline,d.holes,y0,y0+tt,mat,part):extB(p,null,y0,y0+tt,mat,part);};
  /* a flat top's screws: round its edge, a row every 5 cm at beetle scale, none over an open bay */
  const topBolts=(m,w,l,y)=>{if(!D||!m||allRound)return;const r=0.003*len,ins=r*2.6,put=(px,py)=>{if(reg&&topCut&&rectHitsPoly(px-r*2,py-r*2,px+r*2,py+r*2,reg))return;bolt(m,"dt_bolt",px-cx,y,cy-py,r,"+y");};
    const nx=Math.max(1,Math.round((w-2*ins)/(0.05*len))),ny=Math.max(1,Math.round((l-2*ins)/(0.05*len)));
    for(let i=0;i<=nx;i++)for(const sy of [-1,1])put(-w/2+ins+(w-2*ins)*i/nx,sy*(l/2-ins));
    for(let i=1;i<ny;i++)for(const sx of [-1,1])put(sx*(w/2-ins),-l/2+ins+(l-2*ins)*i/ny);};
  if(S&&SHELL_TOPS[body]&&!(hull&&body==="invert"))shellBody(g,S,body,sk);
  else if(body==="wedge"){   /* wedge shell: the top plate slopes from the back edge down to the front */
    const run=L*0.98,tilt=Math.atan2(drop,run),lp=rectPts(Wd*0.98,Math.hypot(run,drop)),ct=Math.cos(tilt),d=raisedCut?polyMinus(lp,reg.map(p=>[p[0],p[1]/ct])):null;
    const lg=shellGeoLocal(d?d.outline:lp,d?d.holes:null,tt);lg.translate(0,-tt/2,0);const m=add(lg,topMat,-cx,H-drop/2+tt/2,cy,topKey);m.rotation.x=-tilt;
    if(d)sleeve(g,reg,cx,cy,L,p=>H-drop/2-p[1]*Math.tan(tilt),boxTop,p=>Math.abs(p[0])<Wd*0.49&&Math.abs(p[1])<L*0.49,topMat,topKey);
    for(const s of [-1,1]){const sg=new THREE.Shape();sg.moveTo(-run/2,0);sg.lineTo(run/2,0);sg.lineTo(run/2,drop);sg.closePath();   /* side cheeks filling the slope */
      const d=Math.max(th(s<0?"left":"right"),0.002*len),e=new THREE.ExtrudeGeometry(sg,{depth:d,bevelEnabled:false});e.rotateY(-Math.PI/2);
      add(e,th(s<0?"left":"right")?aMat(A[s<0?"left":"right"].id):chassisMat(cfg.chassis),(s<0?-hw+d:hw)-cx,H-drop,cy,th(s<0?"left":"right")?(s<0?"armour_left":"armour_right"):"chassis");}}
  else if(domed){   /* dome: a low half-ellipsoid clamshell over the box (round a bay, a height field with the bay cut out); a saucer's is flatter */
    const a=Wd*0.51,c=L*0.5,Hc=H-bodyH*(sau?0.1:0.3),dh=p=>Hc+bodyH*(sau?0.4:0.8)*Math.sqrt(Math.max(0,1-(p[0]/a)*(p[0]/a)-(p[1]/c)*(p[1]/c)));
    if(raisedCut){add(domeGeo(a,c,dh,reg,cx,cy,lite?18:36),topMat,0,0,0,topKey);sleeve(g,reg,cx,cy,L,dh,H,p=>(p[0]/a)*(p[0]/a)+(p[1]/c)*(p[1]/c)<0.995,topMat,topKey);}
    else{const dg=new THREE.SphereGeometry(0.5,lite?14:28,lite?5:10,0,Math.PI*2,0,Math.PI/2);dg.scale(Wd*1.02,bodyH*(sau?0.8:1.6),domeL);
      add(dg,topMat,-cx,Hc,cy,topKey);}
    if(sau&&!hull){   /* the rim: a low skirt round the bottom, open where a weapon comes out of the front */
      const fg=cut?frontGap(bay,hw,hl):null,gp=fg?Math.min(2.4,2*Math.asin(Math.min(0.95,Math.max(Math.abs(fg[0]),Math.abs(fg[1]))/(Wd*0.56)))+0.2):0,rh=Math.max(0.002*len,bh*0.16);
      const rg=new THREE.CylinderGeometry(0.5,0.56,1,lite?24:48,1,true,Math.PI+gp/2,2*Math.PI-gp);rg.scale(Wd,rh,L);
      add(rg,sideMat("left"),-cx,clr+rh*0.5+0.001*len,cy,sideKey("left"));}}
  else if(drum){   /* 0.1.63, the two-wheel drum: a barrel over the box between the wheels, its top and both ends one curve that hits glance off */
    const s=bodyH*0.6,Rb=(L*L/4+s*s)/(2*s),ang=2*Math.asin(Math.min(1,L*0.5/Rb)),bw=Math.max(Wd*0.4,Wd-2*(ww+0.003*len)),n=lite?14:32;
    const bg=new THREE.CylinderGeometry(Rb,Rb,bw,n,1,true,Math.PI/2-ang/2,ang);bg.rotateZ(Math.PI/2);add(bg,topMat,-cx,H+s-Rb,cy,topKey);
    const sh=new THREE.Shape();for(let i=0;i<=n;i++){const a=-ang/2+ang*i/n,u=Rb*Math.sin(a),v=Rb*Math.cos(a)-(Rb-s);if(i)sh.lineTo(u,v);else sh.moveTo(u,v);}sh.closePath();
    for(const sg of [-1,1]){const cg=new THREE.ShapeGeometry(sh);cg.rotateY(sg*Math.PI/2);add(cg,topMat,sg*bw/2-cx,H,cy,topKey);}}
  else if(!hull&&(th("top")||body==="invert")){const fw=Wd*(body==="pancake"?1.04:0.98),fl=L*(body==="pancake"?1.02:0.98);topBolts(flat(fw,fl,H,topMat,topKey,topCut),fw,fl,H+tt);}
  if(body==="invert"&&(!S||hull))flat(Wd*0.98,L*0.98,clr-tt,topMat,"chassis",!!reg&&bay.openBelow&&(bk==="slot"||bk==="pocket"||bk==="underwell"));   /* the same plate underneath */
  if(deck){const R=bay.rect;add(new THREE.BoxGeometry(R[2]-R[0],tt,R[3]-R[1]),topMat,(R[0]+R[2])/2-cx,boxTop+tt/2,cy-(R[1]+R[3])/2,topKey);}
  if(S&&(body==="slab"||body==="scrap"))shellBody(g,S,body,sk);   /* these keep the flat top above and add to it */
  if(body==="slab"&&!S)for(const sx of [-1,1])for(const sz of [-1,1]){   /* corner guards */
    const c=add(new THREE.BoxGeometry(0.016*len,bodyH*1.02,0.016*len),M.steel,sx*hw-cx,clr+bodyH*0.51,cy+sz*hl,"chassis");c.rotation.y=Math.PI/4;}
  if(body==="scrap"&&!S)scrapFrame(g,null,sk);
  /* team paint: a stripe down the top, so you can tell the bots apart from above; it stops short of an open bay. With a
     livery (0.1.24) the stripe is the team's main colour, two pinstripes beside it the accent, and the badge sits on it */
  let ys0=-0.4*L,ys1=0.3*L;if(domed){ys0=-0.26*L;ys1=0.16*L;}
  /* 0.1.48.1, the top deck is laid out once so nothing lands on anything else: the sponsor's patch owns the back, the stripe
     stops short of it, the badge stays inside the stripe's length and between the fittings, and under a shell spinner there
     is no paint at all (it used to poke through the shell). On a dome every decal is draped over the curve (drape) */
  const dome=domed;
  const spz=dome?0.28:S&&(body==="wedge"||body==="pancake")?0.3:0.36,spd=dome?0.16:0.18,spw=dome?0.44:S&&body==="invert"?0.34:0.6;   /* the patch: how far back its middle is, its depth and width (over a shell: clear of the bolts and rails) */
  const spOn=!!(sp&&sp.top&&deco);if(spOn)ys0=Math.max(ys0,-(spz-spd/2)*L+0.02*L);
  if(reg&&(topCut||(raisedCut&&(body==="wedge"||domed||(S&&SHELL_TOPS[body]))))&&bay.rect[0]<Wd*0.14&&bay.rect[2]>-Wd*0.14)ys1=Math.max(ys0+0.12*L,Math.min(ys1,bay.rect[1]-0.03*L));
  /* what lies along the front of the deck without a bay (a flipper's scoop, a spear's ram, a flamethrower's bottle): the stripe and badge sit behind it, and buildDeck keeps off it. [where it ends, half its width], as shares of the length and width */
  const onTop={flipper:[-0.16,0.45],spear:[-0.08,0.2],flame:[-0.08,0.2]}[b.weapon.type];if(onTop)ys1=Math.max(ys0+0.22*L,Math.min(ys1,onTop[0]*L));
  const lid=hull&&!domed&&!drum?hull.lid:S&&SHELL_LID[body]!=null?SHELL_LID[body]*bodyH:th("top"),wt=S&&body==="wedge"?0.07*bodyH:tt,wtl=body==="wedge"?Math.atan2(drop,L*0.98):0;
  /* a flat decal: a thin box w wide and l long, its middle at (x, y) in build coords, up above the top (a wedge: on its slope) */
  const slab=(w,l,x,y,mat,up)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,0.0015*len,l),mat);m.position.set(x-cx,H+lid+up,cy-y);
    if(body==="wedge"){m.position.y=H-drop/2-y*Math.tan(wtl)+wt+up;m.rotation.x=-wtl;}g.add(m);return m;};
  let drape=null;
  if((dome||drum)&&deco){g.updateMatrixWorld(true);const tops=[];g.traverse(o=>{if(o.isMesh&&o.userData.part===topKey)tops.push(o);});
    const rc=new THREE.Raycaster(),dn=new THREE.Vector3(0,-1,0),o3=new THREE.Vector3();
    const hAt=(x,y)=>{o3.set(x-cx,H+bodyH*3,cy-y);rc.set(o3,dn);const h=rc.intersectObjects(tops,false);return h.length?h[0].point.y:H;};
    /* the same decal as a grid laid on the dome: each corner of the grid is dropped onto the shell (turn: the badge, which reads from the front) */
    drape=(w,l,x,y,mat,up,turn)=>{const ge=new THREE.PlaneGeometry(w,l,lite?3:6,lite?4:8);ge.rotateX(-Math.PI/2);if(turn)ge.rotateY(Math.PI);
      const Q=ge.attributes.position;for(let i=0;i<Q.count;i++){const px=Q.getX(i)+x,py=y-Q.getZ(i);Q.setXYZ(i,px-cx,hAt(px,py)+up+0.0006*len,cy-py);}
      ge.computeVertexNormals();const m=new THREE.Mesh(ge,mat);g.add(m);return m;};}
  const decal=drape||slab,yc=(ys0+ys1)/2,e=0.0008*len;
  /* on a plate already dyed in the main colour the stripe swaps to the accent, with dark lines beside it */
  const dyed=topMat===pal.dye;
  if(deco){decal(Wd*0.28,ys1-ys0,0,yc,dyed?pal.accent:pal.main,e);
    if(liv){const am=dyed?pal.frame:pal.accent;for(const s of [-1,1])decal(Wd*0.035,ys1-ys0,s*Wd*0.18,yc,am,e);
      /* the badge: its halo covers the pinstripes and stops short of the lamp and the link beside it */
      const bs=Math.min(Wd*0.48,L*0.42,ys1-ys0),bm=badgeMat(liv);let bd;
      if(drape)bd=drape(bs,bs,0,yc,bm,e+0.0012*len,true);
      else{bd=new THREE.Mesh(new THREE.PlaneGeometry(bs,bs),bm);bd.position.set(-cx,(body==="wedge"?H-drop/2-yc*Math.tan(wtl)+wt:H+lid)+e+0.0012*len,cy-yc);
        bd.rotation.set(-Math.PI/2-wtl,0,Math.PI);g.add(bd);}   /* the badge reads upright from in front of the bot */
      bd.userData.role="decal";}}   /* a decal keeps its own UVs (the grain projection below used to redo them, which slid the badge off its stripe on Full and Ultra) */
  /* sponsors: a panel on each side, a patch at the back of the top plate */
  /* 0.1.48.1: a side panel goes in the longest stretch of the side clear of the wheel arches (it used to lie across a middle
     wheel on a caster, six or eight wheel bot, and along a track); no stretch long enough, no panel. Lower under a dome's rim */
  if(sp&&sp.side)for(const s of [-1,1]){let a=-0.25*L,e=0.25*L;
    if(wells){const blk=wp.tracks?[[-0.4*L-wr*0.2,0.4*L+wr*0.2]]:wheels.filter(p=>(p.pos[0]<0?-1:1)===s).map(p=>[p.pos[1]-wr*1.22,p.pos[1]+wr*1.22]).sort((u,v)=>u[0]-v[0]);
      let at=-0.46*L,best=null;for(const q of blk.concat([[0.46*L,0.46*L]])){if(q[0]-at>(best?best[1]-best[0]:0))best=[at,q[0]];at=Math.max(at,q[1]);}
      if(!best||best[1]-best[0]<0.16*L)continue;const ln=Math.min(0.5*L,best[1]-best[0]-0.02*L),c=Math.max(best[0]+0.01*L+ln/2,Math.min(best[1]-0.01*L-ln/2,0));a=c-ln/2;e=c+ln/2;}
    const sh=hull?(hull.ySh-clr)/bh:1,ph=bh*(dome?0.36:hull?sh*0.72:0.5),m=new THREE.Mesh(new THREE.BoxGeometry(0.0015*len,ph,e-a),spMat(sp.side));
    m.position.set(s*(hw+(S&&body==="slab"?Wd*0.05:0))-cx+s*0.0009*len,clr+bh*(dome?0.4:sh/2),cy-(a+e)/2);g.add(m);
    /* 0.1.54: the sponsor's logo in the middle of the panel, black or white to suit the colour; it faces out on both sides */
    const lm=sp.ids&&sp.ids.side?logoMat("s_"+sp.ids.side,logoInk(sp.side),sp.side):null;
    if(lm){const q=Math.min(ph,e-a)*0.84,lg=new THREE.Mesh(new THREE.PlaneGeometry(q,q),lm);lg.position.set(m.position.x+s*0.0012*len,m.position.y,m.position.z);lg.rotation.y=s*Math.PI/2;lg.userData.role="decal";g.add(lg);}}
  if(spOn){decal(Wd*spw,L*spd,0,-spz*L,spMat(sp.top),0.0009*len);
    /* 0.1.54: the sponsor's logo on the patch, laid like the badge so it reads from in front of the bot */
    const lm=sp.ids&&sp.ids.top?logoMat("s_"+sp.ids.top,logoInk(sp.top),sp.top):null;
    if(lm){const q=Math.min(Wd*spw,L*spd)*0.86,y=-spz*L,up=0.0009*len+0.0012*len;let lg;
      if(drape)lg=drape(q,q,0,y,lm,up,true);
      else{lg=new THREE.Mesh(new THREE.PlaneGeometry(q,q),lm);lg.position.set(-cx,(body==="wedge"?H-drop/2-y*Math.tan(wtl)+wt:H+lid)+up,cy-y);lg.rotation.set(-Math.PI/2-wtl,0,Math.PI);g.add(lg);}
      lg.userData.role="decal";}}
  /* the hull leaves the wheels open between its shoulders (H at the tyre's own top: no mudguards), or sits low mudguards over them;
     narrow shoulders cover the wheels, and a guard goes over one that would poke out of the top at all */
  const guards=buildWheels(g,b,{P,add,wheels,wells,wp,wl,wr,ww,hw,hl,cx,cy,clr,H:!hull?H:hull.s.open?hull.s.fend?hull.ySh+hull.s.drop*0.35-lid:clr+2*wr:H-0.0029*len,L,len,seg,lite,D,body,bodyH,boxTop,drop,domed,drum,allRound,wt,wtl,lid,aMat,th,A,cfg,pal});
  if(hull)guards.push(...hull.keep);
  if(onTop){const y=onTop[0]*L;guards.push([b.weapon.mountM?b.weapon.mountM[0]:0,(y+hl)/2,onTop[1]*Wd,(hl-y)/2]);}
  buildDeck(g,b,{P,add,Wd,L,H,hw,hl,len,cx,cy,lite,D,body,drop,domed,drum,allRound,wt,lid,reg,raisedCut,spOn,spz,spd,guards,liv,team,pal,seg,ys0,ys1,tt,topKey});
  boltMeshes(g,D,bolts);
  /* the weapon */
  /* an arm or a flipper lies on its deck; otherwise over the dome's crown or halfway down the wedge's slope */
  buildWeapon(g,b,{pal,liv,P,add,hw,hl,H,clr,bodyH,len,seg,front,th,bh,boxTop,crown:body==="dome"?H+bodyH*0.52:sau?H+bodyH*0.32:drum?H+bodyH*0.6:H+lid,wellD:bk==="well"||bk==="underwell"?dep:0,
    lift:deck?boxTop+tt-H:body==="dome"?bodyH*0.5:sau?bodyH*0.3:drum?bodyH*0.6:body==="wedge"?-drop/2:th("top")?tt:0});
  buildAttach(g,b,{pal,P,add,Wd,L,hw,hl,clr,bh,bodyH,boxTop,len,seg,front,back,lite});
  if(!lite){g.updateMatrixWorld(true);g.traverse(o=>{if(!o.isMesh)return;const see=o.userData.role!=="blur"&&!o.material.transparent;o.castShadow=see;o.receiveShadow=true;   /* not the see-through ones: a still spinner's blur disc used to lay a dark circle on the floor */
    if(o.material!==M.disc&&o.userData.role!=="blur"&&o.userData.role!=="decal")uvProject(o.geometry,o.matrixWorld);});}   /* discs keep their cap UVs (turning marks round the hub); the tyres were done above */
  g.userData.H=H;g.userData.L=L;g.userData.W=Wd;g.userData.type=b.weapon.type;g.userData.wid=b.weapon.id;
  return g;}

/* a plate w x h, t thick along z, with a chamfer c round both faces (0: a plain box) */
function plateGeo(w,h,t,c){if(!(c>0)||t<c*2.2||w<c*4||h<c*4)return new THREE.BoxGeometry(w,h,t);
  const s=new THREE.Shape();s.moveTo(-w/2,-h/2);s.lineTo(w/2,-h/2);s.lineTo(w/2,h/2);s.lineTo(-w/2,h/2);s.closePath();
  const e=new THREE.ExtrudeGeometry(s,{depth:t-2*c,bevelEnabled:true,bevelThickness:c,bevelSize:c,bevelOffset:-c,bevelSegments:1,curveSegments:1});e.translate(0,0,-t/2+c);return e;}
function rectHitsPoly(x0,y0,x1,y1,poly){const R=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
  if(poly.some(p=>p[0]>x0&&p[0]<x1&&p[1]>y0&&p[1]<y1)||R.some(p=>inPoly(p,poly)))return true;
  for(let i=0;i<4;i++)for(let j=0;j<poly.length;j++)if(segX(R[i],R[(i+1)%4],poly[j],poly[(j+1)%poly.length])!=null)return true;return false;}
/* a side plate: z0..z1 long, y0..y1 high, its outer face at x 0 and t thick inward (sg: -1 the left side, 1 the right),
   its bottom edge following arch(z) where that is higher, and a chamfer c along the top outer edge. Built as strips
   between sample points, so an arch that reaches the top simply parts the plate */
function sidePlateGeo(z0,z1,y0,y1,t,sg,arch,cuts,c,steps){const e=(z1-z0)*1e-4,zs=[z0,z1],pos=[],xi=-sg*t;
  for(const [a,b] of cuts){zs.push(a-e,b+e);for(let i=0;i<=steps;i++)zs.push(a+(b-a)*i/steps);}
  const Z=zs.filter(z=>z>=z0&&z<=z1).sort((a,b)=>a-b).filter((z,i,A)=>!i||z-A[i-1]>e*0.5),yb=z=>Math.min(y1,Math.max(y0,arch(z)));
  /* a quad, wound so it faces n */
  const quad=(p,q,r,s,n)=>{const ux=q[0]-p[0],uy=q[1]-p[1],uz=q[2]-p[2],vx=s[0]-p[0],vy=s[1]-p[1],vz=s[2]-p[2];
    const d=(uy*vz-uz*vy)*n[0]+(uz*vx-ux*vz)*n[1]+(ux*vy-uy*vx)*n[2];if(d>=0)pos.push(...p,...q,...r,...p,...r,...s);else pos.push(...p,...r,...q,...p,...s,...r);};
  const open=i=>yb(Z[i])>=y1-1e-7&&yb(Z[i+1])>=y1-1e-7;
  for(let i=0;i<Z.length-1;i++){if(open(i))continue;const za=Z[i],zb=Z[i+1],ba=yb(za),bb=yb(zb),yc=y1-c,oa=Math.min(ba,yc),ob=Math.min(bb,yc);
    quad([0,oa,za],[0,ob,zb],[0,yc,zb],[0,yc,za],[sg,0,0]);                                   // the outer face
    if(c>0)quad([0,yc,za],[0,yc,zb],[-sg*c,y1,zb],[-sg*c,y1,za],[sg,1,0]);                    // the chamfer
    quad([-sg*c,y1,za],[-sg*c,y1,zb],[xi,y1,zb],[xi,y1,za],[0,1,0]);                          // the top edge
    quad([xi,ba,za],[xi,bb,zb],[xi,y1,zb],[xi,y1,za],[-sg,0,0]);                              // the inner face
    quad([0,ba,za],[0,bb,zb],[xi,bb,zb],[xi,ba,za],[0,-(zb-za),bb-ba]);                       // the bottom edge (the arch's soffit)
    if(i===0||open(i-1))quad([0,ba,za],[xi,ba,za],[xi,y1,za],[0,y1,za],[0,0,-1]);             // the ends
    if(i===Z.length-2||open(i+1))quad([0,bb,zb],[xi,bb,zb],[xi,y1,zb],[0,y1,zb],[0,0,1]);}
  const ge=new THREE.BufferGeometry();ge.setAttribute("position",new THREE.BufferAttribute(new Float32Array(pos),3));ge.computeVertexNormals();return ge;}
/* parts the sim says are damaged go grey, destroyed ones disappear. states: {key: "intact"|"damaged"|"destroyed"} */
function botDamage(g,states){const parts=g.userData.parts||{},graded=V.tier!=="lite"&&g.userData.wear;   /* Full / Ultra: graded by hp lost (vis/wear.js) */
  for(const key in parts){const s=states[key]||"intact";for(const m of parts[key]){m.visible=s!=="destroyed"||key==="chassis";
    if(m.userData.base){m.userData.dmul=s==="destroyed"?0.3:graded?(m.userData.dmul===0.3?1:m.userData.dmul||1):s==="damaged"?0.55:1;m.material.color.copy(m.userData.base).multiplyScalar(m.userData.dmul);}}}
  if(graded){wearApply(g);wearHide(g,states);}}   // dmul: the hit flash (arena.js) lerps from here

/* the workshop's bot. Until a build is passed in, the placeholder (a plywood box with clay sides and a horizontal disc) */
function buildPlaceholderBot(){
  const M=V.mats,g=new THREE.Group(),lite=V.tier==="lite",seg=lite?24:48;
  const W=1.6,L=2.0,H=.42,Y=.32;
  const ply=new THREE.Mesh(new THREE.BoxGeometry(W,.05,L),M.ply);ply.position.y=Y+H/2;g.add(ply);
  const base=new THREE.Mesh(new THREE.BoxGeometry(W,.05,L),M.ply);base.position.y=Y-H/2;g.add(base);
  for(const s of [-1,1]){const p=new THREE.Mesh(new THREE.BoxGeometry(.08,H,L),M.paint);p.position.set(s*(W/2-.04),Y,0);g.add(p);}
  const back=new THREE.Mesh(new THREE.BoxGeometry(W,H,.08),M.hdpe);back.position.set(0,Y,-L/2+.04);g.add(back);
  const front=new THREE.Mesh(new THREE.BoxGeometry(W,H,.1),M.hdpe);front.position.set(0,Y,L/2-.05);g.add(front);
  const wg=new THREE.CylinderGeometry(.24,.24,.14,seg);
  for(const s of [-1,1])for(const z of [-.55,.55]){const w=new THREE.Mesh(wg,M.rubber);w.rotation.z=Math.PI/2;w.position.set(s*(W/2+.08),.24,z);g.add(w);}
  const mast=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,.2,12),M.steel);mast.position.set(0,Y+H/2+.1,L/2-.25);g.add(mast);
  const disc=new THREE.Group();
  const plate=new THREE.Mesh(new THREE.CylinderGeometry(.62,.62,.05,seg*2),M.disc);disc.add(plate);
  const tooth=new THREE.BoxGeometry(.22,.07,.12);
  for(const a of [0,Math.PI]){const t=new THREE.Mesh(tooth,M.steel);t.position.set(Math.cos(a)*.62,0,Math.sin(a)*.62);t.rotation.y=-a;disc.add(t);}
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,.09,16),M.alu);disc.add(hub);
  disc.position.set(0,Y+H/2+.21,L/2-.25);g.add(disc);
  if(!lite){SURF.tile=0.09*2.2/0.27*0.6;g.updateMatrixWorld(true);g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(o.material!==M.disc)uvProject(o.geometry,o.matrixWorld);}});}   /* its grain at about the bots' density (it is drawn at 2.2 units a bot) */
  g.userData={disc,placeholder:true};
  return g;
}
