/* ---- vis/crowd.js: the people round the arena on Full and Ultra (0.1.75). Lite has no crowd and never loads any of it.
     atlas      textures/crowd.jpg: MakeHuman's CC0 people rendered in Blender (Prairie Engine Works' crowd atlas, made by its
                tools/blender/crowd-atlas.py; textures/CREDITS.md). 4 people (rows: a man, a woman, an older man, an older
                woman) x 12 tiles (6 poses: seated, seated with a drink, standing, arms up, card up, hands on hips; then the
                same 6 in a ball cap), each 168 x 512 px = 0.84 x 2.56 m, its bottom 0.5 m under the seat. The channels are
                shares, not colours: R shirt, G skin, B trousers (or hair or cap above the shoulder line), each times the
                light, black empty (a JPEG has no alpha). The shader paints every person their own shirt, skin and hair or
                cap from those few pictures.
     billboards one InstancedMesh per crowd, each person a quad turned round the up axis to face the camera (in the vertex
                shader), so the side crowds don't go edge on. crowdBand: rows standing beyond the three far walls (in place
                of the dotted band, which stays until the picture lands and if it can't); crowdSeats: people sitting on the
                arena kit's stands (vis/props.js kitBuild drops the kit's block people when the picture is in).
     cheer      a big hit lifts CROWD.u.y (crowdCheer, from vis/fx.js); the excited ones stand, jump and throw their arms up,
                then it settles over a few seconds (crowdTick, from arenaTick). Under reduced motion nobody moves.
   Everything is laid out from a fixed seed, so a venue's crowd is the same every visit. */
const CROWD={tex:{value:null},u:{value:new THREE.Vector4(0,0,0,0)},ready:false,state:0,wait:[],mats:{}};   // state 0 not asked, 1 loading, 2 settled
const CROWD_SHIRTS=[0x9c3a30,0x34598f,0xcfccc4,0x1f2023,0x2a2c30,0xb7652a,0x44684a,0xc8a640,0x5d5f66,0x7a7f86,0x3a3d44,0x8f4a5e,0xd8d4ca,0x1d4787,0xb7261d],
  CROWD_SKIN=[0xe0b494,0xc68a64,0x8d5a3b,0xf0c9a8,0x5a3a26],CROWD_CAPS=[0x1d4787,0xb7261d,0x222222,0xe9e6dc,0x2c6b3a,0xd97757],CROWD_HAIR=[0x1a1410,0x3a2616,0x6b4a2a,0x8c8a86,0xb08a50,0x120f0d];
/* cb() once the picture has landed or failed (CROWD.ready says which); the first call starts the load */
function crowdWhen(cb){const C=CROWD;if(C.state===2){cb();return;}C.wait.push(cb);if(C.state)return;C.state=1;
  const done=ok=>{C.ready=ok;C.state=2;const w=C.wait;C.wait=[];for(const f of w)f();};
  new THREE.TextureLoader().load("textures/crowd.jpg",t=>{t.encoding=THREE.LinearEncoding;if(V.r)t.anisotropy=Math.min(4,V.r.capabilities.getMaxAnisotropy());C.tex.value=t;done(true);},undefined,()=>done(false));}
/* the material: stand 1 = a standing crowd (idle poses standing or hands on hips), 0 = seated (idle poses seated) */
function crowdMat(stand){const k=stand?"stand":"sit";if(CROWD.mats[k])return CROWD.mats[k];
  const m=new THREE.MeshStandardMaterial({roughness:0.92,metalness:0}),U={uCrowd:CROWD.u,uCrowdTex:CROWD.tex,uStand:{value:stand?1:0}};
  m.onBeforeCompile=sh=>{for(const k2 in U)sh.uniforms[k2]=U[k2];
    sh.vertexShader=sh.vertexShader.replace("#include <common>",["#include <common>",
      "attribute vec2 aCw; attribute vec3 aShirt; attribute vec3 aSkin; attribute vec3 aHat; uniform vec4 uCrowd; uniform float uStand;",
      "varying vec3 vShirt; varying vec3 vSkin; varying vec3 vHat; varying vec3 vPants; varying vec2 vCuv; varying float vHl; varying float vLy;"].join("\n"))
    .replace("#include <beginnormal_vertex>",[
      "vec3 cC=(modelMatrix*instanceMatrix*vec4(0.0,0.0,0.0,1.0)).xyz; vec3 toC=cameraPosition-cC; vec3 rt=normalize(vec3(toC.z,0.0,-toC.x)+vec3(1e-4,0.0,0.0));",
      "float cap=step(9.0,aCw.x), tt=uCrowd.x, amp=uCrowd.y, ph=aCw.x-10.0*cap, ex=aCw.y, hs=fract(ph*7.31);",
      "float on=step(0.02,amp)*step(amp>1.0?0.04:0.3,ex);",                                  /* who is on their feet: more of them the louder it is */
      "float by=on*abs(sin(tt*(amp>1.0?10.0:8.0)+ph))*0.18*min(amp,2.0)*ex;",
      "float pose=on>0.5?((amp>1.0&&ex>0.55)?3.0:2.0):(uStand>0.5?(hs<0.75?2.0:5.0):(hs<0.72?0.0:1.0));",
      "float yy=position.y+0.5, sway=sin(tt*(1.2+0.7*hs)+ph*3.0)*(0.02+0.05*on);",
      "vec3 crowdPos=rt*(position.x*0.84+sway*yy*yy*1.6)+vec3(0.0,-0.5+yy*2.56+by,0.0);",
      "float who=floor(fract(ph*13.7)*3.999); vLy=uv.y;",
      "vCuv=vec2((pose+6.0*cap+position.x+0.5)*168.0/2048.0,(3.0-who+uv.y)*0.25); vHl=pose<1.5?0.35:0.645;",
      "vShirt=aShirt; vSkin=aSkin; vHat=aHat;",
      "float hp=fract(ph*3.17); vPants=hp<0.55?vec3(0.03,0.045,0.09):(hp<0.8?vec3(0.02,0.02,0.022):vec3(0.17,0.14,0.085));",
      "vec3 objectNormal=normalize(vec3(toC.x,0.0,toC.z)/max(length(toC.xz),1e-3)+vec3(0.0,0.5,0.0));",   /* lit as if it faces the camera */
      "#ifdef USE_TANGENT\nvec3 objectTangent=vec3(1.0,0.0,0.0);\n#endif"].join("\n"))
    .replace("#include <begin_vertex>","vec3 transformed=crowdPos;");
    sh.fragmentShader=sh.fragmentShader.replace("#include <common>",["#include <common>",
      "uniform sampler2D uCrowdTex; varying vec3 vShirt; varying vec3 vSkin; varying vec3 vHat; varying vec3 vPants; varying vec2 vCuv; varying float vHl; varying float vLy;"].join("\n"))
    .replace("#include <map_fragment>",["vec4 ctx=texture2D(uCrowdTex,vCuv); float csh=ctx.r+ctx.g+ctx.b; if(csh<0.17) discard;",   /* inside a person the shading never drops under 0.28 */
      "vec3 cwt=ctx.rgb*ctx.rgb; cwt*=cwt; cwt/=max(cwt.r+cwt.g+cwt.b,1e-6);",   /* the 4th power keeps the JPEG's noise from speckling one colour into the next */
      "diffuseColor.rgb=(cwt.r*vShirt+cwt.g*vSkin+cwt.b*(vLy>vHl?vHat:vPants))*min(csh,1.0);"].join("\n"));};
  m.customProgramCacheKey=()=>"scrCrowd"+k;return CROWD.mats[k]=m;}
/* people [[x, y, z]] in the parent's space, y the seat (or the ground for a standing crowd), s the dressing scale; seed fixes
   who wears what. The mesh is the parent's to dispose of (its geometry is its own; the material is shared and kept) */
function crowdMesh(ppl,s,stand,seed){const n=ppl.length;if(!n)return null;let q=seed>>>0||7;const r=()=>(q=(q*16807)%2147483647)/2147483647;
  const g=new THREE.PlaneGeometry(1,1),mesh=new THREE.InstancedMesh(g,crowdMat(stand),n),mm=new THREE.Matrix4(),c=new THREE.Color();
  const aCw=new Float32Array(n*2),aSh=new Float32Array(n*3),aSk=new Float32Array(n*3),aHt=new Float32Array(n*3);
  const put=(a,i,hex)=>{c.set(hex).convertSRGBToLinear();a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b;},pick=t=>t[Math.floor(r()*t.length)];
  for(let i=0;i<n;i++){const p=ppl[i];mm.makeScale(s,s,s).setPosition(p[0],p[1]+(stand?0.13*s:0),p[2]);mesh.setMatrixAt(i,mm);
    const capd=r()<0.35;aCw[i*2]=r()*6.2832+(capd?10:0);aCw[i*2+1]=r();
    put(aSh,i,pick(CROWD_SHIRTS));put(aSk,i,pick(CROWD_SKIN));put(aHt,i,capd?pick(CROWD_CAPS):pick(CROWD_HAIR));}
  g.setAttribute("aCw",new THREE.InstancedBufferAttribute(aCw,2));g.setAttribute("aShirt",new THREE.InstancedBufferAttribute(aSh,3));
  g.setAttribute("aSkin",new THREE.InstancedBufferAttribute(aSk,3));g.setAttribute("aHat",new THREE.InstancedBufferAttribute(aHt,3));
  mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=false;mesh.name="crowd";return mesh;}
/* the standing crowd beyond one far wall, for vis/arena.js: a group at the dotted band's middle (so vis/props.js moves it
   back and up behind the stands the same way), three rows on risers going outward (out: the unit vector away from the
   floor), along: the wall's direction, w its length, D the dressing scale, yc the band's middle height */
function crowdBand(along,out,w,D,yc,seed){const ppl=[],sp=0.56*D;let q=seed>>>0||7;const r=()=>(q=(q*16807)%2147483647)/2147483647;
  for(let row=0;row<3;row++){const n=Math.floor(w/sp),o=row*0.7*D,y=-yc+row*0.32*D;
    for(let i=0;i<n;i++){if(r()<0.12)continue;const a=-w/2+(i+0.5+(row%2?0.5:0)+(r()-0.5)*0.3)*sp;if(a>w/2)continue;
      ppl.push([along[0]*a+out[0]*o,y,along[2]*a+out[2]*o]);}}
  const grp=new THREE.Group();grp.userData.ppl=true;const m=crowdMesh(ppl,D,true,seed);if(m)grp.add(m);
  /* the three risers they stand on, dark, reaching well down (behind the stands the group sits up on the back wall) */
  const sh=new THREE.Shape(),h=0.35*D,b=-yc-3*D;sh.moveTo(-h,b);
  for(let k=0;k<3;k++){const y=-yc+k*0.32*D;sh.lineTo(-h+k*0.7*D,y);sh.lineTo(h+k*0.7*D,y);}
  sh.lineTo(h+1.4*D,b);sh.lineTo(-h,b);
  const eg=new THREE.ExtrudeGeometry(sh,{depth:w,bevelEnabled:false}),bm=new THREE.Matrix4().makeBasis(new THREE.Vector3(...out),new THREE.Vector3(0,1,0),new THREE.Vector3(...along));
  eg.applyMatrix4(bm);eg.translate(-along[0]*w/2,0,-along[2]*w/2);
  if(!CROWD.step)CROWD.step=new THREE.MeshLambertMaterial({color:new THREE.Color(0x1b1b1d).convertSRGBToLinear(),side:THREE.DoubleSide});
  const st=new THREE.Mesh(eg,CROWD.step);st.receiveShadow=false;grp.add(st);return grp;}
/* a big hit (vis/fx.js): En is the energy per kg */
function crowdCheer(En){CROWD.u.value.y=Math.min(2.2,CROWD.u.value.y+Math.min(1.2,En/40));}
function crowdTick(dt){const u=CROWD.u.value;if(V.run.reduce){u.y=0;return;}u.x=(u.x+dt)%1000;u.y=Math.max(0,u.y*Math.exp(-dt*0.5)-dt*0.02);}
/* show the people and hide the dots once the picture is in (every crowd in AR.kit.crowd) */
function crowdShow(){const K=AR.kit;if(!K)return;for(const c of K.crowd)c.visible=c.userData.ppl?CROWD.ready:!CROWD.ready;}
