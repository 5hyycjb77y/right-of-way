import assert from 'node:assert/strict';
import {Bowl} from '../station9/bowl';
import {encode,restore} from '../station9/shift';
const t={x:-130.938,y:13.898,h:1.47*Math.PI/180,v:0};
import {site,spawn,pose} from '../station9/site';
import {practice} from '../machines/free';
import {ImpactRow} from '../station9/impact';
import {SalvageDrive} from '../station9/salvage-drive';
import {roofDrive} from '../station9/roof-drive';
import {contactResponse} from '../station9/contacts';
const j=new Bowl(),s=j.tooth!.shower;
function run(n:number){for(let i=0;i<n;i++)s.tick()}
run(600);console.log('before',s.stats());const before=encode(j);
function cut(){
 assert(j.action(t));while(j.busy)j.tick(t);console.log(j.crawler!.message,j.bucket,j.tooth!.removedML);assert(j.bucket>0);
}
cut();assert(j.action(t));while(j.busy)j.tick(t);assert(j.bed>0);
console.log("loaded",j.bed,j.piles,s.stats());
run(600);
const ctrl=new Bowl();restore(ctrl,before);
for(let i=0;i<600;i++)ctrl.tooth!.shower.tick();
const control=ctrl.tooth!.shower;
console.log("cut vs no cut",s.stats(),control.stats());assert.equal(s.stats().totalL,control.stats().totalL);
assert(s.litres>0);assert(s.peak>control.peak);
const k=new Bowl();restore(k,encode(j));assert.deepEqual(k.tooth!.shower.stats(),s.stats());
assert.equal(k.bed,j.bed);console.log('reload OK')
for(let round=0;round<3;round++){
 for(let i=0;i<6;i++)j.crawl(0,1,t);
 cut();assert(j.action(t));while(j.busy)j.tick(t)
}
j.tooth!.check(j);console.log('four cuts',j.cut,j.bed,s.stats());assert.equal(j.cut,4);
const world=site(true,false,j);
j.crawler!.obstacle=world.obstacles.find(o=>o.id==='Track base');j.crawler!.sync();
j.tooth!.loader.sync();world.obstacles.push(j.tooth!.loader.obstacle);
const game=spawn(practice(["flatbed","pumper"],world)),u=game.units[0];
const row=new ImpactRow(world),shed=new SalvageDrive(world),jump=roofDrive(game,world,shed),contacts=contactResponse(world);
Object.assign(u.c.pose,{x:-603438,y:-141102,h:1.47});
assert(j.swap(t));const startX=u.c.pose.x;
for(let i=0;i<300;i++){
 const start=game.match.log.length,speeds=game.units.map(u=>u.c.v);
 j.tick();s.tick();jump.step([{throttle:1,steer:0},{}]);row.step(game,start,speeds);shed.step(game,start,speeds);contacts.step(game,start,speeds);
 assert(pose(u).supported);assert.equal(j.bed,1200)
}
console.log('haul distance east m',(u.c.pose.x-startX)/1000, 'contacts',game.match.log.length);
assert(u.c.pose.x>-570000);assert.equal(game.match.log.length,0);
run(2200);assert(!s.active);console.log('after settling',s.stats());
const dry=s.stats().totalL; s.restart();run(60);assert(s.active&&s.stats().totalL>dry);
const twin=new Bowl();restore(twin,encode(j));assert.deepEqual(twin.tooth!.shower.stats(),s.stats());
run(3600);assert(!s.active); console.log('second storm OK',s.stats());
