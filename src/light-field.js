// Common wind and the world-space footprint of the light through the canopy.
export const lightField=`
float motion(vec3 p){
  float a=sin(time*.81+p.x*.96+p.z*.65);
  float b=sin(time*1.27-p.z*1.12+p.x*.32);
  return a*.49+b*.34+gust*sin(time*2.12+p.x*1.45+p.z*.9);
}
uniform vec3 sunDirection;
vec2 projectedCanopy(vec3 p){
  return p.xz+(3.15-p.y)*sunDirection.xz/max(.32,sunDirection.y);
}
float sunCorridor(vec3 p){
  vec2 offset=projectedCanopy(p)-vec2(-2.16,-.02);
  offset.x+=motion(p)*.13;
  vec2 aperture=offset/vec2(1.50,1.65);
  return exp(-dot(aperture,aperture));
}
`;
