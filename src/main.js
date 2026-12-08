import * as T from 'three';
import {createHarbour,createBoats} from './harbour.js';
import {createGarden,createPetals} from './garden.js';
import {createSky,createWater,createGulls,environment} from './atmosphere.js';
import {createPrint} from './print.js';
import './style.css';
import {shoreZ} from './geometry.js';

const canvas=document.querySelector('#scene');
const art=document.querySelector('#art');
const frame=document.querySelector('#frame');
const query=new URLSearchParams(location.search);
const stage=Math.max(1,Math.min(7,Number(query.get('stage'))||7));
const diagnostics=query.has('test');
const byId=id=>document.getElementById(id);

function start() {
  const renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
  renderer.setClearColor('#c4a9cc');
  renderer.shadowMap.enabled=stage>=2;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=stage>=2;
  const scene=new T.Scene();
  scene.fog=new T.FogExp2('#b0aac5',.0091);
  const camera=new T.PerspectiveCamera(44,.88,.06,205);
  camera.position.set(0,2.42,9);
  camera.lookAt(-.10,2.12,-35);
  const uniforms=Object.fromEntries(['top','horizon','cloud','shade','water','deep','glint','sun'].map(name=>[name,{value:new T.Color()}]));
  Object.assign(uniforms,{time:{value:0},sunlight:{value:1},afterDark:{value:0},gust:{value:0},sunDirection:{value:new T.Vector3()}});
  createSky(scene,uniforms);
  const {update:setEnvironment,sun:daylight}=environment(scene,uniforms);
  const harbour=createHarbour(scene,stage>=2);
  const garden=createGarden(scene,uniforms,stage>=2,stage>=3);
  const water=createWater(scene,uniforms,renderer,stage);
  const boats=stage>=3?createBoats(scene):()=>{};
  const gulls=stage>=3?createGulls(scene):()=>false;
  const petals=stage>=3?createPetals(scene,garden.flowerGeo,garden.flowerColors):()=>0;
  const print=createPrint(renderer,daylight,uniforms);
  let targetPeriod=0, previous=0, mix=1, auto=false, paused=false, sun=true, sunAmount=1, fine=false;
  let weights=[1,0,0], startWeights=weights;
  let sincePeriod=0,t=0,gust=0,windStart=-100,last=0,shadowTick=-100,reflectionTick=-100,night=0;
  let frameCount=0, ripples=0, winds=0, petalCount=0, gullVisible=false;
  let width=0,height=0;
  const times=[];
  let resolution=Math.min(1.45,window.devicePixelRatio||1), slow=0, fast=0;
  let dirty=true, needsResize=true;
  const buttons=[...document.querySelectorAll('[data-period]')].filter(el=>el instanceof HTMLButtonElement);
  const names=['午后 · 01','暮色 · 02','夜港 · 03'];
  const press=(button,state)=>button.setAttribute('aria-pressed',String(state));
  function selectPeriod(n) {
    if(n===targetPeriod||stage<4)return;
    previous=targetPeriod;
    startWeights=weights;
    targetPeriod=n;mix=0;sincePeriod=t;dirty=true;
    for(const button of buttons)press(button,Number(button.dataset.period)===n);
    art.dataset.period=n;
    byId('scene-label').textContent=names[n];
  }
  function setQuiet(value){
    document.body.classList.toggle('quiet',value);
    press(byId('quiet'),value);
    byId('exit-quiet').hidden=!value;
    if(value)byId('exit-quiet').focus({preventScroll:true});
    else byId('quiet').focus({preventScroll:true});
    needsResize=true;dirty=true;
  }
  for(const button of buttons)button.addEventListener('click',()=>selectPeriod(Number(button.dataset.period)));
  byId('auto').addEventListener('click',()=>{
    auto=!auto;sincePeriod=t;press(byId('auto'),auto);
  });
  byId('pause').addEventListener('click',()=>{
    paused=!paused;press(byId('pause'),paused);
    byId('pause').lastElementChild.textContent=paused?'继续':'暂停';
    byId('pause').title=paused?'继续':'暂停';
    dirty=true;
  });
  byId('sun').addEventListener('click',()=>{sun=!sun;press(byId('sun'),sun);dirty=true;});
  byId('detail').addEventListener('click',()=>{fine=!fine;press(byId('detail'),fine);dirty=true;});
  byId('quiet').addEventListener('click',async()=>{
    if(document.fullscreenElement)await document.exitFullscreen();
    if(frame.classList.contains('expanded')){
      frame.classList.remove('expanded');
      press(byId('full'),false);
    }
    setQuiet(true);
  });
  byId('exit-quiet').addEventListener('click',()=>setQuiet(false));
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    if(document.body.classList.contains('quiet'))setQuiet(false);
    if(frame.classList.contains('expanded')){
      frame.classList.remove('expanded');
      press(byId('full'),false);
      needsResize=true;dirty=true;
    }
  });
  byId('full').addEventListener('click',async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await frame.requestFullscreen();
    }catch{
      frame.classList.toggle('expanded');
      press(byId('full'),frame.classList.contains('expanded'));
      needsResize=true;dirty=true;
    }
  });
  document.addEventListener('fullscreenchange',()=>{
    press(byId('full'),Boolean(document.fullscreenElement));needsResize=true;dirty=true;
  });
  if((diagnostics&&query.has('still'))||window.matchMedia('(prefers-reduced-motion: reduce)').matches)byId('pause').click();
  const ray=new T.Raycaster(), coords=new T.Vector2();
  const plane=new T.Plane(new T.Vector3(0,1,0),0);
  const hit=new T.Vector3();
  canvas.addEventListener('click',event=>{
    const rect=canvas.getBoundingClientRect();
    coords.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
    ray.setFromCamera(coords,camera);
    if(!ray.ray.intersectPlane(plane,hit)||hit.z < -145)return;
    if(hit.z < shoreZ){water.click(hit.x,hit.z,t);ripples++;}
    else {windStart=t;winds++;}
    dirty=true;
  });
  new ResizeObserver(()=>{needsResize=true;dirty=true;}).observe(art);
  function resize(){
    const r=art.getBoundingClientRect();
    width=Math.max(1,Math.round(r.width*resolution));height=Math.max(1,Math.round(r.height*resolution));
    renderer.setSize(width,height,false);
    camera.aspect=width/height;camera.updateProjectionMatrix();
    print.resize(width,height);
    needsResize=false;reflectionTick=-100;
  }
  function loop(now) {
    requestAnimationFrame(loop);
    if(document.hidden){last=now;return;}
    const rawDt=(now-last)/1000,dt=last===0?0:Math.min(.65,rawDt);
    last=now;
    if(!paused&&!document.hidden&&stage>=3)t+=dt;
    if(auto&&t-sincePeriod>16)selectPeriod((targetPeriod+1)%3);
    if(auto&&!paused&&t>0&&t-sincePeriod>16)sincePeriod=t;
    const before=mix, oldSun=sunAmount;
    mix=Math.min(1,mix+dt*.51);
    sunAmount=T.MathUtils.lerp(sunAmount,Number(sun),1-Math.exp(-dt*6));
    if(Math.abs(sunAmount-Number(sun))<.002)sunAmount=Number(sun);
    const transition=before!==1||oldSun!==sunAmount;
    if((paused||stage<3)&&!dirty&&!transition)return;
    if(needsResize)resize();
    const worldTime=stage>=3?t:0;
    uniforms.time.value=worldTime;
    const breathe=Math.max(0,Math.sin(worldTime*.178-.7)-.56)*.54;
    const age=Math.max(0,worldTime-windStart);
    gust=Math.min(1,breathe+(age<3.7?Math.exp(-age*.72)*.87:0));
    uniforms.gust.value=gust;
    const eased=mix*mix*(3-2*mix);
    weights=startWeights.map((weight,i)=>weight*(1-eased)+(i===targetPeriod?eased:0));
    night=setEnvironment(weights,sunAmount);
    for(const [mat,power,base=0] of harbour.lamps)mat.emissiveIntensity=base*(1-night)+power*Math.pow(night,.88);
    garden.light(night);
    harbour.update(worldTime);
    boats(worldTime);gullVisible=gulls(worldTime,night);petalCount=petals(worldTime,gust);
    if(stage>=2&&night<.97&&(transition||worldTime-shadowTick>.54)){
      renderer.shadowMap.needsUpdate=true;shadowTick=worldTime;
    }
    if(dirty||transition||worldTime-reflectionTick>.17){
      water.reflect(camera);reflectionTick=worldTime;
    }
    print.draw(scene,camera,stage,fine,resolution,night,uniforms.sunlight.value);
    frameCount++;
    dirty=false;
    if(!paused&&stage>=3&&frameCount>1&&rawDt>0){
      times.push(Math.min(rawDt,.25));if(times.length>12)times.shift();
      if(times.length===12&&frameCount%12===0){
        const avg=times.reduce((a,b)=>a+b,0)/12;
        slow=avg>.036?slow+1:0;fast=avg<.020?fast+1:0;
        const next=slow>=2?Math.max(.62,resolution-.19):fast>=4?Math.min(Math.min(1.45,window.devicePixelRatio||1),resolution+.12):resolution;
        if(next!==resolution){resolution=next;needsResize=true;slow=fast=0;}
      }
    }
  }
  if(diagnostics)window.sceneStatus=()=>({
    stage, targetPeriod, previous, mix, t, paused, sun, sunAmount, fine, auto, frameCount, night, gust, ripples, winds, petalCount, gullVisible, width,height,resolution,
    sunbeams:uniforms.sunlight.value, sunDirection:uniforms.sunDirection.value.toArray(), volumeActive:print.volumeActive, shaderTime:uniforms.time.value,
    reflections:water.reflectionCount, trip:boats.models?.map(({model,wake})=>[model.position.x,model.position.y,wake.visible,wake.material.uniforms.time.value]),
    traffic:harbour.vehicles.map(car=>car.position.x), lanternglow:night*2.4,
    calls:print.calls, webgl:renderer.getContext().getParameter(renderer.getContext().VERSION)
  });
  if(query.get('view')==='dusk')selectPeriod(1);
  requestAnimationFrame(loop);
}

try{start();}
catch(error){console.error(error);byId('failure').hidden=false;}
