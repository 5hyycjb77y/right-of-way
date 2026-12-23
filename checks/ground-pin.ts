// The ground under the recorded drives, against the heights written down when they were recorded. ground-truth compares what is drawn with what a tyre meets,
// and both come from the same function, so it cannot see the two of them move together. This can.
// rc.sh <you> ground-pin          --write writes the heights down again, after a change that was meant.
import assert from "node:assert/strict";
import {existsSync,readFileSync,writeFileSync} from "node:fs";
import {surfaceAt,site} from "../station9/site";
site(true,false,undefined,true,true);
const file="checks/trip/ground-pin.json",at:[string,number,number][]=[];
// Two metres apart along the roads and the street, and a wide grid over the hill, the quay and the lot.
for(const [name,w,e,s,n,d] of [["station and north road",60,150,-90,60,6],["coast road",140,505,-430,-85,6],["quay and junction",440,534,-548,-430,3],["hill and lot",70,465,-640,-470,5],["street",400,494,-878,-778,3]] as [string,number,number,number,number,number][])
 for(let x=w;x<=e;x+=d)for(let y=s;y<=n;y+=d)at.push([name,x,y]);
const now=at.map(([,x,y])=>{const z=surfaceAt(x,y);return z===null?null:Math.round(z*1e4)/10});
if(process.argv.includes("--write")){writeFileSync(file,JSON.stringify(now));console.log("written",now.length)}
assert.ok(existsSync(file),"No heights written down yet. Run it once with --write.");
const was=JSON.parse(readFileSync(file,"utf8")) as (number|null)[];assert.equal(was.length,now.length,"The list of places changed");
const off=now.flatMap((z,i)=>z===null!==(was[i]===null)||z!==null&&Math.abs(z-was[i]!)>1?[i]:[]),by=new Map<string,{n:number;mm:number;at:string}>();
for(const i of off){const [k,x,y]=at[i],d=(now[i]??NaN)-(was[i]??NaN),b=by.get(k)??{n:0,mm:0,at:""};b.n++;if(!(Math.abs(d)<=Math.abs(b.mm))){b.mm=+d.toFixed(1);b.at="E "+x+" N "+y}by.set(k,b)}
for(const [k,b] of by)console.log("RED",k,b.n,"places moved, most",b.mm,"mm at",b.at);
assert.equal(off.length,0,off.length+" places are not at the height they were recorded at");
console.log("Ground as recorded at",now.length,"places,",now.filter(z=>z!==null).length,"of them drivable.");
