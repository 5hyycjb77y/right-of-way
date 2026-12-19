/** Source-provenance and geometry drift gate. No reference is fetched or changed by this check. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import type * as Ts from "../../../moves-answer/node_modules/typescript";

const ts:typeof Ts = createRequire(resolve("checks/truth.ts"))("../../../moves-answer/node_modules/typescript");
const mode=process.argv[2]??"check";
assert(["check","--print-fixture","--report"].includes(mode),"truth: expected --print-fixture or --report");
type Kind="true"|"tuning"|"unlabelled";
type Row={id:string; at:string; kind:Kind; basis:string|null; value:unknown; source?:unknown; note?:string};
type Pin=Omit<Row,"at"|"kind">;
const rows:Row[]=[], facts:Pin[]=[], geometry:Pin[]=[];
const files=new Map<string,Ts.SourceFile>();
const read=(f:string)=>readFileSync(f,"utf8");
function parsed(f:string){
 const old=files.get(f);if(old)return old;
 const src=f.endsWith(".json")?ts.parseJsonText(f,read(f)):ts.createSourceFile(f,read(f),ts.ScriptTarget.ESNext,true);
 files.set(f,src); return src;
}
function at(f:string,n:Ts.Node){return f+":"+(parsed(f).getLineAndCharacterOfPosition(n.getStart(parsed(f))).line+1);}
function seek(f:string,p:(n:Ts.Node)=>boolean){
 let found:Ts.Node|undefined;
 function visit(n:Ts.Node){if(!found){if(p(n))found=n;else n.forEachChild(visit);}}
 visit(parsed(f));if(!found)throw Error("truth: missing inventory anchor in "+f);return found;
}
function unwrap(n:Ts.Node){
 while(ts.isAsExpression(n)||ts.isSatisfiesExpression(n)||ts.isParenthesizedExpression(n))n=n.expression;
 return n;
}
function decl(f:string,k:string){return unwrap((seek(f,n=>ts.isVariableDeclaration(n)&&n.name.getText(parsed(f))===k) as Ts.VariableDeclaration).initializer!);}
function fun(f:string,k:string){return seek(f,n=>ts.isFunctionDeclaration(n)&&n.name?.text===k);}
function props(f:string,n:Ts.Node){
 n=unwrap(n);assert(ts.isObjectLiteralExpression(n),"truth: expected a record at "+at(f,n));
 return n.properties.filter(ts.isPropertyAssignment);
}
function key(n:Ts.PropertyName,f:string){return ts.isIdentifier(n)||ts.isStringLiteral(n)?n.text:n.getText(parsed(f));}
function property(f:string,n:Ts.Node,k:string){
 const p=props(f,n).find(p=>key(p.name,f)===k);
 if(!p)throw Error("truth: missing field "+k+" at "+at(f,n));
 return unwrap(p.initializer);
}
function elements(f:string,n:Ts.Node){
 n=unwrap(n);assert(ts.isArrayLiteralExpression(n),"truth: expected an array at "+at(f,n));return n.elements;
}
function jsonRoot(f:string){return (parsed(f).statements[0] as Ts.ExpressionStatement).expression;}
function canonical(n:Ts.Node,f:string){
 // Ordered source tokens, not raw file hashes or evaluated Math-dependent doubles.
 const scanner=ts.createScanner(ts.ScriptTarget.ESNext,true,ts.LanguageVariant.Standard,n.getText(parsed(f)));
 const parts:string[]=[];
 for(let t=scanner.scan();t!==ts.SyntaxKind.EndOfFileToken;t=scanner.scan()){
  parts.push(t===ts.SyntaxKind.NumericLiteral?String(Number(scanner.getTokenText().replaceAll("_",""))):scanner.getTokenText());
 }
 return parts.join(" ");
}
function literal(n:Ts.Node,f:string):unknown{
 n=unwrap(n);
 if(ts.isStringLiteral(n))return n.text;
 if(ts.isNumericLiteral(n))return Number(n.text);
 if(ts.isPrefixUnaryExpression(n)&&n.operator===ts.SyntaxKind.MinusToken&&ts.isNumericLiteral(n.operand))return -Number(n.operand.text);
 if(n.kind===ts.SyntaxKind.NullKeyword)return null;
 if(n.kind===ts.SyntaxKind.TrueKeyword)return true;
 if(n.kind===ts.SyntaxKind.FalseKeyword)return false;
 if(ts.isArrayLiteralExpression(n))return n.elements.map(x=>literal(x,f));
 return canonical(n,f);
}
function row(f:string,node:Ts.Node, id:string,kind:Kind,basis:string|null,value:unknown,source?:unknown,note?:string,guard=false){
 const pin:Pin={id,basis,value,...(source===undefined?{}:{source}),...(note?{note}:{})};
 rows.push({at:at(f,node),kind,...pin});
 if(kind==="true")facts.push(pin);
 else if(guard)geometry.push(pin);
}
function expr(f:string,n:Ts.Node,k:string,kind:Kind,basis:string|null,note?:string,guard=false){
 row(f,n,k,kind,basis,canonical(n,f),undefined,note,guard);
}
const ledgerFile="sources/true-stats.json";
type Ledger={type:string;field:string;value:unknown;unit:string;basis:string;source:unknown;note?:string};
const ledger:Ledger[]=JSON.parse(read(ledgerFile));
const ledgerNodes=elements(ledgerFile,jsonRoot(ledgerFile));
assert.equal(ledgerNodes.length,ledger.length);
const lookup=new Map<string,{ref:Ledger;at:string;id:string}>();
for(const [i,r] of ledger.entries()){
 const n=ledgerNodes[i], id=r.type+"."+r.field, isFact=r.basis==="sourced"||r.basis==="derived";
 assert(!lookup.has(id),"truth: duplicate source row "+id);
 assert(r.basis!=="not-published"||r.value===null,"truth: unknown filled without provenance "+id+" at "+at(ledgerFile,n));
 lookup.set(id,{ref:r,at:at(ledgerFile,n),id});
 row(ledgerFile,n,id,isFact?"true":"unlabelled",r.basis,{value:r.value,unit:r.unit},r.source,r.note);
}
// Related source rows provide provenance for machine/staging limits, not a code or site sign-off.
for(const f of ["sources/works-rules.json","sources/safety-zones.json"]){
 const values=JSON.parse(read(f)) as {topic:string;rule?:string;item?:string;jurisdiction:unknown;value:unknown;unit:string;basis:string;source?:unknown;note?:string}[];
 const loc=elements(f,jsonRoot(f));assert.equal(loc.length,values.length);
 const seen=new Map<string,number>();
 for(const [i,r] of values.entries()){
  const label=r.topic+"."+(r.rule??r.item),count=(seen.get(label)??0)+1;
  seen.set(label,count);
  row(f,loc[i],f+"."+label+(count>1?"#"+count:""),/^sourced|^derived$/i.test(r.basis)?"true":"unlabelled",r.basis,
    {value:r.value,unit:r.unit,jurisdiction:r.jurisdiction},r.source,r.note);
 }
}
const legacyFigures="machines/muse/spec.ts";
const legacyOccurrences=new Map<string,number>();
for(const n of elements(legacyFigures,decl(legacyFigures,"figures"))){
 const [owner,field,value,unit,basis]=literal(n,legacyFigures) as string[];
 const name="reference."+owner+"."+field,count=(legacyOccurrences.get(name)??0)+1;
 legacyOccurrences.set(name,count);
 row(legacyFigures,n,name+(count>1?"#"+count:""),basis==="sourced"||basis==="derived"?"true":basis.includes("game rule")?"tuning":"unlabelled",
     basis,{value,unit},undefined,"Repository tag retained; this row carries no linked reference.");
}
const spec="machines/spec.ts";
for(const r of ["ambulance","pumper","hazmat"]){
 const f="machines/art/"+r+".json", j=JSON.parse(read(f));
 for(const [group,fields] of Object.entries(j as Record<string,Record<string,unknown>>)){
  const obj=property(f,jsonRoot(f),group);
  for(const [field,value] of Object.entries(fields)){
   const basis=group==="dimensions"?(value as [number,string])[1]:"DERIVED model box";
   const kind=basis==="ASSUMED"?"unlabelled":"true";
   row(f,property(f,obj,field),r+"."+group+"."+field,kind,basis,value,undefined,
     group==="derivedPartBoxesMm"?"DERIVED group in repository; per-pivot assumptions are not separately tagged. Model bounds, not measured manufacturer clearances.":undefined,true);
  }
 }
}
for(const k of ["rangeNotes","responseHardware","tuning"]){
 for(const p of props(spec,decl(spec,k))){
  const [value,tag]=literal(p.initializer,spec) as [unknown,string];
  const basis=k==="tuning"?"suggested game rule":tag;
  row(spec,p,"emergency."+k+"."+key(p.name,spec),basis.includes("game rule")?"tuning":/^(sourced|derived|as built|platform)$/i.test(basis)?"true":"unlabelled",basis,
   k==="tuning"?literal(p.initializer,spec):value,undefined,undefined,k!=="tuning"&&value!==null);
 }
}
const refs:Record<string,Record<string,string>>={
 flatbed:{wheelbase:"yard_flatbed_medium_duty.wheelbase",track:"yard_flatbed_medium_duty.front_track",maxSteerDeg:"yard_flatbed_medium_duty.turning_radius_on_tyre"},
 tender:{wheelbase:"tender_airport_crash.wheelbase_stated"},
 broom:{maxSteerDeg:"runway_broom.turning_radius"},
 reach:{wheelbase:"reach_stacker.wheelbase",track:"reach_stacker.track_front_tread",maxSteerDeg:"reach_stacker.outer_turning_radius"},
 telehandler:{wheelbase:"telehandler_3_4t.wheelbase",maxSteerDeg:"telehandler_3_4t.external_turning_radius_over_tyres"}
};
function inventoryVehicle(f:string,prefix:string,n:Ts.Node,id:string,old=false){
 for(const a of props(f,n)){
  const k=key(a.name,f);if(["type","name","note","colour"].includes(k))continue;
  const v=a.initializer, tag=old?undefined:refs[id]?.[k], ref=tag?lookup.get(tag):undefined;
  const tuning=["maxSpeed","accel"].includes(k);
  if(ref){
   row(f,v,prefix+"."+id+"."+k,"true",k==="maxSteerDeg"?"derived bicycle-model input; not a published steering angle":"sourced model input",
     literal(v,f),{ledgerRow:ref.id,...(ref.ref.source?{record:ref.ref.source}:{})},k==="maxSteerDeg"?"Radius reference only; model tyre offset/wheelbase substitutions are not independently established by this row.":undefined);
   if(k!=="maxSteerDeg")assert.deepEqual(literal(v,f),ref.ref.value,"truth: live imported dimension does not match "+ref.id+" at "+at(f,v));
  }else expr(f,v,prefix+"."+id+"."+k,tuning?"tuning":"unlabelled",
      tuning?"nominal model/game default; not a sourced acceleration or speed":old?"legacy model contract":"model/geometry; no one-to-one source tag",
      tuning?"No real-world provenance inferred from proximity to sourced geometry.":undefined,!tuning);
 }
}
for(const f of [spec,"works/machines/r2-spec.ts"]){
 for(const p of props(f,decl(f,"MACHINE_SPECS")))inventoryVehicle(f,f===spec?"live":"legacy",p.initializer,key(p.name,f),f!==spec);
 for(const n of ["runningGear","gear","resolveParts","toVehicle"]){
  const x=fun(f,n);expr(f,x,(f===spec?"live":"legacy")+".geometry."+n,"unlabelled","geometry implementation guard",undefined,true);
 }
}
for(const n of ["box","cylinder"])expr(spec,decl(spec,n),"live.geometry."+n,"unlabelled","model geometry helper",undefined,true);
for(const n of ["spreader","reachHead","responseSpec"])expr(spec,fun(spec,n),"live.geometry."+n,"unlabelled","model/derived geometry seam",undefined,true);
const balance="balance.ts";
for(const n of ["steeringAngleForOuterTurnMm","minimumTurnRadiusMm"])expr(balance,fun(balance,n),"derived."+n,"true","bicycle-model derivation",undefined);
const chair="chair.ts";
const chairSources=decl(chair,"CHAIR_GEOMETRY_SOURCES");
for(const [name,id] of [["CHAIR_OCCUPIED_95TH_MM","occupied"],["CHAIR_CLEAR_FLOOR_MM","clearFloor"]] as const){
 const n=decl(chair,name);
 for(const p of props(chair,n)){
  const k=key(p.name,chair),ref=property(chair,chairSources,id);
  const info=Object.fromEntries(props(chair,ref).map(a=>[key(a.name,chair),literal(a.initializer,chair)]));
  row(chair,p,"chair."+id+"."+k,"true","sourced reference; not the live chair envelope",literal(p.initializer,chair),info);
 }
}
for(const n of ["CHAIR_SOURCE_MM","CHAIR_AVATAR_FOOTPRINT_MM","CHAIR_VISUAL","CHAIR_CLEAR_FLOOR_FOOTPRINT_MM"])expr(chair,decl(chair,n),"chair.geometry."+n,"unlabelled","authored or model-derived envelope; not OEM measurements",undefined,true);
const chJ="avatar/wheelchair.json";
for(const k of ["chair","occupant","steering"]){
 const n=property(chJ,jsonRoot(chJ),k);
 for(const p of props(chJ,n))row(chJ,p,"chair.avatar."+k+"."+key(p.name,chJ),"unlabelled","ROUGH authored geometry",literal(p.initializer,chJ),undefined,undefined,true);
}
for(const [f,vars] of [
 ["machines/yard/motion.ts",["joints","cuts","radii"]],
 ["physics/surface.ts",["SURF_PROFILES","fallback","RAIL_CAP"]],
 ["items/rules.ts",["rules"]],
 ["works-xl/foot-pilot.ts",["KIOSK_SERVICE","KIOSK_GRACE"]],
 ["works-xl/chair-cab.ts",["MPS","minimum","notice","cabDefinition"]]
] as const)for(const n of vars){
 const v=decl(f,n);expr(f,v,f+"."+n,f==="machines/yard/motion.ts"||n==="cabDefinition"?"unlabelled":"tuning",
   f==="machines/yard/motion.ts"?"explicitly art-only; do not read back as a steering or machine figure":n==="cabDefinition"?"synthetic cab fixture, not a sourced machine":"game rule / derived policy");
}
for(const n of ["G","BENCH_SPEED","BRAKING_DISTANCE","BRAKING_LIMIT"]){const f="physics/surface.ts";expr(f,decl(f,n),"surface."+n,"true",n==="G"?"conventional gravity constant":"ISO 3450:2011 Table 3 example or model derivation","Not a per-vehicle test result.");}
for(const n of ["SURFACES"]){const f="physics/surface.ts";expr(f,decl(f,n),"surface."+n,"unlabelled","mixed estimates/judgment; not independently sourced by cell");}
inventoryVehicle("garage.ts","live",decl("garage.ts","walker"),"walker",true);
inventoryVehicle(chair,"live",decl(chair,"chair"),"chair",true);
inventoryVehicle("works/mech/toys/pour.ts","toy",decl("works/mech/toys/pour.ts","MIXER"),"mixer",true);
for(const [f,keys] of [
 ["works/mech/toys/chute.ts",["ELEVEN_YARDS_CHUTE"]],
 ["works/mech/toys/rail.ts",["SIZES","GAP","DECK_MM","BELLY_MM","END_MARGIN_MM","RELEASE_MARGIN_MM"]],
 ["avatar/wheelchair.ts",["SPIN_RADIUS_MM","DOOR_DEFAULTS"]],
 ["mech/excavator.ts",["DIG_ENVELOPE","LINE_ENVELOPE","BITE_WIDTH_MM"]],
 ["works/mech/excavator.ts",["DIG_ENVELOPE","LINE_ENVELOPE","BITE_WIDTH_MM"]],
] as const)for(const k of keys)expr(f,decl(f,k),"model."+f+"."+k,"unlabelled","authored fixture or model geometry, not a linked OEM figure",undefined,true);
// WEB-1 moved CHAIR_LAYERS into avatar/chair-layers.ts (wheelchair.ts re-exports it) to keep the menu
// shell light. Same numbers, so the reviewed fixture id stays the same.
expr("avatar/chair-layers.ts",decl("avatar/chair-layers.ts","CHAIR_LAYERS"),"model.avatar/wheelchair.ts.CHAIR_LAYERS","unlabelled","authored fixture or model geometry, not a linked OEM figure",undefined,true);
for(const [f,keys] of [
 ["works/mech/toys/pour.ts",["POUR_RULES"]],
 ["avatar/walk.ts",["GAME_DEFAULTS","CROUCH_RATIO","RADIUS_ALLOWANCE_M","HIP_ABOVE_SEAT_M","CHAIR_SPEED_SHARE","RANKED_STANDARD","RANKED_SEATED_STANDARD"]],
 ["avatar/spec.ts",["RANGES"]],
] as const)for(const k of keys)expr(f,decl(f,k),"policy."+f+"."+k,"tuning","game rule or mixed presentation range; read inline basis before interpreting");
const stepRef=lookup.get("manual_wheelchair_and_user.ada_threshold_max")!;
row("avatar/walk.ts",decl("avatar/walk.ts","CHAIR_STEP_UP_M"),"avatar.CHAIR_STEP_UP_M","true","derived from tagged reference limit (mm to m)",
  literal(decl("avatar/walk.ts","CHAIR_STEP_UP_M"),"avatar/walk.ts"),stepRef.ref.source,"Reference applied as a game threshold, not compliance.");
assert.equal(Number(literal(decl("avatar/walk.ts","CHAIR_STEP_UP_M"),"avatar/walk.ts"))*1000,stepRef.ref.value,"truth: avatar threshold does not match provenance");
const rfile="royale/rules.ts", rNode=decl(rfile,"R");
for(const p of props(rfile,rNode)){
 const k=key(p.name,rfile);
 expr(rfile,p.initializer,"royale."+k,"tuning","game rule",k==="widths"?"Coarse route width assumption, not the certified hull or a mirror-width measurement.":undefined);
}
const xlFile="works-xl/track.ts";
for(const k of ["limit","target","k","dv","edge","key","gas","old","hit"]){
 const n=decl(xlFile,k);
 expr(xlFile,n,"xl.track."+k,"tuning",k==="edge"?"authored arcade lateral margin; not a vehicle envelope":"mode-local game rule");
}
for(const [f,keys] of [
 ["works-xl/works-xl.json",["itemRules","reloadPads","siteOnlyGovernorLaneIds","supportPolicy"]],
 ["works-xl/courses.json",["courses","forks","royale"]]
] as const)for(const k of keys){
 const n=property(f,jsonRoot(f),k);expr(f,n,"xl."+f+"."+k,"tuning","authored mode/track assumptions; not a vehicle figure");
}
const rawTune=decl(balance,"RIG_BALANCE"),sprint=decl("prix/race.ts","sprint");
for(const [f,kind,obj] of [[balance,"garage",rawTune],["prix/race.ts","gp",sprint]] as const){
 for(const p of props(f,obj)){
  const rig=key(p.name,f);
  if(f===balance)for(const x of props(f,p.initializer))expr(f,x.initializer,kind+"."+rig+"."+key(x.name,f),"tuning","game rule");
  else expr(f,p.initializer,kind+"."+rig+".maxSpeed","tuning","game rule; before per-lane/pace factors");
 }
}
const bands:{at:string;mode:string;rig:string;speedKmh:number;denominatorAt:string;denominator:string;trueKmh:number;ratio:number;outside15:boolean}[]=[];
const speedRefs:Record<string,string[]>={
 flatbed:["yard_flatbed_medium_duty.geared_speed"],tender:["tender_airport_crash.top_speed"],
 broom:["runway_broom.driving_speed_max"],reach:["reach_stacker.travel_speed_unladen","reach_stacker.travel_speed_laden"],
 telehandler:["telehandler_3_4t.travel_speed_max"]
};
const rSpeeds=elements(rfile,property(rfile,rNode,"speeds")), rRoles=elements(rfile,property(rfile,rNode,"roles"));
const classicDrive=Number(literal(property(rfile,rNode,"drive"),rfile)),classicPace=elements(rfile,property(rfile,rNode,"pace")).map(x=>Number(literal(x,rfile)));
const skillNames=elements(rfile,property(rfile,rNode,"skills")).map(x=>String(literal(x,rfile)));
assert(classicPace.every(x=>Number.isFinite(x)&&x>0)&&Number.isFinite(classicDrive)&&classicDrive>0&&classicPace.length===skillNames.length);
const widthReview:{rig:string;at:string;policyWidthMm:number;referenceAt:string;reference:string;referenceWidthMm:number;ratio:number;outside15:boolean}[]=[];
const widthRefs:Record<string,string>={flatbed:"yard_flatbed_medium_duty.width_max_homologated_body",tender:"tender_airport_crash.width",broom:"runway_broom.sweeping_width_summer",reach:"reach_stacker.spreader_width_20ft",telehandler:"telehandler_3_4t.width",mixer:"transit_mixer_8_10m3.width_complete_8m3"};
const widths=elements(rfile,property(rfile,rNode,"widths"));
for(const [rig,label] of Object.entries(widthRefs)){
 const ix=rRoles.findIndex(n=>String(literal(n,rfile)).toLowerCase()===rig),x=lookup.get(label);
 assert(ix>=0&&x?.ref.unit==="mm"&&typeof x.ref.value==="number"&&x.ref.value>0);
 const policyWidthMm=Number(literal(widths[ix],rfile))*1000,ratio=policyWidthMm/x.ref.value;
 widthReview.push({rig,at:at(rfile,widths[ix]),policyWidthMm,referenceAt:x.at,reference:label,referenceWidthMm:x.ref.value,
   ratio:+ratio.toFixed(6),outside15:ratio<.85||ratio>1.15});
}
for(const [rig,rr] of Object.entries(speedRefs)){
 const g=property(balance,property(balance,rawTune,rig),"maxSpeed"), ss=property("prix/race.ts",sprint,rig);
 const ix=rRoles.findIndex(n=>String(literal(n,rfile)).toLowerCase()===rig);
 assert(ix>=0,"truth: unknown Royale role "+rig);
 const historical="works/machines/r2-spec.ts";
 const defaults=[[spec,"MachineSpec nominal (not garage)",property(spec,property(spec,decl(spec,"MACHINE_SPECS"),rig),"maxSpeed"),.0036],
  [historical,"Legacy MachineSpec nominal",property(historical,property(historical,decl(historical,"MACHINE_SPECS"),rig),"maxSpeed"),.0036]] as const;
 const paceModes=classicPace.map((value,i)=>[rfile,"Royale "+skillNames[i]+" planned cruise",rSpeeds[ix],3.6*classicDrive*value] as const);
 for(const [f,m,n,factor] of [[balance,"garage",g,.0036],["prix/race.ts","GP unmodified cap",ss,.0036],[rfile,"Royale base pace",rSpeeds[ix],3.6],...defaults,...paceModes] as const){
  const kmh=Number(literal(n,f))*factor;assert(Number.isFinite(kmh)&&kmh>0,"truth: unrecognized simple speed value at "+at(f,n));
  for(const label of rr){const x=lookup.get(label);assert(x?.ref.unit==="km/h"&&typeof x.ref.value==="number"&&x.ref.value>0,"truth: invalid source comparison "+label);
   const ratio=kmh/x.ref.value;bands.push({at:at(f,n),mode:m,rig,speedKmh:+kmh.toFixed(6),denominatorAt:x.at,denominator:label,
    trueKmh:x.ref.value,ratio:+ratio.toFixed(6),outside15:ratio<.85||ratio>1.15});}
 }
}

const byId=(a:Pin,b:Pin)=>a.id<b.id?-1:a.id>b.id?1:0;
const truth={schema:"row/truth-lint/1",facts:facts.sort(byId),geometryContract:geometry.sort(byId)};
const string=(v:unknown)=>JSON.stringify(v);
if(mode==="--print-fixture"){console.log(JSON.stringify(truth,null,2));process.exit(0);}
const expected=JSON.parse(read("checks/fixtures/true-stats.json")) as typeof truth;
assert.equal(expected.schema,truth.schema);
let fails=0;
for(const section of ["facts","geometryContract"] as const){
 const current=new Map(truth[section].map(r=>[r.id,r])); const archived=new Map(expected[section].map(r=>[r.id,r]));
 assert.equal(current.size,truth[section].length,"truth: duplicate new keys in "+section);
 assert.equal(archived.size,expected[section].length,"truth: duplicate pinned keys in "+section);
 for(const id of [...new Set([...current.keys(),...archived.keys()])].sort()){
  const a=current.get(id),b=archived.get(id);
  if(string(a)!==string(b)){
   const where=rows.find(r=>r.id===id)?.at??"checks/fixtures/true-stats.json (removed in checkout)";
   console.error("TRUTH DRIFT "+section+" "+id+" at "+where);
   if(a&&b&&string(a.value)!==string(b.value)&&string(a.value).length<110&&string(b.value).length<110)console.error("  pinned "+string(b.value)+" -> live "+string(a.value));
   fails++;
  }
 }
}
const labels=[
 {file:"ui.ts",query:'$("tune").textContent=tuning',status:"labelled",surface:"Emergency garage speed and acceleration (game rules)"},
 {file:"ui.ts",query:'$("tune").textContent=(d.maxSpeed',status:"labelled",surface:"Core garage speed, acceleration, beam (game rule); GP and XL may use different caps"},
 {file:"prix/screen.ts",query:"data-item-guide",status:"unlabelled",surface:"Item timing, reload ranks, order/gap and penalty exposition share one general guide without a local game-rule marker"},
 {file:"works-xl/screen.ts",query:"Site 20 km/h",status:"unlabelled",surface:"Site/Road/Gallery speed governors shown without game-rule label"},
 {file:"works-xl/screen.ts",query:"Every pad adds one charge",status:"unlabelled",surface:"Pad reload and max charge shown without game-rule label"},
 {file:"works-xl/screen.ts",query:"Chair stays Chair (game rule)",status:"labelled",surface:"Optional chair role lock"},
 {file:"royale/screen.ts",query:"All route estimates and knockouts are game rules.",status:"labelled",surface:"Classical Royale estimates/knockouts"},
 {file:"royale/cockpit.ts",query:"In the final, choose Boundary",status:"mixed",surface:"Same page labels scoring rules, but the preceding depot/kiosk timing is not individually tagged"},
 {file:"net/lobby.ts",query:"Missing inputs idle for three ticks.",status:"unlabelled",surface:"Room idle time and fallback bots are stated but lack a local game-rule label"},
 {file:"prix/screen.ts",query:"Rotating priority",status:"unlabelled",surface:"Priority and entry-spacing explanation not tagged; garage-labeled tuning does not show GP-specific cap"}
].map(({file,query,...x})=>{const s=read(file),i=s.indexOf(query);return {at:file+":"+(i<0?"missing":s.slice(0,i).split("\n").length),...x};});
if(mode==="--report"){
 const caveats=[
  {at:lookup.get("telehandler_3_4t.lift_height")!.at, note:"Ledger says 13.4 mm; neighbouring class range is metres. Retained verbatim; needs source-unit review; not used for a band ratio."},
  {at:lookup.get("yard_flatbed_medium_duty.cab_height")!.at, note:"Ledger cab 2,490 mm and overall 2,475 mm use differently described reference dimensions; don't treat as a single proven truck envelope."},
  {at:at(rfile,property(rfile,rNode,"widths")), note:"Width entries affect spacing (royale/match.ts and royale/driven.ts) but are game proxies; paired width table is diagnostic, no clearance verdict."},
  {at:at(balance,rawTune),note:"No like-for-like sourced per-rig acceleration/braking in the selected ledger. Yard-policy speed, XL class/site cap, emergency drive, laser, mast speed, timings and capacity are not ratios to real OEM maxima."}
 ];
 const missing=rows.filter(r=>(r.kind==="true"&&!r.source)||r.kind==="unlabelled").map(({id,at,kind,basis,note})=>({id,at,kind,basis,note}));
 console.log(JSON.stringify({inventory:rows,bandReview:bands,royaleWidthContext:widthReview,missingPerFieldSource:missing,labels,caveats,failures:fails},null,2));
}
else {
 for(const b of bands.filter(x=>x.outside15))console.log("REPORT ONLY outside ±15%: "+b.mode+" "+b.rig+" "+b.speedKmh+" / "+b.trueKmh+" km/h = "+b.ratio+" at "+b.at+" vs "+b.denominatorAt);
 console.log("truth "+(fails?"FAIL":"PASS")+": "+facts.length+" provenance pins, "+geometry.length+" separate geometry contracts; "+bands.length+" comparable nominal speed ratios, "+bands.filter(x=>x.outside15).length+" outside ±15% (report only).");
}
process.exitCode=fails?1:0;
