// The trip owns the rigs, people and clock. North Road only owns the finished span.
const key="row.xl.crossing.1";
function read(){
 const raw=localStorage.getItem(key);
 if(raw===null)return;
 try{return JSON.parse(raw)}catch{return}
}
export function repaired(){
 try{
  const record=read();
  return record?.version===1&&record.repaired===true;
 }catch{return false}
}
export function keepRepair(){
 try{
  const record=read();
  if(record?.version>1)return false;
  if(record?.version!==1||record.repaired!==true)
   localStorage.setItem(key,JSON.stringify({version:1,repaired:true}));
  return true;
 }catch{return false}
}
