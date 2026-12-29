import type {Group} from "three";
export interface SkidPose {
  lift:number;
  curl:number;
  load:number;
  left:number;
  right:number;
  occupied:boolean;
}
export declare function makeSkid():{
  readonly root:Group;
  /** Lift, curl, and load use [0,1]. Left/right are accumulated wheel travel in metres. */
  draw(q:SkidPose):void;
};
