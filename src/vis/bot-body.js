/* ---- vis/bot-body.js: the body's shape. The Blender shells for the body styles and the scrap frame, and the geometry that
   cuts a weapon bay out of a body (the outline maths, the sleeve, the dome). The shaped hull most bots wear (HULL, hullBody: the plain
   box with cut corners, sloped edges and open wheels, by class and material). Called by buildBot (vis/bot.js), which draws
   the coded shapes. Models: models/bot-shells.glb. ---- */
/* ---- Full and Ultra: the Blender shells (models/bot-shells.glb, tools/blender-bot-shells.py; loaded by botShells in
   vis/props.js) in place of the coded body shapes above. Each piece is modelled in a unit body (x the width, z the length,
   front at -z, y in chassis heights from the top of the box) and stretched to this bot; the game's materials go on, and
   each piece carries the part key of the face it covers, so damage greys it as it does the coded shape. Lite never loads
   them; until they arrive (or if they fail) the coded shapes stand in. ---- */
const SHELL_TOPS={wedge:1,dome:1,pancake:1,invert:1};   // bodies whose shell is the top (the rest add to the flat top)
/* how far a shell's lid stands above the box top, in chassis heights, for the stripe and the sponsor patch */
const SHELL_LID={pancake:.12,invert:.09};   // the wedge lid's plate is .07 thick over its slope
const SHELL_VAR={wedge_top:1,wedge_bolts:1,dome_shell:1,dome_bolts:1,pancake_lid:1,pancake_bolts:1,invert_plate:1,invert_bolts:1};   // pieces with slotted variants
function shellAdd(g,S,name,mat,part,x,y,z,sx,sy,sz){const s=S.getObjectByName(name);if(!s)return null;const o=s.clone();
  /* each piece's geometry is copied for this bot, so uvProject can give it this bot's UVs (the shared file's stays as loaded;
     the copy gets its own userData, since r128's clone shares it and uvProject marks it done there) */
  o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.traverse(m=>{if(m.isMesh){m.material=mat;const ge=m.geometry.clone();ge.userData={};m.geometry=ge;if(part)m.userData.part=part;
    /* the copy's positions as plain floats: r128's raycast and bounds read a quantized attribute's raw integers (vis/wear.js
       casts at the bot to place a scar) */
    const P=ge.attributes.position;if(P&&P.normalized){const f=new Float32Array(P.count*3);for(let i=0;i<P.count;i++){f[i*3]=attrGet(P,i,0);f[i*3+1]=attrGet(P,i,1);f[i*3+2]=attrGet(P,i,2);}
      ge.setAttribute("position",new THREE.BufferAttribute(f,3));ge.computeBoundingSphere();ge.computeBoundingBox();}}});g.add(o);return o;}
function shellBody(g,S,body,k){const {M,cx,cy,H,clr,bodyH,Wd,L,hw,hl,len,tt,topKey,topMat,sideMat,sideKey}=k;
  const vn=(n,v)=>v&&SHELL_VAR[n]?n+"__"+v:n;   // a slotted piece for a weapon bay (shellVariant)
  const U=(name,mat,part)=>shellAdd(g,S,vn(name,k.sv),mat,part,-cx,H,cy,Wd,bodyH,L);   // a piece over the whole body
  if(body==="wedge"){U("wedge_top",topMat,topKey);U("wedge_bolts",M.steel,topKey);
    U("wedge_cheek_l",sideMat("left"),sideKey("left"));U("wedge_cheek_r",sideMat("right"),sideKey("right"));}
  else if(body==="dome"){const l=k.domeL;for(const [n,m] of [["dome_shell",topMat],["dome_bolts",M.steel]])shellAdd(g,S,vn(n,k.sv),m,topKey,-cx,H,cy,Wd,bodyH,l);}
  else if(body==="pancake"){U("pancake_lid",topMat,topKey);U("pancake_bolts",M.steel,topKey);}
  else if(body==="invert"){U("invert_plate",topMat,topKey);U("invert_bolts",M.steel,topKey);   /* and the same plate mirrored underneath */
    const dn=-Math.min(bodyH,clr*0.8/0.14);   // no deeper than most of the clearance, so it never shows through the floor
    shellAdd(g,S,vn("invert_plate",k.svb),topMat,"chassis",-cx,clr,cy,Wd,dn,L);shellAdd(g,S,vn("invert_bolts",k.svb),M.steel,"chassis",-cx,clr,cy,Wd,dn,L);}
  else if(body==="slab"){for(const s of ["left","right"]){const n=s==="left"?"l":"r";U("slab_skirt_"+n,sideMat(s),sideKey(s));U("slab_bolts_"+n,M.steel,sideKey(s));}
    const gs=0.024*len;for(const mx of [-1,1])for(const mz of [-1,1])shellAdd(g,S,"slab_guard",M.steel,"chassis",mx*hw-cx,clr,cy+mz*hl,mx*gs,bodyH,mz*gs);}
  else if(body==="scrap")scrapFrame(g,S,k);}
/* ---- the scrap frame (0.1.48.1: one frame for every tier, and it makes room): tubes along the top edges, posts up the
   corners, welds at the joints and a brace over the top. Full and Ultra use the Blender tube and weld, Lite plain
   cylinders. k.fr says what is in the way: gap, the stretch of the front rail a weapon's bay opens through (the rail stops
   either side of it); over, something works above the deck (an arm, a flipper's plate, a disc standing in its slot), so the
   X brace gives way to one bar across the back; none, a shell spinner covers the lot; noPosts, a ring runs round the corners ---- */
function scrapFrame(g,S,k){const {M,cx,cy,H,clr,hw,hl,len,tt,L}=k,fr=k.fr||{};if(fr.none)return;
  const r=0.0035*len,yT=H+tt+r,up=new THREE.Vector3(0,1,0),cg=S?null:new THREE.CylinderGeometry(1,1,1,5);
  const tube=(x0,y0,z0,x1,y1,z1)=>{const d=new THREE.Vector3(x1-x0,y1-y0,z1-z0),l=d.length();if(l<r*2)return;
    let o=S?shellAdd(g,S,"scrap_tube",M.steel,"chassis",(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,r,l,r):null;
    if(!o){o=new THREE.Mesh(cg||new THREE.CylinderGeometry(1,1,1,5),M.steel);o.position.set((x0+x1)/2,(y0+y1)/2,(z0+z1)/2);o.scale.set(r,l,r);o.userData.part="chassis";g.add(o);}
    o.quaternion.setFromUnitVectors(up,d.normalize());};
  const weld=(x,y,z,a,b)=>{if(S)shellAdd(g,S,"scrap_weld",M.steel,"chassis",x,y,z,r*a,r*b,r*a);};
  const X=[-(hw+r)-cx,(hw+r)-cx],Z=[cy-(hl+r),cy+(hl+r)];   /* Z[0] is the front edge (mesh z runs backwards) */
  for(const x of X){tube(x,yT,Z[0],x,yT,Z[1]);if(!fr.noPosts)for(const z of Z)tube(x,clr,z,x,yT,z);}
  tube(X[0],yT,Z[1],X[1],yT,Z[1]);
  if(fr.gap){const m=r*3,a=fr.gap[0]-m-cx,b=fr.gap[1]+m-cx;   /* the front rail, either side of the bay, each end closed with a weld */
    if(a>X[0]+r*4){tube(X[0],yT,Z[0],a,yT,Z[0]);weld(a,yT,Z[0],1.3,1.3);}if(b<X[1]-r*4){tube(b,yT,Z[0],X[1],yT,Z[0]);weld(b,yT,Z[0],1.3,1.3);}}
  else tube(X[0],yT,Z[0],X[1],yT,Z[0]);
  if(fr.over){const z=cy+L*0.36;tube(X[0],yT,z,X[1],yT,z);for(const x of X)weld(x,yT,z,1.5,1.5);}   /* one bar across the back, clear of the weapon */
  else if(S||fr.cross){tube(X[0],yT+r,Z[0],X[1],yT+r,Z[1]);tube(X[1],yT+r*1.2,Z[0],X[0],yT+r*1.2,Z[1]);weld(-cx,yT+r*1.1,cy,1.5,1.2);}
  for(const x of X)for(const z of Z)weld(x,yT,z,1.7,1.7);}

/* ---- the hull (the 0.1.78 visual pass): the plain box, which most bots wear, the invertible, and what is under a dome, a
   saucer and a two-wheel drum (HULLED). Every tier, in code. The sim's box is the outline;
   inside it the corners are cut, the top edges slope in (the shoulders, and the nose and tail) and the wheels stand open
   between the shoulder pieces, or under mudguards. HULL is the shape per weight class, as shares of the bot's width, length
   and height; the side plates' material changes it: sheet plastic bends round the corners of a light bot, hard plate is cut
   straight and leans further, and a big bot or an aluminium chassis shows dark corner posts.
     fx, fy  a front corner's cut across and along      bx, by  a back one's      drop  how far down the shoulders start
     nose, tail  how far the top is set back            bolt  bolt size: an ant has a few big ones, a heavyweight many small
     big     corner posts on any chassis, and this many ribs across each stretch of shoulder ---- */
const HULLED={plain:1,invert:1,dome:1,saucer:1,cylinder:1};
const HULL={
  ant:    {fx:.17,fy:.12,bx:.15,by:.1, drop:.3, nose:.03, tail:.02,bolt:1.45},
  beetle: {fx:.12,fy:.09,bx:.11,by:.07,drop:.28,nose:.035,tail:.02,bolt:1.2},
  hobby:  {fx:.13,fy:.07,bx:.08,by:.05,drop:.3, nose:.045,tail:.03,bolt:1},
  feather:{fx:.15,fy:.08,bx:.1, by:.06,drop:.32,nose:.05, tail:.03,bolt:.85,big:1},
  heavy:  {fx:.14,fy:.09,bx:.12,by:.08,drop:.34,nose:.055,tail:.04,bolt:.75,big:2}};
/* the hull's sizes for one build, in metres. k: buildBot's numbers; f shrinks the whole shape (1: as the table says), for a
   weapon bay that needs the room */
function hullSpec(b,k,f){const {cfg,L,Wd,hw,hl,len,bh,sloped,sideId,tF,tB,wheels,wr,ww,tracks,legs,bk}=k,T=HULL[cfg.cls]||HULL.beetle;
  const hard=/steel|ar500|ti/.test(sideId),soft=/hdpe|ply/.test(sideId),fr=(b.front||{}).id||"none",ba=(b.back||{}).id||"none",g=Math.max(0.0035*len,wr*0.14);
  /* the corners stop short of the wheels, and stay square where something the full width stands against them: a ramp, a plow, forks, a pusher's plate */
  const reach=legs||!wheels.length?0:tracks?0.4*L+g:Math.max.apply(null,wheels.map(p=>Math.abs(p.pos[1])))+wr+g,room=Math.max(0,hl-reach-0.014*len);
  const fq=sloped||(b.weapon.id==="none"&&!tF)||/wedgelets|forks|plow/.test(fr),bq=/rearwedge|kicker/.test(ba),q=(v,lim,no)=>{const x=Math.min(v*f,lim);return no||x<0.006*len?0:x;};
  let fy=q(T.fy*L*(hard?1.15:1),room+tF,fq),by=q(T.by*L,room+tB,bq),fx=fy?T.fx*Wd*(hard?1.2:1)*f:0,bx=by?T.bx*Wd*f:0;
  fx=Math.min(fx,fy*3);bx=Math.min(bx,by*3);
  /* shoulders as wide as the wheel wells are deep, so a tyre shows from above; narrow over a track, over a wide disc's well
     and beside a flipper's plate, where there is no room */
  const deep=ww+0.0055*len,open=!tracks&&!legs&&bk!=="well"&&deep<Wd*0.125,sw=(open?deep:bk==="well"?Wd*0.03:Wd*0.07)*(open?1:f);
  /* under a dome only a narrow edge shows; a saucer's is low and its nose and tail are round; a drum's barrel runs to both ends */
  const body=cfg.body,sau=body==="saucer",dm=sau||body==="dome",dr=body==="cylinder";
  if(sau&&!fq){fy=Math.max(k.rp,room+tF);fx=Math.max(k.rp,Wd*0.36*f);}if(sau&&!bq){by=Math.max(k.rp,room+tB);bx=Math.max(k.rp,Wd*0.36*f);}
  if(k.gap)fx=Math.min(fx,Math.max(0,hw+k.gap[0]-0.008*len),Math.max(0,hw-k.gap[1]-0.008*len));   // a cut stops short of a bay that opens at the front
  if(dm)return{fx,fy,bx,by,sw:Wd*0.05,open:false,drop:bh*(sau?0.45:0.2),nose:sloped?0:L*0.03*f,tail:L*0.03*f,n:V.tier==="lite"?2:4,ribs:0,bolt:T.bolt,fend:false};
  return{fx,fy,bx,by,sw,open:open&&wheels.length>0,drop:bh*T.drop*(hard?1.15:1)*(open?1:0.75),nose:sloped||dr?0:T.nose*L*(hard?1.4:1)*f,tail:dr?0:T.tail*L*f,
    n:soft&&!T.big?(V.tier==="lite"?2:4):1,ribs:T.big||0,bolt:T.bolt,fend:open&&hard&&/feather|heavy/.test(cfg.cls)};}
/* an outline xh to a side, yf at the front and yb at the back, its corners cut (n: how many pieces each cut is made of,
   bulging into a curve). Clockwise from the front left, like b.polygon; each point: {x, y, e: the edge that starts there,
   nx, ny: which way the hull faces there} */
function hullRing(xh,yf,yb,s){const out=[],add=(x,y,e,nx,ny)=>out.push({x,y,e,nx,ny});
  /* a corner from angle a0 (0: facing front, clockwise) through a quarter turn, its cut cx across and cy along */
  const corner=(sx,sy,cx,cy,a0,e,next)=>{const X=sx*xh,Y=sy>0?yf:yb;if(!cx||!cy){add(X,Y,next,0,0);return;}
    for(let i=0;i<=s.n;i++){const a=(a0+90*i/s.n)*Math.PI/180;add(X-sx*cx+Math.sin(a)*cx,Y-sy*cy+Math.cos(a)*cy,i<s.n?e:next,Math.sin(a),Math.cos(a));}};
  corner(1,1,s.fx,s.fy,0,"fr","right");corner(1,-1,s.bx,s.by,90,"br","back");corner(-1,-1,s.bx,s.by,180,"bl","left");corner(-1,1,s.fx,s.fy,270,"fl","front");
  return out;}
const ringPts=r=>r.map(p=>[p.x,p.y]);
/* a corner's cut on the chassis under it, t further in than the plate on it (the hull stands dx and dy proud of the chassis) */
function hullInset(fx,fy,t,dx,dy){if(!fx||!fy)return[0,0];const S=1+t*Math.hypot(1/fx,1/fy);return[Math.max(0,fx*(S-dy/fy)-dx),Math.max(0,fy*(S-dx/fx)-dy)];}
/* pieces that belong together (one plate, one material) gathered into one mesh, so a hull of thirty pieces is no more
   meshes than a box. face(key, mat) gives the gatherer; done() makes the meshes, each with its origin in its middle, where
   a battered plate turns (vis/wear.js) */
function hullFaces(g){const all=new Map();return{
  face(key,mat){const id=key+mat.uuid;let F=all.get(id);if(F)return F;F={pos:[],nor:[],mesh:new THREE.Mesh(new THREE.BufferGeometry(),mat)};F.mesh.userData.part=key;
    F.geo=(ge,x,y,z)=>{const P=ge.attributes.position,N=ge.attributes.normal,I=ge.index,n=I?I.count:P.count;for(let i=0;i<n;i++){const j=I?I.getX(i):i;F.pos.push(P.getX(j)+x,P.getY(j)+y,P.getZ(j)+z);F.nor.push(N.getX(j),N.getY(j),N.getZ(j));}ge.dispose();};
    /* a quad p q r s facing roughly n; np, nq: its own normals at the p-s and q-r edges, for a curve */
    F.quad=(p,q,r,s,n,np,nq)=>{const a=new THREE.Vector3().subVectors(q,p),c=new THREE.Vector3().subVectors(r,p),e=new THREE.Vector3().subVectors(s,p),v=a.clone().cross(c.lengthSq()>1e-14?c:e);
      if(v.lengthSq()<1e-18)v.copy(c).cross(e);if(v.lengthSq()<1e-18)return;v.normalize();const fl=v.dot(n)<0;if(fl)v.negate();const A=np||v,B=nq||v;
      const T=fl?[[p,A],[r,B],[q,B],[p,A],[s,A],[r,B]]:[[p,A],[q,B],[r,B],[p,A],[r,B],[s,A]];for(const [o,m] of T){F.pos.push(o.x,o.y,o.z);F.nor.push(m.x,m.y,m.z);}};
    all.set(id,F);return F;},
  done(){for(const F of all.values()){if(!F.pos.length)continue;const ge=F.mesh.geometry;ge.setAttribute("position",new THREE.Float32BufferAttribute(F.pos,3));ge.setAttribute("normal",new THREE.Float32BufferAttribute(F.nor,3));
      ge.computeBoundingBox();const c=ge.boundingBox.getCenter(new THREE.Vector3());ge.translate(-c.x,-c.y,-c.z);F.mesh.position.copy(c);g.add(F.mesh);}}};}
/* draws the hull: the chassis in layers round the bay, the plates, the shoulders, the top. Returns {spec, wells, ySh, keep
   (the sloped edges as [x, y, half width, half length], which the deck's fittings keep off)} or null when the bay can't be cut
   out of any version of it (buildBot then draws the square box) */
function hullBody(g,b,k){const {pal,cfg,cx,cy,H,clr,bh,L,Wd,hw,hl,len,lite,th,aMat,cm,reg,span,bay,topCut,wheels,wr,ww,tracks,tt,topKey,topMat,bolt,legs}=k;
  const proud=0.0007*len,A=b.armourMapJ||{},sd=th("left")?"left":th("right")?"right":null,sideId=sd?A[sd].id:cfg.chassis,tF=k.sloped?0:th("front"),tB=th("back");
  const tS=Math.max(th("left"),th("right"),0.002*len),xO=hw+proud,yF=hl+tF,yB=-hl-tB,e=0.0015*len;
  const xa=span?frontGap(bay,hw,hl):null;
  let s=null,core0,core1,R1,lid,c0=null,c1=null,cT=null;
  for(const f of [1,0.7,0.45,0.2,0]){s=hullSpec(b,Object.assign({sideId,tF,tB,gap:xa},k),f);const [ax,ay]=hullInset(s.fx,s.fy,tS,proud,tF),[ox,oy]=hullInset(s.bx,s.by,tS,proud,tB);
    core0=ringPts(hullRing(hw,hl,-hl,{fx:ax,fy:ay,bx:ox,by:oy,n:s.n}));core1=ringPts(hullRing(xO-s.sw-e,yF-s.nose-(tF?e:0),yB+s.tail+e,s));R1=hullRing(xO-s.sw,yF-s.nose,yB+s.tail,s);lid=ringPts(R1);
    if(!span)break;c0=polyMinus(core0,reg);c1=polyMinus(core1,reg);cT=topCut?polyMinus(lid,reg):{outline:lid,holes:[]};if(c0&&c1&&cT)break;s=null;}
  if(!s)return null;
  const ySh=H-s.drop,R0=hullRing(xO,yF,yB,s),W=hullFaces(g),v3=(x,y,z)=>new THREE.Vector3(x-cx,y,cy-z);   // v3: build x, height, build y
  const wells=legs?null:wheelWells({wheels,wr,ww,hw,hl,len,L,tracks,reg:span?reg:null,poly:core0});
  /* the chassis, in layers: the full outline up to the shoulders, set in above them, the bay out of the layers it passes through */
  const xU=xO-s.sw-e,up=wells?Object.assign({},wells,{d:wells.d-(hw-xU)}):null,C=W.face("chassis",cm);
  const ys=[clr,ySh,H].concat(span?[clr+span[0],clr+span[1]]:[]).sort((p,q)=>p-q);
  for(let i=0;i<ys.length-1;i++){const a=ys[i],z=ys[i+1],m=(a+z)/2;if(z-a<1e-5||m>H)continue;const low=m<ySh,c=span&&m>clr+span[0]&&m<clr+span[1]?(low?c0:c1):null,o=c?c.outline:low?core0:core1;
    C.geo(shapeGeo(low?wellNotch(o,wells,hw):up&&up.d>1e-4?wellNotch(o,up,xU):o,c&&c.holes,z-a,cx,cy,a),0,0,0);}
  /* each face's plate. Hard sides under a hard top wear the team's colour on the shoulders; under a dyed top they stay bare */
  const at=f=>th(f)?W.face("armour_"+f,aMat(A[f].id)):W.face("chassis",cm),hardTop=topMat!==pal.dye;
  const shMat=f=>!th(f)?W.face("chassis",cm):W.face("armour_"+f,!/^hdpe/.test(A[f].id)&&hardTop?pal.main:aMat(A[f].id));
  const posts=s.n===1&&(s.ribs>0||/alu|ti|custom/.test(cfg.chassis)),frame=()=>W.face("chassis",pal.frame);   // the posts and ribs
  const ya=clr+bh*0.02,yb=ySh-0.0008*len,cb=lite?0:0.0012*len,rb=0.0034*len*s.bolt,pitch=0.06*len*s.bolt;
  /* how high a wheel's arch opens the side: the gaps it leaves in the shoulders, [y0, y1] along the bot */
  const R=wr+Math.max(0.0035*len,wr*0.14),dz=ySh>wr?Math.sqrt(Math.max(0,R*R-(ySh-wr)*(ySh-wr))):R,gaps={left:[],right:[]};
  if(!legs&&2*wr>ySh)for(const f of ["left","right"])gaps[f]=tracks?[[-0.4*L+wr-dz,0.4*L-wr+dz]]:wheels.filter(p=>(p.pos[0]<0)===(f==="left")).map(p=>[p.pos[1]-dz,p.pos[1]+dz]).sort((p,q)=>p[0]-q[0]);
  /* the stretches of a0..a1 the gaps leave, none shorter than a bolt is wide */
  const rest=(a0,a1,G)=>{const out=[];let a=a0;for(const q of G.concat([[a1,a1]])){if(Math.min(q[0],a1)-a>rb*2)out.push([a,Math.min(q[0],a1)]);a=Math.max(a,q[1]);}return out;};
  const rowX=(F,x0,x1,y,z,ax)=>{const n=Math.max(1,Math.round((x1-x0-rb*5)/pitch));if(x1-x0<rb*5)return;for(let i=0;i<=n;i++)bolt(F.mesh,"dt_hex",x0+rb*2.5+(x1-x0-rb*5)*i/n-cx,y,z,rb,ax);};
  /* the front and back plates, up to the shoulders; the front one parts round a bay */
  const plate=(f,x0,x1,y0,y1)=>{const t=f==="front"?tF:tB,w=x1-x0,h=y1-y0,sg=f==="front"?-1:1,z=f==="front"?cy-hl-t/2:cy+hl+t/2;if(!t||w<1e-4||h<1e-4)return;
    const F=at(f);F.geo(plateGeo(w,h,t,cb),(x0+x1)/2-cx,(y0+y1)/2,z);if(h>rb*7)for(const y of [y0+rb*2.4,y1-rb*2.4])rowX(F,x0,x1,y,z+sg*t/2,sg<0?"-z":"+z");else if(h>rb*2.4)rowX(F,x0,x1,(y0+y1)/2,z+sg*t/2,sg<0?"-z":"+z");};
  const fw=xO-s.fx,split=xa&&clr+span[1]>ySh;
  if(xa){plate("front",-fw,xa[0],ya,yb);plate("front",xa[1],fw,ya,yb);plate("front",xa[0],xa[1],ya,Math.min(yb,clr+span[0]));plate("front",xa[0],xa[1],Math.max(ya,clr+span[1]),yb);}
  else plate("front",-fw,fw,ya,yb);
  plate("back",-xO+s.bx,xO-s.bx,ya,yb);
  /* the side plates, with the wheel arches cut out */
  for(const f of ["left","right"])if(th(f)){const sg=f==="left"?-1:1,F=at(f),t=th(f),z0=cy-(yF-s.fy-(s.fy?0:tF)),z1=cy-(yB+s.by+(s.by?0:tB)),w=wells&&wells[f],ar=w&&w.length?wellArch(w,wells,wr,cy,ya,yb):null;
    F.geo(sidePlateGeo(z0,z1,ya,yb,t,sg,ar?ar.h:()=>-1,ar?ar.cuts:[],0,lite?6:12),sg*xO-cx,0,0);
    const n=Math.max(1,Math.round((z1-z0)/pitch));for(let i=0;i<=n;i++){const z=z0+rb*2.5+(z1-z0-rb*5)*i/n,h=ar?Math.max(ar.h(z-rb*2),ar.h(z),ar.h(z+rb*2)):-1;
      if(h<yb-rb*5)bolt(F.mesh,"dt_hex",sg*xO-cx,yb-rb*2.4,z,rb,sg<0?"-x":"+x");if(h<ya&&yb-ya>rb*8)bolt(F.mesh,"dt_hex",sg*xO-cx,ya+rb*2.4,z,rb,sg<0?"-x":"+x");}}
  /* the sloped edges and the corners, round the ring. A slope is a solid rail: its face and its two ends */
  const slope=(F,p,q,p1,q1,ends,np,nq)=>{const n=new THREE.Vector3(p.y-q.y,0,p.x-q.x).normalize();if(n.x*(p.x+q.x)-n.z*(p.y+q.y)<0)n.negate();n.y=0.6;   // outwards and up
    const a=v3(p.x,ySh,p.y),c=v3(q.x,ySh,q.y),d=v3(q1.x,H,q1.y),h=v3(p1.x,H,p1.y);F.quad(a,c,d,h,n,np,nq);
    if(ends)for(const [lo,hi,s0] of [[a,h,a.clone().sub(c)],[c,d,c.clone().sub(a)]])F.quad(lo,hi,new THREE.Vector3(hi.x,ySh,hi.z),lo,s0);};
  /* a rib: a fin standing on a shoulder at y (sg: -1 left, 1 right), its outer corner cut, inside the box */
  const rib=(sg,y)=>{const F=frame(),w=0.0022*len,hy=H-s.drop*0.12,pr=[[xO,ySh],[xO-s.sw*0.09,ySh+s.drop*0.45],[xO-s.sw*0.65,hy],[xO-s.sw,hy]],at3=(o,d)=>v3(o[0]*sg,o[1],y+d*w);
    for(const d of [-1,1])F.quad(at3(pr[0],d),at3(pr[1],d),at3(pr[2],d),at3(pr[3],d),new THREE.Vector3(0,0,-d));
    for(let i=0;i<3;i++)F.quad(at3(pr[i],-1),at3(pr[i],1),at3(pr[i+1],1),at3(pr[i+1],-1),new THREE.Vector3(sg,0.8,0));};
  const lerp=(p,q,u)=>({x:p.x+(q.x-p.x)*u,y:p.y+(q.y-p.y)*u}),N=R0.length;
  for(let i=0;i<N;i++){const p=R0[i],q=R0[(i+1)%N],p1=R1[i],q1=R1[(i+1)%N],E=p.e;
    if(E==="front"){if(!s.nose&&!tF)continue;const F=shMat("front"),up1=x=>({x:x===p.x?p1.x:x===q.x?q1.x:x,y:p1.y});   // the nose, in one piece or either side of the bay
      for(const [a,c] of split?rest(p.x,q.x,[xa]):[[p.x,q.x]])slope(F,{x:a,y:p.y},{x:c,y:p.y},up1(a),up1(c),split);
      /* the stripe runs on down the nose */
      if(!split&&s.nose>0&&k.stripe){const h=Wd*0.14,o=0.0006*len,F2=W.face(th("front")?"armour_front":"chassis",topMat===pal.dye&&at("front").mesh.material===pal.dye?pal.accent:pal.main);slope(F2,{x:-h,y:p.y+o},{x:h,y:p.y+o},{x:-h,y:p1.y+o},{x:h,y:p1.y+o},false);}}
    else if(E==="back")slope(shMat("back"),p,q,p1,q1,false);
    else if(E==="left"||E==="right"){const F=shMat(E),lo=Math.min(p.y,q.y),hi=Math.max(p.y,q.y),l1=Math.min(p1.y,q1.y),h1=Math.max(p1.y,q1.y),sg=E==="left"?-1:1,G=gaps[E];
      for(const [a,c] of rest(lo,hi,G)){slope(F,{x:p.x,y:a},{x:p.x,y:c},{x:p1.x,y:a===lo?l1:Math.min(a,h1)},{x:p1.x,y:c===hi?h1:Math.max(c,l1)},G.length>0);
        if(s.ribs&&c-a>0.05*len)for(let j=1;j<=s.ribs;j++)rib(sg,a+(c-a)*j/(s.ribs+1));}}
    else{const f=E[1]==="l"?"left":"right",up2=o=>new THREE.Vector3(o.nx,0,-o.ny).normalize(),sl=o=>{const m=up2(o);m.y=s.sw/s.drop;return m.normalize();},cur=s.n>1;
      const F=posts?frame():at(f),F2=posts?F:shMat(f),n=new THREE.Vector3(p.nx+q.nx,0,-(p.ny+q.ny));
      F.quad(v3(p.x,ya,p.y),v3(q.x,ya,q.y),v3(q.x,yb,q.y),v3(p.x,yb,p.y),n,cur?up2(p):null,cur?up2(q):null);
      slope(F2,p,q,p1,q1,false,cur?sl(p):null,cur?sl(q):null);}}
  /* the top plate: the hull's outline set in, its bolts round the edge clear of an open bay */
  if(k.top){const T=W.face(topKey,k.lidMat),c=cT||{outline:lid,holes:[]};T.geo(shapeGeo(c.outline,c.holes,tt,cx,cy,H,lite?0:Math.min(tt*0.4,0.0016*len)),0,0,0);
    if(!k.allRound){const r=0.003*len*s.bolt,ins=r*2.8,I=hullRing(xO-s.sw-ins,yF-s.nose-ins,yB+s.tail+ins,s),step=0.05*len*s.bolt;
      for(let i=0;i<I.length;i++){const p=I[i],q=I[(i+1)%I.length],l=Math.hypot(q.x-p.x,q.y-p.y);if(l<step*0.45)continue;const n=Math.max(1,Math.round(l/step));
        for(let j=0;j<n;j++){const m=lerp(p,q,j/n);if(topCut&&reg&&rectHitsPoly(m.x-r*2,m.y-r*2,m.x+r*2,m.y+r*2,reg))continue;bolt(T.mesh,"dt_bolt",m.x-cx,H+tt,cy-m.y,r,"+y");}}}}
  W.done();
  const kx=s.sw-0.009*len,keep=kx>0?[-1,1].map(q=>[q*(hw-kx/2),0,kx/2,hl]):[];if(s.nose)keep.push([0,hl-s.nose/2,hw,s.nose/2]);keep.push([0,-hl+s.tail/2,hw,s.tail/2]);
  return{s,wells,ySh,keep,lid:k.top?tt:0};}

/* ---- weapon bays (0.1.15.3, Kelbo: real bays). Polygons are in build coords (m, +y forward) like b.polygon. ---- */
/* the bay's outline as a polygon, its edges on the body's outline pushed out by e so a cut there opens cleanly */
function bayRegion(bay,hw,hl,e,seg){if(bay.circle){const c=bay.circle,n=Math.max(24,seg);
    return Array.from({length:n},(_,i)=>{const a=-i*2*Math.PI/n;return[c.x+Math.cos(a)*c.r,c.y+Math.sin(a)*c.r];});}
  let [x0,y0,x1,y1]=bay.rect;const at=(v,w)=>Math.abs(v-w)<1e-6;
  if(at(x0,-hw))x0-=e;if(at(x1,hw))x1+=e;if(at(y0,-hl))y0-=e;if(at(y1,hl))y1+=e;
  return[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];}
/* where the bay meets the front edge: [x0, x1], or null */
function frontGap(bay,hw,hl){let r=null;if(bay.circle){const c=bay.circle,d=hl-c.y;if(c.r>d){const h=Math.sqrt(c.r*c.r-d*d);r=[c.x-h,c.x+h];}}
  else if(bay.rect[3]>=hl-1e-6)r=[bay.rect[0],bay.rect[2]];
  return r?[Math.max(-hw,r[0]),Math.min(hw,r[1])]:null;}
function rectPts(w,l){return[[-w/2,-l/2],[w/2,-l/2],[w/2,l/2],[-w/2,l/2]];}
function inPoly(p,poly){let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];
  if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;}
function segX(a,b,c,d){const rx=b[0]-a[0],ry=b[1]-a[1],sx=d[0]-c[0],sy=d[1]-c[1],den=rx*sy-ry*sx;if(Math.abs(den)<1e-14)return null;
  const t=((c[0]-a[0])*sy-(c[1]-a[1])*sx)/den,u=((c[0]-a[0])*ry-(c[1]-a[1])*rx)/den;return t>=0&&t<1&&u>=0&&u<1?t:null;}
function nearOnPoly(p,poly){let best=null,bd=1e9;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],dx=b[0]-a[0],dy=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1))),q=[a[0]+dx*t,a[1]+dy*t],d=Math.hypot(p[0]-q[0],p[1]-q[1]);
  if(d<bd){bd=d;best=q;}}return best;}
/* a convex outline minus a bay: {outline, holes}. A bay inside it is a hole; one that crosses its edge once (in and out
   again) is a notch, its own edges that lie inside the outline taking the place of the outline's edge there. null if the
   two cross in some other way (then nothing is cut) */
function polyMinus(poly,reg){const pts=[];
  for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];pts.push({p:a});const xs=[];
    for(let j=0;j<reg.length;j++){const t=segX(a,b,reg[j],reg[(j+1)%reg.length]);if(t!=null)xs.push({t,j});}
    xs.sort((m,n)=>m.t-n.t);for(const x of xs)pts.push({p:[a[0]+(b[0]-a[0])*x.t,a[1]+(b[1]-a[1])*x.t],j:x.j});}
  const X=[];pts.forEach((q,i)=>{if(q.j!=null)X.push(i);});
  if(!X.length)return reg.every(p=>inPoly(p,poly))?{outline:poly,holes:[reg]}:poly.every(p=>!inPoly(p,reg))?{outline:poly,holes:[]}:null;
  if(X.length!==2)return null;const n=pts.length,mid=(i)=>{const a=pts[i].p,b=pts[(i+1)%n].p;return[(a[0]+b[0])/2,(a[1]+b[1])/2];};
  const ent=inPoly(mid(X[0]),reg)?X[0]:X[1],ex=ent===X[0]?X[1]:X[0],out=[];
  for(let i=ex;;i=(i+1)%n){out.push(pts[i].p);if(i===ent)break;}   /* the outline from where it leaves the bay round to where it enters */
  const m=reg.length,je=pts[ent].j,jx=pts[ex].j,fw=[],bw=[];   /* then the bay's own edge back, whichever way runs inside */
  for(let j=(je+1)%m;;j=(j+1)%m){if(j===(jx+1)%m)break;fw.push(reg[j]);if(fw.length>m)break;}
  for(let j=je;;j=(j-1+m)%m){if(j===jx)break;bw.push(reg[j]);if(bw.length>m)break;}
  const ok=a=>a.length<=m&&a.every(p=>inPoly(p,poly));return{outline:out.concat(ok(fw)?fw:ok(bw)?bw:[]),holes:[]};}
/* an outline (minus holes) extruded straight up by depth, in mesh coords: x - ox, -(y - oy), from height y0 */
function shapeGeo(outline,holes,depth,ox,oy,y0,bev){const V2=p=>new THREE.Vector2(p[0]-ox,p[1]-oy);
  const area=q=>q.reduce((s,p,i)=>{const n=q[(i+1)%q.length];return s+p[0]*n[1]-n[0]*p[1];},0),wind=(q,ccw)=>(area(q)>0)===ccw?q:q.slice().reverse();
  const sh=new THREE.Shape(wind(outline,true).map(V2));   /* the outline one way round and its holes the other, as three.js wants */
  for(const h of holes||[])sh.holes.push(new THREE.Path(wind(h,false).map(V2)));
  /* bev: a chamfer of that size round the top and bottom edges, inside the outline (the plate keeps its size) */
  const e=bev>0&&depth>bev*2.2?new THREE.ExtrudeGeometry(sh,{depth:depth-2*bev,bevelEnabled:true,bevelThickness:bev,bevelSize:bev,bevelOffset:-bev,bevelSegments:1,curveSegments:1})
    :new THREE.ExtrudeGeometry(sh,{depth,bevelEnabled:false,curveSegments:1});if(bev>0&&depth>bev*2.2)e.translate(0,0,bev);
  e.rotateX(-Math.PI/2);if(y0)e.translate(0,y0,0);return e;}
function shellGeoLocal(outline,holes,depth){return shapeGeo(outline,holes,depth,0,0,0);}
/* the bay's walls under a raised top (a wedge lid, a dome), from the floor up to the top's height there, so you can't see
   into the hollow under it: both faces, so the shared materials stay single-sided */
function sleeve(g,reg,cx,cy,L,top,floor,inside,mat,part){const pos=[],n=reg.length,V3=(p,y)=>[p[0]-cx,y,cy-p[1]];
  for(let i=0;i<n;i++){const a=reg[i],c=reg[(i+1)%n],k=Math.max(1,Math.ceil(Math.hypot(c[0]-a[0],c[1]-a[1])/(L/16)));
    for(let j=0;j<k;j++){const p=[a[0]+(c[0]-a[0])*j/k,a[1]+(c[1]-a[1])*j/k],q=[a[0]+(c[0]-a[0])*(j+1)/k,a[1]+(c[1]-a[1])*(j+1)/k];
      if(!inside([(p[0]+q[0])/2,(p[1]+q[1])/2]))continue;const tp=top(p),tq=top(q);if(tp<=floor&&tq<=floor)continue;
      const p0=V3(p,floor),q0=V3(q,floor),p1=V3(p,Math.max(floor,tp)),q1=V3(q,Math.max(floor,tq));
      pos.push(...p0,...q0,...q1,...p0,...q1,...p1,...p0,...q1,...q0,...p0,...p1,...q1);}}
  if(!pos.length)return null;const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));geo.computeVertexNormals();
  const m=new THREE.Mesh(geo,mat);if(part)m.userData.part=part;g.add(m);return m;}
/* the dome as a height field over its ellipse (semi-axes a, c) with the bay cut out: a grid whose points outside the
   ellipse or inside the bay are pulled onto the nearest edge, so the cut is clean at any grid size */
function domeGeo(a,c,h,reg,cx,cy,n){const pos=[],out=[],idx=[];
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){let p=[-a+2*a*i/n,-c+2*c*j/n],o=false;const r=Math.hypot(p[0]/a,p[1]/c);
    if(r>1){p=[p[0]/r,p[1]/r];o=true;}if(inPoly(p,reg)){p=nearOnPoly(p,reg);o=true;}
    pos.push(p[0]-cx,h(p),cy-p[1]);out.push(o);}
  const P2=k=>[pos[k*3]+cx,cy-pos[k*3+2]];
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const v00=j*(n+1)+i,v10=v00+1,v01=v00+n+1,v11=v01+1;
    for(const t of [[v00,v10,v11],[v00,v11,v01]]){if(out[t[0]]&&out[t[1]]&&out[t[2]])continue;
      const A=P2(t[0]),B=P2(t[1]),C=P2(t[2]),m=[(A[0]+B[0]+C[0])/3,(A[1]+B[1]+C[1])/3];if(inPoly(m,reg))continue;idx.push(t[0],t[1],t[2]);}}
  const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals();return geo;}
/* the slotted shell made for this bay (tools/blender-bot-shells.py: <piece>__<variant>_<A|B>, A cut for ant, beetle
   and heavy proportions, B for hobby and feather). Each is matched on the bay's unit-body rect [half width, back edge],
   so a weapon moved off its default place in the layout finds none. Returns {top, bottom} suffixes (null: the plain
   piece), or null when the shells have no piece for this bay */
const SHELL_BAYS={slot:[[.058,-.139],[.058,-.194]],pocket:[[.267,-.289],[.267,-.317]],well:[[.442,-.039],[.442,-.094]],under:[[.353,-.181],[.353,-.209]],
  hammer:[[.25,.187],[.167,.187]],flip:[[.47,.08],[.47,.08]],lift:[[.25,-.167],[.167,-.278]],crush:[[.25,0],[.167,-.167]]};
const SHELL_PIECE={wedge:"wedge_top",dome:"dome_shell",pancake:"pancake_lid",invert:"invert_plate"};
function shellVariant(bay,w,body){if(!bay)return{top:null,bottom:null};const u=bay.u;if(!u||!u.rect)return null;
  const v=bay.kind==="deck"?{hammer:"hammer",flipper:"flip",lifter:"lift",grabber:"lift",crusher:"crush"}[w.type]:{slot:"slot",pocket:"pocket",well:"well",underwell:"under"}[bay.kind];
  if(!v||!SHELL_BAYS[v])return null;const R=u.rect,hwU=(R[2]-R[0])/2;
  if(Math.abs(R[0]+R[2])>0.01||Math.abs(R[1]+0.5)>0.01)return null;
  const set=SHELL_BAYS[v].findIndex(q=>Math.abs(q[0]-hwU)<0.025&&Math.abs(q[1]-R[3])<0.025);if(set<0)return null;
  const sfx=v+"_"+(set?"B":"A"),S=botShells(),has=n=>!!(S&&S.getObjectByName(SHELL_PIECE[body]+"__"+n));
  const r=v==="under"?{top:null,bottom:body==="invert"?sfx:null}:{top:sfx,bottom:body==="invert"&&bay.openBelow&&(v==="slot"||v==="pocket")?sfx:null};
  return(r.top&&!has(r.top))||(r.bottom&&!has(r.bottom))?null:r;}
