import * as THREE from "three";

export type MapPointMeters=readonly [x:number,y:number,z:number];

/** Kernel map metres (east, north, up) to the scene's (east, up, south) axes. */
export function mapMetersToScene(point:MapPointMeters):THREE.Vector3 {
  if(!point.every(Number.isFinite))throw new RangeError("Camera focus coordinates must be finite map metres");
  return new THREE.Vector3(point[0],point[2],-point[1]);
}

export function setMapCameraFocus(camera:THREE.PerspectiveCamera,eye:MapPointMeters,target:MapPointMeters) {
  camera.position.copy(mapMetersToScene(eye));
  camera.lookAt(mapMetersToScene(target));
  camera.updateMatrixWorld(true);
}
