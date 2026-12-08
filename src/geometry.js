import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export function random(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export const vector = (x,y,z) => new T.Vector3(x,y,z);
export const color = hex => new T.Color(hex);
export function material(hex, options = {}) {
  return new T.MeshStandardMaterial({ color:hex, roughness:.86, ...options });
}
export function mesh(parent, geometry, mat, x=0,y=0,z=0) {
  const object = new T.Mesh(geometry,mat);
  object.position.set(x,y,z);
  parent.add(object);
  return object;
}
const cube = new T.BoxGeometry(1,1,1);
export function box(parent, mat, x,y,z,w,h,d) {
  const object = mesh(parent,cube,mat,x,y,z);
  object.scale.set(w,h,d);
  return object;
}
export function group(parent,x=0,y=0,z=0) {
  const object = new T.Group();
  object.position.set(x,y,z);
  parent.add(object);
  return object;
}
export function line(parent, points, radius, mat, radial=6) {
  return mesh(parent,new T.TubeGeometry(new T.CatmullRomCurve3(points),Math.max(4,points.length*3),radius,radial,false),mat);
}
export function batch(parent, geometry, mat, items) {
  const object = new T.InstancedMesh(geometry,mat,items.length);
  const dummy = new T.Object3D();
  for (let i=0;i<items.length;i++) {
    const {x,y,z,sx=1,sy=sx,sz=sx,rx=0,ry=0,rz=0,tint}=items[i];
    dummy.position.set(x,y,z);
    dummy.scale.set(sx,sy,sz);
    dummy.rotation.set(rx,ry,rz);
    dummy.updateMatrix();
    object.setMatrixAt(i,dummy.matrix);
    if(tint) object.setColorAt(i,tint);
  }
  object.computeBoundingSphere();
  parent.add(object);
  return object;
}
export {cube};

export function mergeStatic(root, accepts = () => true) {
  root.updateWorldMatrix(true,true);
  const inverse=root.matrixWorld.clone().invert();
  const groups=new Map();
  root.traverse(object=>{
    if(!object.isMesh || object.isInstancedMesh || !accepts(object))return;
    const key=object.material.uuid+'/'+object.castShadow+'/'+object.receiveShadow;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(object);
  });
  for(const list of groups.values()){
    if(list.length<2)continue;
    const geometry=list.map(item=>{
      const clone=item.geometry.index?item.geometry.toNonIndexed():item.geometry.clone();
      clone.deleteAttribute('uv');
      return clone.applyMatrix4(inverse.clone().multiply(item.matrixWorld));
    });
    const merged=mergeGeometries(geometry);
    geometry.forEach(g=>g.dispose());
    if(!merged)continue;
    const object=mesh(root,merged,list[0].material);
    object.castShadow=list[0].castShadow;
    object.receiveShadow=list[0].receiveShadow;
    list.forEach(item=>item.removeFromParent());
  }
}

export const shoreZ=-2.28;
