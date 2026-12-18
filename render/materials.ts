import * as THREE from "three";
import { proceduralPbrMaps } from "../../../moves-answer/packages/bim-viewer-3d/src/pbr-textures";
import { proceduralMaterialMaps } from "../../../moves-answer/packages/bim-viewer-3d/src/procedural-textures";
import type {MachineSpec as Machine} from "../machines/spec";

export type YardMaterials = Record<"asphalt"|"concrete"|"steel"|"fence"|"glass", THREE.MeshStandardMaterial>;

// The viewer has standing seam metal but no chain mesh or chipped edge preset.
// Add these details to the albedo only. They don't change the collision outline.
function detail(base: THREE.Texture, kind: "fence"|"paint"|"stack") {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.drawImage(base.image as CanvasImageSource, 0, 0, 512, 512);
  if (kind === "fence") {
    // A close chase camera can sit beyond the perimeter. Leave the holes in
    // the chain-link texture transparent so the cab remains visible through it.
    g.clearRect(0,0,512,512);
    for (let x=-512;x<=1024;x+=256) {
      g.beginPath(); g.moveTo(x,0); g.lineTo(x+512,512); g.moveTo(x,0); g.lineTo(x-512,512);
      g.lineWidth=15; g.strokeStyle="#9ba9ad"; g.stroke();
    }
  } else {
    if (kind === "stack") {
      // Recessed ribs and rails over the viewer's metal base.
      for (let i=0; i<48; i++) {
        g.fillStyle="rgba(17,24,30,.25)"; g.fillRect(i*512/48,0,3.5,512);
        g.fillStyle="rgba(255,255,240,.17)"; g.fillRect(i*512/48+4,0,1.8,512);
      }
      g.strokeStyle="rgba(7,12,22,.55)"; g.lineWidth=20; g.strokeRect(0,0,512,512);
      g.strokeStyle="#ccc"; g.lineWidth=2; g.strokeRect(6,6,500,500);
    }
    let state=73;
    const rand=()=> (state=state*16807%2147483647)/2147483647;
    for (let i=0;i<520;i++) {
      const x=rand()*512, y=rand()**4*20;
      g.fillStyle=rand()>.45?"rgba(53,42,35,.4)":"rgba(245,235,205,.55)";
      g.fillRect(x, i%2 ? y : 512-y, 1+rand()*4, 1+rand()*2);
    }
  }
  const t=new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=THREE.RepeatWrapping; t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=4;
  return t;
}

export function yardMaterials(): YardMaterials {
  const asphalt = new THREE.MeshStandardMaterial({color:0x525965,roughness:.9});
  const road = proceduralPbrMaps("earth","#343942","yard-asphalt");
  if (road) {
    asphalt.color.set(0xffffff); asphalt.map=road.map; asphalt.roughnessMap=road.roughnessMap;
    asphalt.normalMap=road.normalMap; asphalt.normalScale.setScalar(.18);
  }
  const concrete = new THREE.MeshStandardMaterial({color:0xb4aea1,roughness:.86});
  const cement = proceduralMaterialMaps("concrete","#b4aea1","board-formed");
  if (cement) { concrete.color.set(0xffffff); concrete.map=cement.map; }
  const steel = new THREE.MeshStandardMaterial({roughness:.58,metalness:.29});
  const metal = proceduralMaterialMaps("metal","#dadfe2","cladding");
  const fence = new THREE.MeshStandardMaterial({color:0x8796a3,roughness:.58,metalness:.32,
    transparent:true,opacity:.72,depthWrite:false,alphaTest:.025});
  if (metal) {
    steel.map=detail(metal.map,"stack");
    fence.map=detail(metal.map,"fence"); fence.color.set(0xffffff);
  }
  // Alpha compositing leaves the certified 78% background contribution per pane.
  // Physical transmission would add a full scene pass and attenuate it again.
  const glass = new THREE.MeshStandardMaterial({color:0xa6dafa,roughness:.09,metalness:.18,
    transparent:true,opacity:1-.78,depthWrite:false,side:THREE.DoubleSide});
  glass.forceSinglePass=true;
  return {asphalt,concrete,steel,fence,glass};
}

let wear:THREE.Texture | undefined;
const bodyTextures = new Map<string, THREE.Texture>();
// Map the rear face of the packet's cab/body to its own atlas cell. No
// bolt-on meshes and no extra material draws for lamps or reflective tape.
function markBody(mesh:THREE.Mesh,paint:THREE.MeshStandardMaterial,team:number) {
  if (!(mesh.geometry instanceof THREE.BoxGeometry)) return;
  const {width,height,depth}=mesh.geometry.parameters;
  if (width<1.7 || height<1.8 || depth<2 || !wear) return;
  const key=paint.color.getHexString()+"/"+team;
  let map=bodyTextures.get(key);
  if(!map) {
    const c=document.createElement("canvas"); c.width=512;c.height=1024;
    const g=c.getContext("2d")!;
    g.fillStyle="#"+paint.color.getHexString();g.fillRect(0,0,512,1024);
    g.globalCompositeOperation="multiply";g.drawImage(wear.image as CanvasImageSource,0,0,512,512);
    g.drawImage(wear.image as CanvasImageSource,0,512,512,512);g.globalCompositeOperation="source-over";
    const accent="#"+new THREE.Color(team).getHexString();
    g.fillStyle="#1c242a";g.fillRect(0,428,512,84);g.fillRect(34,38,444,195);
    for(let y=48;y<223;y+=16) {g.fillStyle="#48545c";g.fillRect(43,y,426,5);}
    g.save();g.beginPath();g.rect(0,252,512,166);g.clip();
    g.fillStyle=accent;g.fillRect(0,252,512,166);
    for(let x=-120;x<580;x+=96) {
      g.beginPath();g.moveTo(0,x);g.lineTo(256,x-142);g.lineTo(512,x);
      g.lineWidth=32;g.strokeStyle="#fff4b9";g.stroke();
    }
    g.restore();
    for (const x of [18,408]) {
      g.fillStyle="#ff3c19";g.fillRect(x,451,86,30);
      g.fillStyle="#ffc864";g.fillRect(x+8,18,70,9);
    }
    map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
    bodyTextures.set(key,map);
  }
  const uv=mesh.geometry.getAttribute("uv");
  // THREE.BoxGeometry builds faces in +X, -X, +Y, -Y, +Z, -Z order.
  for(let i=0;i<uv.count;i++) uv.setY(i,uv.getY(i)*.498+.001+(i>=4&&i<8 ? .5 : 0));
  const mat=paint.clone();
  mat.color.setHex(0xffffff);mat.map=map;mat.emissiveMap=null;mat.emissive.setHex(0);mat.emissiveIntensity=0;mesh.material=mat;
}
export function dressMachine(group:THREE.Group,machine:Machine,team:number) {
  if (!wear) {
    const metal=proceduralMaterialMaps("metal","#f3f3ef","painted");
    if (metal) wear=detail(metal.map,"paint");
  }
  const dressed = new Set<THREE.Material>();
  group.traverse(o=>{
    if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial)) return;
    const m=o.material;
    // Vehicle details and chevrons are reflective paint, not powered lamps.
    m.emissiveIntensity=0;m.emissive.setHex(0);m.emissiveMap=null;
    if (m.map && m.map!==wear) return;
    if (o.geometry instanceof THREE.BoxGeometry && (m.color.getHex()===machine.colour || m.color.getHex()===team))
      markBody(o,m,team);
    if (dressed.has(m)) return;
    dressed.add(m);
    if (m.color.getHex()===0x15171a) { m.roughness=.96; m.metalness=0; return; }
    if (m.color.getHex()!==machine.colour && m.color.getHex()!==team) return;
    m.map=wear ?? null; m.metalness=.42; m.roughness=.34;
  });
}
export function setPoweredGlow(material:THREE.Material,powered:boolean) {
  if(material instanceof THREE.MeshStandardMaterial) material.emissiveIntensity=powered?.55:0;
}
