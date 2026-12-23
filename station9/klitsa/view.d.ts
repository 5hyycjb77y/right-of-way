import type {Scene} from "three";
import type {Run,Measure} from "./core.js";
/** Adds the berth and the ferry, and leaves scene.userData.klitsaDraw to redraw them. */
export function mountKlitsa(scene:Scene,surface:{readonly run:Run;readonly current:Measure|null}):void;
