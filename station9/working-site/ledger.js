import yard from './north-yard.json';

// North Yard is an immutable reference. It never feeds a live movement.
export function ledger(root,close){
 const panel=document.createElement('dialog');
 panel.id='shiftLedger';
 panel.setAttribute('aria-label','First Shift receipts');
 panel.innerHTML=`<style>
 #shiftLedger{width:min(510px,88vw);max-height:76dvh;overflow:auto;box-sizing:border-box;padding:0 18px 20px;background:#10252c;color:#f6f3e6;border:1px solid #739990;border-radius:15px;font:14px/1.42 system-ui;overscroll-behavior:contain}
 #shiftLedger::backdrop{background:#071c24ad}
 #shiftLedger header{display:flex;justify-content:space-between;align-items:center;position:sticky;top:0;background:#10252c;padding:12px 0}
 #shiftLedger article{border-top:1px solid #3a5256;padding:9px 0}
 #shiftLedger b{color:#88e0ca} #shiftLedger .old{color:#ffb788}
 #shiftLedger summary{cursor:pointer;padding:12px 0} #shiftLedger pre{font:11px/1.4 monospace;white-space:pre-wrap;overflow-wrap:anywhere}
 #shiftLedger button{min-height:44px;background:#f7be59;color:#142d31;padding:0 15px;border:0;border-radius:9px;font-weight:bold}
 </style><header><strong>WEST LOOP　/　07</strong><button>Close</button></header><section></section>`;
 root.append(panel);
 panel.querySelector('button').onclick=()=>panel.close();
 panel.onclose=close;
 panel.oncancel=e=>{e.preventDefault();panel.close()};
 function add(parent,tag,text,cl=''){
  const e=document.createElement(tag);e.textContent=text;e.className=cl;parent.append(e);return e;
 }
 return {get open(){return panel.open},show(state,kept){
  const box=panel.querySelector('section');box.replaceChildren();
  add(box,'h2','First Shift · revision '+state.revision);
  add(box,'p',kept?'Local shift record':'Visit only · storage unavailable or a newer record is protected.');
  add(box,'p','Mutiny checks just the level cassette and screen. The road, worker and parcel are outside that calculation.');
  if(state.hitMm!==null){
   const row=add(box,'article','');
   add(row,'b',state.phase==='held'?'Screen interlock':'Cassette interlock','old');
   add(row,'div','Projected contact at '+state.hitMm+' mm. No movement authorized.');
  }
  for(const r of state.receipts){
   const row=add(box,'article','');
   add(row,'b',r.id+' · '+r.status+(r.stale?' · superseded':''),r.stale||r.status==='Blocked'?'old':'');
   add(row,'div',r.reason);add(row,'small',r.witness+' · revision '+r.sceneRevision);
  }
  add(box,'h3','North Yard · archived comparison');
  add(box,'p','Separate model, recorded before the parked-obstacle update. The old screen contact was 1,050–1,950 mm with six unresolved items. An earlier contact could exist. Panel clearance alone does not prove service access.');
  for(const entry of [yard.changed,yard.baseline]){
   const snapshot=entry.report[0].value;
   const details=add(box,'details','');
   add(details,'summary','Revision '+snapshot.revision+' · '+snapshot.objectives.find(x=>x.id==='service-removal').state+' removal');
   for(const o of snapshot.objectives)add(details,'div',o.label+' · '+o.state);
   add(details,'pre',JSON.stringify(entry.report,null,2));
  }
  add(box,'small','Archived source '+yard.base);
  panel.showModal();panel.scrollTop=0;
 }};
}
