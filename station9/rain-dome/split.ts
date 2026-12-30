// Graphics Ramp03 Split56, adapted for the removable baseball deck.
// Partition original placement rows and scalar indices BEFORE sector merging.
import {columns,type Raw} from './dome-pack';
import kit from './stand-kit.json';
export const ids=['fixed','E','W','base'] as const;
export type Owner=typeof ids[number];
type Ranges=Partial<Record<Owner,number[][]>>;
type Stream={sha:string;ranges:Partial<Record<'midx'|'places'|'wheel'|'foot'|'body',Ranges>>};
export const streams:Record<string,Stream>=kit.streams;
const ensure=(test:unknown,m:string)=>{if(!test)throw Error(m)};
const cols=(a:Int32Array,n:number)=>{ensure(a.length%n===0,'column width');return columns(a,n)};
function delta(C:ArrayLike<number>[]){
 const dst=new Int32Array(C.length*C[0].length);let i=0
 for(const a of C){let prev=0;for(const v of Array.from(a)){dst[i++]=v-prev;prev=v}}
 return dst
}
export function partition(n:number,r:Ranges={},unit=1){
 const a=new Uint8Array(n)
 for(const id of [1,2,3])for(const [off,len] of r[ids[id]]||[]){
  ensure(Number.isSafeInteger(off)&&Number.isSafeInteger(len)&&off>=0&&len>0&&off+len<=n&&off%unit===0&&len%unit===0,'bad range')
  for(let i=off;i<off+len;i++){ensure(!a[i],'overlap');a[i]=id}
 }
 return a
}
export function split56(raw:Raw,entry:Stream){

 ensure(entry&&raw.arrays.shapes,'visual stream only')
 if(!entry.ranges.places&&!entry.ranges.midx)return {fixed:raw}
 const A=raw.arrays,P=cols(A.places,4),S=cols(A.shapes,20),M=cols(A.merged,6),I=cols(A.midx,1)[0],V=cols(A.mpos,3)
 const pi=partition(P[0].length,entry.ranges.places),mi=partition(I.length,entry.ranges.midx,3)
 const result:Partial<Record<Owner,Raw>>={},seen=new Uint8Array(pi.length),used=new Uint8Array(mi.length)
 for(let id=0;id<4;id++){
  const Q=P.map(()=>[] as number[]),R=S.map(a=>a.slice()),B=M.map(()=>[] as number[]),F=V.map(()=>[] as number[]),K:number[]=[]
  for(let j=0;j<S[0].length;j++){
   const first=Q[0].length
   R[5][j]=first
   for(let sector=0;sector<12;sector++){
    R[7+sector][j]=Q[0].length-first
    ensure(S[7+sector][j]>=0&&S[8+sector][j]>=S[7+sector][j]&&S[5][j]+S[8+sector][j]<=pi.length,'sector bounds')
    for(let i=S[5][j]+S[7+sector][j];i<S[5][j]+S[8+sector][j];i++)if(pi[i]===id){
     ensure(!seen[i]++,'duplicate place')
     for(let k=0;k<4;k++)Q[k].push(P[k][i])
    }
   }
   R[19][j]=Q[0].length-first
   // Keep original population in R[6] so the sector grouping rule is unchanged.
  }
  for(let j=0;j<M[0].length;j++){
   ensure(M[2][j]>=0&&M[2][j]+M[3][j]<=V[0].length&&M[4][j]>=0&&M[4][j]+M[5][j]<=mi.length&&M[5][j]%3===0,'merged bounds')
   const base=F[0].length,first=K.length,map=new Map<number,number>()
   for(let i=M[4][j];i<M[4][j]+M[5][j];i++)if(mi[i]===id){
    ensure(!used[i]++,'duplicate index')
    const v=I[i];ensure(v>=0&&v<M[3][j],'vertex outside row')
    if(!map.has(v)){
     map.set(v,map.size)
     for(let k=0;k<3;k++)F[k].push(V[k][M[2][j]+v])
    }
    K.push(map.get(v)!)
   }
   if(K.length!==first)[M[0][j],M[1][j],base,map.size,first,K.length-first].forEach((v,k)=>B[k].push(v))
  }
  if(K.length||Q[0].length)result[ids[id]]={head:raw.head,arrays:{...A,places:delta(Q),shapes:delta(R),mpos:delta(F),midx:delta([K]),merged:delta(B)}}
 }
 ensure(seen.every(x=>x===1)&&used.every(x=>x===1),'unclaimed stream data')
 return result
}
