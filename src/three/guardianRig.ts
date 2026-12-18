import { leafCluster, leafMaterial, fallingLeaves } from './guardianFoliage'
import * as T from 'three'

export function guardianRig(scene:T.Object3D){
  const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
  function group(parent:T.Object3D,p=v()){
    const g=new T.Group()
    parent.add(g)
    g.position.copy(p)
    return g
  }
  const bark=0x473937, ash=0x98806a
  function mesh(parent:T.Object3D,geo:T.BufferGeometry,color:number,p=v()){
    const mat=new T.MeshStandardMaterial({color,flatShading:true})
    const m=new T.Mesh(geo,mat)
    m.castShadow=true
    m.receiveShadow=true
    m.position.copy(p)
    parent.add(m)
    return m
  }
  const rock=new T.DodecahedronGeometry(1)
  function lump(parent:T.Object3D,p:T.Vector3,r:number,c=bark){
    const m=mesh(parent,rock,c,p)
    m.scale.setScalar(r)
    return m
  }
  // Tapered wood following a curved centerline.
  function wood(parent:T.Object3D,points:T.Vector3[],a:number,b:number,c=bark){
    const geo=new T.TubeGeometry(new T.CatmullRomCurve3(points),12,a,7,false)
    const pos=geo.attributes.position
    for(let i=0;i<=12;i++){
      const center=geo.parameters.path.getPointAt(i/12)
      for(let j=i*8;j<i*8+8;j++){
        const p=v().fromBufferAttribute(pos,j).sub(center).multiplyScalar(1+(b/a-1)*i/12).add(center)
        pos.setXYZ(j,p.x,p.y,p.z)
      }
    }
    return mesh(parent,geo,c)
  }
  const guardian=group(scene)
  const rootBark=new T.MeshStandardMaterial({vertexColors:true,roughness:1})
  const eyes:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]=[]
  const feet:T.Group[]=[]
  const body=group(guardian,v(0,1.49)), head=group(body,v(0,1.32)), crown=group(head,v(0,.17))
  const links:{shin:T.Group,thigh:T.Group}[]=[]
  const legs: Array<()=>void>=[]
  for(const s of [-1,1]){
    const foot=v(s*.95,.12,-s*.33)
    // Equal-length links meet on the outward-facing side of the ankle–hip axis.
    const ankle=foot.clone().setY(.29), length=.88
    const sole=group(guardian)
    feet.push(sole)
    const rest=ankle.clone()
    const shin=group(guardian,ankle), thigh=group(guardian)
    links.push({shin,thigh})
    for(const link of [shin,thigh]){
      wood(link,[v(),v(.06*s,.45),v(0,length)],.18,link===shin?.16:.27)
      wood(link,[v(0,0,.15),v(.12*s,.45,.14),v(0,length,.14)],.035,.064,ash)
    }
    lump(thigh,v(),.21)
    const axis=v(), pole=v(), vertical=v(0,1)
    legs.push(()=>{
      ankle.copy(rest).applyQuaternion(sole.quaternion).add(sole.position)
      shin.position.copy(ankle)
      const hip=body.position.clone().add(v(.22*s,0,0))
      axis.subVectors(hip,ankle)
      const half=axis.length()/2
      axis.normalize()
      pole.set(.53*s,0,1)
      pole.addScaledVector(axis,-pole.dot(axis)).normalize()
      const knee=thigh.position.copy(ankle).lerp(hip,.5)
        .addScaledVector(pole,Math.sqrt(Math.max(0,length*length-half*half)))
      shin.quaternion.setFromUnitVectors(vertical,axis.subVectors(knee,ankle).normalize())
      thigh.quaternion.setFromUnitVectors(vertical,axis.subVectors(hip,knee).normalize())
    })
    for(let i=-2;i<=2;i++){
      const d=v(Math.sin(i),0,Math.cos(i))
      wood(sole,[foot.clone().setY(.42),foot.clone().addScaledVector(d,.34),foot.clone().addScaledVector(d,.85).setY(.012)],.13,.008)
    }
    wood(body,[v(0,-.14),v(-s*.14,.45),v(s*.32,1.13),v(s*.83,1.31)],.31,.24)
    wood(body,[v(0,0,.21),v(-s*.19,.52,.31),v(s*.39,1.1,.35),v(s*.68,1.4,.13)],.045,.095,ash)
    const eye=lump(head,v(s*.189,.05,.565),.111,0xff1700)
    eyes.push(eye)
    eye.scale.set(.123,.046,.055)
    eye.rotation.z=s*.38
    eye.material.emissive.setHex(0xff1800)
    eye.material.emissiveIntensity=3
    wood(head,[v(0,.06,.61),v(s*.37,.29,.44),v(s*.69,.63,.04)],.093,.14)
  }
  lump(head,v(0,.09,.16),.47,0x231c1a)
  const glow=new T.PointLight(0xff1700,1,1.1)
  glow.position.set(0,.04,.76)
  head.add(glow)
  for(let i=0;i<6;i++) lump(body,v(.32+.067*Math.cos(i*1.047),.9+.067*Math.sin(i*1.047),.44),.048,0xffeed5)
  const forks:T.Group[]=[]
  const leaves:T.Mesh[]=[]
  const anchors:Array<()=>void>=[]
  const pallor={value:0}
  const canopy=leafMaterial()
  const swayBranches: Array<(age:number,strength?:number)=>void>=[]
  const flexBranches: Array<(dt:number,drive:T.Vector3,reset:boolean)=>void>=[]
  const previous=new T.Quaternion(), current=new T.Quaternion(), delta=new T.Quaternion()
  const drive=v()
  let initialized=false, softness=0
  // Sample after posing, in character space so rotating the viewer adds no impulse.
  // A point above the neck follows the unbent trunk on a damped spring.
  // Keep its velocity when the trunk stops or reverses during the wind-up.
  const anchor=v(), offset=v()
  let follower=0, momentum=0, previousAnchor=0, pitchWeight=0
  function updateBranches(dt:number,lean=0,reset=false,flex=1.35,roll=0,deathAge=0){
    current.copy(body.quaternion).multiply(head.quaternion).multiply(crown.quaternion)
    anchor.copy(head.position).applyQuaternion(body.quaternion).add(body.position)
    const target=anchor.z+offset.set(0,1.5,0).applyQuaternion(current).z
    if(!initialized||reset||!pitchWeight){
      follower=previousAnchor=target
      momentum=0
    }
    const count=Math.ceil(dt*120)
    for(let i=1;i<=count;i++){
      const h=dt/count
      const goal=T.MathUtils.lerp(previousAnchor,target,i/count)
      const baseSpeed=(target-previousAnchor)/dt
      momentum+=((goal-follower)*44+5.6*(.86*baseSpeed-momentum))*h
      follower+=momentum*h
    }
    previousAnchor=target
    const trailing=pitchWeight*.46*Math.tanh((follower-target)/.52)
    crown.rotation.x+=trailing
    if(!initialized||reset) previous.copy(current)
    initialized=true
    delta.copy(previous).invert().multiply(current)
    previous.copy(current)
    const scale=dt>0 ? -.095*Math.sign(delta.w)/dt : 0
    drive.set(delta.x,delta.y*.55,delta.z).multiplyScalar(scale).clampLength(0,.36)
    drive.multiplyScalar(flex)
    drive.x=drive.x*(1-pitchWeight)+trailing*.55
    drive.z+=lean+roll-.36*trailing
    softness=T.MathUtils.smoothstep(flex,1,1.35)
    for(const bend of flexBranches) bend(dt,drive,reset)
    for(const attach of anchors) attach()
    shed(dt,reset,deathAge)
  }
  function ripple(age:number,frequency:number){
    return age>0 && age<1.4 ? Math.sin(age*frequency)*Math.exp(-5*age) : 0
  }
  for(let i=-3;i<=3;i++){
    const x=i*.68,y=1.72-Math.abs(i)*.21,z=Math.sin(i*4)*.51
    const branch=group(crown)
    const fork=v(x*.69,y*.92,z)
    const delay=.009*Math.abs(i)
    swayBranches.push((age,strength=1)=>{
      const wave=strength*ripple(age-delay,30-2*Math.abs(i)+i)
      branch.rotation.set(.08*wave,0,.017*i*wave)
    })
    const base=v(x*.24,.53,z*.5)
    const limb=wood(branch,[v(),base,fork,v(x,y,z)],.195,.025)
    const pos=limb.geometry.attributes.position
    const rest=pos.clone()
    const tips=group(branch,fork)
    forks.push(tips)
    const outer=Math.abs(i)/3
    // Flex the wood progressively past the first knot. The twigs follow
    // the same deformation at the fork and have their own softer response.
    const weights=Array.from({length:13},(_,k)=>T.MathUtils.smoothstep(k/12,.14,.94))
    const point=v(), rotation=new T.Quaternion(), axis=v()
    const restingRate=9.6-2.5*outer
    const angle=v(),speed=v(),tip=v(),tipSpeed=v(),force=v()
    const foliage: Array<()=>void>=[]
    const inner=v(),rim=v(),innerSpeed=v(),rimSpeed=v()
    const leafRate=18+i*.9
    flexBranches.push((dt,drive,reset)=>{
      if(reset){
        for(const state of [angle,speed,tip,tipSpeed,inner,rim,innerSpeed,rimSpeed]) state.setScalar(0)
      }
      // More compliance along the exposed limbs, with a slower return at the tips.
      const give=softness*(.4+.6*outer)
      const rate=restingRate*(1-.12*give)
      const tipRate=9-1.6*give
      const steps=Math.ceil(dt*120)
      for(let n=0;n<steps;n++){
        const h=dt/steps
        force.copy(drive).multiplyScalar((.34+.56*outer)*(1+.42*give)).sub(angle)
        // The inner leaves respond to braking first; the rim follows on a softer spring.
        if(foliage.length){
          innerSpeed.addScaledVector(force,-rate*rate*h).addScaledVector(speed,.94*rate*h)
            .addScaledVector(inner,-leafRate*leafRate*h).multiplyScalar(Math.exp(-14*h))
          inner.addScaledVector(innerSpeed,h)
          rimSpeed.addScaledVector(inner,165*h).addScaledVector(rim,-165*h).multiplyScalar(Math.exp(-10*h))
          rim.addScaledVector(rimSpeed,h)
        }
        speed.addScaledVector(force,rate*rate*h).multiplyScalar(Math.exp(-.94*rate*h))
        angle.addScaledVector(speed,h)
        tipSpeed.addScaledVector(force.subVectors(angle,tip),tipRate*tipRate*h).multiplyScalar(Math.exp(-tipRate*h))
        tip.addScaledVector(tipSpeed,h)
      }
      for(const deform of foliage) deform()
      const magnitude=angle.length()
      axis.copy(angle).normalize()
      if(limb.visible) for(let k=0;k<=12;k++){
        rotation.setFromAxisAngle(axis,weights[k]*magnitude)
        for(let j=k*8;j<k*8+8;j++){
          point.fromBufferAttribute(rest,j).sub(base).applyQuaternion(rotation).add(base)
          pos.setXYZ(j,point.x,point.y,point.z)
        }
      }
      if(limb.visible) pos.needsUpdate=true
      tips.position.copy(fork).sub(base).applyAxisAngle(axis,magnitude*weights[8]).add(base)
      tips.quaternion.setFromAxisAngle(axis,magnitude)
      tips.quaternion.multiply(rotation.setFromAxisAngle(axis.copy(tip).normalize(),.8*tip.length()))
    })
    for(let j=-1;j<=1;j++){
      const twig=group(tips)
      const level=T.MathUtils.smoothstep(-i,1,3)
      const p=v(x+j*.42,y+.28-j*(.14-.12*level),z+j*(.27-.22*level)).sub(fork)
      swayBranches.push((age,strength=1)=>{
        const wave=strength*ripple(age-delay-.034-.01*j,39+3*j+i)
        twig.rotation.set((i<=0 ? .055 : .215)*wave,0,(i<=0 ? .03 : .115)*j*wave)
      })
      wood(twig,[v(),p.clone().add(v(-.16,-.18)),p],.057,.003)
      if(i<=0){
        // Dense inner clusters give way to smaller, windswept outer tips.
        const phase=(i+3)*2.4+j*1.77
        const size=1.08-.15*outer+.17*Math.sin(phase)
        const geo=leafCluster(173+leaves.length*419,outer,Math.round(44*size))
        const leaf=new T.Mesh(geo,canopy)
        leaf.position.copy(p)
        leaf.castShadow=leaf.receiveShadow=true
        twig.add(leaf)
        leaves.push(leaf)
        leaf.scale.set(.55*size*(1+.19*outer),.24*size*(1+.24*Math.cos(phase)),.49*size)
        leaf.scale.y*=1-.16*level
        leaf.rotation.set(.2*Math.sin(phase)*(1-.6*level),.46*Math.cos(phase),
          (.21+i*.16+.21*Math.sin(phase))*(1-.84*level))
        const uv=geo.getAttribute('uv')
        const vertices=geo.getAttribute('position') as T.BufferAttribute
        vertices.setUsage(T.DynamicDrawUsage)
        const original=vertices.clone()
        const weights=Array.from({length:vertices.count},(_,k)=>{
          const x=original.getX(k), z=original.getZ(k)
          const radius=Math.hypot(x,z)
          const edge=T.MathUtils.smoothstep(radius,.18,1)
          const lag=T.MathUtils.smoothstep(radius+.12*j*x+.08*z,.42,1.08)
          // A blade bends more at its free end than at its stem.
          const blade=(uv.getX(k)+1)*.5
          const leafPhase=phase+Math.floor(k/7)*2.4
          const flex=.78+.22*Math.sin(leafPhase)
          const freeTip=blade*blade*T.MathUtils.smoothstep(radius,.55,1)
          const delay=.038+.032*Math.cos(leafPhase)
          return {x,z,edge,lag,blade,flex,freeTip,delay}
        })
        foliage.push(()=>{
          for(let k=0;k<vertices.count;k++){
            const {x,z,edge,lag,blade,flex,freeTip,delay}=weights[k]
            const pitch=T.MathUtils.lerp(inner.x,rim.x,lag)
            const roll=T.MathUtils.lerp(inner.z,rim.z,lag)
            const ripple=(rim.z-inner.z)*x-(rim.x-inner.x)*z
            const curl=edge*Math.tanh(7*(roll*x-pitch*z)+blade*flex*4*ripple)
            // Approximate a short delay from the rim velocity, leaving the stem fixed.
            const flutter=freeTip*Math.tanh(8*((rim.z-delay*rimSpeed.z)*x-(rim.x-delay*rimSpeed.x)*z))
            const lift=(.46+.23*blade*flex)*curl+.23*flutter
            vertices.setXYZ(k,x-.075*curl*x-.03*flutter*z,original.getY(k)+lift,z-.075*curl*z+.03*flutter*x)
          }
          vertices.needsUpdate=true
        })
      }
    }
  }
  const shed=fallingLeaves(scene,guardian,leaves)
  function arm(s:number){
    const upper=group(body,v(.81*s,1.3)), lower=group(upper,v(0,-1.17)), hand=group(lower,v(0,-1.12))
    for(const part of [upper,lower]){
      lump(part,v(),.235)
      wood(part,[v(),v(s*.09,-.58,.02),v(0,-1.17)],.207,part===lower&&s>0?.32:.137)
      wood(part,[v(0,0,.14),v(s*.14,-.52,.18),v(.04,-1.12,.08)],.076,.025,ash)
    }
    lump(hand,v(),s>0?.47:.21)
    for(let i=-1;i<=2;i++){
      const x=(i-.5)*.166
      if(s>0) lump(hand,v(x,-.18,.25),.16).scale.y=.27
      else wood(hand,[v(x*.5,0),v(x*1.45,-.35,.06),v(x*1.25,-.59,.25)],.076,.01)
    }
    return {upper,lower}
  }
  const hammer=arm(1), claw=arm(-1)
  const ease=(x:number)=>T.MathUtils.smootherstep(x,0,1)
  function pose(t:number){
    const impact=1.82
    const lift=ease((t-.48)/.96), recover=ease((t-2.28)/1.08)
    const drive=ease((t-1.45)/.37)
    // The hips lead. Accelerate the fist until contact, then let it kick back.
    const swing=T.MathUtils.clamp((t-1.53)/.29,0,1)
    const hit=swing*swing
    const age=t-impact
    const bounce=ease(age/.115)-ease((age-.115)/.18)
    // Knees take the first load; the chest carries on past the hip stop.
    const compression=(peak:number)=>{
      const x=Math.max(0,age/peak)
      return x*Math.exp(1-x)*(1-recover)
    }
    const knees=compression(.155), chest=compression(.255)
    const up=lift-drive, down=drive-recover
    const breath=Math.sin(t*Math.PI/1.8)
    const squat=ease((t-.22)/.4)-ease((t-.62)/.6)
    const plant=ease((t-1.31)/.46)-drive
    const gather=ease((t-.32)/.86)-lift
    const release=recover-ease((t-2.43)/1.02)
    body.position.set(.12*up-.09*down-.14*plant+.12*gather,
      1.49-.14*squat+.08*up-.24*down-.21*knees-.18*plant,.14*down+.12*plant+.065*knees)
    for(const bend of legs) bend()
    body.rotation.set(.12+.04*breath*(1-down)-.38*(ease((t-.48)/.81)-drive)+.86*down+.092*chest,-.38*up+.16*down,-.12*up-.08*down-.044*chest)
    body.rotation.y+=.22*plant-.24*gather
    // The head trails the shoulder, then pitches past the planted fist.
    const whip=ease((age+.02)/.15)-ease((age-.13)/.32)
    const recoil=ease((age-.14)/.22)-ease((age-.36)/.36)
    const lag=drive-hit
    head.rotation.set(-.08*up-.24*lag+.19*whip-.12*recoil,.24*up-.1*down,.09*up-.13*whip)
    crown.rotation.set(.05*breath-.28*lag+.18*whip-.14*recoil+.48*release,
      -.14*lag,.12*up+.16*lag-.12*whip+.09*recoil)
    pitchWeight=ease(t/.45)-ease((t-3.12)/.48)
    for(const sway of swayBranches) sway(age)
    hammer.upper.rotation.set(-.17-2.38*(lift-hit)-1.504*(hit-recover)-.08*bounce,0,.39+.27*up-.29*down)
    hammer.lower.rotation.set(-.52-.5*(lift-hit)+.39*(hit-recover)-.05*bounce,0,0)
    hammer.lower.rotation.x+=.65*gather-.34*lag-.09*bounce-.78*release
    hammer.upper.rotation.z+=.46*gather+.38*release
    hammer.upper.rotation.x-=.142*knees+.151*chest
    hammer.lower.rotation.x+=.06*knees
    const brace=ease((t-1.5)/.38)-ease((t-2.35)/.94)
    claw.upper.rotation.set(.26+.82*up+.12*brace,0,-.47-.52*up-.53*brace-.18*knees)
    claw.lower.rotation.set(-.69+.08*breath-.57*up-1.07*brace-.16*bounce-.23*chest,0,0)
    glow.intensity=1+up*2
  }
  return {scene,guardian,feet,body,head,crown,hammer,claw,legs,pose,glow,swayBranches,updateBranches,links,forks,leaves,anchors,eyes,rootBark,pallor}
}
