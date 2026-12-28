import * as T from "three";

// The deck markings and signs share an offline atlas. No images or fonts are fetched.
const petrol="#163d42",dark="#102d32",ivory="#fff0cd",orange="#dc582d",gold="#f1b743";
export function paint(){
  if(typeof document==="undefined")return null; // Geometry-only use in Node.
  const canvas=document.createElement("canvas");canvas.width=canvas.height=2048;
  const ctx=canvas.getContext("2d"),tiles={};
  ctx.fillStyle="#fff";ctx.fillRect(0,0,2048,2048);
  let seed=3107;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
  function line(a,b,c,d,width,color){
    ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
  }
  function text(str,x,y,height,color,maxWidth,align="center"){
    ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="middle";
    ctx.font="900 "+height+"px Helvetica Neue, Arial, sans-serif";
    ctx.fillText(str,x,y,maxWidth);
  }
  function tile(name,x,y,w,h,base,draw){
    tiles[name]=[x,y,w,h];ctx.save();ctx.translate(x,y);ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
    rect(0,0,w,h,base);draw(w,h);ctx.restore();
  }
  function stripe(x,y,w,h,step,bg=gold,fg=dark){
    rect(x,y,w,h,bg);ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
    for(let i=-h;i<w+h;i+=step)line(x+i,y+h,x+i+h,y,step*.34,fg);
    ctx.restore();
  }
  function bolt(x,y,r=5){
    for(const [s,color] of [[1.25,"#172827"],[1,"#9da9a0"],[.52,"#495e5c"]]){
      ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r*s,0,Math.PI*2);ctx.fill();
    }
  }
  function border(x,y,w,h,thick,color){
    ctx.strokeStyle=color;ctx.lineWidth=thick;ctx.strokeRect(x,y,w,h);
  }
  const grit=document.createElement("canvas");grit.width=grit.height=128;
  const g=grit.getContext("2d"),data=g.createImageData(128,128);
  for(let i=0;i<data.data.length;i+=4){
    const v=rand()>.46?255:0;
    data.data.set([v,v,v,Math.floor(17*rand())],i);
  }
  g.putImageData(data,0,0);
  const grain=ctx.createPattern(grit,"repeat");
  tile("floor",4,4,1536,1024,"#bcb8a9",(w,h)=>{
    // Six by four slabs. Coordinates of the paint below are local metres.
    for(let col=0;col<6;col++)for(let row=0;row<4;row++){
      const x=col*256,y=row*256;
      rect(x,y,256,256,"rgba(74,73,65,"+rand()*.09+")");
      border(x+1.2,y+1.2,253.6,253.6,1.6,"#ded9c6");
      border(x,y,256,256,1.9,"#797e74");
      for(const i of [15,241])for(const j of [15,241]){
        ctx.beginPath();ctx.arc(x+i,y+j,2.2,0,6.29);ctx.fillStyle="#908f83";ctx.fill();
      }
    }
    for(let i=0;i<800;i++){
      const x=rand()*w,y=rand()*h;
      line(x,y,x+rand()*15,y+rand()*3,rand()*1.5,"#625c4f22");
    }
    const k=w/16.5;
    ctx.save();ctx.translate(16*k,-k);ctx.scale(k,k);
    // With canvas Y pointing south, use the negative of the local northing.
    for(const y of [1.26,11.74])line(-15.74,y,.24,y,.052,"#e9cb80");
    line(-15.74,5.28,-15.74,11.74,.052,"#e9cb80");
    line(.24,1.26,.24,11.74,.052,"#e9cb80");
    // Flare the two approach paint lines into the open-backed eastbound bay.
    for(const side of [-1,1]){
      const y=3.10+side*1.64;
      line(-16,3.1+side*1.86,-14.92,y,.087,ivory);
      line(-14.92,y,-7.68,y,.087,ivory);
      line(-8.02,y,-7.68,y,.117,petrol);
      line(-7.68,y,-7.68,y-side*.32,.117,petrol);
    }
    stripe(-7.82,1.82,.29,2.56,.29);
    for(const x of [-15.55,-14.88,-14.21]){
      line(x,2.77,x+.24,3.10,.085,ivory);
      line(x,3.43,x+.24,3.10,.085,ivory);
    }
    // Service aisle and cabinet sweep are paint only.
    for(let i=0;i<6;i++)line(-13+i*1.3,10.48,-12.32+i*1.3,10.48,.058,ivory);
    for(const y of [7.36,10.48]){
      line(-14.2,y,-13.1,y,.06,ivory);line(-14.2,y,-14.2,y+(y<8?.45:-.45),.06,ivory);
    }
    ctx.beginPath();ctx.arc(-4.5,6.9,.635,0,Math.PI/2);
    ctx.setLineDash([.08,.045]);ctx.lineWidth=.027;ctx.strokeStyle="#9c562f";ctx.stroke();
    ctx.setLineDash([]);
    stripe(-1.6,1.04,2.03,.24,.32);
    for(const x of [-1.48,.29])line(x,1.40,x,2.31,.07,ivory);
    for(const x of [-5.34,-2.66])for(let i=0;i<7;i++)
      line(x,6.94+.25*i,x+(x<-4?-.085:.085),6.94+.25*i,.027,"#665839");
    ctx.restore();
    const label=(str,e,n,size,color,width)=>text(str,(16+e)*k,(-1-n)*k,size*k,color,width*k);
    label("BAY 01",-13.72,-5.11,.35,"#4d5d56",2.1);
    label("LIFT 01",-.61,-2.08,.34,petrol,1.42);
    label("SERVICE",-11.95,-10.78,.33,petrol,2.35);
    // Subtle grime at the perimeter, keeping all wearable surfaces in one texture.
    for(let i=0;i<34;i++)border(i,i,w-2*i,h-2*i,1,"rgba(54,57,42,"+.18*(1-i/34)**2+")");
    rect(0,0,w,h,grain);
  });
  tile("leaf",1548,4,460,844,orange,(w,h)=>{
    border(11,11,w-22,h-22,9,"#9c3c23");border(19,19,w-38,h-38,3,"#ff9568");
    rect(39,43,382,105,ivory);text("ACCESS",230,99,70,petrol,334);
    ctx.fillStyle=gold;ctx.beginPath();ctx.moveTo(230,167);ctx.lineTo(294,278);
    ctx.lineTo(166,278);ctx.closePath();ctx.fill();ctx.strokeStyle=dark;ctx.lineWidth=7;ctx.stroke();
    ctx.fillStyle=dark;ctx.beginPath();ctx.moveTo(233,193);ctx.lineTo(216,234);ctx.lineTo(230,234);
    ctx.lineTo(220,264);ctx.lineTo(251,221);ctx.lineTo(234,221);ctx.lineTo(247,193);ctx.closePath();ctx.fill();
    rect(58,315,344,194,"#b84525");border(58,315,344,194,5,"#f4804e");
    for(let y=338;y<502;y+=25){
      rect(79,y,302,15,"#542d24");rect(80,y-3,299,8,"#fa8650");
    }
    stripe(37,752,386,41,66,ivory,dark);
    bolt(395,574,27);rect(389,555,12,38,ivory);
    for(const y of [139,664]){
      rect(0,y,47,26,dark);rect(0,y-31,16,88,"#b6bbb2");bolt(33,y+12,6);
    }
    for(const x of [30,430])for(const y of [31,813])bolt(x,y,6);
    rect(0,0,w,h,grain);
  });
  tile("front",4,1040,768,600,petrol,(w,h)=>{
    border(10,10,w-20,h-20,9,dark);border(16,16,w-32,h-32,2,"#72908a");
    rect(143,35,289,530,"#213136");border(145,35,288,530,6,"#728885");
    rect(163,51,250,86,"#0a2022");
    text("01",288,99,65,ivory,140);
    for(let i=0;i<6;i++){
      rect(168,161+60*i,240,44,"#17292f");
      for(let j=0;j<6;j++){
        rect(175+39*j,166+60*i,31,34,"#bbc8bc");
        rect(181+39*j,169+60*i,19,17,(i+j)%5===0?orange:dark);
      }
    }
    for(const x of [185,211,237,263,289,315,341,367,393])line(x,502,x+9,544,5,x%3?gold:orange);
    rect(460,44,270,109,dark);rect(470,53,250,91,ivory);
    for(let i=0;i<=16;i++){
      const a=(i-8)*.092;
      line(595+Math.sin(a)*101,164-Math.cos(a)*101,595+Math.sin(a)*(i%4?92:84),
        164-Math.cos(a)*(i%4?92:84),i%4?2:4,i>13?orange:dark);
    }
    line(596,141,621,80,5,orange);bolt(596,138,6);
    for(const x of [479,711])bolt(x,64,4);
    for(let y=275;y<520;y+=24){
      rect(480,y,232,12,"#0c252a");rect(480,y-2,232,4,"#577772");
    }
    for(const x of [30,738])for(const y of [30,570])bolt(x,y);
    rect(0,0,w,h,grain);
  });
  tile("roof",4,1648,768,374,petrol,(w,h)=>{
    border(10,10,w-20,h-20,8,dark);border(18,18,w-36,h-36,2,"#5b7f79");
    rect(43,48,682,273,ivory);rect(43,48,32,273,orange);
    text("LIFT 01",398,171,163,petrol,593);text("SERVICE",391,273,47,petrol,470);
    for(const x of [31,737])for(const y of [30,344])bolt(x,y);
  });
  tile("side",782,1040,376,600,"#1c474a",(w,h)=>{
    border(8,8,w-16,h-16,7,dark);
    rect(26,38,324,191,ivory);rect(26,38,324,23,orange);
    text("LIFT 01",188,118,77,petrol,300);text("SERVICE",188,188,38,petrol,256);
    for(let y=305;y<536;y+=24){
      rect(48,y,280,12,"#0a292c");rect(48,y-3,280,5,"#567975");
    }
    rect(0,0,w,h,grain);
  });
  tile("crate",1168,1040,864,504,"#ab7448",(w,h)=>{
    for(let j=0;j<8;j++){
      rect(0,63*j,w,62,j%2?"#bc8854":"#c99561");
      rect(0,63*j,w,4,"#694632");
      for(let k=0;k<38;k++){
        const x=rand()*w,y=63*j+rand()*59;
        line(x,y,x+50+rand()*160,y+rand()*3,.5+rand()*2,"#61432729");
      }
    }
    for(const x of [3,792]){
      rect(x,0,69,h,"#90613c");rect(x+8,0,51,h,"#c79565");
    }
    for(const x of [137,691]){
      rect(x,0,36,h,dark);rect(x+4,0,27,h,"#3a514d");
      for(const y of [31,470])bolt(x+18,y,6);
    }
    rect(246,151,375,166,"#eedeb4");border(256,161,355,146,4,"#7b6544");
    text("PARTS",433,210,74,petrol,325);text("01   /   STORE",433,274,35,petrol,317);
    rect(0,0,w,h,grain);
  });
  for(const [id,label,y] of [["sign","LOWER LANDING",1554],["lift","SERVICE",1740]]){
    tile(id,1168,y,756,174,petrol,(w,h)=>{
      border(6,6,w-12,h-12,6,ivory);rect(25,23,22,128,orange);
      text(label,389,91,id==="sign"?80:113,ivory,642);
      for(const x of [61,734])bolt(x,86,6);
    });
  }
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  texture.name="Lower landing · surface paint and enamel labels";
  return {texture,tiles};
}
