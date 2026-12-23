import * as THREE from 'three';
import { KINDS } from '../tropa/brain';
import { unlitShader } from './pixels';

const { hit, time } = KINDS.sargento.blow;
const START = hit-.145, END = hit+.155, FADE = .135;

// Sample both ends of the cutting edge in actor space. A sparse history of
// world positions would give the blade a polygonal trail at low frame rates.
function ribbon(body: THREE.Group) {
  const pole = body.getObjectByName('alabarda_mano')!;
  const clip = THREE.AnimationClip.findByName(body.animations,'barrido')!;
  const mixer = new THREE.AnimationMixer(body);
  const action = mixer.clipAction(clip).play();
  const points: number[] = [], uv: number[] = [], indices: number[] = [];
  const local = new THREE.Matrix4(), point = new THREE.Vector3();
  const steps = 48;
  for (let i=0; i<=steps; i++) {
    const k = i/steps, t = THREE.MathUtils.lerp(START,END,k);
    mixer.setTime(clip.duration*t/time);
    pole.updateWorldMatrix(true,false);
    local.copy(body.matrixWorld).invert().multiply(pole.matrixWorld);
    const taper = Math.pow(Math.sin(Math.PI*k),.55);
    for (const side of [0,1]) {
      // Outer beard and heel of the crescent in tools/blender/alabarda.py.
      point.set(1.005+(side-.5)*.33*taper,0,.141).applyMatrix4(local);
      points.push(point.x,point.y,point.z);
      uv.push(t,side);
    }
    const j = i*2;
    if (i) indices.push(j-2,j-1,j,j-1,j+1,j);
  }
  action.stop();
  mixer.uncacheRoot(body);
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  shape.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  shape.setIndex(indices);
  return shape;
}

export class HalberdSweep {
  private readonly clock = new THREE.Uniform(0);
  readonly mesh: THREE.Mesh;

  constructor(body: THREE.Group) {
    this.mesh = new THREE.Mesh(ribbon(body),new THREE.ShaderMaterial({
      uniforms: { clock:this.clock, life:{value:FADE} },
      side:THREE.DoubleSide, transparent:true, depthWrite:false, forceSinglePass:true,
      vertexShader: `
        varying vec2 sweep;
        void main(){
          sweep=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: unlitShader(`
        uniform float clock, life;
        varying vec2 sweep;
        void main(){
          float age=(clock-sweep.x)/life;
          if(age<0. || age>1.) discard;
          float x=sweep.y;
          float rim=1.-smoothstep(.012,.095,abs(x-.82+.16*age));
          float wash=smoothstep(.03,.77,x)*(1.-smoothstep(.8,1.,x));
          float fade=1.-smoothstep(.02,1.,age);
          float alpha=fade*(.48*wash+.52*rim);
          if(alpha<.012) discard;
          gl_FragColor=vec4(mix(vec3(.97,.073,.012),vec3(1.65,.8,.32),rim*fade),alpha);
        }`),
    }));
    this.mesh.visible = false;
  }

  update(t: number) {
    this.clock.value = t;
    this.mesh.visible = t >= START && t < END+FADE;
  }

  clear() {
    this.mesh.visible = false;
  }
}
