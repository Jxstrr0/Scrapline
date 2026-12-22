/* ---- vis/bot-wheels.js: what a bot stands on. buildWheels (called by buildBot, vis/bot.js) draws the wheels, tracks or legs of
   the build's layout and the guards over tall wheels; it returns the guards, [x, y, half width, half length] each in build
   coords, so the deck keeps clear of them. The wells and arches cut in the body for them are here too (wheelWells,
   wellNotch, wellArch), with the tracks, the shuffler legs and the wheel layouts' extra parts.
   Every piece is fetched by name and stretched to the bot. Full and Ultra take them from models/bot-detail.glb (tyres, hubs,
   tracks) and models/bot-wheels.glb (mecanum, swerve, caster, legs); Lite, and Full until those land, takes pieces of the same
   names and units from a small kit made in code (liteWheels), so there is one way to put a wheel together.
   The pieces have their outside face at +x: the left side's are mirrored (a negative x scale). What turns sits in a group
   with role "trk" and tk {kind:"spr", r}, which app/arena rolls at the bot's speed for a wheel of radius r. ---- */
const DETAIL_TYRE={foam:"dt_tyre_foam",rubber:"dt_tyre_block",pu:"dt_tyre_pu",solid:"dt_tyre_solid"};
const TYRE_DYE={foam:"#34353a",pu:"#5d636a"};   // foam is charcoal and urethane slate grey; the rest are M.rubber
function tyreMat(id){return TYRE_DYE[id]?dyeMat(TYRE_DYE[id]):V.mats.rubber;}
/* the colour of a wheel's centre: the team's accent, or its main colour where the accent is too dark to show inside a black tyre */
function hubMat(pal){const lit=m=>m.color.r*0.21+m.color.g*0.72+m.color.b*0.07>0.06;return lit(pal.hub)?pal.hub:lit(pal.main)?pal.main:V.mats.alu;}

/* ---- the coded kit: the Blender pieces' big shapes in a few triangles each. One THREE.Group of named meshes, made on first use
   and kept (wheelPiece places a piece, detailMerge reads it) ---- */
let LITE_WHEELS=null;
function liteWheels(){if(LITE_WHEELS)return LITE_WHEELS;const K=new THREE.Group(),TAU2=Math.PI*2;
  const put=(name,...soups)=>{const ge=new THREE.BufferGeometry();ge.setAttribute("position",new THREE.Float32BufferAttribute([].concat(...soups),3));ge.computeVertexNormals();
    const m=new THREE.Mesh(ge);m.name=name;K.add(m);};
  /* a profile [r, x] turned round the axle, from its -x end to its +x end, n sides; mod(k) scales the radius on side k */
  const turn=(prof,n,mod)=>{const o=[],P=(q,k)=>{const t=TAU2*k/n,r=q[0]*(mod&&q[0]>0.9?mod(k%n):1);return[q[1],Math.cos(t)*r,Math.sin(t)*r];};
    for(let i=0;i+1<prof.length;i++)for(let k=0;k<n;k++){const a=prof[i],b=prof[i+1];
      if(b[0]>0)o.push(...P(a,k),...P(b,k+1),...P(b,k));if(a[0]>0)o.push(...P(a,k),...P(a,k+1),...P(b,k+1));}
    return o;};
  /* an outline [z, y] as a plate from x0 to x1, its outside face a fan from the middle; back: the inside face too */
  const plate=(out,x0,x1,back)=>{const o=[],n=out.length;let A=0,mz=0,my=0;out.forEach((p,i)=>{const q=out[(i+1)%n];A+=p[1]*q[0]-q[1]*p[0];mz+=p[0]/n;my+=p[1]/n;});
    const Q=A<0?out.slice().reverse():out;for(let i=0;i<n;i++){const [z,y]=Q[i],[w,v]=Q[(i+1)%n];
      o.push(x0,y,z,x0,v,w,x1,v,w,x0,y,z,x1,v,w,x1,y,z,x1,my,mz,x1,y,z,x1,v,w);if(back)o.push(x0,my,mz,x0,v,w,x0,y,z);}
    return o;};
  const star=(ns,r0,r1,w)=>{const o=[];for(let i=0;i<ns;i++){const t=TAU2*i/ns;for(const [a,r] of [[-w,r1],[w,r1],[Math.PI/ns,r0]])o.push([Math.sin(t+a)*r,Math.cos(t+a)*r]);}return o;};   // blunt spokes from a waist at r0
  const upright=(q,sx)=>{const o=[];for(let i=0;i<q.length;i+=3)o.push(q[i+2]*sx,q[i],q[i+1]);return o;};   // turned from the axle's axis to stand up
  const rect=(z0,z1,y0,y1)=>[[z0,y0],[z1,y0],[z1,y1],[z0,y1]];
  const tyre=(n,mod)=>turn([[0,-0.5],[1,-0.5],[1,0.34],[0.86,0.5],[0,0.42]],n,mod);
  put("dt_tyre_block",tyre(20,k=>k%4<2?1:0.91));put("dt_tyre_foam",tyre(16));put("dt_tyre_pu",tyre(16));put("dt_tyre_lo",tyre(13));
  put("dt_tyre_solid",turn([[0,-0.5],[1,-0.5],[1,0.5],[0.86,0.5]],18));
  put("dt_hub_star",plate(star(5,0.34,0.74,0.24),0.42,0.53));
  put("dt_hub_disc",turn([[0.88,0.5],[0.76,0.3],[0,0.3]],14));put("dt_hub_cap",turn([[0.4,0.3],[0.34,0.5],[0,0.5]],6));
  /* tracks: a grouser with its sloping pad, open underneath; the end wheels and the road wheels */
  { const o=[],q=(a,b,c,d)=>o.push(...a,...b,...c,...a,...c,...d),z=[-0.5,-0.14,0.14,0.5],y=[0.35,1,1,0.35];
    for(let i=0;i<3;i++)q([-0.5,y[i],z[i]],[-0.5,y[i+1],z[i+1]],[0.5,y[i+1],z[i+1]],[0.5,y[i],z[i]]);
    for(const s of [-0.5,0.5]){const c=z.map((v,i)=>[s,y[i],v]);if(s>0)c.reverse();q(c[0],c[3],c[2],c[1]);}put("dt_trk_link",o); }
  put("dt_trk_sprocket",plate(star(6,0.42,0.94,0.2),0.3,0.5));
  put("dt_trk_wheel",turn([[1,-0.4],[1,0.4],[0,0.5]],8));
  /* a mecanum wheel: eight four-sided rollers at 45 degrees round a drum */
  { const o=[],s2=Math.SQRT1_2,W=0.55;for(let i=0;i<8;i++){const t=TAU2*i/8,rd=[0,Math.cos(t),Math.sin(t)],tg=[0,-rd[2],rd[1]],ax=[s2,s2*tg[1],s2*tg[2]],bx=[s2,-s2*tg[1],-s2*tg[2]];
      const q=turn([[0,-0.35],[0.14,-0.35],[0.21,0],[0.14,0.35],[0,0.35]],4);   // turn's own x runs along the roller
      for(let j=0;j<q.length;j+=3){const p=[0,1,2].map(k=>0.79*rd[k]+q[j]*ax[k]+q[j+1]*rd[k]+q[j+2]*bx[k]);o.push(p[0]/W,p[1],p[2]);}}
    put("wh_mec_rollers",o);put("wh_mec_hub",turn([[0,-0.45],[0.56,-0.45],[0.56,0.45],[0,0.45]],8));put("wh_mec_cap",turn([[0.42,0.45],[0.36,0.6],[0,0.6]],8)); }
  /* a swerve pod's fork, ring and turret cap */
  { const leg=[[-0.2,-0.12],[0.2,-0.12],[0.4,1.18],[-0.4,1.18]],RX=0.8/0.55;
    put("wh_swerve",plate(leg,-0.59,-0.5,1),plate(leg,0.5,0.59,1),plate(rect(-0.36,0.36,1.08,1.2),-0.5,0.5));
    put("wh_swv_ring",upright(turn([[0,1.2],[0.48,1.2],[0.48,1.32],[0,1.32]],12),RX));put("wh_swv_cap",upright(turn([[0.38,1.32],[0.3,1.54],[0,1.54]],12),RX)); }
  { const leg=[[-0.22,-0.1],[0.2,-0.1],[-0.15,1.3],[-0.6,1.3]];put("wh_caster",plate(leg,-0.46,-0.36,1),plate(leg,0.36,0.46,1),plate(rect(-0.8,0.1,1.3,1.68),-0.5,0.5,1)); }
  /* a shuffler leg */
  put("wh_leg_thigh",plate([[-0.17,0.80],[-0.1,0.92],[0.08,0.93],[0.17,0.82],[0.14,0.66],[-0.02,0.38],[-0.14,0.34],[-0.22,0.42]],-0.4,0.5,1));
  put("wh_leg_shin",plate([[-0.18,0.48],[-0.06,0.46],[0.09,0.16],[0.06,0.08],[-0.03,0.08]],-0.6,0.6,1));
  put("wh_leg_foot",plate([[-0.46,0.04],[-0.38,0],[0.36,0],[0.42,0.04],[0.38,0.09],[-0.36,0.09]],-0.8,0.8,1));
  put("wh_leg_hip",turn([[0.28,-0.8],[0.28,-0.62],[0,-0.62]],10).map((v,i)=>i%3===1?v+0.76:v));
  return LITE_WHEELS=K;}

/* shellAdd (vis/bot-body.js), but Lite's pieces share the kit's own geometry: with no grain to project there is nothing to copy it for */
function wheelPiece(G,S,n,mat,part,x,y,z,sx,sy,sz){if(V.tier!=="lite")return shellAdd(G,S,n,mat,part,x,y,z,sx,sy,sz);
  const p=S.getObjectByName(n);if(!p)return null;const m=new THREE.Mesh(p.geometry,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.userData.part=part;m.userData.keep=true;G.add(m);return m;}

function buildWheels(g,b,k){const M=V.mats,{P,add,wheels,wp,wl,wr,ww,hw,cx,cy,clr,H,L,len,lite,D,body,bodyH,boxTop,drop,domed,drum,wt,wtl,lid,aMat,th,A,cfg,pal}=k;
  /* wheels (or tracks), from the layout */
  const kit=D||liteWheels(),Wh=wp.tracks||wl.id==="std"||wl.id==="six"||wl.id==="eight"?null:botWheels()||liteWheels(),hub=hubMat(pal);
  const sgn=p=>Math.sign(p.pos[0]||1),wx=p=>sgn(p)*(hw-ww/2-0.001*len);
  /* a wheel's own radius: the plate over it is topAt(y) high there (sloping by wtl on a wedge). A wheel a hair taller than that
     (up to 3 mm at beetle scale: a thin top on the plain body) used to be drawn as it was, and its tread came through the plate
     as a row of black specks. It is drawn that hair smaller instead; anything taller gets a guard, below */
  const topAt=y=>body==="wedge"?H-drop/2-y*Math.tan(wtl)+wt:domed?boxTop:H+lid;
  const wrOf=p=>{const m=(topAt(p.pos[1])-0.0008*len)/(1+1/Math.cos(wtl||0));return !drum&&wr>m&&wr<=m+0.0019*len?m:wr;};
  /* a group at (x, y, z) that rolls as a wheel of radius r; returns put(piece, material, x scale, radius), which adds a piece to it (put.G) */
  const roll=(x,y,z,r,key,S)=>{const G=new THREE.Group();G.userData.role="trk";G.userData.tk={kind:"spr",r,key};G.position.set(x,y,z);g.add(G);
    const put=(n,m,sx,q,sz)=>wheelPiece(G,S,n,m,key,0,0,0,sx,q,sz||q);put.G=G;return put;};
  if(wl.legs)botLegs(g,wheels,{P,ww,hw,cx,lh:Math.max(wr*2,clr+bodyH*0.75),Wh,hub});   // 0.1.34: shuffler legs where the wheels would be
  else if(wp.tracks)botTracks(g,kit,{hw,ww,wr,cx,cy,L,len,lite,hub,roll});   // links round two sprockets, and they run (app/arena)
  else for(const p of wheels){const r=wrOf(p),s=sgn(p),z=P(p.pos[0],p.pos[1])[1];
    if(wl.id==="mecanum"){const put=roll(wx(p)-cx,r,z,r,p.key,Wh),sz=p.pos[1]<0?-r:r;   // the rollers of the back wheels lean the other way
      put("wh_mec_rollers",tyreMat("pu"),s*ww,r,sz);put("wh_mec_hub",M.alu,s*ww,r,sz);put("wh_mec_cap",hub,s*ww,r);continue;}
    const put=roll(wx(p)-cx,r,z,r,p.key,kit),many=wheels.length>4,ty=tyreMat(cfg.wheels);
    put(many&&lite?"dt_tyre_lo":DETAIL_TYRE[cfg.wheels]||"dt_tyre_block",ty,s*ww,r);
    if(cfg.wheels==="solid"){put("dt_hub_disc",M.alu,s*ww,r);put("dt_hub_cap",hub,s*ww,r);}
    else if(kit===D&&many){const m=new THREE.Mesh(detailMerge(D,["dt_hub_star","dt_hub_rim"].map(n=>({n,m:new THREE.Matrix4().makeScale(s*ww,r,r)}))),hub);m.userData.part=p.key;put.G.add(m);}   // six or eight: one mesh a hub
    else{put("dt_hub_star",hub,s*ww,r);if(kit===D)put("dt_hub_rim",M.alu,s*ww,r);}}
  botWheelParts(g,b,wl,Wh,{P,wheels,wx,wrOf,topAt,wr,ww,cx,clr,lite,kit,hub,add,roll});
  /* wheel guards (0.1.48.1, every tier): where a wheel stands taller than the top beside it (the low end of a wedge, the
     deck round a dome, big wheels on the dial) it used to poke straight through the plate. Now an arch in the side plate's
     material covers the part that shows, like a mudguard. Not for tracks or legs, under a slab's skirts, in a scrap frame
     (its wheels stand bare between the rails), for swerve pods or under a shell spinner */
  const guards=[],shell=b.weapon.id==="shell";
  if(!wp.tracks&&!wl.legs&&wl.id!=="swerve"&&body!=="slab"&&body!=="scrap"&&!drum&&!shell)for(const p of wheels){const q=P(p.pos[0],p.pos[1]),sd=p.pos[0]<0?"left":"right";
    const hs=topAt(p.pos[1]);if(wrOf(p)<wr||2*wr<hs)continue;
    const R=wr*1.13,ri=wr*1.04,w=ww+0.003*len,a0=Math.asin(Math.max(-0.45,Math.min(0.9,(hs-0.001*len-wr)/R))),a1=Math.PI-a0,sh=new THREE.Shape();
    sh.absarc(0,0,R,a0,a1,false);sh.absarc(0,0,ri,a1,a0,true);sh.closePath();
    const ge=new THREE.ExtrudeGeometry(sh,{depth:w,bevelEnabled:false,curveSegments:lite?6:14});ge.rotateY(Math.PI/2);ge.translate(-w/2,0,0);
    add(ge,th(sd)?aMat(A[sd].id):chassisMat(cfg.chassis),wx(p)-cx,wr,q[1],th(sd)?"armour_"+sd:"chassis");
    guards.push([wx(p),p.pos[1],w/2,R]);}
  /* a track the same way: one cover over the top run and round both ends, where the track stands above the top (a wedge's slope) */
  if(wp.tracks&&body!=="slab"&&body!=="scrap"&&!shell){const zs=Math.max(wr*0.2,0.4*L-wr),hs=topAt(zs);
    if(2*wr>hs)for(const sg of [-1,1]){const sd=sg<0?"left":"right",R=wr*1.13,ri=wr*1.04,w=ww+0.003*len,sh=new THREE.Shape();
      sh.moveTo(zs+R,0);sh.absarc(zs,0,R,0,Math.PI/2,false);sh.absarc(-zs,0,R,Math.PI/2,Math.PI,false);sh.lineTo(-zs-ri,0);sh.absarc(-zs,0,ri,Math.PI,Math.PI/2,true);sh.absarc(zs,0,ri,Math.PI/2,0,true);sh.closePath();
      const ge=new THREE.ExtrudeGeometry(sh,{depth:w,bevelEnabled:false,curveSegments:lite?5:10});ge.rotateY(Math.PI/2);ge.translate(-w/2,0,0);
      add(ge,th(sd)?aMat(A[sd].id):chassisMat(cfg.chassis),sg*(hw-ww/2-0.001*len)-cx,wr,cy,th(sd)?"armour_"+sd:"chassis");guards.push([sg*(hw-ww/2),0,w/2,zs+R]);}}
  return guards;}

/* the wheel wells: per side, [{y0, y1 (build coords along the bot), ax: [axle y...], track}], d deep and g clear of the tyre.
   Wheels close together share a well; a well keeps clear of the body's ends and is dropped where it would meet the bay */
function wheelWells(k){const {wheels,wr,ww,hw,hl,len,L,tracks,reg,poly}=k,g=Math.max(0.0035*len,wr*0.14),d=ww+0.004*len,out={d,g,left:[],right:[]};
  const side=poly.filter(p=>Math.abs(Math.abs(p[0])-hw)<1e-6).map(p=>p[1]),lim=[Math.min.apply(null,side)+0.012*len,Math.max.apply(null,side)-0.012*len];
  for(const s of [-1,1]){const ax=tracks?[-(0.4*L-wr),0.4*L-wr]:wheels.filter(p=>Math.sign(p.pos[0]||1)===s).map(p=>p.pos[1]).sort((a,b)=>a-b),list=[];
    if(tracks)list.push({y0:ax[0]-wr-g,y1:ax[1]+wr+g,ax,track:1});
    else for(const y of ax){const last=list[list.length-1];if(last&&y-wr-g<last.y1+0.012*len){last.y1=y+wr+g;last.ax.push(y);}else list.push({y0:y-wr-g,y1:y+wr+g,ax:[y]});}
    for(const w of list){w.y0=Math.max(lim[0],w.y0);w.y1=Math.min(lim[1],w.y1);if(w.y1-w.y0<wr)continue;
      const xa=s<0?-hw-0.01*len:hw-d-0.006*len,xb=s<0?-hw+d+0.006*len:hw+0.01*len;
      if(reg&&rectHitsPoly(xa,w.y0-0.006*len,xb,w.y1+0.006*len,reg))continue;
      out[s<0?"left":"right"].push(w);}}
  return out.left.length||out.right.length?out:null;}
/* an outline with the wells notched into its edges on the body's sides */
function wellNotch(outline,W,hw){if(!W)return outline;const out=[],n=outline.length;
  for(let i=0;i<n;i++){const a=outline[i],b=outline[(i+1)%n];out.push(a);
    for(const s of [-1,1]){const x=s*hw;if(Math.abs(a[0]-x)>1e-6||Math.abs(b[0]-x)>1e-6)continue;
      const lo=Math.min(a[1],b[1]),hi=Math.max(a[1],b[1]),dir=b[1]>a[1]?1:-1;
      for(const w of (s<0?W.left:W.right).filter(w=>w.y0>lo+1e-5&&w.y1<hi-1e-5).sort((p,q)=>dir*(p.y0-q.y0))){
        const ya=dir>0?w.y0:w.y1,yb=dir>0?w.y1:w.y0;out.push([x,ya],[x-s*W.d,ya],[x-s*W.d,yb],[x,yb]);}}}
  return out;}
/* the arch over a side's wells, in mesh z: h(z) the opening's height there (-Infinity where the plate runs to its bottom
   edge) and cuts, the [z0, z1] spans to sample finely. Round over each wheel; a track's is flat between its end wheels */
function wellArch(list,W,wr,cy,y0,y1){const R=wr+W.g,min=(y1-y0)*0.06,cuts=[];
  for(const w of list){if(w.track)cuts.push([cy-w.ax[1]-R,cy-w.ax[1]],[cy-w.ax[1],cy-w.ax[0]],[cy-w.ax[0],cy-w.ax[0]+R]);else for(const a of w.ax)cuts.push([cy-a-R,cy-a+R]);}
  const h=z=>{let v=-Infinity;for(const w of list){const y=cy-z;if(y<w.y0||y>w.y1)continue;
      if(w.track&&y>=w.ax[0]&&y<=w.ax[1])v=Math.max(v,wr+R);
      for(const a of w.ax){const dz=Math.abs(y-a);if(dz<R)v=Math.max(v,wr+Math.sqrt(R*R-dz*dz));}}
    return v>y1-min?y1:v;};
  return{h,cuts:cuts.map(c=>[Math.max(c[0],-1e9),c[1]])};}

/* tracks: links round a sprocket at each end, road wheels and a side beam between. Each side's belt is four merged sections
   that move a link's pitch and snap back (the two runs slide, the two ends turn), so the belt runs with the bot (app/arena
   reads userData.tk: kind, p the pitch or the angle between links, z0 a run's rest place, r a wheel's radius) */
function botTracks(g,D,k){const M=V.mats,{hw,ww,wr,cx,cy,L,len,lite,hub,roll}=k,lt=wr*0.24,ri=wr-lt,zs=Math.max(wr*0.2,0.4*L-wr),p0=wr*(lite?1:0.56);
  const nA=Math.max(4,Math.round(Math.PI*(ri+lt*0.5)/p0)),nR=Math.max(1,Math.round(2*zs/p0)),pR=2*zs/nR,pA=Math.PI/nA,X=new THREE.Vector3(1,0,0);
  const T=(rx,y,z,sz)=>new THREE.Matrix4().compose(new THREE.Vector3(0,y,z),new THREE.Quaternion().setFromAxisAngle(X,rx),new THREE.Vector3(ww,lt,sz));
  for(const s of [-1,1]){const x=s*(hw-ww/2-0.001*len)-cx,key=s<0?"wheel0":"wheel1";
    const sec=(tk,items,y,z)=>{const G=new THREE.Group();G.userData.role="trk";tk.z0=z;G.userData.tk=tk;G.position.set(x,y,z);
      const m=new THREE.Mesh(detailMerge(D,items),M.rubber);m.userData.part=key;G.add(m);g.add(G);};
    const run=[];for(let i=0;i<nR;i++)run.push(-zs+(i+0.5)*pR);
    sec({kind:"top",p:pR},run.map(z=>({n:"dt_trk_link",m:T(0,0,z,pR)})),wr+ri,cy);
    sec({kind:"bot",p:pR},run.map(z=>({n:"dt_trk_link",m:T(Math.PI,0,z,pR)})),wr-ri,cy);
    for(const e of [-1,1]){const items=[];   // the front end (-z) turns the top run down; the back end brings the bottom run up
      for(let i=0;i<nA;i++){const th=(i+0.5)*pA+(e>0?Math.PI:0),m=new THREE.Matrix4().makeRotationX(-th).multiply(T(0,ri,0,ri*pA*1.05));items.push({n:"dt_trk_link",m});}
      sec({kind:"arc",p:pA,pr:pR},items,wr,cy+e*zs);}
    for(const e of [-1,1])roll(x,wr,cy+e*zs,ri,key,D)("dt_trk_sprocket",hub,s*ww*0.86,ri);
    /* the road wheels are plain discs, so nobody sees them turn: one still mesh a side */
    const nM=Math.max(0,Math.min(lite?2:4,Math.floor(2*zs/(ri*1.5))-1)),rm=ri*0.66,road=[];
    for(let i=1;i<=nM;i++)road.push({n:"dt_trk_wheel",m:new THREE.Matrix4().makeScale(s*ww*0.86,rm,rm).setPosition(0,rm-ri,-zs+2*zs*i/(nM+1))});
    if(nM){const m=new THREE.Mesh(detailMerge(D,road),M.alu);m.position.set(x,wr,cy);m.userData.part=key;g.add(m);}
    /* the beam the road wheels hang on: set back behind their faces, so the belt's inside isn't an empty slot */
    const bm=new THREE.Mesh(new THREE.BoxGeometry(ww*0.5,ri*(lite?1.95:1.5),Math.max(0.001,2*zs-ri*0.6)),M.frame);bm.position.set(x-s*ww*0.12,wr+(lite?0:ri*0.1),cy);bm.userData.part=key;g.add(bm);}}

/* ---- shuffler legs (0.1.34, wheelbase legs): at each wheel's place a thigh over the cam, two shin plates and a
   treaded foot, in a group (role "leg") that app/arena lifts and swings in turn as the bot walks (B.wheelA). The hip, the
   gearbox behind it, stays on the hull ---- */
function botLegs(g,wheels,k){const M=V.mats,{P,ww,cx,Wh,hub,lh}=k;
  wheels.forEach(p=>{const s=Math.sign(p.pos[0]||1),q=P(p.pos[0],p.pos[1]),x=s*(k.hw+ww*0.8)-cx,G=new THREE.Group();G.userData.role="leg";
    G.userData.ph=(p.pos[1]<0)!==(p.pos[0]<0)?Math.PI:0;   // opposite corners step together
    G.position.set(x,0,q[1]);g.add(G);
    for(const [n,m] of [["wh_leg_thigh",hub],["wh_leg_shin",M.alu],["wh_leg_foot",M.rubber]])wheelPiece(G,Wh,n,m,p.key,0,0,0,s*ww,lh,lh);
    wheelPiece(g,Wh,"wh_leg_hip",M.frame,p.key,x,0,q[1],s*ww,lh,lh);});}

/* ---- the wheel layouts' extra parts (0.1.31, PARTS.wheelbase; tools/blender-bot-wheels.py):
     swerve   a fork over each wheel, a collar where it comes through the deck, the steering ring and a turret cap
     caster   a small wheel (it turns) at the back, under a swivel fork that reaches up to the chassis ---- */
function botWheelParts(g,b,wl,Wh,k){const M=V.mats,{P,wheels,wx,wrOf,topAt,wr,ww,cx,clr,lite,kit,hub,add,roll}=k;
  if(wl.id==="swerve")for(const p of wheels){const z=P(p.pos[0],p.pos[1])[1],x=wx(p)-cx,r=wrOf(p);
    for(const [n,m] of [["wh_swerve",M.frame],["wh_swv_ring",M.steel],["wh_swv_cap",hub]])wheelPiece(g,Wh,n,m,p.key,x,r,z,ww/0.8,r,r);
    const y0=topAt(p.pos[1])-0.0005,h=r*2.2-y0;if(h>0)add(new THREE.CylinderGeometry(r*0.42,r*0.48,h,lite?10:24,1,true),M.frame,x,y0+h/2,z,p.key);}
  const c=b.parts.find(p=>p.caster);if(!c)return;
  const cr=Math.max(wr*0.35,Math.min(wr*0.7,clr/1.68)),q=P(0,c.pos[1]),cw=cr*0.62;
  const put=roll(-cx,cr,q[1],cr,"caster",kit);put(lite?"dt_tyre_lo":"dt_tyre_pu",tyreMat("pu"),cw,cr);put("dt_hub_star",hub,cw,cr);
  wheelPiece(g,Wh,"wh_caster",M.frame,"caster",-cx,cr,q[1],cr,cr*Math.max(1,clr/(1.68*cr)),cr);}   // stretched up to the chassis when it rides high
