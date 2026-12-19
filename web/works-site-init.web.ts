import {ensureWorksSite as loadWorksSite} from "./works-site.web";

export async function ensureWorksSite(opts?:{priority?:"high"|"low"}):Promise<void>{
 await loadWorksSite(opts);
}
