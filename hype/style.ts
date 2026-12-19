export const style=`
.hype,.hype *{box-sizing:border-box}
.hype{--ink:#091a27;--mint:#82f4d8;--gold:#ffb354;color:#fffbed;font:700 14px/1.2 Helvetica,Arial,sans-serif;user-select:none;-webkit-user-select:none}
.hype [hidden],.hype[hidden]{display:none!important}
.hype button{cursor:pointer;pointer-events:auto;touch-action:manipulation;display:flex;align-items:center;justify-content:center;gap:7px;min-width:44px;min-height:44px;padding:0 12px;border-radius:9px;background:#183849;color:#fffbed;border:1px solid #64839280;font:inherit;text-transform:none;letter-spacing:0;box-shadow:0 2px 5px #05121e40}
.hype button:focus-visible,.hype input:focus-visible{outline:3px solid white;outline-offset:2px}
.hype button:active,.hype button.chosen{background:var(--gold);color:var(--ink)}
.hype button:disabled{opacity:.58;cursor:default}
.hype svg{width:21px;height:21px;flex:none}
.hype kbd{font:700 11px ui-monospace,monospace;color:inherit;border:1px solid #889ca7;border-radius:4px;padding:2px 4px;background:none}
.hype.bar{display:flex;gap:6px;align-items:center;padding:7px;margin:10px 0;background:#071622;border-radius:10px;flex-wrap:wrap}
.hype.bar button:first-child{background:var(--mint);color:var(--ink)}
.hype.bar button.settings{padding:0;color:#bee0e8}
.hype.bar .last{flex:1;min-width:130px;font-size:13px;padding:3px 6px;overflow-wrap:anywhere;color:#cae0e9}
.hype.bar .last b{color:var(--gold);margin-right:5px}
.hype.bar.racing{position:fixed;right:max(14px,env(safe-area-inset-right));top:max(14px,env(safe-area-inset-top));z-index:68;margin:0;padding:0;background:none;pointer-events:none}
.hype.bar.racing .last{display:none}
.hype.bar.racing.quay{top:91px;right:9px}
.hype.float{position:fixed;inset:0;pointer-events:none;z-index:86}
.hype .options,.hype .wheel{position:absolute;z-index:1;top:50%;left:50%;transform:translate(-50%,-50%);background:#0a1e2ff7;border:1px solid #80b6c5a8;box-shadow:0 12px 50px #030a17a1}
.hype .wheel{--size:254px;--target:54px;width:var(--size);height:var(--size);border-radius:50%;background:radial-gradient(circle,#0e2639f7 30%,#6394a3 30.5%,#0b2232ef 31%,#0b2232f7 59%,#6292a3 59.5%,#081927f2 60%)}
.hype .wheel button{position:absolute;transform:translate(-50%,-50%);width:var(--target);height:var(--target);flex-direction:column;border-radius:50%;padding:0;gap:1px;font-size:12px}
.hype .wheel button b{font:800 14px ui-monospace,monospace;color:var(--mint)}
.hype .wheel .chosen b{color:inherit}
.hype .wheel .center{left:50%;top:50%;text-align:center;background:none;border:0;box-shadow:none;color:var(--gold);font-size:12px}
.hype .options{width:min(278px,89vw);max-height:70dvh;overflow:auto;overscroll-behavior:contain;pointer-events:auto;border-radius:14px;padding:10px 14px;touch-action:pan-y}
.hype .options header{position:static;display:flex;align-items:center;justify-content:space-between;pointer-events:auto;color:var(--mint)}
.hype .options label{display:flex;align-items:center;gap:9px;cursor:pointer;min-height:44px;font-size:14px;border-top:1px solid #afcede33}
.hype .options input[type=checkbox]{margin:0;padding:0;flex:none;width:19px;height:19px;accent-color:var(--mint)}
.hype .options button{font-size:21px;padding:0}
.hype.float.racing .options,.hype.float.racing .wheel{top:max(68px,calc(env(safe-area-inset-top) + 57px));right:max(14px,env(safe-area-inset-right));left:auto;transform:none}
.hype.float.racing .options{max-height:calc(100dvh - 195px)}
.hype.float.racing.quay .options,.hype.float.racing.quay .wheel{top:145px}
.hype .feed{display:grid;gap:6px;position:absolute;top:15%;left:50%;transform:translateX(-50%);width:max-content;max-width:89%;justify-items:center}
.hype .bubble{position:relative;padding:8px 13px;background:#071927f5;color:#fffbee;border:1px solid var(--mint);border-radius:11px;box-shadow:0 4px 16px #07192745;width:max-content;max-width:95vw;line-height:1.35}
.hype .bubble b{color:var(--mint);font-size:12px;margin-right:7px}
.hype .bubble.pinned{position:absolute;transform:translate(-50%,-100%)}
.hype .bubble.pinned:after{content:"";position:absolute;bottom:-5px;left:50%;width:8px;height:8px;transform:translateX(-50%) rotate(45deg);background:#071927;border-right:1px solid var(--mint);border-bottom:1px solid var(--mint)}
.hype .bubble.reaction{border-color:#ffb35499}
.hype .bubble.reaction b{color:var(--gold)}
.hype .reaction:after{content:"";position:absolute;inset:-5px;border:2px solid var(--gold);border-radius:50px;opacity:.3}
.hype .live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@media(prefers-reduced-motion:no-preference){
 .hype.float:not(.reduced) .reaction:after{animation:hype-cheer 1.1s ease-out forwards}
 .hype.float:not(.reduced) .bubble{animation:hype-in .14s ease-out}
}
@keyframes hype-cheer{from{opacity:.75}to{opacity:0;transform:scale(1.45,2.1)}}
@keyframes hype-in{from{opacity:0}to{opacity:1}}
@media(max-width:760px),(pointer:coarse){
 .hype.bar.racing{right:max(65px,calc(env(safe-area-inset-right) + 54px));top:max(12px,env(safe-area-inset-top));gap:4px}
 .hype.bar.racing button{padding:0}
 .hype.bar.racing span,.hype.bar kbd{display:none}
 .hype.bar.racing.quay{top:87px;right:9px}
 .hype .wheel{--size:222px;--target:49px}
 .hype .feed{top:32%}
}
@media(max-width:374px){.hype.bar.racing:not(.quay){top:67px;right:10px}.hype.float.racing:not(.quay) .wheel{top:116px}}
@media(max-width:540px) and (orientation:portrait){
 .hype.bar.racing.quay{top:142px}
 .hype.float.racing.quay .wheel{top:min(192px,calc(100dvh - 345px))}
 .hype.float.racing.quay .options{top:192px;max-height:calc(100dvh - 304px)}
}
@media(max-height:520px),(max-height:600px) and (max-width:540px){
 .hype .wheel{--size:198px;--target:44px}
 .hype .wheel button{font-size:11px}
}
@media(max-height:520px) and (orientation:landscape){
 .hype.float.racing .wheel{left:auto;right:max(126px,24vw);top:max(63px,calc(50% - 100px))}
 .hype.float.racing.quay .wheel{top:clamp(5px,calc(100dvh - 316px),calc(50% - 100px));right:max(158px,calc(50% - 99px))}
 .hype.float.racing .options,.hype.float.racing.quay .options{top:12px;right:min(160px,calc(100vw - 288px));max-height:calc(100dvh - 126px)}
 .hype.bar.racing.quay{top:80px}
}
`;
