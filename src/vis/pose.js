/* ---- vis/pose.js: where a bot is drawn and how it sits (moved out of vis/arena.js in 0.1.80). botPose(B, dt, now) runs for
   each bot each frame, before its wheels and weapon are animated; false when it is down the pit. It reads the sim's bot
   (B.o) and never changes it. ---- */
function botPose(B,dt,now){const o=B.o,m=B.mesh,u=m.userData,U=AR.U;
  /* falling into the pit: sink and fade out over half a second */
  if(o.out==="pit"){B.fall=Math.min(1,B.fall+dt*2);m.position.y=-B.fall*3;m.visible=B.fall<1;if(B.blob)B.blob.visible=false;return false;}
  B.inv+=((o.inverted?1:0)-B.inv)*Math.min(1,dt*10);   // roll over smoothly when the sim flips it
  m.position.set(o.x*U,(o.z||0)*U+B.inv*(u.H||0.05)*U,-o.y*U);
  /* a meltybrain (0.1.34) turns as a whole, at its weapon's speed (capped like a disc's); o.h stays its heading */
  if(u.melty&&!(o.fx&&o.fx.weaponOk===false))B.meltA=((B.meltA||0)+Math.min(o.wp.om,45)*dt)%(2*Math.PI);
  m.rotation.set(0,o.h-Math.PI/2+(u.melty?B.meltA||0:0),0);m.rotateZ(B.inv*Math.PI);
  if(B.blob){const bl=B.blob,up=(o.z||0)*U;bl.visible=m.visible;bl.position.x=m.position.x;bl.position.z=m.position.z;bl.rotation.y=o.h-Math.PI/2;bl.material.opacity=bl.userData.op/(1+up*2.5);}   // fainter the higher the bot is thrown
  if(o.held!=null)m.rotateX(0.35);else if(o.under)m.rotateX(0.12);
  return true;}
