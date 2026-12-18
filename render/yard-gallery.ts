import * as T from "three";
import {makeRig} from "./yard-rig";
import {roster,names,joints,demonstration,type Controls} from "../machines/yard/motion";
import {digest} from "../spine/history";

// An offline inspection apron. Everything in the foreground is the live game rig.
function apron(scene:T.Scene){
 const sun=new T.DirectionalLight(0xffedce,3.03);
 sun.position.set(24,33,-16);sun.castShadow=true;
 Object.assign(sun.shadow.camera,{left:-22,right:22,bottom:-21,top:21,near:1,far:86});
 sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.014;sun.shadow.bias=-.00011;sun.shadow.radius=3;
 const rim=new T.DirectionalLight(0xc9ecff,1.26);rim.position.set(-11,9,15);
 scene.add(sun,rim,new T.HemisphereLight(0xe1f4ff,0xc7bcae,1.44));
 scene.fog=new T.FogExp2(0xd5e4e9,.011);
 const sky=new T.Mesh(new T.SphereGeometry(280,40,20),new T.ShaderMaterial({
   side:T.BackSide,depthWrite:false,vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec3 ray;void main(){
    vec3 d=normalize(ray);float h=max(0.,d.y);
    vec3 a=mix(vec3(.79,.88,.91),vec3(.095,.34,.60),pow(smoothstep(.0,.54,h),.52));
    float u=dot(d,normalize(vec3(.6,.38,-.3)));a+=vec3(.48,.38,.24)*pow(max(0.,u),10.);
    gl_FragColor=vec4(a,1.);
    #include <colorspace_fragment>
   }`}));
 scene.add(sky);
 const tex=(w:number,h:number,draw:(g:CanvasRenderingContext2D)=>void)=>{
   const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
   draw(canvas.getContext("2d")!);const m=new T.CanvasTexture(canvas);
   m.colorSpace=T.SRGBColorSpace;m.anisotropy=8;return m;
 };
 let seed=9313;
 const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const ground=tex(1024,1024,g=>{
   g.fillStyle="#727779";g.fillRect(0,0,1024,1024);
   const im=g.getImageData(0,0,1024,1024);
   for(let i=0;i<im.data.length;i+=4){
     const v=(rng()+rng()-1)*34;for(let c=0;c<3;c++)im.data[i+c]+=v;
   }g.putImageData(im,0,0);
   for(let i=0;i<12000;i++){
     g.fillStyle=rng()<.5?"#dae4e320":"#29222a1c";g.fillRect(rng()*1024,rng()*1024,1+rng()*3,1+rng()*2);
   }
   for(let i=0;i<22;i++){
     g.lineWidth=rng()*14+1;g.strokeStyle="#423e4210";g.beginPath();g.arc(rng()*1024,rng()*1024,200+rng()*550,rng()*4,rng()*5);g.stroke();
   }
   g.fillStyle="#323d4166";g.fillRect(0,0,2,1024);g.fillRect(0,0,1024,2);
 });
 ground.wrapS=ground.wrapT=T.RepeatWrapping;ground.repeat.set(48,48);
 const floor=new T.Mesh(new T.PlaneGeometry(360,360),new T.MeshStandardMaterial({map:ground,roughness:.94}));
 floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
 const cube=new T.BoxGeometry(),batches=new Map<number,T.Matrix4[]>();
 function box(x:number,y:number,z:number,w:number,h:number,d:number,c:number,angle=0){
   const mat=new T.Matrix4().makeRotationY(angle).scale(new T.Vector3(w,h,d)).setPosition(x,y,z);
   if(!batches.has(c))batches.set(c,[]);batches.get(c)!.push(mat);
 }
 for(const z of [-15.5,15.5]){
   box(0,.005,z,73,.008,.145,0xffc454);box(0,.006,z+.28,73,.008,.05,0xffc454);
 }
 for(const x of [-10,10]){
   for(let i=-17;i<=17;i++)box(x,.006,i*2.8,.146,.009,1.48,0xe7e2cf);
   for(let i=-1;i<=1;i+=2)for(let j=0;j<12;j++)box(x+i*(1+j*.65),.004,12.1,.34,.007,3.15,0xd8af5c,-.48);
 }
 const sign=tex(1024,130,g=>{
   g.fillStyle="#273948";g.fillRect(0,0,1024,130);g.fillStyle="#ffa82e";g.fillRect(0,0,27,130);
   g.fillStyle="#f1eede";g.font="900 84px Helvetica";g.fillText("THE  WORKS",70,95);
   g.fillStyle="#ffb846";g.fillText("09",835,95);
 });
 for(const side of [-1,1]){
   const z=side*45;
   box(-12,4.4,z,57,8.8,14,0x9ba9ad);
   box(-12,8.85,z,58,.42,14.6,0x344650);
   for(let i=-38;i<15;i+=.88)box(i,4.37,z-side*7.07,.087,8.6,.168,0xb2bdbd);
   for(let i=-34;i<=13;i+=9){
     box(i,3.35,z-side*7.25,7.65,6.7,.2,0x374958);
     box(i,3.2,z-side*7.4,7.2,6.4,.17,0x63747c);
     for(let j=0;j<5;j++)box(i-2.7+j*1.34,4,z-side*7.52,1.18,.6,.1,0x263947);
     box(i,6.68,z-side*7.55,7.95,.19,.69,0xcc7036);
   }
   const board=new T.Mesh(new T.PlaneGeometry(12.3,1.56),new T.MeshBasicMaterial({map:sign}));
   board.position.set(-7,7.84,z-side*7.5);board.rotation.y=side>0?Math.PI:0;scene.add(board);
   for(let i=-3;i<=3;i++){
     const x=i*11+4,j=i%2===0;
     box(x,5,side*31,.14,10,.14,0x435460);
     box(x,10,side*31,1.95,.2,.21,0x435460);
     for(const n of [-1,1])box(x+n*.72,10.13,side*31,.66,.25,.43,0xd6dee0);
     if(j)for(let k=0;k<2;k++)box(x+2,1.28+k*2.56,side*27,6.06,2.52,2.44,k?0x9c573a:0x415961);
   }
   for(let i=0;i<10;i++){
     const x=side*(33+rng()*11),q=-28+i*6.5;
     for(let j=0;j<(i%3===1?2:1);j++){
       const y=1.31+2.62*j;
       box(x,y,q,2.49,2.6,6.18,[0xa45336,0xa49b86,0x445f67,0x476c7b][(i+3*j)%4]);
       for(let k=-9;k<=9;k++)box(x-side*1.26,y,q+k*.31,.065,2.4,.078,0x52626a);
     }
   }
   for(let i=-9;i<=9;i++){
     const h=5+12*rng();box(i*11,h/2,side*(78+rng()*30),10,h,12,0x85969f);
     if(i%4===0){box(side*52,9,i*9,.72,18,.72,0x6f8289);box(side*52,17.4,i*9,16,.43,.53,0xb96f30)}
   }
 }
 for(const [color,list] of batches){
   const mesh=new T.InstancedMesh(cube,new T.MeshStandardMaterial({color,roughness:.83}),list.length);
   list.forEach((m,i)=>mesh.setMatrixAt(i,m));scene.add(mesh);
 }
 const shadow=tex(256,256,g=>{
   const a=g.createRadialGradient(128,128,12,128,128,127);a.addColorStop(0,"#061321aa");a.addColorStop(.63,"#09131b85");a.addColorStop(1,"#09162300");
   g.fillStyle=a;g.fillRect(0,0,256,256);
 });
 return new T.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false});
}
const middle=[2.07,1.8,1.27,4.45,1.69,.19],lengths=[8.54,11.77,10.4,11.87,6.13,9.86];
export async function openYard(test:boolean){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,16/9,.095,340);
 const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:test});
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
 const floorShadow=apron(scene),canvas=renderer.domElement;
 const host=document.createElement("main");
 host.style.cssText="position:fixed;inset:0;background:#bfd9e4;z-index:2147483646;overflow:hidden;color:white;font:600 14px Helvetica,sans-serif";
 canvas.style.cssText="position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab";
 host.append(canvas);document.body.appendChild(host);
 const rigs=roster.map((t,i)=>{
   const r=makeRig(t),shadow=new T.Mesh(new T.PlaneGeometry(lengths[i]*1.23,i===3?6.5:4.4),floorShadow);
   shadow.rotation.x=-Math.PI/2;shadow.position.set(middle[i]-(i===3?1.65:0),.012,0);
   r.root.add(shadow);scene.add(r.root);return r;
 });
 await Promise.all(rigs.map(r=>r.ready));
 const resize=()=>{renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()};
 resize();window.addEventListener("resize",resize);
 const aim=(x:number,y:number,z:number,a:number,r:number,h:number)=>{
   camera.position.set(x+Math.cos(a)*r,y+h,z+Math.sin(a)*r);camera.lookAt(x,y,z);
 };
 let offset=0,zoom=1;
 function shot(i:number,f:number,still=false,q?:Controls,panes=1){
   renderer.setScissorTest(false);renderer.setViewport(0,0,innerWidth,innerHeight);
   rigs.forEach(r=>r.root.visible=false);
   camera.aspect=innerWidth/innerHeight/panes;camera.updateProjectionMatrix();
   const narrow=Math.max(1,1.72/camera.aspect);
   if(i<6){
     const t=roster[i],r=rigs[i],u=q??demonstration(t,f);
     if(still&&!q&&t==="flatbed"){u.load=0;u.stake=1}
     r.root.visible=true;r.root.position.set(-middle[i],0,0);r.root.rotation.y=0;r.update(u);
     const lift=u.lift||0,s=Math.sin((f-.5)*Math.PI);
     const y=[1.16,1.69,1.65,2.14+lift*5.2,1.13+.49*lift,1.68][i];
     const distance=[10.93,15.16,13.35,15.45+16.4*lift,7.92+lift*1.07,12.07][i]*narrow*zoom;
     const angle=[-.88,-.805,-.91,-.878,-.918,-2.11][i]+offset+(still?0:s*(i===5?-.79:.34));
     aim([.35,.55,.38,.27,.17,-.36][i],y,0,angle,distance,(i===3?.258:.159)*distance);
     // Cut in as the mechanism reaches its working position, then follow
     // its return. The mast shot tracks the spreader all the way down.
     if(!still&&f>=.625){
       const a=(f-.625)/.375;
       if(i===0)aim(-1.26,1.53,0,-1.76+a*.52,5.62,1.55);
       if(i===1)aim(4.55,1.98,0,-1.15+a*.65,7.46,1.55);
       if(i===2)aim(1.24,1.58,-.85,-1.22+a*.64,6.79,.46);
       if(i===3)aim(4.62,4.22+lift*11.08,0,-.42+a*.38,8.85+5.68*u.wide,-1.67);
       if(i===4)aim(1.87,1.24+lift*1.4,0,.99-.54*a,4.93,.66);
       if(i===5)aim(-3.32,2.33,.35,2.21+a*.86,5.63,.91);
     }
     renderer.render(scene,camera);
   }else{
     const all=i===6,order=all?[4,0,2,5,1,3]:[5,1,2,3];
     order.forEach((index,k)=>{
       const r=rigs[index],z=(k-(order.length-1)/2)*5.45;
       r.root.visible=true;r.root.position.set(-middle[index]+(index===3?3.18:(k-2.5)*.45),0,z);r.root.rotation.y=0;
       const u=demonstration(roster[index],all?.12:f);
       if(index===3){u.lift=all?.19:.16*u.lift;u.wide=0}
       if(index===0)u.stake=1;
       r.update(u);
     });
     for(let p=0;p<panes;p++){
       const w=innerWidth/panes;
       renderer.setScissorTest(true);renderer.setScissor(w*p,0,w,innerHeight);renderer.setViewport(w*p,0,w,innerHeight);
       const dist=(all?36.7:28.6)*narrow*zoom;
       aim(.22,1.35,all?1.35:1.04,(p?.46:-.46)+offset,dist,dist*.36);
       renderer.render(scene,camera);
     }
   }
 }
 if(test){
   const transforms=[];
   for(let i=0;i<rigs.length;i++)for(const [lod,l] of rigs[i].levels.entries())for(const link of l.links){
     for(let j=0;j<=60;j++){
       rigs[i].update({...demonstration(roster[i],j/60),roll:j/60,steer:j/60},lod);
       transforms.push([link.mesh.name,...link.mesh.matrix.elements.map(v=>Math.round(v*1e6))]);
     }
   }
   (window as any).yard={hash:digest(transforms),
     snap(i:number,f:number,still:boolean){shot(i,f,still);return canvas.toDataURL("image/jpeg",.95).split(",")[1]},
     async bench(panes:number){
       const times:number[]=[];
       for(let j=-60;j<361;j++){
         await new Promise<void>(r=>requestAnimationFrame(()=>r()));
         shot(7,(j+60)%240/240,false,undefined,panes);
         if(j>=0)times.push(performance.now());
       }
       const delta=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b);
       return {panes,frames:delta.length,visiblePerPane:4,types:["reach","tender","broom","mixer"],width:innerWidth,height:innerHeight,
         fps:360000/(times.at(-1)!-times[0]),medianMs:delta[180],p95Ms:delta[342],warmup:60};
     }};
   return;
 }
 const panel=document.createElement("section");
 panel.style.cssText="position:absolute;left:18px;top:18px;padding:16px 18px;background:#0b1b26ed;border-top:3px solid #ffb64c;max-height:85vh;overflow:auto;border-radius:5px;box-shadow:0 5px 26px #12263432";
 panel.innerHTML='<div style="letter-spacing:3px;font-size:11px;color:#ffbc51">THE WORKS &nbsp; / &nbsp; FLEET</div><select aria-label="Machine" style="background:#193143;color:white;font:bold 18px Helvetica;padding:8px;border:0;margin:12px 0;width:205px"></select><div></div><button style="margin-top:9px;padding:8px 14px;background:#ffd17b;color:#172633;font-weight:700;border:0;border-radius:3px;cursor:pointer">Pause</button><small style="margin-left:12px;color:#c5dade">Drag to orbit</small>';
 host.append(panel);
 const select=panel.querySelector("select")!,play=panel.querySelector("button")!,group=panel.querySelectorAll("div")[1];
 for(const t of roster)select.add(new Option(names[t],t));select.add(new Option("Full line-up","all"));
 let i=0,f=0,auto=true,q:Controls={},last=performance.now();
 function toggle(a:boolean){auto=a;play.textContent=a?"Pause":"Run cycle"}
 function change(){
   i=select.selectedIndex;group.replaceChildren();offset=0;zoom=1;f=0;toggle(i<6);
   play.hidden=i===6;if(i===6)return;
   q=demonstration(roster[i],f);
   for(const [key,joint] of Object.entries(joints[roster[i]])){
     const el=document.createElement("label");el.style.cssText="display:block;font-size:12px;margin:6px 0";
     el.textContent=joint.label;
     const s=document.createElement("input");s.type="range";s.min="0";s.max="1";s.step=".001";s.name=key;
     s.style.cssText="width:100%;display:block;accent-color:#ffc05a";
     s.oninput=()=>{toggle(false);q[key]=s.valueAsNumber};el.append(s);group.append(el);
   }
 }
 select.onchange=change;change();play.onclick=()=>toggle(!auto);
 canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId);
 canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))offset+=e.movementX*.008};
 canvas.onwheel=e=>{zoom=Math.max(.62,Math.min(2.2,zoom*Math.exp(e.deltaY*.001)))};
 function frame(now:number){
   if(auto){
     f=(f+Math.min(100,now-last)/8000)%1;q=demonstration(roster[i],f);
     group.querySelectorAll("input").forEach(s=>s.valueAsNumber=q[s.name]);
   }
   last=now;shot(i,f,true,q);requestAnimationFrame(frame);
 }
 requestAnimationFrame(frame);
}
