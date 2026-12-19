import * as THREE from "three";
import type { ViewAtmosphere } from "../../../moves-answer/packages/bim-kernel/src/view-atmosphere";
import { PhysicalSkyController, DEFAULT_REALISTIC_RENDER_STYLE } from "../../../moves-answer/packages/bim-viewer-3d/src/realistic-pipeline";
import { SCENE_LIGHTING_PRESETS as presets, type SceneLightEmitter } from "../../../moves-answer/packages/bim-viewer-3d/src/scene-lighting";
import { SunCsmController } from "../../../moves-answer/packages/bim-viewer-3d/src/csm-shadows";
import { buildIesSpotTexture } from "../../../moves-answer/packages/bim-viewer-3d/src/ies-cookie";
import {worksSun,keepYardLight,yardLightVersion} from "./yard-light";
import type { Profile } from "./quality";

// D4/D5 adapter. The demo yard has no luminaire or electrical records. These
// are explicitly visual fixtures, never a glare or illuminance verdict.
export type Fixture=SceneLightEmitter & {circuit:string};
export const demoFixtures:Fixture[]=[[-1,1],[1,-1],[1,1],[-1,-1]].map(([x,y],i)=>{
  const warm=i<2, cd=warm?8900:10200;
  return {id:["north-flood","south-flood","east-led","west-led"][i]!,
    circuit:warm?"yard-flood":"yard-led", positionMm:[x*43000,y*30000,18500],
    direction:[-x*.69,-y*.52,-.5],intensityCandela:cd,lumens:cd*1.2,
    beamAngleDeg:78,penumbra:.56,rangeMm:83000,colorHex:warm?0xffad54:0xb2d9ff,
    apertureMm:[1200,450],candelaCurve:[1,.98,.87,.64,.32,.09,.02,0,0,0],
    activeInBlackout:i===3,blackoutScale:.18,blackout90MinScale:.08};
});
export function candela(f:Fixture,open:ReadonlySet<string>,blackout=false) {
  if (blackout || open.has(f.circuit)) return f.activeInBlackout?f.intensityCandela*(f.blackoutScale??1):0;
  return f.activeInNormal===false || f.emitterRole==="emergency_only"?0:f.intensityCandela;
}
export function nightMix(a:ViewAtmosphere) {
  if (a.lightingPreset==="night_blackout") return 1;
  if (a.localTimeHours==null) return a.lightingPreset==="night"?1:0;
  return a.localTimeHours<6?1:THREE.MathUtils.smoothstep(a.localTimeHours,18,21);
}
export class YardLights {
  private sky=new PhysicalSkyController();
  private csm=new SunCsmController();
  private wasCsm=false;
  private csmPatched=new WeakSet<THREE.Material>();
  private lastCsmStamp="";
  private readonly palettes=new WeakMap<THREE.Material,THREE.Material["onBeforeCompile"]>();
  private sun=new THREE.DirectionalLight();
  private hemi=new THREE.HemisphereLight();
  private lamps:THREE.SpotLight[]=[];
  private background=new THREE.Color();
  private tint=new THREE.Color();
  private previous="";
  private dome?:THREE.ShaderMaterial;
  private readonly day:typeof presets.noon;
  constructor(private renderer:THREE.WebGLRenderer,private scene:THREE.Scene,private fixtures=demoFixtures,private siteScale:"crossdock"|"works"="crossdock",private aligned=false) {
    this.day=aligned?{...presets.noon,
      sunAzimuthDeg:THREE.MathUtils.radToDeg(Math.atan2(worksSun.z,worksSun.x)),
      sunElevationDeg:THREE.MathUtils.radToDeg(Math.asin(worksSun.y))
    }:siteScale==="works"?presets.noon:presets.evening;
    this.scene.add(this.sun,this.sun.target,this.hemi);
    this.scene.background=this.background;
    // The Works is 800 × 600 m. Use a long blue haze across its site view;
    // keep Crossdock's compact night look and local depth cues intact.
    this.scene.fog=siteScale==="works"?new THREE.Fog(this.background,620,2200):new THREE.Fog(this.background,44,145);
    Object.assign(this.sun.shadow.camera,{left:-58,right:58,top:49,bottom:-49,near:.5,far:210});
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.bias=-.00045; this.sun.shadow.normalBias=.06;
    for (const f of fixtures) {
      const l=new THREE.SpotLight(f.colorHex,0,f.rangeMm/1000,f.beamAngleDeg*Math.PI/360,f.penumbra,2);
      l.name=f.id;
      const [x,y,z]=f.positionMm,[dx,dy,dz]=f.direction;
      l.position.set(x/1000,z/1000,-y/1000);
      l.target.position.set(dx,dz,-dy).normalize().multiplyScalar(35).add(l.position);
      l.map=buildIesSpotTexture(f.beamAngleDeg,f.penumbra,f.candelaCurve);
      l.shadow.mapSize.set(512,512); l.shadow.normalBias=.05;
      this.lamps.push(l); scene.add(l,l.target);
    }
  }
  update(cam:THREE.PerspectiveCamera,q:Profile,a:ViewAtmosphere,open:ReadonlySet<string>,sceneVersion=0) {
    const all=a.lightingPreset==="night_blackout" || (this.fixtures.length>0 && this.fixtures.every(f=>open.has(f.circuit)));
    const t=all?1:nightMix(a);
    const day=this.day, night=all?presets.night_blackout:presets.night;
    const cfg=t===1?night:day;
    // Never generate a fresh PMREM per sampled frame. One environment per endpoint.
    if (this.previous!==cfg.preset) {
      this.sky.sync(this.renderer,this.scene,cfg,DEFAULT_REALISTIC_RENDER_STYLE);
      const sky=this.scene.getObjectByName("realistic-physical-sky");
      if (sky instanceof THREE.Mesh && !this.dome) {
        const material:THREE.ShaderMaterial=sky.material;
        material.transparent=true;
        material.blending=THREE.CustomBlending;
        material.blendSrc=THREE.ConstantAlphaFactor;
        material.blendDst=THREE.OneMinusConstantAlphaFactor;
        this.dome=material;
      }
      this.previous=cfg.preset;
    }
    if (this.dome) this.dome.blendAlpha=1-t;
    this.scene.environmentIntensity=THREE.MathUtils.lerp(day.envIntensity,night.envIntensity,t)*.65;
    const mix=(c:THREE.Color,u:number,v:number)=>c.setHex(u).lerp(this.tint.setHex(v),t);
    mix(this.background,day.backgroundHex,night.backgroundHex);
    (this.scene.fog as THREE.Fog).color.copy(this.background);
    mix(this.hemi.color,day.hemiSkyHex,night.hemiSkyHex);
    mix(this.hemi.groundColor,day.hemiGroundHex,night.hemiGroundHex);
    this.hemi.intensity=THREE.MathUtils.lerp(day.hemiIntensity,night.hemiIntensity,t)*2.6;
    this.renderer.toneMappingExposure=1.08*cfg.exposure*2**(a.exposureOffset??0);
    mix(this.sun.color,day.sunColorHex,night.sunColorHex);
    if(this.aligned)this.sun.position.copy(worksSun).multiplyScalar(98);
    else if(this.siteScale==="works")this.sun.position.set(-280,620,340);
    else this.sun.position.set(-55,18+44*t,33);
    const intensity=THREE.MathUtils.lerp(day.sunIntensity,night.sunIntensity,t)*1.6;
    this.lamps.forEach((lamp,i)=>{
      lamp.intensity=candela(this.fixtures[i]!,open,all)*(a.emitterDimmer??1);
      // Keep the light count stable during a switch to avoid new programs.
      lamp.castShadow=i<q.spots;
    });
    cam.updateMatrixWorld();
    const active=this.csm.sync({enabled:q.cascades>0 && this.renderer.capabilities.maxTextures>=16,
      scene:this.scene,camera:cam,cascades:q.cascades,maxFarM:q.shadowDistance,shadowMapSize:q.shadow,
      sunDirection:this.sun.position,sunColorHex:this.sun.color.getHex(),sunIntensity:intensity});
    // A non-cascaded Works shadow frustum follows the camera in local metres.
    // CSM takes a direction, so place the legacy target only after sync.
    if(this.aligned&&!active){
      cam.getWorldDirection(this.sun.target.position).multiplyScalar(16).add(cam.position);
      this.sun.position.add(this.sun.target.position);
    }
    this.sun.visible=!active; this.sun.castShadow=!active && q.shadow>0;
    this.sun.intensity=intensity;
    if (q.shadow && this.sun.shadow.mapSize.width!==q.shadow) {
      this.sun.shadow.map?.dispose(); this.sun.shadow.map=null;
      this.sun.shadow.mapSize.set(q.shadow,q.shadow);
    }
    // CSM.dispose removes onBeforeCompile on a quality downgrade.
    if(!active&&this.wasCsm){
      this.csmPatched=new WeakSet();
      this.lastCsmStamp="";
      if(this.aligned)this.scene.traverse(o=>{
        if(o instanceof THREE.Mesh&&o.material instanceof THREE.MeshStandardMaterial)keepYardLight(o.material);
      });
    }
    const enteredCsm=active&&!this.wasCsm;
    this.wasCsm=active;
    if(active){
      const stamp=sceneVersion+":"+this.scene.children.length+":"+yardLightVersion();
      if(enteredCsm||stamp!==this.lastCsmStamp){
        this.lastCsmStamp=stamp;
        this.scene.traverse(o=>{
          if (!(o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial))return;
          const m=o.material;
          if(!enteredCsm&&this.csmPatched.has(m))return;
          // Install both shader customizations before WebGL compiles the first
          // program. Replacing the callback after the first draw would reuse
          // a cached program without the avatar's region palette.
          if(!this.palettes.has(m)&&m.customProgramCacheKey()==="row-crew-palette-v2")
            this.palettes.set(m,m.onBeforeCompile);
          const previous=m.onBeforeCompile;
          this.csm.setupMaterial(m);
          keepYardLight(m);
          const palette=this.palettes.get(m);
          if(palette&&m.onBeforeCompile!==previous){
            const shadow=m.onBeforeCompile;
            m.onBeforeCompile=(shader,r)=>{shadow.call(m,shader,r);palette.call(m,shader,r)};
            m.customProgramCacheKey=()=>"row-crew-palette-v2-csm";
            m.needsUpdate=true;
          }
          this.csmPatched.add(m);
        });
      }
    }
  }
  states() { return Object.fromEntries(this.lamps.map(l=>[l.name,l.intensity])); }
  dispose() {
    this.csm.dispose(); this.sky.dispose();
    for(const l of this.lamps) {this.scene.remove(l,l.target); l.map?.dispose(); l.dispose();}
    this.scene.remove(this.sun,this.sun.target,this.hemi); this.sun.dispose();
  }
}
