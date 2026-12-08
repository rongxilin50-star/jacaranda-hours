import * as T from 'three';
import { random, vector as v, color, material, mesh, box, group, line, batch, cube, mergeStatic } from './geometry.js';

function shellGeometry() {
  const positions=[], indices=[];
  const rows=30, cols=34;
  for(let side=0;side<2;side++) for(let i=0;i<=rows;i++) {
    const t=i/rows;
    const width=Math.max(.013,Math.sin(Math.PI*t*.94)**.83)*(1-.64*t);
    for(let j=0;j<=cols;j++) {
      const a=(j/cols*2-1)*1.34;
      positions.push(width*Math.sin(a)-.10*Math.sin(t*Math.PI),
        Math.pow(t,1.26)*1.12+.37*Math.sin(t*Math.PI)*Math.cos(a)-side*.022,
        -.74+1.36*t-.46*Math.sin(Math.PI*t)*Math.cos(a));
    }
  }
  const count=(rows+1)*(cols+1);
  for(let side=0;side<2;side++) for(let i=0;i<rows;i++) for(let j=0;j<cols;j++) {
    const a=i*(cols+1)+j+side*count,b=a+1,c=a+cols+1,d=c+1;
    indices.push(...(side?[a,b,c,b,d,c]:[a,c,b,b,c,d]));
  }
  for(let i=0;i<rows;i++) for(const j of [0,cols]) {
    const a=i*(cols+1)+j,b=a+cols+1;
    indices.push(a,b,a+count,b,b+count,a+count);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  return geo;
}

function opera(parent, lamps) {
  const house=group(parent,5.2,0,-39);
  house.rotation.y=-.10;
  const sandstone=material('#c5a398'), edges=material('#e8cfb7');
  const tile=material('#fff9f3',{side:T.DoubleSide,emissive:'#f7c8a8',emissiveIntensity:0});
  tile.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 shellPoint;').replace('#include <begin_vertex>','#include <begin_vertex>\nshellPoint=position;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 shellPoint;').replace('#include <color_fragment>',`#include <color_fragment>
      float row=abs(fract((shellPoint.y+shellPoint.z*.13)*39.)-.5);
      float seam=abs(fract((shellPoint.x+.04*floor(shellPoint.y*41.))*31.)-.5);
      diffuseColor.rgb*=1.-.085*smoothstep(.42,.49,max(row,seam));`);
  };
  lamps.push([tile,.77,.26]);
  const window=material('#76687f',{emissive:'#ffab57',emissiveIntensity:0});
  lamps.push([window,1.25]);
  box(house,sandstone,0,.13,0,12,.75,5.2);
  box(house,edges,0,.54,-.1,12.2,.14,5.35);
  for(let i=0;i<5;i++) box(house,sandstone,2.6,.12+i*.079,2.88-i*.14,5.8,.085,.22);
  const glass=[];
  for(let i=0;i<53;i++) glass.push({x:-5.65+i*.216,y:.35,z:2.61,sx:.12,sy:.24,sz:.045});
  batch(house,cube,window,glass);
  const shape=shellGeometry();
  const shells=[
    [-3.87,.45,-.95,3.15,2.70,3.6,-.53],[-2.03,.45,-1.26,3.84,4.77,4.1,-.58],
    [.46,.46,-1.22,4.1,5.75,4.1,-.61],[2.37,.46,-.94,3.62,4.72,3.75,.36],
    [-3.11,.46,.71,3.38,3.21,3.45,-.34],[-.88,.44,.88,3.72,4.88,3.45,-.43],
    [1.25,.45,.76,3.42,4.17,3.38,.47],[3.79,.5,.45,2.71,2.53,2.86,.66],
  ];
  for(const [x,y,z,w,h,d,r] of shells) {
    const unit=group(house,x,y,z);unit.rotation.y=r;
    mesh(unit,shape,tile).scale.set(w,h,d);
    const wall=[], panes=[];
    for(let j=-7;j<=7;j++) {
      const xn=j/7;
      const rise=(1-xn*xn)**.72;
      const foot=v(xn*w*.35,.04,d*.16);
      const top=v(xn*w*.35,h*(.05+.55*rise),d*(.17+.29*rise));
      wall.push(...foot.toArray(),...top.toArray());
      if(j>-7){
        const k=(j+7)*2;
        panes.push(k-2,k,k-1,k-1,k,k+1);
      }
      line(unit,[foot,top],.013,edges,4);
    }
    const glazing=new T.BufferGeometry();
    glazing.setAttribute('position',new T.Float32BufferAttribute(wall,3));
    glazing.setIndex(panes);
    glazing.computeVertexNormals();
    window.side=T.DoubleSide;
    mesh(unit,glazing,window);
  }
  mergeStatic(house,object=>object.material!==tile);
}

function city(parent, lamps, detail) {
  const rnd=random(4543);
  const bands=[
    {z:-109, count:48, left:-61, gap:2.7, base:2, height:11, colors:['#889eb7','#aba7bd','#8b9ab4','#a3aabe']},
    {z:-78, count:31, left:-46, gap:2.95, base:.6, height:13, colors:['#8389a6','#9494a9','#a89cad','#879bae','#a5a5b6']},
    {z:-54, count:34, left:-42, gap:2.45, base:.35, height:2.25, colors:['#b59192','#d9b8ab','#a693a5','#c1a4aa','#c7aeb3']}
  ];
  const structures=[], trim=[], windows=[], roof=[], lit=[], terraces=[], rail=[], people=[], strings=[];
  for(const band of bands) {
    for(let i=0;i<band.count;i++) {
      const x=band.left+i*band.gap+(rnd()-.5)*band.gap*.65;
      const z=band.z+(rnd()-.5)*(band.z<-60?13:3);
      const w=band.gap*(.6+rnd()*.53),d=w*(.7+rnd()*.65);
      const landmark=Math.exp(-(((x+21)/9)**2));
      const h=band.z<-60?band.base+band.height*(.12+rnd()*.69)*(1+landmark*.8):band.base+.65+rnd()*band.height;
      const tint=color(band.colors[Math.floor(rnd()*band.colors.length)]);
      structures.push({x,y:h*.5,z,sx:w,sy:h,sz:d,tint});
      roof.push({x,y:h+.09,z,sx:w*1.035,sy:.18,sz:d*1.03,tint:tint.clone().multiplyScalar(.81)});
      if(band.z<-60 && rnd()>.67) {
        roof.push({x:x+w*.11,y:h+.42,z:z-.23,sx:w*.53,sy:.65,sz:d*.54,tint});
        if(rnd()>.45)trim.push({x,y:h+.86,z,sx:.045,sy:1.5,sz:.045,tint});
      }
      const waterfront=band.z>-60;
      const columns=Math.floor(w/(waterfront?.35:.51));
      const floors=Math.floor(h/(waterfront?.55:.75));
      const front=z+d/2+.018;
      for(let f=0;f<floors;f++) for(let j=0;j<columns;j++) {
        const pane={x:x-w*.45+(j+.5)*w*.9/columns,y:.32+f*(waterfront?.55:.75),z:front,sx:w*.67/columns,sy:waterfront?.32:.42,sz:.038,tint:color(rnd()>.45?'#625a78':'#8d8aa5')};
        if(rnd()>(waterfront?.43:.68)) lit.push({...pane,tint:color(rnd()>.25?'#ffdaa4':'#efaa77')});
        else windows.push(pane);
      }
      if(!waterfront)continue;
      trim.push({x,y:.66,z:front+.26,sx:w*1.05,sy:.075,sz:.54,tint:tint.clone().multiplyScalar(.72)});
      terraces.push({x,y:.12,z:front+.32,sx:w*1.08,sy:.13,sz:.8,tint});
      if(i%5===2){
        for(const m of [-.46,.46])trim.push({x:x+w*m,y:.385,z:front+.51,sx:.018,sy:.54,sz:.019,tint:color('#605267')});
        strings.push({x,y:.577,z:front+.53,sx:w,sy:.085,sz:1,tint:color('#766776')});
      }
      for(let k=0;k<5;k++){
        const a=(k/4-.5)*w;
        rail.push({x:x+a,y:.59-.1*Math.sin(k/4*Math.PI),z:front+.53,sx:.053,sy:.053,sz:.053,tint:color('#ffd09c')});
      }
      if(detail)for(let k=0;k<3;k++){
        const px=x+(rnd()-.5)*w,pz=front+.32+rnd()*.21;
        people.push({x:px,y:.25,z:pz,sx:.10,sy:.26,sz:.08,tint:color(rnd()>.5?'#51486a':'#bb777e')});
        people.push({x:px,y:.414,z:pz,sx:.075,sy:.075,sz:.072,tint:color('#c29d91')});
      }
    }
  }
  const blank=material('#ffffff');
  for(const items of [structures,roof,trim,windows,terraces,people]) if(items.length)batch(parent,cube,blank,items);
  const glow=material('#756679',{emissive:'#ffb467',emissiveIntensity:0});
  lamps.push([glow,1.35]);
  batch(parent,cube,glow,lit);
  batch(parent,new T.SphereGeometry(1,6,4),glow,rail);
  const wirePath=new T.CatmullRomCurve3([v(-.5,1,0),v(-.24,.19,0),v(0,0,0),v(.24,.19,0),v(.5,1,0)]);
  batch(parent,new T.TubeGeometry(wirePath,12,.008,4),blank,strings);
  box(parent,material('#9a8c9b'),0,.005,-54,100,.32,8);
  const walkers=[];
  if(detail)for(let i=0;i<9;i++){
    const actor=group(parent,0,.14,-50.94+i*.012);
    const coat=material(['#635678','#c38290','#b68561'][i%3]);
    const skin=material('#c5a18f');
    mesh(actor,new T.CapsuleGeometry(.044,.105,3,5),coat,0,.164,0);
    mesh(actor,new T.SphereGeometry(.044,6,5),skin,0,.292,0);
    const limbs=[-.026,.026].map(z=>box(actor,coat,0,.055,z,.026,.13,.023));
    walkers.push({actor,limbs,i});
  }
  return t=>{
    for(const {actor,limbs,i} of walkers){
      const walk=t*(.15+i*.008)+i*5.7;
      actor.position.x=walk%53-26;
      for(let k=0;k<2;k++)limbs[k].rotation.z=.43*Math.sin(t*4.47+i+k*Math.PI);
    }
  };
}

function bridge(parent,lamps) {
  const bridge=group(parent,-23,0,-69);bridge.rotation.y=-.12;
  const steel=material('#6c6880'),stone=material('#aba1aa'),dark=material('#45455f');
  const length=37;
  const arch=x=>3.65+7.55*(1-(2*x/length)**2);
  for(const z of [-1.35,1.35]) {
    line(bridge,Array.from({length:25},(_,i)=>{const x=(i/24-.5)*length;return v(x,arch(x),z);}),.153,steel);
    line(bridge,Array.from({length:25},(_,i)=>{const x=(i/24-.5)*length;return v(x,arch(x)-.48,z);}),.09,steel);
    const diag=[];
    for(let i=1;i<20;i++){
      const x=(i/20-.5)*length;
      box(bridge,steel,x,(arch(x)+3.35)*.5,z,.071,arch(x)-3.35,.079);
      const a=v(x,arch(x)-.48,z),b=v(x+length/40,arch(x+length/40),z);
      line(bridge,[a,b],.048,steel,4);
      diag.push({x,y:3.47,z,sx:.085,sy:.08,sz:.08,tint:color('#ffcb8b')});
    }
    const glow=material('#ba998b',{emissive:'#ffb05b'});
    lamps.push([glow,1.6]);
    batch(bridge,cube,glow,diag);
  }
  box(bridge,dark,0,3.25,0,42,.32,2.85);
  for(const x of [-18.7,18.7])for(const z of [-1.53,1.53]){
    box(bridge,stone,x,2.85,z,1.45,5.7,1.45);
    box(bridge,stone,x,5.84,z,1.65,.28,1.65);
    box(bridge,dark,x,5.25,z+.735,.22,.42,.025);
  }
  mergeStatic(bridge);
  return bridge;
}

export function createHarbour(scene, detail) {
  const lamps=[];
  const parent=group(scene);
  const hill=group(parent,0,-.25,-135);
  const points=[-118,-80,-56,-35,-12,12,34,56,82,118];
  const land=new T.Shape();
  land.moveTo(-118,-.3);
  points.forEach((x,i)=>land.lineTo(x,1.4+Math.sin(i*.83)*.8+Math.sin(i*1.7)*.45));
  land.lineTo(118,-.3);land.closePath();
  mesh(hill,new T.ExtrudeGeometry(land,{depth:8,bevelEnabled:false}),material('#929eb0'));
  const walk=city(parent,lamps,detail);
  opera(parent,lamps);
  const span=bridge(parent,lamps);
  const vehicleMat=material('#e8b798',{emissive:'#ef9b64',emissiveIntensity:0});
  lamps.push([vehicleMat,.4]);
  const vehicles=Array.from({length:4},(_,i)=>box(span,vehicleMat,0,3.51,1-i*.57,.32,.12,.13));
  parent.traverse(object=>object.layers.enable(1));
  return {lamps,vehicles,update(t){walk(t);vehicles.forEach((car,i)=>{car.position.x=(t*(.91+i*.22)+i*9.5)%40-20;});}};
}

export function createBoats(scene) {
  const rnd=random(448);
  const cream=material('#f9e7c8'), dark=material('#384a71'), gold=material('#dba35f'), sail=material('#faf3e5',{side:T.DoubleSide});
  const boats=[];
  const presets=[[-4.5,-13,.32,1.06,0],[4.1,-21,-.24,.93,1],[.5,-27,.19,.79,0],[8,-30,-.28,.74,2],[-10,-33,.27,.65,1]];
  for(const [start,z,speed,size,kind] of presets){
    const model=group(scene,start,0,z);
    model.scale.setScalar(size);
    const hull=new T.Shape();
    hull.moveTo(-1.23,-.16);hull.quadraticCurveTo(-.96,-.29,0,-.29);hull.quadraticCurveTo(.95,-.29,1.26,0);hull.lineTo(.99,.13);hull.lineTo(-1.13,.13);hull.closePath();
    const geo=new T.ExtrudeGeometry(hull,{depth:.4,bevelEnabled:true,bevelThickness:.07,bevelSize:.065,bevelSegments:2,steps:1});
    geo.translate(0,0,-.2);
    mesh(model,geo,kind===1?cream:dark);
    if(kind===1){
      model.scale.multiplyScalar(.72);
      line(model,[v(.07,.1,0),v(.07,2.02,0)],.022,dark);
      for(const side of [-1,1]){
        const g=new T.BufferGeometry().setFromPoints([v(.04,1.98,0),v(.03,.31,-.06),v(side*(side<0?.82:.95),.34,.04)]);
        g.computeVertexNormals();mesh(model,g,sail);
      }
    }else{
      box(model,cream,-.1,.23,0,kind===0?1.9:1.32,.25,.49);
      box(model,gold,-.15,.38,0,kind===0?1.97:1.35,.1,.54);
      if(kind===0)box(model,cream,-.2,.5,0,1.45,.18,.37);
      for(let j=0;j<(kind===0?9:5);j++)box(model,dark,-.81+j*.178,.25,.25,.11,.12,.022);
      line(model,[v(-.26,.46,0),v(-.26,.91,0)],.019,dark);
    }
    mergeStatic(model);
    const wakeMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{time:{value:0},phase:{value:rnd()*10}},vertexShader:`
      varying vec2 q;
      void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`
      uniform float time,phase;varying vec2 q;
      void main(){float x=1.-q.x; float arm=exp(-pow((abs(q.y-.5)-x*.41)*35.,2.));
      float wave=.4+.6*pow(.5+.5*sin(x*62.+time*2.+phase),3.);
      gl_FragColor=vec4(.7,.91,.96,arm*wave*.60*sin(x*3.14159)*(1.-x));}`});
    const wake=mesh(scene,new T.PlaneGeometry(5.2,2.15),wakeMaterial,0,.035,z);
    wake.rotation.x=-Math.PI/2;
    model.traverse(object=>object.layers.enable(1));
    boats.push({model,wake,start,z,speed,size});
  }
  const update=t=>{
    for(const {model,wake,start,z,speed,size} of boats){
      const angle=t*speed*.122+start*.014;
      const x=start+9.5*Math.sin(angle);
      const direction=Math.sign(Math.cos(angle)*speed);
      const heading=speed*Math.cos(angle)*1.023;
      model.position.set(x,.055+.044*Math.sin(t*2+start),z+.26*Math.sin(angle));
      model.rotation.set(.06*Math.sin(t*2.1+start),.12*Math.sin(angle)+(direction<0?Math.PI:0),.034*Math.sin(t*1.7+start));
      wake.position.x=x-direction*(1.1*size+2.52);
      wake.position.z=model.position.z;
      wake.rotation.z=direction<0?Math.PI:0;
      wake.visible=Math.abs(heading)>.035;
      wake.material.uniforms.time.value=t;
    }
  };
  update.models=boats;
  return update;
}
