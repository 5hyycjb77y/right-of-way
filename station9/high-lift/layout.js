// Metres in the stationary frame of the turntable. All box dimensions
// are full extents. Positive yaw is CCW from east, looking down.
export const tableCentre=Object.freeze({e:-710.30,n:1033.90,u:16.485});
export const tableRadius=4, rimRadius=4.8, tableHalfLength=5.6;
export const tableOffset=12, guardRadius=4.55;
export const joinLip=side=>.10+.38*Math.min(1,(tableOffset-4.70-side*tableHalfLength)/8);
export const joinRail=side=>2+joinLip(side)*.52;
const parts=[];
function box(part,e,n,u,w,d,h,yaw){
  parts.push(Object.freeze({part,e,n,u,w,d,h,yaw}));
}
function rails(a,b){
  const e=(a[0]+b[0])/2,n=(a[1]+b[1])/2;
  const w=Math.hypot(b[0]-a[0],b[1]-a[1])+.008;
  const yaw=Math.atan2(b[1]-a[1],b[0]-a[0]);
  box("sill",e,n,.092,w,.089,.184,yaw);
  box("middle",e,n,.582,w,.054,.069,yaw);
  box("handrail",e,n,1.055,w,.075,.084,yaw);
}
function post(e,n,yaw,beacon=false){
  box("foot",e,n,.056,.154,.154,.112,yaw);
  box("post",e,n,.562,.091,.091,1.048,yaw);
  box("collar",e,n,.954,.104,.104,.10,yaw);
  if(beacon){
    box("base",e,n,1.139,.174,.192,.092,yaw);
    box("lens",e,n,1.277,.146,.164,.184,yaw);
    box("cover",e,n,1.391,.183,.199,.044,yaw);
  }
}
for(const side of [1,-1]){
  let previous;
  for(let i=0;i<=12;i++){
    const theta=side*(30+10*i)*Math.PI/180;
    const point=[guardRadius*Math.cos(theta),guardRadius*Math.sin(theta)];
    if(previous)rails(previous,point);
    if(i%2===0)post(...point,theta,i===2||i===10);
    if(i===0||i===12){
      const sign=i===0?1:-1,end=[sign*tableHalfLength,side*joinRail(sign)];
      rails(point,end);post(...end,0);
    }
    previous=point;
  }
}
export const turntableGuards=Object.freeze(parts);
