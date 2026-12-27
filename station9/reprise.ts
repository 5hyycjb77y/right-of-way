// This runs inside each sandbox after the supplied self-contained show loads.
// Keep the show, receipts, replay and pick tests in charge of all moves.
export const reprise=String.raw`
addEventListener("load",()=>{
 const api=window.__tideglass;
 if(!api)return;
 const t=api.theatre,w=t.world,T=w.T,el=id=>document.getElementById(id);
 const original=api.renderer.render;
 let paint=()=>{};
 if(api.tide){
  const panel=document.createElement("div"),tools=el("tools");
  panel.style.cssText="justify-content:center;flex-wrap:wrap;gap:4px;display:none";
  tools.after(panel);
  function button(id,label,action){
   const b=document.createElement("button");b.id=id;b.textContent=label;
   b.style.cssText="min-height:44px;padding:6px 9px;font-size:14px;border:1px solid #dcbd6a;border-radius:12px;color:#ffda8b;background:#0a2536";
   b.onclick=()=>{action();b.blur()};
   b.onkeydown=e=>e.stopPropagation();panel.append(b);return b;
  }
  let working=false,phase=0,target=0,previous=0;
  // Back and forward both use the original checked cable path. At the
  // last detent the big winch still offers the original full replay.
  const back=button("windBack","↶ Wind back",()=>{working=true;api.act("back")});
  const go=button("windOn","Wind on ↷",()=>{if(t.inspect().next.act!=="again")api.act("press")});
  const rings=[];
  const shape=new T.RingGeometry(.975,1,80);
  const wave=button("wave","⚙ Surf",()=>{
   api.tide.start();target+=Math.PI*1.5;
   const material=new T.MeshBasicMaterial({color:0xffc655,side:T.DoubleSide,transparent:true,depthWrite:false});
   const m=new T.Mesh(shape,material);m.rotation.x=-Math.PI/2;
   m.position.copy(w.wave.position);m.position.y=.035;
   w.root.add(m);rings.push({m,age:0});
  });
  paint=()=>{
   const state=t.inspect(),done=state.next.act==="again",busy=t.game.busy();
   if(state.stage===0||done)working=false;
   const show=working||done;
   panel.style.display=show?"flex":"none";tools.style.display=show?"none":"";
   back.disabled=busy||state.paused;go.disabled=busy||done||state.paused;wave.disabled=!done||state.paused;
   const now=performance.now(),dt=state.paused?0:Math.min(.12,(now-previous)/1000);previous=now;
   if(!done)phase=target=0;
   if(target){
    phase+=Math.min(target-phase,dt*6.4);
    if(!state.paused){w.set.crankWave+=phase;w.pose();api.tide.tick(w.set.crankWave)}
    wave.style.background=target>phase?"#14645f":"#0a2536";
   }
   for(let i=rings.length-1;i>=0;i--){
    const ring=rings[i],m=ring.m;
    ring.age+=dt;
    if(!done||ring.age>=2.2){
     m.removeFromParent();m.material.dispose();rings.splice(i,1);continue;
    }
    m.scale.setScalar(.24+ring.age*6);m.material.opacity=1-ring.age/2.2;
   }
  };
 }else{
  // The lid only emits peek after the show has accepted a tap on a
  // packed, closed case. Follow actual lid travel for the salute.
  const night=el("night");
  const cap=w.parts.arthur.children[0].children.find(o=>o.isGroup&&o.position.y>1.4);
  let context,last=-Infinity,count=0;
  function horn(blasts){
   if(!window.AudioContext)return;
   context??=new AudioContext();context.resume();
   for(let i=0;i<blasts;i++){
    const start=context.currentTime+.06+i*.32,length=blasts===1?.45:.19;
    const voice=context.createOscillator(),level=context.createGain();
    voice.type="triangle";voice.frequency.value=154;
    level.gain.setValueAtTime(0,start);
    level.gain.linearRampToValueAtTime(.14,start+.025);
    level.gain.exponentialRampToValueAtTime(.001,start+length);
    voice.connect(level).connect(context.destination);voice.start(start);voice.stop(start+length);
   }
  }
  t.on(event=>{
   if(event!=="peek")return;
   const now=performance.now();count=now-last<5100?2:1;last=now;
   night.dataset.blasts=String(count);horn(count);
  });
  paint=()=>{
   if(t.inspect().peeking){
    night.textContent=count===1?"Toot!":"Toot toot!";
    if(cap)cap.position.y=1.62+.68*(1-w.set.lid);
   }else if(!night.hidden)night.textContent="Tap case · horn";
  };
  addEventListener("pagehide",()=>context?.close());
 }
 api.renderer.render=function(...args){paint();return original.apply(this,args)};
});
`;
