// Every outside package we ship has its licence in the tree, and every page or picture made elsewhere has a line in CREDITS.md.
// After build.sh --web it reads the bundler's own file list, and the hosted credits page as well.
// node checks/credits.mjs [--fault=package|page|pointer|hosted]
import assert from 'node:assert/strict';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
const read=f=>readFileSync(f,'utf8'),fault=process.argv.find(a=>a.startsWith('--fault='))?.slice(8);
let credits=read('CREDITS.md'),notice=read('NOTICE');
const licences=new Set(readdirSync('licenses').map(f=>f.replace('.LICENSE','')));
if(fault==='package')licences.delete('zod');
if(fault==='page')credits=credits.replaceAll('station9/yard.html','');

// 1. What the bundler put in the hosted page and in Demolition Day.
const seen=new Set();
for(const f of ['web.meta.json','demo-meta.json'])for(const o of Object.values(JSON.parse(read('checks/out/'+f)).outputs))for(const [path,x] of Object.entries(o.inputs)){
 const name=path.match(/.*node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1];if(name&&x.bytesInOutput)seen.add(name);
}
assert(seen.has('three'),'the file list looks empty');
const file=name=>name.replace('@noble/hashes','noble-hashes');
for(const name of seen)assert(licences.has(file(name)),name+' ships without a licence in licenses/');

// 2. The pages and picture XL fetches, as the build lists them. Any new one needs a line.
const listed=[...read('web/build-web.mjs').matchAll(/\['(?:station9|family)\/[^']+', '([^']+)'\]/g)].map(m=>m[1]);
assert(listed.length>=7,'the build no longer lists the pages this way');
for(const f of listed)assert(credits.includes('`'+f+'`'),f+' has no line in CREDITS.md');
assert(credits.includes('station9/klitsa/coast-data.ts')&&credits.includes('family/build.py')&&credits.includes('creativecommons.org/licenses/by/4.0'));
// What a page holds, by marks that survive minifying. Two pages carry their licences; the rest are covered by licenses/.
for(const f of listed.filter(f=>f.endsWith('.html'))){
 const page=read(f),row=credits.split('\n').find(l=>l.includes('`'+f+'`'));
 const has={three:/__THREE__="/.test(page),zod:/ZodNanoID/.test(page)};
 if(has.three)assert(/three\.js|same four/.test(row),f+' holds three.js and CREDITS.md does not say so');
 if(has.zod){assert(/zod|same four/.test(row),f);for(const k of ['three','zod','@noble/hashes','MutinyBIM (Apache-2.0)'])assert(page.includes('=== '+k),f+' lost the licence for '+k)}
 if(!has.three)assert(/no outside code/.test(row),f+' holds no library, but CREDITS.md does not say that');
}

// 3. Files that say "see NOTICE.txt" can be followed.
for(const f of ['NOTICE.txt','LICENSE.txt'])if(read('bench/mutiny.js').slice(0,200).includes(f))assert(fault!=='pointer'&&existsSync('bench/'+f),'bench/mutiny.js points to '+f+', which is missing');
assert(notice.includes('bench/NOTICE.txt'));

// 4. The hosted copy carries all of it, and the menu links to it.
let hosted=read('dist/web/credits.html').replaceAll('&lt;','<').replaceAll('&amp;','&');
if(fault==='hosted')hosted=hosted.replaceAll('Colin McDonnell','');
for(const f of ['NOTICE','CREDITS.md','LICENSE','bench/NOTICE.txt',...readdirSync('licenses').map(f=>'licenses/'+f)])assert(hosted.includes(read(f)),'the hosted credits page lost '+f);
assert(read('dist/web/index.html').includes('href="credits.html"'),'no link to the credits');
console.log(`Credits passed: ${[...seen].join(', ')} from the bundler, ${listed.length} pages and pictures, ${(hosted.length/1024).toFixed(0)} KB hosted`);
