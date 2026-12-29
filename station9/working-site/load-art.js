// C1 cutaway. Coordinates are metres east, north, up inside the measured assembly.
export function loadArt(T,root,cassette){
 const original=cassette.material,shell=original.clone();
 shell.transparent=true;shell.opacity=.19;shell.depthWrite=false;
 const art=new T.Group(),cube=new T.BoxGeometry(),pose=new T.Object3D(),color=new T.Color();
 art.name="C1 · captive test weight";art.visible=false;cassette.add(art);
 const steel=new T.InstancedMesh(cube,new T.MeshLambertMaterial(),48);
 const paint=new T.InstancedMesh(cube,new T.MeshBasicMaterial({toneMapped:false}),32);
 for(const m of [steel,paint]){m.frustumCulled=false;art.add(m)}
 const ink=0x102e36,blue=0x365960,zinc=0xb7d4d0,mint=0x54f5c8,hot=0xff6338,ice=0xf4fff1;
 function box(m,e,n,u,w,d,h,tint,tilt=0){
  pose.position.set(e,u,-n);pose.scale.set(w,h,d);pose.rotation.z=tilt;pose.updateMatrix();
  m.setMatrixAt(m.count,pose.matrix);m.setColorAt(m.count++,color.setHex(tint));
 }
 function hide(){
  art.visible=false;
  if(cassette.material===shell)cassette.material=original;
 }
 let offset,near,far,limit,progress,disposed=false;
 function draw(state,foot){
  if(disposed)return;
  const load=state?.load;
  if(!root.visible||!foot||!load||!['over','balanced','transfer','done'].includes(state.phase))return hide();
  const t=state.phase==='done'?1:state.phase==='transfer'?state.transfer:0;
  if(art.visible&&offset===load.offsetMm&&near===load.nearN&&far===load.farN&&limit===load.shoeN&&progress===t)return;
  offset=load.offsetMm;near=load.nearN;far=load.farN;limit=load.shoeN;progress=t;
  steel.count=paint.count=0;
  // Beam ends and recessed gauges share a datum. Each white notch is 100% of one shoe.
  for(const s of [-1,1]){
   const ratio=(s<0?near:far)/limit,tint=ratio>1?hot:mint;
   box(steel,0,s*.37,.1,1.09,.086,.084,blue);
   for(const j of [-1,1])box(paint,j*.494,s*.37,.1,.108,.088,.088,tint);
   box(steel,0,s*.425,.196,.872,.154,.038,ink);
   box(paint,0,s*.425,.217,.816,.091,.006,blue);
   const length=Math.min(.816,Math.max(0,.544*ratio));
   if(length)box(paint,-.408+length/2,s*.425,.223,length,.091,.006,tint);
   box(paint,.136,s*.425,.228,.019,.14,.003,ice);
   // The cradle holds the preview. Both sets of contacts engage during the overlap.
   const pickup=Math.min(1,t/.4),release=Math.max(0,(t-.5)/.5);
   box(steel,s*.237,0,.269-.04*release,.052,.474,.065,t<.5?0xc38839:blue);
   box(steel,s*.14,0,.226+.035*pickup,.074,.474,.081,t>=.4?mint:blue);
   box(steel,s*.316,0,.246,.043,.482,.077,blue);
   for(const j of [-1,1]){
    box(steel,s*.316,j*.219,.481,.03,.03,.488,zinc);
    box(paint,s*.316,j*.219,.706,.036,.036,.038,t>=.4?mint:ice);
   }
   box(steel,s*.316,0,.717,.035,.47,.029,blue);
   box(paint,s*.316,0,.734,.039,.045,.006,mint);
  }
  // The brass slug can slide 185 mm without leaving the 500 mm housing.
  const n=offset/1000;
  box(steel,0,n,.384,.563,.109,.165,0xd6973c);
  box(steel,0,n,.467,.574,.114,.018,0xffcf68);
  box(steel,0,n,.311,.574,.114,.019,0x885528);
  for(const j of [-1,1]){
   for(const x of [-.206,-.128,.128,.206])box(steel,x,n+j*.055,.39,.035,.003,.13,ink,-.38);
   box(steel,j*.254,n,.391,.021,.118,.161,0xffca63);
  }
  // A sighting cross on the weight lines up with the two fixed green witness marks.
  box(paint,0,n,.479,.173,.112,.005,ink);
  box(paint,0,n,.483,.133,.022,.003,ice);
  box(paint,0,n,.485,.022,.094,.003,ice);
  for(const m of [steel,paint])m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true;
  cassette.material=shell;art.visible=true;
 }
 draw.dispose=()=>{
  if(disposed)return;
  hide();disposed=true;art.removeFromParent();
  for(const m of [steel,paint]){m.dispose();m.material.dispose()}
  cube.dispose();shell.dispose();
 };
 return draw;
}
