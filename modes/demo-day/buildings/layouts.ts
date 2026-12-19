// BIM box schedule, in integer millimetres about each group's centre.
// Angles are the visual rest rotation in the clip. Y is up in the game.
export type BuildingId="silo"|"deck"|"portal";
export type Member={
 kind:string,x:number,y:number,z:number,w:number,h:number,d:number,
 rests:number[],angle:number,axis:"x"|"z"
};
export const groupCount={silo:4,deck:6,portal:8};
export function centre(id:BuildingId,bay:number){
 return id==="deck"?{x:6000+5000*(bay%3),z:bay<3?-10000:-4000}:{x:6000+bay*5000,z:-7000};
}
function part(kind:string,x:number,y:number,z:number,w:number,h:number,d:number,
 rests:number[],angle=0,axis:Member["axis"]="z"):Member{
 return {kind,x,y,z,w,h,d,rests,angle,axis};
}
function frame(depth:number,height:number,leg:number){
 const base=[part("foundation",0,-150,0,5000,300,depth*2+500,[])];
 for(const z of [-depth,depth])for(const x of [-2050,2050])
  base.push(part("column",x,height/2,z,leg,height,leg,[0]));
 return base;
}

function silo(){
 const m=frame(1920,4200,300);
 m.push(
  part("beam",0,4100,-1920,4600,320,340,[1,2]),
  part("brace",0,2100,2100,5500,180,140,[3,4],.73),
  part("beam",0,4100,1920,4600,320,340,[3,4]),
  part("slab",0,4400,0,4700,280,4650,[5,7]),
  part("brace",0,2100,-2100,5500,180,140,[1,2],-.73),
  part("anchor",0,160,1920,4600,320,540,[0]),
  part("anchor",0,160,-1920,4600,320,540,[0]),
  part("hopper",0,4870,0,3040,660,3040,[8])
 );
 // Non-overlapping chords make a stepped drum. Rings and a raised fill cap
 // remain attached to the shell as the bin tips about the foot of the frame.
 for(const [z,d,w] of [[0,2000,4260],[-1430,860,3420],[1430,860,3420],[-1980,240,2070],[1980,240,2070]])
  m.push(part("bin",0,9400,z,w,8400,d,[12]));
 for(const y of [5300,9360,13550])
  m.push(part("ring",0,y,0,4380,150,4350,[13,14,15,16,17]));
 m.push(part("cap",0,13750,0,3540,280,3540,[20]),part("hatch",0,14030,0,1220,300,1220,[21]));
 return m;
}

function deck(bay:number){
 const m=frame(2680,9060,360);
 m.push(
  part("beam",0,8800,-2680,5000,360,320,[1,2]),
  part("beam",0,8800,2680,5000,360,320,[3,4]),
  part("transfer",2050,8800,0,360,380,5580,[2,4]),
  part("slab",0,9090,0,4990,220,5990,[5,6,7]),
  part("anchor",0,180,-2680,4700,360,540,[0]),
  part("anchor",0,180,2680,4700,360,540,[0]),
  part("brace",-2050,1500,0,200,180,5840,[1,3],-.47,"x")
 );
 for(const y of [3000,6000]){
  const i=m.length;
  m.push(part("beam",0,y-200,-2680,5000,360,320,[1,2]),
   part("beam",0,y-200,2680,5000,360,320,[3,4]),
   part("floor",0,y+90,0,4990,220,5990,[i,i+1]));
 }
 // Leave an expansion joint before the final span of the front row.
 if(bay===4||bay===5)for(const j of [8,14,17]){
  m[j].w-=100;m[j].x+=bay===4?-50:50;
 }
 // Three adjoining inclined segments meet the first landing at the east end.
 if(bay>=3){
  const y=500+(bay-3)*1000;
  m.push(part("outrigger",0,y-200,3750,300,230,2580,[3,4]),
   part("ramp",0,y,4050,5099,180,2100,[18],.19739555985));
 }else{
  m.push(part("transfer",-2050,8800,0,360,380,5580,[1,3]),
   part("parapet",0,9570,-2910,4980,740,160,[8]));
 }
 return m;
}

function portal(bay:number){
 const m=frame(5500,6400,280);
 m.push(
  part("beam",0,6320,-5500,5000,360,320,[1,2]),
  part("beam",0,6320,5500,5000,360,320,[3,4]),
  part("beam",0,6370,0,320,350,11100,[5,6]),
  part("slab",0,7330,-2770,4990,160,5800,[5,7],-.2793,"x"),
  part("roof",0,7330,2770,4990,160,5800,[6,7],.2793,"x"),
  part("anchor",0,150,-5500,4600,300,480,[0]),
  part("anchor",0,150,5500,4600,300,480,[0]),
  part("brace",0,3180,-5680,7320,180,140,[1,2],.983),
  part("brace",0,3180,5680,7320,180,140,[3,4],-.983),
  bay===0?part("wall",-2330,3220,0,180,6440,11100,[1,3]):
   part("ridge",0,8170,0,5000,220,340,[8,9])
 );
 return m;
}
export function layout(id:BuildingId,bay:number){
 return id==="silo"?silo():id==="deck"?deck(bay):portal(bay);
}
