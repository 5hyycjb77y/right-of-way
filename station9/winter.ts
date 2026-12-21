// Rotary Square, metres east/north. Market faces south. No change to the Moves pin.
export const winter={x:445,y:95};
export const trees=[[-9,-4,7],[-22,0,6],[-24,4,8],[9,-4,6],[15,-3,10],[20,1,7],[-21,10,4],[12,6,4],[-7,7,4]];
export const stalls=[[-26,1],[-7,-3],[8,1],[19,1]];
export const poles=[-30,-15,0,15,30];
// Local east, south, full width and depth. Reserve the wheel sweep, including feet.
// These are gameplay boundaries, independent of the engineering witness.
const boxes=[
 [0,0,22,3],...[-5.7,5.7].flatMap(x=>[-2.65,2.65].map(z=>[x,z,1.9,1.55])),
 [-3,-12.4,78,7.4],[-17,-7.3,8.4,4.8],[-14,3.3,8.6,3.8],
 ...trees.map(([x,z,h])=>[x,z,h*.36,h*.36]),
 ...stalls.map(([x,z])=>[x,z,3.4,2.5]),...poles.map(x=>[x,-5.2,.2,.2])
];
export const winterSolids=boxes.map(([x,z,w,d]):[number,number,number,number]=>
 [winter.x+x-w/2,winter.y-z-d/2,winter.x+x+w/2,winter.y-z+d/2]);
