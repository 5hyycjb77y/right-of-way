import {sweep} from "./index.js";
export function inspect(offset,missing=false){
 if(!Number.isInteger(offset)||offset>0||offset< -40||typeof missing!=="boolean")throw Error("Invalid rail");
 const v=sweep({offset,missing});
 return {offset,missing,state:v.answer?.state??"not-proven",start:v.start,end:v.end,witness:v.witness,penetration:v.penetration};
}
