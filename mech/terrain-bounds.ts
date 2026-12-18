/** All TIN faces lie in the convex hull of their vertices. Keep an unknown
 * unit, missing vertex or touching edge in the native movement scene. */
export function northOfSweep(value:unknown,maxYmm:number):boolean{
 const e=value as {kind?:string;linearUnit?:string;points?:{northing:number}[]};
 if(e?.kind!=="civil.grading_surface"||!Number.isFinite(maxYmm)||!Array.isArray(e.points)||e.points.length<3)return false;
 const scale=e.linearUnit==="m"?1000:e.linearUnit==="mm"?1:NaN;
 return Number.isFinite(scale)&&e.points.every(p=>Number.isFinite(p?.northing)&&p.northing*scale>maxYmm);
}
