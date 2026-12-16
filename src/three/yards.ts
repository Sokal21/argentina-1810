import * as THREE from 'three';
import { chance } from '../world/chance';
import type { WorldMap } from '../world/zones';
import { flat, joined, part } from './paint';
import { ground } from './space';
import { glow } from './realista';

// Collapse one end in house coordinates. The other two instances keep the original mesh.
export function charRoof(house: THREE.Group) {
  house.updateMatrixWorld(true);
  house.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    const geo = node.geometry = node.geometry.clone();
    const pos = geo.attributes.position, inverse = node.matrixWorld.clone().invert();
    const p = new THREE.Vector3(), colours = [];
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(node.matrixWorld);
      const burnt = THREE.MathUtils.smoothstep(p.x + 0.11 * Math.sin(p.z * 9) + p.y * 0.38, -0.39, 0.38);
      p.y *= 1 - burnt * (0.54 + 0.12 * Math.sin(22 * p.z));
      p.applyMatrix4(inverse);
      pos.setXYZ(i, p.x, p.y, p.z);
      colours.push(0.54 - 0.48 * burnt, 0.52 - 0.415 * burnt, 0.63 - 0.39 * burnt);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    node.material = node.material.clone();
    node.material.vertexColors = true;
  });
}

export class Yards {
  readonly group = new THREE.Group();
  readonly obstacles: { x: number; y: number; hw: number; hh: number }[] = [];
  private readonly coals = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({
    vertexColors: true, size: 1.75, sizeAttenuation: false, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  private readonly hotSpots: THREE.Sprite[] = [];
  private readonly smoke = new THREE.Group();
  private readonly spores = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({
    color: '#b0dd57', size: 1.35, sizeAttenuation: false, transparent: true, opacity: 0.52,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  private readonly patches: THREE.Vector3[] = [];
  private time = 0;

  constructor(sites: NonNullable<WorldMap['rukas']>) {
    for (const { x, y, yard, angle } of sites) {
      const pieces: THREE.BufferGeometry[] = [];
      const rand = (i: number) => chance(x, y, i);
      const put = (geo: THREE.BufferGeometry, colour: string, dx: number, dy: number, h: number) => {
        const at = ground(x + dx, y + dy, h);
        pieces.push(part(geo.translate(at.x, at.y, at.z), colour));
      };
      const jar = (dx: number, dy: number, size: number) => {
        const profile = [[0,0],[7,0],[13,12],[12,18],[7,24],[8,27],[5,27],[5,23]];
        const shape = new THREE.LatheGeometry(profile.map(([r,h]) => new THREE.Vector2(r * size,h * size)), 10);
        put(shape, '#c36a39', dx,dy,0);
        put(new THREE.CylinderGeometry(13,13,4,10).scale(size,size,size), '#ead099',dx,dy,14*size);
        put(new THREE.CircleGeometry(6*size,10).rotateX(-Math.PI/2),'#291811',dx,dy,24*size);
        this.obstacles.push({ x:x+dx,y:y+dy,hw:11*size,hh:6*size });
      };
      const log = (dx: number, dy: number, h: number, turn: number, length: number, burnt = false) => {
        const wood = new THREE.CylinderGeometry(7,8,length,7).rotateZ(Math.PI/2).rotateY(turn);
        put(wood,burnt ? '#362622' : '#774222',dx,dy,h);
        const end = new THREE.CircleGeometry(6,7).rotateY(Math.PI/2+turn);
        put(end,burnt ? '#89766b' : '#e3ae66',dx+Math.cos(turn)*length/2,dy-Math.sin(turn)*length/4,h);
      };
      if (yard === 'burnt') {
        this.smoke.position.copy(ground(x+32,y+14,72));
        for (let i=0;i<12;i++) {
          this.smoke.add(new THREE.Sprite(new THREE.SpriteMaterial({
            map:glow(), color: '#827972', transparent:true, depthWrite:false,
          })));
        }
        this.group.add(this.smoke);
        // Smouldering thatch and three pockets in the debris. Share one draw for the flecks.
        for (const [dx, dy, h] of [[32, 14, 85], [-53, 92, 11], [14, 103, 12], [66, 87, 10]]) {
          const halo = new THREE.Sprite(new THREE.SpriteMaterial({
            map: glow(), color: '#ff490d', depthWrite: false, blending: THREE.AdditiveBlending,
          }));
          halo.position.copy(ground(x + dx, y + dy, h));
          halo.scale.set(60, h > 50 ? 42 : 23, 1);
          this.hotSpots.push(halo);
          this.group.add(halo);
        }
        for (const name of ['position', 'color']) {
          this.coals.geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * 72), 3));
        }
        this.coals.frustumCulled = false;
        this.group.add(this.coals);
        for (let i=0;i<55;i++) {
          const r = rand(i)*16+4;
          put(new THREE.IcosahedronGeometry(r).scale(1,0.12,0.77), i%4 ? '#302822' : '#96867b',
            rand(i+80)*248-125,70+rand(i+160)*51,1);
        }
        for (let i=0;i<8;i++) log(rand(i)*167-79,83+rand(22+i)*26,6,rand(i+55)*3,37+rand(i+95)*52,true);
        for (let i=0;i<4;i++) {
          const h = 92 + rand(48+i)*64;
          put(new THREE.CylinderGeometry(4,8,h,6).rotateZ(0.23*i-0.31),'#291c19',18+i*21,28-i*10,h/2);
        }
      } else if (yard === 'wood') {
        const dx = angle > 0 ? -61 : 72;
        for (let i=0;i<6;i++) log(dx,87+(i%3)*8,8+15*Math.floor(i/3),-0.23,69+rand(i)*24);
        this.obstacles.push({x:x+dx,y:y+95,hw:39,hh:11});
        jar(dx+68,101,1.04);
      } else {
        const dx = angle < 0 ? 48 : -65;
        jar(dx, 98, yard === 'sick' ? 1.32 : 0.96);
        if (yard === 'sick') jar(dx + 31, 106, 0.84);
        else {
          const bx = angle < 0 ? 127 : -117;
          const at = ground(x + bx, y + 63, 4);
          this.patches.push(at);
          const haze = new THREE.Sprite(new THREE.SpriteMaterial({
            map: glow(), color: '#94b435', opacity: 0.23, depthWrite: false, blending: THREE.AdditiveBlending,
          }));
          haze.position.copy(at);
          haze.position.y += 15;
          haze.scale.set(118, 52, 1);
          this.group.add(haze);
        }
        for (let i=0;i<19;i++) {
          const bx = (i%2 ? 1 : -1)*(101+rand(i)*64), by = 18+rand(45+i)*78;
          for (let n=0;n<7;n++) {
            const h = 12 + rand(600+i*7+n)*33;
            const blade = new THREE.ConeGeometry(3,h,3).translate(0,h/2,0).rotateZ(0.25+rand(i+n)*0.93).rotateY(n*2.4);
            put(blade, ['#ad823d','#795138','#594044'][n%3],bx,by,0);
          }
        }
      }
      const mesh = new THREE.Mesh(joined(pieces), flat());
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    if (this.patches.length) {
      this.spores.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 17 * this.patches.length), 3));
      this.spores.frustumCulled = false;
      this.group.add(this.spores);
    }
  }

  update(dt: number, centre: { x:number; y:number }) {
    this.smoke.visible = Math.abs(this.smoke.position.x-centre.x)<1200 && Math.abs(this.smoke.position.z/2-centre.y)<700;
    this.time += dt;
    this.spores.visible = this.patches.some(p => Math.abs(p.x - centre.x) < 1024 && Math.abs(p.z / 2 - centre.y) < 660);
    if (this.spores.visible) {
      const pos = this.spores.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const patch = this.patches[i % this.patches.length];
        const t = this.time * (0.45 + chance(i, 4, 1) * 0.6) + i * 5;
        pos.setXYZ(i, patch.x + (chance(i, 2, 1) - 0.5) * 92 + 9 * Math.cos(t * 0.57), patch.y + 4 + 32 * (0.5 + 0.5 * Math.sin(t)), patch.z + 23 * Math.cos(t + i * 1.7));
      }
      pos.needsUpdate = true;
    }
    this.coals.visible = this.smoke.visible;
    if (!this.smoke.visible || !this.hotSpots.length) return;
    this.hotSpots.forEach((halo, i) => {
      halo.material.opacity = 0.34 + 0.13 * Math.sin(this.time * 3 + i * 5) + 0.05 * Math.sin(this.time * 8 + i);
    });
    const { position, color } = this.coals.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const flying = i < 21;
      const source = this.hotSpots[flying && i % 2 === 0 ? 0 : i % this.hotSpots.length].position;
      const age = flying ? (this.time * (0.38 + chance(i, 1, 7) * 0.55) + chance(i, 2, 7)) % 1 : 0;
      const rise = age * (54 + 94 * chance(i, 3, 7));
      const drift = age * (rise * 0.46 + Math.sin(i + age * 8) * 12);
      position.setXYZ(i, source.x + (chance(i, 4, 7) - 0.5) * 42 + drift,
        source.y + rise + chance(i, 5, 7) * 5, source.z + (chance(i, 6, 7) - 0.5) * 23);
      const heat = flying ? Math.sin(age * Math.PI) : 0.53 + 0.41 * Math.sin(this.time * (2 + i % 4) + i * 7);
      color.setXYZ(i, heat * 1.6, heat * heat * (flying ? 0.48 : 0.14), 0.01 * heat);
    }
    position.needsUpdate = color.needsUpdate = true;
    this.smoke.children.forEach((puff,i) => {
      const age = (this.time*0.23+i/12)%1;
      puff.position.set(88*age*age+Math.sin(i+age*8)*10,age*172,Math.cos(i)*11);
      puff.scale.setScalar(36+age*78);
      (puff as THREE.Sprite).material.opacity = 0.53*Math.sin(age*Math.PI);
    });
  }
}
