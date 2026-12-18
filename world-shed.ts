// Right of Way release R1: native, synthetic garage and its parked-door exit.
import {
  DEFAULT_SETTINGS, executeCommand, hostSolidBlocks, hostVoidsOf, withUpgradePolicy, elementTypeValue,
  type Command, type ModelState, type PartTypeDefinition, type Revision, type Vec2,
} from "../../moves-answer/packages/bim-kernel/src/index";
import { rayIntersectsAabb, spatialOcclusionOf } from "../../moves-answer/packages/bim-kernel/src/spatial-occlusion";
import { PackSet, withPackSet } from "../../moves-answer/packages/bim-kernel/src/packs";
import { ARCHITECTURE_PACK, asStair, stairGeometry, asRailing, railingSpec } from "../../moves-answer/packages/bim-pack-architecture/src/index";
import { checkSweptPath, type PathObstacle, type PathResult, type Vehicle } from "../../moves-answer/packages/bim-lint/src/geometry/swept-path";

const G = "shed-ground", M = "shed-mezz", R = "shed-roof";
const FRONT = "shed-front", MAIN = "shed-bay1-front";
const WIDTH = 6900, HEIGHT = 6800, ROOF_CLEAR = 7500, WALL = 200;
const SPAWN="shed-drive-spawn", FINISH="shed-drive-finish", ENTRY="shed-drive-entry";
const DOORS = [MAIN,"shed-bay2-front","shed-bay1-rear","shed-bay2-rear"] as const;
const FOLD="DOUBLE_DOOR_FOLDING", FOLD_TYPE="shed-type-four-fold", PARKED=88;
const ROUND_PAD=.01; // mm: outward cover for arbitrary authored rotation arithmetic.
type FoldAngles=Readonly<Record<string,number>>;
type Frame={origin:Vec2; c:number; s:number; deg:number; cardinal:boolean};
export type ShedPlacement={origin?:Vec2; rotationDeg?:number; doorOpeningMm?:number};
function frame(origin:Vec2, degrees:number):Frame {
  if (![origin.x,origin.y,degrees].every(Number.isFinite) || Math.abs(origin.x)>1e7 || Math.abs(origin.y)>1e7) throw Error("Invalid shed placement");
  const deg=((degrees%360)+360)%360,n=deg/90,cardinal=Number.isInteger(n);
  return {origin,deg,cardinal,c:cardinal?[1,0,-1,0][n]!:Math.cos(deg*Math.PI/180),
    s:cardinal?[0,1,0,-1][n]!:Math.sin(deg*Math.PI/180)};
}
function place(f:Frame,p:Vec2):Vec2 {return xy(f.origin.x+p.x*f.c-p.y*f.s,f.origin.y+p.x*f.s+p.y*f.c)}
function local(f:Frame,p:Vec2):Vec2 {const x=p.x-f.origin.x,y=p.y-f.origin.y;return xy(x*f.c+y*f.s,-x*f.s+y*f.c)}
function modelFrame(model:ModelState):Frame {
  const h=model.elements[FRONT], d=model.elements[MAIN];
  if(h?.kind!=="wall"||d?.kind!=="opening"||d.hostId!==h.id) throw Error("Missing garage front datum");
  const dx=h.end.x-h.start.x,dy=h.end.y-h.start.y,l=Math.hypot(dx,dy);
  if(!(l>0)) throw Error("Degenerate garage front datum");
  return frame(xy(h.start.x+dx*d.offset/l,h.start.y+dy*d.offset/l),Math.atan2(dy,dx)*180/Math.PI);
}
const left = -4500, right = 13500, front = 0, back = 24000;
const packs = PackSet.create([ARCHITECTURE_PACK]);
const inShedPacks = <T>(fn: () => T) => withPackSet(packs, fn);
const xy = (x: number, y: number) => ({ x, y });
const rect = (x0: number, y0: number, x1: number, y1: number) => [xy(x0,y0),xy(x1,y0),xy(x1,y1),xy(x0,y1)];

function run(m: ModelState, commands: readonly Command[]): ModelState {
  return withUpgradePolicy(() => true, () => commands.reduce((model, command) => {
    const r = executeCommand(model, command);
    if (!r.ok) throw new Error(`${command.type}: ${r.error.code} ${r.error.message}`);
    return r.model;
  }, m));
}
function wall(f:Frame, elementId: string, x0: number, y0: number, x1: number, y1: number, heightMm = ROOF_CLEAR): Command {
  return { type:"create_element", kind:"wall", elementId, levelId:G,
    placement:{kind:"line",start:place(f,xy(x0,y0)),end:place(f,xy(x1,y1))},
    size:{thicknessMm:WALL,heightMm} };
}
function hole(elementId: string, hostId: string, s: number, widthMm: number, heightMm: number,
  openingType: "opening" | "door" | "window" = "opening", sill = 0, doorTypeId?:string): Command {
  return { type:"create_hosted", kind:"opening", openingType, elementId, hostId, s, side:1,
    mark:elementId, size:{widthMm,heightMm}, ...(doorTypeId?{typeId:doorTypeId}:{}), values:{"opening.sill_mm":sill} };
}
function slab(elementId: string, levelId: string, outline: Vec2[], thicknessMm: number): Command {
  return { type:"create_element", kind:"slab", elementId, levelId, placement:{kind:"area",outline}, size:{thicknessMm} };
}
function boxPart(id: string, x: number, y: number, sx: number, sy: number, h: number, label: string, rotationDeg=0): Command {
  const definition: PartTypeDefinition = {
    familyName:"Synthetic garage fitout", typeName:label, category:"generic",
    typeParams:[],typeValues:{},instanceParams:[],connectors:[],
    geometry:[{kind:"box",center:[0,0,h/2],size:[sx,sy,h]}],
    symbol:[{kind:"rect",center:[0,0],size:[sx,sy]}],
    tagFields:[],source:{kind:"builtin",libraryVersion:"row-shed-r1"},
  };
  return {type:"place_part",partId:id,typeId:`${id}-type`,partType:definition,levelId:G,position:xy(x,y),rotationDeg,mark:label};
}
export const SHED = { bayWidthMm:9000, depthMm:back, clearHeightMm:ROOF_CLEAR, doorOpeningMm:WIDTH, doorHeightMm:HEIGHT,
  spawnId:SPAWN, finishId:FINISH, throughEntryId:ENTRY, bayDoorIds:DOORS };
export function buildShed(options:ShedPlacement|number = {}):ModelState {
  const o=typeof options==="number"?{doorOpeningMm:options}:options;
  const doorOpeningMm=o.doorOpeningMm??WIDTH;
  if (!Number.isFinite(doorOpeningMm) || doorOpeningMm < 500 || doorOpeningMm > 8000) throw new RangeError("Unsupported shed aperture");
  const f=frame(o.origin??xy(0,0),o.rotationDeg??0);
  const polygon=(a:number,b:number,c:number,d:number)=>rect(a,b,c,d).map(p=>place(f,p));
  const marker=(roomId:string,name:string,y:number)=>({roomId,name,number:roomId,outline:polygon(-150,y-150,150,y+150)});
  return inShedPacks(() => run({
    modelId:"right-of-way-shed", revision:0 as Revision, elements:{}, connections:[], settings:DEFAULT_SETTINGS,
  }, [
    {type:"create_level",levelId:G,name:"Shed floor",elevationMm:0},
    {type:"create_level",levelId:M,name:"Rear mezzanine",elevationMm:4430},
    {type:"create_level",levelId:R,name:"Shed roof",elevationMm:ROOF_CLEAR+200},
    {type:"create_element_type",typeId:FOLD_TYPE,name:"Shed four-fold bay door",forKinds:["opening"],values:{"architecture.door_operation":FOLD}},
    // End walls span the exterior faces; sides stop on end-wall centre lines.
    wall(f,FRONT,left,front,right,front), wall(f,"shed-rear",left,back,right,back),
    wall(f,"shed-west",left+WALL/2,front,left+WALL/2,back),
    wall(f,"shed-east",right-WALL/2,front,right-WALL/2,back),
    wall(f,"shed-bay-divider",4500,front,4500,back),
    wall(f,"shed-crew-north",4500,11000,8600,11000,2850),
    wall(f,"shed-crew-south",4500,6500,8600,6500,2850),
    wall(f,"shed-crew-east",8600,6500,8600,11000,2850),
    hole(MAIN,FRONT,-left,doorOpeningMm,HEIGHT,"door",0,FOLD_TYPE),
    hole("shed-bay2-front",FRONT,9000-left,WIDTH,HEIGHT,"door",0,FOLD_TYPE),
    hole("shed-bay1-rear","shed-rear",-left,WIDTH,HEIGHT,"door",0,FOLD_TYPE),
    hole("shed-bay2-rear","shed-rear",9000-left,WIDTH,HEIGHT,"door",0,FOLD_TYPE),
    hole("shed-yard-personnel","shed-east",3000,1000,2200,"door"),
    hole("shed-crew-pass","shed-crew-east",2400,950,2150,"door"),
    hole("shed-crew-window","shed-bay-divider",8600,2100,1450,"window",1000),
    {type:"add_architecture",levelId:G,walls:[],openings:[],casework:[],
      rooms:[{roomId:"shed-crew-room",name:"Crew room",number:"C-01",outline:polygon(4600,6600,8500,10900)},marker(SPAWN,"Garage spawn",8000),marker(FINISH,"Front apron finish",-10000),marker(ENTRY,"Rear apron through entry",31000)]},
    slab("shed-base",G,polygon(left,front-20000,right,back+20000),200),
    slab("shed-mezz-slab",M,polygon(left+WALL,18500,right-WALL,back-WALL/2),180),
    slab("shed-roof-slab",R,polygon(left,front,right,back),200),
    {type:"create_element",elementId:"shed-stair",kind:"architecture.stair",levelId:G,
      placement:{kind:"line",start:place(f,xy(11500,11500)),end:place(f,xy(11500,18500))},
      size:{widthMm:1200},values:{"architecture.top_level":M,"architecture.risers":26,"architecture.arrival_slab":"shed-mezz-slab"}},
    boxPart("shed-crew-lockers",place(f,xy(8025,7450)).x,place(f,xy(8025,7450)).y,550,1600,1900,"Crew lockers",f.deg),
    boxPart("shed-crew-bench",place(f,xy(7300,10200)).x,place(f,xy(7300,10200)).y,1700,550,480,"Crew bench",f.deg),
    ...([["west",left+WALL,18500,left+WALL,back-WALL/2],["front-a",left+WALL,18500,10900,18500],
      ["front-b",12100,18500,right-WALL,18500],["east",right-WALL,18500,right-WALL,back-WALL/2],
      ["rear",left+WALL,back-WALL/2,right-WALL,back-WALL/2]] as const).map(([id,x0,y0,x1,y1]):Command=>({
       type:"create_element",elementId:"shed-guard-"+id,kind:"architecture.railing",levelId:M,
       placement:{kind:"line",start:place(f,xy(x0,y0)),end:place(f,xy(x1,y1))},size:{heightMm:1100},
    })),
  ]));
}

type PBox = Extract<PathObstacle, {kind:"box"}>;
function bounds(points: readonly Vec2[]) {
  return {x:[Math.min(...points.map(p=>p.x)),Math.max(...points.map(p=>p.x))] as const,
    y:[Math.min(...points.map(p=>p.y)),Math.max(...points.map(p=>p.y))] as const};
}
function asBox(id: string, outline: readonly Vec2[], z: readonly [number,number], outer = false): PBox {
  if (outline.length < 3 || outline.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)) ||
    z.some(v=>!Number.isFinite(v)) || z[1] <= z[0]) throw Error(`Unsupported shed body: ${id}`);
  const b = bounds(outline), unique = new Set(outline.map(p=>`${p.x},${p.y}`));
  if (b.x[1]<=b.x[0] || b.y[1]<=b.y[0]) throw Error(`Degenerate shed body: ${id}`);
  const square = unique.size===4 && b.x.every(x=>b.y.every(y=>unique.has(`${x},${y}`)));
  return {id,kind:"box",...b,z,grade:outer||!square?"outer":"exact"};
}
function levelZ(model: ModelState, levelId: string | undefined): number {
  const level = levelId ? model.elements[levelId] : undefined;
  if (level?.kind!=="level" || !Number.isFinite(level.elevationMm)) throw Error("Unsupported shed elevation");
  return level.elevationMm;
}
function lineRect(start:Vec2,end:Vec2,w:number) {
  const dx=end.x-start.x,dy=end.y-start.y,len=Math.hypot(dx,dy);
  if (!(len>0 && w>0)) throw Error("Unsupported shed line");
  const nx=-dy/len*w/2, ny=dx/len*w/2;
  return [xy(start.x+nx,start.y+ny),xy(end.x+nx,end.y+ny),xy(end.x-nx,end.y-ny),xy(start.x-nx,start.y-ny)];
}
const arch = new Set(["level","wall","opening","slab","room","part","part_type","element_type","architecture.stair","architecture.railing"]);
function inFrameBox(f:Frame,id:string,points:readonly Vec2[],z:readonly[number,number],outer=false):PBox{
  const b=asBox(id,points.map(p=>local(f,p)),z,outer);
  if(f.cardinal)return b;
  return {...b,x:[b.x[0]-ROUND_PAD,b.x[1]+ROUND_PAD],y:[b.y[0]-ROUND_PAD,b.y[1]+ROUND_PAD],grade:"outer"};
}
const AT=(a:Vec2,b:Vec2,l:number)=>{const t=l/Math.hypot(b.x-a.x,b.y-a.y);return xy(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t)};
export type ShedDoorLeaf={id:string;doorId:string; centre:Vec2; angleDeg:number; lengthMm:number; thicknessMm:number; z:readonly[number,number]};
/** Shared pose source for drive-fit, meshes and sight. Four-fold dimensions
 * use AS2 bay.ts's two signed slider-crank halves; no separate authored boxes.
 * Never interpret these endpoint samples as a swept fold proof. */
export function shedDoorLeaves(model:ModelState,doorId:string,q:number):ShedDoorLeaf[]{
  return inShedPacks(()=>{
    const e=model.elements[doorId];
    if(e?.kind!=="opening"||e.openingType!=="door"||elementTypeValue(model.elements,e,"architecture.door_operation")!==FOLD||
       !Number.isFinite(q)||q<0||q>PARKED)throw Error("Unknown fold state: "+doorId);
    const host=model.elements[e.hostId];
    if(host?.kind!=="wall"||host.placement?.kind!=="line"||Number(e.values?.["opening.sill_mm"]??0)!==0)throw Error("Unsupported fold host: "+doorId);
    const mid=AT(host.start,host.end,e.offset), dx=host.end.x-host.start.x,dy=host.end.y-host.start.y;
    const azimuth=Math.atan2(dy,dx)*180/Math.PI, f=frame(mid,azimuth);
    const thick=50, track=40, setback=thick/2+5;
    const half=e.width/2, span=half+thick/4, length=(span*span+track*track)/(2*span);
    const t=q*Math.PI/180, ux=length*Math.cos(t),uy=length*Math.sin(t);
    const remaining=length*length-(track-uy)**2;
    if(!(remaining>0)||!(e.height>0)||length<=track)throw Error("Unsupported four-fold pose: "+doorId);
    const z0=levelZ(model,host.placement.levelId);
    const second=Math.atan2(track-uy,Math.sqrt(remaining))*180/Math.PI;
    return [-1,1].flatMap(side=>{
      const jambX=side*half,jambY=-side*setback, sign=-side;
      return [[jambX,jambY,q],[jambX+sign*ux,jambY+sign*uy,second]].map(([x,y,angle],i)=>{
        const a=angle!*Math.PI/180;
        return {id:`${doorId}:${side<0?"west":"east"}:${i+1}`,doorId,
          centre:place(f,xy(x!+sign*length/2*Math.cos(a),y!+sign*length/2*Math.sin(a))),
          angleDeg:azimuth+angle!+(side>0?180:0),lengthMm:length,thicknessMm:thick,z:[z0,z0+e.height] as const};
      })
    });
  });
}
export const shedParkedAngles:FoldAngles=Object.freeze(Object.fromEntries(DOORS.map(id=>[id,PARKED])));
type SightPoint=Vec2&{z:number};
const sightOverlay=new WeakMap<ModelState,ModelState>();
/** Replace bay-door closed fills only in the ray query; preserve host cuts and
 * use exactly the same fold pose as drive and render. Missing pose fails closed. */
export function shedSight(model:ModelState,a:SightPoint,b:SightPoint, angles:FoldAngles=shedParkedAngles):number {
  try {
    for(const id of DOORS){
      const q=angles[id]; if(q===undefined)return 0;
      for(const leaf of shedDoorLeaves(model,id,q)){
        const f=frame(leaf.centre,leaf.angleDeg),v=local(f,a),w=local(f,b);
        if(rayIntersectsAabb(-leaf.lengthMm/2,leaf.lengthMm/2,-leaf.thicknessMm/2,leaf.thicknessMm/2,
          leaf.z[0],leaf.z[1],v.x,v.y,a.z,w.x-v.x,w.y-v.y,b.z-a.z))return 0;
      }
    }
    let overlay=sightOverlay.get(model);
    if(!overlay){
      overlay={...model,elements:Object.fromEntries(Object.entries(model.elements).map(([id,e])=>[id,
        e.kind==="opening"&&DOORS.some(key=>key===id)?{...e,openingType:"opening"}:e]))};
      sightOverlay.set(model,overlay);
    }
    return spatialOcclusionOf(overlay).rayTransmittance(a.x,a.y,a.z,b.x,b.y,b.z);
  } catch{return 0;}
}
function foldedBox(l:ShedDoorLeaf,f:Frame):PBox{
  const p=local(f,l.centre),hx=l.lengthMm/2+ROUND_PAD,hy=l.thicknessMm/2+ROUND_PAD;
  return {id:l.id,kind:"box",x:[p.x-hx,p.x+hx],y:[p.y-hy,p.y+hy],z:l.z,rotDeg:l.angleDeg-f.deg,grade:"outer"};
}
function worldBox(f:Frame,b:PBox):PBox {
  const p=place(f,xy((b.x[0]+b.x[1])/2,(b.y[0]+b.y[1])/2)),hx=(b.x[1]-b.x[0])/2,hy=(b.y[1]-b.y[0])/2;
  return {...b,x:[p.x-hx,p.x+hx],y:[p.y-hy,p.y+hy],rotDeg:(b.rotDeg??0)+f.deg};
}

export function shedObstacles(model:ModelState,angles:FoldAngles=shedParkedAngles):PathObstacle[] {
  const f=modelFrame(model);
  return obstacles(model,f,angles).map(b=>worldBox(f,b));
}
function obstacles(model:ModelState,f:Frame,angles:FoldAngles):PBox[] {
  return inShedPacks(() => {
    const out:PBox[]=[];
    for (const e of Object.values(model.elements)) {
      if (!arch.has(e.kind as string)) throw Error(`Unsupported shed record ${e.id}: ${e.kind}`);
      if (e.kind==="wall") {
        if (e.placement?.kind!=="line" || e.placement.lateral!=="center" || e.placement.vertical!=="bottom"
           || e.placement.startOffsetMm!==0 || e.placement.endOffsetMm!==0 || e.placement.rollDeg || e.placement.baseSurface || e.placement.topSurface || e.placement.topLevelId || e.bodyProfile
           || (e.classId&&e.classId!=="arch.wall")) throw Error(`Unsupported shed wall ${e.id}`);
        const z=levelZ(model,e.placement.levelId);
        const blocks=hostSolidBlocks(model.elements,e,e.height);
        const voids=hostVoidsOf(model.elements,e.id);
        const voidRefs=Object.values(model.elements).filter(item=>item.kind==="opening"&&item.hostId===e.id);
        if (voidRefs.length!==voids.length || (voids.length&&!blocks) || voids.some(v=>v.depthMm!==undefined||v.profile.length!==4
          || new Set(v.profile.map(p=>`${p.x},${p.y}`)).size!==4
          || new Set(v.profile.map(p=>p.x)).size!==2 || new Set(v.profile.map(p=>p.y)).size!==2
          || v.profile.some((p,i)=>{const q=v.profile[(i+1)%4]!;return q.x!==p.x&&q.y!==p.y;})))
          throw Error(`Unresolved opening geometry: ${e.id}`);
        const main=model.elements[MAIN];
        const mainDoor=e.id===FRONT&&main?.kind==="opening"?main:null;
        const localMid=mainDoor?local(f,AT(e.start,e.end,mainDoor.offset)).x:0;
        if (!blocks) out.push(inFrameBox(f,e.id,lineRect(e.start,e.end,e.thickness),[z,z+e.height]));
        else for (const [i,b] of blocks.entries()) {
          if(b.tilt0||b.tilt1) throw Error(`Sloped wall piece ${e.id}`);
          const x= bounds(b.outline.map(p=>local(f,p))).x;
          const low=localMid-(mainDoor?.width??0)/2,high=localMid+(mainDoor?.width??0)/2;
          const label=mainDoor?(Math.abs(x[1]-low)<.05?"Main west jamb":Math.abs(x[0]-high)<.05?"Main east jamb":
              Math.abs(x[0]-low)<.05&&Math.abs(x[1]-high)<.05?"Main head":"Front wall") : e.id;
          out.push(inFrameBox(f,`${label} [${e.id}] #${i+1}`,b.outline,[z+b.z0,z+b.z1]));
        }
      } else if (e.kind==="opening") {
        const host=model.elements[e.hostId];
        if (host?.kind!=="wall") throw Error(`Unresolved opening host: ${e.id}`);
        if (DOORS.some(id=>e.id===id)){
          const q=angles[e.id]; if(q===undefined)throw Error("Missing fold angle: "+e.id);
          out.push(...shedDoorLeaves(model,e.id,q).map(l=>foldedBox(l,f))); continue;
        }
        if (e.openingType==="opening") continue;
        // Passenger door/window fills remain conservative obstacles. The
        // only fill-free aperture being driven through is separately authored.
        const voids=hostVoidsOf(model.elements,host.id);
        const byRange=voids.find(v=>Math.min(...v.profile.map(p=>p.x))===e.offset-e.width/2);
        if(!byRange||host.placement?.kind!=="line") throw Error(`Unresolved opening fill ${e.id}`);
        const len=Math.hypot(host.end.x-host.start.x,host.end.y-host.start.y);
        const at=(s:number)=>xy(host.start.x+(host.end.x-host.start.x)*s/len,host.start.y+(host.end.y-host.start.y)*s/len);
        const sill=Math.min(...byRange.profile.map(p=>p.y)),z=levelZ(model,host.placement.levelId);
        out.push(inFrameBox(f,`Opening fill [${e.id}]`,lineRect(at(e.offset-e.width/2),at(e.offset+e.width/2),host.thickness+200),[z+sill,z+sill+e.height],true));
      } else if(e.kind==="part"){
        const t=model.elements[e.typeId];
        if(t?.kind!=="part_type"||e.host||e.mount||e.planeId||t.definition.geometry.length!==1) throw Error(`Unsupported part body ${e.id}`);
        const body=t.definition.geometry[0];
        if(body?.kind!=="box" || body.size.some(v=>typeof v!=="number") || body.center.some(v=>typeof v!=="number")) throw Error(`Unsupported part geometry ${e.id}`);
        const [x,y,zc]=body.center as [number,number,number], [w,d,h]=body.size as [number,number,number];
        const fPart=frame(e.position,e.rotationDeg??0),z=levelZ(model,e.levelId)+(e.offsetMm??0)+zc;
        out.push(inFrameBox(f,`${e.mark||e.id} [${e.id}]`,rect(x-w/2,y-d/2,x+w/2,y+d/2).map(p=>place(fPart,p)),[z-h/2,z+h/2]));
      } else if(e.kind==="slab"){
        if(e.placement?.kind!=="area" || e.placement.slope || e.placement.vertical!=="top") throw Error(`Unsupported deck ${e.id}`);
        const z=levelZ(model,e.placement.levelId)+(e.placement.offsetMm??0);
        // Ground is the declared running surface, not an obstacle.
        if(e.id==="shed-base"&&z===0) continue;
        out.push(inFrameBox(f,`Deck [${e.id}]`,e.placement.outline,[z-e.thickness,z],true));
      } else if((e.kind as string)==="architecture.stair"){
        const s=asStair(e),g=s?stairGeometry(s,model.elements):null;
        if(!s||!g||(s.form??"straight")!=="straight"||s.landingDepthMm) throw Error(`Unsupported stair ${e.id}`);
        const z=levelZ(model,s.levelId);
        out.push(inFrameBox(f,`Stair envelope [${e.id}]`,lineRect(s.start,s.end,s.widthMm+400),[z-250,z+g.heightMm+1250],true));
      } else if((e.kind as string)==="architecture.railing"){
        const r=asRailing(e);
        if(!r)throw Error("Unresolved guardrail");
        const g=railingSpec(r,model.elements), z=levelZ(model,r.levelId)+g.baseOffsetMm;
        for(let i=1;i<g.path.length;i++)
          out.push(inFrameBox(f,`Guard [${e.id}] #${i}`,lineRect(g.path[i-1]!,g.path[i]!,300),[z,z+g.heightMm],true));
      }
    }
    if(new Set(out.map(o=>o.id)).size!==out.length) throw Error("Repeated shed obstacle ID");
    return out;
  });
}

type ShedRoute={start:{x:number;y:number;headingDeg:number}; finish:Vec2; lengthMm:number};
function namedPoint(model:ModelState,id:string):Vec2{
  const e=model.elements[id]; if(e?.kind!=="room"||e.outline.length!==4) throw Error("Missing or unsupported route marker: "+id);
  const q=e.outline.reduce((c,p)=>xy(c.x+p.x/4,c.y+p.y/4),xy(0,0));
  if(!Number.isFinite(q.x)||!Number.isFinite(q.y))throw Error("Invalid route marker: "+id);return q;
}
export function shedRoute(model:ModelState, through=false, reverseThrough=false):ShedRoute {
  const reverse=through&&reverseThrough;
  const a=namedPoint(model,reverse?FINISH:through?ENTRY:SPAWN),b=namedPoint(model,reverse?ENTRY:FINISH);
  const lengthMm=Math.hypot(b.x-a.x,b.y-a.y);
  if(!(lengthMm>0))throw Error("Degenerate shed route");
  return {start:{...a,headingDeg:Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI},finish:b,lengthMm};
}
function supportsStraightRun(model:ModelState,machine:Vehicle, f:Frame,route:ShedRoute):boolean {
  const e=model.elements["shed-base"];
  if(e?.kind!=="slab"||e.placement?.kind!=="area"||e.placement.slope||e.placement.vertical!=="top"
      ||e.placement.holes?.length||levelZ(model,e.placement.levelId)+(e.placement.offsetMm??0)!==0
      ||machine.trailer||!machine.layers.length||machine.layers.some(l=>l.z[0]<0)) return false;
  const ps=e.placement.outline.map(p=>local(f,p)), b=bounds(ps);
  if(ps.length!==4||!b.x.every(x=>b.y.every(y=>ps.some(p=>Math.abs(p.x-x)<ROUND_PAD&&Math.abs(p.y-y)<ROUND_PAD)))||
     ps.some((a,i)=>{
       const b=ps[(i+1)%4]!, x=Math.abs(a.x-b.x), y=Math.abs(a.y-b.y);
       return (x<ROUND_PAD)===(y<ROUND_PAD); // neither duplicate vertices nor diagonal bow-ties
     }))return false;
  const start=local(f,route.start),end=local(f,route.finish);
  if(Math.abs(start.x-end.x)>ROUND_PAD||Math.abs(start.y-end.y)<=ROUND_PAD)return false;
  const axle=Math.abs(machine.tandem?.spread??0)/2;
  const reachX=Math.max(machine.track/2,...machine.layers.flatMap(l=>l.y.map(Math.abs)))+1;
  const reachFront=Math.max(machine.wheelbase+axle,...machine.layers.map(l=>l.x[1]))+1;
  const reachBack=Math.max(axle,...machine.layers.map(l=>-l.x[0]))+1;
  return b.x[0]<=Math.min(start.x,end.x)-reachX&&b.x[1]>=Math.max(start.x,end.x)+reachX&&
    (start.y>end.y?b.y[0]<=end.y-reachFront&&b.y[1]>=start.y+reachBack:
      b.y[0]<=start.y-reachBack&&b.y[1]>=end.y+reachFront);
}
export type ShedExit = Pick<PathResult, "state" | "firstContact"> & {
  basis:"certified"|"game-rule"; result:PathResult|null; reason?:string; ref?:string;
};
type ShedExitOptions={through?:boolean;reverseThrough?:boolean;angles?:FoldAngles;externalObstacles?:readonly PathObstacle[]};
export function shedExit(model:ModelState,machine:Vehicle,doorOpeningMm?:number,options:ShedExitOptions={}):ShedExit {
  const refuse=(reason:string):ShedExit=>({state:"not-proven",basis:"game-rule",firstContact:null,result:null,reason});
  try {
    const main=model.elements[MAIN], host=model.elements[FRONT];
    if(main?.kind!=="opening"||host?.kind!=="wall"||main.hostId!==host.id) return refuse("Missing bay proof frame");
    if(doorOpeningMm!==undefined&&doorOpeningMm!==main.width){
      if(!Number.isFinite(doorOpeningMm)||doorOpeningMm<500||doorOpeningMm>8000) return refuse("Unsupported shed aperture");
      model=inShedPacks(()=>run(model,[
        {type:"delete_elements",ids:[MAIN],policy:"cascade"},
        hole(MAIN,host.id,main.offset,doorOpeningMm,main.height,"door",0,FOLD_TYPE),
      ]));
    }
    if(DOORS.some(id=>model.elements[id]?.kind!=="opening")||["shed-rear","shed-west","shed-east","shed-bay-divider"].some(id=>model.elements[id]?.kind!=="wall")||
      ["shed-mezz-slab","shed-roof-slab"].some(id=>model.elements[id]?.kind!=="slab"))return refuse("Missing garage shell evidence");
    const route=shedRoute(model,options.through,options.reverseThrough), f=modelFrame(model);
    if(!supportsStraightRun(model,machine,f,route))return refuse("Continuous support not verified for this shed route");
    const obs=[...shedObstacles(model,options.angles),...(options.externalObstacles??[])];
    if(new Set(obs.map(o=>o.id)).size!==obs.length)return refuse("Duplicate obstacle identities in shed and yard");
    const n=Math.ceil(route.lengthMm/250);
    const result=checkSweptPath({vehicle:machine,start:route.start,segments:Array.from({length:n},()=>({kind:"straight" as const,length:route.lengthMm/n})),obstacles:obs});
    return {state:result.state,basis:"certified",ref:"packages/bim-lint/src/geometry/swept-path.ts:1040",firstContact:result.firstContact,result};
  } catch (error) { return refuse(error instanceof Error ? error.message : String(error)); }
}

export function shedStair(model:ModelState) {
  const e=model.elements["shed-stair"],s=e?asStair(e):null;
  return s?stairGeometry(s,model.elements):null;
}
