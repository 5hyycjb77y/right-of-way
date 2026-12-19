export function isTouchViewport():boolean{
 if(typeof window==="undefined")return false;
 const q=new URLSearchParams(location.search);
 if(q.get("touch")==="1")return true;
 if(q.get("touch")==="0")return false;
 return Boolean(window.matchMedia?.("(pointer: coarse)").matches||(navigator.maxTouchPoints??0)>0);
}
