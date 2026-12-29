import {certifyChain,linePulls,fleetAngles,type PlanarChain} from "../../../moves-answer/packages/bim-lint/src/geometry/chain";
import {checkChainWitness,checkFleetRows} from "../../../moves-answer/packages/bim-lint/src/geometry/chain-witness";

// Pendulum dock trainer, dimensions in mm from the west end of the rail.
// Only the latched vertical pick is solved. Free swing stays a local toy.
const X=5000,R=50,tip=7000,depth=3000,lead=5500,pitch=Math.PI*106;
export const drumTurns=4*1950/pitch,limitKgf=150;
export function dockProof(worn:boolean,full=false){
 try{return measure(worn,full)}catch(error){console.warn("Dock proof unavailable",error);return null}
}

function measure(worn:boolean,full:boolean){
 const sheave=(link:string,center:[number,number],turn:"cw"|"ccw")=>({link,center,radius:R,turn,efficiency:worn?.86:.98});
 const chain:PlanarChain={
  ground:"rail",driver:"winch",
  links:[{id:"rail"},{id:"drum"},{id:"hook",corners:[[-210,-135],[210,-135],[210,135],[-210,135]]}],
  joints:[
   {id:"winch",kind:"R",a:"rail",b:"drum",at:{a:[-lead,1500],b:[0,0]}},
   {id:"lift",kind:"P",a:"rail",b:"hook",line:{at:[X,0],dir:[0,1]},point:[0,0],stops:{min:-3100,max:-1000}}
  ],
  legs:[{id:"line",a:"rail",at:[0,R],b:"rail",to:[tip+R,-1000],over:[
   sheave("rail",[X-200,0],"cw"),sheave("hook",[-100,0],"ccw"),sheave("rail",[X,0],"cw"),
   sheave("hook",[100,0],"ccw"),sheave("rail",[X+200,0],"cw"),sheave("rail",[tip,0],"cw")
  ]}],
  couplings:[{id:"reeving",terms:[{joint:"line",ratio:1},{joint:"winch",ratio:1,drum:{
   diameter:100,rope:6,turnsPerLayer:40,layers:1,wound:.5,fleet:{at:[0,0],radius:R,axial:120,limit:1.5}
  }}],offset:tip-400+4*depth+4.5*Math.PI*R+1000+.5*pitch,
   force:{carries:"pull",on:"lift",maxAccelG:.1,mass:500,maxPull:limitKgf,line:"a"}}]
 };
 // With a 500 kg moving load, native m·g readings are in kgf. Check
 // the first degree live. Recheck the entire stroke offline in the regression.
 const range={from:0,to:full?drumTurns*360:1};
 const proof=certifyChain(chain,{...range,budget:full?12000:8,start:{drum:{x:-lead,y:1500,deg:0},hook:{x:X,y:-depth,deg:0}}});
 const seg=proof.segments;
 if(proof.state!=="certified"||!seg.length)return null;
 const pull=linePulls(chain,seg)?.[0]?.pull,angle=fleetAngles(chain,seg)?.[0]?.angle;
 if(!pull||!angle||!checkChainWitness(chain,range,seg).ok||
    !checkFleetRows(chain,range,seg,[{id:"reeving",joint:"winch",limit:1.5,angle}]).ok)return null;
 return {pull,angle,allow:pull[1]<=limitKgf&&angle[1]<=1.5,segments:seg.length};
}
