import type {MachineDef} from "../spine/contract";
// MWX-250, closed and unloaded. Mutiny sweeps a conservative body including
// mirrors and full-lock tyres. Axle origin, millimetres, positive left.
export const pickup:MachineDef={
 type:"pickup",name:"Survey pickup",wheelbase:3680,track:1740,maxSteerDeg:.62*180/Math.PI,
 maxSpeed:24000,accel:5200,cab:1740,cabX:2240,
 layers:[{id:"body",x:[-1350,4793],y:[-1316,1316],z:[0,2350]}]
};
export const radius=.41;
export const pickupContacts=[0,pickup.wheelbase/1000].flatMap(f=>[1,-1].map(s=>[f,s*pickup.track/2000] as const));
