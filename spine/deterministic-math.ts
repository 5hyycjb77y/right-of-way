/** XENGINE experiment: reproducible point estimates, NOT interval arithmetic or proof witnesses.
 * Scope: finite gameplay angle arguments with |x| <= 2^20 radians. All actual seed-5308
 * trig inputs are audited against that range. Do not silently widen it, or switch v0.3 tapes.
 * Constants are binary64 literals. Operation order only uses specified Number arithmetic,
 * integer conversions, and correctly rounded Math.sqrt. No external library.
 */
export const MAX_TRIG_ANGLE=1048576;
const PI=3.141592653589793, HP=1.5707963267948966, QP=0.7853981633974483;
const THRQ=2.356194490192345, HP_A=1.5707963267341256, HP_B=6.077100506303966e-11,
 HP_C=2.0222662487111665e-21, HP_TAIL=8.4784276603689e-32;
// Independent binary truncations of pi/2 into three 33-bit limbs and one tail.
// Integer products of the limbs are exact on this domain; cancellations near a pole retain the tail.
function reduce(x:number,q:number){return (((x-q*HP_A)-q*HP_B)-q*HP_C)-q*HP_TAIL}
function sk(x:number){
 const z=x*x;
 return x*(1+z*(-1/6+z*(1/120+z*(-1/5040+z*(1/362880+z*(-1/39916800+z*
       (1/6227020800+z*(-1/1307674368000+z*(1/355687428096000-z/121645100408832000)))))))));
}
function ck(x:number){
 const z=x*x;
 return 1+z*(-1/2+z*(1/24+z*(-1/720+z*(1/40320+z*(-1/3628800+z*
       (1/479001600+z*(-1/87178291200+z*(1/20922789888000-z/6402373705728000))))))));
}
function quadrant(x:number){return Math.round(x/HP)}
function inRange(x:number){return Number.isFinite(x)&&Math.abs(x)<=MAX_TRIG_ANGLE}
export function sin(x:number):number {
 if(x===0)return x;
 if(!inRange(x))return NaN;
 const q=quadrant(x),r=reduce(x,q);
 switch(q&3){case 0:return sk(r);case 1:return ck(r);case 2:return -sk(r);default:return -ck(r)}
}
export function cos(x:number):number {
 if(!inRange(x))return NaN;
 const q=quadrant(x),r=reduce(x,q);
 switch(q&3){case 0:return ck(r);case 1:return -sk(r);case 2:return -ck(r);default:return sk(r)}
}
export function tan(x:number):number {
 if(x===0)return x;
 if(!inRange(x))return NaN;
 const q=quadrant(x),r=reduce(x,q),s=sk(r),c=ck(r);
 return q&1 ? -c/s : s/c;
}
function atanCore(r:number){
 const z=r*r;
 let p=0;
 for(let n=24;n>=1;n--)p=(n&1?-1:1)/(2*n+1)+z*p;
 return r+r*z*p;
}
function atanPositive(r:number){return r>0.41421356237309503 ? QP+atanCore((r-1)/(r+1)) : atanCore(r)}
export function atan2(y:number,x:number):number {
 if(y!==y||x!==x)return NaN;
 const yn=y<0||1/y===-Infinity,xn=x<0||1/x===-Infinity;
 if(y===0)return xn?(yn?-PI:PI):y;
 if(x===0)return yn?-HP:HP;
 const ay=Math.abs(y),ax=Math.abs(x);
 if(ay===Infinity)return ax===Infinity?(yn?-1:1)*(xn?THRQ:QP):yn?-HP:HP;
 if(ax===Infinity)return xn?(yn?-PI:PI):(yn?-0:0);
 const t=ay>ax?HP-atanPositive(ax/ay):atanPositive(ay/ax), a=xn?PI-t:t;
 return yn?-a:a;
}
/** General varargs used by some convex/obstacle trust adapters. Scale before squaring.
 * +/-Infinity takes precedence over NaN like Math.hypot. Norm has positive zero.
 */
export function hypot(...values:number[]):number {
 let max=0,missing=false;
 for(let i=0;i<values.length;i++){
   const a=Math.abs(values[i]!);
   if(a===Infinity)return Infinity;
   if(a!==a)missing=true;else if(a>max)max=a;
 }
 if(missing)return NaN;
 if(max===0)return 0;
 let sum=0,correction=0;
 for(let i=0;i<values.length;i++){
   const a=values[i]!/max,term=a*a-correction, next=sum+term;
   correction=(next-sum)-term;sum=next;
 }
 return Math.sqrt(sum)*max;
}
