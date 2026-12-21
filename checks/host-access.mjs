import {withChrome} from './web.mjs';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
const base=process.argv[2]||'http://127.0.0.1:18796';
await withChrome(async({call,evaluate,waitFor})=>{
const go=async path=>{await call('Page.navigate',{url:base+path})};
await go('/access');
await waitFor("document.querySelector('#result')?.textContent.includes('Housing')");
for(const width of [390,1280]){
await call('Emulation.setDeviceMetricsOverride',{width,height:900,mobile:false,deviceScaleFactor:1});
assert(await evaluate('document.documentElement.scrollWidth<=innerWidth'));
writeFileSync('../../bay-'+width+'.jpg',Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:82})).data,'base64'));
}
const all=await evaluate(`Array.from(profile.options,(_,i)=>{profile.selectedIndex=i;return Array.from(test.options,(_,j)=>{test.selectedIndex=j;render(true);return document.querySelector('#status').textContent[0]}).join('')})`);
assert.deepEqual(all,['CSSCSSS','CCCCCSS','CSSCSSS','SSSSSSS','NNNNNNN']);
await evaluate("document.querySelector('footer a').click()");
await waitFor("document.getElementById('motion')?.innerText.includes('26.5 mm')");
await evaluate("document.querySelector('#fix').click()");
await waitFor("document.querySelector('#park').value==='0'||document.querySelector('#story').innerText.includes('clears')");
await go('/?intro=0');
await waitFor("document.querySelector('#xlDriveGroup a')?.pathname==='/access' && window.row?.ready");
console.log('Passed access matrix, mobile and desktop fit, reach, menu',base);
});
