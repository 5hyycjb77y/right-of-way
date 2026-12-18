import {writeFileSync} from "node:fs";
import {buildWorks} from "../world";
import {districtTrips} from "../routes";
import map from "../works-map.v3.json";

// One uniform scale in both plan axes. Layout furniture is in SVG units,
// site primitives are authored in metres and native parts read in mm.
const {model,interest}=buildWorks(), down=districtTrips(true);
const scale=1.65, X=(v:number)=>750+scale*v, Y=(v:number)=>682-scale*v;
const paper="#0a141b",panel="#101e27",ink="#f6f0e2",muted="#a8bfbe",rule="#314952",
  copper="#f3b979",aqua="#86ded2",blue="#91c5e8",silt="#c7ba99";
const a:string[]=[],put=(v:string)=>a.push(v),n=(x:number)=>Number(x.toFixed(2));
const esc=(s:string)=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
function label(x:number,y:number,s:string,size:number,fill=ink,weight=400,anchor="start",ls=0,extra=""){
  put('<text x="'+n(x)+'" y="'+n(y)+'" font-size="'+size+'" fill="'+fill+'" font-weight="'+weight+'" text-anchor="'+anchor+'" letter-spacing="'+ls+'" '+extra+'>'+esc(s)+'</text>');
}
function box(x:number,y:number,w:number,h:number,fill:string,stroke="none",extra=""){
  put('<rect x="'+n(x)+'" y="'+n(y)+'" width="'+n(w)+'" height="'+n(h)+'" fill="'+fill+'" stroke="'+stroke+'" '+extra+'/>');
}
function line(x:number,y:number,u:number,v:number,c:string,w=1,dash=""){
  put('<path d="M'+n(x)+' '+n(y)+'L'+n(u)+' '+n(v)+'" stroke="'+c+'" stroke-width="'+w+'" '+(dash?'stroke-dasharray="'+dash+'"':'')+'/>');
}
function rect([x,y,u,v]:number[],color:string,edge="none",extra=""){
  box(X(x),Y(v),(u-x)*scale,(v-y)*scale,color,edge,extra);
}
function dot(x:number,y:number,r:number,fill:string,stroke=paper,w=2){
  put('<circle cx="'+n(x)+'" cy="'+n(y)+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>');
}
const halo='paint-order="stroke" stroke="#101e27" stroke-width="5" stroke-linejoin="round"';
function at(x:number,y:number,t:string,size=14,c=ink,w=600,align="middle",spacing=.6){
  label(X(x),Y(y)+size*.34,t,size,c,w,align,spacing,halo);
}
put('<svg xmlns="http://www.w3.org/2000/svg" width="1960" height="1300" viewBox="0 0 1960 1300" role="img" aria-labelledby="title desc"><title id="title">The Works · Map v3</title><desc id="desc">North-up scaled plan of the 800 by 600 metre yard. Two road loops, six storage yards, seven district gates, a central lift bridge, permanent bypass and gate-to-gate trip times.</desc>');
put('<defs><pattern id="pads" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M0 9L9 0" stroke="#365153" stroke-width="0.75"/></pattern><pattern id="water" width="8" height="11" patternUnits="userSpaceOnUse"><path d="M0 6Q2 4 4 6T8 6" stroke="#65a7b9" fill="none" opacity=".44"/></pattern><pattern id="soil" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.05" fill="#ab8158"/></pattern></defs>');
put('<style>text{font-family:Helvetica,Arial,sans-serif;font-variant-numeric:tabular-nums}</style>');
box(0,0,1960,1300,paper);box(0,0,1960,9,copper);
label(68,54,"MUTINYBIM   /   RIGHT OF WAY",15,aqua,700,"start",2.5);
label(65,126,"THE WORKS",64,ink,700,"start",2);
label(534,121,"Rail & batch plant",28,muted,400);
label(1890,54,"BIG-W2     /     ADDENDUM B",15,copper,700,"end",2.1);
label(1890,119,"800 × 600 m    /    48 ha",29,ink,600,"end");
line(69,150,1891,150,rule,1.4);
put('<g id="site-plan">');
rect([-400,-300,400,300],panel);
for(let i=-400;i<=400;i+=25){
  line(X(i),Y(300),X(i),Y(-300),i%100===0?"#304650":"#1c303a",i%100===0?1:.7);
  if(i%100===0)label(X(i),Y(300)-10,String(i),12,muted,400,"middle");
}
for(let i=-300;i<=300;i+=25){
  line(X(-400),Y(i),X(400),Y(i),i%100===0?"#304650":"#1c303a",i%100===0?1:.7);
  if(i%100===0)label(X(-400)-11,Y(i)+4,String(i),12,muted,400,"end");
}
rect([-400,-300,400,300],"none","#607979");
const districtColor=["#ab8a70","#5da6b3","#d2a863","#be8d83","#ac9a77","#91afa5","#9b97bd"];
const short=["CROSSDOCK 8","CHANNEL","FORGE BAY","BATCH PLANT","DIG SITE","CRANE YARD","RAIL SPUR"];
const keys=map.districts.map(d=>d.zoneId);
for(const [i,d] of map.districts.entries()){
  const {x,y}=d.boundsM;
  rect([x[0],y[0],x[1],y[1]],districtColor[i],districtColor[i],'fill-opacity=".15" stroke-dasharray="6 4" stroke-width="1.3"');
}
for(const p of map.laydowns){
  rect(p.rectM,"#163035","#527c7f");
  rect(p.rectM,"url(#pads)");
  for(const item of p.cover){
    const [x,y]=item.centerM,[u,v]=item.sizeM;
    rect([x-u/2,y-v/2,x+u/2,y+v/2],item.kind==="parked-trailer"?blue:copper);
  }
}
for(const pad of Object.values(map.flatPadsM))rect(pad,"#354343","#6a867f",'stroke-dasharray="3 4"');
rect(map.soilM,"#3d332d","#b69772");rect(map.soilM,"url(#soil)");
rect([-16,-110,4,110],"#184357");rect([-16,-110,4,110],"url(#water)");
rect(map.slots.rail.rectM,"#243139","#8c8c89");

for(const e of Object.values(model.elements)){
  if(e.kind==="wall")line(X(e.start.x/1000),Y(e.start.y/1000),X(e.end.x/1000),Y(e.end.y/1000),"#ded9c7",1.45);
  if(e.kind==="part"&&/^(hopper|rail-gantry|r14-|buffer-|sp-tower)/.test(e.id)){
    dot(X(e.position.x/1000),Y(e.position.y/1000),1.7,"#bba274",paper,.4);
  }
}
for(const [key,b] of Object.entries(map.slots.rigWorkspacesM)){
  if(key==="bridge")continue;
  rect(b,"#dab479",copper,'fill-opacity=".1" stroke-width=".9" stroke-dasharray="3 3"');
}
const ramp=map.slots.forgeRamp;
line(X(ramp.centerXM),Y(ramp.entryYM),X(ramp.centerXM),Y(ramp.openingYM),blue,3);
for(const t of map.districts.flatMap(d=>d.toys)){
  const [x,y]=t.posM;
  if(t.id==="toy-lift-bridge"||t.id==="toy-crossdock-scissor")continue;
  put('<path d="M0 -5L5 0L0 5L-5 0Z" transform="translate('+n(X(x))+' '+n(Y(y))+')" fill="'+copper+'" stroke="'+paper+'"/>');
}
for(const pass of [0,1,2]){
  for(const l of map.lanes){
    const pts=l.polylineM.map(([x,y])=>n(X(x))+","+n(Y(y))).join(" ");
    const closed=l.polylineM[0].join()===l.polylineM.at(-1)!.join();
    const c=l.roadClass==="spur"?"#687c7c":l.roadClass==="crossing"?"#447f80":"#817965";
    const color=pass===0?"#0a161d":pass===1?c:l.roadClass==="crossing"?aqua:"#e3d8c2";
    const w=pass===2?1.25:scale*l.widthM+(pass===0?3:0);
    put('<polyline points="'+pts+'" fill="none" stroke="'+color+'" stroke-width="'+w+'" stroke-linejoin="round" stroke-linecap="'+(closed?"round":"butt")+'" '+(pass===2?'stroke-dasharray="7 7"':'')+'/>');
  }
}
const [[west,trackY],[east]]=map.slots.rail.trackM;
for(const dy of [-1,1])line(X(west),Y(trackY+dy*.718),X(east),Y(trackY+dy*.718),silt,1);
put('<g id="consist">');
for(const [left,len] of [[-287.5,15],[-271.5,15],[-255.5,15],[-239.5,13]])
  rect([left,-165.6,left+len,-162.4],len===13?copper:blue,paper);
put('</g>');
for(const y of [-158,-170]){
  put('<g id="arm-'+(y===-158?"north":"south")+'">');
  line(X(-208.5),Y(y),X(-199.5),Y(y),copper,3);
  put('</g>');
  dot(X(y===-158?-208.5:-199.5),Y(y),2.1,copper,paper,.6);
}
at(-157,-179,"RUNOUT",9,copper);
at(-244,-179,"61 m TRAIN",9,blue);
line(X(222),Y(-135),X(220),Y(-135),aqua,2);
put('<path d="M'+X(220)+' '+Y(-135)+'Q'+X(214)+' '+Y(-135)+' '+X(214)+' '+Y(-129)+'V'+Y(-12)+'" fill="none" stroke="'+aqua+'" stroke-width="2.6"/>');
dot(X(214),Y(-18.2),4,aqua,paper,1);
line(X(224),Y(-125),X(222.9),Y(-135),copper,3);
at(223,-115,"BELT",10,copper,700,"start");
at(220,-72,"MIXER HAUL",10,aqua,700,"start");
rect(map.slots.bridge.leafM,"#79cdc3",ink,'fill-opacity=".74"');
for(const x of [-16,4])line(X(x),Y(16),X(x),Y(4),ink,2);
for(const [i,p] of map.laydowns.entries()){
  const [x,y,u,v]=p.rectM;
  at((x+u)/2,y>0?v-8:y+8,p.name.toUpperCase(),10.7,aqua,600,"middle",.5);
}
const titles=[[-224,46],[-6,123],[215,54],[222,-196],[222,223],[-237,215],[-237,-199]];
for(const [i,[x,y]] of titles.entries()){
  at(x,y,"0"+(i+1)+"   "+short[i],15,ink,700,"middle",1);
}
for(const p of Object.values(map.gatesM))dot(X(p[0]),Y(p[1]),5.8,copper,paper,1.8);
for(const p of [map.slots.crossdock.portsM[0],map.slots.crossdock.portsM[2]])dot(X(p[0]),Y(p[1]),4,panel,copper,1.6);
at(-224,-6,"HOST SLOT",11,muted,600,"middle",1.3);
at(-82,23,"LIFT BRIDGE",12,aqua,600,"middle",1.2);
at(77,-55,"FIXED CAUSEWAY",12,aqua,600,"middle",1.1);
at(-75,162,"INNER RING",12,silt,600,"middle",1.1);
at(192,258,"OUTER CIRCUIT",12,silt,600,"middle",1.1);

for(const c of map.observerCameras.fixed.filter(c=>c.id.startsWith("cam-chase-"))){
  const [x,y]=c.posM,[u,v]=c.lookAtM,angle=Math.atan2(y-v,u-x)*180/Math.PI;
  put('<g transform="translate('+n(X(x))+' '+n(Y(y))+') rotate('+n(angle)+')"><path d="M0 0L36 -5L36 5Z" fill="'+blue+'" opacity=".45"/><path d="M-6 -5L7 0L-6 5Z" fill="'+blue+'" stroke="'+paper+'" stroke-width="1.2"/></g>');
}
const ax=X(376),ay=Y(162);
label(ax,ay-27,"N",14,ink,700,"middle");
put('<path d="M'+ax+' '+(ay-19)+'l-8 24 8 -5 8 5Z" fill="'+ink+'"/>');
put('</g>');
const k=1450,r=1890;
function header(y:number,t:string){label(k,y,t,14,aqua,700,"start",2);}
function row(y:number,t:string,v:string){label(k,y,t,17,ink);label(r,y,v,17,ink,600,"end");}
header(209,"ROAD NETWORK");
row(250,"Inner ring","1,180 m");row(281,"Outer circuit","2,360 m");
const totalM=map.lanes.reduce((sum,l)=>sum+l.polylineM.slice(1).reduce((m,[x,y],i)=>
  m+Math.hypot(x-l.polylineM[i][0],y-l.polylineM[i][1]),0),0);
row(312,"All "+map.lanes.length+" roads",totalM.toLocaleString("en-US")+" m");row(343,"Streaming areas",interest.areas.length+" / 200");
line(k,369,r,369,rule);
header(409,"GATE TO GATE   /   SECONDS");
label(k,440,"Flatbed at 11 m/s with the bridge down",16,muted);
const name=["Dock","Channel","Forge","Batch","Dig","Crane","Rail"];
const cell=48.5,ox=1552,oy=500;
for(let i=0;i<7;i++){
  const x=ox+cell*i+cell/2;
  label(x,478,"0"+(i+1),13,muted,700,"middle",.5);
  const y=oy+i*40;
  label(k,y+12,"0"+(i+1),12,copper,700);label(k+25,y+12,name[i],15,ink);
  for(let j=0;j<7;j++){
    const p=down.trips.find(t=>(t.from===keys[i]&&t.to===keys[j])||(t.to===keys[i]&&t.from===keys[j]));
    const x=ox+cell*j;
    box(x,y-12,cell-3,37,p?(p.seconds>50?"#493c32":p.seconds>35?"#2e3d43":"#193d3e"):"#13252e");
    label(x+(cell-3)/2,y+12,p?p.seconds.toFixed(1):"–",14,p?(p.seconds>50?"#ffcf9b":ink):muted,500,"middle");
  }
}
row(813,"Median trip",down.medianSec.toFixed(1)+" s");row(845,"Longest trip",down.longestSec.toFixed(1)+" s");
label(k,879,"These estimates exclude braking and gate waits.",15,muted);
line(k,907,r,907,rule);
header(948,"PLAN KEY");
function swatch(y:number,c:string,t:string,w:number){
  line(k,y-5,k+41,y-5,c,w);label(k+60,y,t,16);
}
swatch(985,"#b7a680","Ring and outer circuit  ·  10 m",9);
swatch(1018,"#839c9c","Service roads and spurs  ·  7 m",6);
swatch(1051,aqua,"Channel crossings  ·  10 m",8);
dot(k+20,1078,6,copper);label(k+60,1084,"District timing gate",16);
box(k+3,1103,36,16,"url(#pads)",aqua);label(k+60,1117,"Flat laydown yard with sparse cover",16);
put('<path d="M1459 1137L1484 1145L1459 1153Z" fill="'+blue+'"/>');
label(k+60,1150,"Long-lens chase camera",16);
line(67,1211,1891,1211,rule);
const bar=100*scale;
line(90,1249,90+bar,1249,ink,2);
for(let i=0;i<3;i++){const x=90+i*bar/2;line(x,1243,x,1255,ink,1.5);label(x,1273,i===2?"100 m":String(50*i),12,muted,400,"middle");}
label(302,1256,"NORTH UP    /    25 m GRID    /    Z UP",13,muted,600,"start",1.2);
label(1890,1256,"When the lift bridge opens, use the fixed causeway or either loop.",18,ink,500,"end");
put("</svg>");
const out=process.argv.includes("--preview")?"/tmp/siteplate.svg":"results/Works-plan.svg";
writeFileSync(out,a.join("\n")+"\n");
console.log("Wrote Works plan · "+map.lanes.length+" roads · "+interest.areas.length+" interest areas");
