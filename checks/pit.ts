import {survey} from "../prix/course";
import {paddock,panel,verdict,routeNames} from "../prix/pit";
for(const bell of [false,true]){
 const f=survey(bell),shop=paddock(f);
 console.log(bell?"First Bell":"Works",routeNames(f));
 for(const [type,car] of Object.entries(shop))for(const {table,parts,id} of car.rows)
  console.log(type,parts,panel(f,table).map(verdict).join(" / "),table.map((g,i)=>g.every(p=>p.state!=="clear")?i:"").filter(x=>x!=="").join(","),id.slice(0,12));
}
