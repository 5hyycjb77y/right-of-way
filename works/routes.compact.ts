import type {PathSegment} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import design from "./works-map.compact.json";

/** Continuous path for the offset gate. Map polylines give surveying stations,
 * not instructions to stop and pivot. The host must reserve the dock end and
 * the deck before allowing entry, then keep both held through the crossing. */
export function dockCrossing(outbound:boolean,bridgeDownAndLocked:boolean) {
  if(!bridgeDownAndLocked)return null;
  const port=design.turningAnalysis.portAdjustments.find(p=>p.id==="lane-crossdock-forge-east-port-s");
  const lane=design.lanes.find(l=>l.id==="lane-crossdock-forge");
  if(!port?.fromM||!port.toM||!port.radiusM||!port.turnDeg||!lane)throw new Error("Dock crossing definition missing");
  const [ax,ay]=port.fromM.map(n=>n*1000);
  const [bx,by]=port.toM.map(n=>n*1000);
  const [ex,ey]=lane.polylineM.at(-1)!.map(n=>n*1000);
  const radius=1000*port.radiusM,angle=port.turnDeg[0], theta=angle*Math.PI/180;
  const lead=(bx-ax-2*radius*Math.sin(theta))/2;
  if(!(lead>=0&&ex>bx&&ey===by&&Math.abs(by-ay-2*radius*(1-Math.cos(theta)))<1e-6&&
    port.turnDeg[1]===-angle&&angle>0&&angle<90))throw new Error("Dock turn does not join the declared endpoints");
  const start=outbound?{x:ax,y:ay,headingDeg:0}:{x:ex,y:ey,headingDeg:180};
  const goal=outbound?{x:ex,y:ey,headingDeg:0}:{x:ax,y:ay,headingDeg:180};
  const segments:PathSegment[]=[
    {kind:"straight",length:outbound?lead:lead+ex-bx},
    {kind:"arc",side:"left",radius,deg:angle},
    {kind:"arc",side:"right",radius,deg:angle},
    {kind:"straight",length:outbound?lead+ex-bx:lead},
  ];
  return {start,goal,segments,lead,hingeMm:[bx,by],radius};
}
