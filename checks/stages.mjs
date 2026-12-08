import {chromium} from 'playwright-core';
import {mkdir} from 'node:fs/promises';

const root=process.env.TEST_URL||'http://127.0.0.1:3000';
await mkdir('artifacts',{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error'||message.type()==='warning')errors.push(message.text());});
  for(let stage=1;stage<=7;stage++){
    await page.goto(`${root}/?test&still&stage=${stage}`);
    await page.waitForFunction(()=>window.sceneStatus?.().frameCount>=1,{},{timeout:50000});
    if(stage===4){
      await page.evaluate(()=>document.querySelector('button[data-period="1"]').click());
      await page.waitForFunction(()=>window.sceneStatus?.().mix===1&&window.sceneStatus?.().targetPeriod===1,{},{timeout:50000});
    }
    if(stage===6){
      await page.locator('#detail').click({force:true});
      await page.waitForFunction(()=>window.sceneStatus?.().fine);
    }
    await page.screenshot({path:`artifacts/0${stage}-stage.png`,timeout:50000});
    console.log('STAGE',stage,await page.evaluate(()=>sceneStatus()),'ERRORS',errors);
  }
  if(errors.length)throw Error(errors.join('\n'));
} finally {await browser.close();}
