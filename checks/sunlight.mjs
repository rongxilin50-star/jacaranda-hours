import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';

const origin=process.env.TEST_URL||'http://127.0.0.1:3000';
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM||'/usr/bin/chromium',
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']
});
const problems=[], requests=[], results={};
const watch=page=>{
  page.on('pageerror',error=>problems.push(error.message));
  page.on('console',message=>{if(['warning','error'].includes(message.type()))problems.push(message.text());});
  page.on('request',request=>requests.push(request.url()));
  page.on('requestfailed',request=>problems.push(request.url()));
  page.on('response',response=>{if(response.status()>=400)problems.push(response.url());});
};
await mkdir('artifacts',{recursive:true});
try{
  const page=await browser.newPage({viewport:{width:1280,height:920}});
  watch(page);
  const state=()=>page.evaluate(()=>sceneStatus());
  const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:65000,polling:100});
  const click=selector=>page.locator(selector).click({force:true});
  const capture=async name=>page.screenshot({path:`artifacts/sunlight-${name}.png`,timeout:65000});
  await page.goto(origin+'/?test&still',{waitUntil:'networkidle'});
  await wait(()=>window.sceneStatus?.().frameCount>1);
  const day=await state();
  assert.ok(day.volumeActive && day.sunbeams===1);
  const dayPixels=await page.locator('#art').screenshot();
  await capture('day');
  await click('#sun');
  await wait(()=>sceneStatus().sunAmount===0 && !sceneStatus().volumeActive);
  const offPixels=await page.locator('#art').screenshot();
  assert.ok(!offPixels.equals(dayPixels));
  await capture('off');
  await click('#sun');
  await wait(()=>sceneStatus().sunAmount===1 && sceneStatus().volumeActive);
  await click('button[data-period="1"]');
  await wait(()=>sceneStatus().targetPeriod===1 && sceneStatus().mix>0 && sceneStatus().mix<1);
  const middle=await state();
  await wait(()=>sceneStatus().targetPeriod===1 && sceneStatus().mix===1);
  const dusk=await state();
  const angle=Math.acos(day.sunDirection.reduce((sum,value,i)=>sum+value*dusk.sunDirection[i],0))*180/Math.PI;
  assert.ok(angle>12&&angle<35);
  assert.ok(day.sunDirection[1]>middle.sunDirection[1]&&middle.sunDirection[1]>dusk.sunDirection[1]);
  assert.ok(dusk.volumeActive);
  await capture('dusk');
  await click('button[data-period="2"]');
  await wait(()=>sceneStatus().targetPeriod===2&&sceneStatus().mix===1);
  const night=await state();
  assert.ok(!night.volumeActive&&night.sunbeams===0&&night.lanternglow>0);
  await capture('night');
  const standalone=await browser.newPage({viewport:{width:650,height:760}});
  watch(standalone);
  const single=origin+'/standalone.html?test&still';
  const cursor=requests.length;
  await standalone.goto(single,{waitUntil:'networkidle'});
  await standalone.waitForFunction(()=>window.sceneStatus?.().volumeActive,{},{timeout:65000});
  await standalone.context().setOffline(true);
  await standalone.locator('#sun').click({force:true});
  await standalone.waitForFunction(()=>window.sceneStatus?.().sunAmount===0,{},{timeout:65000});
  assert.deepEqual(requests.slice(cursor),[single]);
  assert.deepEqual(problems,[]);
  Object.assign(results,{browser:browser.version(),dayDirection:day.sunDirection,duskDirection:dusk.sunDirection,angle,
    switches:['sun off','sun on','day to dusk','dusk to night'],offlineStandalone:true,requests});
  console.log(JSON.stringify(results,null,2));
} finally {
  await writeFile('artifacts/sunlight-results.json',JSON.stringify({results,problems},null,2)+'\n');
  await browser.close();
}
