// Both plans show the same footprints. Keep this projection independent of the
// Works renderer (which loads the haul ramp) and of XL's live machinery.
export function districtPads(
 g:CanvasRenderingContext2D, districts:readonly {boundsM:{x:readonly number[],y:readonly number[]}}[],
 px:(x:number)=>number,py:(y:number)=>number,scale:number,color:string
){
 g.fillStyle=color;
 for(const {boundsM:{x,y}} of districts)g.fillRect(px(x[0]),py(y[1]),scale*(x[1]-x[0]),scale*(y[1]-y[0]));
}
