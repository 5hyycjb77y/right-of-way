import {existsSync,readFileSync,readdirSync,statSync} from "node:fs";
import assert from "node:assert/strict";
import script from "../voice-lines.json";
import {clipId,titles,type Clip} from "../voice/clips";
import type {VoiceLine} from "../voice/director";

const root="voice-clips";
export const fixture=process.env.ROW_VOICE_FIXTURE==="1"||!existsSync(root);
function values(text:string):(string|null)[] {
  const slots=[...new Set([...text.matchAll(/\{(\w+)\}/g)].map(m=>m[1]))].sort().join(",");
  const crews=script.segments.crew.map(c=>c.toLowerCase());
  const gates=script.segments.gate.map(g=>"gate"+g);
  switch(slots){
    case "":return [null];
    case "crew":case "victim":return crews;
    case "by,victim":return crews.flatMap(a=>crews.filter(b=>b!==a).map(b=>a+"-"+b));
    case "gate":return gates;
    case "crew,gate":return crews.flatMap(a=>gates.map(g=>a+"."+g));
    case "title":return titles.map((_,i)=>"title"+String(i+1).padStart(2,"0"));
    default:throw Error("Unknown recording slots: "+slots);
  }
}
export function assets() {
  const expected=new Map<string,Clip>();
  for(const l of script.lines as VoiceLine[]) {
    if(l.explicit)assert(l.clean,l.id);
    for(const variant of ["original","clean"] as const){
      const copy=variant==="clean"?l.clean:l;
      if(!copy)continue;
      for(const value of values(copy.text)){
        const id=clipId(l.id,variant,value);
        assert(!expected.has(id),id);
        expected.set(id,{id,line:l.id,voice:l.voice,variant,value,durationS:6,ticks:360,
          ogg:"radio-silence.ogg",m4a:"radio-silence.m4a"});
      }
    }
  }
  const manifest:{hz:number;clips:Clip[]}=fixture?{hz:60,clips:[...expected.values()]}:
    JSON.parse(readFileSync(root+"/voice.json","utf8"));
  assert.equal(manifest.hz,60);
  const dir=fixture?"checks/fixtures":root;
  const files=new Set<string>();
  for(const c of manifest.clips){
    const match=expected.get(c.id);
    assert(match,"Orphan or duplicate clip "+c.id);
    for(const k of ["line","voice","variant","value"] as const)assert.equal(c[k],match[k],c.id+" "+k);
    assert(Number.isFinite(c.durationS)&&c.durationS>0&&Number.isSafeInteger(c.ticks)&&c.ticks>0,c.id);
    for(const codec of ["ogg","m4a"] as const){
      const file=c[codec];
      assert.equal(file,(fixture?"radio-silence":c.id)+"."+codec);
      if(!files.has(file))assert(statSync(dir+"/"+file).size>0,file);
      files.add(file);
    }
    expected.delete(c.id);
  }
  assert.equal(expected.size,0,"Missing clips "+[...expected.keys()].join(", "));
  if(!fixture)for(const file of readdirSync(root))if(/\.(ogg|m4a)$/i.test(file))assert(files.has(file),"Orphan file "+file);
  return {dir,manifest};
}
if(/voice-assets\.cjs$/.test(process.argv[1]??"")){
  console.log("Voice assets PASS",fixture?"silent fixture":"recordings",script.lines.length,"lines",assets().manifest.clips.length,"clips");
}
