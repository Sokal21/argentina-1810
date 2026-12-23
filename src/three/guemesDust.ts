import * as THREE from 'three';
import { unlitShader } from './pixels';

// Each stamp stores ground X/Z, emission time and kind (0–1 dust,
// 2–3 grit, 4+ embers). Boots and hooves share the same turbulent edge.
export function groundDust(clock: THREE.Uniform<number>, prints: number[], plume = 1) {
  const quad = new THREE.PlaneGeometry(2,2);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(quad.index);
  geometry.setAttribute('position',quad.attributes.position);
  geometry.setAttribute('stamp',new THREE.InstancedBufferAttribute(new Float32Array(prints),4));
  geometry.instanceCount = prints.length/4;
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { clock, plume: { value: plume } }, transparent: true, depthWrite: false,
    vertexShader: `
      uniform float clock, plume;
      attribute vec4 stamp;
      varying vec2 local;
      varying vec4 ink;
      varying float kind, seed;
      void main() {
        float i = float(gl_InstanceID);
        float t = clock-stamp.z;
        kind = stamp.w;
        seed = fract(sin(i*11.52)*3111.);
        float b = fract(sin(i*3.92)*1525.), c = fract(sin(i*9.43)*543.);
        bool dust = kind<2.;
        bool fire = kind>3.;
        float age = t / ((dust ? .90 : fire ? .69 : .38)*(.72+.52*seed));
        if (age<0. || age>1.) { gl_Position=vec4(2.,2.,2.,1.); return; }
        float fade = 1.-smoothstep(.1,1.,age);
        vec3 p = vec3(stamp.x,2.,stamp.y);
        vec2 size;
        if (dust) {
          p += vec3((b-.5)*87.,16.+c*39.,-56.*seed)*t;
          float r = (9.+43.*sqrt(age))*(.76+.55*b);
          size = vec2(r*1.24,r*.84);
          ink = vec4(mix(vec3(.25,.095,.037),vec3(.72,.45,.24),b),.46*fade);
        } else {
          p += vec3((b-.5)*175., 85.+130.*seed,-40.-115.*c)*t;
          p.y -= (fire ? 92. : 448.)*t*t;
          size = vec2(1.4+1.65*b,1.8+2.8*c)*sqrt(fade);
          ink = fire ? vec4(2.5,.025+.49*b,.006,fade) : vec4(.10,.036,.01,fade);
        }
        vec4 centre = modelViewMatrix*vec4(p,1.);
        local = position.xy;
        if (plume < 1.) {
          // Spread the low cloud along the boot skid as seen by the camera.
          vec2 axis = normalize(modelViewMatrix[2].xy);
          vec2 extent = dust ? size*vec2(plume,plume*.7) : size*.58;
          centre.xy += mat2(axis,vec2(-axis.y,axis.x))*(local*extent);
        } else {
          centre.xy += mat2(.87,.49,-.49,.87)*(local*size);
        }
        gl_Position = projectionMatrix*centre;
      }`,
    fragmentShader: unlitShader(`
      varying vec2 local;
      varying vec4 ink;
      varying float kind, seed;
      void main() {
        float a = ink.a;
        if (kind<2.) {
          vec2 q = local*5.+seed*30.;
          float curl = sin(q.x+cos(q.y))*cos(q.y+sin(q.x))+.45*sin(2.4*q.x-q.y);
          a *= 1.-smoothstep(.04,1.,dot(local,local)+.21*curl);
        } else if (abs(local.x)+abs(local.y)>1.) discard;
        if(a<.012) discard;
        gl_FragColor=vec4(ink.rgb,a);
      }`),
  }));
  mesh.frustumCulled = false;
  return mesh;
}
