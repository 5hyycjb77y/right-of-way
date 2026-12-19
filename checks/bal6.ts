import assert from "node:assert/strict";
import {Race,type Runner} from "../prix/race";
import {survey} from "../prix/course";

const [label, first, last] = process.argv.slice(2);
assert(label === "bal4" || label === "bal5", "declare the bundled candidate");
const start = Number(first), end = Number(last);
assert(Number.isSafeInteger(start) && Number.isSafeInteger(end) && start >= 5000 && end <= 5400 && start < end);
const fits = [survey(false), survey(true)];
const tickCap = 36000;
function run(seed: number, bell: boolean, items: boolean) {
  const race = new Race({seed,bell,items,human:false,pick:"flatbed",round:1}, fits[Number(bell)], "", "last-gate", 2);
  const fork = bell ? 4 : 1;
  const starts = new Map<number,[number,number,number]>();
  const route = race.route.bind(race);
  race.route = (q: Runner, k: number) => {
    route(q, k);
    if (q.gate === fork && q.route >= 0 && !starts.has(q.i)) starts.set(q.i,[q.route,race.tick,q.speed]);
  };
  while (!race.done && race.tick < tickCap) race.step();
  const ordered = race.standings();
  const finished = race.runners.filter(q => q.finish > 0).length;
  const first = ordered[0];
  assert(first);
  const reach = ordered.flatMap((q,index) => q.entry === "reach" ? [{
    crew:q.i, slot:q.slot, place:index+1, finish:q.finish+q.penalty,
    forkStart:starts.get(q.i)??null,
    forkFinish:race.events.find(e=>e.i===q.i&&e.kind==="gate"&&e.gate===fork)?.tick??null
  }] : []);
  return {label,seed,course:bell?"bell":"works",items,finished,ticks:race.tick,
    winner:race.done&&finished===8?first.entry:null,crew:race.done&&finished===8?first.i:null,reach};
}
for (let seed=start; seed<end; seed++)
  for (const bell of [false,true]) for (const items of [false,true])
    console.log(JSON.stringify(run(seed,bell,items)));
