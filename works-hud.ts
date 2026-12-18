import { HAUL_RAMP } from "./works-patches/haul-ramp";
import site from "./works/works-map.v3.json";
import type {Match,CrewState} from "./spine/contract";

const defaultPalette=["#ffa058","#55efdc"],gold="#ffdf63";
const px=(x:number)=>228+x*.513,py=(y:number)=>163-y*.513;
const labels=["DOCK","CANAL","FORGE","BATCH","DIG","CRANE","RAIL"];
type Point={x:number;y:number};
function line(g:CanvasRenderingContext2D,points:number[][],color:string,width:number){
 g.strokeStyle=color;g.lineWidth=width;g.beginPath();
 points.forEach(([x,y],i)=>i?g.lineTo(px(x),py(y)):g.moveTo(px(x),py(y)));
 g.stroke();
}
function mark(g:CanvasRenderingContext2D,p:Point,r:number,color:string,ring=false){
 g.fillStyle=color;g.strokeStyle=color;g.lineWidth=3;
 g.beginPath();g.arc(px(p.x/1000),py(p.y/1000),r,0,2*Math.PI);
 ring?g.stroke():g.fill();
}
// Immutable pavement and road graph, shared between split-screen players.
let backdrop:HTMLCanvasElement|undefined;
function atlas(){
 if(backdrop)return backdrop;
 const tile=backdrop=document.createElement("canvas");tile.width=456;tile.height=326;
 const g=tile.getContext("2d")!;
 g.fillStyle="#101f29";g.fillRect(0,0,456,326);
 g.strokeStyle="#20303a";g.lineWidth=1;
 for(let x=-400;x<=400;x+=100)line(g,[[x,-300],[x,300]],"#23343d",1);
 for(let y=-300;y<=300;y+=100)line(g,[[-400,y],[400,y]],"#23343d",1);
 for(const {rectM:[x,y,u,v]} of site.laydowns){g.fillStyle="#2d414b";g.fillRect(px(x),py(v),.513*(u-x),.513*(v-y))}
 for(const {boundsM:{x,y}} of site.districts){g.fillStyle="#304450";g.fillRect(px(x[0]),py(y[1]),.513*(x[1]-x[0]),.513*(y[1]-y[0]))}
 g.lineJoin="round";g.lineCap="round";
 for(const lane of site.lanes)line(g,lane.polylineM,"#708691",Math.max(2,lane.widthM*.41));
 for(const lane of site.lanes)line(g,lane.polylineM,"#aec4c9",1);
 line(g,[[-288,-164],[-134,-164]],"#e4ad74",3);
 line(g,HAUL_RAMP.centerlineMm.map(([x,y])=>[x/1000,y/1000]),"#e4ad74",5);
 line(g,[[-190,150],[-219,150]],"#aec4c9",2);
 g.font='bold 15px Menlo,monospace';g.textAlign="center";g.lineWidth=4;
 for(const [i,d] of site.districts.entries()){
  const {x,y}=d.boundsM,X=px((x[0]+x[1])/2),Y=py((y[0]+y[1])/2)-11;
  g.strokeStyle="#101f29";g.strokeText(labels[i],X,Y);g.fillStyle="#dae8ef";g.fillText(labels[i],X,Y);
 }
 return tile;
}
export function drawWorksPlan(g:CanvasRenderingContext2D,m:Match,c:CrewState,palette:readonly string[]=defaultPalette){
 g.drawImage(atlas(),0,0);
 if(m.state.worksTrench?.stage&&m.state.worksTrench.stage!=="open")line(g,[[145,10],[145,150]],"#ef6455",5);
 const board=m.modeState.config.beaconBoard,trial=m.modeState.mode==="certified-time-trial";
 const leaf=m.mech.get("d10-bridge-leaf"),down=!leaf?.value&&!leaf?.target;
 line(g,[[-16,10],[4,10]],down?"#b0edaf":"#f46759",6);
 if(m.modeState.mode==="capture-the-beacon"){
  for(const [i,p] of Object.values<Point>(board.pads).entries()){
   if(i){g.strokeStyle=palette[1];g.lineWidth=3;g.strokeRect(px(p.x/1000)-9,py(p.y/1000)-9,18,18)}
   else mark(g,p,9,palette[0],true);
  }
  mark(g,m.state.beacon,11,gold,true);mark(g,m.state.beacon,4,gold);
 }
 if(trial){
  const n=m.modeState.state.runs[c.id]?.gates??0;
  for(const [i,p] of (m.state.worksMap.gates??[]).entries())mark(g,p,i===n?9:4,i===n?gold:i<n?"#7dd99d":"#abcad4",i===n);
 }
 if(m.modeState.mode==="the-pour")line(g,[[222,-135],[214,-18.2]],gold,3);
 for(const ping of m.state.pings)if(ping.team===c.team)mark(g,ping,11,palette[c.team],true);
 for(const p of m.crews)if(p!==c){
  if(!p.team)mark(g,p.pose,5,palette[0]);
  else{g.fillStyle=palette[1];g.fillRect(px(p.pose.x/1000)-5,py(p.pose.y/1000)-5,10,10)}
 }
 g.save();g.translate(px(c.pose.x/1000),py(c.pose.y/1000));g.rotate(-c.pose.h*Math.PI/180);
 g.beginPath();g.moveTo(13,0);g.lineTo(-9,-8);g.lineTo(-5,0);g.lineTo(-9,8);g.closePath();
 g.fillStyle=palette[c.team];g.fill();g.strokeStyle="#fff";g.lineWidth=3;g.stroke();g.restore();
}
