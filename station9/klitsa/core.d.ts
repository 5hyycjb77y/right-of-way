// What the game's TypeScript uses of First Crossing 02's core. It exports its replay, evidence and small maths too; they are not declared here.
// Millimetres, radians and 60 Hz ticks. s runs seaward, l left (east), z up.
declare namespace FC{
 type P2=[number,number];
 type P3=[number,number,number];
 /** The far ramp is "span". Core never makes a span or an apron itself, but measures on them once Malahat has added its own. */
 type Owner="quay"|"ramp"|"deck"|"span"|"apron";
 type Phase="up"|"lowering"|"seated"|"hanging";
 type Tyre="FL"|"FR"|"RL"|"RR";
 interface Frame{o:P3;X:P3;Y:P3;Z:P3}
 interface Pose{s:number;l:number;h:number}
 interface Settings{
  berth:boolean;start:"arrival"|"seated";sea:"still"|"swell";trim:number;
  dip:{mm:number;tick:number;half?:number}|null;drift:{mm:number;tick:number;over?:number}|null;
  landing:boolean;ramp:"auto"|"high";length:number;plate:number;response:"play"|"study";
 }
 /** Something to stand on: an outline in s and l, and its plane z = P[0] + P[1] s + P[2] l. */
 interface Face{id:string;owner:Owner;poly:P2[];P:P3}
 /** Centre, axes, half sizes and reach. Walls and gate leaves carry the frame they were built in as well. */
 interface Box{id:string;owner:Owner;kind:"side"|"overhead"|"ramp";c:P3;A:[P3,P3,P3];h:P3;r:number;frame?:Frame;length?:number;inward?:1|-1;w?:number}
 /** Everything the truck can stand on or hit, for one tick. D is the deck's frame, P the ramp's. */
 interface Berth{
  set:Settings;tick:number;D:Frame;P:Frame;outline:P2[];faces:Face[];obstacles:Box[];
  angle:number;phase:Phase;gq:number;gd:number;trim:number;frames:Record<"quay"|"ramp"|"deck",Frame>&Partial<Record<"span"|"apron",Frame>>;
 }
 interface Fit{z:number;along:number;cross:number;residual:number;off:number[]}
 /** owner is null with nothing under the tyre. */
 interface Contact{id:Tyre;f:number;l:number;s:number;y:number;z:number;t:number;face:string|null;owner:Owner|null;under:string|null;off?:number}
 /** A gap below zero is overlap. */
 interface Pair{part:string;site:string;owner:Owner;kind:"under"|Box["kind"];gap:number;at:P3;truck:P3;zone:"nose"|"tail"|"belly"}
 interface Measure{p:Pose;tyres:Contact[];fit:Fit;solved:boolean;F:Frame;pairs:Pair[];bearing:number}
 interface Anchor{id:Tyre;owner:Owner;k:P3;f:number;l:number;slip?:number}
 class Run{
  constructor(settings?:Partial<Settings>);
  set:Settings;tick:number;trim:number;angle:number;phase:Phase;
  /** Quay and deck gates: 0 shut, 1 folded aside. */
  gq:number;gd:number;asideAt?:number;gateBlocked:boolean;
  settled:number;released:boolean;toe:{over:number[];toeS:number;lift:number[]}|null;
  /** Notes that are only ever made once. */
  seen:Set<string>;
  B:Berth;
  /** A host that has no truck near the berth leaves this null. */
  m:Measure|null;
  world():Berth;
  /** One tick of gates, ramp and release. */
  mech():void;
  note<T extends object>(id:string,data?:T):{tick:number;id:string}&T;
 }
 const RAD:number;
 type Span=[number,number];
 /** Every declared size. Millimetres, degrees where the name says so, ticks in time. */
 const GEO:{
  id:string;rev:number;units:"mm";hz:60;origin:{E:number;N:number;U:number;note:string};water:number;start:Pose;quay:{back:number;half:number};
  truck:{id:string;wheelbase:number;wheelRadius:number;tyres:[Tyre,forward:number,left:number][];boxes:Record<"undercarriage"|"deck"|"cab"|"bulkhead"|"crate",[Span,Span,Span]>};
  opening:{half:number;gateS:number;leaf:number};
  ramp:{length:number;lane:number;half:number;kerb:{w:number;h:number};rail:{w:number;h:number;r:number;x:number;low:number;full:number};toe:{zone:number;plate:number;bevel:number;nose:number};girder:number;raisedDeg:number;catchDrop:number};
  landing:{nominal:number;min:number;max:number};
  ferry:{loa:number;half:number;depth:number;draft:number;endZ:number;pivot:P3;end:P2[];lane:number;casing:Span;gateX:number;gateHalf:number;leaf:number;bridge:P3};
  time:Record<"docked"|"deckGate"|"quayGate"|"fold"|"lower"|"settle",number>;
  swell:Record<"heave"|"pitch"|"roll"|"surge"|"sway"|"yaw",[amplitude:number,seconds:number,phase:number]>;
  trim:{rate:number;max:number};
 };
 function ease(k:number):number;
 /** ASCII text only. */
 function sha256(text:string):string;
 /** From a frame's own millimetres to the berth's, and back. */
 function at(F:Frame,x:number,y:number,z:number):P3;
 function into(F:Frame,p:P3):P3;
 function deckFrame(set:Settings,tick:number,trim:number):Frame;
 function deckOutline(set:Settings):P2[];
 function berth(set:Settings,tick:number,trim:number,angle:number,phase:Phase,gq:number,gd:number):Berth;
 function measure(B:Berth,p:Pose,last:Fit|null,sides?:boolean):Measure;
 function anchors(B:Berth,m:Measure):Anchor[];
 /** Rubber along a ramp's toe, for shoes and chair wheels only. Frames in, floors out. */
 interface Finger{edge:P3[];tip:P3[];lies:boolean;poly:P2[];P:P3}
 const FINGER:{n:number;reach:number;tip:number;droop:number};
 function fingers(P:Frame,D:Frame,length?:number):Finger[];
 function carry(B:Berth,an:Anchor[]):{p:Pose;slip:number;who:Tyre|null};
}
export = FC;
