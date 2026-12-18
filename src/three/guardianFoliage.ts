import { unoutlinedShader } from './pixels'
import * as T from 'three'

// A single mesh per flexible twig. Real edges keep the same silhouette in
// the shadow map, the pixel pass and the colour pass.
export function leafCluster(seed:number,outer:number,count:number){
  const random=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  const positions:number[]=[],uv:number[]=[],indices:number[]=[]
  const tones:number[]=[]
  const phase=random()*Math.PI*2
  const lobes=2+Math.floor(random()*3)
  for(let n=0;n<count;n++){
    const theta=n*2.39996+random()*.4
    const radius=Math.sqrt((n+.5)/count)
    const height=Math.sqrt(1-radius*radius)
    const span=radius*(.84+.15*Math.sin(lobes*theta+phase)+.08*Math.cos(theta-phase))
    const x=Math.cos(theta)*span,z=Math.sin(theta)*span
    const direction=theta+(random()-.5)*1.5
    const c=Math.cos(direction),s=Math.sin(direction)
    const length=.27+.12*random(),width=.16+.09*random()
    const y=height*(1.28-.26*outer)-.38+random()*.29+.18*x*Math.sin(phase)
    const slope=.14-.5*radius+random()*.19,twist=(random()-.5)*.38
    const shade=.4+.42*random()+height*.18+.09*outer+.07*Math.sin(phase)
    const start=positions.length/3
    for(const [u,w] of [[-1,0],[-.35,-1],[.45,-.83],[1,0],[.45,.83],[-.35,1],[0,0]]){
      positions.push(x+c*u*length-s*w*width,y+slope*u+twist*w-.16*Math.abs(w),z+s*u*length+c*w*width)
      uv.push(u,w)
      tones.push(shade)
    }
    for(let k=0;k<6;k++) indices.push(start+6,start+(k+1)%6,start+k)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('tone',new T.Float32BufferAttribute(tones,1))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

export function leafMaterial(){
  const material=new T.MeshStandardMaterial({color:0x49494f,flatShading:true,side:T.DoubleSide,roughness:1})
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float tone; varying vec3 vLeaf;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n vLeaf=vec3(uv,tone);')
    shader.fragmentShader='varying vec3 vLeaf;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float rib=1.0-smoothstep(0.0,0.11,abs(vLeaf.y));
      float face=step(0.0,vLeaf.y);
      float edge=smoothstep(0.68,1.0,abs(vLeaf.y));
      diffuseColor.rgb*=vLeaf.z*(0.49+0.39*face+0.46*rib+0.34*edge+0.18*vLeaf.x);
    `)
  }
  return material
}

// Detached leaves share one draw call. Dissolve in leaf space so the pattern
// stays attached while the leaf tumbles, even when the viewer rotates.
export function fallingLeaves(parent:T.Object3D,guardian:T.Group,clusters:T.Mesh[]){
  const total=clusters.map(c=>c.geometry.index!.count/18)
  const attached=total.slice()
  const limit=36+total.reduce((sum,n)=>sum+n,0)
  let cursor=0, used=36
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([
    -1,0,0,-.36,.5,.1,.45,.42,0,1,0,-.12,.45,-.42,0,-.36,-.5,.1,0,0,.24
  ],3))
  geometry.setIndex([0,6,1,1,6,2,2,6,3,3,6,4,4,6,5,5,6,0])
  geometry.computeVertexNormals()
  const life=new T.InstancedBufferAttribute(new Float32Array(limit),1)
  geometry.setAttribute('leafAge',life)
  const material=new T.MeshStandardMaterial({color:0x38343d,side:T.DoubleSide,flatShading:true})
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float leafAge; varying vec3 vFlake;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n vFlake=vec3(position.xy,leafAge);')
    shader.fragmentShader='varying vec3 vFlake;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 cell=floor(vFlake.xy*5.);
      float grain=fract(sin(dot(cell,vec2(41.21,73.13)))*1345.31);
      float fade=smoothstep(.49,1.,vFlake.z);
      if(grain<fade) discard;
      diffuseColor.rgb*=.65+.55*grain+.5*step(0.,vFlake.y);
    `)
  }
  const batch=new T.InstancedMesh(geometry,material,limit)
  batch.count=0
  batch.frustumCulled=false
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  parent.add(batch)
  const pool=Array.from({length:limit},()=>({
    pos:new T.Vector3(),vel:new T.Vector3(),age:0,lifetime:0,phase:0,size:0
  }))
  const previous=clusters.map(()=>new T.Vector3())
  const velocity=clusters.map(()=>new T.Vector3())
  const local=new T.Matrix4(),inverse=new T.Matrix4(),point=new T.Vector3(),motion=new T.Vector3()
  const stamp=new T.Object3D(),last=new T.Vector3(),shift=new T.Vector3()
  const budget=clusters.map(()=>Math.random())
  let ready=false
  return (dt:number,reset:boolean,deathAge=0)=>{
    if(reset){
      used=36
      cursor=0
      clusters.forEach((cluster,i)=>{
        attached[i]=total[i]
        cluster.geometry.setDrawRange(0,total[i]*18)
      })
      ready=false
      budget.forEach((_,i)=>budget[i]=Math.random())
      for(const leaf of pool) leaf.lifetime=0
      batch.count=0
    }
    if(dt<=0) return
    // Compensate for the gallery bringing the stride back to its origin.
    shift.subVectors(guardian.position,last)
    if(shift.lengthSq()>.64){
      for(const leaf of pool) leaf.pos.add(shift)
      previous.forEach(p=>p.add(shift))
    }
    last.copy(guardian.position)
    parent.updateWorldMatrix(true,false)
    inverse.copy(parent.matrixWorld).invert()
    clusters.forEach((cluster,i)=>{
      cluster.updateWorldMatrix(true,false)
      local.multiplyMatrices(inverse,cluster.matrixWorld)
      point.setFromMatrixPosition(local)
      if(ready){
        motion.subVectors(point,previous[i]).divideScalar(dt)
        velocity[i].lerp(motion,1-Math.exp(-18*dt))
      }else velocity[i].setScalar(0)
      previous[i].copy(point)
      const vertices=cluster.geometry.getAttribute('position')
      function release(blade:number){
        const leaf=pool[cursor]
        used=Math.max(used,cursor+1)
        cursor=(cursor+1)%(deathAge?limit:36)
        leaf.pos.fromBufferAttribute(vertices,blade*7+6).applyMatrix4(local)
        leaf.vel.copy(velocity[i]).multiplyScalar(.55).clampLength(0,2.8)
        leaf.vel.y=T.MathUtils.clamp(leaf.vel.y,-.65,.45)
        leaf.age=0
        leaf.lifetime=1.05+Math.random()*.52
        leaf.phase=Math.random()*Math.PI*2
        leaf.size=.145+.07*Math.random()
        if(deathAge){
          leaf.vel.x+=Math.cos(leaf.phase)*3.4+.86
          leaf.vel.z+=Math.sin(leaf.phase)*2.35
          leaf.vel.y=leaf.vel.y*.45+.42-.65*Math.random()
          leaf.lifetime=Math.min(3.74-deathAge,1.14+.49*Math.random())
          leaf.size*=.68+.32*Math.random()
        }
      }
      if(deathAge){
        // Each blade has six triangles, ordered from the core to the rim.
        // Peel off the outer blades in staggered waves at both impacts.
        const t=deathAge-.27*(.5+.5*Math.sin(i*7.2))
        const shed=.18*T.MathUtils.smootherstep(t,.34,.98)
          +.43*T.MathUtils.smootherstep(t,.88,1.51)
          +.39*T.MathUtils.smootherstep(t,1.47,2.32)
        const left=Math.round(total[i]*(1-shed))
        while(attached[i]>left) release(--attached[i])
        cluster.geometry.setDrawRange(0,left*18)
        return
      }
      const speed=Math.max(0,velocity[i].length()-.55)
      budget[i]+=dt*Math.min(5,.085*speed**1.4)
      if(budget[i]<1) return
      budget[i]--
      release(Math.floor((.55+.45*Math.random())*total[i]))
    })
    ready=true
    batch.count=0
    for(let k=0;k<used;k++){
      const leaf=pool[k]
      if(leaf.age>=leaf.lifetime) continue
      leaf.age+=dt
      const a=leaf.phase+leaf.age*5
      leaf.vel.multiplyScalar(Math.exp(-1.6*dt))
      leaf.vel.y-=(deathAge?1.65:3.6)*dt
      leaf.pos.addScaledVector(leaf.vel,dt)
      leaf.pos.x+=(Math.sin(a)*.78+(deathAge?.64:0))*dt
      leaf.pos.z+=Math.cos(a*.8)*dt*.44
      const age=Math.max(leaf.age/leaf.lifetime,1-leaf.pos.y*.6)
      if(age>=1){leaf.lifetime=0;continue}
      stamp.position.copy(leaf.pos)
      stamp.rotation.set(.7+.6*Math.sin(a),a*.68,.85*Math.cos(a))
      stamp.scale.setScalar(leaf.size)
      stamp.updateMatrix()
      life.setX(batch.count,age)
      batch.setMatrixAt(batch.count++,stamp.matrix)
    }
    life.needsUpdate=batch.instanceMatrix.needsUpdate=true
  }
}

// One instance per sector of the descending cone. The GPU scatters the
// surface into independently curling leaves, leaving the dodge lanes empty.
export const leafDangerEnd=12.5
export const gustsPerVolley=18
export function cursedLeaves(){
  // The first gusts can still be dissolving when the third wave starts.
  const capacity=3*gustsPerVolley
  const geometry=new T.BufferGeometry()
  // Split cell corners so the shader can turn each cell independently.
  const positions:number[]=[],indices:number[]=[]
  for(let i=0;i<36;i++){
    positions.push(-1,-1,0,1,-1,0,1,1,0,-1,1,0)
    const k=i*4
    indices.push(k,k+1,k+2,k,k+2,k+3)
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setIndex(indices)
  const gust=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4)
  gust.setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('gust',gust)
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    vertexShader:`
      attribute vec4 gust;
      varying vec2 blade;
      varying float pulse,fade;
      void main(){
        float id=float(gl_VertexID/4);
        float age=gust.x, radius=gust.y;
        float seed=id*2.39996+instanceMatrix[2].x*5.+instanceMatrix[2].z*3.;
        // Keep a bright core on the hit path. Loose leaves drift between gusts.
        float loose=step(3.5,id);
        float noise=fract(sin(seed*13.7)*4375.31);
        float phase=seed+age*(8.+8.*noise);
        float fall=loose*fract(age*(1.35+.85*noise)+seed*.71);
        float spread=1.-exp(-radius*.45);
        float trail=min(radius,.06*mod(id,4.)+loose*(2.7*fall+.74*noise-.68)*spread);
        float side=spread*(.19*sin(phase)+.14*cos(seed)
                    +loose*(.49*sin(seed*4.1)+.23*cos(phase*.65)));
        float r=(radius-trail)*(.96+.095*sin(seed));
        float y=.65+(gust.z-.65)*exp(-.23*r-.056*r*r)
                +spread*(.18*cos(phase)+loose*(.67*noise+.3*sin(phase*.7)-1.12*fall*fall));
        float core=1.-loose;
        float low=1.-smoothstep(1.75,1.95,.65+(gust.z-.65)*exp(-.23*radius-.056*radius*radius));
        float danger=low*(1.-smoothstep(${leafDangerEnd}-.35,${leafDangerEnd},radius));
        float endFade=mix(smoothstep(${leafDangerEnd}-.35,${leafDangerEnd}+.38,radius),
                          smoothstep(10.+.85*sin(seed),15.,radius),loose);
        fade=max(max(endFade,gust.w),max(smoothstep(.52,1.,fall),1.-smoothstep(0.,.22,y)));
        float size=id<4.?.245+.04*sin(seed):(.165+.05*sin(seed))*smoothstep(0.,.1,fall);
        float angle=seed+age*8.;
        float roll=seed+age*10.+fall*4.;
        vec3 along=vec3(.59*sin(angle),.44*cos(phase),.83);
        vec3 across=vec3(cos(roll),sin(roll),-.34*sin(angle));
        blade=position.xy*vec2(1.42,1.6);
        vec3 p=vec3(side,y,-trail)+size*(.71*position.x*along+.44*position.y*across);
        pulse=mix(.5+.5*sin(phase),1.45,core*danger);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }`,
    fragmentShader:unoutlinedShader(`
      varying vec2 blade;
      varying float pulse,fade;
      void main(){
        float u=blade.x, w=abs(blade.y);
        float width=1.-.33*abs(u+.22)-.63*pow(abs(u),2.);
        float d=min(1.-abs(u),width-w);
        float rib=1.-smoothstep(.045,.17,w);
        float veins=1.-smoothstep(.01,.105,abs(fract(2.6*u-w*1.3)-.5));
        float edge=1.-smoothstep(.03,.24,d);
        float light=max(rib,max(.54*veins,edge))*(.48+.52*pulse);
        vec3 base=mix(vec3(.09,.002,.008),vec3(.48,.004,.008),.3+.4*pulse+.28*step(0.,blade.y));
        vec3 color=base*.47+vec3(1.,.055,.012)*light*(.23+.83*pulse);
        float halo=exp(6.*min(d,0.))*(.19+.37*pulse);
        float inside=smoothstep(-.035,.035,d);
        gl_FragColor=vec4(mix(vec3(1.,.008,.003),color,inside),mix(halo,1.,inside));
        vec2 cell=floor(blade*5.);
        float grain=fract(sin(dot(cell,vec2(41.21,73.13)))*1345.31);
        gl_FragColor.a*=(1.-fade)*(1.-smoothstep(.68*grain,.68*grain+.32,fade));
        if(gl_FragColor.a<.04) discard;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`)
  })
  const batch=new T.InstancedMesh(geometry,material,capacity)
  batch.frustumCulled=false
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  batch.count=0
  return {batch,gust}
}
