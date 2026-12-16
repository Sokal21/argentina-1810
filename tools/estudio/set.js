import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {Motion} from '../../src/three/motion.ts'

const loader = new GLTFLoader()
async function load(path,height) {
  const {scene,animations}=await loader.loadAsync('/'+path+'.glb')
  scene.animations=animations
  scene.traverse(m=>{
    if(!m.isMesh)return
    m.castShadow=m.receiveShadow=true
    if(m.isSkinnedMesh)m.frustumCulled=false
  })
  const bounds=new T.Box3().setFromObject(scene,true)
  const scale=height/(bounds.max.y-bounds.min.y)
  scene.scale.multiplyScalar(scale)
  scene.position.y-=bounds.min.y*scale
  return scene
}
const actors={
  Inti:['machi/3d/inti_animado',1.65],
  Cabral:['cabral/3d/cabral_animado',1.88],
  Madre:['gente/3d/madre/abrazo',1.15],
  Cacique:['gente/3d/cacique/duelo',1.78]
}
const cache=new Map()
export async function getActor(name){
  if(!cache.has(name)){
    const body=await load(...actors[name])
    const motion=new Motion(body)
    const walk='caminata_mixamo'
    const stride=motion.reach(walk,'L_Foot')*body.scale.x
    const clips=body.animations.map(a=>a.name)
    const mixer=new T.AnimationMixer(body)
    const actions=new Map(body.animations.map(a=>[a.name,mixer.clipAction(a)]))
    cache.set(name,{body,mixer,actions,clips,stride,height:actors[name][1]})
  }
  return cache.get(name)
}
export function createSet(){
  const scene=new T.Scene(),camp=new T.Group(),floor=new T.Mesh(
    new T.PlaneGeometry(150,150),new T.MeshStandardMaterial({color:0x8a6e54}))
  floor.rotation.x=-Math.PI/2
  floor.receiveShadow=true
  const sun=new T.DirectionalLight(0xffdfbf,2.15)
  sun.position.set(5,9,4)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-12,right:12,top:12,bottom:-12,near:0.2,far:38})
  sun.shadow.mapSize.set(1024,1024)
  sun.shadow.normalBias=0.015
  const rim=new T.DirectionalLight(0xffb674,2.8)
  rim.position.set(-3,4,-6)
  const sky=new T.HemisphereLight(0xfff6ee,0xbaaba0,1.45)
  scene.add(camp,floor,sun,sky,rim)
  const mist=new T.FogExp2(0x3e4c65,0.063)
  const ready=Promise.all(['ruka/3d/familiar-blender','arrayan/3d/arrayan','bosque/3d/araucaria_adulta'].map((path,i)=>load(path,[3.3,10,12][i]))).then(([house,tree,pine])=>{
    function place(src,x,z,yaw,size=1){
      const item=src.clone()
      item.position.x=x;item.position.z=z
      item.rotation.y=yaw
      item.scale.multiplyScalar(size)
      camp.add(item)
    }
    place(house,5,-5,-.7)
    place(house,-8,-7,.75)
    place(tree,-2,-10,.1)
    pine.traverse(m=>m.castShadow=false)
    for(let i=0;i<28;i++){
      const a=i*2.4,r=14+(i%6)*2
      place(pine,r*Math.cos(a),r*Math.sin(a),a,0.7+(i%5)*.16)
    }
    // Deterministic tufts leave a clear walking lane through the center.
    const blades=new T.InstancedMesh(new T.ConeGeometry(.048,.26,4),new T.MeshLambertMaterial(),2600)
    const dummy=new T.Object3D()
    let seed=1810
    const rand=()=> (seed=seed*16807%2147483647)/2147483647
    for(let i=0;i<2600;i++){
      const z=(rand()*9+1.45)*(i%4? -1:1)
      dummy.position.set(rand()*24-12,.045,z)
      dummy.scale.setScalar(.4+rand()*1.1)
      dummy.rotation.set(rand()-.5,rand()*3,rand()-.5)
      dummy.updateMatrix()
      blades.setMatrixAt(i,dummy.matrix)
      blades.setColorAt(i,new T.Color().setHSL(.17+rand()*.06,.25,.17+rand()*.16))
    }
    camp.add(blades)
  })
  function mood(name,light){
    camp.visible=name==='Campamento'
    floor.visible=name!=='Croma'
    scene.background=new T.Color(camp.visible?0x59647e:floor.visible?0x737780:0x00ff00)
    scene.fog=camp.visible?mist:null
    floor.material.color.set(camp.visible?0x66544a:0x85868a)
    sky.color.set(camp.visible?0xb3c7ff:0xfff6ee)
    sun.intensity=light*(camp.visible?1.45:2.1)
    sky.intensity=light*1.6
    rim.intensity=camp.visible?2.4:1
  }
  return {scene,ready,mood}
}
