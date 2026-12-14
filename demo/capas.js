import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const [original, stack] = document.querySelectorAll('canvas');
const el = id => document.getElementById(id);
const {scene, animations} = await new GLTFLoader().loadAsync('/cabral/3d/cabral_animado.glb');
const body = scene.getObjectByProperty('isSkinnedMesh', true);
scene.traverse(o => { if (o.isMesh && o !== body) o.visible = false; });
const mixer = new T.AnimationMixer(scene);
const geometry = body.geometry;
const texture = body.material.map;
texture.minFilter = texture.magFilter = T.NearestFilter;
body.material = new T.MeshBasicMaterial({map:texture});
const renderer = new T.WebGLRenderer({canvas:original, alpha:true});
const bounds = new T.Box3().setFromObject(body,true);
const height = bounds.max.y - bounds.min.y;
const half = height * .70;
const camera = new T.OrthographicCamera(-half,half,half,-half,.01,100);
const target = new T.Vector3(0,bounds.min.y + height*.45,0);
const ink = document.createElement('canvas');
ink.width = texture.image.width;
ink.height = texture.image.height;
const ctx = ink.getContext('2d');
ctx.drawImage(texture.image,0,0);
const colors = new Uint32Array(ctx.getImageData(0,0,ink.width,ink.height).data.buffer);
const out = stack.getContext('2d');
const frame = out.createImageData(128,128);
const pixels = new Uint32Array(frame.data.buffer);
const vertices = Array.from({length:geometry.attributes.position.count},()=>new T.Vector3());
const uv = geometry.attributes.uv;

// Sample each posed triangle onto a sparse stack of horizontal pixel grids.
function slices(n) {
  const layers = new Map();
  const scale = n/height;
  vertices.forEach((v,i)=>body.getVertexPosition(i,v).applyMatrix4(body.matrixWorld).multiplyScalar(scale));
  const indices = geometry.index.array;
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i], b=indices[i+1], c=indices[i+2];
    const A=vertices[a], B=vertices[b], C=vertices[c];
    const steps=Math.ceil(2*Math.max(A.distanceTo(B),B.distanceTo(C),C.distanceTo(A))) || 1;
    for(let j=0;j<=steps;j++) for(let k=0;k<=steps-j;k++){
      const u=j/steps,v=k/steps,w=1-u-v;
      const x=Math.floor(u*A.x+v*B.x+w*C.x);
      const y=Math.floor(u*A.y+v*B.y+w*C.y);
      const z=Math.floor(u*A.z+v*B.z+w*C.z);
      if(!layers.has(y)) layers.set(y,new Map());
      const layer=layers.get(y), key=x*4096+z;
      if(layer.has(key)) continue;
      const s=u*uv.getX(a)+v*uv.getX(b)+w*uv.getX(c);
      const t=u*uv.getY(a)+v*uv.getY(b)+w*uv.getY(c);
      layer.set(key,[x+.5,z+.5,colors[Math.floor((s%1+1)%1*ink.width)+ink.width*Math.floor((t%1+1)%1*ink.height)]]);
    }
  }
  return [...layers].sort(([a],[b])=>a-b);
}

let layers, paused=false, time=0, last=0;
function draw(){
  const angle=Number(el('angle').value)*Math.PI/180;
  const sin=Math.sin(angle),cos=Math.cos(angle);
  camera.position.set(sin*Math.sqrt(3),1,cos*Math.sqrt(3)).multiplyScalar(height).add(target);
  camera.lookAt(target);
  renderer.render(scene,camera);
  const n=Number(el('count').value);
  layers ??= slices(n);
  const unit=64*height/half/n;
  pixels.fill(0);
  for(const [y,layer] of layers){
    for(const [x,z,color] of layer.values()){
      const px=64+unit*(x*cos-z*sin);
      const py=64+unit*((x*sin+z*cos)*.5-(y+.5-target.y*n/height)*Math.sqrt(.75));
      const radius=unit*.58;
      for(let row=Math.max(0,Math.round(py-radius));row<Math.min(128,Math.round(py+radius));row++)
        pixels.fill(color,row*128+Math.max(0,Math.min(128,Math.round(px-radius))),row*128+Math.max(0,Math.min(128,Math.round(px+radius))));
    }
  }
  out.putImageData(frame,0,0);
  el('info').textContent='Cámara a 30° · 12 poses por segundo · Textura sin iluminación';
}
function pose(){
  mixer.setTime(time);
  scene.position.set(0,0,0);
  scene.updateMatrixWorld(true);
  if(el('clip').value==='rodada_mixamo'){
    const center = new T.Box3().setFromObject(body,true).getCenter(new T.Vector3());
    scene.position.set(-center.x,0,-center.z);
  }
  layers=null;
  draw();
}
el('clip').onchange=()=>{
  mixer.stopAllAction();
  mixer.clipAction(T.AnimationClip.findByName(animations,el('clip').value)).play();
  time=0;
  pose();
};
el('angle').oninput=draw;
el('count').onchange=pose;
el('pause').onclick=()=>{
  paused=!paused;
  el('pause').textContent=paused?'Reanudar':'Pausar';
};
el('clip').onchange();
function tick(now){
  if(!paused && now-last>=1000/12){
    last=now-(now-last)%(1000/12);
    time+=1/12;
    pose();
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
