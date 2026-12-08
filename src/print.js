import * as T from 'three';
import {createVolume} from './volume.js';

function glyphAtlas() {
  const chars=['·','.',':','⁝','′','-','~','+','x','o','≋','*',';','%','#','@'];
  const canvas=document.createElement('canvas');
  canvas.width=chars.length*24;canvas.height=32;
  const ctx=canvas.getContext('2d');
  ctx.font='bold 27px monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='white';
  chars.forEach((char,i)=>ctx.fillText(char,i*24+12,18));
  const texture=new T.CanvasTexture(canvas);
  texture.minFilter=T.LinearFilter;
  texture.magFilter=T.LinearFilter;
  texture.generateMipmaps=false;
  return texture;
}

export function createPrint(renderer,sun,shared) {
  const depth=new T.DepthTexture(1,1,T.UnsignedIntType);
  const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture:depth});
  const volume=createVolume();
  const world=new T.Scene(), camera=new T.Camera();
  const pass=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,uniforms:{
      image:{value:target.texture},sceneDepth:{value:depth},mist:{value:volume.texture},mistOn:{value:0},atlas:{value:glyphAtlas()},size:{value:new T.Vector2()}, pitch:{value:4}, enabled:{value:1},afterDark:{value:0},sunlight:{value:0}
    },
    vertexShader:`varying vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      uniform sampler2D image,atlas,sceneDepth,mist;
      uniform vec2 size;
      uniform float pitch,enabled,afterDark,sunlight,mistOn;
      varying vec2 q;
      float lum(vec3 c){return dot(c,vec3(.213,.715,.072));}
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      vec3 sampleAt(vec2 p){return texture2D(image,p).rgb;}
      void main(){
        vec3 original=sampleAt(q);
        float d=texture2D(sceneDepth,q).r;
        float nearInk=1.-smoothstep(.984,.9986,d);
        vec2 tile=vec2(pitch*.93,pitch*1.24);
        vec2 region=floor(q*size/(tile*3.));
        tile*=mix(.95,1.43,step(.68,hash(region))*nearInk);
        vec2 cell=floor(q*size/tile);
        vec2 stamp=fract(q*size/tile);
        vec2 offset=vec2(1.4)/size;
        vec3 across=sampleAt(q+vec2(offset.x,0.))-sampleAt(q-vec2(offset.x,0.));
        vec3 along=sampleAt(q+vec2(0.,offset.y))-sampleAt(q-vec2(0.,offset.y));
        float edge=clamp(length(across)+length(along),0.,1.);
        float seed=hash(cell);
        float L=clamp(lum(original),0.,1.);
        float glyph=floor(clamp(seed*9.+edge*4.+(1.-L)*2.,0.,15.));
        float stroke=texture2D(atlas,vec2((glyph+mix(.035,.965,stamp.x))/16.,stamp.y)).a;
        float scatter=smoothstep(.31,.97,hash(cell+vec2(12.,4.)));
        vec3 ink=mix(original*.56,original*1.28+vec3(.18,.14,.21),step(.43,seed));
        float opacity=(.12+edge*.15+scatter*.23)*(1.-afterDark*.22);
        vec3 result=mix(original,ink,enabled*stroke*opacity);
        float speck=1.-smoothstep(.09,.23,length(stamp-vec2(.5)));
        result+=speck*enabled*step(.91,seed)*(.028+.065*edge)*vec3(.91,.72,1.);
        result+=texture2D(mist,q).rgb*mistOn;
        // Catch the radiance around bright petal edges and water highlights at two small radii.
        vec2 radius=vec2(3.5,6.5)/size;
        vec3 glow=vec3(0.);
        glow+=max(sampleAt(q+vec2(radius.x,radius.y))-.56,0.);
        glow+=max(sampleAt(q-vec2(radius.x,radius.y))-.56,0.);
        glow+=max(sampleAt(q+vec2(-radius.y,radius.x))-.56,0.);
        glow+=max(sampleAt(q+vec2(radius.y,-radius.x))-.56,0.);
        result+=glow*(.065+.095*sunlight);
        float vignette=smoothstep(.28,.79,length((q-.5)*vec2(.91,.82)));
        result*=1.-vignette*(.125+afterDark*.205);
        result+=sunlight*.098*result/(.34+result);
        result=result/(1.+max(result-.65,0.)*.58);
        gl_FragColor=vec4(result,1.);
        #include <colorspace_fragment>
      }`
  });
  world.add(new T.Mesh(new T.PlaneGeometry(2,2),pass));
  return {
    calls:0, volumeActive:false,
    resize(w,h){target.setSize(w,h);volume.resize(w,h);pass.uniforms.size.value.set(w,h);},
    draw(scene,view,stage,detail,scale,night,sunlight){
      pass.uniforms.pitch.value=Math.max(1.55,(detail?1.85:2.72)*scale);
      pass.uniforms.enabled.value=stage>=5?1:0;
      pass.uniforms.afterDark.value=night;
      pass.uniforms.sunlight.value=sunlight;
      renderer.setRenderTarget(target);
      renderer.render(scene,view);
      this.calls=renderer.info.render.calls;
      this.volumeActive=stage>=2&&volume.draw(renderer,depth,view,sun,shared);
      pass.uniforms.mistOn.value=Number(this.volumeActive);
      renderer.setRenderTarget(null);
      renderer.render(world,camera);
    }
  };
}
