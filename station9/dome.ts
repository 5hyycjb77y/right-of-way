import data from "./dome.json";
export const dome={x:-472.5,y:-155};
export const domeRoute=[[73,10],[-145,10],[-145,-90],[-345,-90],[-345,dome.y],[dome.x,dome.y]];
export const columns=data.columns.map(c=>({...c,width:c.w??c.outline![1][0]*2,depth:c.d??-c.outline![0][1]*2}));
export const supports=columns.filter(c=>c.base<1).map(c=>({id:"Astrodome / "+c.mark,x:dome.x+c.x,y:dome.y+c.y,width:c.width,depth:c.depth,bottom:0,top:c.top,yaw:c.yaw}));
export const beams=data.beams;
