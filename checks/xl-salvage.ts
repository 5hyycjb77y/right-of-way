import {createSalvage, type SalvageCut} from "../station9/salvage";
import {bayX, bayZ, count, frames, pieces, rubble} from "../modes/demo-day/shed";
import {pose} from "../modes/demo-day/clip";
const check: (ok: unknown, label: string) => asserts ok = (ok,label) => {
  if (!ok) throw new Error(label);
};
const equal = (got: unknown,want: unknown,label: string) =>
  check(JSON.stringify(got) === JSON.stringify(want), label + "\n" + JSON.stringify({got,want}));

// Minimal receipt also printed for byte-for-byte comparison with supplied JSON.
const s = createSalvage(5308);
const watch = [0,60,88,105,150,360];
const snapshots = [{tick:s.tick,bays:s.bays}];
const starts: number[][] = [], settles: number[][] = [];
for (let tick=1; tick<=360; tick++) {
  const out = s.step(tick === 60 ? [{bay:0,part:1,owner:0}] : []);
  if (out.started.length) starts.push([tick,...out.started]);
  if (out.settled.length) settles.push([tick,...out.settled]);
  if (watch.includes(tick)) snapshots.push({tick:s.tick,bays:s.bays});
}
equal(starts,[[60,0],[88,1]],"source starts including neighbour transfer");
equal(settles,[[60+2*(frames-1),0],[88+2*(frames-1),1]],"source settlement");

type Simulation = ReturnType<typeof createSalvage>;
const cut = (bay:number,part:number,owner=0):SalvageCut => ({bay,part,owner});
const advance = (sim:Simulation, target:number) => {while(sim.tick<target)sim.step([]);};
const run = (seed:number,cuts:Readonly<Record<number,readonly SalvageCut[]>>,end:number) => {
  const sim=createSalvage(seed);
  const receipts=[];
  for(let t=1;t<=end;t++) receipts.push({out:sim.step(cuts[t]??[]),bounds:sim.bounds(),bays:sim.bays});
  return receipts;
};

const roof=createSalvage(117);
equal(roof.step([cut(0,8,2)]),{accepted:[cut(0,8,2)],started:[],settled:[]},"roof-first remains standing");
equal(roof.step([cut(0,1,3)]).accepted,[cut(0,1,3)],"later column after roof");
equal([roof.bays[0].removed,roof.bays[0].owner,roof.bays[0].start],[258,3,-1],"roof-first supported");

const column=createSalvage(117);
equal(column.step([cut(0,1,2)]).started,[0],"column-first starts");
equal(column.step([cut(0,8,3)]).accepted,[],"late roof refused");
advance(column,28);
equal(column.bays[1].start,-1,"source transfer not early");
equal(column.step().started,[1],"source transfer on exact tick 29");
advance(column,360);
equal(column.bays.map(b=>[b.start,b.settled,b.owner,b.overload]),[[1,true,2,0],[29,true,2,3],[-1,false,2,3],[-1,false,-1,0]],"second seed, cascade, tie, attribution");

const together=createSalvage(117);
const first=cut(0,1,2),second=cut(0,8,3);
equal(together.step([first,second,cut(0,1,4)]),{accepted:[first,second],started:[],settled:[]},"all ordered cuts before one fail; first duplicate wins");
equal(together.bays[0].owner,3,"last distinct accepted cut owns bay");
const crossed = createSalvage(117);
equal(crossed.step([cut(1,1,5),cut(0,1,2)]),{accepted:[cut(1,1,5),cut(0,1,2)],started:[0,1],settled:[]},"ordered accepted cuts and source start order");
advance(crossed,29);
equal([crossed.bays[1].owner,crossed.bays[1].overload],[5,0],"no transfer to already falling");

const tie=createSalvage(117);
equal(tie.step([cut(2,1)]).started,[],"tie carries one missing column");
equal(tie.step([cut(3,1)]).started,[3],"source observes tie before right neighbour starts within this step");
equal(tie.step().started,[2],"only next tick sees failed neighbour tie");

const invalid=createSalvage(117);
const bad = [cut(0,0),cut(-1,1),cut(4,1),cut(.1,1),cut(NaN,1),cut(0,NaN),cut(0,1.5),
  cut(0,9),cut(0,-1),cut(0,1,NaN),cut(0,1,-1),cut(0,1,1.5),cut(0,1,Infinity),cut(0,1,Number.MAX_SAFE_INTEGER+1)];
equal(invalid.step(bad),{accepted:[],started:[],settled:[]},"invalid and foundation cuts");
equal(invalid.bays,createSalvage(117).bays,"bad cuts do not mutate");
equal(invalid.tick,1,"invalid input still occupies one tick");

const baselineCuts={60:[cut(0,1)]}, alternateCuts={1:[cut(3,1,4)],2:[cut(2,1,1)],37:[cut(0,8,1),cut(0,1,2)]};
const a=run(5308,baselineCuts,360), b=run(117,alternateCuts,360);
equal(run(5308,baselineCuts,360),a,"baseline fresh-instance replay");
equal(run(117,alternateCuts,360),b,"alternate fresh-instance replay");
const old = createSalvage(5308);
old.bays[0].removed=511;
old.bounds()[0].minX=-1000;
equal([old.tick,old.bays[0].removed,old.bounds()[0].minX],[0,0,a[0].bounds[0].minX],"detached model and bounds; read does not advance");
advance(old,120);
const fresh=createSalvage(5308);
equal([fresh.tick,fresh.bays,fresh.bounds()],[0,createSalvage(5308).bays,a[0].bounds],"reset by new instance");

// Independent corner rotation (cross-product quaternion identity), not the
// production projected absolute rotation matrix. Compare all eight corners.
let cornerChecks=0, rubbleChecks=0, projectedFrames=0;
const coveredVariants = new Set<number>();
const EPS=2e-9;
const contains = (r:ReturnType<Simulation["bounds"]>[number],x:number,z:number) =>
  x >= r.minX-EPS && x <= r.maxX+EPS && z >= r.minZ-EPS && z <= r.maxZ+EPS;
function cover(sim:Simulation) {
  const bs = sim.bays, boxes=sim.bounds(), source=rubble(bs);
  bs.forEach((b,i)=>{
    const box=boxes[i];
    equal([box.bay,box.state],[b.id,b.settled?"settled":b.start<0?"standing":"falling"],"bound identity/state");
    coveredVariants.add(b.variant);
    const ages = b.settled ? [2*(frames-1)] : b.start<0 ? [0] : Array.from({length:2*frames-1},(_,i)=>i);
    const localX=bayX(i)-bayX(0),localZ=bayZ(i)-bayZ(0);
    const pad=source[i], dx=pad.x-bayX(0), dz=pad.z-bayZ(0);
    for(const sx of [-1,1])for(const sz of [-1,1]){
      check(contains(box,dx+sx*pad.l,dz+sz*pad.w),"foundation/source rubble not inside");
      rubbleChecks++;
    }
    for(let p=0;p<count;p++) {
      if(b.removed&(1<<p))continue;
      const d=pieces[i*count+p];
      for(const age of ages){
        const f=pose(b.variant,age,p),[ix,iy,iz,w]=f.q;
        projectedFrames++;
        for(const sx of [-1,1])for(const sy of [-1,1])for(const sz of [-1,1]){
          const x=sx*d.w/2,y=sy*d.h/2,z=sz*d.d/2;
          const u=iy*z-iz*y,v=iz*x-ix*z,j=ix*y-iy*x;
          const worldX=localX+f.x+x+2*(w*u+iy*j-iz*v);
          const worldZ=localZ+f.z+z+2*(w*j+ix*v-iy*u);
          check(contains(box,worldX,worldZ),"retained corner outside at bay "+i+", part "+p+", age "+age);
          cornerChecks++;
        }
      }
    }
  });
}

for (const seed of [5308,117]) {
  const routeRun=createSalvage(seed);
  cover(routeRun);
  routeRun.step([cut(0,1)]);
  cover(routeRun);
  advance(routeRun,29);
  cover(routeRun);
  advance(routeRun,119);
  cover(routeRun);
  advance(routeRun,360);
  cover(routeRun);
}
for (const seed of Array.from({length:32},(_,i)=>i)) {
  const everyVariant = createSalvage(seed);
  cover(everyVariant);
  // Three columns in the tied bay deliberately exhaust the original tie budget.
  equal(everyVariant.step([cut(0,1),cut(1,1),cut(2,1),cut(2,2),cut(2,3),cut(3,1)]).started,[0,1,2,3],"four bays falling");
  cover(everyVariant);
  advance(everyVariant,91);
  cover(everyVariant);
}
equal([...coveredVariants].sort(),[0,1,2,3],"every baked variant");

// Constant-yaw horizontal sweep by a 2.0 m by 1.2 m rectangular probe.
// For this axis-aligned straight line, the centre path's X interval and
// lateral separation from an inflated obstacle exactly determine overlap.
const routes = [{x0:-8,x1:22,z:3.8},{x0:-8,x1:22,z:4.25}];
const probe={hx:1,hz:.6};
const round=(x:number)=>Math.round(x*1e6)/1e6;
function routeResults(sim:Simulation) {
  return routes.map(({x0,x1,z})=>{
    const spanning=sim.bounds().filter(r=>x1>=r.minX-probe.hx&&x0<=r.maxX+probe.hx);
    check(spanning.length===4,"route crosses shed longitudinal extent");
    const margins=spanning.map(r=>({bay:r.bay,margin:Math.max(r.minZ-z,z-r.maxZ)-probe.hz}));
    return {blocked:margins.filter(m=>m.margin<=0).map(m=>m.bay),minimum:round(Math.min(...margins.map(m=>m.margin)))};
  });
}
const rr=createSalvage(5308);
const receipts=[{tick:rr.tick,results:routeResults(rr),bounds:rr.bounds()}];
advance(rr,59);rr.step([cut(0,1)]);
receipts.push({tick:rr.tick,results:routeResults(rr),bounds:rr.bounds()});
advance(rr,360);
receipts.push({tick:rr.tick,results:routeResults(rr),bounds:rr.bounds()});
equal(receipts.map(r=>r.results.map(k=>k.minimum)),[[.2,.65],[-.15,.3],[-.25,.2]],"independent probe margin references");
equal(receipts.map(r=>r.results.map(k=>k.blocked)),[[[],[]],[[0],[]],[[0,1],[]]],"clear route closes, bypass remains");
const end=rr.bounds();
advance(rr,1080);
equal(rr.bounds(),end,"persistent settled obstruction after clip");
console.log(JSON.stringify({snapshots,starts,settles,coveredVariants:[...coveredVariants].sort(),
  projectedFrames,cornerChecks,rubbleChecks,replayTicks:a.length+b.length,routes,probe,receipts,persistentUntil:rr.tick}));
