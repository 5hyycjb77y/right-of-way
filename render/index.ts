import * as THREE from "three";
import { SurfaceDecalRenderer } from "../../../moves-answer/packages/bim-viewer-3d/src/surface-decals";
import { PlanarReflectionController } from "../../../moves-answer/packages/bim-viewer-3d/src/planar-reflections";
import { RealisticPostProcessBackend, DEFAULT_REALISTIC_RENDER_STYLE } from "../../../moves-answer/packages/bim-viewer-3d/src/realistic-pipeline";
import { updateDeviceGpuProfile, type DeviceTier } from "../../../moves-answer/packages/bim-viewer-3d/src/device-profile";
import type { ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import type { ViewAtmosphere } from "../../../moves-answer/packages/bim-kernel/src/view-atmosphere";
import { sampleCameraPath, type CameraPath } from "../../../moves-answer/packages/bim-kernel/src/camera-path";
import { APRON,buildYardMeshes } from "./yard";
import { yardMaterials } from "./materials";
import {yardLight} from "./yard-light";
import { YardLights, nightMix, type Fixture } from "./lights";
import { effect,audit } from "./provenance";
import { GpuFrameTimer,Quality,profile,tiers } from "./quality";
import { MACHINE_SPECS as MACHINES } from "../machines/spec";
import * as probe from "./bench";
export { machine,effect,retire } from "./provenance";
export { foamWall } from "./yard";
export {probe};

const query=new URLSearchParams(location.search);
const style={...DEFAULT_REALISTIC_RENDER_STYLE,postProcess:{...DEFAULT_REALISTIC_RENDER_STYLE.postProcess,
  aoIntensity:.48,bloomStrength:.105,bloomThreshold:1.65}};
export function detectedTier(renderer:string,measuredTier:DeviceTier):DeviceTier {
  // WebGL doesn't expose fanless vs cooled Apple GPUs. Keep the full M-series
  // conservative until the frame timer proves the device has headroom.
  return /apple\s+m[1-5](?:\s+(?:pro|max|ultra))?/i.test(renderer)?"constrained":measuredTier;
}
const path:CameraPath={id:"row-gfx",name:"Shift change",loop:false,fps:30,keyframes:
  [18.25,21].map((hour,i)=>({timeSec:i*18,fovDeg:72,eyeMm:{x:0,y:0,z:2600},targetMm:{x:20000,y:0,z:2600},
  atmosphere:{localTimeHours:hour}}))};

export function setup(r:THREE.WebGLRenderer,scene:THREE.Scene,model:ModelState,fixtures?:Fixture[],preset?:DeviceTier,siteScale:"crossdock"|"works"="crossdock") {
  const gl=r.getContext(), ext=gl.getExtension("WEBGL_debug_renderer_info");
  const gpu=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):"";
  const measured=updateDeviceGpuProfile({renderer:gpu,isSoftwareGpu:/swiftshader|llvmpipe|mesa offscreen|microsoft basic render|software/i.test(gpu),maxTextureSize:r.capabilities.maxTextureSize});
  const detected={...measured,tier:detectedTier(gpu,measured.tier)};
  const forced=preset??tiers.find(t=>t===query.get("tier"));
  const quality=new Quality(forced??detected.tier,Boolean(forced));
  const gpuTimer=new GpuFrameTimer(gl);
  const materials=yardMaterials(), yard=buildYardMeshes(model,materials);
  const decals=new SurfaceDecalRenderer(), mirror=new PlanarReflectionController();
  const site=model.elements.site;
  if (site?.kind==="site") decals.sync(site.visualContext?.decals);
  const useBake=siteScale==="works"&&query.get("lightmaps")!=="off";
  const baked=yardLight(r,useBake);
  const lightCheck=query.has("test")&&query.has("bench")&&query.has("lightcheck");
  if(lightCheck)(window as any).lightProbe=async()=>{
    await baked.ready;
    const sun:number[][]=[];
    scene.traverse(o=>{if(o instanceof THREE.DirectionalLight&&o.visible)sun.push(o.position.clone().sub(o.target.position).normalize().toArray())});
    return {...baked.info,sun,audit:audit(scene,model,MACHINES).unmapped,gl:r.getContext().getError()};
  };
  const lights=new YardLights(r,scene,fixtures,siteScale,useBake);
  const post=new RealisticPostProcessBackend(r,scene);
  scene.add(yard,decals.group,mirror.group);
  const apron=yard.children.find(o=>o.userData.elementId===APRON);
  if (apron) Object.assign(apron.userData,{planarReflection:true,planarReflectionNormal:{x:0,y:1,z:0},
    planarReflectionOpacity:.43,planarReflectionRoughness:.28});
  const openBreakers=new Set(query.getAll("open"));
  const initialRain=query.get("rain")==="1";
  let rain=initialRain,wetUntil=0,elapsed=0,previous=0,views=0;
  let atmosphere:ViewAtmosphere | undefined, config=profile(quality.tier,2);
  let mirrorReady=false,wet=false;
  const decalTextures=new Map<THREE.MeshStandardMaterial,THREE.DataTexture>();
  for(const child of decals.group.children) {
    const mat=(child as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>).material;
    if(mat.map instanceof THREE.DataTexture) decalTextures.set(mat,mat.map);
  }
  function decalResolution(px:number) {
    for (const [mat,original] of decalTextures) {
      if(mat.map!==original) mat.map?.dispose();
      const {width,height,data}=original.image;
      if (!data || width<=px) {mat.map=original;continue;}
      const pixels=new Uint8Array(px*px*4);
      for(let y=0;y<px;y++) for(let x=0;x<px;x++) {
        const i=(Math.floor(y*height/px)*width+Math.floor(x*width/px))*4;
        pixels.set(data.subarray(i,i+4),(y*px+x)*4);
      }
      const t=new THREE.DataTexture(pixels,px,px);
      t.colorSpace=original.colorSpace; t.magFilter=t.minFilter=THREE.LinearFilter; t.needsUpdate=true;
      mat.map=t;
    }
  }
  function configure(count:number) {
    config=profile(quality.tier,count); views=count;
    r.setDrawingBufferSize(r.domElement.clientWidth,r.domElement.clientHeight,Math.min(devicePixelRatio,config.dpr));
    r.shadowMap.enabled=config.shadow>0;
    r.shadowMap.autoUpdate=false;
    decalResolution(config.decal);
    if (config.reflection) {
      mirror.setResolution(config.reflection); mirror.syncFromRoot(scene);
      for(const o of mirror.group.children) effect(o,"wet-apron");
      mirrorReady=mirror.group.children.length>0;
    } else if (mirrorReady) {mirror.syncFromRoot(new THREE.Group()); mirrorReady=false;}
    if (!config.post && (quality.tier!=="workstation" || quality.pressure())) post.resize(1,1,1);
    quality.reset();
  }
  function update(cam:THREE.PerspectiveCamera) {
    const a=atmosphere??(query.has("night")?{lightingPreset:"night" as const}:sampleCameraPath(path,Math.min(18,elapsed)).atmosphere!);
    if(useBake)baked.sync(yard,scene.getObjectByName("saved-model-extras") as THREE.Group|undefined,1-nightMix(a));
    lights.update(cam,config,a,openBreakers);
    const sky=scene.getObjectByName("realistic-physical-sky");
    if(sky) effect(sky,"sky");
    wet=rain || elapsed<wetUntil;
    materials.asphalt.roughness=wet ? .51 : .93;
    mirror.setEnabled(wet && mirrorReady);
  }
  const hitches:number[]=[];
  function frame(now:number,count:number,flashing:boolean) {
    const ms=previous?now-previous:0; previous=now;
    if(ms>50) hitches.push(ms);
    elapsed+=Math.min(ms,100)/1000;
    quality.sample(gpuTimer.poll(),flashing,quality.pressure(),ms);
    if(count!==views||quality.tier!==config.tier||Math.abs(r.domElement.width-r.domElement.clientWidth*r.getPixelRatio())>1||Math.abs(r.domElement.height-r.domElement.clientHeight*r.getPixelRatio())>1) configure(count);
  }
  const beginFrame=()=>gpuTimer.begin();
  const endFrame=()=>gpuTimer.end();
  function draw(cam:THREE.PerspectiveCamera,k:number,width:number,height:number) {
    if(lightCheck){
      const shot=(window as any).lightCamera as number[]|undefined;
      if(shot?.length===7&&shot.every(Number.isFinite)){
        cam.position.set(shot[0],shot[2],-shot[1]);cam.lookAt(shot[3],shot[5],-shot[4]);
        cam.fov=shot[6];cam.updateProjectionMatrix();
      }
    }
    if(k===0) {
      update(cam);
      r.shadowMap.needsUpdate=config.shadow>0;
      if(mirror.isEnabled()) {
        r.setScissorTest(false);
        mirror.render(r,scene,cam);
      }
    }
    r.setViewport(k*width,0,width,height); r.setScissor(k*width,0,width,height);
    r.setScissorTest(views>1);
    if(config.post) post.render({renderer:r,scene,camera:cam,width,height,pixelRatio:r.getPixelRatio(),style,quality:"high",dirty:true});
    else r.render(scene,cam);
  }
  async function warm(cameras:THREE.PerspectiveCamera[],count:number,foamMap:THREE.Texture) {
    const cam=cameras[0]!;
    configure(count);
    const width=r.domElement.clientWidth/count,height=r.domElement.clientHeight;
    // Paint a live direct view before paying for the workstation composer.
    // Hosts place the cameras first. Nothing advances the match until warm-up ends.
    const saved=atmosphere;
    update(cam);
    const variants=new THREE.Group();
    // Compile the late-created spray and laser variants off-scene, reusing
    // existing buffers. They never enter the yard or a render pass.
    for (const material of [
      new THREE.MeshStandardMaterial({map:foamMap,transparent:true}),
      new THREE.MeshStandardMaterial({emissive:0x403a28}),
      new THREE.MeshBasicMaterial({transparent:true,blending:THREE.AdditiveBlending,depthWrite:false})
    ]) variants.add(new THREE.Mesh((yard.children[0] as THREE.Mesh).geometry,material));
    const compile=async (objects:THREE.Object3D)=>{
      if (r.extensions.has("KHR_parallel_shader_compile")) await r.compileAsync(objects,cam,scene);
      else r.compile(objects,cam,scene);
    };
    await compile(scene);
    r.setScissorTest(count>1); mirror.group.visible=false; r.shadowMap.needsUpdate=config.shadow>0;
    for (let i=0;i<count;i++) {
      r.setViewport(i*width,0,width,height); r.setScissor(i*width,0,width,height);
      r.render(scene,cameras[i]!);
    }
    probe.lit();
    await new Promise(requestAnimationFrame);
    await compile(variants);
    // Keep programs resident until the play session ends.
    warmMaterials.push(...variants.children.map(o=>(o as THREE.Mesh<THREE.BufferGeometry,THREE.Material>).material));
    // Watch starts with two cameras. Warm the solo pipeline off-screen too,
    // otherwise switching modes can stall on GTAO, CSM and bloom compilation.
    if(count>1 && quality.tier==="workstation" && !quality.pressure()) {
      const multi=config;
      config=profile(quality.tier,1);
      update(cam);
      r.setScissorTest(false); r.shadowMap.needsUpdate=true;
      post.renderToOffscreenTexture({renderer:r,scene,camera:cam,width:width*count,height,
        pixelRatio:Math.min(devicePixelRatio,config.dpr),style,quality:"high",dirty:true},true);
      config=multi;
    }
    atmosphere={lightingPreset:"night"}; update(cam);
    atmosphere=saved;
    for (let i=0;i<count;i++) draw(cameras[i]!,i,width,height);
    await new Promise(requestAnimationFrame);
  }
  function stats(world:ModelState) {
    return {...config,lightmaps:baked.info,detected:detected.tier,wet,lamps:lights.states(),reflections:mirror.group.visible?mirror.group.children.length:0,
      ...audit(scene,world,MACHINES),hitchesOver50:hitches.length,worstMs:hitches.length?Math.max(...hitches):0};
  }
  const warmMaterials:THREE.Material[]=[];
  function dispose() {
    baked.dispose();gpuTimer.dispose();
    for(const m of warmMaterials) m.dispose();
    lights.dispose(); mirror.dispose(); post.dispose();
    for(const [mat,original] of decalTextures) if(mat.map!==original) mat.map?.dispose();
    decals.dispose();
    scene.remove(yard,decals.group,mirror.group);
    const owned=new Set<THREE.Material>(Object.values(materials));
    yard.traverse(o=>{if(o instanceof THREE.Mesh) {o.geometry.dispose();owned.add(o.material);}});
    materials.fence.map?.dispose();materials.steel.map?.dispose();
    for(const m of owned) m.dispose();
    r.shadowMap.autoUpdate=true;
  }
  return {warm,frame,draw,stats,dispose,openBreakers,beginFrame,endFrame,setAtmosphere:(a?:ViewAtmosphere)=>{atmosphere=a;},
    setRain:(value:boolean)=>{rain=value;},washout:()=>{wetUntil=elapsed+12;}};
}
