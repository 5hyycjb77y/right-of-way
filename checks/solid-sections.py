"""Rebuild deadwood and spoil bounds from both game meshes. Run from game root."""
import json,struct,math,pathlib
from collections import defaultdict

faces=defaultdict(list)
def unpack(name,b):
    size=struct.unpack_from('<I',b,12)[0]
    doc=json.loads(b[20:20+size])
    def read(i,fmt):
        a=doc['accessors'][i]
        v=doc['bufferViews'][a['bufferView']]
        start=28+size+v.get('byteOffset',0)+a.get('byteOffset',0)
        fmt='<'+fmt
        assert v.get('byteStride',struct.calcsize(fmt))==struct.calcsize(fmt)
        return list(struct.iter_unpack(fmt,b[start:start+struct.calcsize(fmt)*a['count']]))
    assert all(not any(k in n for k in ['rotation','scale','matrix','translation']) for n in doc['nodes'])
    for mesh in doc['meshes']:
        for p in mesh['primitives']:
            if doc['materials'][p['material']]['name']=='leaf': continue
            xyz=[(x,-z,y) for x,y,z in read(p['attributes']['POSITION'],'fff')]
            f=p['indices']
            order=[xyz[i] for i, in read(f,{5121:'B',5123:'H',5125:'I'}[doc['accessors'][f]['componentType']])]
            faces[name].extend(order[k:k+3] for k in range(0,len(order),3))
for lod in ['near','far']:
    for name in ['spoil','spoil-2','spoil-3']:
        path='machines/scenery/'+name+('-far' if lod=='far' else '')+'.glb'
        unpack(name,pathlib.Path(path).read_bytes())
    b=pathlib.Path('machines/woods/'+lod+'.bin').read_bytes()
    for item in json.load(open('station9/woodland.json'))['catalog']:
        size=struct.unpack_from('<I',b,8)[0]
        name=item['art']
        if name.startswith(('driftwood','snag','nurse-log')): unpack(name,b[:size])
        b=b[size:]

# Intersect triangles with vertical and horizontal slabs. Fill soil below every
# slice. Round outwards and union LODs so zooming cannot let a wheel through.
def clip(poly,k,h,sign):
    out=[]
    for a,b in zip(poly,poly[1:]+poly[:1]):
        inside=lambda p:(p[k]-h)*sign>=0
        if inside(a):out.append(a)
        if inside(a)!=inside(b):
            t=(h-a[k])/(b[k]-a[k])
            out.append(tuple(x+(y-x)*t for x,y in zip(a,b)))
    return out
def bins(tris,k,step):
    by=defaultdict(list)
    for tri in tris:
        vals=[p[k] for p in tri]
        for i in range(math.floor(min(vals)/step),math.floor(max(vals)/step)+1):
            p=clip(clip(tri,k,step*i,1),k,step*(i+1),-1)
            if p:by[i].append(p)
    return by.values()
result={}
for name,tris in faces.items():
    soil=name.startswith('spoil')
    bands=bins(tris,2,.52 if soil else .7) if soil or name.startswith('snag') else [tris]
    rects=[]
    for band in bands:
        for section in bins(band,0,.48 if soil else .38):
            v=list(zip(*(p for poly in section for p in poly)))
            a=[math.floor(min(axis)*1000)-2 for axis in v]
            b=[math.ceil(max(axis)*1000)+2 for axis in v]
            if soil:a[2]=0
            if b[0]-a[0]>4 and b[2]-a[2]>4:rects.append(a+b)
    for tri in tris:
        for p in tri:
            assert any(all(box[i]<=1000*p[i]<=box[i+3] for i in range(3)) for box in rects),(name,p)
    result[name]=rects
    print(name,len(tris),'triangles',len(rects),'slices')
pathlib.Path('station9/solid-sections.json').write_text(json.dumps(result,separators=(',',':'))+'\n')
