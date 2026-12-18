import { expect, it, vi } from 'vitest'
import * as T from 'three'
import { Lightning3D } from '../src/three/lightning'
import { PITCH } from '../src/three/space'

vi.mock('../src/three/realista',()=>({glow:()=>null}))

it.each([1,.45,.25])('extends a bolt at the bottom beyond the top edge at zoom %s',zoom=>{
  const camera=new T.OrthographicCamera(-200,200,230,-230,1,6000)
  camera.zoom=zoom
  camera.rotation.x=-PITCH
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const bolt=new Lightning3D()
  bolt.strike(0,0,40,camera)
  bolt.update(.016,[])
  const line=bolt.group.getObjectByProperty('isLine',true) as T.Line
  const points=line.geometry.getAttribute('position')
  const projected=(i:number)=>new T.Vector3().fromBufferAttribute(points,i).project(camera).y
  expect(projected(0)-projected(points.count-1)).toBeGreaterThan(2)
})
