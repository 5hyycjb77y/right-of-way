// Offline map. No server, installed browser or third-party runtime required.
const fs=require("node:fs"), assert=require("node:assert/strict");
const {JSDOM}=require("jsdom");
const read=file=>fs.readFileSync(file,"utf8");
const data=JSON.parse(read("results/trips.json"));
const map=JSON.parse(read("works-map.v3.json"));
const rail=JSON.parse(read("results/rail.json")), mixer=JSON.parse(read("results/delivery.json"));
const names=map.districts.map(d=>[d.zoneId,d.name]);
const svg=read("results/Works-plan.svg");
const defs=svg.match(/<defs>[\s\S]*?<\/defs>/)[0];
const plan=svg.slice(svg.indexOf('<g id="site-plan">'),svg.indexOf('</g>\n<text x="1450"')+4);
assert.ok(plan.includes("CROSSDOCK 8")&&plan.endsWith("</g>"));
const plate=`<svg id="yard" xmlns="http://www.w3.org/2000/svg" viewBox="29 148 1400 1050" role="img" aria-label="Selected route on the expanded site">
${defs}${plan}
<g id="closed" stroke="#ff8c6a" stroke-width="5" fill="#0a141b"><rect x="723" y="655" width="34" height="21" stroke="none"/><path d="M730 656L750 675M730 675L750 656"/></g>
<g id="operation" style="display:none"><circle id="truck" fill="#f3b979" r="5" stroke="#0a141b" stroke-width="1.8"/><circle id="halo" fill="none" r="10" stroke="#f3b979" stroke-width="1"/></g>
<g id="course" fill="none" stroke-linejoin="round" stroke-linecap="round">
<polyline id="outline" stroke="#111d21" stroke-width="11"/><polyline id="line" stroke="#eef5d7" stroke-width="6"/>
<circle id="start" r="10" fill="#86ded2" stroke="#101e27" stroke-width="3"/>
<circle id="finish" r="10" fill="#f3b979" stroke="#101e27" stroke-width="3"/></g></svg>`;
const payload=JSON.stringify({names,down:data.down,raised:data.raised,frames:rail.frames,
  haul:mixer.haul.travelMm,charge:mixer.charge,receipt:mixer.receipt,points:mixer.score.amber}).replaceAll("<","\\u003c");
const html=read("checks/routes.html").replace("<!--PLATE-->",()=>plate).replace("/*DATA*/",()=>payload);
const dom=new JSDOM(html,{runScripts:"dangerously"});
const elem=id=>dom.window.document.getElementById(id);
assert.equal(elem("distance").textContent,"376 m");
elem("raised").click();assert.equal(elem("distance").textContent,"532 m");
elem("swap").click();assert.equal(elem("from").value,"zone-forge");
let tested=0;
for(const mode of ["down","raised"])for(const trip of data[mode].trips){
  elem("from").value=trip.from;elem("to").value=trip.to;elem(mode).click();
  for(const reverse of [false,true]){
    if(reverse)elem("swap").click();
    assert.equal(elem("time").textContent,trip.seconds.toFixed(1)+" s");
    assert.equal(elem("distance").textContent,trip.lengthM+" m");
    const path=reverse?[...trip.pathM].reverse():trip.pathM;
    assert.equal(elem("line").getAttribute("points"),path.map(([x,y])=>[750+1.65*x,682-1.65*y].join(",")).join(" "));
    assert.equal(elem("closed").style.display==="none",mode==="down");
    assert.equal(elem(mode).getAttribute("aria-pressed"),"true");
    tested++;
  }
}
assert.equal(tested,84);
elem("rail").click();
elem("next").click();assert.equal(elem("frame").value,"1");
elem("back").click();assert.equal(elem("frame").value,"0");
for(const [i,f] of rail.frames.entries()){
  elem("frame").value=String(i);elem("frame").oninput();
  assert.equal(elem("consist").getAttribute("transform"),"translate("+f.offsetMm*.00165+" 0)");
  for(const [j,id] of ["north","south"].entries())assert.equal(elem("arm-"+id).style.display,f.angles[j]?"none":"");
}
assert(elem("action").textContent.includes("500 mm"));
elem("mixer").click();
for(let i=0;i<4;i++){
  if(i)elem("next").click();
  assert.equal(elem("frame").value,String(i));
  const [x,y,width,height]=elem("yard").getAttribute("viewBox").split(" ").map(Number);
  const cx=Number(elem("truck").getAttribute("cx")),cy=Number(elem("truck").getAttribute("cy"));
  assert(cx>=x+10&&cy>=y+10&&cx<=x+width-10&&cy<=y+height-10);
}
assert(elem("action").textContent.includes("1 point"));
elem("routes").click();assert.equal(elem("course").style.display,"");
assert.equal(elem("yard").getAttribute("viewBox"),"29 148 1400 1050");
dom.window.close();
fs.writeFileSync("results/Works-routes.html",html);
console.log("Route finder checked all "+tested+" directed trips, "+rail.frames.length+" crossing poses and four mixer stages.");
