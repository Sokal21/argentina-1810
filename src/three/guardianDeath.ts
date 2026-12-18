import * as T from 'three'
import type { guardianRig } from './guardianRig'
import { guardianDust } from './guardianRoots'

export const deathTime=3.8
export function guardianDeath(rig:ReturnType<typeof guardianRig>,jolt?:(strength:number)=>void){
  const {body,head,crown,hammer,claw,feet,guardian,eyes,glow}=rig
  const joints=[body,head,crown,hammer.upper,hammer.lower,claw.upper,claw.lower]
  const initial=joints.map(j=>({p:j.position.clone(),q:j.quaternion.clone()}))
  const cloud=new T.Group()
  guardian.add(cloud)
  cloud.visible=false
  const dust=guardianDust(cloud,Array.from({length:32},(_,i)=>({
    origin:i<16?new T.Vector3((i%2?1:-1)*.72,0,.48):new T.Vector3(i<26?1.25:-1.24,0,2.1),
    birth:i<16?1.02:1.83
  })),true)
  const up=new T.Vector3(0,1,0), down=new T.Vector3(0,-1,0)
  const hip=new T.Vector3(), delta=new T.Vector3(), pole=new T.Vector3()
  const shoulder=new T.Vector3(), elbow=new T.Vector3(), wrist=new T.Vector3()
  const inverse=new T.Quaternion(), desired=new T.Quaternion()
  // Aim the two links in guardian space so the wrist stays put as the chest settles.
  function plantHand(arm:typeof hammer,side:number,amount:number){
    shoulder.copy(arm.upper.position).applyQuaternion(body.quaternion).add(body.position)
    wrist.set(side*1.36,side>0?.43:.31,side>0?2.23:2.06)
    delta.subVectors(wrist,shoulder)
    const d=Math.min(2.29,delta.length())
    delta.normalize()
    const along=(d*d+1.17**2-1.12**2)/(2*d)
    pole.set(side*.48,0,-1)
    pole.addScaledVector(delta,-pole.dot(delta)).normalize()
    elbow.copy(shoulder).addScaledVector(delta,along).addScaledVector(pole,Math.sqrt(Math.max(0,1.17**2-along**2)))
    desired.setFromUnitVectors(down,delta.subVectors(elbow,shoulder).normalize())
    inverse.copy(desired).invert()
    arm.upper.quaternion.slerp(desired.premultiply(body.quaternion.clone().invert()),amount)
    desired.setFromUnitVectors(down,delta.subVectors(wrist,elbow).normalize())
    arm.lower.quaternion.slerp(desired.premultiply(inverse),amount)
  }
  const lifted=[0,0]
  const kneesAtStart=rig.links.map(({thigh})=>thigh.position.clone())
  const restY=.8, restZ=.755, kneeY=.16
  let age=-1
  function reset(){
    age=-1
    rig.pallor.value=0
    cloud.visible=false
    for(const eye of eyes) {
      eye.visible=true
      eye.material.emissiveIntensity=.52
    }
  }
  function tick(dt:number){
    if(age>=deathTime) return
    if(age<0){
      // Keep the incoming pose, including an interrupted swing or lifted foot.
      joints.forEach((joint,i)=>{
        initial[i].p.copy(joint.position)
        initial[i].q.copy(joint.quaternion)
      })
      feet.forEach((foot,i)=>lifted[i]=foot.position.y)
      rig.links.forEach(({thigh},i)=>kneesAtStart[i].copy(thigh.position))
      age=0
    }
    const before=age
    age=Math.min(deathTime,age+dt)
    const ramp=(start:number,end:number)=>T.MathUtils.smootherstep(age,start,end)
    const recoil=ramp(0,.43)-ramp(.43,.99)
    const buckle=ramp(.43,1.12)
    // The elbows yield under the chest after contact, without lifting it again.
    const fold=.84*ramp(1.19,1.97)+.16*ramp(1.65,2.35)
    const rebound=(at:number)=>{
      const t=Math.max(0,age-at)
      return Math.sin(t*9)*Math.exp(-4*t)
    }
    const knees=rebound(1.02)*(1-ramp(1.32,1.64))
    rig.pose(0)
    body.position.set(.07*buckle-.07*fold,1.49+.06*recoil-.62*buckle+(restY-.87)*fold+.13*knees,
      -.08*recoil+.69*buckle+(restZ-.69)*fold)
    const pitch=.12-.26*recoil+.14*buckle+.24*fold-.11*knees
    body.rotation.set(pitch,.09*recoil,-.09*buckle+.07*fold)
    head.rotation.set(-.12*recoil+.17*ramp(1.53,2.34),-.08*fold,.06*buckle)
    // Let the neck bow, then bring the canopy back above the trunk.
    crown.rotation.set(-.22*buckle-.45*ramp(1.59,2.57)-.16*rebound(1.98),0,-.13*knees-.04*fold)
    for(const arm of [hammer,claw]){
      const side=arm===hammer?1:-1
      arm.upper.rotation.set(.16*recoil-.27*buckle,0,side*(.48+.31*recoil+.23*buckle))
      arm.lower.rotation.x=-.63-.55*buckle
      plantHand(arm,side,ramp(side>0?1.05:1.22,side>0?1.83:1.99))
    }
    // Only lower a foot caught mid-step. Preserve its horizontal position and yaw.
    feet.forEach((foot,i)=>foot.position.y=lifted[i]*(1-ramp(0,.28)))
    const blend=1-ramp(0,.48)
    if(blend) joints.forEach((joint,i)=>{
      joint.position.lerp(initial[i].p,blend)
      joint.quaternion.slerp(initial[i].q,blend)
    })
    for(const bend of rig.legs) bend()
    // Fold both shins onto the ground around the stationary ankles.
    for(const [i,{shin,thigh}] of rig.links.entries()){
      const side=i?1:-1
      hip.copy(body.position).x+=side*.22
      const knee=thigh.position
      // Solve against the resting pelvis. The impact recoil must never
      // drag a planted knee sideways or change the arc leading into contact.
      delta.set(.22*side-shin.position.x,0,restZ-shin.position.z)
      const distance=Math.max(.001,delta.length())
      delta.normalize()
      const radiusSq=.88**2-(.29-kneeY)**2
      const along=(distance**2+radiusSq-.88**2+(restY-kneeY)**2)/(2*distance)
      pole.set(delta.z*side,0,-delta.x*side)
      pole.multiplyScalar(Math.sqrt(Math.max(0,radiusSq-along**2))).addScaledVector(delta,along).add(shin.position)
      const start=kneesAtStart[i], drop=ramp(.38,1.02)
      const x=T.MathUtils.lerp(start.x,pole.x,drop)-shin.position.x
      const radius=Math.sqrt(Math.max(0,.88**2-x*x))
      const angle=T.MathUtils.lerp(
        Math.atan2(start.y-.29-lifted[i],start.z-shin.position.z),
        Math.atan2(kneeY-.29,pole.z-shin.position.z),drop)
      knee.set(x,radius*Math.sin(angle),radius*Math.cos(angle)).add(shin.position)
      shin.quaternion.setFromUnitVectors(up,delta.subVectors(knee,shin.position).normalize())
      thigh.quaternion.setFromUnitVectors(up,delta.subVectors(hip,knee).normalize())
    }
    rig.updateBranches(dt,0,false,1.7,0,age)
    rig.pallor.value=ramp(.93,3.55)
    const ember=(1-ramp(.32,1.06))*(1+.54*recoil)
    glow.intensity=ember
    for(const eye of eyes){
      eye.material.emissiveIntensity=.52*ember
      eye.visible=ember>.02
    }
    if(before<1.02&&age>=1.02) jolt?.(1.9)
    if(before<1.83&&age>=1.83) jolt?.(3.2)
    cloud.visible=age>=1.02&&age<2.8
    if(cloud.visible) dust(age)
  }
  return {tick,reset,get done(){return age>=deathTime}}
}
