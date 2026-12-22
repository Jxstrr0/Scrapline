/* ---- vis/fx.js: hit feedback in the arena. The app passes the sim's fx events in (SCRAP_VIS.fx([...]), from F.fxq) plus
   a "part" event when a part is destroyed; energies are divided by the class's mass multiplier, so a beetle and a
   heavyweight hit of the same weight look alike.
     sparks   one pool (Lite 90, Full and Ultra 260) drawn as streaks, one mesh and one draw call: each spark is a thin kite
              of two triangles from where it is back along the way it came, turned to the camera. A hit throws 4 + energy-scaled
              sparks, white-hot, cooling to red, falling and bouncing. They stream the way the weapon throws (fxDir, 0.1.80):
              off a flat disc along its rim, up and forward off a vertical one, back off a saw or a spear; a hit with no weapon
              behind it (a ram, a wall, a hammer) scatters them. On Ultra they are bright enough for the bloom to catch.
     parts    (0.1.80) a destroyed part comes off whole, thrown the way of the hit, bounces off the floor and the walls,
              lies down flat and stays there until the round ends. Bots shove it along and the open pit swallows it. It is
              the bot's own pieces moved to the floor, so it costs no more to draw than before it broke (WRECK.max: the most
              pieces lying about, oldest out first). Reduced motion: it drops beside the bot. A replay seek clears them
     smoke    a bot whose battery smokes trails grey puffs (Lite: fewer, larger)
     finish   {k:"finish", v}: a fight just ended with v out: a shower of sparks, a shake and the crowd up
     shake    the camera shakes in proportion to the hit (none under reduced motion: arena.js)
     flash    the parts a hit damaged flash white-hot (the whole bot when none of them is drawn; arena.js botMarks)
     numbers  a hit or hazard floats the share of the bot's health it took ("-4%") up from its name tag, for a second
              (Lite: a smaller canvas, three at a time; reduced motion: it fades where it is instead of rising)
     marks    (0.1.42) what a hit leaves on the floor: a gouge or a scatter of chips where two bots met, a scorch under
              a hard one or a hazard, a scuff where a thrown bot came down. One mesh of flat quads over the floor and one
              small painted texture (four marks in it); when the pool is full the oldest mark is drawn over (Lite 12
              marks and a smaller texture, Full 32, Ultra 48). They stay for the round; a replay that starts over
              clears them.
   Settings → Effects: Reduced (V.run.fxLow): a quarter of the sparks, no torn-off parts, at most three puffs of smoke
   (the numbers stay: they are information, not decoration).
   Particles use no Math.random either: a small seeded generator, so a replay looks the same. ---- */
const FX={mesh:null,n:0,pos:null,vel:null,life:null,max:null,wait:null,heat:null,live:0,hit:{},chunks:[],puffs:[],nums:[],seed:12345,smokeT:0};
const fxR=()=>(FX.seed=(FX.seed*16807)%2147483647)/2147483647;
function fxInit(){fxClear();const lite=V.tier==="lite",n=FX.n=lite?90:260;
  FX.pos=new Float32Array(n*3);FX.vel=new Float32Array(n*3);for(const k of ["life","max","wait","heat"])FX[k]=new Float32Array(n);FX.live=0;FX.hit={};
  const g=new THREE.BufferGeometry(),idx=[];for(const k of ["position","color"])g.setAttribute(k,new THREE.BufferAttribute(new Float32Array(n*12),3).setUsage(THREE.DynamicDrawUsage));
  for(let i=0;i<n;i++)idx.push(i*4,i*4+1,i*4+2,i*4,i*4+2,i*4+3);g.setIndex(idx);   // tail, one side, tip, the other side
  FX.mesh=new THREE.Mesh(g,V.mats.spark.clone());if(V.tier==="ultra")FX.mesh.material.color.multiplyScalar(SPARK.glow);FX.mesh.frustumCulled=false;FX.mesh.visible=false;FX.mesh.userData.own=true;FX.mesh.renderOrder=3;
  if(AR.g)AR.g.add(FX.mesh);markInit();}
function fxClear(){fxWreckClear();for(const p of FX.puffs){p.m.parent&&p.m.parent.remove(p.m);p.m.geometry.dispose();}
  for(const n of FX.nums)fxNumDrop(n);
  MARKS.mesh=null;   // its geometry, material and texture go with the arena (arenaClear)
  FX.puffs=[];FX.nums=[];if(FX.mesh){FX.mesh.geometry.dispose();FX.mesh.material.dispose();if(FX.mesh.parent)FX.mesh.parent.remove(FX.mesh);FX.mesh=null;}}
/* ---- marks on the floor ---- */
const MARKS={n:0,i:0,mesh:null,pos:null,uv:null,minE:6};
/* the four marks, two by two: scorch, gouge / scuff, chips. Dark with a few pale flecks; drawn once, from a fixed seed */
function markTex(lite){const s=lite?64:128,c=document.createElement("canvas");c.width=c.height=s*2;const g=c.getContext("2d");let q=4242;const r=()=>(q=(q*16807)%2147483647)/2147483647;
  const cell=(i,f)=>{g.save();g.beginPath();g.rect((i%2)*s,(i>>1)*s,s,s);g.clip();g.translate((i%2)*s+s/2,(i>>1)*s+s/2);f();g.restore();};
  cell(0,()=>{const gr=g.createRadialGradient(0,0,0,0,0,s*0.46);gr.addColorStop(0,"rgba(8,7,6,.72)");gr.addColorStop(.45,"rgba(10,9,8,.42)");gr.addColorStop(1,"rgba(10,9,8,0)");g.fillStyle=gr;g.fillRect(-s/2,-s/2,s,s);
    g.lineCap="round";for(let i=0;i<16;i++){const a=r()*6.283,l=s*(0.2+r()*0.24);g.strokeStyle="rgba(8,7,6,"+(0.18+r()*0.25)+")";g.lineWidth=s*(0.012+r()*0.03);g.beginPath();g.moveTo(Math.cos(a)*s*0.05,Math.sin(a)*s*0.05);g.lineTo(Math.cos(a)*l,Math.sin(a)*l);g.stroke();}});
  cell(1,()=>{g.lineCap="round";for(let i=0;i<7;i++){const y=(r()-.5)*s*0.34,x0=-s*(0.12+r()*0.3),x1=s*(0.12+r()*0.3),k=(r()-.5)*s*0.1,w=s*(0.012+r()*0.022);
      g.strokeStyle="rgba(8,8,8,"+(0.5+r()*0.3)+")";g.lineWidth=w;g.beginPath();g.moveTo(x0,y);g.quadraticCurveTo(0,y+k,x1,y+k*0.4);g.stroke();
      g.strokeStyle="rgba(214,212,204,"+(0.25+r()*0.3)+")";g.lineWidth=Math.max(1,w*0.35);g.beginPath();g.moveTo(x0*0.8,y-w*0.7);g.quadraticCurveTo(0,y+k-w*0.7,x1*0.8,y+k*0.4-w*0.7);g.stroke();}});
  cell(2,()=>{g.scale(1,0.42);const gr=g.createRadialGradient(0,0,0,0,0,s*0.47);gr.addColorStop(0,"rgba(10,10,10,.5)");gr.addColorStop(.6,"rgba(10,10,10,.26)");gr.addColorStop(1,"rgba(10,10,10,0)");g.fillStyle=gr;g.fillRect(-s/2,-s*1.2,s,s*2.4);
    g.lineCap="round";for(let i=0;i<9;i++){const y=(r()-.5)*s*0.7,x0=-s*(0.1+r()*0.3);g.strokeStyle="rgba(8,8,8,"+(0.15+r()*0.2)+")";g.lineWidth=s*0.02;g.beginPath();g.moveTo(x0,y);g.lineTo(x0+s*(0.2+r()*0.3),y);g.stroke();}});
  cell(3,()=>{for(let i=0;i<38;i++){const a=r()*6.283,d=s*0.4*Math.pow(r(),0.7),x=Math.cos(a)*d,y=Math.sin(a)*d,w=s*(0.012+r()*0.035);
      g.fillStyle=r()<0.3?"rgba(214,212,204,"+(0.3+r()*0.3)+")":"rgba(8,8,8,"+(0.4+r()*0.35)+")";g.beginPath();g.ellipse(x,y,w,w*(0.4+r()*0.6),a,0,6.283);g.fill();}});
  const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;return t;}
function markInit(){const M=MARKS,lite=V.tier==="lite",n=M.n=lite?12:V.tier==="ultra"?48:32;M.i=0;M.mesh=null;if(!AR.g)return;
  M.pos=new Float32Array(n*12);M.uv=new Float32Array(n*8);const idx=[];for(let i=0;i<n;i++)idx.push(i*4,i*4+2,i*4+1,i*4,i*4+3,i*4+2);
  const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.BufferAttribute(M.pos,3));g.setAttribute("uv",new THREE.BufferAttribute(M.uv,2));g.setIndex(idx);
  const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({map:markTex(lite),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
  m.frustumCulled=false;m.renderOrder=-0.5;m.userData.own=true;AR.g.add(m);M.mesh=m;}   // over the floor's markings, under everything else see-through
function markClear(){const M=MARKS;if(!M.mesh)return;M.pos.fill(0);M.i=0;M.mesh.geometry.attributes.position.needsUpdate=true;}
/* a mark s scene units across at (x, z), turned by a; kind 0 scorch, 1 gouge, 2 scuff, 3 chips. Nothing hangs over the pit or the kerb */
function fxMark(x,z,s,kind,a){const M=MARKS,F=AR.F;if(!M.mesh||!F)return;const U=AR.U,A=F.arena,H=A.half*U,h=s*0.5;
  if(Math.abs(x)>H-h*0.7||Math.abs(z)>H-h*0.7)return;
  if(A.pit){const r=A.pit.rect;if(x>r[0]*U-h&&x<r[2]*U+h&&-z>r[1]*U-h&&-z<r[3]*U+h)return;}
  const i=M.i;M.i=(i+1)%M.n;const c=Math.cos(a)*h,sn=Math.sin(a)*h,P=M.pos,T=M.uv,u0=(kind%2)*0.5,v0=kind>1?0:0.5,e=0.004,y=0.006+(i%8)*0.0004;   // the canvas's top row is v .5 to 1
  const C=[[-1,-1],[1,-1],[1,1],[-1,1]];for(let k=0;k<4;k++){const dx=C[k][0],dz=C[k][1];P[i*12+k*3]=x+dx*c-dz*sn;P[i*12+k*3+1]=y;P[i*12+k*3+2]=z+dx*sn+dz*c;
    T[i*8+k*2]=u0+(dx>0?0.5-e:e);T[i*8+k*2+1]=v0+(dz<0?0.5-e:e);}
  M.mesh.geometry.attributes.position.needsUpdate=true;M.mesh.geometry.attributes.uv.needsUpdate=true;}
/* ---- sparks ---- */
/* width: CSS px across; trail: seconds of flight a streak shows; stream: seconds a directed hit keeps throwing them;
   cone: how far they stray from the way they are thrown; stray: the share that goes anywhere; glow: how much brighter on
   Ultra, which adds light up before it is encoded for the screen: the same colour came out flat orange there */
const SPARK={glow:4,width:{lite:2.4,full:2.6,ultra:2.6},trail:0.05,stream:0.12,cone:0.32,stray:0.2};
let fxNext=0;
/* n sparks from a point at about this speed; d: the way they are thrown ([x, y, z], scene axes, length 1), or none to scatter */
function fxSpark(x,y,z,n,speed,d){if(!FX.mesh)return;
  for(let k=0;k<n;k++){const i=fxNext,j=i*3;fxNext=(fxNext+1)%FX.n;const a=fxR()*Math.PI*2,up=0.3+fxR()*0.9,s=speed*(0.4+fxR());let vx=Math.cos(a)*s,vy=up*s,vz=Math.sin(a)*s;
    if(d&&fxR()>SPARK.stray){const q=speed*(0.9+fxR()*1.1),c=SPARK.cone*Math.sqrt(fxR()),h=(fxR()*2-1)*SPARK.cone;vx=(d[0]+Math.cos(a)*c)*q;vy=(d[1]+h)*q;vz=(d[2]+Math.sin(a)*c)*q;}
    FX.pos[j]=x;FX.pos[j+1]=y;FX.pos[j+2]=z;FX.vel[j]=vx;FX.vel[j+1]=vy;FX.vel[j+2]=vz;
    FX.life[i]=FX.max[i]=0.25+fxR()*0.45;FX.wait[i]=d?Math.pow(fxR(),2)*SPARK.stream:0;FX.heat[i]=fxR();}
  FX.live=1;}
/* the way a hit's sparks go, from the weapon behind it (e.a, the bot that landed it): a spinner's go the
   way the sim throws the other bot. null when nothing throws them one way */
function fxDir(e){const B=e.a>=0&&(e.k==="hit"||e.k==="flip"||e.k==="kick")?AR.bots[e.a]:null;if(!B)return null;
  const o=B.o,W=o.b.weapon,Z=o.zone,c=Math.cos(o.h),s=Math.sin(o.h),spin=B.mesh.userData.spin;let fx=c,fy=s,up;
  if(e.k==="kick"){fx=-c;fy=-s;up=1.4;}
  else if(e.k==="flip")up=1.4;
  else if(W.type==="spear"||W.type==="saw"){fx=-c;fy=-s;up=0.5;}   // back along the ram, or off the saw's underside
  else if(W.type!=="spinner")return null;
  else if(Z&&Z.circle||spin&&spin.userData.axis==="y"){let rx=c,ry=s;   // flat: along the rim, anticlockwise from above
    if(Z&&Z.circle){rx=e.x-o.x-(Z.x*s+Z.y*c);ry=e.y-o.y-(Z.y*s-Z.x*c);const l=Math.hypot(rx,ry)||1;rx/=l;ry/=l;}
    fx=0.35*rx-ry;fy=0.35*ry+rx;up=0.3;}
  else{fx*=0.75;fy*=0.75;up=1;}   // on its side: up the front
  const l=Math.hypot(fx,fy,up);return[fx/l,up/l,-fy/l];}
/* events in sim coordinates: {k, x, y, E, v}; part: {k:"part", v, key} */
function fxEvents(list){if(!AR.F||!AR.g)return;const F=AR.F,U=AR.U,mm=Math.max(F.M.mass,1e-6);
  for(const e of list){
    if(e.k==="part"){fxChunk(e.v,e.key);continue;}
    if(e.k==="finish"){const B=AR.bots[e.v];if(B)fxSpark(B.o.x*U,0.3,-B.o.y*U,V.run.fxLow?6:40,4);AR.cam.shake=Math.min(0.45,AR.cam.shake+0.3);crowdCheer(80);continue;}   // a knockout or the pit (app/feel.js)
    const En=(e.E||0)/mm,x=e.x*U,z=-e.y*U,big=e.k==="hit"||e.k==="clash"||e.k==="flip"||e.k==="haz";
    if(e.k==="land"&&En<4)continue;
    let n=Math.min(big?40:14,Math.round((big?4:1)+En*(big?0.35:0.12)));if(V.run.fxLow)n=Math.min(6,Math.ceil(n/4));const d=fxDir(e);if(e.v!=null)FX.hit[e.v]=d;   // a part this hit tears off goes the same way (fxChunk)
    if(n>0)fxSpark(x,big?0.25:0.08,z,n,1.5+Math.min(5,Math.sqrt(En)*0.5),d);
    AR.cam.shake=Math.min(0.45,AR.cam.shake+Math.min(0.3,En*(big?0.004:0.0015)));
    if(big&&En>=20)crowdCheer(En);   // the crowd gets up for a big one (vis/crowd.js)
    if(En>=MARKS.minE&&(big||e.k==="land")){const sz=Math.min(1.5,0.4+Math.sqrt(En)*0.08);   // what it leaves on the floor
      if(e.k==="haz"||En>=45)fxMark(x,z,sz*1.25,0,fxR()*6.283);
      if(e.k!=="haz")fxMark(x,z,sz,e.k==="land"||e.k==="flip"?2:fxR()<0.5?1:3,fxR()*6.283);}
    /* the bot that took it flashes (0.1.15.4): at most four times a second, three under reduced motion and softer */
    const B=big&&e.v!=null?AR.bots[e.v]:null,now=performance.now(),gap=V.run.reduce?330:250;
    if(B&&now-B.flashT>=gap){B.flashT=now;B.flash=Math.min(1,0.45+En/50)*(V.run.reduce?0.6:1);B.flashOn=true;
      const ps=B.mesh.userData.parts||{};B.flashKeys=e.keys&&e.keys.some(k=>ps[k])?e.keys:null;}
    if(B&&e.d>=0.005)fxNum(B,e.d);
    if(B)wearScar(B,e,En);}}   // Full / Ultra: a scar where it landed (vis/wear.js)
/* a damage number: a sprite that keeps its size on screen (like the name tags), above the bot */
function fxNum(B,d){const lite=V.tier==="lite",max=lite?3:6;while(FX.nums.length>=max)fxNumDrop(FX.nums.shift());
  const W=lite?96:128,Hh=W/2,c=document.createElement("canvas");c.width=W;c.height=Hh;const x=c.getContext("2d"),k=W/128;
  const fam=FX.font||(FX.font=getComputedStyle(document.documentElement).getPropertyValue("--font")||"sans-serif"),t="\u2212"+Math.max(1,Math.round(d*100))+"%";
  x.font=`700 ${40*k}px ${fam}`;x.textAlign="center";x.textBaseline="middle";x.lineJoin="round";
  x.lineWidth=8*k;x.strokeStyle="rgba(20,20,19,0.9)";x.strokeText(t,W/2,Hh/2+2*k);
  x.fillStyle=d>=0.08?"#FF8F93":"#F2EFE8";x.fillText(t,W/2,Hh/2+2*k);   // a big bite in a light cool red (damage colours never go clay)
  const tex=new THREE.CanvasTexture(c);tex.encoding=THREE.sRGBEncoding;tex.generateMipmaps=false;tex.minFilter=THREE.LinearFilter;
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,sizeAttenuation:false,depthTest:false,depthWrite:false,transparent:true,toneMapped:false}));
  const side=FX.nums.filter(n=>n.B===B).length%2?0.85:0.15;   // two at once on one bot sit side by side
  sp.center.set(side,-1.1);sp.renderOrder=7;sp.userData.own=true;sp.userData.asp=W/Hh;AR.g.add(sp);FX.nums.push({sp,B,t:0});fxNumPlace(FX.nums[FX.nums.length-1]);}
function fxNumDrop(n){n.sp.parent&&n.sp.parent.remove(n.sp);n.sp.material.map.dispose();n.sp.material.dispose();}
function fxNumPlace(n){const B=n.B,U=AR.U,o=B.o,tH=Math.tan(V.cam.fov*Math.PI/360),s=(V.tier==="lite"?22:24)/(V.h||1)*2*tH;
  if(B.tag)n.sp.position.copy(B.tag.position);else n.sp.position.set(o.x*U,((o.z||0)+(B.mesh.userData.H||0.05)*1.3)*U+0.3,-o.y*U);
  n.sp.scale.set(s*n.sp.userData.asp,s,1);n.sp.center.y=-1.1-(V.run.reduce?0:n.t*1.6);n.sp.material.opacity=n.t<0.6?1:Math.max(0,1-(n.t-0.6)/0.4);}
/* ---- wreckage ---- */
/* max: the most meshes lying about (a wheel is two on Lite, three on Full); char: how much a torn-off part darkens */
const WRECK={max:{lite:16,full:40,ultra:40},char:0.7,g:-9};
const WK={q:new THREE.Quaternion(),id:new THREE.Quaternion(),v:new THREE.Vector3(),w:new THREE.Vector3(),m:new THREE.Matrix4(),b:new THREE.Box3()};
function fxWreckDrop(c){if(c.m.parent)c.m.parent.remove(c.m);for(const p of c.m.children)p.material.dispose();}
function fxWreckClear(){for(const c of FX.chunks)fxWreckDrop(c);FX.chunks=[];}
/* a destroyed part comes off: copies of its meshes in a group whose origin is their middle, thrown the way of the hit */
function fxChunk(i,key){const B=AR.bots[i];if(!B||V.run.fxLow)return;const ms=(B.mesh.userData.parts||{})[key];if(!ms||!ms.length)return;
  B.mesh.updateMatrixWorld(true);const m=new THREE.Group(),q=B.mesh.quaternion,box=new THREE.Box3(),inv=new THREE.Matrix4().makeRotationFromQuaternion(q).invert();
  for(const src of ms){const p=src.clone(false);p.material=src.material.clone();if(src.userData.base)p.material.color.copy(src.userData.base).multiplyScalar(WRECK.char);
    p.userData={own:true};p.visible=true;p.matrixAutoUpdate=false;p.matrix.multiplyMatrices(inv,src.matrixWorld);m.add(p);   // in the bot's axes, so a plate's thin side is one of the box's
    if(!p.geometry.boundingBox)p.geometry.computeBoundingBox();box.union(WK.b.copy(p.geometry.boundingBox).applyMatrix4(p.matrix));}
  const mid=box.getCenter(new THREE.Vector3()),h=box.getSize(new THREE.Vector3()).multiplyScalar(0.5).toArray();
  for(const p of m.children){p.matrix.elements[12]-=mid.x;p.matrix.elements[13]-=mid.y;p.matrix.elements[14]-=mid.z;}
  m.quaternion.copy(q);m.position.copy(mid).applyQuaternion(q);AR.g.add(m);
  let n=m.children.length;for(const c of FX.chunks)n+=c.m.children.length;while(FX.chunks.length&&n>WRECK.max[V.tier]){const c=FX.chunks.shift();n-=c.m.children.length;fxWreckDrop(c);}
  const a=fxR()*Math.PI*2,d=FX.hit[i],k=V.run.reduce?0.25:1,r=()=>(fxR()*12-6)*k;
  FX.chunks.push({m,h,thin:h.indexOf(Math.min(...h)),v:[((d?d[0]*2.6:0)+Math.cos(a)*(d?1:2.5))*k,(3+fxR()*2)*k,((d?d[2]*2.6:0)+Math.sin(a)*(d?1:2.5))*k],w:[r(),r(),r()],down:false,still:false,lift:0.012+(FX.chunks.length%5)*0.004});
  fxSpark(m.position.x,m.position.y,m.position.z,12,3,d);}
/* how far a piece reaches from its middle along a world axis (0 x, 1 y, 2 z), as it is turned now */
function wreckReach(c,ax){const e=WK.m.elements;return c.h[0]*Math.abs(e[ax])+c.h[1]*Math.abs(e[4+ax])+c.h[2]*Math.abs(e[8+ax]);}
/* a bot on the floor shoves what lies in its way out through its nearest side */
function wreckShove(c,dt){const p=c.m.position,U=AR.U;
  for(const B of AR.bots){const o=B.o,u=B.mesh.userData;if(o.out||o.air||(o.z||0)*U>0.3)continue;const co=Math.cos(o.h),si=Math.sin(o.h),dx=p.x-o.x*U,dy=-p.z-o.y*U,f=dx*co+dy*si,s=dx*si-dy*co;
    const r=Math.min(c.h[(c.thin+1)%3],c.h[(c.thin+2)%3])*0.7,pf=(u.L||0.3)*U/2+r-Math.abs(f),ps=(u.W||0.3)*U/2+r-Math.abs(s);if(pf<=0||ps<=0)continue;
    const front=pf<ps,g=front?(f<0?-1:1):(s<0?-1:1),nx=front?co*g:si*g,ny=front?si*g:-co*g,sp=Math.min(6,Math.min(pf,ps)*12);
    c.still=false;p.x+=nx*sp*dt;p.z-=ny*sp*dt;const vn=Math.max(0,o.vx*nx+o.vy*ny)*U;c.v[0]=nx*vn;c.v[2]=-ny*vn;}}
function wreckTick(c,dt){const p=c.m.position,q=c.m.quaternion,v=c.v,w=c.w,A=AR.F.arena,U=AR.U,H=A.half*U;
  if(c.down&&!c.sunk){wreckShove(c,dt);
    if(A.pit&&AR.F.t>=A.pit.openS){const r=A.pit.rect;if(p.x>r[0]*U&&p.x<r[2]*U&&-p.z>r[1]*U&&-p.z<r[3]*U){c.sunk=true;c.down=c.still=false;}}}
  if(c.still)return;
  p.x+=v[0]*dt;p.z+=v[2]*dt;
  if(c.down){   // sliding to a stop while it lies down on its broadest side
    const f=Math.exp(-6*dt);v[0]*=f;v[2]*=f;
    const t=WK.v.set(c.thin===0?1:0,c.thin===1?1:0,c.thin===2?1:0).applyQuaternion(q),s=t.y<0?-1:1,left=1-t.y*s;
    q.premultiply(WK.q.setFromUnitVectors(t,WK.w.set(0,s,0)).slerp(WK.id,Math.exp(-9*dt))).normalize();
    if(left<1e-5&&v[0]*v[0]+v[2]*v[2]<1e-3)c.still=true;}
  else{v[1]+=WRECK.g*dt;p.y+=v[1]*dt;const l=Math.hypot(w[0],w[1],w[2]);if(l>1e-6)q.premultiply(WK.q.setFromAxisAngle(WK.v.set(w[0]/l,w[1]/l,w[2]/l),l*dt)).normalize();}
  WK.m.makeRotationFromQuaternion(q);if(c.sunk){if(p.y<-4)c.gone=true;return;}
  const lo=wreckReach(c,1)+c.lift;
  if(c.down)p.y=lo;else if(p.y<lo){p.y=lo;if(v[1]>-1.4){c.down=true;v[1]=0;}else{v[1]*=-0.35;v[0]*=0.6;v[2]*=0.6;for(let i=0;i<3;i++)w[i]*=0.6;}}
  for(const i of [0,2]){const k=i?"z":"x",m=Math.max(0,H-wreckReach(c,i));if(Math.abs(p[k])>m){p[k]=p[k]<0?-m:m;v[i]*=-0.4;}}}
/* the streaks: move every live spark, then lay its kite from its head back along its flight, side on to the camera. It is
   white-hot when thrown and cools to a dull red; the tail is dark, which with additive blending is clear */
function sparkTick(dt){const g=FX.mesh.geometry,P=g.attributes.position.array,C=g.attributes.color.array,cam=V.cam.position,px=2*Math.tan(V.cam.fov*Math.PI/360)/(V.h||1)*SPARK.width[V.tier]/2;let live=0;
  for(let i=0;i<FX.n;i++){const j=i*3,k=i*12;if(FX.life[i]<=0)continue;
    if(FX.wait[i]>0){FX.wait[i]-=dt;live++;for(let c=0;c<12;c+=3){P[k+c]=FX.pos[j];P[k+c+1]=-99;P[k+c+2]=FX.pos[j+2];}continue;}
    FX.life[i]-=dt;if(FX.life[i]<=0){P.fill(0,k,k+12);continue;}live++;
    FX.vel[j+1]-=9*dt;FX.pos[j]+=FX.vel[j]*dt;FX.pos[j+1]+=FX.vel[j+1]*dt;FX.pos[j+2]+=FX.vel[j+2]*dt;
    if(FX.pos[j+1]<0.01){FX.pos[j+1]=0.01;FX.vel[j+1]*=-0.3;FX.vel[j]*=0.6;FX.vel[j+2]*=0.6;}
    const x=FX.pos[j],y=FX.pos[j+1],z=FX.pos[j+2],vx=FX.vel[j],vy=FX.vel[j+1],vz=FX.vel[j+2],sp=Math.hypot(vx,vy,vz)||1,cx=cam.x-x,cy=cam.y-y,cz=cam.z-z,w=px*Math.hypot(cx,cy,cz);
    let sx=vy*cz-vz*cy,sy=vz*cx-vx*cz,sz=vx*cy-vy*cx;const sl=Math.hypot(sx,sy,sz)||1;sx*=w/sl;sy*=w/sl;sz*=w/sl;
    const L=Math.max(3*w,Math.min(sp*SPARK.trail,sp*(FX.max[i]-FX.life[i])))/sp,tx=vx*L,ty=vy*L,tz=vz*L,f=0.25,e=w/sp;   // never longer than it has flown; the kite is widest a quarter of the way back
    P[k]=x-tx;P[k+1]=Math.max(0.01,y-ty);P[k+2]=z-tz;P[k+3]=x-tx*f+sx;P[k+4]=y-ty*f+sy;P[k+5]=z-tz*f+sz;P[k+6]=x+vx*e;P[k+7]=y+vy*e;P[k+8]=z+vz*e;P[k+9]=x-tx*f-sx;P[k+10]=y-ty*f-sy;P[k+11]=z-tz*f-sz;
    const t=FX.life[i]/FX.max[i],h=t*(0.6+0.4*FX.heat[i]),r=Math.min(1,0.25+1.5*t),gr=r*(0.18+0.8*h),b=r*(0.03+0.8*h*h);
    for(let c=3;c<12;c+=3){C[k+c]=r;C[k+c+1]=gr;C[k+c+2]=b;}C[k]=r*0.12;C[k+1]=gr*0.05;C[k+2]=0;}
  FX.live=live;FX.mesh.visible=live>0;g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true;}
function fxTick(dt){FX.hit={};if(FX.mesh&&FX.live)sparkTick(dt);
  if(AR.F&&FX.chunks.length){for(const c of FX.chunks){wreckTick(c,dt);if(c.gone)fxWreckDrop(c);}FX.chunks=FX.chunks.filter(c=>!c.gone);}
  /* smoke from a bot whose battery is smoking */
  FX.smokeT-=dt;if(AR.F&&FX.smokeT<=0){const lite=V.tier==="lite";FX.smokeT=lite?0.35:0.15;
    for(const B of AR.bots)if(B.o.flags&&B.o.flags.smoke&&!B.o.out&&FX.puffs.length<(V.run.fxLow?3:lite?8:24)){const r=(lite?0.25:0.16)*(0.8+fxR()*0.5),m=new THREE.Mesh(new THREE.SphereGeometry(r,lite?6:12,lite?4:8),V.mats.smoke);
      m.position.set(B.mesh.position.x,B.mesh.position.y+0.4,B.mesh.position.z);AR.g.add(m);FX.puffs.push({m,t:0});}}
  for(const p of FX.puffs){p.t+=dt;p.m.position.y+=dt*0.8;p.m.scale.setScalar(1+p.t*1.5);}
  FX.puffs=FX.puffs.filter(p=>{if(p.t>1.6){p.m.parent&&p.m.parent.remove(p.m);p.m.geometry.dispose();return false;}return true;});
  for(const n of FX.nums){n.t+=dt;fxNumPlace(n);}
  FX.nums=FX.nums.filter(n=>{if(n.t>=1||n.B.o.out){fxNumDrop(n);return false;}return true;});}
