// Local metres. The occupied disc belongs to the worker, and the case is a visual accessory.
const R=.28, eps=1e-8, rail=.1;
const left=-16+rail+R, right=.5-rail-R, south=-12+rail+R, north=-1-rail-R;
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const point=(e,n)=>({e,n});
const dist2=(a,b)=>(a.e-b.e)**2+(a.n-b.n)**2;
function box(e,n,w,h,c=1,s=0) {return {e,n,w,h,c,s}}
// Heading is east toward north. Fleet's anchor is the closed body centre.
// Lowering the tailgate adds 0.40 m only at the rear, shifting the centre
// of the parked reserve 0.20 m backwards in the vehicle's own frame.
const nominal={e:-11.3,n:-3.1,h:0},cabinet=box(-4,-6.49,.8,.39);
// All crate positions and panel angles fit inside this service area.
const serviceZone=box(-4,-7.69,1.2,.81);
function validPose(p){
  return !!p&&Number.isFinite(p.e)&&Number.isFinite(p.n)&&Number.isFinite(p.h);
}
function body(p){
  const c=Math.cos(p.h),s=Math.sin(p.h);
  return box(p.e-.2*c,p.n-.2*s,3.3,1.32,c,s);
}
function obstacles(gapMm,panel,truck){
  const g=Number.isFinite(gapMm)?clamp(gapMm,0,1500)*.001:.9;
  const a=-Math.PI/2*clamp(Number.isFinite(panel)?panel:0,0,1);
  const c=Math.cos(a),s=Math.sin(a);
  return [body(truck),cabinet,box(-4,-6.95-g,1.2,.05),
    box(-4.5+.3*c-.01*s,-6.9+.3*s+.01*c,.3,.01,c,s)];
}

// The right-hand cab door is 0.87 m forward, on the side facing the deck.
// A failed exit keeps the player in the truck. Do not project a bad pose
// onto the landing or replace it with the nominal truck.
export function exitPoint(truck){
  if(!validPose(truck))return null;
  const b=body(truck),{c,s}=b;
  const x=Math.abs(c)*b.w+Math.abs(s)*b.h,y=Math.abs(s)*b.w+Math.abs(c)*b.h;
  if(b.e-x<left-R-eps||b.e+x>right+R+eps||b.n-y<south-R-eps||b.n+y>north+R+eps)return null;
  const p=point(truck.e+.87*c+1.95*s,truck.n+.87*s-1.95*c);
  return legal(p,[b,cabinet,serviceZone])?p:null;
}
// Walk to the same physical door used for the exit. Never move the truck,
// rewrite the feet, or substitute a nominal parking position on failure.
export function boardPoint(truck){
  return exitPoint(truck);
}
export function canBoard(feet,truck){
  if(!Number.isFinite(feet?.e)||!Number.isFinite(feet?.n))return false;
  const door=boardPoint(truck);
  if(!door||dist2(feet,door)>.5**2+eps)return false;
  if(truck.speed!==undefined&&(!Number.isFinite(truck.speed)||Math.abs(truck.speed)>1e-6))return false;
  // The half-metre reach fits within the door seams. Check the real foot
  // position too, so the portion of the reach circle inside the cab fails.
  return legal(feet,[body(truck),cabinet,serviceZone]);
}
function world(b,x,y){return point(b.e+b.c*x-b.s*y,b.n+b.s*x+b.c*y)}
function legal(p,obs){
  if(p.e<left-eps||p.e>right+eps||p.n<south-eps||p.n>north+eps)return false;
  for(const b of obs){
    const x=p.e-b.e,y=p.n-b.n;
    const u=Math.max(0,Math.abs(b.c*x+b.s*y)-b.w),v=Math.max(0,Math.abs(-b.s*x+b.c*y)-b.h);
    if(u*u+v*v<R*R-eps)return false;
  }
  return true;
}

// Sweep the entire disc, not just the centre at the end of a frame. In each box's
// own frame the boundary is four straight faces joined by four circular arcs.
function hit(p,de,dn,obs){
  const mag=de*de+dn*dn;
  if(mag<1e-20)return null;
  let t=1,ne=0,nn=0;
  function accept(q,x,y){
    if(q>=-eps&&q<t&&x*de+y*dn < -1e-10){t=Math.max(0,q);ne=x;nn=y}
  }
  if(de<0)accept((left-p.e)/de,1,0);
  if(de>0)accept((right-p.e)/de,-1,0);
  if(dn<0)accept((south-p.n)/dn,0,1);
  if(dn>0)accept((north-p.n)/dn,0,-1);
  for(const b of obs){
    const {w,h,c,s}=b,ox=p.e-b.e,oy=p.n-b.n;
    const x=c*ox+s*oy,y=-s*ox+c*oy,u=c*de+s*dn,v=-s*de+c*dn;
    if(Math.min(x,x+u)>w+R||Math.max(x,x+u)<-w-R||Math.min(y,y+v)>h+R||Math.max(y,y+v)<-h-R)continue;
    if(u){
      const side=u>0?-1:1,q=(side*(w+R)-x)/u;
      if(Math.abs(y+q*v)<=h+eps)accept(q,c*side,s*side);
    }
    if(v){
      const side=v>0?-1:1,q=(side*(h+R)-y)/v;
      if(Math.abs(x+q*u)<=w+eps)accept(q,-s*side,c*side);
    }
    for(let i=-1;i<=1;i+=2)for(let j=-1;j<=1;j+=2){
      const px=x-i*w,py=y-j*h,dot=px*u+py*v;
      if(dot>=0)continue;
      const disc=R*R*mag-(px*v-py*u)**2;
      if(disc<=mag*1e-15)continue;
      const q=(-dot-Math.sqrt(disc))/mag;
      if(q< -eps||q>=t)continue;
      const nx=(px+u*q)/R,ny=(py+v*q)/R;
      if(i*nx>=-eps&&j*ny>=-eps)accept(q,c*nx-s*ny,s*nx+c*ny);
    }
  }
  return t<1?{t,ne,nn}:null;
}
function visible(a,b,obs){
  const collision=hit(a,b.e-a.e,b.n-a.n,obs);
  return !collision||collision.t>1-1e-7;
}

// Candidate stances include projection onto each face or arc and intersections
// between boundaries. Intersections matter where the panel masks a cabinet edge.
function stances(target,obs){
  const candidates=[],segments=[],arcs=[];
  function add(p){if(legal(p,obs)&&!candidates.some(v=>dist2(p,v)<1e-14))candidates.push(p)}
  function segment(a,b){
    const u=b.e-a.e,v=b.n-a.n;
    const k=clamp(((target.e-a.e)*u+(target.n-a.n)*v)/(u*u+v*v),0,1);
    add(point(a.e+k*u,a.n+k*v));add(a);add(b);segments.push({a,u,v});
  }
  for(const x of [left,right])segment(point(x,south),point(x,north));
  for(const y of [south,north])segment(point(left,y),point(right,y));
  for(const b of obs){
    const {w,h}=b;
    for(const i of [-1,1]){
      segment(world(b,i*(w+R),-h),world(b,i*(w+R),h));
      segment(world(b,-w,i*(h+R)),world(b,w,i*(h+R)));
      for(const j of [-1,1]){
        const a=world(b,i*w,j*h);
        const x=target.e-a.e,y=target.n-a.n,d=Math.hypot(x,y);
        if(d>eps)add(point(a.e+R*x/d,a.n+R*y/d));
        arcs.push(a);
      }
    }
  }
  // A point on a full corner circle outside its quarter arc is inside its
  // own expanded box. The same legality test removes those extra solutions.
  for(let i=0;i<segments.length;i++){
    const {a,u,v}=segments[i];
    for(let j=0;j<i;j++){
      const b=segments[j],det=u*b.v-v*b.u;
      if(Math.abs(det)<eps)continue;
      const x=b.a.e-a.e,y=b.a.n-a.n,k=(x*b.v-y*b.u)/det,l=(x*v-y*u)/det;
      if(k>=0&&k<=1&&l>=0&&l<=1)add(point(a.e+k*u,a.n+k*v));
    }
    for(const o of arcs){
      const x=a.e-o.e,y=a.n-o.n,len=u*u+v*v,disc=R*R*len-(x*v-y*u)**2;
      if(disc<0)continue;
      for(const sign of [-1,1]){
        const k=(-x*u-y*v+sign*Math.sqrt(disc))/len;
        if(k>=0&&k<=1)add(point(a.e+k*u,a.n+k*v));
      }
    }
  }
  for(let i=0;i<arcs.length;i++)for(let j=0;j<i;j++){
    const a=arcs[i],b=arcs[j],x=b.e-a.e,y=b.n-a.n,d=Math.hypot(x,y);
    if(d<eps||d>2*R)continue;
    const k=Math.sqrt(R*R-d*d/4)/d;
    for(const sign of [-1,1])add(point(a.e+x/2-sign*k*y,a.n+y/2+sign*k*x));
  }
  return candidates.sort((a,b)=>dist2(target,a)-dist2(target,b));
}
function safelyPlaced(p,obs){
  if(legal(p,obs))return p;
  const nearest=point(clamp(p.e,left,right),clamp(p.n,south,north));
  return legal(nearest,obs)?nearest:stances(p,obs)[0]??point(-12.5,-9);
}

export function move(e,n,de,dn,gapMm,panel,truck=nominal){
  if(!Number.isFinite(e)||!Number.isFinite(n))return point(-12.5,-9);
  if(!validPose(truck))return point(e,n);
  const obs=obstacles(gapMm,panel,truck);
  let p=safelyPlaced(point(e,n),obs);
  if(!Number.isFinite(de)||!Number.isFinite(dn))return p;
  // Short advances preserve the intended direction while rounding a corner.
  const count=clamp(Math.ceil(Math.hypot(de,dn)/.12),1,128);
  for(let step=0;step<count;step++){
    let x=de/count,y=dn/count;
    for(let contact=0;contact<5&&x*x+y*y>1e-19;contact++){
      const h=hit(p,x,y,obs);
      if(!h){p=point(p.e+x,p.n+y);break}
      const {t,ne,nn}=h;
      p=point(p.e+x*t,p.n+y*t);
      const inward=x*ne+y*nn;
      x=(x-inward*ne)*(1-t);y=(y-inward*nn)*(1-t);
    }
    if(!legal(p,obs))p=safelyPlaced(p,obs);
  }
  return p;
}

// Vertices just outside the rounded corners make every polygon chord clear
// the exact radius. Visibility is still checked against the curved geometry.
function waypoints(obs){
  const nodes=[],divisions=6,r=R/Math.cos(Math.PI/(4*divisions))+.001;
  for(const b of obs)for(let i=0;i<4;i++){
    const x=i===0||i===3?b.w:-b.w,y=i<2?b.h:-b.h;
    for(let k=0;k<=divisions;k++){
      const a=(i+k/divisions)*Math.PI/2;
      const v=world(b,x+r*Math.cos(a),y+r*Math.sin(a));
      if(legal(v,obs))nodes.push(v);
      // At an exact diameter slot the gently inflated chords no longer fit.
      // Retain its true tangency points so the return path also exists.
      if(k===0||k===divisions){
        const tangent=world(b,x+R*Math.cos(a),y+R*Math.sin(a));
        if(legal(tangent,obs))nodes.push(tangent);
        const step=(k===0?1:-1)*R*Math.tan(Math.PI/(4*divisions));
        const beyond=world(b,x+R*Math.cos(a)-step*Math.sin(a),y+R*Math.sin(a)+step*Math.cos(a));
        if(legal(beyond,obs))nodes.push(beyond);
      }
    }
  }
  return nodes;
}
export function route(e,n,targetE,targetN,gapMm,panel,truck=nominal){
  if(!validPose(truck)||![e,n,targetE,targetN].every(Number.isFinite))return [];
  const obs=obstacles(gapMm,panel,truck),start=point(e,n),target=point(targetE,targetN);
  if(!legal(start,obs))return [];
  const goals=legal(target,obs)?[target]:stances(target,obs);
  if(!goals.length)return [];
  for(const goal of goals){
    if(dist2(goal,target)>dist2(goals[0],target)+eps)break;
    if(visible(start,goal,obs))return [goal];
  }
  const vertices=[start,...waypoints(obs),...goals],len=vertices.length;
  const best=new Float64Array(len).fill(Infinity),parent=new Int32Array(len).fill(-1),seen=new Uint8Array(len);
  best[0]=0;
  // Small visibility graph. First minimize distance to the tap, then walking
  // distance from the actual approach side to break equally near choices.
  for(let k=0;k<len;k++){
    let i=-1;
    for(let j=0;j<len;j++)if(!seen[j]&&(i<0||best[j]<best[i]))i=j;
    if(i<0||!Number.isFinite(best[i]))break;
    seen[i]=1;
    const v=vertices[i];
    for(let j=1;j<len;j++){
      if(seen[j])continue;
      const u=vertices[j],cost=best[i]+Math.sqrt(dist2(v,u));
      if(cost<best[j]&&visible(v,u,obs)){best[j]=cost;parent[j]=i}
    }
  }
  let chosen=-1,score=Infinity;
  for(let j=len-goals.length;j<len;j++){
    if(!Number.isFinite(best[j]))continue;
    const d=dist2(vertices[j],target);
    if(d<score-eps||(Math.abs(d-score)<eps&&best[j]<best[chosen])){score=d;chosen=j}
  }
  if(chosen<0)return [];
  const path=[];
  for(let i=chosen;i>0;i=parent[i])path.push(vertices[i]);
  return path.reverse();
}
