// The early departure on its own. The Klitsa may not leave Malahat before the far ramp has gone green.
// Nobody touches the controls. The far terminal runs beside her on her own deck, exactly as MALAHAT-05 asks.
import assert from "node:assert/strict";
import {stage} from "./klitsa-trip";
const Far=require("../malahat/adapter/far-end.js");
const s=stage(...(process.argv.includes("--landing")?[true]:[])),{berth}=s;
s.quay();assert.ok(s.board(),"aboard and away");
assert.ok(s.wait(2400,()=>berth.shift===171),"reached Malahat");
const far=berth.landing?berth.far:new Far();let green=0,left=0,tick=0;
for(;tick<4000&&!left;tick++){
 s.step();
 const r=berth.landing?{green:far.gear.released}:far.tick(berth.run.B,berth.current.F,berth.current.tyres,0);
 if(r.green&&!green)green=tick+1;
 if(berth.shift<171)left=tick+1;
}
console.log({landedAtMatchTick:s.game.match.tick-tick,green:green||"never",left:left||"still here after "+tick,by:left?berth.trip:undefined});
assert.ok(green>0&&(!left||left>green),"she left "+left+" ticks after landing, before the far ramp was green");
