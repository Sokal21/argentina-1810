import { guardianDeath } from "../src/three/guardianDeath"
import { guardianRig } from "../src/three/guardianRig"
import { expect, it, vi } from 'vitest'
import * as T from 'three'
import { guardianEncounter, leafWave } from '../src/three/guardianDuel'
import { guardianFan } from '../src/three/guardianRoots'

vi.mock('../src/three/guardianSkin',()=>({dressGuardian:async()=>new T.Group(),paleBark:vi.fn()}))

it.each([30,60])('aims the fist at Inti and commits before impact at %i fps',async fps=>{
  const hit=vi.fn(), jolt=vi.fn()
  const fight=guardianEncounter(hit,jolt)
  await fight.ready
  const step=1/fps
  // Enter from straight ahead, then sidestep while the arm is rising.
  for(let i=0;i<Math.round(2.65*fps);i++) fight.tick(step,i<1.4*fps?0:1.35,3.75)
  const guardian=fight.group.children.find(o=>o.position===fight.position)!
  const locked=guardian.rotation.y
  expect(locked+Math.atan2(1.421,2.59)).toBeCloseTo(Math.atan2(1.35,3.75-guardian.position.z),2)
  for(let i=0;i<Math.round(.42*fps);i++) fight.tick(step,-2,3.75)
  expect(guardian.rotation.y).toBe(locked)
  expect(jolt).toHaveBeenCalledWith(4.1)
  expect(hit).not.toHaveBeenCalled()
})

it('hits a stationary target on the frame the hammer lands',async()=>{
  const hit=vi.fn(), jolt=vi.fn()
  const fight=guardianEncounter(hit,jolt)
  await fight.ready
  for(let i=0;i<200&&!jolt.mock.calls.some(([strength])=>strength===4.1);i++){
    fight.tick(1/60,0,4)
  }
  expect(hit).toHaveBeenCalledWith(2)
})

it('carries damage to the extended root tip without hitting beyond it',()=>{
  const fan=guardianFan(new T.MeshStandardMaterial())
  fan.group.rotation.y=Math.atan2(1.32,4.89)
  fan.group.position.set(3,0,2)
  const reaches=(z:number)=>{
    const target=new T.Vector3(3,0,2+z)
    for(let frame=0;frame<60;frame++) if(fan.update(frame/60,target)) return true
    return false
  }
  expect(reaches(6.3)).toBe(true)
  expect(reaches(7.3)).toBe(false)
})

it.each([15,30,60])('hits once per leaf wave at any bearing at %i fps',fps=>{
  for(const angle of [0,.31,1.7,Math.PI]){
    const centre=new T.Vector3(3,0,1)
    const player=new T.Vector3(3+6*Math.sin(angle),4,1+6*Math.cos(angle))
    const waves=Array.from({length:3},()=>leafWave(centre,player))
    const hits:number[]=[]
    for(let frame=0;frame<3*fps;frame++){
      waves.forEach((wave,i)=>{if(wave(frame/fps-i*.72)) hits.push(i)})
    }
    expect(hits).toEqual([0,1,2])
  }
})

it('leaves the ground behind the moving band safe and catches fast crossings',()=>{
  const player=new T.Vector3(0,0,14)
  const wave=leafWave(new T.Vector3(),player)
  expect(wave(.5)).toBe(false)
  player.z=2
  expect(wave(.6)).toBe(true)
  player.z=.8
  const late=leafWave(new T.Vector3(),player)
  expect(late(.1)).toBe(false)
  expect(late(.2)).toBe(false)
  expect(late(.8)).toBe(false)
  player.z=3
  expect(late(1.5)).toBe(false)
  player.z=13.5
  expect(leafWave(new T.Vector3(),player)(1.5)).toBe(false)
  player.z=13.3
  expect(leafWave(new T.Vector3(),player)(1.5)).toBe(true)
})

it.each([30,60])('catches a walking Inti at %i fps with plague roots',async fps=>{
  const hit=vi.fn()
  const fight=guardianEncounter(hit,()=>{})
  await fight.ready
  const warning=fight.group.children.find(o=>o instanceof T.InstancedMesh&&o.instanceMatrix.count===3) as T.InstancedMesh
  let x=0, warned=false
  for(let i=0;i<6*fps&&!hit.mock.calls.length;i++){
    if(warned) x+=138*1.15/(48*fps)
    fight.tick(1/fps,x,12)
    if(i>2&&warning.count) warned=true
  }
  expect(warned).toBe(true)
  expect(hit).toHaveBeenCalledWith(1,true)
})

it('interrupts a swing, settles twice and leaves the fallen tree in place',async()=>{
  const hit=vi.fn(), jolt=vi.fn()
  const fight=guardianEncounter(hit,jolt)
  await fight.ready
  for(let i=0;i<155;i++) fight.tick(1/60,0,4)
  const start=fight.position.clone()
  jolt.mockClear()
  for(let i=0;i<180;i++) fight.die(1/60)
  expect(fight.fallen).toBe(false)
  for(let i=0;i<120;i++) fight.die(1/60)
  expect(fight.fallen).toBe(true)
  expect(fight.position.equals(start)).toBe(true)
  expect(fight.group.visible).toBe(true)
  expect(hit).not.toHaveBeenCalled()
  expect(jolt.mock.calls).toEqual([[1.9],[3.2]])
})

it.each([30,60])('kneels without reversing either knee or sliding after contact at %i fps',fps=>{
  const rig=guardianRig(new T.Group())
  rig.pose(0)
  const death=guardianDeath(rig)
  const path=rig.links.map(({thigh})=>[thigh.position.clone()])
  for(let frame=0;frame<3*fps;frame++){
    death.tick(1/fps)
    rig.links.forEach(({thigh},i)=>path[i].push(thigh.position.clone()))
  }
  for(const points of path){
    const end=points[points.length-1]
    const travel=points.slice(1).reduce((sum,p,i)=>sum+Math.abs(p.x-points[i].x),0)
    expect(travel).toBeCloseTo(Math.abs(end.x-points[0].x),4)
    expect(end.y).toBeCloseTo(.16)
    for(const p of points.slice(Math.ceil(1.05*fps))) expect(p.distanceTo(end)).toBeLessThan(.001)
  }
})

it('settles the chest without lifting back up after hand contact',()=>{
  const rig=guardianRig(new T.Group())
  rig.pose(0)
  const death=guardianDeath(rig)
  let last=Infinity
  for(let frame=0;frame<180;frame++){
    death.tick(1/60)
    if(frame<108) continue
    const chest=rig.head.position.clone().applyQuaternion(rig.body.quaternion).add(rig.body.position)
    expect(chest.y).toBeLessThanOrEqual(last+1e-7)
    last=chest.y
  }
})

it('sheds the whole canopy in stages and restores it for replay',()=>{
  const rig=guardianRig(new T.Group())
  rig.pose(0)
  const death=guardianDeath(rig)
  const count=()=>rig.leaves.reduce((n,m)=>n+m.geometry.drawRange.count,0)
  rig.updateBranches(0,0,true)
  const full=count()
  for(let i=0;i<80;i++) death.tick(1/60)
  expect(rig.eyes.every(e=>!e.visible)).toBe(true)
  expect(count()).toBeGreaterThan(0)
  expect(count()).toBeLessThan(full)
  for(let i=0;i<160;i++) death.tick(1/60)
  expect(count()).toBe(0)
  expect(rig.pallor.value).toBe(1)
  death.reset()
  rig.updateBranches(0,0,true)
  expect(count()).toBe(full)
  expect(rig.eyes.every(e=>e.visible)).toBe(true)
  expect(rig.pallor.value).toBe(0)
})

it.each([30,60])('releases three damaging waves in the actual leaf attack at %i fps',async fps=>{
  const hits:number[]=[]
  let frame=0
  const fight=guardianEncounter(()=>hits.push(frame/fps),()=>{})
  await fight.ready
  for(;frame<6*fps;frame++) fight.tick(1/fps,0,7.8)
  expect(hits).toHaveLength(3)
  for(let i=1;i<3;i++) expect(Math.abs(hits[i]-hits[i-1]-.72)).toBeLessThan(1/fps)
})
