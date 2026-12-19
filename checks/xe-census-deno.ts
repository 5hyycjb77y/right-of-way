declare const Deno:{readTextFileSync:(name:string)=>string};
(globalThis as any).readFile=(name:string)=>Deno.readTextFileSync(name);
