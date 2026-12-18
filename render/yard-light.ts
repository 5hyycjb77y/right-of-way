import * as T from "three";
import payload from "./yard-bake/data.json";

// Blender (east, north, up) sunlight travels along (-16,15,-22).
// Three's light position is the opposite ray expressed in east, up, south.
export const worksSun=new T.Vector3(16,22,15).normalize();
const edge=2048,layers=5;
const excluded=/^(d10-|d11-|d13-|d14-|d15-|d16-|d17-|d18-|forge-|works-mixer-|wl-[we]$)|crossing-arm|bay-leaf|door-leaf|bay-.*-leaf/i;
type Atlas={map:T.DataArrayTexture;faces:Map<string,Float32Array>};
type Hook=T.Material["onBeforeCompile"];
const hooks=new WeakMap<T.Material,{apply:Hook;wrapper?:Hook;tag:string}>();

// CSM replaces onBeforeCompile when its cascades are installed or rebuilt.
// Compose the static pass afterwards, preserving Three's uniform registration.
export function keepYardLight(m:T.Material){
 const h=hooks.get(m);
 if(!h||h.wrapper===m.onBeforeCompile)return;
 const previous=m.onBeforeCompile;
 h.wrapper=function(shader,r){previous.call(m,shader,r);h.apply.call(m,shader,r)};
 m.onBeforeCompile=h.wrapper;
 m.customProgramCacheKey=()=>h.tag;
 m.needsUpdate=true;
}
async function inflate(lines:string[]){
 const str=atob(lines.join("")),data=new Uint8Array(str.length);
 for(let i=0;i<str.length;i++)data[i]=str.charCodeAt(i);
 return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer();
}
const corner=(x:number,y:number,z:number)=>Math.fround(x)+","+Math.fround(y)+","+Math.fround(z);
async function load():Promise<Atlas>{
 // Sample raw linear bytes. No browser image decoder, ICC, transfer function,
 // canvas alpha, or implicit Y inversion anywhere between bake and GPU.
 const buffer=new Uint8Array(edge*edge*layers*2);
 if(payload.tiles.length!==layers)throw Error("Tile count");
 for(let k=0;k<layers;k++){
   const plane=new Uint8Array(await inflate(payload.tiles[k]));
   if(plane.length!==edge*edge*2)throw Error("Tile length");
   buffer.set(plane,plane.length*k);
 }
 const faces=new Map<string,Float32Array>(),layout=new Float32Array(await inflate(payload.layout));
 if(layout.length!==8200*16)throw Error("Chart count");
 for(let i=0;i<layout.length;i+=16){
   const f=layout.subarray(i,i+16);
   const key=corner(f[0],f[1],f[2])+"|"+corner(f[3],f[4],f[5])+"|"+corner(f[6],f[7],f[8]);
   faces.set(key,f);
 }
 const map=new T.DataArrayTexture(buffer,edge,edge,layers);
 map.format=T.RGFormat;map.type=T.UnsignedByteType;map.colorSpace=T.NoColorSpace;
 map.minFilter=map.magFilter=T.LinearFilter;map.generateMipmaps=false;
 map.flipY=false;map.premultiplyAlpha=false;map.needsUpdate=true;
 return {map,faces};
}
let shared:Promise<Atlas>|undefined,users=0;
// Align each face by its three exact exported float positions. Only cyclic
// permutations are admissible. A changed or newly created face stays live.
function chart(faces:Atlas["faces"],p:T.Vector3[],out:Float32Array,start:number){
 const k=p.map(v=>corner(v.x,v.y,v.z));
 for(let j=0;j<3;j++){
   const f=faces.get(k[j]+"|"+k[(j+1)%3]+"|"+k[(j+2)%3]);
   if(!f)continue;
   const n=new T.Triangle(p[0],p[1],p[2]).getNormal(new T.Vector3());
   const incidence=Math.max(0,n.dot(worksSun));
   for(let i=0;i<3;i++)out.set([f[9+2*i],f[10+2*i],f[15]+1,incidence],start+4*((i+j)%3));
   return true;
 }
 return false;
}
type Count={matched:number;missed:number;excluded:number;instances:number};
function decorate(mat:T.MeshStandardMaterial,atlas:Atlas,strength:{value:number},lookup?:T.DataTexture){
 const tag=lookup?"yard-rg8-instances":"yard-rg8";
 if(lookup)mat.addEventListener("dispose",()=>lookup.dispose());
 hooks.set(mat,{tag,apply(shader){
   shader.uniforms.worksMaps={value:atlas.map};shader.uniforms.worksLight=strength;
   if(lookup)shader.uniforms.worksUV={value:lookup};
   const declaration=lookup?"uniform highp sampler2D worksUV;":"attribute vec4 yardChart;";
   const fetch=lookup?`int address=gl_InstanceID * 36 + gl_VertexID;
     vYard=texelFetch(worksUV,ivec2(address%256,address/256),0);`:"vYard=yardChart;";
   shader.vertexShader=declaration+"\nvarying vec4 vYard;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n"+fetch);
   shader.fragmentShader=`uniform highp sampler2DArray worksMaps;
     uniform float worksLight;
     varying vec4 vYard;
   `+shader.fragmentShader.replace("#include <lights_fragment_end>",`#include <lights_fragment_end>
     if (vYard.z>0.5 && worksLight>0.0) {
       vec2 rg=texture(worksMaps,vec3(vYard.xy,vYard.z-1.0)).rg;
       // Black chart padding is unassigned. Retain the live result there.
       if(max(rg.r,rg.g)>0.001) {
         float ao=rg.r;
         float combined=0.35*ao+0.65*rg.g;
         // Cycles DIRECT includes the 0.05 world and the face cosine.
         // Recover visibility before multiplying live shadowed sunlight.
         float lit=clamp((rg.g-0.05*ao)/max(vYard.w,0.045),0.0,1.0);
         float key=mix(1.0,lit,smoothstep(0.01,0.065,vYard.w)*worksLight);
         float bounce=combined/max(0.35+0.65*(0.05+vYard.w),0.01);
         float fill=mix(1.0,clamp(0.76*ao+0.24*bounce,0.14,1.0),worksLight);
         reflectedLight.directDiffuse*=key;
         reflectedLight.directSpecular*=key;
         reflectedLight.indirectDiffuse*=fill;
         reflectedLight.indirectSpecular*=mix(1.0,fill,0.78);
       }
     }`);
 }});
 keepYardLight(mat);
}
// Unroll indexed corners in place in the draw order. The identity index keeps
// triangleOwner, UV0, normals, picking, instancing and the draw count intact.
function bind(root:T.Group,atlas:Atlas,strength:{value:number},yard:boolean){
 const count:Count={matched:0,missed:0,excluded:0,instances:0};
 const corners=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
 for(const obj of root.children){
   if(!(obj instanceof T.Mesh)||!(obj.material instanceof T.MeshStandardMaterial))continue;
   const inst=obj instanceof T.InstancedMesh;
   const geom=obj.geometry as T.BufferGeometry;
   const size=geom.index?.count??geom.attributes.position.count;
   if(!yard&&excluded.test(obj.userData.elementId??obj.name)){
     // This live 150 mm steel pad tops out at exactly the apron elevation.
     // Bias only its depth test. Neither surface moves or changes UVs.
     if(obj.userData.elementId==="forge-pad"){
       const mat=obj.material.clone();
       obj.material=mat;
       mat.polygonOffset=true;mat.polygonOffsetUnits=-4;
       // The Works writes its own logarithmic depth, bypassing fixed bias.
       hooks.set(mat,{tag:"works-steel-pad",apply(shader){
         shader.fragmentShader=shader.fragmentShader.replace("#include <logdepthbuf_fragment>",
           `#include <logdepthbuf_fragment>
           #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
             gl_FragDepth=max(0.0,gl_FragDepth-0.000008);
           #endif`);
       }});
       keepYardLight(mat);
     }
     count.excluded+=size/3;continue;
   }
   if(inst&&size!==36)continue; // Only unit boxes are instanced in the Works.
   const n=inst?obj.count:1;
   if(!n)continue;
   const len=n*size,buf=new Float32Array((inst?Math.ceil(len/256)*256:len)*4);
   obj.updateMatrix();
   const local=new T.Matrix4(),m=new T.Matrix4();
   let hits=0;
   for(let j=0;j<n;j++){
     m.copy(obj.matrix);
     if(inst){
       if(excluded.test(obj.userData.owners[j])){count.excluded+=size/3;continue}
       obj.getMatrixAt(j,local);m.multiply(local);
     }
     for(let i=0;i<size;i+=3){
       for(let c=0;c<3;c++)corners[c].fromBufferAttribute(geom.attributes.position,geom.index?.getX(i+c)??i+c).applyMatrix4(m);
       if(chart(atlas.faces,corners,buf,(j*size+i)*4)){hits++;count.matched++}
       else count.missed++;
     }
   }
   if(!hits)continue;
   const g=geom.index?geom.toNonIndexed():geom.clone();
   g.setIndex(Array.from({length:size},(_,i)=>i));
   let table:T.DataTexture|undefined;
   if(inst){
     count.instances+=n;
     table=new T.DataTexture(buf,256,buf.length/1024,T.RGBAFormat,T.FloatType);
     table.needsUpdate=true;
   }else g.setAttribute("yardChart",new T.BufferAttribute(buf,4));
   obj.geometry=g;geom.dispose();
   // Isolate uniforms from any live object sharing this finish.
   const mat=obj.material.clone();
   obj.material=mat;decorate(mat,atlas,strength,table);
 }
 return count;
}
export function yardLight(r:T.WebGLRenderer,enabled:boolean){
 const strength={value:1};
 let atlas:Atlas|undefined,closed=false,lastYard:T.Group|undefined,lastModel:T.Group|undefined;
 const info={state:"off",yard:undefined as Count|undefined,model:undefined as Count|undefined};
 const requested=enabled&&r.capabilities.maxTextureSize>=edge&&typeof DecompressionStream!=="undefined";
 if(requested){users++;info.state="loading"}
 const ready=requested?(shared??=load()).then(a=>{
   if(!closed){atlas=a;info.state="ready"}
 }).catch(e=>{info.state="fallback";console.warn("Works lightmaps unavailable",e)}):Promise.resolve();
 return {info,ready,
   sync(yard:T.Group,model?:T.Group,daylight=1){
     strength.value=daylight;
     if(!atlas||closed)return;
     if(yard!==lastYard){info.yard=bind(yard,atlas,strength,true);lastYard=yard}
     if(model&&model!==lastModel){info.model=bind(model,atlas,strength,false);lastModel=model}
   },
   dispose(){
     if(closed)return;
     closed=true;atlas=undefined;
     if(requested&&--users===0){void shared?.then(a=>a.map.dispose(),()=>{});shared=undefined}
   }};
}
