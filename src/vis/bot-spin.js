/* ---- vis/bot-spin.js: the weapons that spin. buildSpinner (called by buildWeapon, vis/bot-arms.js) draws the horizontal, vertical
   and undercutter discs, the drum, the eggbeater, the drisk, the saw, the shell, the ring, the meltybrain's tooth and the
   thwackbot's tail, with what holds them and the blur that shows at speed. The sim sets every size (weapon.radiusM and
   mountM): a drawn weapon reaches exactly as far as it hits. Models: models/bot-weapons.glb, models/bot-odd.glb. ---- */
function buildSpinner(g,b,k){const M=V.mats,w=b.weapon,T=w.type,id=w.id,{P,add,hw,hl,H,clr,bodyH,len,seg,front,bh,lift}=k;
  const r=Math.max(0.01*len,w.radiusM||0.04),mat=M.disc;
  const mount=w.mountM?P(w.mountM[0],id==="drisk"?Math.max(w.mountM[1],hl-r*0.65):w.mountM[1]):front;   // the drisk sits forward (as its bay, sim/build.js bayOf)
  /* Full and Ultra: a Blender piece (models/bot-weapons.glb, wpPiece) where one is loaded, else null and the coded box */
  const Wp=V.tier!=="lite"?botWeapons():null,pc=(par,name,m,x,y,z,sx,sy,sz,part)=>Wp?wpPiece(par,Wp,name,m,part,x,y,z,sx,sy,sz):null;
  const teeth=(grp,R,n,thick,axis)=>{for(let i=0;i<n;i++){const a=i*2*Math.PI/n,t=new THREE.Mesh(new THREE.BoxGeometry(R*0.32,thick*1.4,R*0.18),M.steel);
    t.position.set(Math.cos(a)*R,0,Math.sin(a)*R);t.rotation.y=-a;grp.add(t);}};
  /* 0.1.48, the Tooth count dial: nT teeth on a disc or a drum (two is stock, and the Blender tooth pieces are a pair, so
     any other count is drawn in code on every tier). barsX: nT bars round the x axis, for a drum, a drisk or a vertical disc */
  const nT=w.teeth||2,stockT=nT===2;
  const barsX=(grp,R,n,wx,ty,tz,m)=>{for(let i=0;i<n;i++){const a=i*2*Math.PI/n,t=new THREE.Mesh(new THREE.BoxGeometry(wx,ty,tz),m||M.steel);
    t.position.set(0,Math.cos(a)*R,Math.sin(a)*R);t.rotation.x=a;t.userData.part="weapon";grp.add(t);}};
  const spin=new THREE.Group();spin.userData.role="spin";
    /* 0.1.63, the thwackbot tail: a boom off the back with a steel head on the end. The whole bot spins about its centre of
       mass (app/arena turns the mesh, as for a meltybrain), so the "spin" is only the blur round it */
    if(w.thwack){const y=clr+bodyH*0.45,bt=Math.max(0.004*len,bodyH*0.16),bwd=Math.max(0.006*len,0.03*len),y0=-hl,y1=-hl-(w.boomM||0.1*len),hr=0.022*len;
      const bm=P(0,(y0+y1)/2),hd=P(0,y1+hr*0.4),c=P(w.mountM[0],w.mountM[1]);
      add(new THREE.BoxGeometry(bwd*1.8,bodyH*0.5,0.012*len),M.steel,bm[0],y,P(0,y0)[1],"weapon");   /* the bracket on the back face */
      add(new THREE.BoxGeometry(bwd,bt,y0-y1),M.alu,bm[0],y,bm[1],"weapon");   /* the boom */
      const hg=new THREE.CylinderGeometry(hr,hr,Math.max(bt*2.6,bodyH*0.7),V.tier==="lite"?10:18);add(hg,mat,hd[0],y,hd[1],"weapon");   /* the head */
      for(const sx of [-1,1])add(new THREE.BoxGeometry(hr*0.9,bt*1.4,hr*0.5),M.steel,hd[0]+sx*hr*1.15,y,hd[1],"weapon");   /* a tooth each side */
      g.add(spin);spin.position.set(c[0],y,c[1]);g.userData.melty=true;
      const blur=new THREE.Mesh(new THREE.CircleGeometry(r,seg),M.blur.clone());blur.userData.role="blur";blur.userData.own=true;blur.rotation.x=-Math.PI/2;
      blur.position.set(c[0],y+bt,c[1]);g.add(blur);
      return;}
    /* 0.1.34, the odd ones: all round the bot, at its middle. Full / Ultra: the Blender pieces (models/bot-odd.glb) */
    if(w.allRound){const Od=V.tier!=="lite"?botOdd():null,c=P(0,0),op=(name,m,y,sx,sy,sz)=>Od?shellAdd(spin,Od,name,m,"weapon",0,y,0,sx,sy,sz):null;
      if(id==="shell"){   /* a dome over the whole body, from just off the floor to above the lid, with two teeth on its rim */
        /* a lathe profile: a short wall, then a cone up to a flat crown, sized so the box's corners stay inside it */
        const y0=clr*0.6,R=r*1.08,h1=(H-y0)*1.05+0.003*len,hh=Math.max(h1+0.35*(H-y0),(k.crown||H)-y0+0.004*len);   /* the crown clears a dome under it (0.1.48.1: the dome used to show through) */
        if(!op("odd_shell",mat,0,R,hh,R)){const pr=[[0,0],[R,0],[R,h1],[R*0.6,hh],[0,hh]].map(q=>new THREE.Vector2(q[0],q[1]));
          const d=new THREE.Mesh(new THREE.LatheGeometry(pr,seg),mat);d.userData.part="weapon";spin.add(d);
          teeth(spin,R,2,Math.max(0.004*len,h1*0.5));}
        spin.position.set(c[0],y0,c[1]);spin.userData.topY=y0+hh;}
      else if(id==="ring"){   /* a toothed ring round the body at half its height, on four rollers */
        const tube=Math.max(0.003*len,r*0.08),y=clr+bodyH*0.45;
        if(!op("odd_ring",mat,0,r,r,r)){const d=new THREE.Mesh(new THREE.TorusGeometry(r,tube,6,seg*2),mat);d.rotation.x=Math.PI/2;d.userData.part="weapon";spin.add(d);teeth(spin,r,3,tube*2);}
        spin.position.set(c[0],y,c[1]);
        for(let i=0;i<4;i++){const a=Math.PI/4+i*Math.PI/2,rr=Math.min(r-tube,Math.hypot(hw,hl)*0.98);
          add(new THREE.CylinderGeometry(tube*1.6,tube*1.6,tube*3,10),M.steel,c[0]+Math.cos(a)*rr,y,c[1]+Math.sin(a)*rr);}}
      else{   /* the meltybrain: the whole bot spins (app/arena turns the mesh), so the "spin" is only its blur; one tooth on a corner */
        spin.position.set(c[0],clr+bodyH*0.5,c[1]);
        const tl=Math.max(0.01*len,r*0.32),tx=hw*0.95,tz=-hl*0.95,a=Math.atan2(tz,tx);
        const t=op("odd_tooth",M.steel,0,tl,Math.max(0.004*len,bodyH*0.5),tl*0.6);
        if(t){t.position.set(c[0]+tx,clr+bodyH*0.3,c[1]+tz);t.rotation.y=-a;g.add(t);}
        else{const b2=new THREE.Mesh(new THREE.BoxGeometry(tl,Math.max(0.004*len,bodyH*0.5),tl*0.6),M.steel);b2.position.set(c[0]+tx,clr+bodyH*0.3,c[1]+tz);b2.rotation.y=-a;b2.userData.part="weapon";g.add(b2);}
}
      g.add(spin);g.userData.melty=!!w.melty;
      const blur=new THREE.Mesh(new THREE.CircleGeometry(r*1.05,seg),M.blur.clone());blur.userData.role="blur";blur.userData.own=true;blur.rotation.x=-Math.PI/2;
      blur.position.set(c[0],id==="shell"?spin.userData.topY+0.002*len:spin.position.y+0.001*len,c[1]);g.add(blur);
      return;}
    if(id==="hsp"||id==="under"){const thick=Math.max(0.004*len,r*0.08);
      if(!wpDisc(spin,pc,"wp_disc",mat,r,thick,M,!stockT)){const d=new THREE.Mesh(new THREE.CylinderGeometry(r,r,thick,seg*2),mat);d.userData.part="weapon";spin.add(d);teeth(spin,r,nT,thick);}
      else if(!stockT)teeth(spin,r,nT,thick);
      const wd=k.wellD||0,dy=id==="under"?(wd?clr+Math.max(thick*0.6,wd*0.45):clr+thick):wd?k.boxTop-wd+thick*0.5+0.0015*len:clr+bodyH*0.55;
      spin.position.set(mount[0],dy,mount[1]);spin.userData.axis="y";
      if(wd){const y0=id==="under"?dy:k.boxTop-wd,y1=id==="under"?clr+wd:dy;   /* the hub, from the well's floor (the recess's roof) to the disc */
        if(y1>y0)add(new THREE.CylinderGeometry(r*0.15,r*0.15,y1-y0,12),M.steel,mount[0],(y0+y1)/2,mount[1]);}
      else if(id==="hsp")add(new THREE.CylinderGeometry(r*0.15,r*0.15,bodyH*0.5,12),M.steel,mount[0],clr+bodyH*0.3,mount[1]);}
    else{   // vertical disc, drum, saw: spin about the x axis
      /* 0.1.46: the eggbeater is as wide as a drum (an open frame: two bars between two cheeks); the drisk is a disc 0.9 of its radius thick */
      const drum=id==="drum",beater=id==="beater",drisk=id==="drisk",width=drum||beater?Math.min(b.widthM*0.7,Math.max(r*2,b.widthM*0.5)):drisk?r*0.9:Math.max(0.005*len,r*0.14);
      /* the pieces: a drum lies along x as modelled; a disc or saw is modelled flat, so it goes in a group turned onto its side */
      const side=new THREE.Group();side.rotation.z=Math.PI/2;
      const done=drum?!!pc(spin,"wp_drum",M.steel,0,0,0,width,r,r,"weapon")&&(stockT?pc(spin,"wp_drum_teeth",M.steel,0,0,0,width,r,r,"weapon"):barsX(spin,r*1.08,nT,width*0.8,r*0.34,r*0.26),true)
        :beater?stockT&&!!pc(spin,"wp_beater",mat,0,0,0,width,r,r,"weapon")   /* the frame is one piece with two bars: another count is the coded frame below */
        :drisk?!!pc(spin,"wp_drisk",mat,0,0,0,width,r,r,"weapon")&&(stockT?pc(spin,"wp_drisk_teeth",M.steel,0,0,0,width,r,r,"weapon"):barsX(spin,r*0.9,nT,width*1.04,r*0.26,r*0.3),true)
        :id==="saw"?!!pc(side,"wp_saw",mat,0,0,0,r,width,r,"weapon")&&(pc(side,"wp_disc_hub",M.steel,0,0,0,r*0.7,width,r*0.7,"weapon"),true)
        :wpDisc(side,pc,"wp_disc",mat,r,width,M,!stockT)&&(stockT||teeth(side,r,nT,width),true);
      if(done){if(side.children.length)spin.add(side);wpDiscUV(spin,mat);}
      else if(beater&&stockT){const bar=r*0.24;for(const s of [-1,1]){   /* coded (Lite): the two bars and the two cheeks of the frame */
        const t=new THREE.Mesh(new THREE.BoxGeometry(width,bar,bar*1.3),mat);t.position.set(0,s*(r-bar/2),0);t.userData.part="weapon";spin.add(t);
        const e=new THREE.Mesh(new THREE.BoxGeometry(bar*0.6,r*2,bar*1.6),mat);e.position.set(s*(width/2-bar*0.3),0,0);e.userData.part="weapon";spin.add(e);}}
      else if(beater){const bar=r*0.24;barsX(spin,r-bar/2,nT,width,bar,bar*1.3,mat);   /* 0.1.48: a bar for each tooth between two round cheeks */
        for(const s of [-1,1]){const ge=new THREE.CylinderGeometry(r*0.92,r*0.92,bar*0.6,seg);ge.rotateZ(Math.PI/2);const e=new THREE.Mesh(ge,mat);e.position.set(s*(width/2-bar*0.3),0,0);e.userData.part="weapon";spin.add(e);}}
      else{const geo=new THREE.CylinderGeometry(drisk?r*0.88:r,drisk?r*0.88:r,width,drum?seg:seg*2);geo.rotateZ(Math.PI/2);
      const d=new THREE.Mesh(geo,drum&&V.tier!=="lite"?M.steel:mat);d.userData.part="weapon";spin.add(d);
      if(drum)barsX(spin,r,nT,width*0.9,r*0.25,r*0.25);
      else barsX(spin,r,nT,width*1.3,r*0.3,r*0.2);}
      const cyH=id==="saw"?H+r*0.6:r+Math.max(0.001,(b.height.frontEdgeMm||2)/1000);
      spin.position.set(mount[0],cyH,mount[1]);spin.userData.axis="x";
      /* the uprights that hold it */
      for(const s of [-1,1]){const x=mount[0]+s*(width/2+0.003*len);   /* the piece's bearing boss is at the axle, so the saw's arm (axle above the plate's middle) keeps the box */
        if(id==="saw"||!pc(g,"wp_upright",M.steel,x,cyH,mount[1]+r*0.25,0.004*len,r*1.2,r*0.8))add(new THREE.BoxGeometry(0.004*len,r*1.2,r*0.8),M.steel,x,id==="saw"?H+r*0.3:cyH,mount[1]+r*0.25);}}
    g.add(spin);
    /* a blur disc that shows when it's up to speed (opacity set per frame) */
    const blur=new THREE.Mesh(spin.userData.axis==="y"?new THREE.CircleGeometry(r*1.05,seg):new THREE.CircleGeometry(r*1.05,seg),M.blur.clone());
    blur.userData.role="blur";blur.userData.own=true;   // its own material copy: freed with the cached source
    if(spin.userData.axis==="y")blur.rotation.x=-Math.PI/2;else blur.rotation.y=Math.PI/2;
    blur.position.copy(spin.position);blur.position.y+=spin.userData.axis==="y"?r*0.05:0;g.add(blur);}

/* ---- Full and Ultra: the weapon parts (models/bot-weapons.glb, tools/blender-bot-weapons.py; loaded by botWeapons in
   vis/props.js). Each piece is modelled in its own unit box (the script's header gives each one's axes) and stretched to
   the coded box it replaces, so the sim's sizes still rule; its geometry is copied per bot like a shell's. ---- */
function wpPiece(par,W,name,mat,part,x,y,z,sx,sy,sz){return shellAdd(par,W,name,mat,part,x,y,z,sx,sy,sz);}
/* a disc with its teeth, hub and hub bolts, radius r and thickness t, into group par; false when the pieces aren't there */
function wpDisc(par,pc,name,mat,r,t,M,noTeeth){if(!pc(par,name,mat,0,0,0,r,t,r,"weapon"))return false;
  if(!noTeeth)pc(par,"wp_disc_teeth",M.steel,0,0,0,r,t,r,"weapon");   /* the pair of teeth; another count (0.1.48) is drawn by the caller */pc(par,"wp_disc_hub",M.steel,0,0,0,r,t,r);pc(par,"wp_disc_bolts",M.steel,0,0,0,r,t,r);
  wpDiscUV(par,mat);return true;}
/* the disc material's turned rings want the cylinder cap's UVs (centre at 0.5, 0.5, the rim at the edge): made here from
   each point's place in the unit disc (the quantized mesh's own offset and scale undone), as the bot's uvProject skips them */
function wpDiscUV(par,mat){par.traverse(o=>{if(!o.isMesh||o.material!==mat||o.geometry.userData.duv)return;const ge=o.geometry,P=ge.attributes.position,n=P.count,uv=new Float32Array(n*2);
  for(let i=0;i<n;i++){const x=o.position.x+o.scale.x*attrGet(P,i,0),z=o.position.z+o.scale.z*attrGet(P,i,2);uv[i*2]=0.5+x/2;uv[i*2+1]=0.5-z/2;}
  ge.setAttribute("uv",new THREE.BufferAttribute(uv,2));ge.userData.duv=1;});}
