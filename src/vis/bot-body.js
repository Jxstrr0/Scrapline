/* ---- vis/bot-body.js: the body's shape. The Blender shells for the body styles and the scrap frame, and the geometry that
   cuts a weapon bay out of a body (the outline maths, the sleeve, the dome). Called by buildBot (vis/bot.js), which draws
   the plain box, its plates and the coded shapes. Models: models/bot-shells.glb. ---- */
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
  else if(body==="dome"){U("dome_shell",topMat,topKey);U("dome_bolts",M.steel,topKey);}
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
