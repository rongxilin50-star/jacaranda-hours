import * as T from 'three';
import {color, mesh, group, vector as v, material, random, shoreZ} from './geometry.js';

const noise=`
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);}
float fbm(vec2 p){return .51*noise(p)+.27*noise(p*2.13)+.13*noise(p*4.22)+.06*noise(p*8.77);}
`;
export const palettes=[
  {top:'#7ebce9',horizon:'#d8d9ed',cloud:'#fff3f5',shade:'#7779b2',water:'#57a9b6',deep:'#3e89a9',glint:'#e6faf4',ambient:'#eef0ff',sun:'#fff0d0',sunPower:2.73,ambientPower:1.91,night:0},
  {top:'#906bab',horizon:'#ffd0ab',cloud:'#f5b9cf',shade:'#a975a0',water:'#748bad',deep:'#485476',glint:'#ffe9d0',ambient:'#e6c9ff',sun:'#ffc692',sunPower:2.08,ambientPower:1.72,night:0},
  {top:'#151832',horizon:'#615478',cloud:'#877998',shade:'#373453',water:'#353952',deep:'#222841',glint:'#a7b4eb',ambient:'#a4aeff',sun:'#908cdb',sunPower:.21,ambientPower:.69,night:1}
];

export function createSky(scene, shared) {
  const mat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:shared,
    vertexShader:`varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      varying vec3 p;
      uniform vec3 top,horizon,cloud,shade,sunDirection;
      uniform float time,afterDark,sunlight;
      ${noise}
      void main(){
        vec3 r=normalize(p);
        float h=max(r.y,0.);
        vec3 col=mix(horizon,top,smoothstep(-.024,.48,pow(h,.66)));
        vec2 q=vec2(atan(r.x,-r.z),r.y)*vec2(4.8,14.);
        float air=fbm(q+vec2(time*.005,3.2))+.105*noise(q*vec2(.87,3.));
        float c=smoothstep(.53,.71,air)*smoothstep(.002,.065,h)*(1.-smoothstep(.32,.72,h));
        float rim=smoothstep(.37,.64,fbm(q+vec2(.24,-.25)));
        col=mix(col,mix(shade,cloud,.5+rim*.43),c*(.8-afterDark*.47));
        float disc=length((r.xy-vec2(.065+sunDirection.x*.36,.13+sunDirection.y*.25))*vec2(.87,1.));
        col+=cloud*(exp(-disc*disc*39.)*.28+exp(-disc*disc*108.)*.30)*sunlight;
        vec2 stars=q*vec2(64.,31.);
        vec2 grid=floor(stars);
        float seed=hash(grid);
        float spot=length(fract(stars)-vec2(.22+.56*hash(grid+2.),.22+.56*hash(grid+3.)));
        float star=(1.-smoothstep(.022,.13,spot))*step(.975,seed)*smoothstep(.04,.25,h);
        col+=vec3(.48,.53,.75)*star*afterDark*(.64+.36*sin(seed*310.+time*1.8));
        gl_FragColor=vec4(col,1.);
      }
    `});
  const sky=mesh(scene,new T.SphereGeometry(180,40,25),mat,0,0,5);
  sky.renderOrder=-4;sky.layers.enable(1);
}

export function createWater(scene, shared, renderer, stage) {
  const target=new T.WebGLRenderTarget(384,432,{depthBuffer:true});
  const reflectCamera=new T.PerspectiveCamera();
  reflectCamera.layers.set(1);
  const matrix=new T.Matrix4();
  const ripples=Array.from({length:6},()=>new T.Vector3(0,0,-100));
  const geo=new T.PlaneGeometry(235,140+shoreZ,stage>=3?155:10,stage>=3?130:10);
  const columns=geo.attributes.position, uv=geo.attributes.uv;
  for(let i=0;i<columns.count;i++){
    const width=235, length=140+shoreZ;
    const u=uv.getX(i), v=uv.getY(i);
    // Pack the grid near the fixed view and bank, leaving wide cells at the far shore.
    columns.setXYZ(i,Math.sign(u-.5)*Math.pow(Math.abs(u-.5)*2.,1.85)*width*.5,
      0.,shoreZ+.075-length*Math.pow(v,1.85));
  }
  geo.computeBoundingSphere();
  const mat=new T.ShaderMaterial({uniforms:{...shared,reflection:{value:target.texture},projection:{value:matrix},ripples:{value:ripples},reflectionMix:{value:stage>=2?1:0}},
    vertexShader:`
      uniform float time;
      uniform mat4 projection;
      varying vec3 p;
      varying vec4 reflected;
      void main(){
        p=position;
        p.y+=sin(p.z*2.85+p.x*1.20+time*1.82)*.020+sin(p.x*2.9-p.z*4.18-time*1.35)*.007;
        reflected=projection*vec4(p.x,0.,p.z,1.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float time,sunlight,afterDark,reflectionMix;
      uniform vec3 water,deep,glint,horizon,sunDirection;
      uniform sampler2D reflection;
      uniform vec3 ripples[6];
      varying vec3 p;
      varying vec4 reflected;
      ${noise}
      void main(){
        vec2 xy=p.xz;
        float dist=distance(cameraPosition,p);
        float aa=(1.-smoothstep(23.,93.,dist));
        float wave=sin(xy.y*10.+xy.x*2.9+time*2.1)+.61*sin(xy.y*18.-xy.x*4.8-time*1.73)+.41*sin(xy.y*29.+xy.x*9.+time*1.5);
        float waves=wave*.5+.5;
        float rings=0.;
        for(int i=0;i<6;i++){
          float life=time-ripples[i].z;
          float radius=length(xy-ripples[i].xy);
          float travel=radius-life*1.13;
          rings+=cos(travel*32.)*exp(-travel*travel*10.)*(1.-smoothstep(.2,4.7,life))*step(0.,life)*smoothstep(-.08,.22,travel+.48);
        }
        vec2 screen=reflected.xy/reflected.w*.5+.5;
        screen+=vec2(wave*.014+sin(xy.y*43.+time*1.4)*.012*aa, wave*.004+rings*.004);
        vec3 mirror=texture2D(reflection,clamp(screen,vec2(.002),vec2(.998))).rgb;
        vec3 col=mix(deep,water,.54+.16*wave+.16*noise(xy*vec2(.79,1.8)));
        col=mix(col,mirror,reflectionMix*(.31+afterDark*.28+smoothstep(-3.,87.,dist)*.16));
        vec2 crest=xy*vec2(4.6,7.5)+vec2(0.,wave*.26);
        vec2 cell=floor(crest);
        float seed=hash(cell);
        vec2 shard=(fract(crest)-vec2(.19+.62*seed,.2+.6*hash(cell+17.)));
        float flicker=.5+.5*sin(time*(1.35+seed*2.65)+seed*51.);
        vec2 extent=vec2(.17+.23*seed,.08+.14*seed)+min(fwidth(crest),vec2(.18))*.46;
        float facet=1.-smoothstep(.32,1.,length(shard/extent));
        float field=.5+.5*noise(xy*vec2(.33,.9)+time*.043);
        vec3 towardEye=normalize(cameraPosition-p);
        vec3 reflectionAxis=normalize(vec3(sunDirection.x,0.,sunDirection.z));
        float alignment=max(0.,dot(normalize(vec3(-towardEye.x,0.,-towardEye.z)),reflectionAxis));
        float lane=pow(alignment,38.)*(.75+.25*aa);
        float glimmer=facet*smoothstep(.62,.98,flicker)*smoothstep(.18,.76,waves)*field;
        float streak=smoothstep(.86,1.52,waves)*smoothstep(.46,.87,noise(xy*vec2(6.,13.)+time*.48));
        col+=glint*(glimmer*(.96+sunlight*(.67+lane*1.02))+streak*(.16+sunlight*.22))*(1.-afterDark*.57);
        col+=glint*(max(rings,0.)*.35+min(rings,0.)*.14)*aa;
        col=mix(col,horizon,smoothstep(31.,120.,dist)*.29);
        gl_FragColor=vec4(col,1.);
      }`});
  mesh(scene,geo,mat);
  let index=0, reflectionCount=0;
  const direction=new T.Vector3();
  return {
    ripples,
    get reflectionCount(){return reflectionCount;},
    click(x,z,t){ripples[index].set(x,z,t);index=(index+1)%ripples.length;},
    reflect(camera){
      if(stage<2) return;
      reflectCamera.position.copy(camera.position);
      reflectCamera.position.y*=-1;
      camera.getWorldDirection(direction);direction.y*=-1;
      reflectCamera.lookAt(reflectCamera.position.clone().add(direction));
      reflectCamera.projectionMatrix.copy(camera.projectionMatrix);
      reflectCamera.updateMatrixWorld();
      matrix.multiplyMatrices(camera.projectionMatrix,reflectCamera.matrixWorldInverse);
      const update=renderer.shadowMap.needsUpdate;
      renderer.shadowMap.needsUpdate=false;
      renderer.setRenderTarget(target);
      renderer.render(scene,reflectCamera);reflectionCount++;
      renderer.shadowMap.needsUpdate=update;
      renderer.setRenderTarget(null);
    }
  };
}

export function createGulls(scene) {
  const white=material('#fff2e2',{side:T.DoubleSide});
  const dark=material('#7a7486',{side:T.DoubleSide});
  const rnd=random(37);
  const birds=[];
  const wing=(parent,sign)=>{
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute([0,0,.08, sign*.21,.017,.025, sign*.40,0,-.095, sign*.25,-.014,-.014, sign*.04,-.02,-.057],3));
    g.setIndex([0,1,4,1,3,4,1,2,3]);g.computeVertexNormals();
    return mesh(parent,g,white);
  };
  for(let i=0;i<3;i++){
    const b=group(scene);
    const body=mesh(b,new T.SphereGeometry(.09,8,6),white);
    body.scale.set(.4,.39,1.7);
    const beak=mesh(b,new T.ConeGeometry(.026,.10,5),dark,0,.017,.162);beak.rotation.x=Math.PI/2;
    birds.push({b,left:wing(b,-1),right:wing(b,1),phase:rnd()*4});
  }
  return (t,night)=>{
    const cycle=(t+7)%36;
    for(let i=0;i<birds.length;i++){
      const {b,left,right,phase}=birds[i];
      b.visible=cycle<13&&night<.62;
      b.position.set(-12+cycle*1.81-i*.86,1.42+i*.27+.25*Math.sin(cycle*.8+phase),-14-i*.95+.39*Math.sin(cycle*.46+phase));
      b.rotation.y=Math.PI*.48;
      const flap=Math.sin(t*7.9+phase)*(.13+.39*smoothstep(.16,.71,Math.sin(t*.73+phase)));
      left.rotation.z=flap;right.rotation.z=-flap;
    }
    return cycle<13&&night<.62;
  };
}

function smoothstep(a,b,x){const p=Math.min(1,Math.max(0,(x-a)/(b-a)));return p*p*(3-2*p);}

export function environment(scene, uniforms) {
  const hemi=new T.HemisphereLight('#d5d9ff','#827064',1.4);
  const sun=new T.DirectionalLight('#ffeed5',2.25);
  sun.position.set(-4.41,12,-7.0);
  sun.target.position.set(-.15,0,1.3);
  sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-8,right:8,top:7,bottom:-7,near:1,far:28});
  sun.shadow.bias=-.0004;
  sun.shadow.normalBias=.02;
  hemi.layers.enable(1);sun.layers.enable(1);
  scene.add(hemi,sun,sun.target);
  const tmp=color('#fff');
  const directions=[v(-.34,.89,-.55).normalize(),v(-.49,.61,-.65).normalize(),v(-.49,.61,-.65).normalize()];
  const apparent=v(0,0,0);
  const prepared=palettes.map(p=>Object.fromEntries(Object.entries(p).map(([k,value])=>[k,typeof value==='string'?color(value):value])));
  const colorKeys=['top','horizon','cloud','shade','water','deep','glint','sun'];
  function update(weights,sunEnabled){
    const n=k=>prepared.reduce((sum,p,i)=>sum+p[k]*weights[i],0);
    const blend=(out,k)=>{
      out.setRGB(0,0,0);
      for(let i=0;i<prepared.length;i++)out.add(tmp.copy(prepared[i][k]).multiplyScalar(weights[i]));
    };
    for(const name of colorKeys)blend(uniforms[name].value,name);
    blend(hemi.color,'ambient');
    hemi.intensity=n('ambientPower');
    apparent.set(0,0,0);
    directions.forEach((direction,i)=>apparent.addScaledVector(direction,weights[i]));
    apparent.normalize();
    uniforms.sunDirection.value.copy(apparent);
    sun.position.copy(sun.target.position).addScaledVector(apparent,15.4);
    sun.color.copy(uniforms.sun.value);
    sun.intensity=n('sunPower')*(.34+.66*sunEnabled);
    uniforms.afterDark.value=n('night');
    uniforms.sunlight.value=(1-n('night'))*sunEnabled;
    scene.fog.color.copy(uniforms.horizon.value).lerp(hemi.color,.35);
    return n('night');
  }
  return {sun,update};
}
