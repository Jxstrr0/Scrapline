/* ---- vis/bot-deck.js: what stands on a bot's top deck, and the detail kit's helpers. buildDeck (called by buildBot, vis/bot.js)
   puts the fittings on, and they say what is inside: a motor over each drive pod (a finned can, an outrunner or a gearbox,
   by the drive), the battery's hatch (the bare pack when there is no top plate), a vent or the cooling fan, the power
   light, the removable link, and lifting handles from hobbyweight up. deckPlan keeps the deck's parts off each other: it knows
   what is already there (the weapon's bay, the stripe and badge, the sponsor's patch, the wheel guards) and
   take(x, y, w, l) claims a free place, or says no. Looks only: nothing here weighs anything or can be hit on its own, so
   a deck part carries the part key of the plate it stands on (topKey) and goes grey, tilts and falls with it.
   Models: models/bot-detail.glb, and models/bot-deck.glb through botDeck() (vis/props.js). ---- */
/* the free places on a deck, in build coords (m, +y forward). free: a box w wide and l long, its middle at (x, y), pad clear
   all round (metres), is on the deck, inside its row of edge bolts, and clear of the rest; take: the same, and claims it */
function deckPlan(k){const {b,Wd,L,hl,len,cy,body,reg,raisedCut,guards,spOn,spz,spd,ys0,ys1}=k,used=[[-Wd*0.2,ys0,Wd*0.2,ys1]],wT=b.weapon.type,mx=b.weapon.mountM?b.weapon.mountM[0]:0;
  if(spOn)used.push([-Wd*0.3,-(spz+spd/2)*L,Wd*0.3,-(spz-spd/2)*L]);
  for(const q of guards)used.push([q[0]-q[2],q[1]-q[3],q[0]+q[2],q[1]+q[3]]);
  /* what buildWeapon lays on the deck afterwards (vis/bot-arms.js): the ram or the tank along it, a hammer's motor beside its
     tower, and the shaft a lifter's or a grabber's arms turn on, which lies right across the front in its two towers */
  if(wT==="spear"||wT==="flame")used.push([mx-0.016*len,-0.08*L,mx+0.016*len,hl]);
  if(wT==="hammer")used.push([0,cy-hl*0.3-0.014*len,0.05*len,cy-hl*0.3+0.014*len]);
  if(wT==="lifter"||wT==="grabber")used.push([-Wd*0.5,hl-0.07*len,Wd*0.5,hl]);
  /* a swerve pod's gears stand up through the deck over each wheel (vis/bot-wheels.js). They
     hold its motor too, so such a bot often has no room or need for the others */
  if(b.wheelbase&&b.wheelbase.id==="swerve")for(const p of b.parts)if(/^wheel\d/.test(p.key)){const s=p.pos[0]<0?-1:1,r=0.024*len;used.push([Math.min(s*Wd*0.3,s*Wd*0.5),p.pos[1]-r,Math.max(s*Wd*0.3,s*Wd*0.5),p.pos[1]+r]);}
  /* a scrap frame's brace (scrapFrame, vis/bot-body.js): a bar across the back when something works above the deck, else an X */
  if(body==="scrap"){if(raisedCut||/^(hammer|crusher|flipper|grabber|saw)$/.test(wT))used.push([-Wd*0.5,-0.36*L-0.006*len,Wd*0.5,-0.36*L+0.006*len]);
    else for(let i=0;i<=24;i++)for(const s of [-1,1]){const t=i/12-1,r=0.007*len;used.push([s*t*Wd/2-r,t*L/2-r,s*t*Wd/2+r,t*L/2+r]);}}
  const ex=Wd*0.49-0.0108*len,ey=L*0.49-0.0108*len;
  const at=(x,y,w,l,pad)=>{const p=pad==null?0.002*len:pad;return[x-w/2-p,y-l/2-p,x+w/2+p,y+l/2+p];};
  /* an arm's deck (bayOf, sim/build.js) is only a cut in a raised top. On a flat one the arm swings over the stripe, so that is
     all it keeps: a flipper's plate still needs the lot */
  const arm=reg&&b.bay.kind==="deck"&&wT!=="flipper"&&!/^(wedge|dome|saucer|pancake|invert)$/.test(body),rg=arm?reg.map(p=>[Math.max(-Wd*0.17,Math.min(Wd*0.17,p[0])),p[1]]):reg;
  const free=(x,y,w,l,pad)=>{const R=at(x,y,w,l,pad),e=0.006*len;
    if(x-w/2<-ex||x+w/2>ex||y-l/2<-ey||y+l/2>ey)return false;
    if(reg&&raisedCut&&rectHitsPoly(R[0]-e,R[1]-e,R[2]+e,R[3]+e,rg))return false;
    return!used.some(u=>R[0]<u[2]&&R[2]>u[0]&&R[1]<u[3]&&R[3]>u[1]);};
  /* the strip left beside the stripe: its middle, and its width without the pads. A hull's sloped edges and the guards over the
     wheels (guards) make it narrower than the deck */
  const lx=guards.reduce((m,q)=>Math.abs(q[0])>Wd*0.2?Math.min(m,Math.abs(q[0])-q[2]):m,ex);
  return{used,lane:[(Wd*0.2+lx)/2,lx-Wd*0.2-0.0044*len],free,take(x,y,w,l,pad){if(!free(x,y,w,l,pad))return false;used.push(at(x,y,w,l,0));return true;}};}
/* the fittings: w, l their footprint in mm at beetle scale (the units of models/bot-deck.glb, tools/blender-bot-deck.py) and
   lite, the same thing in a few plain shapes, for Lite and until the file lands: [material, w, l, height, x, z, inset], a block
   with its top drawn in by the inset, or with no inset just the top face */
const DECK_FIT={
  can:{w:34,l:30,lite:[["f",34,30,1.6],["m",23,25,8.8,-2,0,5]]},
  outrun:{w:34,l:36,lite:[["f",34,36,1.6],["m",28,28,8.4,0,0,3],["c",11,11,9]]},
  gear:{w:34,l:56,lite:[["f",29,25,9,0,-12.5,2],["m",23,22,8.6,0,13,4.5]]},
  hatch:{w:34,l:50,lite:[["f",34,50,1.6],["c",27,43,2.6]]},
  pack:{w:34,l:54,lite:[["c",27,46,9,0,2,2],["f",25,5,9.6,0,-10],["f",25,5,9.6,0,14]]},
  vent:{w:34,l:40,lite:[["f",34,40,4,0,0,2.5]]},
  fan:{w:34,l:34,lite:[["f",33,33,4.6,0,0,3],["m",16,16,5.2]]},
  handle:{w:48,l:9,lite:[]},
  lamp:{w:20,l:20,lite:[["m",19,19,1.6]]},
  link:{w:30,l:20,lite:[["k",24,14,9,0,0,2]]}};
const DECK_POD={single:"can",dual:"can",brushless:"outrun",gearbox:"gear"};
function buildDeck(g,b,k){const M=V.mats,{Wd,L,H,len,cx,cy,D,lite,cfg=b.cfg,body,drop,domed,drum,wt,lid,topKey,pal,liv,team}=k,bodyH=H-Math.max(0.001,b.height.clearanceMm/1000);
  if(b.weapon.id==="shell")return;   // the shell covers it
  let u=len/1000*(drum?0.8:1),K=lite?null:botDeck(),hs=body==="invert"?0.6:1,plan=deckPlan(Object.assign({b},k)),dyed=!!(b.armourMapJ&&b.armourMapJ.top&&/^hdpe/.test(b.armourMapJ.top.id));
  const mats={f:pal.frame,m:M.alu,c:dyed?pal.trim:pal.main,k:spMat("#e3c04a")},items=[],tl=body==="wedge"?Math.atan2(drop,L*0.98):0,round=domed||drum,up=new THREE.Vector3(0,1,0);
  g.updateMatrixWorld(true);const tops=[];g.traverse(o=>{if(o.isMesh&&(o.userData.part===topKey||(round&&o.userData.part==="chassis")))tops.push(o);});
  /* a deck narrowed by its hull or its mudguards gets the fittings a size smaller, down to two thirds */
  const fit=drum?1:plan.lane[1]/(DECK_FIT.can.w*u),slim=fit>0.66;if(slim)u*=Math.min(1,fit);
  /* where a fitting stands and which way is up there: flat, on a wedge's slope, or on a curved top wherever its four corners
     and its middle lie near enough on one plane (the skirts under the fittings close what is left) */
  const rc=new THREE.Raycaster(),dn=new THREE.Vector3(0,-1,0),cast=(x,y)=>{rc.set(new THREE.Vector3(x-cx,H+bodyH*3,cy-y),dn);const h=rc.intersectObjects(tops,false);return h.length?h[0].point.clone():null;};
  const seat=(x,y,w,l)=>{if(!round)return{p:new THREE.Vector3(x-cx,tl?H-drop/2-y*Math.tan(tl)+wt:H+lid,cy-y),n:new THREE.Vector3(0,Math.cos(tl),-Math.sin(tl))};
    const q=[[-1,-1],[1,-1],[1,1],[-1,1]].map(c=>cast(x+c[0]*w/2,y+c[1]*l/2)),p=cast(x,y);if(!p||q.some(c=>!c))return null;
    const n=q[2].clone().sub(q[0]).cross(q[3].clone().sub(q[1])).normalize(),a=q[0].clone().add(q[2]).multiplyScalar(0.5),c=q[1].clone().add(q[3]).multiplyScalar(0.5);
    return n.y>0.85&&a.distanceTo(c)<0.002*len&&Math.abs(p.clone().sub(a).dot(n))<0.0024*len?{p,n}:null;};
  /* put a fitting at the first free place of ys (its middle, along the bot) at x; turned: lying along the bot */
  const put=(name,x,ys,turned)=>{const F=DECK_FIT[name],w=(turned?F.l:F.w)*u,l=(turned?F.w:F.l)*u;
    for(const y of ys){if(!plan.free(x,y,w,l))continue;const s=seat(x,y,w,l);if(!s)continue;plan.take(x,y,w,l);
      const m=new THREE.Matrix4().compose(s.p,new THREE.Quaternion().setFromUnitVectors(up,s.n),new THREE.Vector3(u,u*hs,u));
      if(turned)m.multiply(new THREE.Matrix4().makeRotationY(Math.PI/2));items.push({name,m});return y;}
    return null;};
  const near=(y,far)=>{const o=[y],st=(round?0.04:0.02)*L;for(let d=st;d<=far*L;d+=st)o.push(y-d,y+d);return o;};
  const X=drum?Wd*0.28:slim?plan.lane[0]:(Wd*0.69-0.0108*len)/2,pos=key=>{const p=b.parts.find(q=>q.key===key);return p?p.pos[1]:0;};
  for(const p of b.parts)if(/^drive\d/.test(p.key))put(DECK_POD[cfg.drive]||"can",p.pos[0]<0?-X:X,near(p.pos[1],0.16));
  put(topKey==="chassis"?"pack":"hatch",X,near(pos("battery"),0.45));
  put(cfg.electronics==="cooling"?"fan":"vent",-X,near(pos("electronics"),0.45));
  put("lamp",-X,near(-0.4*L,0.85));put("link",X,near(-0.4*L,0.85));
  if(!/^(ant|beetle)$/.test(cfg.cls)&&hs===1){   /* those are carried in one hand */
    put("handle",0,[-0.425*L]);
    const ys=near(0.36*L,0.12).filter(y=>[-X,X].every(x=>plan.free(x,y,DECK_FIT.handle.l*u,DECK_FIT.handle.w*u)));if(ys.length)for(const x of [-X,X])put("handle",x,ys,true);}
  if(!items.length)return;
  /* two meshes for the lot, a metal one and a painted one, each piece's colour in its vertices; at the top plate's own origin,
     so they tilt with the plate (vis/wear.js) */
  const at=tops.length?new THREE.Vector3().setFromMatrixPosition(tops[0].matrixWorld):new THREE.Vector3(),off=new THREE.Matrix4().makeTranslation(-at.x,-at.y,-at.z);
  const mesh=(geo,mat)=>{const m=new THREE.Mesh(geo,mat);m.position.copy(at);m.userData.part=topKey;g.add(m);return m;};let base;   // base: the mesh the light's bezel is in
  if(K&&D){const by={f:[],m:[],c:[],k:[]},sc=(m,x,y,z)=>new THREE.Matrix4().multiplyMatrices(off,m).multiply(new THREE.Matrix4().makeScale(x,y,z));
    const add=(c,S,n,m)=>by[c].push({S,n,m,col:matCol(mats[c])});
    for(const {name,m} of items){if(name==="lamp")add("m",D,"dt_lamp_base",sc(m,9.5,9,9.5));
      else if(name==="link"){add("f",D,"dt_link_base",sc(m,30,16.5,30));add("k",D,"dt_link_key",sc(m,30,16.5,30));}
      else for(const c of "fmc")if(K.getObjectByName("dk_"+name+"_"+c))add(c,K,"dk_"+name+"_"+c,sc(m,1,1,1));}
    const paint=by.c.concat(by.k);base=mesh(detailMerge(null,by.f.concat(by.m),true),deckMat(M.alu));if(paint.length)mesh(detailMerge(null,paint,true),deckMat(mats.c));}
  else base=mesh(deckBlocks(items,off,mats),deckMat());
  /* the power light's lens glows in the team's colour until the bot is knocked out (vis/arena.js puts it out). It
     hangs on its bezel's mesh, so it tilts and goes with the plate and still keeps its own colour */
  const la=items.find(i=>i.name==="lamp");
  if(la){const col=new THREE.Color(liv?parseInt(String(liv.main).slice(1),16)||0x888888:BOT_TEAM[team%BOT_TEAM.length]).convertSRGBToLinear();
    const P={color:col.clone().multiplyScalar(0.2),emissive:col,emissiveIntensity:DETAIL_LAMP},lm=lite?new THREE.MeshLambertMaterial(P):new THREE.MeshStandardMaterial(Object.assign(P,{roughness:0.25,metalness:0}));
    const ge=K&&D?detailMerge(D,[{n:"dt_lamp_lens",m:new THREE.Matrix4().makeScale(9.5,9,9.5)}],true):new THREE.ConeGeometry(6.5,7,4,1,true).translate(0,5,0);
    const m=new THREE.Mesh(ge,lm);new THREE.Matrix4().multiplyMatrices(off,la.m).decompose(m.position,m.quaternion,m.scale);m.userData={role:"lamp",own:true};base.add(m);}
}
/* a deck material: white, with the colours in the mesh's vertices. from: the surface it copies (bare metal, or the team's
   paint, which is metal for Gold and Chrome); none = the plain one. In V.spMats, so surfLand (vis/surface.js) dresses it when
   the maps land and a change of tier frees it */
function deckMat(from){const key="deck"+(from?from.userData.surf+from.metalness:"");if(V.spMats[key])return V.spMats[key];
  if(!from)return V.spMats[key]=new THREE.MeshLambertMaterial({color:0xffffff,vertexColors:true});
  const m=from.clone(),c=from.userData.col,k=Math.max(...c);m.color.setScalar(Math.max(from.color.r,from.color.g,from.color.b)/k);m.userData.col=[1,1,1];m.vertexColors=true;return V.spMats[key]=m;}
/* a material's own colour, whether or not its maps are on (surfDress brightens it to make up for them) */
function matCol(m){return m.userData.col||m.color.toArray();}
/* the fittings in plain shapes (DECK_FIT lite), one mesh for all of them */
function deckBlocks(items,off,mats){const P=[],C=[],v=new THREE.Vector3();
  for(const {name,m} of items){const mx=new THREE.Matrix4().multiplyMatrices(off,m);
    for(const [c,w,l,h,x=0,z=0,i] of DECK_FIT[name].lite){const col=matCol(mats[c]),q=[];
      for(const [y,e] of [[-2.5,0],[h,i||0]])for(const [sx,sz] of [[-1,-1],[-1,1],[1,1],[1,-1]])q.push(v.set(x+sx*(w/2-e),y,z+sz*(l/2-e)).applyMatrix4(mx).toArray());
      for(const f of [[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]].slice(0,i?5:1))for(const j of [0,1,2,0,2,3]){P.push(...q[f[j]]);C.push(...col);}}}
  const ge=new THREE.BufferGeometry();ge.setAttribute("position",new THREE.Float32BufferAttribute(P,3));ge.setAttribute("color",new THREE.Float32BufferAttribute(C,3));ge.computeVertexNormals();return ge;}

/* ---- the detail kit (0.1.41, Full / Ultra; models/bot-detail.glb, tools/blender-bot-detail.py; botDetail in vis/props.js
   loads it for every bot). Tyres and hubs go on as whole pieces (shellAdd); bolts and track links are many small copies of
   one piece, so they are merged into one mesh per plate or track section (detailMerge). Lite keeps the coded shapes. ---- */
const DETAIL_LAMP=1.5,DT_GEO={},DT_NOR={};
/* a piece's triangles as plain floats in its own unit (the file's are quantized under a child node's scale) */
function detailGeo(D,name){const key=D.uuid+name;if(DT_GEO[key])return DT_GEO[key];const s=D.getObjectByName(name);if(!s)return null;const nor=[],nm=new THREE.Matrix3();
  s.updateMatrixWorld(true);const inv=new THREE.Matrix4().copy(s.matrixWorld).invert(),out=[],v=new THREE.Vector3();
  s.traverse(m=>{if(!m.isMesh)return;const P=m.geometry.attributes.position,I=m.geometry.index,N=m.geometry.attributes.normal,mx=new THREE.Matrix4().multiplyMatrices(inv,m.matrixWorld),n=I?I.count:P.count;nm.getNormalMatrix(mx);
    for(let i=0;i<n;i++){const j=I?I.getX(i):i;v.set(attrGet(P,j,0),attrGet(P,j,1),attrGet(P,j,2)).applyMatrix4(mx);out.push(v.x,v.y,v.z);
      if(N){v.set(attrGet(N,j,0),attrGet(N,j,1),attrGet(N,j,2)).applyMatrix3(nm).normalize();nor.push(v.x,v.y,v.z);}}});
  DT_NOR[key]=nor.length===out.length?new Float32Array(nor):null;
  return DT_GEO[key]=new Float32Array(out);}
/* one geometry from many placed copies: items [{n: piece, m: Matrix4, S: its kit when not D, col: [r, g, b] for its vertices, on all of them or none}], flat shaded, or with the
   pieces' own normals (smooth) */
function detailMerge(D,items,smooth){let n=0;const src=items.map(it=>{const a=detailGeo(it.S||D,it.n);n+=a?a.length:0;return a;}),pos=new Float32Array(n),nor=smooth?new Float32Array(n):null,tint=items[0].col?new Float32Array(n):null,v=new THREE.Vector3(),nm=new THREE.Matrix3();let o=0;
  items.forEach((it,k)=>{const a=src[k];if(!a)return;if(tint)for(let i=0;i<a.length;i++)tint[o+i]=it.col[i%3];const flip=it.m.determinant()<0,N=smooth?DT_NOR[(it.S||D).uuid+it.n]:null;if(N)nm.getNormalMatrix(it.m);
    for(let i=0;i<a.length;i+=9)for(let c=0;c<3;c++){const j=i+(flip?2-c:c)*3;if(N){v.set(N[j],N[j+1],N[j+2]).applyMatrix3(nm).normalize();nor[o]=v.x;nor[o+1]=v.y;nor[o+2]=v.z;}
      v.set(a[j],a[j+1],a[j+2]).applyMatrix4(it.m);pos[o++]=v.x;pos[o++]=v.y;pos[o++]=v.z;}});
  const ge=new THREE.BufferGeometry();ge.setAttribute("position",new THREE.BufferAttribute(pos,3));if(nor)ge.setAttribute("normal",new THREE.BufferAttribute(nor,3));else ge.computeVertexNormals();
  if(tint)ge.setAttribute("color",new THREE.BufferAttribute(tint,3));return ge;}
/* the bolts buildBot collected, one steel mesh per plate: it sits at its plate's own origin and carries its part key, so
   it greys, tilts and goes with the plate (vis/wear.js turns each mesh about its origin) */
function boltMeshes(g,D,bolts){if(!D||!bolts.length)return;const by=new Map(),q=new THREE.Quaternion(),up=new THREE.Vector3(0,1,0);
  const AX={"+y":[0,1,0],"-y":[0,-1,0],"+x":[1,0,0],"-x":[-1,0,0],"+z":[0,0,1],"-z":[0,0,-1]};
  for(const b of bolts){const h=b.host,a=AX[b.ax]||AX["+y"];q.setFromUnitVectors(up,new THREE.Vector3(a[0],a[1],a[2]));
    const m=new THREE.Matrix4().compose(new THREE.Vector3(b.x-h.position.x,b.y-h.position.y,b.z-h.position.z),q.clone(),new THREE.Vector3(b.r,b.r,b.r));
    (by.get(h)||by.set(h,[]).get(h)).push({n:b.n,m});}
  for(const [h,items] of by){const m=new THREE.Mesh(detailMerge(D,items),V.mats.steel);m.position.copy(h.position);if(h.userData.part)m.userData.part=h.userData.part;g.add(m);}}
