import { dressGuardian } from './guardianSkin'
import { guardianRig } from './guardianRig'
import { duel } from './guardianDuel'
import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'

const scene=new T.Scene(), camera=new T.OrthographicCamera(-5,5,5,-5,.1,80)
const renderer=new T.WebGLRenderer({antialias:true})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
document.body.append(renderer.domElement)
scene.background=new T.Color(0x32292c)
const controls=new OrbitControls(camera,renderer.domElement)
controls.target.set(0,2.25,.3)
controls.enablePan=false
controls.maxPolarAngle=1.53
function view(x:number,y:number,z:number){
  camera.position.set(x,y,z)
  controls.update()
}
view(6,6,13)
function resize(){
  const ratio=innerWidth/innerHeight, h=Math.max(4.55,3.45/ratio)
  Object.assign(camera,{left:-h*ratio,right:h*ratio,top:h,bottom:-h})
  camera.updateProjectionMatrix()
  renderer.setSize(innerWidth,innerHeight)
}
onresize=resize
resize()
scene.add(new T.HemisphereLight(0xffe1d7,0xb593a3,1.6))
const sun=new T.DirectionalLight(0xffd6a0,3), rim=new T.DirectionalLight(0xff9155,5)
sun.position.set(-4,9,5)
sun.castShadow=true
sun.shadow.mapSize.set(1024,1024)
sun.shadow.bias=-.0004
rim.position.set(2,3,-4)
scene.add(sun,rim)
const rig=guardianRig(scene)
const platform=new T.Mesh(new T.CylinderGeometry(3.95,4.25,.45,32),new T.MeshStandardMaterial({color:0x665049}))
platform.position.set(0,-.23,.4)
platform.receiveShadow=true
scene.add(platform)
let paused=false, slow=false,time=0,last=performance.now()
function button(id:string,fn:(b:HTMLButtonElement)=>void){
  const b=document.querySelector<HTMLButtonElement>('#'+id)!
  b.onclick=()=>fn(b)
}
button('pause',b=>{paused=!paused;b.textContent=paused?'Seguir':'Pausar'})
button('slow',b=>{slow=!slow;b.setAttribute('aria-pressed',String(slow))})
button('side',()=>view(14,4,0))
button('game',()=>view(0,14,8))
const fight=new URLSearchParams(location.search).has('pelea')
if(fight){
  platform.visible=false
  controls.enabled=false
  view(0,22,14)
  sun.shadow.camera.left=sun.shadow.camera.bottom=-13
  sun.shadow.camera.right=sun.shadow.camera.top=13
  sun.shadow.camera.updateProjectionMatrix()
  sun.position.multiplyScalar(2)
  document.querySelector('footer')!.textContent='Cargando al Guardián…'
  let tick:ReturnType<typeof duel>|undefined
  dressGuardian(rig).then(()=>{
    tick=duel(rig)
    rig.updateBranches(0,0,true)
  }).catch(error=>{
    console.error(error)
    document.querySelector('footer')!.textContent='Error al cargar al Guardián'
  })
  renderer.setAnimationLoop(now=>{
    if(!tick) return
    tick(Math.min(.05,(now-last)/1000))
    last=now
    camera.zoom=Math.min(camera.right/10,camera.top/10)
    camera.updateProjectionMatrix()
    renderer.render(scene,camera)
  })
}else renderer.setAnimationLoop(now=>{
  const dt=paused ? 0 : Math.min(.06,(now-last)/1000)*(slow ? .35 : 1)
  time=(time+dt)%3.6
  last=now
  rig.pose(time)
  rig.updateBranches(dt)
  renderer.render(scene,camera)
})
