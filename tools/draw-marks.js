#!/usr/bin/env node
/* tools/draw-marks.js: draws the logo files in textures/marks/ in code (0.1.76.1). Each sponsor logo and team emblem is
   built here from plain shapes (polygons, circles, smoothed outlines) on a 1024 square and written as filled <path>s,
   the only thing tools/make-marks.js accepts. Kelbo, 9 December 2026: these replace the AI-generated logos of 0.1.54, so
   every picture in the game is made by hand, in code or in Blender.
     node tools/draw-marks.js      write textures/marks/*.svg (then node tools/make-marks.js, then node build.js)
   Each drawing is a list of [path, evenodd] pairs. An even-odd path cuts holes: every shape after the first inside it is
   a hole (eyes, nostrils, stripes). Separate paths simply add up. y runs down, as in SVG. */
const fs=require("fs"),path=require("path"),dir=path.join(__dirname,"..","textures/marks");
const r1=v=>Math.round(v*10)/10,f=p=>r1(p[0])+" "+r1(p[1]);
/* a closed polygon */
const P=pts=>"M"+pts.map(f).join("L")+"Z";
/* a closed outline through pts, smoothed (Catmull-Rom as cubic Béziers); a point with a third value 1 is a sharp corner */
function S(pts){const n=pts.length;let d="M"+f(pts[0]);
  for(let i=0;i<n;i++){const p0=pts[(i-1+n)%n],p1=pts[i],p2=pts[(i+1)%n],p3=pts[(i+2)%n],t=0.18;
    const c1=p1[2]?p1:[p1[0]+(p2[0]-p0[0])*t,p1[1]+(p2[1]-p0[1])*t],c2=p2[2]?p2:[p2[0]-(p3[0]-p1[0])*t,p2[1]-(p3[1]-p1[1])*t];
    d+="C"+f(c1)+" "+f(c2)+" "+f(p2);}
  return d+"Z";}
/* a circle */
const C=(cx,cy,r)=>`M${r1(cx-r)} ${r1(cy)}a${r1(r)} ${r1(r)} 0 1 0 ${r1(2*r)} 0a${r1(r)} ${r1(r)} 0 1 0 ${r1(-2*r)} 0Z`;
/* an ellipse as a polygon */
const E=(cx,cy,rx,ry,rot=0,n=48)=>{const o=[],c=Math.cos(rot),s=Math.sin(rot);for(let i=0;i<n;i++){const a=i/n*Math.PI*2,x=Math.cos(a)*rx,y=Math.sin(a)*ry;o.push([cx+x*c-y*s,cy+x*s+y*c]);}return P(o);};
/* a thick straight bar from a to b, w wide */
function bar(a,b,w){const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy),nx=-dy/l*w/2,ny=dx/l*w/2;
  return P([[a[0]+nx,a[1]+ny],[b[0]+nx,b[1]+ny],[b[0]-nx,b[1]-ny],[a[0]-nx,a[1]-ny]]);}
/* a band along a circle's arc, centre (cx, cy), middle radius r, w wide, from angle a0 to a1 (radians, 0 = right, clockwise) */
function arcBand(cx,cy,r,w,a0,a1,n=40){const o=[],i=[];for(let k=0;k<=n;k++){const a=a0+(a1-a0)*k/n;o.push([cx+Math.cos(a)*(r+w/2),cy+Math.sin(a)*(r+w/2)]);i.push([cx+Math.cos(a)*(r-w/2),cy+Math.sin(a)*(r-w/2)]);}
  return P(o.concat(i.reverse()));}
/* a tapering band along a circle's arc, w0 wide at a0 and w1 at a1, cut into n ridged segments with gaps of g radians */
function taper(cx,cy,r,w0,w1,a0,a1,n=1,g=0){const out=[],st=(a1-a0)/n;for(let k=0;k<n;k++){const b0=a0+st*k+(k?g/2*Math.sign(st):0),b1=a0+st*(k+1)-(k<n-1?g/2*Math.sign(st):0),o=[],i=[];
  for(let m=0;m<=12;m++){const a=b0+(b1-b0)*m/12,t=(a-a0)/(a1-a0),w=w0+(w1-w0)*t;o.push([cx+Math.cos(a)*(r+w/2),cy+Math.sin(a)*(r+w/2)]);i.push([cx+Math.cos(a)*(r-w/2),cy+Math.sin(a)*(r-w/2)]);}
  out.push(P(o.concat(i.reverse())));}return out.join("");}
/* a star or gear outline: n points alternating radius ro and ri, starting at angle a0 */
function star(cx,cy,n,ro,ri,a0=-Math.PI/2){const o=[];for(let k=0;k<n*2;k++){const r=k%2?ri:ro,a=a0+k*Math.PI/n;o.push([cx+Math.cos(a)*r,cy+Math.sin(a)*r]);}return o;}
/* a gear: n teeth, root radius ri, tip radius ro, each tooth a trapezium */
function gear(cx,cy,n,ro,ri,a0=-Math.PI/2){const o=[],st=Math.PI*2/n;for(let k=0;k<n;k++){const a=a0+k*st;
  for(const [da,r] of [[-0.3,ri],[-0.2,ro],[0.2,ro],[0.3,ri]])o.push([cx+Math.cos(a+da*st)*r,cy+Math.sin(a+da*st)*r]);}return o;}
/* a rounded rectangle */
function RR(x,y,w,h,r){return`M${r1(x+r)} ${r1(y)}H${r1(x+w-r)}A${r} ${r} 0 0 1 ${r1(x+w)} ${r1(y+r)}V${r1(y+h-r)}A${r} ${r} 0 0 1 ${r1(x+w-r)} ${r1(y+h)}H${r1(x+r)}A${r} ${r} 0 0 1 ${r1(x)} ${r1(y+h-r)}V${r1(y+r)}A${r} ${r} 0 0 1 ${r1(x+r)} ${r1(y)}Z`;}
/* a symmetric outline from its left half: points from the top of the middle line round the left side to the bottom of
   it; the right side is the mirror image about x = 512 */
function M(half){const right=half.slice().reverse().filter(p=>Math.abs(p[0]-512)>0.5).map(p=>[1024-p[0],p[1],p[2]]);return half.concat(right);}
const mx=pts=>pts.map(p=>[1024-p[0],p[1],p[2]]);
/* paths joined into one d (for even-odd holes) */
const J=(...ds)=>ds.join("");

const D={};
/* ---------- team emblems: one-colour silhouettes, drawn in the team's accent colour on its badge ---------- */
D["team-anvil"]=[[J(S([[96,352,1],[300,318],[316,300,1],[884,300,1],[884,410,1],[748,428],[680,548],[742,606,1],[820,606,1],[820,700,1],[204,700,1],[204,606,1],[282,606,1],[344,548],[332,452],[250,420]])),0],
  [P(star(700,170,4,118,30,-Math.PI/2)),0],[P(star(860,196,4,56,16,-Math.PI/2)),0]];
D["team-bull"]=[[J(S(M([[512,330,1],[452,312],[372,318],[300,280],[230,206],[176,120,1],[150,230],[196,330],[276,392],[338,410],[300,452],[220,470,1],[268,514],[346,520],[372,610],[404,742],[432,840],[512,872,1]])),
  E(420,520,30,20,0.35),E(604,520,30,20,-0.35),E(470,800,20,26,0.2),E(554,800,20,26,-0.2)),1]];
D["team-cobra"]=[[J(S(M([[512,250,1],[470,262],[420,300],[360,370],[316,450],[312,530],[350,600],[420,650],[466,690],[512,700,1]])),
  E(452,430,40,30,0.5),E(572,430,40,30,-0.5),P([[512,470],[486,540],[512,600],[538,540]])),1],
  [J(E(512,200,78,66),E(478,196,14,10,0.5),E(546,196,14,10,-0.5)),1],
  [bar([512,680],[512,772],88),0],
  [taper(604,772,92,88,26,Math.PI,0.12*Math.PI,1),0]];
D["team-eagle"]=[[J(S([[200,860,1],[236,700],[250,560],[290,420],[360,312],[460,240],[580,210],[690,226],[780,282],[840,350,1],[930,392],[940,452,1],[892,438],[870,470],[880,560],[850,614,1],[830,520],[790,470,1],[700,500],[650,560],[640,640],[600,700],[640,700,1],[560,760],[580,800,1],[480,820],[500,860,1],[380,860],[400,900,1]]),
  C(720,330,30)),1]];
D["team-fist"]=[[RR(266,236,116,250,56),0],[RR(392,214,118,272,58),0],[RR(520,226,116,260,56),0],[RR(646,262,104,224,52),0],
  [S([[236,520],[270,496,1],[560,496,1],[610,540],[560,584,1],[270,584,1]]),0],
  [S([[262,596,1],[754,596,1],[770,600],[730,680],[690,710,1],[690,880,1],[346,880,1],[346,710,1],[290,680],[262,640]]),0]];
D["team-ibex"]=[[J(S([[506,318,1],[580,380],[650,470],[716,560],[748,628,1],[722,668],[690,676],[664,760],[640,830,1],[612,750],[586,692],[540,700],[500,740],[460,860,1],[326,860,1],[372,700],[400,560],[430,430]]),
  E(560,470,24,17,0.5)),1],
  [taper(330,450,224,136,40,-0.2*Math.PI,-1.22*Math.PI,7,0.045),0]];
D["team-piston"]=[[J(RR(262,120,500,330,60),RR(286,196,452,26,10),RR(286,252,452,26,10),C(512,380,52)),1],
  [P([[452,420],[572,420],[560,700],[464,700]]),0],[J(C(512,800,150),C(512,800,72)),1]];
D["team-rhino"]=[[J(S([[176,640],[200,540],[214,500,1],[150,300,1],[300,470,1],[370,452,1],[392,350,1],[450,430,1],[540,410],[600,340],[618,220,1],[680,340],[770,372],[860,430],[910,540],[904,690],[840,780],[620,800,1],[470,750],[320,710],[210,690]]),
  E(470,520,24,16,-0.25),P([[230,640],[300,620],[302,632],[236,656]])),1]];
D["team-scorpion"]=[[J(S(M([[512,330,1],[468,336],[440,380],[420,460],[424,560],[440,640],[470,690],[512,700,1]]))),0],
  ...[-1,1].map(sx=>{const k=p=>[512+sx*(p[0]-512),p[1],p[2]];return[S([[450,360],[400,320],[360,270],[300,250],[230,200],[200,120,1],[280,150],[300,200,1],[310,140],[270,90,1],[350,120],[370,200],[420,280],[470,330]].map(k)),0];}),
  ...[0,1,2,3].flatMap(i=>[-1,1].map(sx=>[bar([512+sx*80,410+i*70],[512+sx*(210+i*14),370+i*96],30),0])),
  ...[[512,700],[512,770],[530,840],[580,890],[650,900],[710,870]].map((p,i,a)=>i?[bar(a[i-1],p,62-i*5),0]:null).filter(Boolean),
  [S([[700,850],[760,820,1],[780,900],[740,940,1],[700,900]]),0]];
D["team-shark"]=[[J(S([[100,560,1],[200,470],[330,420],[440,400],[500,300],[530,220,1],[590,330],[600,400],[720,420],[800,370],[900,250,1],[880,420],[920,600,1],[800,520],[720,560],[640,600],[560,640],[520,700,1],[480,630],[380,630],[270,610],[180,590]]),
  E(250,500,20,20),P([[380,480],[392,480],[400,560],[388,560]]),P([[420,474],[432,474],[440,560],[428,560]]),P([[460,470],[472,470],[480,560],[468,560]])),1]];
D["team-wasp"]=[[J(C(512,250,70)),0],
  [J(E(512,380,100,90),E(512,640,120,190),P([[400,560],[624,560],[630,600],[394,600]]),P([[394,660],[630,660],[620,700],[404,700]]),P([[412,760],[612,760],[590,800],[434,800]])),1],
  [P([[512,830],[540,830],[512,920],[484,830]]),0],
  [J(S([[420,360,1],[300,280],[160,260],[110,320],[160,390],[300,410,1]]),S([[420,400,1],[280,440],[190,500],[210,560],[300,540],[420,450,1]])),0],
  [J(S(mx([[420,360,1],[300,280],[160,260],[110,320],[160,390],[300,410,1]])),S(mx([[420,400,1],[280,440],[190,500],[210,560],[300,540],[420,450,1]]))),0],
  [bar([470,200],[400,110],22),0],[bar([554,200],[624,110],22),0]];
D["team-wolf"]=[[J(S(M([[512,300,1],[452,292],[420,262],[370,110,1],[318,250],[300,330],[236,404,1],[290,430],[220,500,1],[292,520],[250,592,1],[340,604],[390,690],[430,790],[470,862],[512,874,1]])),
  P([[372,452],[472,472],[456,506],[392,496]]),P(mx([[372,452],[472,472],[456,506],[392,496]])),S([[462,766],[562,766],[548,806],[512,828],[476,806]]),P([[390,250],[372,180],[346,262]]),P(mx([[390,250],[372,180],[346,262]]))),1]];
D["sponsor-bahn"]=[[J(C(512,470,200),C(512,470,136),C(512,470,52)),1],
  ...[0,1,2,3,4,5].map(i=>{const a=i*Math.PI/3+Math.PI/6,c=Math.cos(a),s=Math.sin(a);return[bar([512+c*44,470+s*44],[512+c*146,470+s*146],32),0];}),
  ...[0,1,2].flatMap(i=>{const y=360+i*78,l=250-i*56,w=[[322,y+14,1],[322-l,y-26],[322-l-30,y-34,1],[322-l+10,y+30],[322,y+64,1]];return[[S(w),0],[S(mx(w)),0]];}),
  [RR(200,720,624,46,23),0],[P([[300,766],[360,766],[340,820],[320,820]]),0],[P(mx([[300,766],[360,766],[340,820],[320,820]])),0]];
D["sponsor-eisenwerk"]=[[J(P(star(512,512,6,500,500,-Math.PI/2).filter((_,i)=>i%2===0)),P(star(512,512,6,440,440,-Math.PI/2).filter((_,i)=>i%2===0))),1],
  [P([[300,300],[724,300],[724,380],[560,380],[560,640],[724,640],[724,720],[300,720],[300,640],[464,640],[464,380],[300,380]]),0]];
D["sponsor-funk"]=[[J(P([[512,330],[470,350],[380,900],[440,900],[470,800],[554,800],[584,900],[644,900],[554,350]]),P([[496,450],[528,450],[540,560],[484,560]]),P([[480,610],[544,610],[556,740],[468,740]])),1],
  [C(512,300,56),0],
  ...[0,1,2].flatMap(i=>[[arcBand(512,300,120+i*90,42,0.78*Math.PI,1.22*Math.PI),0],[arcBand(512,300,120+i*90,42,-0.22*Math.PI,0.22*Math.PI),0]])];
D["sponsor-kaffee"]=[[J(S([[230,470,1],[794,470,1],[780,600],[720,720],[610,790],[414,790],[304,720],[244,600]]),P([[300,640],[420,530],[470,580],[560,500],[720,640],[690,690],[330,690]])),1],
  [J(S([[760,520],[850,510],[900,570],[880,650],[800,690],[740,670,1],[766,630],[826,620],[846,580],[816,560],[766,570,1]])),0],
  [RR(170,826,684,52,26),0],
  [S([[430,420],[400,350],[440,280],[410,200],[450,140],[470,200],[440,280],[480,350],[460,420,1]]),0],
  [S([[590,420],[560,350],[600,280],[570,200],[610,140],[630,200],[600,280],[640,350],[620,420,1]]),0]];
D["sponsor-seilbahn"]=[[J(C(512,512,490),C(512,512,430)),1],
  [bar([90,330],[934,170],26),0],[bar([600,250],[600,420],22),0],
  [J(RR(470,410,260,200,40),RR(500,440,90,80,14),RR(610,440,90,80,14)),1],
  [P([[140,760],[300,600],[400,690],[520,560],[700,740],[800,660],[884,760],[860,820],[164,820]]),0]];
D["sponsor-zahnrad"]=[[J(P(gear(512,512,14,480,400)),C(512,512,300)),1],
  [P([[260,700],[420,440],[480,520],[580,360],[760,700]]),0]];

fs.mkdirSync(dir,{recursive:true});
for(const f of fs.readdirSync(dir))if(/^(sponsor|team)-.*\.svg$/.test(f)&&!D[f.replace(/\.svg$/,"")])fs.unlinkSync(path.join(dir,f));
for(const [id,ps] of Object.entries(D)){
  const body=ps.map(([d,eo])=>`<path d="${d}"${eo?' fill-rule="evenodd"':""}/>`).join("");
  fs.writeFileSync(path.join(dir,id+".svg"),`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><title>${id} (drawn in code by tools/draw-marks.js)</title>${body}</svg>\n`);}
console.log("wrote "+Object.keys(D).length+" logos to textures/marks/");
