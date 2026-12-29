import {parts} from "./core-parts";
import type {Box} from "./machine";

// Batch plant wash apron. All upright detail hugs the commissioned supports.
// Paint and drainage sit below the drive threshold and add no hidden kerbs.
export function batchApron(b:Box){
 const ink=0x20323b,galv=0xa4b4b4,amber=0xffb931,white=0xf9efd5,teal=0x15797c;
 for(let i=0;i<4;i++)for(let j=0;j<4;j++)
  b(219.05+i*3.7,-140.7+j*3.8,.009,3.684,3.785,.018,[0x888b85,0x939691,0x8c8f8b][(i+2*j)%3]);
 for(const s of [-1,1]){
  b(224.6,-135+2.14*s,.022,14.5,.105,.008,white);
  for(const x of [219,227,230]){
   b(x,-135+1.9*s,.023,.14,.55,.01,white);
   b(x+.25,-135+1.68*s,.023,.5,.11,.01,white);
  }
  b(222.9,-135+3.58*s,.024,3.42,1.36,.01,ink);
  for(let i=0;i<9;i++)b(221.49+i*.35,-135+3.58*s,.031,.16,1.32,.007,amber,-.25);
  b(222.9,-135+3.6*s,4.2,2.53,.29,.24,teal);
  for(const z of [4.1,4.32])b(222.9,-135+3.6*s,z,2.58,.33,.04,galv);
  {
   const x=s===1?224:221.8;
   b(x,-135,4.26,.29,7.45,.15,ink);
   for(const z of [4.19,4.34])b(x,-135,z,.36,7.45,.034,galv);
  }
 }
 for(const [x,y] of parts.legs){
  b(x,y,.24,.54,.54,.48,0x626d71);
  b(x,y,.5,.49,.49,.06,galv);
  for(let i=0;i<6;i++)b(x,y,.62+.18*i,.37,.37,.18,i%2?ink:amber);
  b(x,y,2.85,.36,.36,2.51,teal);
  for(const s of [-1,1])b(x+s*.166,y,2.85,.045,.398,2.52,galv);
  for(const z of [1.7,3.81,4.05])b(x,y,z,.427,.427,.1,ink);
  for(const s of [-1,1])for(const z of [3.91,4.16])b(x+s*.116,y+Math.sign(y+135)*.2,z,.055,.07,.055,white);
 }
 b(221.8,-138.6,4.36,.28,.28,.09,ink,0,0,"cylinder");
 // Flush trench across the runoff end of the bay.
 b(229.4,-135,.024,.46,5.3,.016,ink);
 for(let j=0;j<51;j++)b(229.4,-137.5+j*.1,.034,.41,.044,.008,galv);
 for(const s of [-1,1]){
  b(222.9,-135+s*1.13,4.3,2.49,.13,.17,teal);
  b(222.9,-135+s*1.13,4.395,2.54,.15,.035,amber);
 }
}
