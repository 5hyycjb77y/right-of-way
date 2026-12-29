// zsh heavy.sh zsh checks/run.sh pumper-ditch
import "./xl-globals";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import * as T from "three";
import {practice,practiceTools} from "../machines/free";
import {quick} from "../machines/boost";
import {site,spawn,pose} from "../station9/site";
import {wholeFleet} from "../station9/rides";
import {plantContacts} from "../station9/plant";
import {shower} from "../station9/job-weather";
import {installCreek} from "../station9/creek-play";
import {retention} from "../station9/ditch-retention";
import {approaches} from "../station9/ditch-grade";
import {mountDitch} from "../station9/ditch-view";
const {JSDOM}=createRequire(__filename)("jsdom");
const doc:Document=new JSDOM("<main/>").window.document;
Object.assign(globalThis,{document:doc});
// Only canvas paint is omitted. Read all four actual Civil surfaces and water ledgers.
Object.assign(doc.defaultView!.HTMLCanvasElement.prototype,{getContext:()=>new Proxy({},{get:()=>()=>{}})});
const world=site(true,false,undefined,true,true,true);
world.obstacles.push(...plantContacts());
const types=wholeFleet(["flatbed","pumper"]);types.push("pickup");
const game=spawn(practice(types,world,"quick",quick));
game.units[0].c.pose.h=180; // start=west
const u=game.units[1],pools=retention(false),root=doc.body;
assert.equal(u.t,"pumper");assert(practiceTools(u.t).includes("shutterTail"));
const view=approaches(false).map((d,i)=>mountDitch(new T.Group(),d,pools.banks[i]));
const plan=(i:number)=>shower(5308,i);
const s=installCreek(new T.Scene(),root,{obstacles:world.obstacles,person:()=>undefined},()=>game.units,plan,
 {pools,ditches:view.map(v=>v.inspect),update(_,ditch,_d,_b,_g,_f,_s,_e,_q,t){
  view.forEach((v,i)=>v.update(ditch[pools.banks[i].reach],t));
 },dispose(){}},false);
const panel=root.querySelector<HTMLDetailsElement>("#creek")!,survey=root.querySelector<HTMLDetailsElement>("#ditchSurvey")!;
const deploy=root.querySelector<HTMLButtonElement>("#deployDitch")!,stop=root.querySelector<HTMLButtonElement>("#pumpDitch")!;
const call=root.querySelector("#ditchCall")!,pick=survey.querySelector("select")!;
const change=()=>pick.dispatchEvent(new doc.defaultView!.Event("change"));
panel.open=survey.open=true;change();assert(deploy.hidden);assert(!call.textContent);
panel.open=survey.open=false;
// The normal solo spawn, full fleet, quick handling, steering keys and brake.
const route=[[108,1,1],[79,1,0],[15,1,-1],[87,1,0],[13,1,-1],[107,1,0],[112,-1,0]];
for(const [n,throttle,steer] of route)for(let i=0;i<n;i++){
 game.step([{}, {throttle,steer}]);s.step(game.match.tick);
}
assert(pose(u).supported);assert.equal(u.c.v,0);
assert(Math.abs(pose(u).x+92)<.1&&Math.abs(pose(u).y-11)<.1,JSON.stringify(pose(u)));
console.log("Reached North Road by driving",u.c.pose);
panel.open=survey.open=true;s.step(528);assert(deploy.hidden);assert.match(call.textContent!,/Roll-up Tail/);
const moveTail=()=>{for(let i=0;i<60;i++)game.step([{},i?{}:{use:["shutterTail"]}])};
moveTail();assert.equal(u.q.shutterTail,1);s.step(600);assert(deploy.hidden);
assert.match(call.textContent!,/runoff/);deploy.click();assert.equal(pools.pump,-1);
s.step(3018);assert.equal(pools.total(),40517209);assert(!deploy.hidden);assert.match(deploy.textContent!,/NE/);
const before=JSON.stringify(s.save());
// Reject stale UI at click time, even between two water batches.
u.c.v=1;deploy.click();assert(deploy.hidden);u.c.v=0;change();assert(!deploy.hidden);
u.targets.shutterTail=0;deploy.click();assert(deploy.hidden);delete u.targets.shutterTail;change();
const saved={...u.c.pose};
u.c.pose.y=9000;deploy.click();assert.equal(pools.pump,-1);assert.match(deploy.textContent!,/SE/);
u.c.pose.x=-130000;change();assert.match(deploy.textContent!,/SW/);
u.c.pose.y=12000;change();assert.match(deploy.textContent!,/NW/);
u.c.pose.x=-114000;change();assert(deploy.hidden);
Object.assign(u.c.pose,saved);change();
pick.value="40";change();assert(deploy.hidden);deploy.click();assert.equal(JSON.stringify(s.save()),before);
pick.value="live";change();assert(!deploy.hidden);
const ref=()=>installCreek(new T.Scene(),doc.createElement("div"),{obstacles:[],person:()=>undefined},()=>[],plan,
 {pools:retention(false),update(){},dispose(){}},false);
const remote=ref();assert(remote.resume(JSON.parse(before),3018));
const i=pools.banks.findIndex(b=>b.side==="NE"),amount=pools.banks[i].total();
assert.equal(amount,13768789);
remote.pools!.select(i);deploy.click();deploy.click();
assert.equal(pools.pump,i);assert.equal(pools.pumped,0);assert.deepEqual(s.save(),remote.save());
assert(deploy.hidden);assert.equal(stop.textContent,"Stop pump");
moveTail();assert.equal(u.q.shutterTail,0);
s.step(3054);remote.step(3054);assert.deepEqual(s.save(),remote.save());
assert(pools.pumped>0&&pools.pumped<amount);
const loaded=ref();assert(loaded.resume(JSON.parse(JSON.stringify(s.save())),3054));
assert.equal(loaded.pools!.pump,i);
for(const played of [s,remote,loaded])played.step(6600);
assert.deepEqual(s.save(),remote.save());assert.deepEqual(loaded.save(),s.save());
assert.equal(pools.pump,-1);assert.equal(pools.pumped,amount);assert.equal(pools.total(),40517209-amount);
const book=s.c.books();assert.equal(book.input+book.tide,book.channel+book.soil+book.out+book.verge);
console.log("PASS real Roll-up Tail, dry gate, stale inputs, four banks, trial isolation, portable pump parity and reload",pools.pumped,"µL");
