import * as THREE from 'three';
import { chance } from '../world/chance';
import { flat, joined, part } from './paint';
import { unoutlinedShader } from './pixels';
import { glow } from './realista';

// One surface for the fire. Take the hottest tongue at each pixel instead of
// adding every overlapping tongue and washing the wood and stones out to white.
const fire = unoutlinedShader(`
  varying vec2 p;
  uniform float clock;
  float tongue(vec2 uv, float x, float width, float height, float seed) {
    float t = clock * (4.1 + seed * .32) + seed * 7.;
    float h = height * (.86 + .1*sin(t) + .07*sin(t*1.67));
    float y = uv.y / h;
    float wave = sin(8.*y-t) + .48*sin(14.*y-1.5*t);
    float center = x*(1.-.38*y) + y*(.14+.15*wave);
    float bulge = .87 + .21*sin(y*10.-t) + .14*sin(y*19.-t*1.3);
    float edge = abs(uv.x-center) / (width*bulge);
    return 1. - edge*edge - y*y - .45*exp(-y*14.);
  }
  void main() {
    float f = tongue(p, -.06, .38, .98, 0.);
    f = max(f, tongue(p, -.36, .24, .62, 2.));
    f = max(f, tongue(p, .33, .21, .72, 3.));
    f = max(f, tongue(p, .53, .14, .42, 4.));
    f = max(f, tongue(p, -.56, .15, .35, 5.));
    if (f < 0. || p.y < .06*p.x*p.x) discard;
    float heat = f - p.y*.45 + .07*sin(19.*p.y-7.*clock+6.*p.x);
    vec3 color = vec3(.85,.038,.004);
    if (heat > .02) color = vec3(1.,.16,.006);
    if (heat > .30) color = vec3(1.,.44,.025);
    if (heat > .54) color = vec3(1.,.74,.12);
    if (heat > .72) color = vec3(1.25,.99,.52);
    gl_FragColor = vec4(color,1.);
  }
`);

export function hearth() {
  const group = new THREE.Group();
  const logs: THREE.BufferGeometry[] = [], coals: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const a = i * Math.PI * 2 / 7 + .18;
    const axis = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const foot = axis.clone().multiplyScalar(34).setY(4);
    const tip = axis.clone().multiplyScalar(-6).setY(14 + 7 * chance(i, 1, 71));
    const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0), tip.clone().sub(foot).normalize());
    const mid = foot.clone().lerp(tip, .5);
    logs.push(part(new THREE.CylinderGeometry(4,5,foot.distanceTo(tip),7).applyQuaternion(rotation)
      .translate(mid.x,mid.y,mid.z), i % 2 ? '#41231c' : '#301916'));
    logs.push(part(new THREE.CylinderGeometry(3.6,3.6,1,7).applyQuaternion(rotation)
      .translate(foot.x,foot.y,foot.z), '#995130'));
  }
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4, r = 29 * Math.sqrt(i/46);
    coals.push(part(new THREE.IcosahedronGeometry(2 + chance(i,2,18)*3,0)
      .translate(Math.cos(a)*r, 2, Math.sin(a)*r), ['#ff7421','#b42507','#421410','#ed410a'][i%4]));
  }
  const wood = new THREE.Mesh(joined(logs), flat());
  wood.castShadow = wood.receiveShadow = true;
  const bed = new THREE.Mesh(joined(coals), new THREE.MeshBasicMaterial({ vertexColors:true }));
  const clock = { value: 0 };
  const flames = new THREE.Mesh(new THREE.PlaneGeometry(80,80), new THREE.ShaderMaterial({
    uniforms: { clock }, fragmentShader: fire,
    vertexShader: `varying vec2 p;
      void main() {
        p = vec2(uv.x*2.-1., uv.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
  }));
  flames.position.set(0,46,3);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: 0xff7621,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.setScalar(108);
  halo.position.set(0,30,7);
  group.add(wood,bed,flames,halo);
  return { group, update(time: number) {
    clock.value = time;
    halo.material.opacity = .16 + .035*Math.sin(time*7);
    bed.material.color.setScalar(.8 + .18*Math.sin(time*5));
  } };
}
