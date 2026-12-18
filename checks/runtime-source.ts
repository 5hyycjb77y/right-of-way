// This producer is minified for the browser, then run unchanged inside Node.
import {newMatch} from "../spine/match";
import {saveRecord} from "../spine/record";
import {encode} from "../spine/history";
export async function capture(){
 const g=await newMatch(5308);
 try{
  g.warmup();
  for(let i=0;i<600;i++) await g.step();
  return JSON.stringify(saveRecord(g.m),encode);
 }finally{g.close()}
}
