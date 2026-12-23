// Rear-axle guide in local east/north metres. Only the middle S bends
// reproduce CIVIL's common north line. The west approach is game layout.
export const guide:{x:number,y:number,h:number}[]=[];
function run(length:number,point:(s:number)=>number[]){
 const count=Math.ceil(length/.25);
 for(let i=0;i<count;i++){
  const [x,y,h]=point(i/count);guide.push({x,y,h});
 }
}
run(36,s=>[2-36*s,0,Math.PI]);
run(27,s=>[-34-8.5*Math.sin(Math.PI*s),8.5*(1-Math.cos(Math.PI*s)),Math.PI*(1-s)]);
run(22,s=>[-34+20*s,17-5.5*s*s*(3-2*s),Math.atan(-33*s*(1-s)/20)]);
const angle=Math.acos(.8);
function bend(x:number,y:number,h:number,k:number){
 run(10*angle,s=>[x+10*k*(Math.sin(h+k*s*angle)-Math.sin(h)),y+10*k*(Math.cos(h)-Math.cos(h+k*s*angle)),h+k*s*angle]);
}
bend(-14,11.5,0,1);bend(-8,13.5,angle,-1);
run(3.5,s=>[-2+s*3.5,15.5,0]);
bend(1.5,15.5,0,-1);bend(7.5,13.5,-angle,1);
run(7,s=>[13.5+s*7,11.5,0]);
export function nearest(p:{x:number,y:number}){
 let index=0,d=Infinity;
 guide.forEach(({x,y},i)=>{const r=(p.x-x)**2+(p.y-y)**2;if(r<d){index=i;d=r}});
 return {index,d:Math.sqrt(d)};
}
export function bypass(p:{x:number,y:number}){
 const {index,d}=nearest(p);
 if(d>5||index>guide.length-10)return '';
 return index<145?'Mint arrows · turn north at the bend':index<255?'Keep right around the bend':'North bypass · watch the cut';
}
