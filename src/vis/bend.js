/* ---- vis/bend.js: bent wheels and crumpled plates (0.1.81), on every tier. The sim bends a wheel and crumples a plate as
   their hp goes (sim/damage.js), so what is drawn comes from the same number, the share of hp lost (u.wear, vis/wear.js),
   and a replay or a mended part shows it right with nothing to remember.
     wheels   a bent wheel leans in at the top, points a little off and wobbles as it rolls; nothing is added to draw.
              Wheels only: a track or a leg has no axle to bend
     plates   past BEND.at of its hp lost a plate is swapped for a creased copy of itself, and past the second step for a
              worse one: its big triangles are cut smaller and pushed out along seeded folds. Lite cuts them coarser. The
              copies belong to this bot on the screen and go with it (disposeClone, vis/bot.js) ---- */
const BEND={from:0.1,full:0.8,          // the share of a wheel's hp lost where its bend shows and where it is at its worst (DAMAGE.bendFrom, bendFull)
  camber:0.34,toe:0.2,wobble:0.13,      // a wheel at its worst: lean and pointing (rad), and how far it wobbles round them
  at:[0.35,0.65],amp:[0.035,0.075],     // the two steps of a crumpled plate: hp lost, and the depth of its folds (x the bot's length)
  rim:0.7,                              // how far out from the middle the top plate starts to curl (1 its edge)
  cut:{lite:0.2,full:0.1,ultra:0.1}};   // the longest edge left in a crumpled plate (x the bot's length)
const BEND_OUT={front:[0,0,-1],back:[0,0,1],left:[-1,0,0],right:[1,0,0],top:[0,1,0]};
/* 0 to 1 from a part's key, so its bend is the same in every replay (vis/wear.js uses it too) */
function bendSeed(k){let h=0;for(let i=0;i<k.length;i++)h=(h*31+k.charCodeAt(i))&1023;return h/1024;}
/* a creased copy of a plate's mesh: M takes the mesh into the bot's frame, out is the way its face looks, s the longest
   edge to leave and amp the depth of the folds, both in the bot's units */
function crumpleGeo(geo,M,out,seed,s,amp,L){const src=geo.index?geo.toNonIndexed():geo,at=src.attributes,names=["position"].concat(Object.keys(at).filter(n=>n!=="position"&&n!=="normal")),size=names.map(n=>at[n].itemSize);
  const v=i=>{const o=[];names.forEach((n,j)=>{for(let k=0;k<size[j];k++)o.push(at[n].array[i*size[j]+k]);});const p=new THREE.Vector3(o[0],o[1],o[2]).applyMatrix4(M);o[0]=p.x;o[1]=p.y;o[2]=p.z;return o;};
  const d2=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2,mid=(a,b)=>a.map((x,i)=>(x+b[i])/2),todo=[],done=[];
  for(let i=0;i<at.position.count;i+=3)todo.push([v(i),v(i+1),v(i+2)]);
  /* cut each triangle across its longest edge until none is longer than s; two that share an edge cut it at the same point */
  while(todo.length){const [a,b,c]=todo.pop(),x=d2(a,b),y=d2(b,c),z=d2(c,a);
    if(Math.max(x,y,z)<=s*s||todo.length+done.length>4000){done.push(a,b,c);continue;}
    if(x>=y&&x>=z){const m=mid(a,b);todo.push([a,m,c],[m,b,c]);}else if(y>=z){const m=mid(b,c);todo.push([a,b,m],[a,m,c]);}else{const m=mid(c,a);todo.push([a,b,m],[m,b,c]);}}
  /* folds: two saw-toothed waves crossing at a seeded angle, so the plate rises in ridges with straight creases */
  const u=out[0]?2:0,w=out[1]?2:1,saw=t=>Math.abs(((t%2)+2)%2-1),an=seed*Math.PI,wave=q=>{const a=q[u]/L,b=q[w]/L;
    return edge(q)*(0.6*saw(5*(a*Math.cos(an)+b*Math.sin(an))+seed*7)+0.4*saw(8*(b*Math.cos(an)-a*Math.sin(an))+seed*13));};
  /* the top carries the badge, the motors and the hatches, so only its rim curls up: the middle stays under them */
  const hu=Math.max(...done.map(q=>Math.abs(q[u]))),hw=Math.max(...done.map(q=>Math.abs(q[w]))),edge=q=>{if(!out[1])return 1;const e=Math.max(Math.abs(q[u])/hu,Math.abs(q[w])/hw);return Math.max(0,(e-BEND.rim)/(1-BEND.rim))**1.5;};
  const pos=[],rest=names.slice(1).map(()=>[]),I=new THREE.Matrix4().copy(M).invert(),p=new THREE.Vector3();
  for(const q of done){const h=wave(q)*amp;p.set(q[0]+out[0]*h,q[1]+out[1]*h,q[2]+out[2]*h);p.setComponent(w,p.getComponent(w)-h*0.35);p.applyMatrix4(I);pos.push(p.x,p.y,p.z);
    let k=3;rest.forEach((r,j)=>{for(let i=0;i<size[j+1];i++)r.push(q[k++]);});}
  const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));rest.forEach((r,j)=>g.setAttribute(names[j+1],new THREE.Float32BufferAttribute(r,size[j+1])));
  g.computeVertexNormals();return g;}
/* the plates of bot mesh g to the step their wear asks for (back to the flat plate when it is mended) */
function bendPlates(g){const u=g.userData,w=u.wear,parts=u.parts||{};
  for(const key in parts){const face=key.indexOf("armour_")===0&&BEND_OUT[key.slice(7)];if(!face)continue;
    const x=w[key]||0,step=x>=BEND.at[1]?2:x>=BEND.at[0]?1:0;
    for(const p of parts[key]){const d=p.userData;if((d.crumple||0)===step)continue;d.crumple=step;d.flat=d.flat||p.geometry;
      if(p.geometry!==d.flat)p.geometry.dispose();
      if(!step){p.geometry=d.flat;continue;}
      p.updateMatrixWorld(true);const L=u.L||0.3,M=new THREE.Matrix4().copy(g.matrixWorld).invert().multiply(p.matrixWorld);
      p.geometry=crumpleGeo(d.flat,M,face,bendSeed(key),BEND.cut[V.tier]*L,BEND.amp[step-1]*L,L);}}}
/* each frame: the bent wheels, after arenaTick has rolled them. Turned in the order lean, point, roll, so the lean stays put */
function bendWheels(u){const w=u.wear;if(!w||!u.trk)return;
  for(const G of u.trk){const t=G.userData.tk,x=t.key?w[t.key]||0:0,k=Math.max(0,Math.min(1,(x-BEND.from)/(BEND.full-BEND.from)));
    if(!k){if(G.rotation.z||G.rotation.y)G.rotation.y=G.rotation.z=0;continue;}
    const s=G.position.x<0?-1:1,a=G.rotation.x,b=V.run.reduce?0:BEND.wobble;G.rotation.order="ZYX";
    G.rotation.z=k*(s*BEND.camber+b*Math.cos(a));G.rotation.y=k*((bendSeed(t.key)-0.5)*2*BEND.toe+b*Math.sin(a));}}
