import { guardianDeath, deathTime } from './guardianDeath'
import { flashes } from './figure'
import { cursedLeaves, gustsPerVolley, leafDangerEnd } from './guardianFoliage'
import { guardianDust, guardianFan, guardianRoot } from './guardianRoots'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

import { dressGuardian, paleBark } from './guardianSkin'
import { guardianRig } from './guardianRig'
type Rig=ReturnType<typeof guardianRig>
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const ease=(t:number)=>T.MathUtils.smootherstep(t,0,1)
const yaw=(p:T.Vector3)=>Math.atan2(p.x,p.z)
const axis=v(0,1)
const attacks=['Puño de la tierra','Raíces de la plaga','Hojas malditas']
const strideTime=1.14
const frequency=2*Math.PI/strideTime
const leafReleases=[.83,1.55,2.27]
const lastRelease=leafReleases[leafReleases.length-1]
const duration=[3.6,4.1,lastRelease+1.55]

export function duel(rig:Rig){
  const {scene,guardian,pose}=rig
  const header=document.querySelector('header')!, footer=document.querySelector('footer')!
  header.innerHTML='<small>GUARDIÁN DEL ARRAYÁN</small><br><meter min="0" max="56" value="56" style="width: min(420px,75vw)"></meter><div></div>'
  const bar=header.querySelector('meter')!, label=header.querySelector('div')!
  footer.innerHTML='<div style="color:#ff947c;font-size:22px"></div><button>Empezar</button> WASD / flechas · Espacio para esquivar · J para disparar · R para reiniciar'
  const hearts=footer.querySelector('div')!, start=footer.querySelector('button')!
  const player=new T.Group()
  scene.add(player)
  player.position.z=4
  guardian.position.z=-3
  let playing=false,ready=false,hp=8,life=56,inv=0,bind=0,dash=0,cd=0,fire=0
  let animate=(_name:string,_dt:number)=>{}
  start.disabled=true
  start.textContent='Cargando a Inti…'
  new GLTFLoader().load('/assets/machi/3d/inti_animado.glb',g=>{
    const height=new T.Box3().setFromObject(g.scene).getSize(v()).y
    g.scene.scale.multiplyScalar(1.6/height)
    g.scene.traverse(o=>o.castShadow=true)
    player.add(g.scene)
    const mixer=new T.AnimationMixer(g.scene)
    let prev:T.AnimationAction|undefined
    animate=(name,dt)=>{
      const action=mixer.clipAction(T.AnimationClip.findByName(g.animations,name)!)
      if(action!==prev){
        prev?.fadeOut(.12)
        action.reset().fadeIn(.12).play()
        prev=action
      }
      mixer.update(dt)
    }
    ready=true
    start.disabled=false
    start.textContent='Empezar'
  },undefined,()=>{start.textContent='Error al cargar a Inti'})
  const keys=new Set<string>()
  start.onclick=()=>{
    if(!hp||!life) return location.reload()
    playing=!playing
    start.textContent=playing?'Pausa':'Seguir'
    start.blur()
  }
  onkeydown=e=>{
    if(e.code==='KeyR') location.reload()
    if(e.code==='Space'||e.code.startsWith('Arrow')) e.preventDefault()
    if(!e.repeat&&e.code==='Escape'&&ready) start.click()
    keys.add(e.code)
  }
  onkeyup=e=>keys.delete(e.code)
  onblur=()=>{keys.clear();if(playing) start.click()}
  const ground=new T.Mesh(new T.CylinderGeometry(9,9.4,.6,64),new T.MeshStandardMaterial({color:0x58483a}))
  ground.position.y=-.31
  ground.receiveShadow=true
  scene.add(ground)
  const moves=guardianMoves(rig,player,hurt,false)
  player.add(moves.ring(.53,0x90ffea))
  const {effect,shard,teal,exposed}=moves
  function hurt(n:number,root=false){
    if(inv>0||dash>0||!life) return
    hp=Math.max(0,hp-n)
    inv=.85
    if(root) bind=.38
  }
  const dashDir=v()
  function move(dt:number){
    inv-=dt;dash-=dt;bind-=dt;cd-=dt;fire-=dt
    const key=(a:string,b:string)=>Number(keys.has(a)||keys.has(b))
    const dir=v(key('KeyD','ArrowRight')-key('KeyA','ArrowLeft'),0,key('KeyS','ArrowDown')-key('KeyW','ArrowUp')).normalize()
    const aim=guardian.position.clone().sub(player.position).normalize()
    if(keys.delete('Space')&&cd<=0&&bind<=0){
      dashDir.copy(dir.lengthSq()?dir:aim.clone().negate())
      dash=.19;cd=1.12
    }
    if(keys.has('KeyJ')&&fire<=0&&bind<=0&&dash<=0){
      fire=.43
      const bolt=new T.Mesh(shard,teal)
      bolt.position.copy(player.position).y=.92
      bolt.rotation.y=yaw(aim)
      bolt.scale.set(.12,.12,.42)
      effect(bolt,(age,delta)=>{
        bolt.position.addScaledVector(aim,delta*17)
        if(bolt.position.distanceTo(guardian.position)<1.55){
          life=Math.max(0,life-(exposed()?3:1))
          return false
        }
        return age<1.2
      })
    }
    if(bind<=0) player.position.addScaledVector(dash>0?dashDir:dir,dt*(dash>0?14:4.5))
    const gap=player.position.clone().sub(guardian.position)
    if(gap.length()<1.65) player.position.copy(guardian.position).addScaledVector(gap.normalize(),1.65)
    player.position.clampLength(0,8.5)
    const running=dir.lengthSq()>0&&bind<=0
    player.rotation.y=yaw(running?dir:aim)
    animate(running?'run_forward':fire>.1?'1h_magic_attack_01':'idle',dt)
    player.visible=inv<=0||Math.floor(inv*14)%2===0
  }
  pose(0)
  player.rotation.y=Math.PI
  return (dt:number)=>{
    if(playing){
      move(dt)
      moves.tick(dt)
      if(!hp||!life){
        playing=false
        player.visible=true
        start.textContent='Reiniciar'
      }
    }
    label.textContent=!life?'Guardián vencido':!hp?'Inti cayó':bind>0?'Atrapada':exposed()?'¡Vulnerable!':attacks[moves.attack]??''
    hearts.textContent='♥'.repeat(hp)+'♡'.repeat(8-hp)
    bar.value=life
  }
}

// One ground-level annulus per shake. Sweep the signed distance to its
// centreline so a long frame cannot carry the wave all the way past Inti.
const leafSpeed=10.3, leafHalfWidth=.9
export function leafWave(origin:T.Vector3,player:T.Vector3){
  const distance=()=>Math.hypot(player.x-origin.x,player.z-origin.z)
  let lastRadius=0, previous=distance(), struck=false
  return (elapsed:number)=>{
    const radius=(elapsed-.07)*leafSpeed
    if(struck||lastRadius>=leafDangerEnd||radius<=lastRadius) return false
    const gap=distance()-radius
    // Only the portion of this frame between landing and dissolution is live.
    if(radius>=2){
      const slope=(gap-previous)/(radius-lastRadius)
      const from=previous+slope*Math.max(0,2-lastRadius)
      const to=gap-slope*Math.max(0,radius-leafDangerEnd)
      struck=Math.min(from,to)<=leafHalfWidth&&Math.max(from,to)>=-leafHalfWidth
    }
    previous=gap
    lastRadius=radius
    return struck
  }
}

function guardianMoves(rig:Rig,player:T.Group,hurt:(n:number,root?:boolean)=>void,preview:boolean,jolt?:(pixels:number)=>void){
  const {scene,guardian,feet,body,head,crown,hammer,claw,legs,pose,glow,swayBranches}=rig
  function ring(radius:number,color:number){
    const m=new T.Mesh(new T.RingGeometry(radius*.91,radius,48),new T.MeshStandardMaterial({color,emissive:color,side:T.DoubleSide}))
    m.rotation.x=-Math.PI/2
    m.position.y=.025
    return m
  }

  const particles=new T.Group()
  scene.add(particles)
  const effects:((dt:number)=>boolean)[]=[]
  function effect(obj:T.Object3D,run:(age:number,dt:number)=>boolean){
    particles.add(obj)
    let age=0
    effects.push(dt=>{
      age+=dt
      if(run(age,dt)) return true
      particles.remove(obj)
      return false
    })
  }
  const shard=new T.OctahedronGeometry(1)
  const teal=new T.MeshBasicMaterial({color:0x88fff1})
  const {batch:blades,gust}=cursedLeaves()
  scene.add(blades)
  const {wood,vein}=guardianRoot()
  const bark=rig.rootBark
  const ember=new T.MeshStandardMaterial({color:0x873c31,emissive:0x8b271b,emissiveIntensity:.55})
  const warning=ring(1.03,0xff5b39)
  const fan=guardianFan(rig.rootBark)
  scene.add(fan.group)
  const capacity=3
  const marks=new T.InstancedMesh(warning.geometry,warning.material,capacity)
  const spikes=new T.InstancedMesh(wood,bark,capacity*5)
  const tips=new T.InstancedMesh(vein,ember,capacity*5)
  const batches=[marks,spikes,tips]
  const offscreen=new T.Matrix4().makeTranslation(0,-10000,0)
  let warming=true
  for(const batch of batches){
    batch.setMatrixAt(0,offscreen)
    batch.count=1
    batch.frustumCulled=false
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(batch)
  }
  warning.updateMatrix()
  const matrix=new T.Matrix4(),scale=v()
  const eruptions=Array.from({length:capacity},()=>{
    const roots=Array.from({length:5},(_,i)=>({offset:v(),turn:new T.Quaternion(),height:1,width:1,lag:i*.012}))
    const cloud=new T.Group()
    cloud.visible=false
    scene.add(cloud)
    // Follow each root's offset and wait until its tip breaks the surface.
    const motes=roots.flatMap(root=>Array.from({length:4},(_,j)=>({
      origin:root.offset,birth:root.lag+.065+j*.012
    })))
    return {point:v(),age:0,roots,cloud,updateDust:guardianDust(cloud,motes,true)}
  })
  let active=0
  function erupt(point:T.Vector3,delay:number){
    const slot=eruptions[active++]
    slot.point.copy(point)
    slot.cloud.position.copy(point)
    slot.age=-delay

    const orientation=Math.random()*Math.PI*2
    slot.roots.forEach((root,i)=>{
      const a=orientation+i*2*Math.PI/5+.34*(Math.random()-.5)
      root.offset.set(Math.cos(a),0,Math.sin(a)).multiplyScalar(.38+.19*Math.random())
      root.turn.setFromAxisAngle(axis,-a+.4*(Math.random()-.5))
      root.height=i===0?1.12:.55+.47*Math.random()
      root.width=.78+.29*Math.random()
    })
  }
  function updateEruptions(dt:number){
    if(warming){
      warming=false
      return
    }
    if(!active){
      for(const batch of batches) batch.count=0
      return
    }
    for(const batch of batches) batch.count=0
    for(let i=active-1;i>=0;i--){
      const slot=eruptions[i]
      const {point}=slot
      const age=slot.age+=dt
      slot.cloud.visible=age>=0&&age<1.05
      if(slot.cloud.visible) slot.updateDust(age)
      if(age>=1.05){
        eruptions[i]=eruptions[--active]
        eruptions[active]=slot
        continue
      }
      if(age>=.53) continue
      if(age<0){
        marks.setMatrixAt(marks.count++,matrix.copy(warning.matrix).setPosition(point))
        continue
      }
      if(age<.22&&player.position.distanceTo(point)<1.03) hurt(1,true)
      for(const root of slot.roots){
        const growth=ease((age-root.lag)/.135)-ease((age-.25-root.lag)/.22)
        if(growth<=0) continue
        // Emerge from below the surface and sink back along the same path.
        const width=root.width*(.64+.36*growth)
        scale.set(width,root.height*(.65+.35*growth),width)
        matrix.compose(root.offset,root.turn,scale)
        matrix.elements[13]-=1.25*root.height*(1-growth)
        matrix.elements[12]+=point.x
        matrix.elements[14]+=point.z
        spikes.setMatrixAt(spikes.count++,matrix)
        tips.setMatrixAt(tips.count++,matrix)
      }
    }
    for(const batch of batches) if(batch.count) batch.instanceMatrix.needsUpdate=true
  }
  const sector=new T.Matrix4()
  let volley:number|null=null
  function leaves(offset:number){
    // Sample the swaying crowns after the rig settles, in arena coordinates.
    scene.updateWorldMatrix(true,false)
    guardian.updateWorldMatrix(false,true)
    const inverse=scene.matrixWorld.clone().invert()
    const tips=rig.leaves.map(mesh=>v().setFromMatrixPosition(mesh.matrixWorld).applyMatrix4(inverse))
    const origin=guardian.position.clone()
    const side=v(1,0,0).applyQuaternion(guardian.quaternion)
    tips.sort((a,b)=>a.dot(side)-b.dot(side))
    const spacing=2*Math.PI/gustsPerVolley
    const wind=Math.random()*Math.PI*2
    const angles=Array.from({length:gustsPerVolley},(_,i)=>{
      const angle=(i+offset)*spacing
      return angle+spacing*(.46*Math.sin(angle*3+wind)+.52*(Math.random()-.5))
    })
    const order=Array.from({length:gustsPerVolley},(_,i)=>i).sort((a,b)=>
      Math.sin(angles[a]-guardian.rotation.y)-Math.sin(angles[b]-guardian.rotation.y))
    const wave=leafWave(origin,player.position)
    const gusts=angles.map((a,i)=>({
      a,start:tips[Math.floor(order.indexOf(i)*tips.length/gustsPerVolley)],
      speed:leafSpeed+.36*Math.sin(a*3+wind)+.5*(Math.random()-.5),
      delay:.14*Math.random(),dir:v(Math.sin(a),0,Math.cos(a))
    }))
    const point=v()
    let elapsed=0
    effects.push(dt=>{
      elapsed+=dt
      if(!preview&&wave(elapsed)) hurt(1)
      let alive=false
      for(const {a,start,speed,delay,dir} of gusts){
        const age=elapsed-delay, distance=age*speed
        if(distance>=15) continue
        alive=true
        if(age<0) continue
        point.copy(start).lerp(origin,ease(distance/4)).addScaledVector(dir,distance)
        sector.makeRotationY(a).setPosition(point.x,0,point.z)
        gust.setXYZW(blades.count,age,distance,start.y,0)
        blades.setMatrixAt(blades.count++,sector)
      }
      return alive
    })
  }
  let attack=-1,previous=-1,t=0,steps=0
  let lastTwo=-1
  const exposed=()=>attack>=0&&t>=duration[attack]-1
  const origin=v(),travel=v()
  let facing=0,turn=0
  // Interpolate each sole in world space; the planted foot cancels the trunk's travel.
  function stride(){
    const gap=player.position.clone().sub(guardian.position)
    origin.copy(guardian.position)
    facing=guardian.rotation.y
    const angle=yaw(gap)-facing
    turn=T.MathUtils.clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),-.85,.85)
    const distance=Math.min(1.24,Math.max(0,gap.length()-2.5))
    travel.set(0,0,distance).applyAxisAngle(axis,facing+turn).add(origin).clampLength(0,5.8).sub(origin)
  }
  // Relative bend of the crown under horizontal acceleration at the neck.
  // Local +Z roll moves the tip left; +X pitch moves it forward.
  const bend=v(), velocity=v()
  const hipShift=.174, shoulderRoll=.09
  function inertia(dt:number,walking:boolean){
    const stiffness=6.6**2, drag=2*.68*6.6, height=1.45
    const count=Math.ceil(dt*120)
    for(let i=0;i<count;i++){
      const h=dt/count
      const phase=frequency*(t-dt+(i+.5)*h)
      // The hips sway once per stride. Forward acceleration peaks twice.
      const ax=walking ? (hipShift+1.32*shoulderRoll)*frequency**2*Math.sin(phase) : 0
      const az=walking ? (travel.length()/(4*Math.PI)-1.32*.055)*(2*frequency)**2*Math.sin(2*phase) : 0
      velocity.z+=(ax/height-stiffness*bend.z-drag*velocity.z)*h
      velocity.x+=(-az/height-stiffness*bend.x-drag*velocity.x)*h
      bend.addScaledVector(velocity,h)
    }
    crown.rotation.z+=bend.z
    crown.rotation.x+=bend.x
  }
  function walk(dt:number){
    if(!t) stride()
    if(travel.lengthSq()<.01&&Math.abs(turn)<.05) steps=2
    const before=t
    t+=dt
    if((before<strideTime/2&&t>=strideTime/2)||t>=strideTime) jolt?.(3.3)
    const phase=Math.min(1,t/strideTime)
    const progress=phase-Math.sin(phase*4*Math.PI)/(4*Math.PI)
    guardian.position.copy(origin).addScaledVector(travel,progress)
    guardian.rotation.y=facing+turn*progress
    pose(0)
    const cycle=phase*2*Math.PI
    const swing=Math.sin(cycle), landing=Math.sin(cycle*2)
    body.position.x=-hipShift*swing
    body.position.y+=.075*swing*swing-.045*landing
    body.rotation.set(.12+.055*landing,.20*swing,shoulderRoll*swing)
    hammer.upper.rotation.x+=.26*swing
    claw.upper.rotation.x-=.32*swing
    claw.lower.rotation.x-=.14*swing*swing
    head.rotation.set(-.036*landing,-.135*swing,-.042*swing)
    // Leave the lateral movement to the bend. Both footfalls have the same
    // vertical impulse, but opposite lateral acceleration.
    crown.rotation.y=-.035*swing
    inertia(dt,true)
    swayBranches.forEach(sway=>sway(t%(strideTime/2),.24))
    feet.forEach((foot,i)=>{
      const p=T.MathUtils.clamp(phase*2-(1-i),0,1), f=ease(p)
      const rest=v((i?1:-1)*.95,0,(i?-1:1)*.33)
      const end=rest.clone().applyAxisAngle(axis,facing+turn).add(origin).add(travel)
      foot.position.copy(rest).applyAxisAngle(axis,facing).add(origin).lerp(end,f)
        .sub(guardian.position).applyAxisAngle(axis,-guardian.rotation.y)
      foot.rotation.y=turn*(f-progress)
      foot.position.sub(rest.applyAxisAngle(axis,foot.rotation.y))
      foot.position.y=.235*Math.sin(Math.PI*p)**2
    })
    legs.forEach(bend=>bend())
    if(phase<1||preview) return
    t=0
    steps++
    const gap=player.position.clone().sub(guardian.position)
    if(steps<2&&gap.length()>4) return
    const angle=yaw(gap)-guardian.rotation.y
    if(Math.cos(angle)<.8&&steps<4) return
    const preferred=gap.length()<4.7&&Math.cos(angle)>.8?0:gap.length()>6?1:2
    const candidates=[preferred,2,1,0].filter(a=>a!==previous&&a!==lastTwo)
    attack=candidates[0]
    steps=0
  }
  // Each eruption loads the canopy sideways, then lets the outer limbs spring back.
  const plantTime=.8
  const pulses=[plantTime,plantTime+.64,plantTime+1.30,plantTime+1.96]
  function rootSwing(time:number){
    let roll=0
    pulses.forEach((at,i)=>{
      const age=time-at
      const recoil=ease((age+.15)/.15)-ease((age-.035)/.16)
      roll+=(i%2===0?1:-1)*recoil
    })
    return roll
  }
  // The longest Tripo fingertip touches ground 84 ms before full insertion.
  const touchTime=plantTime-.084
  // Compression starts at impact; only the time to peak varies by joint.
  function settle(age:number,peak:number){
    const x=Math.max(0,age/peak)
    return x*Math.exp(1-x)
  }
  // The hammer lands off the shoulder. Align its contact radius, then
  // lock the bearing before the downswing so Inti can dodge the blow.
  const fistContact=v(1.421,0,2.59)
  const fistBearing=yaw(fistContact)
  const aimDelta=v()
  const fanBearing=Math.atan2(1.32,4.89)
  function aimHammer(before:number){
    const lock=1.38
    if(before>=lock) return
    aimDelta.subVectors(player.position,guardian.position)
    if(aimDelta.lengthSq()<.01) return
    const error=yaw(aimDelta)-fistBearing-guardian.rotation.y
    const elapsed=Math.min(t,lock)-before
    const limit=elapsed*2.85
    const adjust=Math.atan2(Math.sin(error),Math.cos(error))*(1-Math.exp(-elapsed*10))
    guardian.rotation.y+=T.MathUtils.clamp(adjust,-limit,limit)
  }
  const elbowOffset=v(), bentOffset=v(), forearm=new T.Quaternion()
  const trunkTilt=new T.Quaternion(), pivot=v(), pitchAxis=v(.7,0,-.7).normalize()
  function strike(dt:number){
    const before=t
    t+=dt
    const crosses=(at:number)=>before<at&&t>=at
    pose(attack===0?t:0)
    if(attack===0&&!preview) aimHammer(before)
    if(attack===0&&crosses(1.82)){
      jolt?.(4.1)
      const point=fistContact.clone().applyAxisAngle(axis,guardian.rotation.y).add(guardian.position)
      if(point.distanceTo(player.position)<1.48) hurt(2)
      fan.group.position.copy(point)
      fan.group.rotation.y=guardian.rotation.y+fistBearing+fanBearing
    }
    if(attack===0&&fan.update(t-1.82,player.position)) hurt(2)
    if(attack===1){
      if(crosses(touchTime)) jolt?.(2.6)
      const contact=t-plantTime
      const release=ease((contact-2.18)/1.03)
      const wind=ease(t/.5)-ease((t-.5)/.3)
      const press=ease((t-.48)/.32)-release
      const sinceTouch=t-touchTime
      const load=settle(sinceTouch,.215)*.56
      const weight=settle(sinceTouch,.29)*(1-release)
      const fist=settle(sinceTouch,.19)*.52
      const wrist=settle(sinceTouch,.24)*.42
      body.position.y+=.06*wind-.2*press
      body.rotation.x+=.56*press-.18*wind
      body.rotation.z=.08*press
      claw.upper.rotation.set(.26-1.41*wind-1.18*press,0,-.47+.22*press)
      claw.lower.rotation.x+=.4*press-.56*wind
      // Let the trunk travel over the elbow while the planted forearm
      // keeps its orientation and position in the arena.
      forearm.multiplyQuaternions(claw.upper.quaternion,claw.lower.quaternion)
      elbowOffset.copy(claw.lower.position).applyQuaternion(claw.upper.quaternion)
      claw.upper.rotation.x+=.15*load
      claw.upper.rotation.z-=.32*load
      claw.lower.quaternion.copy(claw.upper.quaternion).invert().multiply(forearm)
      elbowOffset.sub(bentOffset.copy(claw.lower.position).applyQuaternion(claw.upper.quaternion))
      body.position.add(elbowOffset.applyQuaternion(body.quaternion))
      // The chest settles after the elbow. Pivot at the shoulder
      // and counter-rotate the arm so the fingers stay buried.
      pivot.copy(claw.upper.position)
      elbowOffset.copy(pivot).applyQuaternion(body.quaternion)
      trunkTilt.setFromAxisAngle(pitchAxis,.09*weight)
      body.quaternion.multiply(trunkTilt)
      body.position.add(elbowOffset.sub(pivot.applyQuaternion(body.quaternion)))
      claw.upper.quaternion.premultiply(trunkTilt.invert())
      const counterweight=ease((t-.48)/(touchTime-.48))-release
      hammer.upper.rotation.x+=.69*counterweight-.29*fist
      hammer.upper.rotation.z+=.35*counterweight-.19*fist
      hammer.lower.rotation.x+=.39*wrist

      const nod=(at:number)=>ease((at+.28)/.28)-ease(at/.43)
      let pulse=0,follow=0
      for(const at of pulses){
        if(at!==plantTime&&crosses(at)) jolt?.(1.2)
        pulse+=nod(t-at)
        follow+=nod(t-at-.085)
      }
      head.rotation.set(-.33*press+.24*pulse,.14*press*Math.sin(5*contact),.07*press*Math.sin(8*contact))
      crown.rotation.set(.21*follow-.1*pulse,0,.09*press*Math.sin(7*contact-.7))
      swayBranches.forEach(sway=>sway(contact<0?0:contact%.655,.6))
      glow.intensity+=press+3*pulse
      for(const at of [plantTime,plantTime+.66,plantTime+1.32]) if(crosses(at)) erupt(player.position.clone(),.28+dt-(t-at))
    }
    if(attack===2){
      const shake=ease(t/.64)-ease((t-lastRelease-.17)/.66)
      // Load alternating legs, pushing up through each release and settling back.
      let compression=0, latest=leafReleases[0]
      for(const [i,at] of leafReleases.entries()){
        const crouch=ease((t-at+.61)/.38)-ease((t-at+.23)/.29)
        body.position.x+=(i%2?1:-1)*.12*crouch
        compression+=.21*crouch+.085*settle(t-at-.05,.16)
        if(t>=at) latest=at
        if(crosses(at)) volley=(i*.5)%1
      }
      body.position.y-=compression
      body.rotation.z=.17*Math.sin(t*13)*shake
      crown.rotation.z=.33*Math.sin(t*13-.65)*shake
      // Both arms inherit the torso roll. Their lift follows the same weight
      // transfer as the hips, without a second timer for either hand.
      const lift=shake*(.96-1.25*compression)
      const follow=.32*body.rotation.z
      hammer.upper.rotation.z+=lift+follow
      claw.upper.rotation.z-=lift-follow
      hammer.lower.rotation.z=follow-.26*compression*shake
      claw.lower.rotation.z=follow+.26*compression*shake
      swayBranches.forEach(sway=>sway(t-latest))
    }
    legs.forEach(bend=>bend())
    if(!preview&&t>=duration[attack]){
      lastTwo=previous;previous=attack;attack=-1;t=0
      crown.rotation.z=body.rotation.z=0
    }
  }

  // Submit the effect materials while waiting for input, not on the first hit.
  function warmEffects(){
    fan.update(.12,player.position)
    fan.group.position.y=-10000
    const cloud=eruptions[0]
    cloud.updateDust(.14)
    cloud.cloud.position.y=-10000
    cloud.cloud.visible=true
    blades.setMatrixAt(0,offscreen)
    blades.instanceMatrix.needsUpdate=true
    blades.count=1
  }
  const death=guardianDeath(rig,jolt)
  function die(dt:number){
    if(attack!==3){
      clearEffects()
      attack=3
    }
    death.tick(dt)
  }
  function tick(dt:number){
    if(attack===3) return die(dt)
    if(warming){
      fan.group.visible=false
      fan.group.position.y=0
      eruptions[0].cloud.visible=false
    }
    if(attack<0){
      walk(dt)
      rig.updateBranches(dt,bend.z,false,1)
    }else{
      const move=attack
      strike(dt)
      inertia(dt,false)
      const flex=move===1?1.9:move===2?1.65:1.35
      rig.updateBranches(dt,bend.z,false,flex,move===1 ? .22*rootSwing(t):0)
    }
    if(volley!==null){ jolt?.(1.9); leaves(volley); volley=null }
    updateEruptions(dt)
    blades.count=0
    for(let i=effects.length-1;i>=0;i--) if(!effects[i](dt)) effects.splice(i,1)
    if(blades.count) gust.needsUpdate=blades.instanceMatrix.needsUpdate=true
  }
  function clearEffects(){
    fan.group.visible=false
    for(const slot of eruptions) slot.cloud.visible=false
    active=0
    if(!warming) for(const batch of batches) batch.count=0
    blades.count=0
    particles.clear()
    effects.length=0
    volley=null
  }
  function reset(index:number,continuing=false){
    if(!continuing){
      bend.setScalar(0)
      velocity.setScalar(0)
    }
    clearEffects()
    death.reset()
    guardian.position.set(0,0,0)
    guardian.rotation.y=0
    for(const foot of feet){
      foot.position.set(0,0,0)
      foot.rotation.y=0
    }
    crown.rotation.z=0
    pose(0)
    if(!continuing) rig.updateBranches(0,0,true)
    attack=index
    t=0
  }
  return {tick,die,death,reset,warmEffects,get attack(){return attack},exposed,ring,shard,teal,effect}
}

export function guardianGallery(){
  const group=new T.Group()
  group.scale.setScalar(17)
  const target=new T.Group()
  target.position.z=3.5
  const rig=guardianRig(group)
  const moves=guardianMoves(rig,target,()=>{},true)
  void dressGuardian(rig).then(skin=>paleBark(skin,rig.pallor))
  const clips=['Caminata',...attacks,'Muerte']
  let elapsed=0,index=-1
  function play(name:string){
    index=clips.indexOf(name)-1
    elapsed=0
    moves.reset(index)
  }
  function update(dt:number,loop:boolean){
    const end=index===3?deathTime+.65:index===2?duration[2]+.3:(duration[index]??strideTime)
    if(elapsed>=end){
      if(!loop) return
      elapsed=0
      moves.reset(index,index<0)
    }
    const step=Math.min(end-elapsed,dt)
    elapsed+=step
    target.position.x=index===1?Math.sin(elapsed*4)*1.7:0
    moves.tick(step)
    // Keep the walk centered in the gallery.
    if(index<0) group.position.set(0,0,-1.24*17*elapsed/end).applyQuaternion(group.quaternion)
    else group.position.set(0,0,0)
  }
  return {group,clips,play,update}
}

// GameScene owns Inti, damage and rewards. Keep the rig in its local arena units.
export function guardianEncounter(hurt:(amount:number,root?:boolean)=>void,jolt:(pixels:number)=>void){
  const group=new T.Group(), target=new T.Group()
  const rig=guardianRig(group)
  // The eye light reaches less than a pixel at map scale. The emissive eyes
  // stay visible without adding a new lighting variant to every forest shader.
  rig.glow.visible=false
  const moves=guardianMoves(rig,target,hurt,false,jolt)
  group.visible=false
  let flash:ReturnType<typeof flashes>
  const ready=dressGuardian(rig).then(skin=>{
    flash=flashes(skin)
    paleBark(skin,rig.pallor)
  },error=>{
    // The procedural tree can fight even if the GLB fails to download.
    console.warn('Guardian model unavailable, using the procedural rig',error)
    flash=()=>{}
  }).then(()=>{
    moves.reset(-1)
    moves.warmEffects()
    group.visible=true
  })
  return {group,ready,position:rig.guardian.position,
    hit(amount:number){ flash(amount) },
    die(dt:number){ flash(0); moves.die(dt) },
    get fallen(){ return moves.death.done },
    tick(dt:number,x:number,z:number){
      target.position.set(x,0,z)
      moves.tick(dt)
    }}
}
