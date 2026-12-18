import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const p=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)

// The local +X axis points out from the centre of the trap. Hook back
// towards the target at the tip, with a smaller offshoot on the outside.
function root(points:T.Vector3[],radius:number,segments:number,sides:number,path=new T.CatmullRomCurve3(points)){
  const geo=new T.TubeGeometry(path,segments,radius,sides,false)
  const positions=geo.getAttribute('position')
  const uv=geo.getAttribute('uv')
  const colours=[]
  // Shadow, heartwood and peeled bark sampled from guardian.glb.
  const shadow=new T.Color(0x41342d),wood=new T.Color(0x7e685c),ash=new T.Color(0xc0a798)
  const bark=new T.Color()
  const point=new T.Vector3()
  for(let i=0;i<=segments;i++){
    const t=i/segments, centre=path.getPointAt(t)
    const width=.012+Math.pow(1-t,.78)*(1+.09*Math.sin(15*t))
    for(let j=0;j<=sides;j++){
      const k=i*(sides+1)+j
      // Mirror a strip of trunk from the Guardian atlas around the seam.
      const across=.5+.5*Math.cos(j*2*Math.PI/sides+radius*32)
      const along=.5-.5*Math.cos(t*Math.PI*3)
      uv.setXY(k,(213+53*across+4*along)/512,(249+46*along)/512)
      const ridge=Math.cos(j*4*Math.PI/sides+t*4)
      point.fromBufferAttribute(positions,k).sub(centre).multiplyScalar(width*(1+.1*ridge)).add(centre)
      positions.setXYZ(k,point.x,point.y,point.z)
      bark.copy(shadow).lerp(wood,T.MathUtils.smoothstep(ridge,-1,.35))
      bark.lerp(ash,T.MathUtils.smoothstep(ridge+.24*Math.sin(11*t),.32,1.04))
      colours.push(bark.r,bark.g,bark.b)
    }
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  geo.computeVertexNormals()
  return geo
}

export function guardianRoot(){
  const trunk=root([p(0,-.21,0),p(.18,.19,-.06),p(.12,.54,.08),
    p(.23,.94,.14),p(.09,1.3,.08),p(-.32,1.56,-.09)],.21,14,7)
  const fork=root([p(.13,.53,.08),p(.27,.68,-.02),p(.39,.9,-.13),
    p(.33,1.19,-.22)],.092,7,5)
  const wood=mergeGeometries([trunk,fork])
  const vein=root([p(.07,-.06,-.14),p(.18,.17,-.226),p(.12,.54,-.058),
    p(.22,.93,.045),p(.1,1.27,.03),p(-.15,1.49,-.05)],.035,13,4)
  return {wood,vein}
}

// Distance along each branch drives both the visible tip and its hit area.
export function guardianFan(bark:T.MeshStandardMaterial){
  const group=new T.Group()
  // Extend the fan from the fist, keeping the height and hit radius unchanged.
  group.scale.set(1.25,1,1.25)
  // The branches share one vertex buffer and keep the bark normals at rest.
  // Only the vertical displacement changes as each ring crosses the ground.
  const pieces:T.BufferGeometry[]=[]
  const paths:Array<{curve:T.CatmullRomCurve3,start:number,length:number}>=[]
  const rings:Array<{distance:number,first:number}>=[]
  function branch(points:T.Vector3[],start:number,radius:number){
    const curve=new T.CatmullRomCurve3(points,false,'catmullrom',.07)
    const length=curve.getLength()
    const segments=Math.ceil(length*8)
    pieces.push(root(points,radius,segments,7,curve))
    for(let i=0;i<=segments;i++) rings.push({distance:start+length*i/segments,first:rings.length*8})
    paths.push({curve,start,length})
    return curve
  }
  function offshoot(parent:T.CatmullRomCurve3,start:number,u:number,dx:number,dz:number,height:number,r:number){
    const base=parent.getPointAt(u)
    const at=start+parent.getLength()*u
    const twig=branch([base,p(base.x+dx*.34-dz*.16,.23,base.z+dz*.3+dx*.16),
      p(base.x+dx*.72+dz*.09,.11,base.z+dz*.52-dx*.09),p(base.x+dx,height*.57,base.z+dz*.86),
      p(base.x+dx*.74,height,base.z+dz)],at,r)
    return {twig,at}
  }
  const main=branch([p(0,-.12,0),p(-.58,.24,.69),p(-.37,.15,1.5),p(-1.36,.35,2.36),
    p(-.98,.17,3.5),p(-1.52,.49,4.36),p(-1.32,1.36,4.89)],0,.36)
  for(const side of [-1,1]){
    const u=side<0?.11:.16
    const base=main.getPointAt(u)
    const arm=branch([base,p(side*1.15-.55,.19,1.58),p(side*2.04-.8,.38,1.76),
      p(side*2.91-1,.17,2.99),p(side*4.18-1.25,.46,3.04),p(side*4.65-1.3,1.22,3.62)],u*main.getLength(),.265)
    const fork=side<0?.37:.32
    const inner=branch([arm.getPointAt(fork),p(side*1.93-1,.2,3.1),p(side*2.22-1.2,.41,4.1),
      p(side*2.47-1.3,1.15,4.61)],u*main.getLength()+fork*arm.getLength(),.19)
    const armStart=u*main.getLength()
    const innerStart=armStart+fork*arm.getLength()
    const outer=offshoot(arm,armStart,.28,side*1.85,.36,.76,.155)
    offshoot(outer.twig,outer.at,.53,side*.68,-.45,.47,.075)
    offshoot(arm,armStart,.62,side*1.26,-.32,.94,.13)
    offshoot(arm,armStart,.74,-side*.24,1.08,.62,.095)
    offshoot(inner,innerStart,.41,side*.97,.85,.85,.115)
    offshoot(inner,innerStart,.65,-side*.68,.67,.55,.088)
    offshoot(main,0,side<0?.46:.52,side*1.26,1.18,.78,.16)
    offshoot(main,0,side<0?.7:.65,side*.72,.97,.91,.105)
  }
  const tip=p(0,0,0)
  const speed=14.5, liftTime=.117
  const geometry=mergeGeometries(pieces)
  const pos=geometry.getAttribute('position') as T.BufferAttribute
  const rest=pos.array.slice()
  pos.setUsage(T.DynamicDrawUsage)
  const mesh=new T.Mesh(geometry,bark)
  mesh.frustumCulled=false
  mesh.castShadow=true
  group.add(mesh)
  // Sample the same paths as the rising bark. Reuse one batch across strikes.
  const motes=Array.from({length:22},()=>({origin:p(0,0,0),birth:0}))
  for(const {curve,start,length} of paths){
    const count=Math.ceil(length*2.3)
    for(let i=0;i<count;i++){
      const u=(i+.5)/count
      motes.push({origin:curve.getPointAt(u),birth:(start+length*u)/speed+liftTime*.44})
    }
  }
  const updateDust=guardianDust(group,motes)
  function update(age:number,player:T.Vector3){
    group.visible=age>=0&&age<1.46
    if(!group.visible) return false
    updateDust(age)
    let hit=false
    for(const {distance,first} of rings){
      const lift=T.MathUtils.smootherstep(age-distance/speed,0,liftTime)
      const sink=T.MathUtils.smootherstep(age-.024*distance,.94,1.26)
      const rise=lift*(1-sink)
      const offset=.115*Math.sin(Math.PI*lift)-.34*(1-rise)
      for(let i=first;i<first+8;i++) pos.setY(i,rest[i*3+1]*rise+offset)
    }
    pos.needsUpdate=true
    for(const {curve,start,length} of paths){
      const distance=age*speed-start
      const front=distance-speed*liftTime*.5
      if(front<0||front>length+1.1) continue
      curve.getPointAt(Math.min(front/length,1),tip).multiply(group.scale).applyQuaternion(group.quaternion).add(group.position)
      if(Math.hypot(tip.x-player.x,tip.z-player.z)<.76) hit=true
    }
    return hit
  }
  group.visible=false
  return {group,update}
}

export function guardianDust(group:T.Group,motes:{origin:T.Vector3,birth:number}[],lowCloud=false){
  const tip=p(0,0,0)
  const cloud=new T.IcosahedronGeometry(1,1)
  const smoke=new T.MeshBasicMaterial({color:0xd3ad80,transparent:true,opacity:.18,depthWrite:false})
  const time={value:0}
  smoke.customProgramCacheKey=()=>lowCloud?'plague-cloud':'fist-dust'
  smoke.onBeforeCompile=shader=>{
    shader.uniforms.dustTime=time
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float rim=abs(dot(normalize(vNormalDust),normalize(vViewDust)));
      vec3 q=vDustPosition*4.0;
      float billow=sin(q.x+sin(q.z))*cos(q.y+q.z*.7);
      float wisps=sin(q.x*2.1+q.y)*cos(q.z*2.5-q.y);
      ${lowCloud?`
      vec3 flow=vDustPosition*vec3(3.,6.,4.)-dustTime*vec3(1.1,1.6,.5);
      float curl=sin(flow.x+sin(flow.z+flow.y))*.52+cos(flow.z-flow.y+billow)*.48;
      float density=smoothstep(.02,.92,rim+.49*curl+.24*wisps);
      diffuseColor.a*=density*(.78+.22*billow)*smoothstep(.0,.46,rim);
      `:`
      float density=.79+.17*billow+.09*wisps;
      diffuseColor.a*=density*smoothstep(.08,1.,rim+.12*billow);
      `}
      #include <opaque_fragment>
    `)
    const vars='uniform float dustTime; varying vec3 vNormalDust; varying vec3 vViewDust; varying vec3 vDustPosition;\n'
    shader.fragmentShader=vars+shader.fragmentShader
    shader.vertexShader=vars+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vNormalDust=normalMatrix*normal;
      vViewDust=-mvPosition.xyz;
      vDustPosition=(instanceMatrix*vec4(position,1.)).xyz;
    `)
  }
  const dust=new T.InstancedMesh(cloud,smoke,motes.length)
  const grit=new T.InstancedMesh(new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({color:0xffffff}),motes.length)
  for(const batch of [dust,grit]){
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
    batch.frustumCulled=false
    group.add(batch)
  }
  const puff=new T.Matrix4(), tint=new T.Color()
  function updateDust(age:number){
    time.value=age
    dust.count=grit.count=0
    for(let i=0;i<motes.length;i++){
      const {origin,birth}=motes[i]
      const angle=i*2.4, variation=.5+.5*Math.sin(i*17)
      const elapsed=age-birth
      const t=elapsed/(.64+.23*variation)
      if(t<0||t>=1) continue
      const drift=(birth===0?1.14:.69)*(1-(1-t)**3)
      const size=(.65+.47*variation)*(birth===0?1.5:1)*Math.sin(Math.PI*Math.pow(t,.83))
      if(lowCloud){
        puff.makeRotationY(.48*Math.sin(angle)+.24*t)
          .scale(tip.set(size*(.94+.21*t),size*(.29+.12*variation),size*.59))
      }else puff.makeScale(size*.69,size*.46,size*.56)
      puff.setPosition(origin.x+Math.cos(angle)*drift+.21*t,.06+(.52+.48*variation)*t*(2-t),
        origin.z+Math.sin(angle)*drift)
      if(lowCloud) puff.elements[13]*=.73
      dust.setMatrixAt(dust.count++,puff)
      const y=elapsed*(3.1+2.1*variation-13*elapsed)
      if(y<=0||i%3===1) continue
      const r=.028+.028*variation, travel=(1.3+variation)*elapsed
      puff.makeRotationZ(angle+elapsed*13).scale(tip.set(r,r*1.45,r))
      puff.setPosition(origin.x+Math.cos(angle)*travel,y,origin.z+Math.sin(angle)*travel)
      grit.setColorAt(grit.count,tint.setHex(i%3===0?0xc09160:0x50321e))
      grit.setMatrixAt(grit.count++,puff)
    }
    if(dust.count) dust.instanceMatrix.needsUpdate=true
    if(grit.count) grit.instanceColor!.needsUpdate=grit.instanceMatrix.needsUpdate=true
  }
  return updateDust
}
