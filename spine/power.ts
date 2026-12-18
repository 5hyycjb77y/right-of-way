import type {Match} from "./contract";
// Game controls pending electrical-model integration. A tower is independent of the mains.
export function switchPower(m:Match,id:string,crew:string,power?:boolean) {
  const s=m.state;
  if (id==="lp-y") {
    s.outage=power===undefined?!s.outage:!power;
    for(const door of Object.values(s.doors) as {powered:boolean}[]) door.powered=!s.outage;
  } else if ((id==="wl-w" || id==="wl-e") && m.model.elements[id]?.kind==="part") {
    const local=s.towerOff??={};
    local[id]=power===undefined?!local[id]:!power;
  } else return;
  const text=id==="lp-y" ? s.outage?"Mains off · emergency lights only · use manual chains":"Mains restored · bay motors online":
    (id==="wl-w"?"West":"East")+" tower · "+(s.towerOff[id]?"off":"on")+" · independent supply";
  m.log.push({tick:m.tick,crew,call:{basis:"game-rule",text}});
}

// CIE GR, per the supplied Muse notes. This is a rule for supplied illuminance
// samples only. Never invent photometric samples from the renderer.
export function glare(samples:readonly {eyeLux:number;thetaDeg:number}[],horizontalLux:number,reflectance=.15) {
  if(!Number.isFinite(horizontalLux)||!(reflectance>0&&reflectance<=1) ||
    samples.some(s=>!Number.isFinite(s.thetaDeg)||!Number.isFinite(s.eyeLux)||s.eyeLux<0))
      throw Error("Invalid photometric sample");
  const veil=10*samples.reduce((sum,s)=>sum+s.eyeLux/Math.max(1.5,Math.abs(s.thetaDeg))**2,0);
  const background=.035*reflectance*Math.max(1,horizontalLux)/Math.PI;
  const rating=veil>0?27+24*Math.log10(veil/background**.9):0;
  return {basis:"game-rule" as const,rating,effect:rating>=75?"washout":rating>=55?"degraded":"clear"};
}
