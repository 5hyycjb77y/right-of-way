// One-time adapter for the four checked archive rigs. All original joint objects
// remain live. Only rigid, opaque leaf geometry is baked into a joint's frame.
import * as T from 'three'

const probes = [
  {tailgate:1, load:1, position:1, steer:.43, stabilizers:1, slew:1.7, lift:.9, elbow:.83, extend:1, jib:.78},
  {tailgate:.43, load:.36, position:0, steer:-.37, stabilizers:.34, slew:-.73, lift:.48, elbow:.35, extend:.28, jib:.41},
  {bare:1, load:.72, steer:.2},
]

function dynamicFrames(rig) {
  const frames = new Set([rig.root, ...rig.wheels])
  const rest = []
  rig.update({})
  rig.root.traverse(o => {
    o.updateMatrix()
    rest.push([o, o.matrix.clone(), o.visible])
  })
  for (const p of probes) {
    rig.update(p)
    for (const [o, transform, visible] of rest) {
      o.updateMatrix()
      if (o.visible !== visible || !o.matrix.equals(transform)) frames.add(o)
    }
  }
  rig.update({})
  return frames
}

// A pair of 1-row floating-point lookups store linear colour, roughness and
// metalness in the channels used by a stock MeshStandardMaterial. A 16-bit
// normalized UV selects the centre of one texel without repeating RGB per vertex.
// Textures, luminous lights and transparent glass use their original materials.
function paletteFor(root) {
  const slots = new Map()
  root.traverse(o => {
    if (!o.isMesh) return
    const m = o.material
    if (m.type === 'MeshStandardMaterial' && !m.transparent && m.opacity === 1 &&
        !m.map && !m.normalMap && !m.roughnessMap && !m.metalnessMap && !m.alphaMap &&
        !m.emissive.getHex() && !m.vertexColors && m.side === T.FrontSide &&
        m.depthWrite && !m.alphaTest && !slots.has(m)) slots.set(m, slots.size)
  })
  const data = new Float32Array(slots.size * 4), colors = new Float32Array(data.length)
  for (const [m, i] of slots) {
    data.set([0, m.roughness, m.metalness, 1], i*4)
    colors.set([m.color.r, m.color.g, m.color.b, 1], i*4)
  }
  function texture(values) {
    const result = new T.DataTexture(values, slots.size, 1, T.RGBAFormat, T.FloatType)
    result.needsUpdate = true
    return result
  }
  const map = texture(data)
  const material = new T.MeshStandardMaterial({
    map:texture(colors), roughness:1, metalness:1, roughnessMap:map, metalnessMap:map
  })
  material.name = 'Rigid paint / steel / rubber'
  return {slots, material}
}

function mergeBatch({frame, parts, material}, palette) {
  const paint = material === palette.material
  const relative = new T.Matrix4()
  const inv = frame.matrixWorld.clone().invert()
  const n = new T.Matrix3(), v = new T.Vector3()
  let nv = 0, ni = 0
  for (const {geometry:g} of parts) {
    const count = g.attributes.position.count
    nv += count
    ni += g.index?.count ?? count
  }
  const pos = new Float32Array(3*nv), normals = new Int16Array(3*nv)
  const uv = paint ? new Uint16Array(2*nv) : new Float32Array(2*nv)
  const indices = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni)
  let i = 0, j = 0
  for (const o of parts) {
    const {geometry:g, material:m} = o
    const a = g.attributes
    relative.multiplyMatrices(inv, o.matrixWorld)
    n.getNormalMatrix(relative)
    const reversed = relative.determinant() < 0
    const start = i, count = a.position.count
    const lookup = (palette.slots.get(m) + .5) / palette.slots.size
    for (let k = 0; k < count; k++, i++) {
      v.fromBufferAttribute(a.position, k).applyMatrix4(relative).toArray(pos, i*3)
      v.fromBufferAttribute(a.normal, k).applyNormalMatrix(n)
      normals[i*3] = Math.round(v.x*32767)
      normals[i*3+1] = Math.round(v.y*32767)
      normals[i*3+2] = Math.round(v.z*32767)
      if (paint) {
        uv[i*2] = Math.round(lookup*65535)
        uv[i*2+1] = 32768
      } else if (a.uv) {
        uv[i*2] = a.uv.getX(k)
        uv[i*2+1] = a.uv.getY(k)
      }
    }
    const size = g.index?.count ?? count
    for (let k = 0; k < size; k++) {
      const at = reversed ? k + [0,1,-1][k%3] : k
      indices[j++] = start + (g.index ? g.index.getX(at) : at)
    }
    o.removeFromParent()
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(pos,3))
  geometry.setAttribute('normal', new T.BufferAttribute(normals,3,true))
  geometry.setAttribute('uv', new T.BufferAttribute(uv,2,paint))
  geometry.setIndex(new T.BufferAttribute(indices,1))
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  const mesh = new T.Mesh(geometry,material)
  mesh.name = 'Rigid × ' + parts.length
  mesh.castShadow = parts[0].castShadow
  mesh.receiveShadow = parts[0].receiveShadow
  frame.add(mesh)
}

// The two rear axles on the tandem carry identical wheel assemblies. Reuse
// already baked data only on exact equality, leaving each spin pivot separate.
function shareBuffers(root) {
  const previous = new Map()
  const identical = (a,b) => a.constructor === b.constructor && a.length === b.length &&
    a.every((value,index)=>value===b[index])
  root.traverse(o=>{
    if (!o.isMesh || !o.name.startsWith('Rigid × ')) return
    const g = o.geometry
    const key = [o.material.id,g.attributes.position.count,g.index.count].join('/')
    if (!previous.has(key)) previous.set(key,[])
    const candidates = previous.get(key)
    const match = candidates.find(other =>
      identical(g.index.array,other.index.array) &&
      ['position','normal','uv'].every(name=>identical(g.attributes[name].array,other.attributes[name].array)))
    if (match) o.geometry=match
    else candidates.push(g)
  })
}

export function batchRigid(rig) {
  const frames = dynamicFrames(rig)
  const palette = paletteFor(rig.root)
  const groups = new Map()
  rig.root.updateMatrixWorld(true)
  rig.root.traverse(o => {
    if (!o.isMesh || frames.has(o) || o.children.length || o.material.transparent) return
    if (!o.visible || Array.isArray(o.material) || !o.geometry.attributes.normal ||
        o.geometry.drawRange.start || o.geometry.drawRange.count !== Infinity)
      throw Error('Unexpected archive mesh ' + o.name)
    let frame = o.parent
    while (!frames.has(frame)) frame = frame.parent
    const material = palette.slots.has(o.material) ? palette.material : o.material
    const key = [frame.id, material.id, o.castShadow, o.receiveShadow, o.renderOrder].join('/')
    if (!groups.has(key)) groups.set(key, {frame, material, parts:[]})
    groups.get(key).parts.push(o)
  })
  for (const group of groups.values()) {
    if (group.parts.length > 1) mergeBatch(group,palette)
  }
  shareBuffers(rig.root)
  rig.root.updateMatrixWorld(true)
  return rig
}
