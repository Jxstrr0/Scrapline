/* ---- vis/bot-arms.js: the weapons that lift, strike, squeeze, stab and burn. buildWeapon (called by buildBot, vis/bot.js) hands
   the spinning ones to buildSpinner (vis/bot-spin.js) and draws the rest as machines, on every tier in code, so each fits its
   bot's sizes with nothing stretched: plates cut from a side view (akCut), bent sheet (akSheet), turned parts (akTurn).
     wedge     a bent steel sheet with a ground lip, on dark ribs       flipper  one scoop from the hinge to the floor
     lifter    two forks hung from a shaft on the deck                  hammer   a drilled arm in a tower, a pointed steel head
     grabber   the lifter's forks and a toothed jaw on the same shaft   clamp    the same, heavier, with a pad and side rams
     crusher   a curved beak, two rams, two prongs under it             spear    a gas ram on the deck, the point through a gland
     flame     a gas bottle, a hose and a burner (flameJet)             none     a pusher's plain plate
   What hits is bright metal, what holds it is dark (pal.frame), the motors and bottles wear the team's accent. A bracket bolted
   to the bot carries the part key "chassis", so it stays as a stump when the weapon is torn off.
   vis/arena.js moves the groups by their userData.role (forks, flip, arm, jaw, spear, flame): keep the roles, and each
   group's origin at its hinge. ---- */

/* a bag of pieces baked into one mesh per material (a draw call each) in par, all with the part key part. Each piece is a closed
   solid placed by put; its faces are turned outwards and its normals are smooth across edges under 40 degrees, hard over */
function akKit(par,part){const by=new Map(),mx=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),one=new THREE.Vector3(1,1,1),at=new THREE.Vector3();
  return{put(geo,mat,x,y,z,rx,ry,rz){const g=geo.index?geo.toNonIndexed():geo;
      mx.compose(at.set(x||0,y||0,z||0),q.setFromEuler(e.set(rx||0,ry||0,rz||0)),one);g.applyMatrix4(mx);
      let o=by.get(mat);if(!o)by.set(mat,o={p:[],n:[]});akBake(g.attributes.position.array,o);if(g!==geo)g.dispose();geo.dispose();return this;},
    done(){for(const [mat,o] of by){const ge=new THREE.BufferGeometry();ge.setAttribute("position",new THREE.Float32BufferAttribute(o.p,3));ge.setAttribute("normal",new THREE.Float32BufferAttribute(o.n,3));
      const m=new THREE.Mesh(ge,mat);if(part)m.userData.part=part;par.add(m);}}};}
function akBake(P,out){let vol=0;const F=[],near=new Map(),key=i=>(Math.round(P[i]*1e5)*262144+Math.round(P[i+1]*1e5))*262144+Math.round(P[i+2]*1e5);   // 0.01 mm
  for(let i=0;i<P.length;i+=9){const ux=P[i+3]-P[i],uy=P[i+4]-P[i+1],uz=P[i+5]-P[i+2],vx=P[i+6]-P[i],vy=P[i+7]-P[i+1],vz=P[i+8]-P[i+2],
      n=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx],l=Math.hypot(n[0],n[1],n[2]);if(l<1e-12)continue;   // a lathe's empty triangles on the axis
    vol+=P[i]*n[0]+P[i+1]*n[1]+P[i+2]*n[2];const f={i,n,u:[n[0]/l,n[1]/l,n[2]/l],k:[key(i),key(i+3),key(i+6)]};F.push(f);
    for(const k of f.k){const a=near.get(k);if(a)a.push(f);else near.set(k,[f]);}}
  const s=vol<0?-1:1;for(const f of F)for(let c=0;c<3;c++){const j=s<0?2-c:c,a=f.i+j*3;let x=0,y=0,z=0;
    for(const h of near.get(f.k[j]))if(h.u[0]*f.u[0]+h.u[1]*f.u[1]+h.u[2]*f.u[2]>0.766){x+=h.n[0];y+=h.n[1];z+=h.n[2];}   // cos 40
    const l=Math.hypot(x,y,z)*s||1;out.p.push(P[a],P[a+1],P[a+2]);out.n.push(x/l,y/l,z/l);}}
/* a plate w thick along x, cut to a side view pts [[z, y], ...], with round holes [[z, y, r], ...] and a chamfer c */
function akCut(pts,w,c,holes){const s=new THREE.Shape();pts.forEach((p,i)=>i?s.lineTo(p[0],p[1]):s.moveTo(p[0],p[1]));s.closePath();
  for(const h of holes||[]){const o=new THREE.Path();o.absarc(h[0],h[1],h[2],0,Math.PI*2,true);s.holes.push(o);}
  c=c||0;const e=new THREE.ExtrudeGeometry(s,{depth:w-2*c,bevelEnabled:c>0,bevelThickness:c,bevelSize:c,bevelOffset:-c,bevelSegments:1,curveSegments:5});
  e.translate(0,0,-w/2+c);e.rotateY(-Math.PI/2);return e;}
/* the same lying flat: pts [[x, z], ...] seen from above, t thick */
function akFlat(pts,t,c,holes){const e=akCut(pts,t,c,holes);e.applyMatrix4(new THREE.Matrix4().set(0,0,1,0,1,0,0,0,0,1,0,0,0,0,0,1));return e;}
/* a sheet w wide and t thick, bent along path [[z, y], ...] from its lip up: the path is its face, the thickness goes behind
   it, and the lip is ground to an edge at the path's first point */
function akSheet(path,w,t){const n=path.length,dir=i=>{const a=path[i],b=path[i+1],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return[(b[0]-a[0])/l,(b[1]-a[1])/l];},back=[];
  for(let i=0;i<n;i++){const a=dir(Math.max(0,i-1)),b=dir(Math.min(n-2,i)),mx=a[1]+b[1],my=-a[0]-b[0],k=2*t/Math.max(0.5,mx*mx+my*my);back.push([path[i][0]+mx*k,path[i][1]+my*k]);}
  const d=dir(0);if(d[1]>0.05)back[0]=[path[0][0]+t/d[1],path[0][1]];
  return akCut(path.concat(back.reverse()),w,0);}
/* a turned part: prof [[r, a], ...] round its own axis, which points along ax ("x", "y", "z", "-x" or "-z", which is forwards) */
function akTurn(prof,n,ax){const P=prof.map(p=>new THREE.Vector2(p[0],p[1]));if(prof[0][0]>0)P.unshift(new THREE.Vector2(0,prof[0][1]));if(prof[prof.length-1][0]>0)P.push(new THREE.Vector2(0,prof[prof.length-1][1]));
  const g=new THREE.LatheGeometry(P,n);if(ax==="x")g.rotateZ(-Math.PI/2);else if(ax==="-x")g.rotateZ(Math.PI/2);else if(ax==="z")g.rotateX(Math.PI/2);else if(ax==="-z")g.rotateX(-Math.PI/2);return g;}
/* a rod r thick, l long, its middle at the origin */
function akRod(r,l,n,ax){return akTurn([[r,-l/2],[r,l/2]],n,ax);}
/* the rod between two points of a side view ([z, y]) at x */
function akStrut(kit,mat,r,a,b,x,n){kit.put(akRod(r,Math.hypot(b[0]-a[0],b[1]-a[1]),n,"z"),mat,x,(a[1]+b[1])/2,(a[0]+b[0])/2,-Math.atan2(b[1]-a[1],b[0]-a[0]));}
/* n + 1 points along a curve from a to c, pulled towards b */
function akBow(a,b,c,n){const o=[];for(let i=0;i<=n;i++){const t=i/n,s=1-t;o.push([a[0]*s*s+2*b[0]*s*t+c[0]*t*t,a[1]*s*s+2*b[1]*s*t+c[1]*t*t]);}return o;}
/* a hose r thick through pts [[x, y, z], ...] */
function akHose(pts,r,lite){return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(p[0],p[1],p[2]))),lite?7:14,r,lite?3:7,false);}
/* hex bolt heads r across, along ax, at pts [[x, y, z], ...]; Lite has none */
function akBolts(kit,mat,pts,r,ax,lite){if(!lite)for(const p of pts)kit.put(akTurn([[r,0],[r,r*0.8]],6,ax),mat,p[0],p[1],p[2]);}
/* a gas bottle r thick and l long, along z: domed ends, a neck and a valve at the back */
function akBottle(kit,pal,mat,r,l,x,y,z,lite){const h=l/2,n=lite?8:18;
  kit.put(akTurn(lite?[[r*0.55,-h],[r,-h+r*0.6],[r,h-r*0.6],[r*0.55,h]]:[[r*0.3,-h],[r*0.75,-h+r*0.18],[r,-h+r*0.7],[r,h-r*0.7],[r*0.75,h-r*0.18],[r*0.3,h]],n,"z"),mat,x,y,z);
  kit.put(akRod(r*0.26,r*0.9,lite?6:10,"z"),pal.frame,x,y,z+h+r*0.3);
  if(!lite)kit.put(akTurn([[r*0.55,-r*0.12],[r*0.55,r*0.12]],8,"z"),pal.frame,x,y,z+h+r*0.75);}
/* a burner, its mouth at z - d: a pipe and a flared bell in a dark guard, and an igniter beside it */
function akBurner(kit,pal,mat,x,y,z,r,d,lite){const n=lite?8:16;
  kit.put(akTurn([[r*0.5,0],[r*0.5,d*0.45],[r*0.85,d*0.7],[r,d],[r*0.72,d],[r*0.4,d*0.72]],n,"-z"),mat,x,y,z);
  kit.put(akTurn([[r*1.15,d*0.1],[r*1.15,d*0.36]],lite?6:n,"-z"),pal.frame,x,y,z);
  if(!lite)kit.put(akRod(r*0.18,d*0.8,6,"z"),pal.frame,x,y+r*1.25,z-d*0.5);}
/* the metal a weapon is made of, from the build */
function akMetal(b){const M=V.mats,id=b.cfg.weaponMaterial;return id==="alu"?M.alu:id==="ti"?M.ti:M.steel;}

function buildWeapon(g,b,k){const M=V.mats,w=b.weapon,T=w.type,{pal,P,hl,H,clr,bodyH,bh,len,front,lift}=k;
  if(T==="spinner"||T==="saw"){buildSpinner(g,b,k);return;}
  const lite=V.tier==="lite",u=len,Wd=b.widthM,L=b.lengthM,fz=front[1],cx=front[0],hit=akMetal(b),ch=lite?0:0.0008*u,n1=lite?7:20;
  const reach=Math.max(0.01*u,w.reachM||0.04),y0=H+lift;   // y0: the deck the weapon stands on
  const grp=(role,x,y,z)=>{const o=new THREE.Group();o.userData.role=role;o.position.set(x,y,z);g.add(o);return o;};
  const st=akKit(g,"chassis"),wp=akKit(g,"weapon");   // what is bolted to the bot, and what goes with the weapon but does not move

  if(T==="wedge"){const top=clr+bh*0.95,t=0.0035*u;
    wp.put(akSheet([[-reach,0.0005*u],[-reach*0.46,top*0.45],[-0.003*u,top]],Wd,t),hit,cx,0,fz);
    /* a dark clamp bar along the top edge, and ribs under the sheet */
    const a=Math.atan2(top*0.55,reach*0.46),bw=0.011*u;wp.put(plateGeo(Wd,bw,0.003*u,ch),pal.frame,cx,top-Math.sin(a)*bw*0.62+Math.cos(a)*0.001*u,fz-0.003*u-Math.cos(a)*bw*0.62-Math.sin(a)*0.001*u,Math.PI/2-a);
    for(const s of lite?[-1,1]:[-1,-0.34,0.34,1])wp.put(akCut([[-reach*0.72,0.001*u],[0,0.001*u],[0,top*0.9],[-reach*0.4,top*0.42]],0.005*u),pal.frame,cx+s*(Wd*0.48-0.0025*u),0,fz);
    const bx=[];for(let i=0;i<7;i++)bx.push([cx+(i/6-0.5)*Wd*0.9,top-Math.sin(a)*bw*0.62+0.002*u,fz-0.003*u-Math.cos(a)*bw*0.62-0.002*u]);
    akBolts(wp,hit,bx,0.0028*u,"y",lite);wp.done();return;}

  if(T==="flipper"){const D=L*0.55,hy=y0+0.008*u,zh=fz+D,t=0.0035*u,f=grp("flip",cx,hy,zh),fk=akKit(f,"weapon"),hp=w.id==="flipper2",wf=Wd*0.94,wb=Wd*0.58;
    /* the scoop, one piece from the hinge over the deck and down to the floor, narrower at the hinge, drilled out */
    const pl=[[-wb/2,0.004*u],[wb/2,0.004*u],[wf/2,-D*0.52],[wf/2,-D],[-wf/2,-D],[-wf/2,-D*0.52]];
    fk.put(akFlat(pl,t,lite?0:0.0007*u,lite?null:[[-Wd*0.35,-D*0.74,0.0085*u],[Wd*0.35,-D*0.74,0.0085*u],[-Wd*0.27,-D*0.46,0.007*u],[Wd*0.27,-D*0.46,0.007*u]]),hit,0,0,0);
    const yf=-hy+0.0006*u,yt=t/2;fk.put(akSheet([[-D-reach,yf],[-D-reach*0.5,yf*0.56],[-D-0.004*u,yt-0.003*u],[-D+0.002*u,yt]],wf,t),hit,0,0,0);
    /* two dark ribs down its length, folded over the nose, and the team's panel between them */
    const rh=0.007*u,rib=[[0.004*u,0],[0.002*u,rh],[-D-0.004*u,rh],[-D-reach*0.42,yf*0.47],[-D-reach*0.36,yf*0.47],[-D+0.002*u,-0.002*u]],top=b.cfg.armour&&b.cfg.armour.top;
    for(const s of [-1,1])fk.put(akCut(rib,0.006*u,ch),pal.frame,s*Wd*0.17,yt*0.6,0);
    fk.put(plateGeo(Wd*0.26,D*0.5,0.0016*u,0),/^hdpe/.test(top||"")?pal.accent:pal.main,0,yt+0.0008*u,-D*0.62,-Math.PI/2);
    /* the hinge: a steel shaft in three dark blocks; the high-pressure one has its gas reservoir along the hinge */
    fk.put(akRod(0.0055*u,wb+0.012*u,lite?5:14,"x"),M.steel,0,0,0);
    for(const x of lite?[-0.36,0.36]:[-0.36,0,0.36])st.put(akCut([[-0.009*u,-0.008*u],[0.014*u,-0.008*u],[0.007*u,0.008*u],[-0.007*u,0.008*u]],0.012*u,ch),pal.frame,cx+x*Wd*(x&&0.95),hy,zh);
    if(hp){const r=0.011*u;st.put(akTurn([[r*0.5,-Wd*0.27],[r,-Wd*0.24],[r,Wd*0.24],[r*0.5,Wd*0.27]],n1,"x"),pal.accent,cx,y0+r*0.95,zh+0.024*u);
      for(const s of [-1,1])st.put(akCut([[-r*1.25,0],[r*1.25,0],[r*1.25,r*1.2],[r*0.7,r*2.15],[-r*0.7,r*2.15],[-r*1.25,r*1.2]],0.006*u,ch),pal.frame,cx+s*Wd*0.15,y0,zh+0.024*u);}
    /* the rams under it, seen when it fires */
    for(const s of lite?[0]:[-1,1]){fk.put(akRod(0.0045*u,0.03*u,lite?6:10,"y"),M.steel,s*Wd*0.1,-0.016*u,-0.04*u);st.put(akRod(0.009*u,0.006*u,lite?6:14,"y"),pal.frame,cx+s*Wd*0.1,y0+0.002*u,zh-0.045*u);}
    if(!lite)akBolts(fk,M.steel,[-1,1].flatMap(s=>[-0.3,-0.6,-0.88].map(z=>[s*Wd*0.17,rh+yt*0.5,z*D])),0.0026*u,"y");
    fk.done();st.done();return;}

  if(T==="lifter"||T==="grabber"){const grab=T==="grabber",cl=!!w.clamp,hy=y0+0.015*u,zh=fz+0.05*u,G=-0.05*u,yb=-hy+Math.min(clr*0.4,0.003*u),tip=G-reach,xf=grab?Wd*0.2:Wd*0.27,xt=grab?Wd*0.29:Wd*0.38,xj=Wd*(cl?0.4:0.38);
    /* the forks: a dark arm from the shaft over the front edge and down it, with a bright blade along the floor */
    const f=grp("forks",cx,hy,zh),fk=akKit(f,"weapon");f.userData.len=reach-G;
    const arm=[[0.011*u,-0.006*u],[0.011*u,0.005*u],[0.004*u,0.011*u],[G+0.004*u,0.010*u],[G-0.014*u,0],[G-0.016*u,yb+0.013*u],[G-reach*0.45,yb+0.004*u],[G-reach*0.45,yb],[G-0.002*u,yb],[G-0.002*u,-0.008*u],[G+0.012*u,-0.004*u],[0.002*u,-0.010*u]];
    for(const s of [-1,1]){fk.put(akCut(arm,0.009*u,ch,lite?null:[[G*0.55,0.0025*u,0.0035*u]]),pal.frame,s*xf,0,0);
      fk.put(akSheet([[tip,yb],[G-reach*0.5,yb+0.0055*u],[G-0.004*u,yb+0.0085*u]],Wd*(grab?0.13:0.16),0.0045*u),hit,s*xf,0,0);
      akBolts(fk,M.steel,[[s*(xf+0.0045*u),-hy+clr+bodyH*0.45,G-0.0085*u],[s*(xf+0.0045*u),-hy+clr+bodyH*0.75,G-0.0075*u]],0.0026*u,s<0?"-x":"x",lite);}
    fk.put(akRod(0.0045*u,xf*2,lite?5:12,"x"),M.steel,0,-0.001*u,G+0.0005*u);
    /* on the deck: the shaft in two towers, the gearmotor on it between the arms */
    const tw=[[-0.018*u,-0.015*u],[0.022*u,-0.015*u],[0.022*u,-0.011*u],[0.008*u,0.008*u],[-0.007*u,0.008*u],[-0.018*u,-0.009*u]],mr=(cl?0.0125:0.0105)*u,ml=xf-0.009*u;
    for(const s of [-1,1]){st.put(akCut(tw,(cl?0.01:0.007)*u,ch),pal.frame,cx+s*xt,hy,zh);
      if(!lite){st.put(akRod(0.0075*u,0.003*u,14,"x"),M.steel,cx+s*(xt+(cl?0.006:0.0045)*u),hy,zh);akBolts(st,M.steel,[[cx+s*xt,hy-0.0125*u,zh+0.0175*u]],0.003*u,"y");}}
    st.put(akRod(0.005*u,(grab?xj:xt)*2+0.012*u,lite?5:12,"x"),M.steel,cx,hy,zh);
    st.put(lite?akRod(mr,ml*2,7,"x"):akTurn([[mr*0.75,-ml],[mr,-ml+0.003*u],[mr,ml-0.003*u],[mr*0.75,ml]],n1,"x"),pal.accent,cx,hy,zh);
    if(!lite)for(const s of [-1,1])st.put(akRod(mr*1.12,0.006*u,n1,"x"),pal.frame,cx+s*ml*0.72,hy,zh);
    if(!lite)st.put(new THREE.BoxGeometry(ml*1.5,0.008*u,0.022*u),pal.frame,cx,y0+0.004*u,zh+0.002*u);
    fk.done();
    if(grab){const j=grp("jaw",cx,hy,zh),jk=akKit(j,"weapon"),yt=clr+bodyH*(cl?0.72:0.58)-hy,up=(cl?0.021:0.018)*u,ta=(cl?0.011:0.008)*u;j.userData.len=reach-G;j.rotation.x=0.35;
      /* the jaw: two arched arms outside the towers, joined at the tip by a toothed bar (a clamp: a bolted pad too) */
      const out=akBow([0.004*u,0.010*u],[G*0.7,up+0.014*u],[tip-0.001*u,up*0.35],lite?2:7),inn=akBow([tip+0.013*u,0],[G*0.7,up*0.6],[0.009*u,-0.009*u],lite?2:7);
      for(const s of [-1,1])jk.put(akCut([[0.011*u,0]].concat(out,[[tip,yt],[tip+0.006*u,yt+0.001*u]],inn),ta,ch,lite?null:[[G*0.75,up*0.72,0.004*u]]),pal.frame,s*xj,0,0);
      jk.put(akCut([[tip-0.002*u,yt+0.004*u],[tip-0.003*u,yt+0.019*u],[tip+0.006*u,yt+0.022*u],[tip+0.009*u,yt+0.004*u]],xj*2+ta,ch),hit,0,0,0);
      const nt=lite?3:cl?7:5;for(let i=0;i<nt;i++)jk.put(akTurn([[0.0062*u,0],[0.0008*u,0.011*u]],4,"y"),hit,(i/(nt-1)-0.5)*xj*1.8,yt+0.005*u,tip+0.0035*u,Math.PI);
      if(cl){jk.put(akSheet([[tip+0.004*u,up*0.35+0.004*u],[tip+0.026*u,up*0.92],[G*0.75,up*1.05]],xj*1.5,0.0035*u),hit,0,0,0);
        jk.put(akRod(0.0045*u,xj*2,lite?6:10,"x"),M.steel,0,up*0.7,G*0.75);
        /* and a ram a side pulling the jaw down, its barrel on the front corners of the deck */
        for(const s of [-1,1]){const a=[G+0.012*u,-0.013*u],c=[G*0.62,up*0.75];akStrut(jk,M.steel,0.0028*u,[a[0]*0.6+c[0]*0.4,a[1]*0.6+c[1]*0.4],c,s*(xj+0.0085*u),lite?5:8);
          akStrut(st,pal.accent,0.005*u,[a[0]+zh,a[1]+hy],[a[0]*0.45+c[0]*0.55+zh,a[1]*0.45+c[1]*0.55+hy],cx+s*(xj+0.0085*u),lite?6:12);}}
      jk.done();}
    st.done();return;}

  if(T==="hammer"){const al=L*0.7,hy=y0+0.028*u,zp=hl*0.3,a=grp("arm",0,hy,zp),up=new THREE.Group(),ak=akKit(up,"weapon");
    up.rotation.x=0.24;a.add(up);   // the arm sits this much up in its group, so the end of arena.js's swing lands the head in front of the bot and the arm clears the deck's edge
    /* a tapered arm, drilled out */
    ak.put(akCut([[0.022*u,-0.007*u],[0.026*u,0.002*u],[0.018*u,0.010*u],[0,0.012*u],[-al*0.55,0.0075*u],[-al-0.004*u,0.0055*u],[-al-0.004*u,-0.0055*u],[-al*0.55,-0.0065*u],[0,-0.011*u]],0.010*u,ch,lite?null:[[-al*0.2,0,0.0055*u],[-al*0.36,0,0.005*u],[-al*0.52,0,0.0045*u],[-al*0.67,0,0.0038*u]]),M.alu,0,0,0);
    /* the head: a collar on the arm, a flat poll on top and a hardened point below */
    ak.put(plateGeo(0.024*u,0.018*u,0.024*u,lite?0:0.002*u),pal.frame,0,0,-al);
    ak.put(akTurn([[0.0105*u,0.019*u],[0.013*u,0.017*u],[0.013*u,0.010*u],[0.009*u,0.008*u],[0.009*u,-0.008*u],[0.0145*u,-0.011*u],[0.0145*u,-0.019*u],[0.0105*u,-0.022*u],[0.001*u,-0.036*u]],lite?6:8,"y"),hit,0,0,-al);
    ak.done();
    /* the tower: two dark side plates on a base, the shaft, a motor on one end and its sprocket on the other */
    for(const s of [-1,1]){st.put(akCut([[-0.036*u,-0.028*u],[0.014*u,-0.028*u],[0.014*u,-0.022*u],[0.010*u,0.007*u],[0.005*u,0.012*u],[-0.005*u,0.012*u],[-0.011*u,0.006*u],[-0.036*u,-0.022*u]],0.006*u,ch,lite?null:[[-0.007*u,-0.014*u,0.0055*u]]),pal.frame,s*0.0145*u,hy,zp);}
    st.put(new THREE.BoxGeometry(0.052*u,0.004*u,0.052*u),pal.frame,0,y0+0.001*u,zp-0.011*u);
    st.put(akRod(0.005*u,0.05*u,lite?5:12,"x"),M.steel,0,hy,zp);
    st.put(akTurn([[0.011*u,0],[0.012*u,0.002*u],[0.012*u,0.027*u],[0.009*u,0.030*u]],n1,"x"),pal.accent,0.0185*u,hy,zp);
    st.put(akTurn([[0.013*u,0],[0.013*u,0.004*u]],lite?8:14,"x"),M.steel,-0.0235*u,hy,zp);
    if(!lite){st.put(akRod(0.0125*u,0.004*u,n1,"x"),pal.frame,0.041*u,hy,zp);akBolts(st,M.steel,[-1,1].flatMap(s=>[-0.034,0.011].map(z=>[s*0.0225*u,y0+0.003*u,zp+z*u])),0.0028*u,"y");}
    st.done();return;}

  if(T==="crusher"){const al=L*0.45,hy=y0+0.02*u,zh=fz+al*0.6,yt=clr+0.03*u-hy,a=grp("arm",cx,hy,zh),ak=akKit(a,"weapon");
    /* the beak: one thick curved plate to a point, dark doublers bolted over its back half */
    const nb=lite?4:12,out=akBow([0.013*u,0.007*u],[-al*0.72,0.078*u],[-al,yt],nb),inn=akBow([-al+0.008*u,yt+0.006*u],[-al*0.62,0.026*u],[0.004*u,-0.013*u],nb);
    ak.put(akCut([[0.014*u,-0.004*u]].concat(out,inn),0.016*u,lite?0:0.0016*u),hit,0,0,0);
    const h=nb>>1,o2=out.slice(0,h+1).map(p=>[p[0],p[1]-0.004*u]),i2=inn.slice(nb-h).map(p=>[p[0],p[1]+0.003*u]);
    for(const s of [-1,1]){ak.put(akCut([[0.011*u,-0.003*u]].concat(o2,i2),0.004*u,ch),pal.frame,s*0.0098*u,0,0);
      if(!lite)akBolts(ak,M.steel,[[s*0.0118*u,0.024*u,-al*0.36],[s*0.0118*u,0.013*u,-al*0.17]],0.0035*u,s<0?"-x":"x");}
    /* two rams from the deck's front edge up to a pin through the beak */
    const c=[-al*0.4,0.024*u],d=[-al*0.6+0.016*u,-0.016*u];ak.put(akRod(0.0045*u,0.072*u,lite?5:12,"x"),M.steel,0,c[1],c[0]);
    for(const s of [-1,1]){akStrut(ak,M.steel,0.0036*u,[(c[0]+d[0])/2,(c[1]+d[1])/2],c,s*0.029*u,lite?5:10);
      akStrut(st,pal.accent,0.0072*u,[d[0]+zh,d[1]+hy],[c[0]*0.58+d[0]*0.42+zh,c[1]*0.58+d[1]*0.42+hy],cx+s*0.029*u,lite?7:16);
      st.put(akCut([[-0.011*u,0],[0.011*u,0],[0.007*u,0.009*u],[-0.007*u,0.009*u]],0.018*u,ch),pal.frame,cx+s*0.029*u,y0,zh+d[0]);
      st.put(akCut([[-0.018*u,-0.02*u],[0.024*u,-0.02*u],[0.024*u,-0.015*u],[0.009*u,0.008*u],[-0.007*u,0.008*u]],0.006*u,ch),pal.frame,cx+s*0.0158*u,hy,zh);}
    st.put(akRod(0.0055*u,0.044*u,lite?5:12,"x"),M.steel,cx,hy,zh);ak.done();st.done();
    /* the lower jaw: two prongs from a plate on the front */
    const jy=clr+0.002*u,jl=al*0.38;for(const s of [-1,1])wp.put(akCut([[0,0],[0,0.013*u],[-0.006*u,0.011*u],[-jl*0.55,0.006*u],[-jl,0.009*u],[-jl*0.94,0]],0.010*u,ch),hit,cx+s*0.021*u,jy,fz);
    wp.put(plateGeo(0.066*u,bodyH*0.55,0.006*u,ch),pal.frame,cx,clr+bodyH*0.3,fz-0.003*u);
    akBolts(wp,hit,[-1,1].map(s=>[cx+s*0.026*u,clr+bodyH*0.48,fz-0.006*u]),0.003*u,"-z",lite);wp.done();return;}

  /* a spear's ram and a flamethrower's bottle lie along the deck, down the slope of a wedge body's lid */
  if(T==="spear"||T==="flame"){const drop=bodyH-bh,tilt=drop>0?Math.atan2(drop,L*0.98):0,x=w.mountM?P(w.mountM[0],0)[0]:cx,zc=fz+L*(T==="spear"?0.3:0.31),dz=zc-(fz+L/2);
    const dk=new THREE.Group();dk.position.set(x,y0+(tilt?dz*Math.tan(tilt)+0.07*bodyH:0),zc);dk.rotation.x=-tilt;g.add(dk);const kt=akKit(dk,"weapon");
    const saddle=(r,z)=>kt.put(akCut([[-0.004*u,-0.002*u],[0.004*u,-0.002*u],[0.004*u,r*1.5],[0.0025*u,r*2.12],[-0.0025*u,r*2.12],[-0.004*u,r*1.5]],r*2.15,ch),pal.frame,0,0,z);
    if(T==="spear"){const r=0.0115*u,l=L*0.5,rr=0.006*u,y=clr+bodyH*0.5;
      kt.put(akTurn([[r*0.86,-l/2],[r*0.86,l/2]],n1,"z"),pal.accent,0,r,0);
      for(const s of [-1,1]){kt.put(plateGeo(r*2.25,r*2.15,0.012*u,lite?0:0.0015*u),pal.frame,0,r*1.02,s*(l/2-0.004*u));}
      if(!lite){for(const a of [-1,1])for(const c of [-1,1])kt.put(akRod(0.0017*u,l,6,"z"),M.steel,a*r*0.88,r+c*r*0.8,0);akBolts(kt,M.steel,[[0,r,l/2+0.002*u]],0.005*u,"z");saddle(r,0);}
      kt.put(akHose([[0,r,-l/2],[0,r*1.05,-l/2-0.009*u],[0,r*0.2,fz-zc-0.009*u],[0,-bodyH*0.3,fz-zc-0.008*u]],0.0034*u,lite),pal.frame,0,0,0);kt.done();
      /* the gland the rod slides through, on the front plate, and the rod with its point (role "spear") */
      const fa=b.armourMapJ&&b.armourMapJ.front,ft=fa&&fa.id!=="none"?Math.max(0.002*u,(fa.thickMm||0)/1000):0,z0=fz-ft;
      wp.put(akTurn([[0.0165*u,-0.002*u],[0.0165*u,0.004*u],[0.0115*u,0.006*u],[0.0105*u,0.011*u]],lite?8:18,"-z"),pal.frame,x,y,z0);
      if(!lite)akBolts(wp,M.steel,[0,1,2,3,4,5].map(i=>[x+Math.cos(i*Math.PI/3)*0.0138*u,y+Math.sin(i*Math.PI/3)*0.0138*u,z0-0.004*u]),0.0021*u,"-z");wp.done();
      const sp=grp("spear",x,y,z0),sk=akKit(sp,"weapon");sp.userData.stroke=w.strokeM||0.04;sp.userData.z0=z0;
      sk.put(akTurn([[rr,-0.048*u],[rr,0.004*u],[0.0095*u,0.006*u],[0.0095*u,0.011*u],[0.0085*u,0.013*u],[0.0062*u,0.020*u],[0.0006*u,0.034*u]],lite?6:8,"-z"),hit,0,0,0);sk.done();return;}
    const r=0.015*u,l=L*0.38,y=clr+bodyH*0.55,pl=0.03*u;
    akBottle(kt,pal,pal.accent,r,l,0,r*1.05,0,lite);for(const s of lite?[0]:[-1,1])saddle(r,s*l*0.27);
    kt.put(akHose([[0,r*1.05,l/2+r*0.6],[r*1.5,r*1.1,l/2+r*0.5],[r*1.75,r*0.5,0],[r*1.4,r*0.45,-l/2-0.004*u],[0.004*u,r*0.2,fz-zc-0.003*u],[0,y-dk.position.y,fz-zc-0.004*u]],0.0032*u,lite),pal.frame,0,0,0);kt.done();
    wp.put(plateGeo(0.028*u,0.024*u,0.007*u,ch),pal.frame,x,y,fz-0.003*u);akBurner(wp,pal,hit,x,y,fz-0.004*u,0.0115*u,pl-0.008*u,lite);
    akBolts(wp,hit,[-1,1].flatMap(a=>[-1,1].map(c=>[x+a*0.0115*u,y+c*0.0095*u,fz-0.0065*u])),0.0019*u,"-z",lite);wp.done();
    flameJet(g,x,y,fz-pl+0.004*u,(b.flame&&b.flame.reachM)||0.05,Wd*0.6,lite);return;}
  /* a pusher: a plate cut from the team's plastic on the front */
  if(!k.th("front"))k.add(plateGeo(Wd,bodyH*0.7,0.004*u,ch),pal.dye,cx,clr+bodyH*0.4,fz-0.002*u);}

/* 0.1.66: a flame out of a nozzle at (x, y, z), reaching forward (-z) reach and w wide: three see-through tongues fanned out, each
   closing to a point (Full and Ultra in three layers, added together, the inner ones shorter and paler; Lite in one, plain,
   with fewer sides), hidden until arena.js lights it (role "flame") */
function flameJet(g,x,y,z,reach,w,lite){const C=c=>new THREE.Color(c).convertSRGBToLinear(),fj=new THREE.Group();fj.userData.role="flame";
  const fan=Math.atan2(w*0.36,reach);
  for(const [col,op,s] of lite?[[0xff7a1a,0.6,1]]:[[0xff5a10,0.4,1],[0xff9a2a,0.45,0.72],[0xffe08a,0.6,0.45]]){
    const m=new THREE.MeshBasicMaterial({color:C(col),transparent:true,opacity:op,depthWrite:false,fog:false}),kt=akKit(fj);if(!lite)m.blending=THREE.AdditiveBlending;
    for(const a of [-1,0,1]){const l=reach*(0.35+0.65*s)*(a?0.86:1),r=w*0.2*s;
      kt.put(akTurn(lite?[[r*0.16,0],[r,l*0.5],[0,l]]:[[r*0.16,0],[r*0.6,l*0.22],[r,l*0.5],[r*0.72,l*0.74],[r*0.3,l*0.9],[0,l]],lite?5:10,"-z"),m,0,0,0,0,a*fan);}
    kt.done();}
  for(const c of fj.children)c.userData.own=true;
  fj.position.set(x,y,z);fj.visible=false;g.add(fj);return fj;}
