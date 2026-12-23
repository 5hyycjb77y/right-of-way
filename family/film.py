"""Pictures of the family for looking hard at. Skins each model by the poses checks/cast.ts wrote, then renders.
blender -b --factory-startup -P film.py -- <models> <old models> <poses.json> <out> <sheet> [sheet...]"""
import bpy,json,math,os,struct,sys
import numpy as np
new,old,poses,out,*sheets=sys.argv[sys.argv.index("--")+1:]
NAMES=["Arthur","Esme","Aly","Ethel"];SPP=int(os.environ.get("CAST_SPP","40"))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene;sc.render.engine="CYCLES";sc.cycles.samples=SPP;sc.cycles.use_denoising=True;sc.render.use_persistent_data=True
pr=bpy.context.preferences.addons["cycles"].preferences
for kind in ("OPTIX","METAL"):
 try:
  pr.compute_device_type=kind;pr.get_devices()
  if any(d.type==kind for d in pr.devices):
   for d in pr.devices:d.use=d.type==kind
   sc.cycles.device="GPU"
   if hasattr(sc.cycles,"denoising_use_gpu"):sc.cycles.denoising_use_gpu=True
   break
 except TypeError:pass
P=json.load(open(poses)) if os.path.exists(poses) else {}
def glb(path):
 b=open(path,"rb").read();n=struct.unpack("<I",b[12:16])[0];g=json.loads(b[20:20+n]);q=b[28+n:]
 def acc(i):
  a=g["accessors"][i];v=g["bufferViews"][a["bufferView"]];t={5126:"<f4",5122:"<i2",5123:"<u2",5121:"u1",5120:"i1",5125:"<u4"}[a["componentType"]];k=dict(SCALAR=1,VEC2=2,VEC3=3,VEC4=4,MAT4=16)[a["type"]]
  z=np.dtype(t).itemsize;st=v.get("byteStride",z*k)//z;r=np.frombuffer(q,t,a["count"]*st,v["byteOffset"]).reshape(-1,st)[:,:k].astype(float);m={5122:32767,5123:65535,5121:255,5120:127}.get(a["componentType"],1);return r/m if a.get("normalized") else r
 pm=g["meshes"][0]["primitives"][0];A=pm["attributes"];s=g["skins"][0];d=dict(V=acc(A["POSITION"]),N=acc(A["NORMAL"])[:,:3],U=acc(A["TEXCOORD_0"]),J=acc(A["JOINTS_0"]).astype(int),W=acc(A["WEIGHTS_0"]),T=acc(pm["indices"]).astype(int).reshape(-1,3),I=acc(s["inverseBindMatrices"]).reshape(-1,4,4).transpose(0,2,1),names=[x["name"] for x in g["nodes"]])
 ims=[]
 for i,im in enumerate(g["images"]):
  v=g["bufferViews"][im["bufferView"]];f=path[:-4]+"-%d.jpg"%i;open(f,"wb").write(q[v["byteOffset"]:v["byteOffset"]+v["byteLength"]]);x=bpy.data.images.load(f)
  if i:x.colorspace_settings.name="Non-Color"
  ims.append(x)
 m=bpy.data.materials.new(path);m.use_nodes=True;nt=m.node_tree;bs=next(x for x in nt.nodes if x.type=="BSDF_PRINCIPLED");c=nt.nodes.new("ShaderNodeTexImage");c.image=ims[0];nt.links.new(c.outputs[0],bs.inputs["Base Color"])
 r=nt.nodes.new("ShaderNodeTexImage");r.image=ims[1];sp=nt.nodes.new("ShaderNodeSeparateColor");nt.links.new(r.outputs[0],sp.inputs[0]);nt.links.new(sp.outputs[1],bs.inputs["Roughness"]);nt.links.new(sp.outputs[2],bs.inputs["Metallic"])
 d["mat"]=m;return d
M={n:glb(os.path.join(new,n.lower()+".glb")) for n in NAMES if os.path.exists(os.path.join(new,n.lower()+".glb"))}
B=lambda v:np.stack([v[:,0],-v[:,2],v[:,1]],1)
def put(name,frame,x,y=0,yaw=0):
 d=M[name];V=d["V"]*d["I"][0][0,0];N=d["N"]
 if frame is not None:
  F=np.array(frame).reshape(-1,4,4).transpose(0,2,1)[:len(d["I"])];S=F@d["I"];X=(S[d["J"]]*d["W"][...,None,None]).sum(1);V=(X@np.concatenate([d["V"],np.ones((len(V),1))],1)[...,None])[:,:3,0];N=(X[:,:3,:3]@N[...,None])[...,0]
 c,s=math.cos(yaw),math.sin(yaw);R=np.array([[c,0,s],[0,1,0],[-s,0,c]]);V=V@R.T;N=N@R.T;N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
 me=bpy.data.meshes.new(name);me.from_pydata((B(V)+np.array([x,y,0])).tolist(),[],d["T"].tolist());u=me.uv_layers.new();uv=d["U"][d["T"].ravel()].copy();uv[:,1]=1-uv[:,1];u.data.foreach_set("uv",uv.astype(np.float32).ravel())
 me.polygons.foreach_set("use_smooth",np.ones(len(d["T"]),bool));me.normals_split_custom_set_from_vertices(B(N).tolist());me.materials.append(d["mat"]);o=bpy.data.objects.new(name,me);sc.collection.objects.link(o);return o
def older(name,x,yaw=0):
 before=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=os.path.join(old,name.lower()+".glb"));fresh=[o for o in bpy.data.objects if o not in before];e=bpy.data.objects.new("at",None);sc.collection.objects.link(e)
 for o in fresh:
  if o.parent is None:o.parent=e
 e.location=(x,0,0);e.rotation_euler=(0,0,yaw)
def lights(ground=True):
 w=bpy.data.worlds.new("w");sc.world=w;w.use_nodes=True;bg=next(n for n in w.node_tree.nodes if n.type=="BACKGROUND");bg.inputs[0].default_value=(.62,.72,.85,1);bg.inputs[1].default_value=.75
 for e,rot,c,a in ((3.2,(.80,.15,-.55),(1,.90,.76),.12),(2.2,(-.95,.2,.4),(1,.74,.5),.2)):
  l=bpy.data.lights.new("s","SUN");l.energy=e;l.color=c;l.angle=a;o=bpy.data.objects.new("s",l);o.rotation_euler=rot;sc.collection.objects.link(o)
 if ground:
  bpy.ops.mesh.primitive_plane_add(size=80);m=bpy.data.materials.new("g");m.use_nodes=True;b=next(x for x in m.node_tree.nodes if x.type=="BSDF_PRINCIPLED");b.inputs["Base Color"].default_value=(.33,.35,.36,1);b.inputs["Roughness"].default_value=.95;bpy.context.object.data.materials.append(m)
def camera(at,to,fov,w,h,ortho=0):
 c=bpy.data.cameras.new("c");o=bpy.data.objects.new("c",c);sc.collection.objects.link(o);o.location=at
 from mathutils import Vector
 o.rotation_euler=(Vector(to)-Vector(at)).to_track_quat("-Z","Y").to_euler();c.sensor_fit="VERTICAL";c.angle=math.radians(fov)
 if ortho:c.type="ORTHO";c.sensor_fit="HORIZONTAL";c.ortho_scale=ortho
 sc.camera=o;sc.render.resolution_x,sc.render.resolution_y=w,h
def shoot(k,q=90):
 sc.view_settings.view_transform="Standard" if "AgX" not in os.environ else "AgX";sc.render.image_settings.file_format="JPEG";sc.render.image_settings.quality=q;sc.render.filepath=os.path.join(out,k+".jpg");bpy.ops.render.render(write_still=True)
def clear():
 for o in list(bpy.data.objects):bpy.data.objects.remove(o)
os.makedirs(out,exist_ok=True)
have=[n for n in NAMES if n in M];stand=lambda n:P[n]["rows"]["stand"][0] if n in P else None
for s in sheets:
 clear();lights()
 if s=="group":
  for i,n in enumerate(have):put(n,stand(n),(i-(len(have)-1)/2)*.98,0,-.08)
  camera((0,-6.4,1.2),(0,0,.90),24 if len(have)>1 else 20,1500,860)
 elif s=="back":
  for i,n in enumerate(have):put(n,stand(n),(i-(len(have)-1)/2)*.98,0,math.pi-.35)
  camera((0,-6.4,1.2),(0,0,.90),24,1500,860)
 elif s=="faces":
  for i,n in enumerate(have):
   o=put(n,stand(n),(i-(len(have)-1)/2)*.62,0,.18);top=max(v.co.z for v in o.data.vertices)
   for v in o.data.vertices:v.co.z-=top-1.6
  camera((0,-6,1.42),(0,0,1.33),6.6,1500,560)
 elif s.startswith("turn"):
  n=s.split("-")[1]
  for k in range(6):put(n,stand(n),(k-2.5)*.95,0,-k*math.pi/3)
  camera((0,-9,1.3),(0,0,.92),0,1500,560,5.8)
 elif s=="versus":
  for i,n in enumerate(have):older(n,(i-(len(have)-1)/2)*.98-6,-.08);put(n,stand(n),(i-(len(have)-1)/2)*.98+6,0,-.08)
  for k,x in (("before",-6),("after",6)):
   camera((x,-6.4,1.2),(x,0,.90),24,1500,860);shoot(k)
  continue
 elif s.startswith("strip"):
  _,n,k=s.split("-");R=P[n]["rows"][k];w=1.05 if k!="run" else 1.35
  for j,f in enumerate(R):put(n,f,(j-(len(R)-1)/2)*w,0,math.pi/2 if k not in ("habit","wave","sit") else (.35 if k!="sit" else .9))
  camera((0,-9,1.1),(0,0,.92),0,1700,int(1700*2.25/(len(R)*w+.2)) if len(R)>4 else 700,max(len(R)*w+.2,4.6))
 shoot(s)
print("shot",*sheets)
