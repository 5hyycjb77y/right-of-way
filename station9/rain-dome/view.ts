import * as T from "three";
import {sceneryBytes} from "../../web/scenery-src";
import {isTouchViewport} from "../../web/viewport";
import {CENTRE,choose,layer,materials,open} from "./dome-pack";
import {contacts} from "./dome-contacts";
import {prepareDome,selectDome} from "./cull";
import {bind,apron} from "./state";

const data=async(name:string)=>open(await sceneryBytes("dome/dome-"+name+".bin"));
export async function commission(){
 const mats=materials(),root=new T.Group();
 root.name="Astrodome · slice 56";root.position.set(CENTRE.x,0,-CENTRE.y);
 const groups=new Map<string,ReturnType<typeof prepareDome>>(),pending=new Set<string>();
 const load=async(name:string)=>{
  if(groups.has(name)||pending.has(name))return;
  pending.add(name);
  const g=layer(await data(name),mats);
  g.visible=false;groups.set(name,prepareDome(g));root.add(g);pending.delete(name);
 };
 await Promise.all([data("contacts").then(raw=>bind(contacts(raw))),load("1-outside-far"),load("2-bowl")]);
 // The existing flat ground stops at the bowl. Fill the four corners
 // while leaving a 13.4 m slot through the east side for the truck ramp.
 const pts:number[]=[];
 for(let i=0;i<512;i++){
  const pair=(j:number)=>{
   const a=j*Math.PI/256,c=Math.cos(a),s=Math.sin(a),r=110/Math.max(Math.abs(c),Math.abs(s));
   return [[106*c,-.01,-106*s],[r*c,-.01,-r*s]];
  };
  const [a,b]=pair(i),[c,d]=pair(i+1);
  if(a[0]>100&&Math.min(Math.abs(a[2]),Math.abs(c[2]))<6.7)continue;
  pts.push(...a,...b,...c,...c,...b,...d);
 }
 const patch=(v:number[],color:number)=>{
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(v,3));g.computeVertexNormals();
  root.add(new T.Mesh(g,new T.MeshLambertMaterial({color,side:T.DoubleSide})));
 };
 patch(pts,0x96a982);
 const p=(x:number,s:number)=>[x,apron(x)+.002,6.7*s];
 patch([...p(151,1),...p(166,1),...p(151,-1),...p(151,-1),...p(166,1),...p(166,-1)],0x616668);
 // Tangent service drive from the amber road, clear of the rail siding.
 const way=[...Array.from({length:25},(_,i)=>i*Math.PI/48),Math.PI/2];
 const lane=(left:number,right:number,z:number,col:number)=>{
  const v:number[]=[];
  function pos(i:number,d:number){
   const a=way[i],r=15+d;
   return [166+r*Math.sin(a),z,i===25?-65:r*Math.cos(a)-15];
  }
  for(let i=0;i<25;i++){
   const a=pos(i,left),b=pos(i,right),c=pos(i+1,left),d=pos(i+1,right);
   v.push(...a,...b,...c,...c,...b,...d);
  }
  patch(v,col);
 };
 lane(-6.7,6.7,.003,0x505960);
 for(const s of [-1,1])lane(6.24*s,6.37*s,.017,0xe9e3cd);
 const floor=new T.Mesh(new T.BoxGeometry(220,.3,220),new T.MeshLambertMaterial({color:0x403c39}));
 floor.position.y=-7.65;root.add(floor);
 let last={r:0,inside:false,visible:[] as string[],drawn:0,total:0};
 return {
  mount(scene:T.Scene){
   scene.add(root);
   const previous=scene.onBeforeRender;
   scene.onBeforeRender=function(...args){
    previous.apply(this,args);
    const camera=args[2],p=camera.position,r=Math.hypot(p.x-root.position.x,p.z-root.position.z);
    const phone=isTouchViewport(),want=choose(r,p.y,phone),inside=r<109&&p.y<60;
    if(r<525){void load("3-chairs-far");void load("4-roof-steel-far")}
    if(!phone&&r<240)void load("1-outside");
    if(!phone&&r<128){void load("3-chairs");void load("4-roof-steel")}
    const visible:string[]=[];
    function use(name:string,lod:"near"|"far"|"off"){
     if(lod!=="off")visible.push(lod==="near"&&groups.has(name)?name:name+"-far");
    }
    use("1-outside",want.outside);use("3-chairs",want.chairs);use("4-roof-steel",want.roof);
    if(want.bowl)visible.push("2-bowl");
    for(const [name,g] of groups)g.root.visible=visible.includes(name);
    const shown=[...groups.values()].filter(g=>g.root.visible);
    selectDome(shown,camera,root,inside);
    let drawn=0,total=0;
    for(const g of shown)for(const i of g.items){drawn+=i.o.count;total+=i.n}
    last={r,inside,visible,drawn,total};
   };
  },
  state:()=>({...last,pending:[...pending]})
 };
}
