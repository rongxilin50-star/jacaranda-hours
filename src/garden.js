import * as T from 'three';
import {random, vector as v, color, material, mesh, group, line, box, batch, mergeStatic, shoreZ} from './geometry.js';

import {lightField} from './light-field.js';

const windCode=`uniform float time,gust;
${lightField}`;
const bloomDisplacement=`
  vec3 stem=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
  float air=motion(stem), flutter=sin(time*2.15+stem.x*5.+stem.z*4.);
  transformed.x+=air*.31+flutter*.057;
  transformed.z+=motion(stem.zyx)*.24;
  transformed.y+=air*position.x*.15;
`;

function gardenMaterial(hex, uniforms, kind, options) {
  const mat=material(hex,options);
  const petal=kind==='bloom'||kind==='still-bloom';
  const leaf=kind==='leaf'||kind==='still-leaf';
  const thin=petal||leaf;
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      ${windCode}
      varying vec3 gardenPoint;
      varying vec3 bladePoint;
      varying float heightOnPlant;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      vec4 world=modelMatrix*vec4(position,1.);
      #ifdef USE_INSTANCING
      world=modelMatrix*instanceMatrix*vec4(position,1.);
      #endif
      gardenPoint=world.xyz;
      bladePoint=position;
      heightOnPlant=position.y;
      ${kind==='grass'?'transformed.x+=position.y*position.y*motion(world.xyz)*.55; transformed.z+=position.y*position.y*motion(world.zyx)*.22;':(kind==='bloom'||kind==='leaf')?bloomDisplacement:''}
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      ${windCode}
      uniform float sunlight,afterDark;
      uniform vec3 sun;
      varying vec3 gardenPoint;
      varying vec3 bladePoint;
      varying float heightOnPlant;
      float dapple(vec3 p){
        vec2 q=projectedCanopy(p);
        q.x+=motion(p)*.16;
        float L=sin(q.x*2.84+sin(q.y*2.3))+sin(q.y*3.9-q.x*2.12)+.56*sin(q.x*7.1+q.y*5.7);
        return smoothstep(.05,1.38,L);
      }
    `).replace('#include <color_fragment>',`#include <color_fragment>
      ${kind==='grass'?'diffuseColor.rgb*=mix(.51,1.36,smoothstep(.02,.93,heightOnPlant));':''}
            ${petal ? `
        float lip=smoothstep(.12,.71,length(bladePoint.xy));
        diffuseColor.rgb*=mix(.71,1.17,lip);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.08,.89,1.06),lip*.34);
      ` : leaf ? `
        float vein=(1.-smoothstep(.012,.042,abs(bladePoint.x)))*sin(clamp(bladePoint.y,0.,1.)*3.14159);
        diffuseColor.rgb*=.78+.31*bladePoint.y;
        diffuseColor.rgb+=diffuseColor.rgb*vein*.21;
      ` : 'diffuseColor.rgb*=.75+sunlight*.43*dapple(gardenPoint)+afterDark*.13;'}

    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      float passage=sunCorridor(gardenPoint);
      float brokenLight=dapple(gardenPoint);
      ${thin ? `
        vec3 L=normalize(mat3(viewMatrix)*sunDirection);
        vec3 V=normalize(vViewPosition);
        float incoming=dot(normal,L);
        float NV=abs(dot(normal,V));
        float rim=pow(1.-NV,2.4);
        float spread=pow(max(0.,dot(-L,V)),2.4);
        float exposed=1.;
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          DirectionalLightShadow keyShadow=directionalLightShadows[0];
          exposed=getShadow(directionalShadowMap[0],keyShadow.shadowMapSize,keyShadow.shadowIntensity,keyShadow.shadowBias,keyShadow.shadowRadius,vDirectionalShadowCoord[0]);
        #endif
        float thinEdge=${petal?'smoothstep(.09,.70,length(bladePoint.xy))':'smoothstep(.06,.22,abs(bladePoint.x))'};
        float back=max(0.,-incoming)*(.49+.51*spread);
        float transmit=(back*.93+rim*.19)*(.35+.65*thinEdge);
        float aperture=.26+.74*max(passage,brokenLight*.43);
        vec3 transmission=${petal?'vec3(1.0,.72,1.07)':'vec3(.48,.76,.33)'};
        vec3 pigment=sqrt(diffuseColor.rgb);
        float cuticle=.045+.955*pow(1.-NV,5.);
        float flash=pow(max(0.,dot(normal,normalize(L+V))),${petal?'16.':'27.'})*(.22+.78*cuticle);
        totalEmissiveRadiance+=sunlight*sun*(pigment*transmission*(.085+(.07+transmit*1.32)*aperture*(.38+.62*exposed))
          +flash*exposed*${petal?'.19':'.31'});
      ` : kind==='grass' ? `
        float tip=smoothstep(.18,.95,heightOnPlant);
        totalEmissiveRadiance+=sunlight*(diffuseColor.rgb*tip*.13+sun*passage*(.055+tip*.47)*(.29+.71*brokenLight));
      ` : `
        totalEmissiveRadiance+=sunlight*sun*passage*brokenLight*.055;
      `}
    `);
  };
  mat.customProgramCacheKey=()=>kind;
  return mat;
}

function bladeGeometry() {
  const verts=[],idx=[];
  for(let i=0;i<=3;i++){
    const t=i/3,w=.115*(1-t)**.62+.004;
    for(const j of [-1,0,1])verts.push(j*w+t*t*.39,t,Math.abs(j)*w*.65+t*t*.13);
    if(i<3)for(let j=0;j<2;j++){
      const n=i*3+j;idx.push(n,n+1,n+3,n+1,n+4,n+3);
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setIndex(idx);g.computeVertexNormals();
  return g;
}

function petalGeometry(leaf=false) {
  const verts=[],idx=[];
  const lobes=leaf?1:5;
  for(let lobe=0;lobe<lobes;lobe++){
    const a=lobe*2*Math.PI/lobes;
    const root=verts.length/3;
    const len=leaf?1:.72;
    const w=leaf?.29:.23;
    for(const [x,y,z] of [[0,.01,0],[-w,len*.61,.12],[0,len*.54,.24],[w,len*.61,.12],[0,len,.10]]){
      verts.push(x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a),z);
    }
    idx.push(root,root+1,root+2,root,root+2,root+3,root+1,root+4,root+2,root+2,root+4,root+3);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setIndex(idx);g.computeVertexNormals();return g;
}

function limb(parent, bark, points, thickness, seed) {
  const path=new T.CatmullRomCurve3(points);
  const n=points.length*6, sides=12, verts=[],cols=[],idx=[];
  const frames=path.computeFrenetFrames(n,false);
  const rnd=random(seed), base=color('#b4a192'), dark=color('#5b4d5c');
  const ridge=Array.from({length:sides},()=>rnd());
  for(let i=0;i<=n;i++){
    const t=i/n,p=path.getPointAt(t);
    const r=thickness*((1-t)**.84*.94+.035);
    for(let k=0;k<sides;k++){
      const a=k*2*Math.PI/sides;
      const b=r*(.86+ridge[k]*.27+.069*Math.sin(i*.7+k*2));
      const q=p.clone().addScaledVector(frames.normals[i],Math.cos(a)*b).addScaledVector(frames.binormals[i],Math.sin(a)*b);
      verts.push(q.x,q.y,q.z);
      const tint=base.clone().lerp(dark,.17+ridge[k]*.51+rnd()*.17);
      cols.push(tint.r,tint.g,tint.b);
      if(i<n){const j=i*sides+k,m=i*sides+(k+1)%sides;idx.push(j,j+sides,m,m,j+sides,m+sides);}
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(cols,3));
  geo.setIndex(idx);geo.computeVertexNormals();
  const object=mesh(parent,geo,bark);
  object.castShadow=true;
}

function contact(scene,x,z,wide,deep,opacity) {
  const shade=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{opacity:{value:opacity}},
    vertexShader:'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 q;uniform float opacity;void main(){float d=length((q-.5)*2.);gl_FragColor=vec4(.045,.036,.081,opacity*(1.-smoothstep(.06,1.,d)));}'});
  const m=mesh(scene,new T.PlaneGeometry(wide,deep),shade,x,.137,z);
  m.rotation.x=-Math.PI/2;
}

function bench(scene, uniforms) {
  const model=group(scene,.73,.13,1.31);
  const paint=gardenMaterial('#8956b2',uniforms,'furniture',{roughness:.67});
  const edge=gardenMaterial('#c594e1',uniforms,'furniture',{roughness:.6});
  const metal=material('#443451',{metalness:.35});
  const bolt=material('#c6a9cf',{metalness:.5,roughness:.5});
  const length=1.62;
  const slat=new T.BoxGeometry(length,.09,.042);
  for(let i=0;i<5;i++){
    const back=mesh(model,slat,i===4?edge:paint,0,.61+i*.096,.235+i*.014);
    back.rotation.x=-.14;
    for(const x of [-.61,.61])mesh(model,new T.SphereGeometry(.014,7,5),bolt,x,.61+i*.096,.262+i*.014);
  }
  for(let i=0;i<6;i++)box(model,i===0?edge:paint,0,.505,-.255+i*.092,length,.05,.075);
  for(const x of [-.61,.61]){
    line(model,[v(x,.01,.19),v(x,.42,.17),v(x,.61,.222),v(x,1.015,.285)],.033,metal,7);
    line(model,[v(x,.009,-.243),v(x,.34,-.21),v(x,.471,-.19),v(x,.485,.25)],.034,metal,7);
    line(model,[v(x,.49,-.18),v(x,.66,-.17),v(x,.695,-.10),v(x,.705,.24)],.031,metal,7);
    for(const z of [1.5,1.08])contact(scene,.73+x,z,.31,.31,.73);
  }
  contact(scene,.73,1.37,2.15,.93,.53);
  model.traverse(object=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true;}});
  mergeStatic(model);
}

function lantern(scene) {
  const x=2.25,z=.04;
  const dark=material('#4c465b',{metalness:.38,roughness:.55});
  const glow=material('#dfc5a7',{emissive:'#ffad66',emissiveIntensity:0});
  mesh(scene,new T.CylinderGeometry(.047,.073,2.94,10),dark,x,1.61,z);
  mesh(scene,new T.CylinderGeometry(.084,.111,.21,10),dark,x,.215,z);
  mesh(scene,new T.CylinderGeometry(.105,.073,.21,10),glow,x,3.135,z);
  mesh(scene,new T.CylinderGeometry(.075,.122,.1,10),dark,x,3.29,z);
  mesh(scene,new T.CylinderGeometry(.089,.077,.042,10),dark,x,3.012,z);
  const light=new T.PointLight('#ffbb79',0,5.8,1.67);
  light.position.set(x-.08,3.12,z+.15);scene.add(light);
  contact(scene,x,z,.46,.46,.66);
  return night=>{glow.emissiveIntensity=night*2.4;light.intensity=night*12;};
}

export function createGarden(scene, uniforms, detail, animated) {
  const rnd=random(1427);
  const turf=gardenMaterial('#647d52',uniforms,'turf');
  const land=mesh(scene,new T.PlaneGeometry(37,15),turf,0,.126,shoreZ+7.5);
  land.rotation.x=-Math.PI/2;land.receiveShadow=true;
  box(scene,material('#777461'),0,.026,shoreZ+.02,36,.19,.12);
  const shore=[];
  for(let i=0;i<192;i++)shore.push({x:-18+i*.187,y:.08+rnd()*.027,z:shoreZ-.02+rnd()*.058,sx:.06+rnd()*.15,sy:.032+rnd()*.07,sz:.068+rnd()*.09,ry:rnd()*6.28,tint:color(['#8e8c70','#7b8470','#a5a087','#6d7961'][i%4])});
  batch(scene,new T.DodecahedronGeometry(1,0),material('#ffffff'),shore);
  const tree=group(scene,2.58,.13,1.04);
  const bark=material('#ffffff',{vertexColors:true,side:T.DoubleSide});
  bark.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 barkPoint;').replace('#include <begin_vertex>','#include <begin_vertex>\nbarkPoint=position;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 barkPoint;').replace('#include <color_fragment>',`#include <color_fragment>
      float rings=barkPoint.x*95.+barkPoint.z*54.+4.*sin(barkPoint.y*2.7+barkPoint.z*9.)+1.8*sin(barkPoint.y*6.4+barkPoint.x*19.);
      float ridge=smoothstep(.55,.92,sin(rings)*.64+sin(rings*.47+barkPoint.y)*.36);
      float pores=.5+.5*sin(barkPoint.x*173.+barkPoint.y*47.+barkPoint.z*144.);
      diffuseColor.rgb*=.90-.18*ridge+.16*pores;
      diffuseColor.rgb+=vec3(.058,.047,.036)*smoothstep(.15,.9,sin(rings*.32))*smoothstep(.45,1.,pores);
    `);
  };
  const trunk=[v(.05,-.12,0),v(0,.62,.03),v(-.06,1.48,-.025),v(-.085,2.55,-.06),v(-.14,3.49,-.16),v(-.35,4.5,-.37),v(-.69,5.24,-.71),v(-.91,6.03,-.84)];
  limb(tree,bark,trunk,.305,53);
  for(let i=0;i<7;i++){
    const a=i*6.283/7;
    limb(tree,bark,[v(0,.28,0),v(Math.cos(a)*.29,.08,Math.sin(a)*.26),v(Math.cos(a)*(.55+rnd()*.39),-.062,Math.sin(a)*(.47+rnd()*.42))],.103,222+i);
  }
  contact(scene,2.58,1.04,2.24,1.65,.83);
  const arms=[
    [v(-.10,2.69,-.07),v(-.69,3.48,-.24),v(-1.78,4.02,-.57),v(-2.93,4.22,-.91),v(-4.31,4.44,-.81),v(-6.20,4.60,-1.19)],
    [v(-.18,3.72,-.20),v(-.93,4.46,-.30),v(-1.98,4.93,-.39),v(-3.31,5.36,-1.01),v(-5.10,5.63,-1.35)],
    [v(-.25,4.08,-.3),v(.33,4.7,-.71),v(.95,5.19,-1.17),v(2.19,5.72,-1.44)],
    [v(-.1,3.32,-.16),v(-.88,3.93,.41),v(-1.82,4.47,1.03),v(-3.12,4.83,1.38),v(-4.45,4.92,1.63)],
    [v(-.12,2.94,-.12),v(-.52,3.43,-.98),v(-1.04,3.77,-2.08),v(-1.66,4.41,-3.27),v(-2.7,4.81,-4.28)],
    [v(-.12,3.48,-.17),v(.57,4.0,-.69),v(1.4,4.51,-1.1),v(2.45,4.8,-1.57)],
    [v(-.18,3.68,-.23),v(-.22,4.34,.65),v(-.65,4.82,1.76),v(-1.26,5.04,2.52)]
  ];
  const clusters=[];
  for(let arm=0;arm<arms.length;arm++){
    const points=arms[arm];
    limb(tree,bark,points,arm===0?.191:.112,arm+100);
    for(let j=1;j<points.length-1;j++){
      for(let k=0;k<3;k++){
        const base=points[j].clone().lerp(points[j+1],.16+k*.225);
        const mid=base.clone().add(v(-.14+rnd()*.22,.10+rnd()*.37,(k-1)*.3+(rnd()-.5)*.32));
        const tip=mid.clone().add(v(-.42-rnd()*.44,.08+rnd()*.32,(k-1)*.53+(rnd()-.5)*.54));
        limb(tree,bark,[base,mid,tip],.036+rnd()*.018,arm*90+j*3+k);
        for(let f=0;f<2;f++){
          const start=mid.clone().lerp(tip,.37+f*.39);
          const end=start.clone().add(v((rnd()-.65)*.5,(rnd()-.34)*.5,(rnd()-.5)*.82));
          limb(tree,bark,[start,start.clone().lerp(end,.61),end],.016,arm*20+j+k+f);
          clusters.push({point:end.add(v(0,-.045,0)),size:.33+rnd()*.46});
        }
        clusters.push({point:tip,size:.4+rnd()*.38});
      }
    }
  }
  for(const points of arms)clusters.push({point:points.at(-1).clone(),size:.75});
  const flowerColors=['#b88eea','#dcabed','#8c80c3','#a88bd2','#a59be4','#efc7f0','#c995de','#7d6fae','#d4b1ec'];
  const leaves=['#62765e','#829069','#4d6656','#879770','#757c68'];
  const blooms=[],foliage=[];
  for(const {point,size} of clusters){
    const base=color(flowerColors[Math.floor(rnd()*flowerColors.length)]);
    const count=Math.round((detail?112:58)*(.65+size*.65));
    for(let i=0;i<count;i++){
      const a=rnd()*Math.PI*2,b=rnd()*2-1,r=Math.cbrt(rnd());
      const c=Math.sqrt(1-b*b), s=size*r*(.77+.23*Math.cos(3*a+point.z));
      const x=point.x+Math.cos(a)*s*c*1.22;
      const y=point.y+b*s*(b<0?.8:.41)-.05*r;
      const z=point.z+Math.sin(a)*s*c*.81;
      const tint=base.clone().lerp(color(flowerColors[Math.floor(rnd()*flowerColors.length)]),rnd()*.36);
      tint.multiplyScalar(.68+.47*rnd()+.19*b);
      blooms.push({x,y,z,sx:.034+Math.pow(rnd(),1.55)*.12,rx:rnd()*6.28,ry:rnd()*6.28,rz:rnd()*6.28,tint});
      if(i%5===0)foliage.push({x:x-.07,y:y+.03,z,sx:.09+rnd()*.115,rx:rnd()*6.28,ry:rnd()*6.28,rz:rnd()*6.28,tint:color(leaves[Math.floor(rnd()*leaves.length)])});
    }
  }
  mergeStatic(tree);
  const flowerGeo=petalGeometry();
  const flowers=batch(tree,flowerGeo,gardenMaterial('#ffffff',uniforms,animated?'bloom':'still-bloom',{side:T.DoubleSide}),blooms);
  flowers.castShadow=true;
  flowers.receiveShadow=true;
  if(animated){
    flowers.customDepthMaterial=new T.MeshDepthMaterial({side:T.DoubleSide});
    flowers.customDepthMaterial.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uniforms);
      shader.vertexShader=shader.vertexShader
        .replace('#include <common>',`#include <common>
${windCode}`)
        .replace('#include <begin_vertex>',`#include <begin_vertex>
${bloomDisplacement}`);
    };
  }
  const leavesMesh=batch(tree,petalGeometry(true),gardenMaterial('#ffffff',uniforms,animated?'leaf':'still-leaf',{side:T.DoubleSide}),foliage);
  leavesMesh.receiveShadow=true;
  const grass=[], fallen=[];
  const pockets=[[-1.52,3.93,.79],[-2.18,2.77,.48],[1.51,3.91,.6],[2.23,1.37,.68],[-.43,4.58,.58]];
  const greens=['#91aa65','#a9ba79','#809b63','#6f8e57','#bcc584','#8da971','#89a262','#6c925a'];
  const count=detail?28000:8500;
  for(let i=0;i<count;i++){
    const z=shoreZ+8*rnd(), x=(rnd()-.5)*(1.8+(9-z)*.73);
    const fullHeight=.10+(.14+rnd()*.22)*(.38+.62*rnd())*(.65+.35*(z+3)/12.8);
    const inPocket=pockets.some(([cx,cz,w])=>(x-cx)**2+((z-cz)*1.49)**2<w*w*.74);
    const stand=.83+.20*Math.sin(x*2.76+Math.sin(z*2.8))+.13*Math.sin(z*4.5-x*2.);
    const height=fullHeight*stand*(inPocket?.58:1);
    const tint=color(greens[Math.floor(rnd()*greens.length)]).multiplyScalar(.76+.39*rnd());
    grass.push({x,y:.126+rnd()*.01,z,sx:height*(.45+rnd()*.57),sy:height,sz:height,ry:rnd()*6.28,rz:(rnd()-.5)*.56,tint});
    if(i%(detail?35:39)===0 && Math.abs(x)<7){
      fallen.push({x,y:.162+rnd()*.026,z,sx:.035+rnd()*.09,rx:-Math.PI/2+.31*rnd(),ry:rnd()*.21,rz:rnd()*6.28,tint:color(flowerColors[Math.floor(rnd()*flowerColors.length)])});
    }
  }
  // Fallen petals collect in the lee of the trunk and in loose pockets toward the camera.
  for(const [cx,cz,w] of pockets){
    for(let i=0;i<(detail?115:40);i++){
      const angle=rnd()*Math.PI*2, r=Math.sqrt(rnd())*w;
      fallen.push({x:cx+Math.cos(angle)*r,y:.180+rnd()*.051,z:cz+Math.sin(angle)*r*.67,
        sx:.025+rnd()*.061,rx:-1.57+(rnd()-.5)*.58,rz:angle,tint:color(flowerColors[(i+4)%flowerColors.length])});
    }
  }
  const blades=batch(scene,bladeGeometry(),gardenMaterial('#ffffff',uniforms,animated?'grass':'turf',{side:T.DoubleSide}),grass);
  blades.receiveShadow=true;
  batch(scene,flowerGeo,gardenMaterial('#ffffff',uniforms,'fallen',{side:T.DoubleSide}),fallen);
  bench(scene,uniforms);
  const light=lantern(scene);
  return {light,flowerGeo,flowerColors};
}

export function createPetals(scene, geometry, colors) {
  const rnd=random(198);
  const items=Array.from({length:145},()=>({x:-5+rnd()*10,y:.2+rnd()*4.8,z:-6+rnd()*12,sx:.032+rnd()*.076,phase:rnd()*12,rate:.14+rnd()*.24,tint:color(colors[Math.floor(rnd()*colors.length)])}));
  const petals=batch(scene,geometry,material('#ffffff',{side:T.DoubleSide}),items);
  petals.instanceMatrix.setUsage(T.DynamicDrawUsage);
  petals.frustumCulled=false;
  const dummy=new T.Object3D();
  return (t,gust)=>{
    petals.count=74+Math.floor(gust*64);
    for(let i=0;i<petals.count;i++){
      const {x,y,z,sx,phase,rate}=items[i], p=(y-t*rate%4.6+4.6)%4.6;
      dummy.position.set(x+Math.sin(t*.47+phase)*(.27+gust*.54)+(.4+gust*.31)*p,.22+p,z+.34*Math.cos(t*.36+phase));
      dummy.rotation.set(t*(.5+rate)+phase,.46*t+phase,t*.61+phase);
      dummy.scale.setScalar(sx*(.35+.65*Math.min(1,p/.31,(4.6-p)/.32)));
      dummy.updateMatrix();petals.setMatrixAt(i,dummy.matrix);
    }
    petals.instanceMatrix.needsUpdate=true;
    return petals.count;
  };
}
