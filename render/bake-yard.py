"""Works lightmaps. Run from Blender background mode or a Python with bpy."""
import argparse, hashlib, json, math, sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector

p=argparse.ArgumentParser()
p.add_argument("--input",type=Path,default=Path("Works.glb"))
p.add_argument("--out",type=Path,default=Path("lightmaps"))
p.add_argument("--resolution",type=int,default=4096)
p.add_argument("--samples",type=int,default=64)
p.add_argument("--gpu",action="store_true")
args=p.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else sys.argv[1:])
size=args.resolution
if not 64<=size<=8192 or args.samples<1:raise ValueError("Resolution or sample count invalid")
args.out.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(args.input.resolve()),merge_vertices=False)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=args.samples
scene.cycles.use_denoising=False
scene.cycles.device='CPU'
device="CPU"
if args.gpu:
    prefs=bpy.context.preferences.addons["cycles"].preferences
    for mode in ["OPTIX","CUDA"]:
        try:
            prefs.compute_device_type=mode
            prefs.get_devices()
            cards=[d for d in prefs.devices if d.type==mode]
            if cards:break
        except (TypeError,RuntimeError):pass
    else:raise RuntimeError("No OptiX or CUDA device. Stopping before a CPU bake.")
    for d in prefs.devices:d.use=d.type==mode
    scene.cycles.device='GPU'
    device=mode+" / "+", ".join(d.name for d in cards)
sun=bpy.data.lights.new("Afternoon","SUN")
sun.energy=math.pi
sun.angle=math.radians(1.2)
light=bpy.data.objects.new(sun.name,sun)
scene.collection.objects.link(light)
light.rotation_euler=Vector((-16,15,-22)).to_track_quat('-Z','Y').to_euler()
scene.world=bpy.data.worlds.new("Dark world")
scene.world.color=(0,0,0)
tiles=sorted((o for o in scene.objects if o.type=="MESH"),key=lambda o:o.name)
assert {o.name for o in tiles}=={"NorthWest","NorthEast","SouthWest","SouthEast","Ground"}
mat=bpy.data.materials.new("Matte white")
mat.use_nodes=True
tree=mat.node_tree
tree.nodes.clear()
tex=tree.nodes.new("ShaderNodeTexImage")
diff=tree.nodes.new("ShaderNodeBsdfDiffuse")
diff.inputs["Color"].default_value=(1,1,1,1)
tree.links.new(diff.outputs[0],tree.nodes.new("ShaderNodeOutputMaterial").inputs[0])
tree.nodes.active=tex
for o in tiles:
    assert len(o.data.uv_layers)==2 and not o.data.validate()
    o.data.materials.clear()
    o.data.materials.append(mat)
    o.data.uv_layers.active_index=1
    o.data.uv_layers[1].active_render=True
report=dict(engine="Cycles",blender=bpy.app.version_string,device=device,resolution=size,samples=args.samples,
    sourceSHA256=hashlib.sha256(args.input.read_bytes()).hexdigest(),lightmapUV=1,
    channels="linear R occlusion visibility / G direct sun / B 35% visibility + 65% sun",tiles=[])
for o in tiles:
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active=o
    im=bpy.data.images.new(o.name,size,size,alpha=False,float_buffer=True,is_data=True)
    im.colorspace_settings.name="Non-Color"
    tex.image=im
    def bake(kind):
        options=dict(type=kind,margin=max(1,round(4*size/4096)),margin_type="EXTEND",use_clear=True,
                     uv_layer=o.data.uv_layers[1].name)
        if kind=="DIFFUSE":options["pass_filter"]={"DIRECT"}
        if "FINISHED" not in bpy.ops.object.bake(**options):raise RuntimeError(kind+" failed")
        a=np.empty(4*size*size,dtype=np.float32)
        im.pixels.foreach_get(a)
        return np.clip(a[::4],0,1)
    ao=bake("AO")
    direct=bake("DIFFUSE")
    rgba=np.ones((size*size,4),np.float32)
    rgba[:,0]=ao
    rgba[:,1]=direct
    rgba[:,2]=.35*ao+.65*direct
    im.pixels.foreach_set(rgba.ravel())
    im.update()
    im.file_format="PNG"
    dest=args.out/(o.name+".png")
    im.filepath_raw=str(dest.resolve())
    im.save()
    stats=dict(name=o.name,triangles=len(o.data.polygons),bytes=dest.stat().st_size,sha256=hashlib.sha256(dest.read_bytes()).hexdigest())
    for name,a in (("ao",ao),("sun",direct),("combined",rgba[:,2])):
        assert np.isfinite(a).all() and a.max()>.01 and a.max()>a.min(),(o.name,name)
        stats[name]=dict(min=float(a.min()),max=float(a.max()),mean=float(a.mean()))
    print(stats,flush=True)
    report["tiles"].append(stats)
    tex.image=None
    bpy.data.images.remove(im)
    del ao,direct,rgba,a
(args.out/"bake.json").write_text(json.dumps(report,indent=2)+"\n")
print("Completed",len(tiles),"tiles on",device)
