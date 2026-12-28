// The cab and the service deck share keys and a thumb strip. Leave XL's
// normal input alone until the walker actually boards Service 07.
export function controls(root,active,board,act,pause,quit,back){
  const ui=document.createElement('div');
  ui.id='highLift';
  ui.innerHTML=`<style>
    #free.servicing>:not(#highLift){display:none!important}
    #highLift {position:absolute;inset:0;z-index:48;color:#fff8e5;pointer-events:none;font:600 14px/1.38 system-ui}
    #highLift [hidden],#highLift[hidden],#free.paused #highLift{display:none!important}
    #highLift .liftNote{position:absolute;left:max(12px,env(safe-area-inset-left));top:max(12px,env(safe-area-inset-top));max-width:min(365px,72%);
      background:#102831ee;box-shadow:0 5px 23px #00131926;border-left:4px solid #ffc258;padding:11px 16px;border-radius:4px 12px 12px 4px;box-sizing:border-box}
    #highLift b{display:block;font:800 11px/1.4 system-ui;letter-spacing:1.7px;color:#ffc258}
    #highLift strong{display:block;font:750 19px/1.35 system-ui;margin:3px 0}
    #highLift span{color:#cfe2e6;font-weight:500}
    #free #highLift button{min-height:48px;min-width:46px;font:700 14px system-ui;border:1px solid #bddde460;
      touch-action:none;user-select:none;-webkit-user-select:none;background:#102831ed;color:#f4f6ee;border-radius:12px}
    #free #highLift button:active{background:#307f78}
    #free #highLift .gold{background:#ffc258;color:#102831}
    #highLift .top{position:absolute;right:max(10px,env(safe-area-inset-right));top:max(12px,env(safe-area-inset-top))}
    #highLift .row{display:flex;gap:6px;position:absolute;left:50%;transform:translateX(-50%);bottom:max(14px,env(safe-area-inset-bottom));width:min(94%,600px)}
    #highLift .row button{flex:1;padding:7px 4px}
    #highLift .main{position:absolute;bottom:calc(80px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);white-space:nowrap}
    #highLift.idle .main{bottom:30%}
    #highLift.idle .liftNote,#highLift.idle .top{top:max(15%,calc(68px + env(safe-area-inset-top)))}
    @media(max-height:480px){#highLift .liftNote{padding:6px 10px;font-size:12px;max-width:46%}#highLift strong{font-size:15px}#highLift .main{bottom:65px}}
    @media(max-width:540px){#highLift .liftNote{font-size:13px;padding:9px 11px}#highLift strong{font-size:17px}}
    #highLift #shiftStart{position:absolute;bottom:calc(30% + 53px);left:50%;transform:translateX(-50%);background:#95ebd4;color:#102831;white-space:nowrap;padding:0 18px}
    #highLift #shiftReview{position:absolute;right:max(10px,env(safe-area-inset-right));top:calc(68px + env(safe-area-inset-top));font-size:12px;padding:4px 7px}
    #highLift #shiftLedger{pointer-events:auto}
    #highLift.west b{color:#87edd3}
    #highLift.west .liftNote{border-color:#87edd3}
    @media(max-height:490px){#highLift #shiftStart{bottom:30%;left:25%} #highLift.idle:has(#shiftStart:not([hidden])) .main{left:72%}}
  </style>
  <button id="shiftStart" hidden>First Shift</button><button id="shiftReview" hidden>Receipts</button>
  <div class="liftNote" role="status"><b>HIGH LIFT　/　07</b><strong></strong><span></span></div>
  <button class="top" id="liftPause">Pause</button>
  <button class="gold main" id="liftAct"></button>
  <div class="row"><button data-lift="a">← Left</button><button data-lift="d">Right →</button>
    <button data-lift="s"></button><button class="gold" data-lift="w"></button></div>`;
  root.append(ui);
  const find=s=>ui.querySelector(s),action=find('.main'),top=find('.top'),strip=find('.row');
  const pressed=new Set(),pointers=new Map();
  const clear=()=>{pressed.clear();pointers.clear()};
  const down=k=>pressed.has(k)||[...pointers.values()].includes(k);
  for(const b of strip.children){
    b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);pointers.set(e.pointerId,b.dataset.lift)};
    b.onlostpointercapture=b.onpointerup=b.onpointercancel=e=>pointers.delete(e.pointerId);
  }
  const keys={ArrowLeft:'a',ArrowRight:'d',ArrowUp:'w',ArrowDown:'s',KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',Space:'stop'};
  function key(e){
    if(find('dialog[open]'))return;
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(!active()&&!(e.code==='KeyE'&&board()))return;
    if(e.code==='Tab')return;
    e.stopImmediatePropagation();e.preventDefault();
    if(e.type==='keyup'){pressed.delete(keys[e.code]);return}
    if(e.repeat)return;
    if(e.code==='KeyE'||e.code==='Enter'){
      if(top.textContent==='Resume')pause();else action.click();
    }
    else if(e.code==='Escape'||e.code==='KeyP')pause();
    else if(keys[e.code])pressed.add(keys[e.code]);
  }
  addEventListener('keydown',key,true);addEventListener('keyup',key,true);
  top.onclick=()=>{top.blur();if(active())pause();else back?.()};
  const set=(el,v)=>{if(el.textContent!==v)el.textContent=v};
  function show(title,detail,label,mode,paused){
    ui.hidden=!title&&!back;
    if(ui.hidden)return;
    find('.liftNote').hidden=!title;
    ui.classList.toggle('idle',!active());
    set(find('strong'),title);set(find('span'),detail);
    action.hidden=!label;set(action,label||'');
    top.hidden=!active()&&!back;set(top,active()?paused?'Resume':'Pause':'Trip');
    strip.hidden=!mode;
    for(const key of ['a','d'])find('[data-lift='+key+']').hidden=mode==='drive'&&ui.classList.contains('west');
    set(find('[data-lift=s]'),mode==='foot'?'↓ Back':'Brake / R');
    set(find('[data-lift=w]'),mode==='foot'?'↑ Walk':'Gas ↑');
    action.onclick=paused?quit:()=>{action.blur();if(!action.hidden)act()};
  }
  function work(offer,on,review,begin,inspect,repeat){
    const start=find('#shiftStart'),records=find('#shiftReview');
    start.hidden=!offer;start.onclick=begin;
    set(start,repeat?'Repeat First Shift':'First Shift');
    records.hidden=!review;records.onclick=inspect;
    ui.classList.toggle('west',on);
    set(find('b'),on?'WEST LOOP　/　FIRST SHIFT':'HIGH LIFT　/　07');
  }
  return {clear,down,show,ui,work};
}
