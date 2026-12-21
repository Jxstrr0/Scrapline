/* ---- vis/bot-deck.js: what stands on a bot's top deck, and the detail kit's helpers. buildDeck (called by buildBot, vis/bot.js)
   puts the fittings on: the power light and the removable link. deckPlan keeps the deck's parts off each other: it knows
   what is already there (the weapon's bay, the stripe and badge, the sponsor's patch, the wheel guards) and
   take(x, y, w, l) claims a free place, or says no. Looks only: nothing here weighs anything or can be hit on its own, so
   a deck part carries the part key of the plate it stands on (topKey) and goes grey, tilts and falls with it.
   Models: models/bot-detail.glb, and models/bot-deck.glb through botDeck() (vis/props.js). ---- */
/* the free places on a flat deck, in build coords (m, +y forward). take: a box w wide and l long, its middle at (x, y),
   pad clear all round (metres); true and claimed when it is free and on the deck */
function deckPlan(k){const {Wd,L,len,reg,raisedCut,guards,spOn,spz,spd,ys0,ys1}=k,used=[[-Wd*0.2,ys0,Wd*0.2,ys1]];
  if(spOn)used.push([-Wd*0.3,-(spz+spd/2)*L,Wd*0.3,-(spz-spd/2)*L]);
  for(const q of guards)used.push([q[0]-q[2],q[1]-q[3],q[0]+q[2],q[1]+q[3]]);
  return{used,take(x,y,w,l,pad){const p=pad==null?0.004*len:pad,R=[x-w/2-p,y-l/2-p,x+w/2+p,y+l/2+p];
    if(R[0]<-Wd*0.49||R[2]>Wd*0.49||R[1]<-L*0.49||R[3]>L*0.49)return false;
    if(reg&&raisedCut&&rectHitsPoly(R[0],R[1],R[2],R[3],reg))return false;
    if(used.some(u=>R[0]<u[2]&&R[2]>u[0]&&R[1]<u[3]&&R[3]>u[1]))return false;
    used.push([x-w/2,y-l/2,x+w/2,y+l/2]);return true;}};}
function buildDeck(g,b,k){const M=V.mats,{Wd,L,H,len,cx,cy,D,body,drop,domed,drum,allRound,wt,lid,reg,raisedCut,spOn,spz,spd,guards,liv,team}=k;
  /* the deck fittings (0.1.41, Full / Ultra): the power light, lit in the team's colour (app/arena puts it out with the bot),
     and the removable link, either side of the stripe behind the middle. On a flat top or a wedge's slope; not on a dome,
     under an all-round weapon or where a bay opens */
  if(D&&!allRound&&!domed&&!drum){const tl=body==="wedge"?Math.atan2(drop,L*0.98):0,yf=spOn?Math.max(-0.17*L,-(spz-spd/2)*L+0.075*L):-0.17*L,fy=body==="wedge"?H-drop/2-yf*Math.tan(tl)+wt:H+lid,r=0.0075*len;
    const free=x=>!(reg&&raisedCut&&rectHitsPoly(x-r*2.2,yf-r*2.2,x+r*2.2,yf+r*2.2,reg))&&!guards.some(q=>Math.abs(q[0]-x)<q[2]+r*2.2&&Math.abs(q[1]-yf)<q[3]+r*2.2);
    const fit=x=>{const G=new THREE.Group();G.position.set(x-cx,fy,cy-yf);G.rotation.x=-tl;g.add(G);return G;};
    if(free(-0.34*Wd)){const G=fit(-0.34*Wd),col=new THREE.Color(liv?parseInt(String(liv.main).slice(1),16)||0x888888:BOT_TEAM[team%BOT_TEAM.length]).convertSRGBToLinear();
      shellAdd(G,D,"dt_lamp_base",M.steel,null,0,0,0,r,r,r);
      const lm=new THREE.MeshStandardMaterial({color:col.clone().multiplyScalar(0.2),emissive:col,emissiveIntensity:DETAIL_LAMP,roughness:0.25,metalness:0});
      const o=shellAdd(G,D,"dt_lamp_lens",lm,null,0,0,0,r,r,r);if(o)o.traverse(x=>{if(x.isMesh)x.userData={role:"lamp",own:true};});else lm.dispose();}
    if(free(0.34*Wd)){const G=fit(0.34*Wd),w=0.03*len;shellAdd(G,D,"dt_link_base",spMat("#2b2b30"),null,0,0,0,w,w*0.55,w);shellAdd(G,D,"dt_link_key",spMat("#e3c04a"),null,0,0,0,w,w*0.55,w);}}
}

/* ---- the detail kit (0.1.41, Full / Ultra; models/bot-detail.glb, tools/blender-bot-detail.py; botDetail in vis/props.js
   loads it for every bot). Tyres and hubs go on as whole pieces (shellAdd); bolts and track links are many small copies of
   one piece, so they are merged into one mesh per plate or track section (detailMerge). Lite keeps the coded shapes. ---- */
const DETAIL_LAMP=1.5,DT_GEO={};
/* a piece's triangles as plain floats in its own unit (the file's are quantized under a child node's scale) */
function detailGeo(D,name){const key=D.uuid+name;if(DT_GEO[key])return DT_GEO[key];const s=D.getObjectByName(name);if(!s)return null;
  s.updateMatrixWorld(true);const inv=new THREE.Matrix4().copy(s.matrixWorld).invert(),out=[],v=new THREE.Vector3();
  s.traverse(m=>{if(!m.isMesh)return;const P=m.geometry.attributes.position,I=m.geometry.index,mx=new THREE.Matrix4().multiplyMatrices(inv,m.matrixWorld),n=I?I.count:P.count;
    for(let i=0;i<n;i++){const j=I?I.getX(i):i;v.set(attrGet(P,j,0),attrGet(P,j,1),attrGet(P,j,2)).applyMatrix4(mx);out.push(v.x,v.y,v.z);}});
  return DT_GEO[key]=new Float32Array(out);}
/* one geometry from many placed copies: items [{n: piece, m: Matrix4}], flat shaded */
function detailMerge(D,items){let n=0;const src=items.map(it=>{const a=detailGeo(D,it.n);n+=a?a.length:0;return a;}),pos=new Float32Array(n),v=new THREE.Vector3();let o=0;
  items.forEach((it,k)=>{const a=src[k];if(!a)return;const flip=it.m.determinant()<0;
    for(let i=0;i<a.length;i+=9)for(let c=0;c<3;c++){const j=i+(flip?2-c:c)*3;v.set(a[j],a[j+1],a[j+2]).applyMatrix4(it.m);pos[o++]=v.x;pos[o++]=v.y;pos[o++]=v.z;}});
  const ge=new THREE.BufferGeometry();ge.setAttribute("position",new THREE.BufferAttribute(pos,3));ge.computeVertexNormals();return ge;}
/* the bolts buildBot collected, one steel mesh per plate: it sits at its plate's own origin and carries its part key, so
   it greys, tilts and goes with the plate (vis/wear.js turns each mesh about its origin) */
function boltMeshes(g,D,bolts){if(!D||!bolts.length)return;const by=new Map(),q=new THREE.Quaternion(),up=new THREE.Vector3(0,1,0);
  const AX={"+y":[0,1,0],"-y":[0,-1,0],"+x":[1,0,0],"-x":[-1,0,0],"+z":[0,0,1],"-z":[0,0,-1]};
  for(const b of bolts){const h=b.host,a=AX[b.ax]||AX["+y"];q.setFromUnitVectors(up,new THREE.Vector3(a[0],a[1],a[2]));
    const m=new THREE.Matrix4().compose(new THREE.Vector3(b.x-h.position.x,b.y-h.position.y,b.z-h.position.z),q.clone(),new THREE.Vector3(b.r,b.r,b.r));
    (by.get(h)||by.set(h,[]).get(h)).push({n:b.n,m});}
  for(const [h,items] of by){const m=new THREE.Mesh(detailMerge(D,items),V.mats.steel);m.position.copy(h.position);if(h.userData.part)m.userData.part=h.userData.part;g.add(m);}}
