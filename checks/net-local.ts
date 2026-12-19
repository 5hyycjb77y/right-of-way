// Test only. Offline HTML exceeds the per-asset cap. Serve those same bytes
// from a gzip file in the local asset binding without touching Neon's build.
import worker from "../server/worker";
export {MatchRoom,BudgetGate} from "../server/worker";
export default {
 async fetch(req:Request,env:Parameters<typeof worker.fetch>[1]){
  if(new URL(req.url).pathname!=="/")return worker.fetch(req,env);
  const page=await env.ASSETS.fetch(new URL("/page.gz",req.url));
  if(!page.ok)return page;
  return new Response(page.body!.pipeThrough(new DecompressionStream("gzip")),{headers:{"Content-Type":"text/html; charset=utf-8"}});
 }
};
