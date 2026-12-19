import { budgetsForTier, currentHeapUtilization, type DeviceTier } from "../../../moves-answer/packages/bim-viewer-3d/src/device-profile";

export const tiers:DeviceTier[]=["constrained","standard","workstation"];
export type QualityPreset="low"|DeviceTier;
export const presets:readonly QualityPreset[]=["low","constrained","standard","workstation"];
const GPU_BUDGET_MS=[24,14,12] as const;

export function profile(tier:QualityPreset,views:number) {
  const multi=views>1, program=views>2;
  if (tier==="low") {
    const b=budgetsForTier("constrained");
    return {
      tier:"low" as QualityPreset,
      dpr:Math.min(b.viewer3dMaxDpr, program?0.7:multi?0.75:0.85),
      shadow:0,
      cascades:0,
      shadowDistance:0,
      spots:0,
      post:false,
      reflection:0,
      decal:16,
      lightmapHalf:true,
      heapLimit:b.heapPressureThreshold,
    };
  }
  const rank=tiers.indexOf(tier), b=budgetsForTier(tier);
  // Program is an extra camera. Reserve headroom for it without multiplying
  // shadow, mirror and screen-space passes at broadcast resolution.
  return {tier:tier as QualityPreset, dpr:Math.min(b.viewer3dMaxDpr,(program?[.75,.9,1]:multi?[.9,1.15,1.4]:[1,1.25,1.5])[rank]!),
    shadow:Math.min(b.viewer3dShadowMapSize,[512,1024,2048][rank]!),
    cascades:rank===0?1:!multi && rank===2?2:0, shadowDistance:rank===0?60:105, spots:rank===2?1:0,
    post:!multi && rank>=1, reflection:rank===0?256:!multi && rank>0?[0,384,640][rank]!:0,
    decal:[32,48,64][rank]!, lightmapHalf:false, heapLimit:b.heapPressureThreshold };
}
export type Profile=ReturnType<typeof profile>;

type TimerExtension={readonly TIME_ELAPSED_EXT:number;readonly GPU_DISJOINT_EXT:number};
/** Non-blocking WebGL2 timer queries; without the extension, auto-quality stays conservative. */
export class GpuFrameTimer {
  private readonly gl:WebGL2RenderingContext|null;
  private readonly extension:TimerExtension|null;
  private active:WebGLQuery|null=null;
  private readonly pending:WebGLQuery[]=[];
  constructor(context:WebGLRenderingContext|WebGL2RenderingContext) {
    this.gl="beginQuery" in context?context as WebGL2RenderingContext:null;
    this.extension=this.gl?.getExtension("EXT_disjoint_timer_query_webgl2") as TimerExtension|null ?? null;
  }
  begin() {
    if(!this.gl||!this.extension||this.active||this.pending.length>=4)return;
    const query=this.gl.createQuery();if(!query)return;
    this.gl.beginQuery(this.extension.TIME_ELAPSED_EXT,query);this.active=query;
  }
  end() {
    if(!this.gl||!this.extension||!this.active)return;
    this.gl.endQuery(this.extension.TIME_ELAPSED_EXT);this.pending.push(this.active);this.active=null;
  }
  poll():number|null {
    if(!this.gl||!this.extension)return null;
    if(this.gl.getParameter(this.extension.GPU_DISJOINT_EXT)) {this.clear();return null;}
    const gl=this.gl;
    for(let i=0;i<this.pending.length;i++) {
      const query=this.pending[i]!;
      if(!gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE))continue;
      const nanoseconds=gl.getQueryParameter(query,gl.QUERY_RESULT) as number;
      this.pending.splice(i,1);gl.deleteQuery(query);
      return Number.isFinite(nanoseconds)&&nanoseconds>0?nanoseconds/1e6:null;
    }
    return null;
  }
  dispose() {
    if(this.gl&&this.extension&&this.active) {
      this.gl.endQuery(this.extension.TIME_ELAPSED_EXT);this.gl.deleteQuery(this.active);this.active=null;
    }
    this.clear();
  }
  private clear() {
    if(this.gl)for(const query of this.pending)this.gl.deleteQuery(query);
    this.pending.length=0;
  }
}

export class Quality {
  private rank:number;
  private readonly isLow:boolean;
  private slow=0;
  private quick=0;
  readonly target:number;
  readonly ceiling:number;
  constructor(device:QualityPreset="constrained", readonly locked=false) {
    this.isLow=device==="low";
    this.rank=this.ceiling=device==="low"?0:tiers.indexOf(device);
    this.target=device==="low"||device==="constrained"?30:60;
  }
  get tier():QualityPreset {
    if(globalThis.ROW_HOSTED&&window.rowActivity?.hot)return "low";
    return this.isLow?"low":tiers[this.rank]!;
  }
  sample(gpuMs:number|null,flash:boolean,pressure=false,frameMs=1000/60) {
    if(this.locked||this.isLow)return;
    if(flash || !Number.isFinite(frameMs) || frameMs<0 || frameMs>1000) {this.reset();return;}
    if(pressure&&this.rank>0) {this.rank--;this.reset();return;}
    // Missing or disjoint timer samples never count as headroom. Display FPS
    // alone is capped by vsync and cannot justify climbing a quality rung.
    if(gpuMs===null)return;
    if(!Number.isFinite(gpuMs)||gpuMs<0) {this.reset();return;}
    const current=GPU_BUDGET_MS[this.rank]!,next=GPU_BUDGET_MS[this.rank+1];
    this.slow=gpuMs>current*1.12?this.slow+frameMs:0;
    this.quick=next!==undefined&&gpuMs<next*.72?this.quick+frameMs:0;
    if(this.slow>=2000-1e-6&&this.rank>0) {this.rank--;this.reset();}
    else if(this.quick>=12000-1e-6&&this.rank<this.ceiling&&!pressure) {this.rank++;this.reset();}
  }
  reset() {this.quick=this.slow=0;}
  pressure() {const t:DeviceTier=this.isLow?"constrained":tiers[this.rank]!;return (currentHeapUtilization()?.ratio??0)>budgetsForTier(t).heapPressureThreshold;}
}
