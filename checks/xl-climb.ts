// zsh checks/run.sh xl-climb        about a minute
// zsh checks/run.sh xl-climb full   also every landing patch round the open dig, about five minutes
// The real walk.ts in Node with a stand-in for the page. Astra's astra-climb proves the routes; this proves the walker around them:
// nobody can be left up there, lose their place, or come down somewhere they can't walk away from. And off the routes nothing changed.
import "./dome-on";
import "./cast-env";
import assert from "node:assert/strict";
import * as T from "three";
import {practice} from "../machines/free";
import {site,spawn} from "../station9/site";
import {floorAt} from "../station9/footing";
import {mountLot} from "../station9/lot-view";
import {landingAt,routes} from "../station9/climb";
import {blocksRig} from "../station9/cabs";
import {Bowl} from "../station9/bowl";
import {gate} from "../station9/build-day-gate";
import {RoadToys} from "../station9/road-toys";
import {extraContacts} from "../station9/site";
import {winter} from "../station9/winter";
import {slots} from "../works-xl/scenery";
import {yard} from "../station9/site";

const paper:any=new Proxy(function(){},{get:(_,k)=>k===Symbol.toPrimitive?()=>0:k==="data"?new Uint8ClampedArray(65536*4):paper,apply:()=>paper,set:()=>true});
const made=new Map<string,any>();
const stub=(tag="div"):any=>{
 const set=new Set<string>();
 return {tag,style:{},dataset:{},hidden:false,open:false,textContent:"",width:8,height:8,classList:{add:(k:string)=>set.add(k),remove:(k:string)=>set.delete(k),contains:(k:string)=>set.has(k),toggle:(k:string,on?:boolean)=>{(on??!set.has(k))?set.add(k):set.delete(k)}},
  getContext:()=>paper,prepend(...a:any[]){for(const b of a)if(b.id)made.set("#"+b.id,b)},append(){},appendChild(){},replaceChildren(){},remove(){},setAttribute(){},getAttribute(){return null},addEventListener(){},removeEventListener(){},focus(){},close(){this.open=false},showModal(){this.open=true},setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0,width:1440,height:900}),
  kids:new Map<string,any>(),querySelector(s:string){if(!this.kids.has(s))this.kids.set(s,stub());return this.kids.get(s)},querySelectorAll:()=>[stub(),stub()]};
};
const kept=new Map<string,string>();
const page={createElement:stub,createElementNS:(_:string,t:string)=>stub(t),body:stub(),documentElement:stub(),activeElement:null,addEventListener(){},querySelector(s:string){if(!made.has(s))made.set(s,stub());return made.get(s)},querySelectorAll(){return []},getElementById(s:string){return page.querySelector("#"+s)}};
Object.assign(globalThis,{document:page,window:globalThis,innerWidth:1440,innerHeight:900,matchMedia:()=>({matches:false,addEventListener(){}}),addEventListener(){},requestAnimationFrame:()=>0,cancelAnimationFrame(){},
 localStorage:{getItem:(k:string)=>kept.get(k)??null,setItem:(k:string,v:string)=>kept.set(k,v)}});
const renderer=new Proxy({domElement:stub(),render(){},getPixelRatio:()=>1} as any,{get:(o,k)=>k in o?o[k]:()=>({})}) as never;
const el=(id:string)=>page.getElementById(id);
async function main(){
const {walkMode}=await import("../station9/walk");
// The front door opens on the family's drive, with the dig, the ferry and the doors. Every other start is the plain yard.
const worlds={yard:()=>site(),"front door":()=>site(true,false,new Bowl(),true,true,true)};
const world=site(),game=spawn(practice(["flatbed","pumper"],world));
async function open(climbing=true){
 const scene=new T.Scene(),hall=new T.Group();hall.name="station9-c44";scene.add(hall);mountLot(scene);
 const keys=new Set<string>();let boarded=0,n=0;
 const walk=await walkMode(renderer,keys,()=>keys.clear(),scene,game.units,()=>0,()=>{boarded++},()=>n,undefined,undefined,undefined,climbing);
 const tick=(k=1)=>{for(let i=0;i<k;i++){n++;scene.userData.lotStep();if(walk.active)walk.step()}};
 const look=()=>walk.draw() as any;
 return {scene,walk,keys,tick,look,get boarded(){return boarded},
  tap(k:string){walk.key(k);keys.delete(k);tick()},
  hold(k:string,until:()=>boolean,most=8000){keys.clear();keys.add(k);let i=0;for(;i<most&&!until();i++)tick();keys.delete(k);return i<most}};
}
// 1. Four minutes of walking, running, jumping and turning, with climbing in the game and out of it: the same to the last digit.
{
 const [a,b]=[await open(),await open(false)],trail:string[][]=[[],[]];
 for(const [i,g] of [a,b].entries()){
  let seed=5308;const rand=()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  g.walk.load({who:1,foot:[99,12,0,0,0]});assert(g.walk.active);
  for(let k=0;k<480;k++){
   g.keys.clear();for(const c of ["w","a","s","d","shift","arrowleft"])if(rand()<(c==="w"?.8:.2))g.keys.add(c);
   if(rand()<.2)g.walk.key(" ");
   g.tick(30);const {x,y,z,heading,facing,lift,speed}=g.look();trail[i].push([x,y,z,heading,facing,lift,speed].join());
  }
 }
 assert.deepEqual(trail[0],trail[1]);assert(new Set(trail[0]).size>400);
 b.walk.load({who:0,foot:[routes[0].foot.x,routes[0].foot.y,0,0,0]});b.tap("c");assert.equal(b.look().climb,"ground","climb=off");assert(!b.scene.getObjectByName("Climbing"));
 console.log("PASS  14,400 ticks of ordinary walking are the same with climbing in the game and with climb=off");
}
// 2. Every route: the words, the cab key, the picker, a jump, a save half way and at the top, then down, and over the edge.
const g=await open();
const words=()=>{g.look();return el("rise").textContent as string};
const at=(r:typeof routes[number],who:object={who:1})=>{assert(g.walk.load({who:1,...who,foot:[r.foot.x,r.foot.y,r.foot.z,.3,.3]}),r.id+" stands at its foot");g.tick(2)};
function away(id:string){
 // Back on the ground, the ordinary keys carry them off, whichever way is open.
 const from=g.look();let far=0;for(const k of ["w","d","s","a"]){g.hold(k,()=>false,90);const p=g.look();far=Math.max(far,Math.hypot(p.x-from.x,p.y-from.y))}
 assert(far>.8,id+" leaves nobody standing in a corner, "+far.toFixed(2)+" m");
}
for(const [where,make] of Object.entries(worlds)){make();let flown=0;
for(const r of routes){
 if(r.kind==="hoist")continue;
 at(r);assert.equal(words(),"C to climb");assert(!el("climbUp").hidden&&el("glide").hidden);
 g.tap("c");assert.notEqual(g.look().climb,"ground");
 assert(g.hold("w",()=>(g.look(),g.walk.draw(false) as any).z>r.top.z*.5));
 const mid=g.look();assert(!/\/ 23|Level|Landing/.test(words()),words());assert.match(words(),/^\d+ m　·　W up, S down$/);assert.equal(mid.rise,0);
 assert(el("hopFoot").hidden&&el("family").hidden&&el("goDrive").hidden&&el("climbUp").hidden);
 g.walk.key(" ");g.tick(40);assert.equal(g.look().z,mid.z,"a jump lets go");
 g.walk.toggle();assert(g.walk.active&&g.boarded===0);assert.equal(words(),"Get down first");
 g.walk.open();assert(!g.walk.choosing,"nobody else can be picked half way up");
 // Closed half way: opened again at the bottom, on foot.
 const save=JSON.parse(JSON.stringify(g.walk.save()));assert(Math.abs(save.foot[2]-r.foot.z)<.05);
 g.tick(160);assert(g.hold("w",()=>!el("glide").hidden||(g.look(),!el("glide").hidden)));
 assert.equal(g.look().z,r.top.z);assert.match(words(),/T glide, S down$/);
 assert(g.hold("s",()=>(g.walk.draw(false) as any).climb==="ground"));assert(Math.hypot(g.look().x-r.foot.x,g.look().y-r.foot.y)<.01);
 assert(g.walk.load(save));g.tick(2);assert.equal(g.look().climb,"ground");away(r.id);
 at(r);g.tap("c");g.hold("w",()=>(g.look(),!el("glide").hidden));g.tap("t");assert.equal(g.look().climb,"wing");
 assert(g.scene.getObjectByName("Tarp wing")!.visible);
 g.walk.toggle();assert.equal(words(),"Land first");
 for(let i=0;i<4000&&g.look().climb==="wing";i++)g.tick(3);
 const down=g.look();assert.equal(down.climb,"ground",r.id+" lands");assert.equal(down.z,floorAt(down.x,down.y));assert(!g.scene.getObjectByName("Tarp wing")!.visible);
 assert(!down.eyes,"the view they had comes back");flown++;away(r.id+" wing");
}
console.log("PASS ",where+":",flown,"ladders and stairs: up, held, saved, down, over the edge and away on foot, with E, Space and People refused on the way")}
site();
// 3. Sam's wheelchair: refused by a ladder, carried by the hoist, and the car waits where it should.
{
 kept.set("row.xl.drive.1",'{"crew\\":4');const h=await open();let sam=0;
 for(let i=4;i<12&&!sam;i++){h.walk.load({who:0,crew:i,foot:[routes[1].foot.x,routes[1].foot.y,0,Math.PI/2,Math.PI/2]});if(h.look()&&h.walk.save().crew===i&&/Sam/i.test(h.look().character))sam=i}
 assert(sam,"Sam is in the crew");
 h.walk.load({who:0,crew:sam,foot:[routes[0].foot.x,routes[0].foot.y,0,0,0]});h.tick(2);h.tap("c");assert.equal(h.look().climb,"ground");assert.equal(el("rise").textContent,"Take the crane hoist");
 h.walk.load({who:0,crew:sam,foot:[routes[1].foot.x,routes[1].foot.y,0,Math.PI/2,Math.PI/2]});h.tick(2);h.look();assert.equal(el("rise").textContent,"C to climb");h.tap("c");
 const car=h.scene.getObjectByName("Hoist car")!;let most=0;
 assert(h.hold("w",()=>{const p=h.look();if(p.climb==="hoist"&&p.z>0)most=Math.max(most,Math.abs(car.position.y+.15-p.z));return !el("glide").hidden}));
 assert(most<.09,"the floor of the car is under the wheels, "+most.toFixed(3)+" m");
 h.tap("t");for(let i=0;i<4000&&h.look().climb==="wing";i++)h.tick(3);assert.equal(h.look().climb,"ground");
 const p=h.look();h.hold("w",()=>false,120);const q=h.look();assert(Math.hypot(q.x-p.x,q.y-p.y)>.8,"and rolls on");
 console.log("PASS  the wheelchair takes the hoist, lands and rolls on, and a ladder says where the hoist is");
}
// 4. Every place the wing may come down joins up with North Road, on foot and at a wheelchair's width and 75 mm lip.
for(const [where,make] of Object.entries(worlds)){if(where!=="yard"&&!process.argv.includes("full"))continue;make();
 const L=-650,B=-430,W=1301,H=901,stops=(p:{x:number;y:number})=>blocksRig(game.units,p);
 const z=new Float32Array(W*H).fill(NaN),wide=new Uint8Array(W*H);
 const spot=(x:number,y:number)=>{const f=floorAt(x,y);return f===null||stops({x,y})?NaN:f};
 for(let j=0;j<H;j++)for(let i=0;i<W;i++)z[j*W+i]=spot(L+i,B+j);
 for(let j=1;j<H-1;j++)for(let i=1;i<W-1;i++){const k=j*W+i;if(Number.isNaN(z[k]))continue;
  wide[k]=+[[.5,0],[-.5,0],[0,.5],[0,-.5]].every(([a,b])=>Math.abs(spot(L+i+a,B+j+b)-z[k])<=.075)}
 const seen=new Uint8Array(W*H),queue=[(gate.y+3-B)*W+(gate.x-8-L)];assert(wide[queue[0]]);seen[queue[0]]=1;
 for(let q=0;q<queue.length;q++){const k=queue[q];for(const d of [1,-1,W,-W]){const m=k+d;if(!seen[m]&&wide[m]&&Math.abs(z[m]-z[k])<=.075){seen[m]=1;queue.push(m)}}}
 let patches=0;const lost:string[]=[];
 for(let j=0;j<H;j+=3)for(let i=0;i<W;i+=3){const p=landingAt(L+i,B+j,0,true,stops);if(!p)continue;patches++;
  // At the foot of a bank the middle of the patch is beside a slope. Two metres of level floor away from it will do.
  const leave=()=>[[2,0],[-2,0],[0,2],[0,-2]].some(([a,b])=>seen[(j+b)*W+i+a]&&Array.from({length:8},(_,n)=>spot(L+i+a*(n+1)/8,B+j+b*(n+1)/8)).every(f=>Math.abs(f-p.z)<=.075));
  if(!seen[j*W+i]&&!leave())lost.push([L+i,B+j].join())}
 assert(patches>50000);assert.deepEqual(lost.slice(0,9),[],lost.length+" landing patches are cut off");
 console.log("PASS ",where+":",patches,"landing patches all join up with North Road,",queue.length,"square metres of open yard");
}
// 5. The turning deck holds its door shut for the second it moves, and opens on ground you can walk off. The wing never comes down on the wash or the boom.
{
 const h=await open(),u=game.units[0],was={...u.c.pose},toys=new RoadToys(game,world,extraContacts);
 assert(!h.walk.active);Object.assign(u.c.pose,{x:0,y:241000,h:90});u.c.v=0;
 for(let k=0;k<9000&&!toys.prompt(0);k+=250)u.c.pose.y=237000+k;
 assert.equal(toys.prompt(0)?.label,"SPIN");
 for(let y=237000;y<249000&&toys.spinning===undefined;y+=100){u.c.pose.y=y;const p=toys.prompt(0);if(p)toys.step([{}],{seat:0,actionId:p.actionId})}
 assert.equal(toys.spinning,0);for(let i=0;i<25;i++)toys.step([{}]);assert.equal(toys.spinning,0);
 h.walk.toggle();assert(!h.walk.active,"nobody steps off a moving deck");
 for(let i=0;i<60;i++)toys.step([{}]);assert.equal(toys.spinning,undefined);
 h.walk.toggle();assert(h.walk.active);h.tick(2);const p=h.look();let far=0;
 for(const k of ["w","d","s","a"]){h.hold(k,()=>false,240);const q=h.look();far=Math.max(far,Math.hypot(q.x-p.x,q.y-p.y))}
 assert(far>3,"and walks away, "+far.toFixed(2)+" m");
 let patches=0;for(const c of extraContacts.filter(c=>/^(Wash post|Boom|Deck corner)/.test(c.id)))for(let x=-3;x<=3;x+=.25)for(let y=-3;y<=3;y+=.25){
  const q=landingAt(c.x+x,c.y+y,0,false,()=>false);if(!q)continue;patches++;
  assert(Math.max(Math.abs(q.x-c.x)-c.width/2,Math.abs(q.y-c.y)-c.depth/2)>.3,c.id);
 }
 assert(patches>0);toys.dispose();Object.assign(u.c.pose,was);
 console.log("PASS  the turning deck keeps its door shut while it moves, and the wing keeps clear of the wash and the boom");
}
// 6. Nothing else on these keys is in reach of a ring, and the moved farm's model stands on its own solid.
for(const {foot,id} of routes)assert(Math.hypot(foot.x-winter.x,foot.y-winter.y+35)>13,id+" shares T with the brass moon");
{const farm=slots.find(s=>s.id==="loop-farm--1--154")!.places[0],[l,b,r,t]=yard.machines.find(m=>m.id==="loop-farm--1--154")!.solids![0];
 assert(Math.abs((l+r)/2-farm.x)<.01&&Math.abs((b+t)/2-(farm.y-82))<.01)}
console.log("PASS  no key is shared at a ring, and the moved silos stand where their ladder is");
}
main().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
