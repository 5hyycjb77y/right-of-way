"""Controlled Cycles plane, with the same settings as render/bake-yard.py."""
import bpy,math,json,sys
from mathutils import Vector
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=64
scene.cycles.use_denoising=False
scene.cycles.device='CPU'
scene.world=bpy.data.worlds.new("Dark world")
scene.world.color=(0,0,0)
sun=bpy.data.lights.new("Afternoon","SUN")
sun.energy=math.pi
sun.angle=math.radians(1.2)
light=bpy.data.objects.new(sun.name,sun)
scene.collection.objects.link(light)
light.rotation_euler=Vector((-16,15,-22)).to_track_quat('-Z','Y').to_euler()
bpy.ops.mesh.primitive_plane_add(size=50)
obj=bpy.context.active_object
mat=bpy.data.materials.new("Matte white")
obj.data.materials.append(mat)
mat.use_nodes=True
tree=mat.node_tree
tree.nodes.clear()
tex=tree.nodes.new("ShaderNodeTexImage")
diff=tree.nodes.new("ShaderNodeBsdfDiffuse")
diff.inputs["Color"].default_value=(1,1,1,1)
tree.links.new(diff.outputs[0],tree.nodes.new("ShaderNodeOutputMaterial").inputs[0])
tree.nodes.active=tex
tex.image=bpy.data.images.new('linear',64,64,alpha=False,float_buffer=True,is_data=True)
tex.image.colorspace_settings.name='Non-Color'
world=scene.world
back=next((n for n in world.node_tree.nodes if n.type=='BACKGROUND'),None) if world.node_tree else None
result={'version':bpy.app.version_string,'cosine':22/math.sqrt(965),'worldColor':list(world.color),'worldNodes':bool(world.use_nodes),'background':list(back.inputs['Color'].default_value) if back else None,'roughness':diff.inputs['Roughness'].default_value}
def measure(name):
    bpy.ops.object.bake(type='DIFFUSE',margin=1,pass_filter={'DIRECT'},use_clear=True)
    p=tex.image.pixels[:]
    s=[p[(i*64+j)*4] for i in range(5,59) for j in range(5,59)]
    result[name]=sum(s)/len(s)
measure('asBaked')
sun.energy=0
measure('worldOnly')
if back:back.inputs['Color'].default_value=(0,0,0,1)
sun.energy=math.pi
measure('sunOnly')
diff.inputs['Roughness'].default_value=0
measure('sunSmooth')
print(json.dumps(result))
Path(sys.argv[-1]).write_text(json.dumps(result,indent=2)+'\n')
