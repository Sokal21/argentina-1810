import * as THREE from 'three';
import { model } from '../three/figure';
import { unlitShader } from '../three/pixels';

// Positions in the bronze's own coordinates, with the base at 0 and the ears at 1.
const fire = /* glsl */ `
  uniform float fireTime, temple, flame;
  varying vec2 horse;
  float hash(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.0),f.x),f.y);
  }
  float draft(vec2 p) {
    vec2 flow = p*vec2(18.,7.) - vec2(1.3,4.5)*fireTime;
    flow.x += .8*sin(flow.y*1.4 + fireTime*2.3);
    return .68*noise(flow) + .32*noise(flow*2.3);
  }
  // Keep square cells fixed to the sculpture as the HUD resizes. Only the
  // tongues of fire use this grid, leaving their soft light continuous.
  vec2 firePixel(vec2 p, float rows) {
    vec2 grid = rows * vec2(.59/.65, 1.);
    return floor(p*grid + .5)/grid;
  }
  float fireBand(float intensity) {
    return mix(intensity, floor(intensity*6. + .5)/6., .65);
  }
`;

// A blackbody-inspired ramp in linear light, compressed for the small HUD.
// Vary the local heat before looking up the colour, so the bronze keeps its
// darker recesses even as the highlights go from cherry red to pale gold.
const metal = /* glsl */ `
  float rim = 1. - clamp(normal.z,0.,1.);
  float polish = smoothstep(.025,.43,diffuseColor.r);
  float relief = clamp(.82*polish + .58*rim*rim,0.,1.);
  // Oxide stays fixed to the casting. A softer, slow variation under it gives
  // the glow life without making the surface look like flowing lava.
  vec2 grain = horse*41.;
  float scale = .62*noise(grain) + .38*noise(grain*2.7);
  float oxide = smoothstep(.61,.84,scale)*(1.-.72*relief);
  float warmth = noise(horse*7. + vec2(.19,-.26)*fireTime);
  float localHeat = .515 + .42*relief + .14*(warmth-.5) + .085*(scale-.5) - .095*oxide;
  float heat = (temple + .24*temple*(1.-temple)) * (localHeat + .036*flame);
  float red = smoothstep(.004,.72,heat);
  float orange = smoothstep(.46,.94,heat);
  float gold = smoothstep(.77,1.06,heat);
  vec3 emission = vec3(.92,.013,.001)*red*red + vec3(.28,.31,.008)*orange*orange
           + vec3(.12,.52,.24)*gold*gold;
  vec3 reflected = outgoingLight * mix(vec3(1.),vec3(.44,.19,.12),smoothstep(.03,.55,temple));
  outgoingLight = reflected + emission*(.64+.36*sqrt(relief));
  #include <opaque_fragment>
`;

// The fire starts just behind the swept upper edges of the mane and tail.
// Growing the actual silhouette keeps the first wisps low against the metal.
const wake = unlitShader(fire + /* glsl */ `
  float plume(vec2 p, float growth, float wind) {
    float height = max(p.y,0.);
    float side = abs(p.x - .19*height + .055*(wind-.5));
    float shape = height + 5.2*side*side + 1.25*max(-p.y,0.);
    return .036 + growth*(.128 + .254*(wind-.5)) - shape;
  }
  void main() {
    vec2 p = horse;
    float halo = 1.-smoothstep(.035,.48,length((p-vec2(.005,.48))*vec2(1.,.68)));
    float edge = (1.-smoothstep(.294,.385,abs(p.x)))*smoothstep(.01,.13,p.y)
               * (1.-smoothstep(1.13,1.2,p.y));
    float glow = temple*temple * halo * (.46+.16*flame);
    float fire = 0.;
    if (flame > .0) {
      p = firePixel(p, 64.);
      float wind = draft(p);
      float mane = plume(vec2(p.x-.012,p.y-.946+.46*p.x),flame,wind);
      float tail = plume(vec2(p.x-.244,p.y-.47+.3*(p.x-.244)),flame,wind);
      fire = fireBand(smoothstep(-.022,.143,max(mane,tail)))*smoothstep(.0,.42,flame);
    }
    vec3 color = mix(vec3(1.,.042,.005),vec3(1.,.62,.09),fire*fire);
    gl_FragColor = vec4(color,edge*min(glow+fire,.97));
  }`);

// The HUD sees the left profile. Anchor the flame in the visible socket
// and let its tip whip back over the brow, clear of the bronze silhouette.
const eyeFlame = unlitShader(fire + /* glsl */ `
  void main() {
    vec2 p = firePixel(horse, 96.);
    float along = dot(p,vec2(.81,.586));
    float across = dot(p,vec2(-.586,.81));
    float flicker = noise(vec2(38.*across,29.*along-7.*fireTime));
    float t = clamp(along/(.012+flame*(.145+.03*sin(10.*fireTime))),0.,1.);
    float curl = sin(10.*t - 11.*fireTime) + .48*sin(17.*t - 15.*fireTime);
    float x = across - .014*sin(5.*t) - t*(.013*curl+.045*(flicker-.5));
    float width = (.02+.022*flicker)*(1.-t);
    float wisp = abs(x-.024*sin(3.*t))-.012*(1.-t);
    float plume = 1.-smoothstep(-.003,.01,min(abs(x)-width,wisp));
    plume *= smoothstep(-.009,.016,along)*(1.-smoothstep(.7,1.,t));
    plume = fireBand(plume)*smoothstep(.05,.88,flame);
    float spark = smoothstep(.52,1.,temple);
    float socket = length(vec2(horse.x, (horse.y-.36*horse.x)*1.55));
    float core = (1.-smoothstep(.009,.024,socket))*spark;
    float glow = (1.-smoothstep(.0,.082,length(horse)))*.68*spark;
    float hot = max(core,plume*(1.-smoothstep(.0,.024,abs(x)))*(1.-t));
    vec3 color = mix(vec3(1.,.14,.012),vec3(1.,.82,.14),sqrt(hot));
    gl_FragColor = vec4(color + core*flame*vec3(.0,.18,.6),max(glow,max(plume,core)));
  }`);

export function templeHorse(parent: THREE.Group) {
  const fireTime = { value: 0 }, temple = { value: 0 }, flame = { value: 0 };
  const uniforms = { fireTime, temple, flame };
  const stand = new THREE.Group();
  stand.position.set(.84, .235, .19);
  stand.scale.set(.59, .65, .65);
  parent.add(stand);
  const loaded = model('hud/3d/hud_guemes_caballo.glb', 1, 'smooth').then(bronze => {
    bronze.scale.setScalar(1);
    bronze.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      const material: THREE.MeshToonMaterial = node.material;
      material.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = 'varying vec2 horse;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>', '#include <begin_vertex>\n horse = position.xy;');
        shader.fragmentShader = fire + shader.fragmentShader.replace('#include <opaque_fragment>', metal);
      };
    });
    stand.add(bronze);
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(.8,1.3), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 horse;
      void main() {
        horse = position.xy + vec2(0.,.55);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: wake,
  }));
  glow.position.set(0,.55,-.17);
  const eye = new THREE.Mesh(new THREE.PlaneGeometry(.26,.32), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 horse;
      void main() {
        horse = position.xy + vec2(.04,.07);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: eyeFlame,
  }));
  eye.position.set(-.174+.04, .868+.07, .18);
  const light = new THREE.PointLight(0xff360a, 0, .74, 1);
  light.position.set(-.27,.5,.58);
  // Emit from the same two ridges as the flames. Each spark gets a fresh
  // arc on its next flight, without spawning objects in the render loop.
  const seeds = new THREE.BufferGeometry();
  const points = [];
  for (let i = 0; i < 18; ++i) {
    const mane = i % 2 === 0;
    const x = (i*.618 % 1 - .5) * (mane ? .21 : .14);
    points.push(mane ? .012+x : .244+x, mane ? .946-.46*x : .47-.3*x, i*.731 % 1);
  }
  seeds.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const viewportHeight = { value: 0 };
  const embers = new THREE.Points(seeds, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...uniforms, viewportHeight },
    vertexShader: /* glsl */ `
      uniform float fireTime, flame, viewportHeight;
      varying vec4 spark;
      void main() {
        float seed = position.z;
        float flight = seed + fireTime*(.81 + .49*fract(seed*7.37));
        float drift = fract(31.7*seed + floor(flight)*.618);
        float age = fract(flight);
        vec2 p = position.xy;
        p.y += (.22 + .16*fract(13.1*drift))*age*(1.6-.6*age);
        p.x += age*(.30*drift-.135) + .028*sin(age*7.+seed*24.)*age;
        float fade = smoothstep(.0,.11,age)*(1.-smoothstep(.52,.91,age));
        fade *= (1.-smoothstep(1.14,1.21,p.y))*(1.-smoothstep(.35,.39,p.x));
        fade *= smoothstep(.08+.56*seed,.95,flame);
        vec3 color = mix(vec3(1.,.93,.46),vec3(1.,.18,.015),smoothstep(.16,.8,age));
        spark = vec4(color,fade);
        gl_Position = projectionMatrix*modelViewMatrix*vec4(p,-.16,1.);
        // One cell of the fire grid, including on high-DPI screens.
        float cell = viewportHeight*projectionMatrix[1][1]*modelViewMatrix[1][1]/128.;
        float size = mix(.72,1.34,fract(seed*12.4))*(1.-.48*age);
        gl_PointSize = max(1.,floor(cell*size+.5));
      }`,
    fragmentShader: unlitShader(`varying vec4 spark;
      void main() {
        gl_FragColor = spark;
      }`),
  }));
  embers.onBeforeRender = renderer => { viewportHeight.value = renderer.domElement.height; };
  stand.add(glow, light, eye, embers);

  // Temple is gameplay state. Incandescence and ignition have their own
  // response times, so a hit, a reset or reaching 100% never cuts a layer in.
  let ignition = 0;
  function paint(share: number, dt: number) {
    fireTime.value += dt;
    temple.value = THREE.MathUtils.clamp(share, temple.value - (share === 0 ? 3.5 : 1.25)*dt, temple.value + 1.8*dt);
    ignition = THREE.MathUtils.clamp(ignition + dt*(share >= 1 ? 2 : -5), 0, 1);
    const wisps = THREE.MathUtils.smoothstep(temple.value, .80, 1);
    flame.value = .38*wisps + .62*THREE.MathUtils.smoothstep(ignition, 0, 1);
    glow.visible = temple.value > 0;
    eye.visible = temple.value > .52;
    embers.visible = flame.value > .08;
    light.intensity = temple.value**2 * (.56 + flame.value*(.74 + .14*Math.sin(fireTime.value*9)));
  }
  return { loaded, paint };
}
