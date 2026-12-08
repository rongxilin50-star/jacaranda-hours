import * as T from 'three';
import {lightField} from './light-field.js';

export function createVolume() {
  const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
  const stage=new T.Scene(), camera=new T.Camera();
  const shader=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{
      depth:{value:null},shadowDepth:{value:null},shadowTransform:{value:new T.Matrix4()},
      inverseViewProjection:{value:new T.Matrix4()},eye:{value:new T.Vector3()},
      sunTint:{value:new T.Color()},sunDirection:{value:new T.Vector3()},time:{value:0},gust:{value:0},energy:{value:0}
    },
    vertexShader:`varying vec2 uvScreen;void main(){uvScreen=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      precision highp sampler2DShadow;
      uniform sampler2D depth;
      uniform sampler2DShadow shadowDepth;
      uniform mat4 inverseViewProjection,shadowTransform;
      uniform vec3 eye,sunTint;
      uniform float time,gust,energy;
      varying vec2 uvScreen;
      ${lightField}
      float visibility(vec3 p){
        vec3 s=(shadowTransform*vec4(p,1.)).xyz;
        if(any(lessThan(s,vec3(.0)))||any(greaterThan(s,vec3(1.))))return 0.;
        s.z-=.0016;
        float shade=texture(shadowDepth,s);
        shade+=texture(shadowDepth,s+vec3(.0024,-.0018,0.));
        shade+=texture(shadowDepth,s+vec3(-.0017,.002,0.));
        return shade/3.;
      }
      void main(){
        vec4 world=inverseViewProjection*vec4(uvScreen*2.-1.,texture2D(depth,uvScreen).r*2.-1.,1.);
        vec3 delta=world.xyz/world.w-eye;
        vec3 ray=normalize(delta);
        float farT=min(length(delta),15.);
        float nearT=2.4;
        float stepT=max(0.,farT-nearT)/12.;
        float jitter=fract(dot(gl_FragCoord.xy,vec2(.75487766,.56984029)));
        vec3 sum=vec3(0.);
        for(int i=0;i<12;i++){
          vec3 p=eye+(nearT+(float(i)+.2+.65*jitter)*stepT)*ray;
          float field=sunCorridor(p);
          if(field>.02){
            float layers=.57+.43*smoothstep(-.55,.73,sin(p.x*5.+p.y*1.6+motion(p)*.6)+.4*sin(p.z*4.));
            float envelope=smoothstep(.03,.48,p.y)*(1.-smoothstep(3.15,4.75,p.y));
            float open=visibility(p);
            float thinEdge=4.*open*(1.-open);
            float scatter=.66+.34*pow(max(0.,dot(ray,sunDirection)),2.);
            vec3 diffusion=mix(vec3(1.),vec3(.91,.94,1.05),thinEdge*.37);
            sum+=diffusion*field*layers*envelope*scatter*(.10+.90*open);
          }
        }
        gl_FragColor=vec4(sunTint*(1.-exp(-sum*stepT*.39))*energy,1.);
      }`
  });
  stage.add(new T.Mesh(new T.PlaneGeometry(2,2),shader));
  return {
    texture:target.texture,
    resize(width,height){target.setSize(Math.max(1,Math.ceil(width*.5)),Math.max(1,Math.ceil(height*.5)));},
    draw(renderer,depth,view,sun,shared){
      if(!sun.shadow.map||shared.sunlight.value<.005)return false;
      const u=shader.uniforms;
      u.depth.value=depth;
      u.shadowDepth.value=sun.shadow.map.depthTexture;
      u.shadowTransform.value.copy(sun.shadow.matrix);
      u.inverseViewProjection.value.multiplyMatrices(view.matrixWorld,view.projectionMatrixInverse);
      u.eye.value.copy(view.position);
      u.sunTint.value.copy(shared.sun.value).lerp(shared.cloud.value,.22);
      u.sunDirection.value.copy(shared.sunDirection.value);
      u.time.value=shared.time.value;
      u.gust.value=shared.gust.value;
      u.energy.value=shared.sunlight.value;
      renderer.setRenderTarget(target);
      renderer.render(stage,camera);
      return true;
    }
  };
}
