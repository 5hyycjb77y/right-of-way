import * as T from "three";
import {lamps} from "./hour";
import doors from "./doors.json";
import type {Unit} from "../machines/free";
import {clearWidth} from "./bay-door";

// Display only. No shared random stream, simulation steps or saved state.
export function coldSnap(scene:T.Scene, small:boolean) {
 const group=new T.Group(); group.name="Cold snap"; scene.add(group);
 const motion=matchMedia("(prefers-reduced-motion: reduce)");
 const fog=scene.fog as T.FogExp2, ice=new T.Color(0x91afce);
 const time={value:0},enabled={value:1},open={value:[0,0,0,0,0]};
 let seed=187;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const count=small?4600:12500, points=new Float32Array(count*3);
 for(let i=0;i<points.length;i++)points[i]=random();
 const geo=new T.BufferGeometry();
 geo.setAttribute("position",new T.BufferAttribute(points,3));
 const flakes=new T.Points(geo,new T.ShaderMaterial({
  uniforms:{tm:time},transparent:true,depthWrite:false,
  vertexShader:`
  uniform float tm; varying float alpha;
  void main(){
   bool low=position.y<.19;
   vec3 span=vec3(38.,18.,38.);
   vec3 v=vec3(5.+position.z*4.,-3.-position.x*2.,1.2);
   vec3 p=mod(position*span+v*tm-cameraPosition+span*.5,span)-span*.5+cameraPosition;
   if(low)p.y=.08+.58*position.y*5.+.09*sin(tm*2.+position.x*127.);
   vec4 eye=viewMatrix*vec4(p,1.);
   float d=length(p-cameraPosition);
   alpha=smoothstep(.3,2.,d)*(1.-smoothstep(13.,19.,d))*(low?.45:.86);
   if(p.y<.03||(p.y<9.&&p.x>49.&&p.x<92.&&p.z< -45.&&p.z> -73.))alpha=0.;
   gl_Position=projectionMatrix*eye;
   gl_PointSize=clamp((low?65.:36.)/max(1.,-eye.z),1.4,low?18.:8.);
  }`,
  fragmentShader:`varying float alpha;
  void main(){vec2 p=gl_PointCoord-.5;p.y-=p.x*.43;p.y*=1.35;
  gl_FragColor=vec4(.93,.97,1.,alpha*(1.-smoothstep(.12,.49,length(p))));}`
 }));
 flakes.frustumCulled=false;group.add(flakes);
 // Preserve the existing scene lighting and shadows. Coat horizontal surfaces
 // using the world normal, including instanced geometry and moving roof panels.
 const seen=new WeakSet<T.Material>();
 function coat(m:T.Material){
  if(!m||seen.has(m)||m.transparent||!(m instanceof T.MeshStandardMaterial||m instanceof T.MeshBasicMaterial||m instanceof T.MeshLambertMaterial||m instanceof T.MeshPhongMaterial))return;
  seen.add(m);
  const previous=m.onBeforeCompile, key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+"-frost";
  m.onBeforeCompile=function(s,r){
   previous.call(this,s,r);
   if(!s.vertexShader.includes("#include <project_vertex>"))return;
   s.uniforms.snowOn=enabled;s.uniforms.bays=open;
   s.vertexShader="varying vec3 snowP;\n"+s.vertexShader.replace("#include <project_vertex>",`#include <project_vertex>
    snowP=cameraPosition+mvPosition.xyz*mat3(viewMatrix);`);
   s.fragmentShader="uniform float snowOn; uniform float bays[5]; varying vec3 snowP;\n"+s.fragmentShader.replace("#include <opaque_fragment>",`
   if(snowOn>.5){
    vec3 p=snowP;vec2 xy=vec2(p.x,-p.z);
    vec3 n=normalize(cross(dFdx(p),dFdy(p)));
    bool inside=xy.x>49.&&xy.x<92.&&xy.y>45.&&xy.y<73.&&p.y<6.6;
    if(!inside&&p.y>-.14&&n.y>.66){
     float road=min(min(abs(xy.y-10.),abs(xy.y-245.)),min(abs(abs(xy.y)-420.),abs(xy.y+10.)));
     float grain=fract(sin(dot(floor(xy*9.),vec2(1.51,7.8)))*473.27);
     float packed=1.-smoothstep(.19,.38,abs(abs(road-1.95)-.96));
     if(xy.y>15.&&xy.y<46.&&xy.x>60.&&xy.x<86.)
       packed=max(packed,1.-smoothstep(.17,.38,abs(abs(mod(xy.x-63.253+2.437,4.874)-2.437)-.96)));
     float depth=p.y>.24?.54:.79-.42*packed;
     outgoingLight=mix(outgoingLight,vec3(.49,.65,.84)*(.78+grain*.1+min(outgoingLight.g,.42)),depth*smoothstep(.66,.95,n.y));
    }
    if(xy.y>32.&&xy.y<46.5&&p.y<.3){
     for(int i=0;i<5;i++){
      vec2 delta=(xy-vec2(63.253+float(i)*4.874,46.3))/vec2(2.15,6.);
      outgoingLight+=vec3(1.8,.56,.095)*bays[i]*exp(-dot(delta,delta));
     }
    }
   }
   #include <opaque_fragment>`);
  };m.needsUpdate=true
 }
 function survey(){scene.traverse(o=>{if(o instanceof T.Mesh)for(const m of [o.material].flat())coat(m)})}
 survey();
 // The apron uses its own pavement shader. Lay snow over it, outside the door line only.
 const apron=new T.Mesh(new T.PlaneGeometry(47,30),new T.ShaderMaterial({
  uniforms:{bays:open},transparent:true,depthWrite:false,
  vertexShader:`varying vec2 here;void main(){here=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform float bays[5];varying vec2 here;
   void main(){
    float lane=abs(mod(here.x+2.437,4.874)-2.437);
    float tyre=(1.-smoothstep(.17,.36,abs(lane-.97)))*(1.-smoothstep(11.,13.,abs(here.x)));
    float grain=fract(sin(dot(floor(here*13.),vec2(3.1,7.2)))*253.84);
    float light=0.;
    for(int i=0;i<5;i++){
     vec2 d=(here-vec2(float(i-2)*4.874,15.))/vec2(2.1,6.);
     light+=bays[i]*exp(-dot(d,d));
    }
    float edge=smoothstep(0.,2.,min(23.5-abs(here.x),here.y+15.));
    gl_FragColor=vec4(vec3(.6,.73,.86)+grain*.08+light*vec3(.66,.21,.02),edge*(.72-.48*tyre));
   }`
 }));
 apron.rotation.x=-Math.PI/2;apron.position.set(73,.075,-30);group.add(apron);
 const canvas=document.createElement("canvas");canvas.width=canvas.height=96;
 const ctx=canvas.getContext("2d")!,g=ctx.createRadialGradient(48,48,0,48,48,48);
 for(const [i,a] of [1,.8,.4,.12,0].entries())g.addColorStop(i/4,"rgba(255,255,255,"+a+")");
 ctx.fillStyle=g;ctx.fillRect(0,0,96,96);
 const soft=new T.CanvasTexture(canvas);
 const pool:T.Sprite[]=[];
 let used=0;
 function puff(x:number,y:number,z:number,w:number,h:number,a:number,c=0xe2efff,glow=false){
  if(a<=.001)return;
  let s=pool[used++];
  if(!s){s=new T.Sprite(new T.SpriteMaterial({map:soft,transparent:true,depthWrite:false,fog:false}));group.add(s);pool.push(s)}
  s.visible=true;s.material.color.setHex(c);s.material.opacity=a;s.material.blending=glow?T.AdditiveBlending:T.NormalBlending;
  s.position.set(x,z,-y);s.scale.set(w,h,1)
 }
 let next=0;
 const sky=scene.getObjectByName("Sky") as T.Mesh;
 return {
  show(on:boolean){group.visible=on;enabled.value=+on;if(on)survey()},
  draw(tick:number,units:readonly Unit[],states:readonly {q:number}[],active:number,foot?:number[]){
   if(!group.visible)return;
   if(tick>=next){next=tick+180;survey()}
   const skyInk=(sky.material as T.ShaderMaterial).uniforms;
   skyInk?.zenith?.value.setHex(0x0b1b45);
   skyInk?.horizon?.value.setHex(0x94b1ce);
   skyInk?.ember?.value.setHex(0xe8af83);
   used=0;time.value=motion.matches?0:tick/60;
   const t=time.value;
   const inside=foot&&foot[0]>49&&foot[0]<92&&foot[1]>43&&foot[1]<73;
   fog.color.copy(ice);fog.density=inside?.019:.033;
   doors.forEach((d,i)=>{
    const q=open.value[i]=Math.max(0,clearWidth(states[i]?.q??0)/clearWidth(1));
    puff(d.x,d.y-.24,1.9,5*q,5,(inside?.15:.86)*q,0xff862f,true);
    for(let j=0;j<(small?5:11);j++){
     const f=(t*.36+j*.618)%1;
     puff(d.x+Math.sin(j*3.7)*1.45*q+f*1.75,d.y-.7-6*f,.4+f*1.3,2+f*3,1.8+f*2.2,q*(inside?.12:.62)*(1-f),0xffecd6)
    }
   });
   for(const u of units){
    const {x,y,h}=u.c.pose,b=Math.min(...u.c.def.layers.map(l=>l.x[0]))/1000,angle=h*Math.PI/180;
    // The selected pumper's roof lights catch the ice on either side of the cab.
    if(u===units[active]&&u.t==="pumper"){
     for(const side of [-1,1]){
      const a=motion.matches?.67:.17+.83*Math.pow((1+side*Math.sin(t*8))/2,3);
      const east=x/1000+5.85*Math.cos(angle)-side*.91*Math.sin(angle);
      const north=y/1000+5.85*Math.sin(angle)+side*.91*Math.cos(angle);
      puff(east,north,3.09,2.45,1.7,a,0xff341b,true);
      puff(east,north,3.09,.53,.26,a,0xffebac,true)
     }
    }
    for(let j=0;j<4;j++){
     const f=(t*.88+j/4)%1;
     puff(x/1000+(b-f*2)*Math.cos(angle)+f,y/1000+(b-f*2)*Math.sin(angle),.54+f*f*1.7,.47+f*2,.43+f*1.55,.68*(1-f))
    }
   }
   if(foot)for(let j=0;j<3;j++){
    const f=(t*.72+j*.13)%1;
    puff(foot[0]+.22*Math.cos(foot[4])+f*.67,foot[1]+.22*Math.sin(foot[4]),foot[2]+1.54+f*.38,.12+f*.62,.12+f*.44,.68*(1-f))
   }
   for(const l of lamps)if(l.lit&&l.size>0){
    const {x,y,z}=l.at, v=.7+.2*Math.cos(t*4+x);
    puff(x,-z,y,.22,1.65,v,0xc5edff,true);puff(x,-z,y,1.55,.13,v,0xe2faff,true)
   }
   while(used<pool.length)pool[used++].visible=false
  }
 }
}
