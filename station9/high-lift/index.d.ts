import type {Scene} from 'three';
import type {Site,Unit} from '../../machines/free';
import type {walkMode} from '../walk';

export interface HighLift {
  readonly active:boolean;
  readonly paused:boolean;
  blocks(x:number,y:number):boolean;
  pause():void;
  step():void;
  draw():void;
  read():unknown;
}
export function mount(host:{
  scene:Scene;root:HTMLElement;units:()=>readonly Unit[];obstacles:Site['obstacles'];
  surfaceAt:(e:number,n:number)=>number|null;
  walk:Awaited<ReturnType<typeof walkMode>>;available:()=>boolean;
  release:()=>void;back?:()=>void;
  bakery:ReturnType<typeof import('../drive-save').ridgeBakery>['read'];
  arrive:()=>boolean;
}):HighLift;
