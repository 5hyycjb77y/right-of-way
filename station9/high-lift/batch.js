import * as T from "three";

// One indexed mesh per rigid assembly. Box UVs use the named outward faces.
const faces=["east","west","top","bottom","south","north"];
const up=new T.Vector3(0,1,0);
export function batching(atlas){
  const cube=new T.BoxGeometry(),pipe=new T.CylinderGeometry(.5,.5,1,8);
  const cylinder=new T.CylinderGeometry(.5,.5,1,96);
  const v=new T.Vector3(),n=new T.Vector3(),c=new T.Color(),rot=new T.Quaternion();
  const white=[1990,1970,6,6];
  function batch(){
    const p=[],normals=[],colors=[],tex=[],idx=[];
    function add(geometry,e,north,u,width,depth,height,color,skin,rotation){
      const offset=p.length/3,{position,normal,uv}=geometry.attributes;
      for(let i=0;i<position.count;i++){
        v.fromBufferAttribute(position,i);v.set(v.x*width,v.y*height,v.z*depth);
        n.fromBufferAttribute(normal,i);
        if(rotation){v.applyQuaternion(rotation);n.applyQuaternion(rotation)}
        p.push(v.x+e,v.y+u,v.z-north);normals.push(n.x,n.y,n.z);
        const tile=atlas&&skin?.[faces[Math.floor(i/4)]];
        const [x,y,w,h]=tile?atlas.tiles[tile]:white;
        tex.push((x+1+(w-2)*uv.getX(i))/2048,1-(y+1+(h-2)*(1-uv.getY(i)))/2048);
        c.setHex(tile?0xffffff:color);colors.push(c.r,c.g,c.b);
      }
      for(const i of geometry.index.array)idx.push(offset+i);
    }
    const box=(e,n,u,w,d,h,color,skin,yaw=0)=>add(cube,e,n,u,w,d,h,color,skin,
      yaw?rot.setFromAxisAngle(up,yaw):null);
    function bar([e,n,z],[E,N,Z],diameter,color,square=false){
      v.set(E-e,Z-z,n-N);const length=v.length();
      rot.setFromUnitVectors(up,v.normalize());
      add(square?cube:pipe,(e+E)/2,(n+N)/2,(z+Z)/2,diameter,diameter,length,color,null,rot);
    }
    function drum(e,n,u,radius,height,color){
      add(cylinder,e,n,u,2*radius,2*radius,height,color,null,null);
    }
    function panel(a,b,d,f,color){
      const offset=p.length/3;
      const pt=([e,n,u])=>new T.Vector3(e,u,-n);
      const origin=pt(a),face=pt(b).sub(origin).cross(pt(d).sub(origin)).normalize();
      c.setHex(color);
      for(const [e,n,u] of [a,b,d,f]){
        p.push(e,u,-n);normals.push(face.x,face.y,face.z);colors.push(c.r,c.g,c.b);tex.push(0,0);
      }
      idx.push(offset,offset+1,offset+2,offset,offset+2,offset+3);
    }
    function mesh(name,material){
      const g=new T.BufferGeometry();
      for(const [key,data,size] of [["position",p,3],["normal",normals,3],["color",colors,3],["uv",tex,2]])
        g.setAttribute(key,new T.Float32BufferAttribute(data,size));
      g.setIndex(idx);g.computeBoundingBox();g.computeBoundingSphere();
      const m=new T.Mesh(g,material);m.name=name;m.castShadow=m.receiveShadow=true;
      return m;
    }
    return {box,bar,drum,panel,mesh};
  }
  return {batch,done(){cube.dispose();pipe.dispose();cylinder.dispose()}};
}
