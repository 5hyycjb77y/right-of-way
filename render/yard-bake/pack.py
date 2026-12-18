"""Create an offline RG8 array and an exact triangle-to-UV1 index.
Run with Blender's bundled Python and OpenImageIO. No display transform, alpha,
image flip or rescaling of UVs. Read the immutable Cycles source PNGs directly.
"""
import base64, hashlib, json, struct, sys, zlib
from pathlib import Path
import OpenImageIO as oiio
import numpy as np

def sha(b):return hashlib.sha256(b).hexdigest()
def coded(b):
    s=base64.b64encode(zlib.compress(b,9)).decode()
    return [s[i:i+8192] for i in range(0,len(s),8192)]
def prepare(src,glb,dest,receipt,raw=None):
    meta=json.loads((src/'bake.json').read_bytes())
    data=glb.read_bytes()
    expected='ddfc2d0044e4d28bb5bac5b9d1bb48f16f54181cdba67a3f595a42e1872ab05f'
    assert sha(data)==meta['sourceSHA256']==expected and meta['lightmapUV']==1
    offset=struct.unpack_from('<I',data,12)[0]+20
    doc=json.loads(data[20:offset])
    def field(i,n):
        a=doc['accessors'][i];v=doc['bufferViews'][a['bufferView']]
        assert a['componentType']==5126 and a['type']=='VEC'+str(n) and 'byteStride' not in v
        return np.frombuffer(data,'<f4',a['count']*n,offset+8+v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,3,n)
    tiles=[];geometry=[];report={'sha256':expected,'sourceSize':4096,'size':2048,'format':'linear RG8, deflate, row zero at stored v=0','tiles':[]}
    for layer,tile in enumerate(meta['tiles']):
        name=tile['name'];p=src/(name+'.png')
        assert p.stat().st_size==tile['bytes'] and sha(p.read_bytes())==tile['sha256']
        node=next(o for o in doc['nodes'] if o['name']==name)
        part=doc['meshes'][node['mesh']]['primitives'][0]
        assert 'indices' not in part
        a=part['attributes'];xyz=field(a['POSITION'],3);uv=field(a['TEXCOORD_1'],2)
        assert len(xyz)==len(uv)==tile['triangles']
        geometry.append(np.concatenate((xyz.reshape(-1,9),uv.reshape(-1,6),np.full((len(xyz),1),layer,dtype='<f4')),axis=1))
        # OIIO read_image reads native channel values. Explicit uint16 avoids
        # gamma, premultiplication and conversion through an 8-bit canvas.
        f=oiio.ImageInput.open(str(p));spec=f.spec()
        assert (spec.width,spec.height,spec.nchannels)==(4096,4096,3) and spec.format==oiio.UINT16
        pixels=f.read_image(format=oiio.UINT16);f.close()
        means=pixels.mean(axis=(0,1))/65535
        assert max(abs(x-tile[k]['mean']) for x,k in zip(means,['ao','sun','combined']))<.00001
        if raw:
            raw.mkdir(exist_ok=True,parents=True)
            (pixels>>8).astype('u1').tofile(raw/(name+'.rgb'))
        # Average only chart samples. Zero fill beyond the four-pixel Cycles
        # padding is not illumination. Carry coverage through the 2x2 reduction.
        count=(pixels[:,:,:2].max(axis=2)>0).reshape(2048,2,2048,2).sum(axis=(1,3),dtype='u2')
        rg=np.empty((2048,2048,2),np.uint8)
        den=np.maximum(1,count).astype('u4')*257
        sizes=[]
        for i in range(2):
            total=pixels[:,:,i].reshape(2048,2,2048,2).sum(axis=(1,3),dtype='u4')
            rg[:,:,i]=(total+den//2)//den
            sizes.append(len(zlib.compress(rg[:,:,i].tobytes())))
        del pixels
        # Fill one additional 2K texel along chart edges for linear filtering.
        empty=count==0
        for axis,d in [(0,1),(0,-1),(1,1),(1,-1)]:
            near=np.roll(count,d,axis)>0
            if axis==0:near[0 if d>0 else -1,:]=False
            if axis==1:near[:,0 if d>0 else -1]=False
            take=empty&near
            rg[take]=np.roll(rg,d,axis)[take];empty[take]=False
        b=rg.tobytes()
        tiles.append(coded(b))
        row={'name':name,'triangles':len(xyz),'rawMean':means.tolist(),'sourceSHA256':tile['sha256'],'linearRG8':sha(b),'base64Bytes':sum(map(len,tiles[-1]))}
        report['tiles'].append(row)
        print(name,sizes,row['base64Bytes'],flush=True)
    layout=coded(np.concatenate(geometry).astype('<f4').tobytes())
    blob=(json.dumps(dict(layout=layout,tiles=tiles),indent=1)+'\n').encode()
    dest.write_bytes(blob)
    report['payloadBytes']=len(blob);report['payloadSHA256']=sha(blob)
    receipt.write_text(json.dumps(report,indent=2)+'\n')
    print('Payload',len(blob),'layout',sum(map(len,layout)))
if __name__=='__main__':
    prepare(*map(Path,sys.argv[1:]))
