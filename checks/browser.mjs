import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';

const root=process.env.TEST_URL||'http://127.0.0.1:3000';
const standaloneOnly=process.argv.includes('--standalone');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
await mkdir('artifacts',{recursive:true});
const results=[];
const seen=[];
const problems=[];
function pass(description,evidence){
  results.push({description,evidence});
  console.log('PASS',description,JSON.stringify(evidence??''));
}
function observe(page){
  page.on('request',request=>seen.push(request.url()));
  page.on('response',response=>{if(response.status()>=400)problems.push(`HTTP ${response.status()} ${response.url()}`);});
  page.on('requestfailed',request=>problems.push(`${request.failure()?.errorText} ${request.url()}`));
  page.on('pageerror',error=>problems.push(error.message));
  page.on('console',message=>{if(['error','warning'].includes(message.type()))problems.push(message.text());});
}
try{
  if(!standaloneOnly){
    const page=await browser.newPage({viewport:{width:1280,height:920}});
    page.setDefaultTimeout(65000);
    observe(page);
    const state=()=>page.evaluate(()=>sceneStatus());
    const wait=(predicate,arg,timeout=65000)=>page.waitForFunction(predicate,arg,{polling:110,timeout});
    const click=selector=>page.locator(selector).click({force:true});
    const painted=()=>wait(()=>window.sceneStatus?.().frameCount>1);
    const screen=(name)=>page.screenshot({path:`artifacts/${name}.png`,timeout:65000});
    const period=async(number)=>{
      await click(`button[data-period="${number}"]`);
      await wait(n=>sceneStatus().targetPeriod===n&&sceneStatus().mix===1,number);
      assert.equal(await page.locator(`button[data-period="${number}"]`).getAttribute('aria-pressed'),'true');
    };

    await page.goto(root+'/?test&still',{waitUntil:'networkidle'});
    await painted();
    const day=await state();
    assert.match(day.webgl,/WebGL 2/);
    assert.ok(day.reflections>0&&day.calls>1&&day.volumeActive);
    assert.ok(await page.locator('#failure').isHidden());
    pass('本地 HTTP、WebGL 2、反射缓冲、昼间首帧',{version:day.webgl,drawCalls:day.calls,renderSize:[day.width,day.height]});
    await screen('day');
    const art=page.locator('#art');
    const artSize=await art.boundingBox();
    const clip=(x,y,w,h)=>({x:artSize.x+artSize.width*x,y:artSize.y+artSize.height*y,width:artSize.width*w,height:artSize.height*h});
    const waterClip=clip(.06,.55,.48,.14);
    const lawnClip=clip(.03,.77,.43,.17);
    const canopyClip=clip(.04,.06,.47,.15);
    const beforeWater=await page.screenshot({clip:waterClip});
    const beforeLawn=await page.screenshot({clip:lawnClip});
    const beforeCanopy=await page.screenshot({clip:canopyClip});
    await click('#pause');
    await wait(()=>!sceneStatus().paused&&sceneStatus().t>=.9);
    await click('#pause');
    const moving=await state();
    assert.ok(moving.shaderTime>=.9&&moving.reflections>day.reflections);
    assert.ok(moving.gullVisible&&moving.petalCount>0);
    assert.notEqual(moving.trip[0][0],day.trip[0][0]);
    assert.notEqual(moving.trip[0][1],day.trip[0][1]);
    assert.notEqual(moving.trip[0][3],day.trip[0][3]);
    assert.ok(moving.trip.some(boat=>boat[2]));
    assert.notDeepEqual(moving.traffic,day.traffic);
    assert.ok(!(await page.screenshot({clip:waterClip})).equals(beforeWater));
    assert.ok(!(await page.screenshot({clip:lawnClip})).equals(beforeLawn));
    assert.ok(!(await page.screenshot({clip:canopyClip})).equals(beforeCanopy));
    pass('水波、全水域碎光、反射更新，渡轮平移、浮动、尾波，花冠与草叶逐帧变化，落花和海鸥活动，桥上车辆移动',
      {sceneSeconds:moving.t,petals:moving.petalCount,boats:moving.trip.length,drawCalls:moving.calls});
    const stopTime=moving.t;
    await page.waitForTimeout(450);
    assert.equal((await state()).t,stopTime);
    assert.ok((await state()).paused);
    pass('暂停冻结场景时钟，继续推进动画');

    const stopWater=await page.screenshot({clip:waterClip});
    await page.locator('#scene').click({position:{x:artSize.width*.39,y:artSize.height*.636},force:true});
    await wait(()=>sceneStatus().ripples===1);
    const rippleWater=await page.screenshot({clip:waterClip});
    assert.ok(!rippleWater.equals(stopWater));
    await page.locator('#scene').click({position:{x:artSize.width*.29,y:artSize.height*.854},force:true});
    await wait(()=>sceneStatus().winds===1&&sceneStatus().gust>.6);
    const windState=await state();
    assert.ok(windState.petalCount>moving.petalCount);
    pass('点击水面产生涟漪，点击草地触发局部风形并增加落花',{wind:windState.gust,petals:windState.petalCount});
    await click('#pause');
    await wait(t=>sceneStatus().t>t+4.8,stopTime);
    await click('#pause');
    await wait(()=>sceneStatus().gust<.30);
    pass('阵风随场景时间衰减，点击涟漪已触发且场景时间已越过其着色器衰减区间');

    await click('#sun');
    await wait(()=>sceneStatus().sunAmount===0);
    assert.equal((await state()).sunbeams,0);
    assert.equal((await state()).volumeActive,false);
    await click('#sun');
    await wait(()=>sceneStatus().sunAmount===1);
    assert.equal((await state()).sunbeams,1);
    pass('阳光开关同步调整穿冠光和草坪斑驳光');

    const coarse=await page.screenshot({clip:canopyClip});
    await click('#detail');
    await wait(()=>sceneStatus().fine);
    assert.ok(!(await page.screenshot({clip:canopyClip})).equals(coarse));
    assert.equal(await page.locator('#detail').getAttribute('aria-pressed'),'true');
    await screen('fine');
    await click('#detail');
    pass('字符精细度切换产生不同纹理');

    await click('button[data-period="1"]');
    await wait(()=>sceneStatus().targetPeriod===1&&sceneStatus().mix<1);
    await period(1);
    await screen('dusk');
    await period(2);
    const night=await state();
    assert.equal(night.night,1);
    assert.equal(night.sunbeams,0);
    assert.equal(night.volumeActive,false);
    assert.ok(night.lanternglow>0&&!night.gullVisible);
    await screen('night');
    pass('白天、暖色傍晚、冷色夜间平滑切换，夜间园灯开启、日光与海鸥关闭');

    await click('#quiet');
    await page.waitForSelector('body.quiet',{state:'attached'});
    assert.ok(await page.locator('.toolbar').isHidden());
    await screen('quiet');
    await page.keyboard.press('Escape');
    assert.ok(await page.locator('.toolbar').isVisible());
    await click('#full');
    await wait(()=>Boolean(document.fullscreenElement?.id==='frame'||document.querySelector('.frame.expanded'))&&document.querySelector('#full').getAttribute('aria-pressed')==='true');
    const native=await page.evaluate(()=>document.fullscreenElement?.id==='frame');
    assert.equal(await page.locator('#full').getAttribute('aria-pressed'),'true');
    await click('#full');
    await wait(()=>!document.fullscreenElement&&!document.querySelector('.frame.expanded')&&document.querySelector('#full').getAttribute('aria-pressed')==='false');
    pass('纯享模式、Esc 退出、全屏进入与退出',{native});

    await page.setViewportSize({width:390,height:844});
    await wait(()=>document.querySelector('#art').getBoundingClientRect().width<390&&sceneStatus().width<390);
    await click('#auto');
    const automaticStart=(await state()).t;
    assert.equal(await page.locator('#auto').getAttribute('aria-pressed'),'true');
    await click('#pause');
    await wait(()=>!sceneStatus().paused);
    await wait(()=>sceneStatus().targetPeriod===0&&sceneStatus().mix===1,undefined,150000);
    const automaticEnd=await state();
    assert.ok(automaticEnd.t-automaticStart>=16);
    await click('#auto');
    await click('#pause');
    assert.equal(await page.locator('#auto').getAttribute('aria-pressed'),'false');
    pass('自动轮播由夜间回到白天',{sceneSeconds:automaticEnd.t-automaticStart,resolution:automaticEnd.resolution});

    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
    await screen('mobile');
    pass('390 像素窄屏重排与画布更新');
  }

  const local=await browser.newPage({viewport:{width:760,height:820}});
  observe(local);
  const requestCount=seen.length;
  await local.goto(root+'/standalone.html?test&still',{waitUntil:'networkidle'});
  await local.waitForFunction(()=>window.sceneStatus?.().frameCount>0,{},{timeout:65000});
  const offline=await local.evaluate(()=>sceneStatus());
  assert.match(offline.webgl,/WebGL 2/);
  const documentRequests=seen.slice(requestCount);
  assert.ok(documentRequests.every(url=>url===root+'/standalone.html?test&still'||url.startsWith('data:')));
  await local.context().setOffline(true);
  await local.locator('button[data-period="2"]').click({force:true});
  await local.waitForFunction(()=>window.sceneStatus?.().night===1,{},{timeout:65000});
  pass('单文件 HTML 经本地 HTTP 加载，无外部依赖请求，断网后仍可切换时段',{width:offline.width,requests:documentRequests});
  assert.ok(seen.every(address=>address.startsWith(root)||address.startsWith('file:')||address.startsWith('data:')),'检测到外部请求');
  assert.deepEqual(problems,[]);
  pass('零网络失败、零浏览器错误或警告、零外部资源请求',{requests:[...new Set(seen)]});
} finally {
  await writeFile(standaloneOnly?'artifacts/standalone-results.json':'artifacts/browser-results.json',JSON.stringify({browser:browser.version(),results,problems},null,2)+'\n');
  await browser.close();
}
