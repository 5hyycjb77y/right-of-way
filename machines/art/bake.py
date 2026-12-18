"""Blender background entry point. Plain embedded glTF, no add-ons or image libraries.
Example: blender -b --factory-startup -t 4 --python bake.py -- --size 1024 --samples 12
"""
import argparse, json, math, os, struct, sys, zlib
from pathlib import Path
import bpy, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
import fleet as f
p=argparse.ArgumentParser()
p.add_argument('--size',type=int,default=1024)
p.add_argument('--samples',type=int,default=12)
p.add_argument('--only',default='',choices=tuple(f.DIMENSIONS))
p.add_argument('--out',type=Path,default=HERE)
p.add_argument('--cpu-ao',action='store_true',help='Use Cycles for ambient occlusion on the CPU')
p.add_argument('--gpu',action='store_true',help='Use Cycles on OptiX or CUDA, with no CPU fallback')
args=p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
if not 256<=args.size<=4096 or args.samples<1:raise ValueError("Invalid texture size or sample count")
args.out.mkdir(parents=True,exist_ok=True)
palette=dict(red='cf2027',white='fafaf2',chrome='b7c5cf',alu='abb9c3',tread='727e8a',black='16202b',
    plastic='394755',tyre='1e222a',glass='1e384d',stripe='fffce9',hose_y='ffb722',hose_r='862731',
    lens_w='fff5cf',tail='b71129',warn_ra='ff2235',warn_rb='ff2235',warn_a='ff960a',warn_w='e3f6ff',
    rollup='c3cdd4',chev_l='ffffff',chev_r='ffffff',liner='101a26',teal='188c90')
def group(t,n,x,y,z):
    side='L' if x>0 else 'R'
    if n.startswith('wheel.f'):return 'steer'+side
    if n.startswith('wheel.r'):return ('rearA' if n.startswith('wheel.r1') else 'rearB')+side
    if n.startswith('mirror'):return 'mirror'+side
    if n in ('frame','bumper','bumper.deck','mudflap','siren','airhorn','airhorn.in','engine','engine.fin'):return 'chassis'
    if t=='pumper':
        if n in ('arm0','arm1','follow0','follow1','ladder','turret','nozzle','ram','jack0','jack1'):return n
        if n.startswith(('skin.','win.','trim.','stripe.front.','stripe.rear.','handle')):return ('front' if y<2.5 else 'back')+side
        if n=='B1':return 'shutterTail'
        if n.startswith(('rollup.','pull.')) and 'frame' not in n:
            return ('pull' if n.startswith('pull') else 'shutter')+side+str(1 if y<6.3 else 3 if y>8.03 else 2)
        if y<4.016:return 'cab'
    if t=='ambulance':
        if n.startswith(('reardoor','chevron','hinge')):return 'door'+side
        if n.startswith('sideentry'):return 'entry'
        if n in ('link0','link1','loader','cot','strut'):return n
        if y<2.55:return 'nose' if y<1.19 else 'cab'
    if t=='hazmat':
        if n.startswith('slideout'):return 'slide'+('L' if x>0 else 'A' if y<10.1 else 'B')
        if n.startswith('mast'):return 'camera' if n=='mast.cam' else n
        if n.startswith('lighttower'):return 'lamp'
        if n=='post':return n
        if y<3.50:return 'cab' if y>1.32 else 'nose'
    return 'body'

def cycles_ao(verts,polys,layout,size,rays):
    # Make one copy of the evaluated mesh for Cycles. All the small details
    # cast shadows, only the large panel charts receive baked texels.
    scene=bpy.context.scene
    scene.world=bpy.data.worlds.new("Sky")
    for ob in scene.objects:ob.hide_render=True
    mesh=bpy.data.meshes.new("Receive AO")
    mesh.from_pydata(verts,[],polys)
    ob=bpy.data.objects.new(mesh.name,mesh)
    scene.collection.objects.link(ob)
    uv=mesh.uv_layers.new(name="Finish")
    for item in uv.data:item.uv=(-2,-2)
    for i,(_,u,v,lo,w,h,x,y,W,H) in layout.items():
        for j in mesh.polygons[i].loop_indices:
            pt=verts[mesh.loops[j].vertex_index]
            uv.data[j].uv=((x+(pt[u]-lo[0])/w*W)/size,(y+(pt[v]-lo[1])/h*H)/size)
    mesh.update()
    material=bpy.data.materials.new("AO")
    material.use_nodes=True
    mesh.materials.append(material)
    target=material.node_tree.nodes.new("ShaderNodeTexImage")
    im=bpy.data.images.new("AO",size,size,alpha=False,float_buffer=True,is_data=True)
    target.image=im
    material.node_tree.nodes.active=target
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active=ob
    scene.render.engine="CYCLES"
    scene.cycles.samples=rays
    scene.cycles.device="CPU"
    if args.gpu:
        prefs=bpy.context.preferences.addons["cycles"].preferences
        for mode in ["OPTIX","CUDA"]:
            try:
                prefs.compute_device_type=mode
                prefs.get_devices()
                if any(d.type==mode for d in prefs.devices):break
            except (TypeError,RuntimeError):pass
        else:raise RuntimeError("No OptiX or CUDA device detected")
        for d in prefs.devices:d.use=d.type==mode
        scene.cycles.device="GPU"
    bpy.context.view_layer.update()
    if "FINISHED" not in bpy.ops.object.bake(type="AO",margin=1,margin_type="EXTEND",uv_layer=uv.name):
        raise RuntimeError("AO bake failed")
    raw=np.empty(size*size*4,dtype=np.float32)
    im.pixels.foreach_get(raw)
    result=raw[::4].reshape(size,size)
    print("AO visibility",result.min(),result.max(),result.mean(),flush=True)
    if not np.isfinite(result).all() or result.max()<.1:raise ValueError("Empty or invalid AO")
    return result

def build(t,low):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    f.LOW=low
    mat={m:bpy.data.materials.new(m) for m in palette}
    k=getattr(f,'build_'+t)(bpy.context.scene.collection,t,mat)
    if t=='ambulance': f.cot(k,mat)
    if t=='hazmat':k.cyl('post','z',(0,4.2052,3.71),.09,.22,mat['chrome'],16)
    ax=f.S(t,'wb')+(f.S(t,'bumper')+f.S(t,'cf_fa') if t=='pumper' else f.S(t,'ba' if t=='hazmat' else 'fo'))
    # Use explicit pivots on revolute links. Stationary pieces share the axle frame.
    pivots={}
    for s,sign in [('L',1),('R',-1)]:
        pivots['steer'+s]=(f.S(t,'wb'),f.S(t,'tyre_d')/2,-sign*f.S(t,'track_f')/2)
        pivots['rearA'+s]=(.6604,.527,0)
        pivots['rearB'+s]=(-.6604 if t=='hazmat' else 0,{'hazmat':.527,'pumper':.5378,'ambulance':.372}[t],0)
        if t=='ambulance':pivots['door'+s]=(ax-6.778,0,-sign*1.182)
        if t=='pumper':
            pivots['front'+s]=(ax-.8634,0,-sign*1.22)
            pivots['back'+s]=(ax-(4.01574-.08-.81915-.06),0,-sign*1.22)
    if t=='pumper':
        pivots.update(cab=(ax-.5534,.655,0),ram=(ax-3.62,.56,0),turret=(ax-5.70,2.938,0),nozzle=(ax-5.70,2.938,0))
        for i,y in enumerate((5.96,8.96)):
            pivots['arm'+str(i)]=(ax-y,2.235,1.29)
            pivots['follow'+str(i)]=(ax-y,2.075,1.352)
            pivots['jack'+str(i)]=(ax-y-.09,1.655,1.29)
        for ob in list(k.objs):
            c=sum((v.co for v in ob.data.vertices),Vector())/len(ob.data.vertices)
            name=group(t,ob['part'],*c)
            if name.startswith('shutter'):
                z=max(v.co.z for v in ob.data.vertices)
                pivots[name]=(0,z,0)
                coil=name.replace('shutter','coil')
                axis='x' if name.endswith('Tail') else 'y'
                centre=(0,c.y-.065,z+.111) if axis=='x' else (math.copysign(1.245,c.x),c.y,z+.111)
                pivots[coil]=(ax-centre[1],centre[2],-centre[0])
                k.cyl(coil,axis,centre,.02,ob.dimensions.x if axis=='x' else ob.dimensions.y,mat['alu'],16)
    if t=='ambulance':pivots.update(entry=(ax-2.8424,0,1.1176),link0=(ax-5.35,.81,0),link1=(ax-6.20,.81,0),strut=(ax-2.8924,2.193,.96))
    if t=='hazmat':
        pivots['post']=(0,3.6,0)
        for i in range(4):pivots['mast'+str(i)]=(0,3.60,0)
    bpy.context.view_layer.update()
    dg=bpy.context.evaluated_depsgraph_get()
    verts=[]; polys=[]; faces=[]; lettering=set()
    for ob in k.objs:
        n=ob['part']
        ev=ob.evaluated_get(dg);me=ev.data
        vs=[v.co.copy() for v in me.vertices]
        x,y,z=sum(vs,Vector())/len(vs)
        name=n if n.startswith('coil') else group(t,n,x,y,z)
        m=ob.data.materials[0].name
        base=len(verts);verts.extend(vs)
        for face in me.polygons:
            xyz=[vs[i] for i in face.vertices]
            if face.area<1e-10:continue
            polys.append(tuple(i+base for i in face.vertices))
            if n.startswith("lettering."):lettering.add(len(faces))
            faces.append((name,m,xyz,face.normal.copy(),[me.vertices[i].normal.copy() if face.use_smooth else face.normal.copy() for i in face.vertices]))
    tree=BVHTree.FromPolygons(verts,polys)
    size=args.size//2 if low else args.size
    atlas=np.full((size,size,3),255,np.uint8)
    # Face charts for large panels. Sample a cosine hemisphere against the actual
    # evaluated, bevelled shell. Small fittings use a neutral white atlas texel.
    charts=[]
    for i,(name,m,vs,n,_) in enumerate(faces):
        axis=max(range(3),key=lambda a:abs(n[a]))
        u,v=[a for a in range(3) if a!=axis]
        lo,hi=[tuple(fn(q[a] for q in vs) for a in (u,v)) for fn in (min,max)]
        w,h=hi[0]-lo[0],hi[1]-lo[1]
        if len(vs)>=4 and w*h>.048 and min(w,h)>.065 and abs(n[axis])>.9999:
            charts.append((i,axis,u,v,lo,w,h))
    charts.sort(key=lambda q:-q[-1])
    density=size/10
    while True:
        x=y=5;row=0; layout={}
        for i,a,u,v,lo,w,h in charts:
            W,H=max(3,round(w*density)),max(3,round(h*density))
            if x+W+4>=size:x=5;y+=row+4;row=0
            layout[i]=(a,u,v,lo,w,h,x,y,W,H)
            x+=W+4;row=max(row,H)
        if y+row+3<=size:break
        density*=.94
    rays=max(3,args.samples//3) if low else args.samples
    baked=cycles_ao(verts,polys,layout,size,rays) if args.gpu or args.cpu_ao else None
    for i,(a,u,v,lo,w,h,x,y,W,H) in layout.items():
        name,m,vs,n,_=faces[i]
        directions=[]
        for j in range(rays):
            q=(j+.5)/rays;angle=j*2.39996323
            d=Vector();d[a]=math.copysign(math.sqrt(1-q),n[a])
            d[u]=math.sqrt(q)*math.cos(angle);d[v]=math.sqrt(q)*math.sin(angle)
            directions.append(d)
        b=vs[0].copy()+n*.002
        shade=np.zeros((H,W))
        for row in range(H if baked is None else 0):
            b[v]=lo[1]+(row+.5)*h/H
            for col in range(W):
                b[u]=lo[0]+(col+.5)*w/W
                shade[row,col]=sum(1-(tree.ray_cast(b,d,.39)[3] or .39)/.39 for d in directions)
        V,U=np.mgrid[0:H,0:W];s=(U+.5)/W;r=(V+.5)/H
        ao=1-.54*shade/rays if baked is None else .46+.54*baked[y:y+H,x:x+W]
        edge=np.minimum(np.minimum(U,W-1-U),np.minimum(V,H-1-V))
        ao*=np.where(edge==0,.73,np.where(edge==1,.92,1))
        if a==0:
            for width,station,low_z,high_z in k.seams:
                if abs(abs(vs[0][0])-width)<.016 and lo[0]<=station<=lo[0]+w:
                    ao*=np.where((np.abs(lo[0]+s*w-station)<=.63*w/W)&(lo[1]+r*h>=low_z)&(lo[1]+r*h<=high_z),.30,1.)
        rgb=np.ones((H,W,3))*255
        if m.startswith('chev') or name=='shutterTail':
            rgb[:]=np.where((((lo[1]+r*h+np.abs(lo[0]+s*w))/(.152*math.sqrt(2))).astype(int)%2==0)[...,None],[223,255,0],[242,23,32])
        elif m=='rollup':
            pitch=max(2,round(.0347*density))
            ao*=np.where(V%pitch==0,.49,np.where(V%pitch==1,1.08,.92))
            if name.startswith('shutter'):
                band=(r*h+lo[1]>1.438)&(r*h+lo[1]<1.545)
                rgb[band]=[255,255,244];ao[band]=1.
                rgb[~band]*=.83
        elif m=='glass':
            ao*=.60+.84*r+.43*((s+.6*r)%1>.78)
        elif m=='tread':ao*=np.where((U+V)%4==0,.65,1)
        elif m=='alu':
            ao*=.77+.22*r
            if name.startswith(('rear','steer')) and a==0:
                R=np.hypot(s-.5,r-.5)
                ao*=np.where((R>.407)&(R<.447),.59,1)
                if low:
                    ao*=np.where((np.cos((8 if w>.5 else 6)*np.arctan2(r-.5,s-.5))>.69)&(np.abs(R-.33)<.063),.14,1)
        elif m.startswith("warn") or m=="lens_w":
            ao*=np.where(U%3==0,.84,1.)
        atlas[y-2:y+H+2,x-2:x+W+2]=np.pad(np.clip(rgb*ao[:,:,None],0,255).astype(np.uint8),((2,2),(2,2),(0,0)),mode='edge')
        if i in lettering and a==0:
            # A condensed, type-only stencil. Rows run bottom-to-top in model space.
            glyphs=dict(A=[14,17,17,31,17,17,17],M=[17,27,21,21,17,17,17],B=[30,17,17,30,17,17,30],
                U=[17,17,17,17,17,17,14],L=[16,16,16,16,16,16,31],N=[17,25,25,21,19,19,17],
                C=[15,16,16,16,16,16,15],E=[31,16,16,30,16,16,31])
            glyph=np.array([[int(c) for letter in 'AMBULANCE' for c in format(glyphs[letter][row],'05b')+'0'] for row in range(6,-1,-1)])
            if n.x<0:glyph=glyph[:,::-1]
            J=(V*9/H).astype(int)-1;I=(U*60/W).astype(int)-3
            ink=(J>=0)&(J<7)&(I>=0)&(I<54)&(glyph[J.clip(0,6),I.clip(0,53)]>0)
            panel=atlas[y:y+H,x:x+W];panel[:]=[251,251,251];panel[ink]=[177,21,37]
            atlas[y-2:y+H+2,x-2:x+W+2]=np.pad(panel,((2,2),(2,2),(0,0)),mode='edge')
    def chunk(tag,data):return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data))
    png=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>2I5B',size,size,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(b''.join(b'\0'+line.tobytes() for line in atlas),9))+chunk(b'IEND',b'')
    nodes={}
    for i,(name,m,vs,n,ns) in enumerate(faces):
        buf,idx,seen=nodes.setdefault(name,([],[],{}))
        ring=[]
        for pt,norm in zip(vs,ns):
            uv=(.5/size,.5/size)
            if i in layout:
                a,u,v,lo,w,h,x,y,W,H=layout[i]
                uv=((x+.5+(pt[u]-lo[0])/w*(W-1))/size,(y+.5+(pt[v]-lo[1])/h*(H-1))/size)
            pivot=pivots.get(name,(0,0,0))
            co=(ax-pt.y-pivot[0],pt.z-pivot[1],-pt.x-pivot[2])
            tint=tuple(round(255*(c/255)**2.2) for c in bytes.fromhex(palette["white" if name.startswith("shutter") else m]))
            point=(*co,-norm.y,norm.z,-norm.x,*uv,*tint)
            if point not in seen:
                seen[point]=len(buf);buf.append(point)
            ring.append(seen[point])
        for j in range(1,len(ring)-1):idx.extend([ring[0],ring[j],ring[j+1]])
    data=bytearray()
    gl=dict(asset=dict(version='2.0',generator='Works / vehicle workshop'),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],bufferViews=[],accessors=[],
        materials=[dict(name='Enamel and fittings',pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicFactor=.12,roughnessFactor=.42))],
        textures=[dict(source=0)])
    def view(b):
        k=len(gl['bufferViews']);gl['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=len(b)))
        data.extend(b);data.extend(b'\0'*(-len(data)%4));return k
    gl['images']=[dict(bufferView=view(png),mimeType='image/png',name='Panel finish')]
    def acc(arr,ty,ct,**kwargs):
        k=len(gl['accessors']);gl['accessors'].append(dict(bufferView=view(arr.tobytes()),count=len(arr),type=ty,componentType=ct,**kwargs));return k
    boxes={}
    for name,(buf,idx,_) in nodes.items():
        b=np.array(buf,dtype='<f4');lo=b[:,:3].min(axis=0).tolist();hi=b[:,:3].max(axis=0).tolist()
        pivot=pivots.get(name,(0,0,0))
        boxes[name]=[list(map(lambda x:round(x*1000,5),pivot)),[math.floor(q*1000-.001) for q in lo],[math.ceil(q*1000+.001) for q in hi]]
        assert len(buf)<65536
        attributes=dict(POSITION=acc(b[:,:3],'VEC3',5126,min=lo,max=hi),NORMAL=acc(b[:,3:6],'VEC3',5126),
                        TEXCOORD_0=acc(b[:,6:8],'VEC2',5126),COLOR_0=acc(np.column_stack((b[:,8:],np.full(len(b),255))).astype('u1'),'VEC4',5121,normalized=True))
        gl['scenes'][0]['nodes'].append(len(gl['nodes']))
        gl['nodes'].append(dict(name=name,mesh=len(gl['meshes']),translation=pivot))
        gl['meshes'].append(dict(name=name,primitives=[dict(attributes=attributes,indices=acc(np.array(idx,dtype='<u2'),'SCALAR',5123),material=0)]))
    gl['buffers']=[dict(byteLength=len(data))]
    meta=json.dumps(gl,separators=(',',':')).encode();meta+=b' '*(-len(meta)%4)
    blob=struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(data),len(meta),b'JSON')+meta+struct.pack('<I4s',len(data),b'BIN\0')+data
    print(t,'LOD1' if low else 'LOD0',len(blob),'bytes',len(nodes),'nodes',len(charts),'charts',len(png),'baked bytes',flush=True)
    (args.out/(t+('-lod1' if low else '')+'.glb')).write_bytes(blob)
    return boxes

for t in f.DIMENSIONS:
    if args.only and t!=args.only:continue
    boxes=build(t,False);low=build(t,True)
    assert boxes.keys()==low.keys()
    for name,(pivot,lo,hi) in low.items():
        assert boxes[name][0]==pivot
        boxes[name][1]=list(map(min,lo,boxes[name][1]));boxes[name][2]=list(map(max,hi,boxes[name][2]))
    (args.out/(t+'.json')).write_text(json.dumps(dict(dimensions=f.DIMENSIONS[t],derivedPartBoxesMm=boxes),indent=1)+'\n')
