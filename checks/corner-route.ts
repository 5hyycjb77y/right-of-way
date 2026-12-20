import {Driven,Input} from "../royale/driven";
import {path} from "../royale/roads";

// A stationary Rolling seat supplies real offers and routes. Only the lab
// controls motion, so looking up a new path cannot start a reserved trip.
export function routeAdapter(){
 const game=new Driven(399,[0]),crew=game.crews[0];
 function read(){
  const target=game.destination(crew);
  return {target,nodes:path(crew.at,target),heading:game.headings[0],trip:crew.trip};
 }
 return {read,next(){
  game.order(0,Input.Right);
  return read();
 }};
}
