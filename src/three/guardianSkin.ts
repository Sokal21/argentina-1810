import * as T from 'three'
import type { guardianRig } from './guardianRig'
import { model } from './figure'

const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const smooth=T.MathUtils.smoothstep

// The source is read-only. Each encounter binds its own cloned geometry.
let sourceModel:ReturnType<typeof model>|undefined
function guardianSource(){
  return sourceModel??=model('guardian-arrayan/3d/guardian.glb',1).catch(error=>{
    sourceModel=undefined
    throw error
  })
}
export function preloadGuardian(){
  // A failed prefetch is retried on entering the arena.
  void guardianSource().catch(()=>{})
}

// Bind the asymmetric A-pose directly to the moving joints of the procedural rig.
export async function dressGuardian(rig:ReturnType<typeof guardianRig>){
  const source=await guardianSource()
  const mesh=source.getObjectByProperty('isMesh',true) as T.Mesh
  const surface=Array.isArray(mesh.material)?mesh.material[0]:mesh.material
  if('map' in surface&&surface.map instanceof T.Texture){
    rig.rootBark.map=surface.map
    // Keep the bark grain readable even on the shaded side of the roots.
    rig.rootBark.emissiveMap=surface.map
    rig.rootBark.emissive.setHex(0xffffff)
    rig.rootBark.emissiveIntensity=.48
    rig.rootBark.color.setScalar(1.35)
    rig.rootBark.vertexColors=false
    rig.rootBark.needsUpdate=true
  }
  const geo=mesh.geometry.clone()
  const pos=geo.getAttribute('position')
  const bones:T.Bone[]=[], inverses:T.Matrix4[]=[]
  function joint(parent:T.Object3D,origin:T.Vector3,axis?:T.Vector3,to?:T.Vector3,length?:number){
    const bone=new T.Bone()
    parent.add(bone)
    const mat=new T.Matrix4().makeTranslation(-origin.x,-origin.y,-origin.z)
    if(axis&&to&&length){
      const q=new T.Quaternion().setFromUnitVectors(axis.clone().normalize(),to)
      mat.premultiply(new T.Matrix4().makeRotationFromQuaternion(q))
      mat.premultiply(new T.Matrix4().makeScale(1,length/axis.length(),1))
    }
    inverses.push(mat)
    return bones.push(bone)-1
  }
  const trunk=joint(rig.body,v(0,1.49))
  const face=joint(rig.head,v(0,2.81))
  const top=joint(rig.crown,v(0,2.98))
  const boughs=rig.forks.map((fork,i)=>{
    const bone=joint(fork,v((i-3)*.68*.69,(1.72-Math.abs(i-3)*.21)*.92+2.98,Math.sin((i-3)*4)*.51))
    return bone
  })
  const sides=[-1,1].map((s,i)=>{
    const arm=i?rig.hammer:rig.claw
    const shoulder=v(s*.64,2.8,0), elbow=v(s*1.05,2.2,i?-.29:.22)
    const fist=v(s*1.52,1.42,i?-.19:.76)
    const ankle=v(s*.54,.29,.06), knee=v(s*.4,1.24,.24)
    const foot=joint(rig.feet[i],ankle)
    bones[foot].position.set(s*.95,.29,-s*.33)
    return {foot,
      shin:joint(rig.links[i].shin,ankle,knee.clone().sub(ankle),v(0,1),.88),
      thigh:joint(rig.links[i].thigh,knee,v(s*.22,1.67,0).sub(knee),v(0,1),.88),
      arm:joint(arm.upper,shoulder,elbow.clone().sub(shoulder),v(0,-1),1.17),
      fore:joint(arm.lower,elbow,fist.clone().sub(elbow),v(0,-1),1.12)}
  })
  const ids=new Uint16Array(pos.count*4), weights=new Float32Array(pos.count*4)
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)-.02,y=pos.getY(i),z=pos.getZ(i)
    const a=Math.abs(x), s=sides[Number(x>0)]
    pos.setXYZ(i,x*4.4,y*4.4,z*4.4)
    function blend(first:number,second:number,amount:number){
      ids[i*4]=first;ids[i*4+1]=second
      weights[i*4]=1-amount;weights[i*4+1]=amount
    }
    if(y>.76){
      const index=T.MathUtils.clamp(Math.round(x*10)+3,0,6)
      blend(top,boughs[index],smooth(y,.78,.98)*.6)
    }else if(y>.68&&a<.125){
      blend(face,top,smooth(y,.69,.76))
    }else if(y>.17&&y<.71&&a>Math.min(.18,Math.max(.104,.49-y*.65))){
      if(y<.54) blend(s.fore,s.arm,smooth(y,.45,.535))
      else blend(trunk,s.arm,smooth(a-.36*(y-.6),.105,.205))
    }else if(y<.43){
      if(y<.18) blend(s.foot,s.shin,smooth(y,.055,.135))
      else if(y<.336) blend(s.shin,s.thigh,smooth(y,.238,.33))
      else blend(s.thigh,trunk,smooth(y,.336,.43))
    }else blend(trunk,face,smooth(y,.595,.68)*(1-smooth(a,.075,.15)))
  }
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4))
  geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  const skin=new T.SkinnedMesh(geo,mesh.material)
  skin.bind(new T.Skeleton(bones,inverses),new T.Matrix4())
  skin.castShadow=skin.receiveShadow=true
  skin.frustumCulled=false
  rig.guardian.traverse(o=>{
    if(o instanceof T.Mesh&&!rig.leaves.includes(o)) o.visible=false
  })
  // Tripo's brow follows the crown bone. Keep both luminous slits under it.
  rig.eyes.forEach((eye,i)=>{
    const side=i===0?-1:1
    rig.crown.add(eye)
    eye.visible=true
    eye.castShadow=false
    eye.position.set(.035+side*.145,.205,.545)
    eye.scale.set(.085,.035,.034)
    eye.rotation.set(0,.32*side,.34*side)
    eye.material.emissive.setHex(0xff0900)
    eye.material.color.setHex(0x571008)
    eye.material.emissiveIntensity=.52
  })
  rig.crown.add(rig.glow)
  rig.glow.position.set(.035,.21,.76)
  rig.glow.distance=.64
  // Sample the actual skinned branch tips, independent of the gallery camera.
  const ends=[v(-.31,.89,-.046),v(-.16,.966,-.085),v(0,1,-.007),v(.08,.985,-.055)]
  const bark=new T.MeshStandardMaterial({color:0x45332c,flatShading:true})
  tintBark(bark,rig.pallor)
  const stem=new T.CylinderGeometry(.014,.046,1,5).translate(0,.5,0)
  ends.forEach((end,k)=>{
    end.x-=.02
    end.multiplyScalar(4.4)
    let vertex=0,nearest=Infinity
    const point=v()
    for(let i=0;i<pos.count;i++){
      const d=point.fromBufferAttribute(pos,i).distanceToSquared(end)
      if(d<nearest){vertex=i;nearest=d}
    }
    const rest=point.fromBufferAttribute(pos,vertex).clone()
    const a=ids[4*vertex],b=ids[4*vertex+1],mix=weights[4*vertex+1]
    const localA=rest.clone().applyMatrix4(inverses[a])
    const localB=rest.clone().applyMatrix4(inverses[b])
    const other=v(),inverse=new T.Matrix4(),fork=rig.forks[k]
    const twigs=rig.leaves.slice(3*k,3*k+3).map((leaf,j)=>{
      const twig=leaf.parent!
      leaf.scale.multiplyScalar(.81)
      leaf.position.set((j-1)*.315-.08,.085+(j===1 ? .12 : 0),(j-1)*.12)
      const stalk=new T.Mesh(stem,bark)
      stalk.scale.y=leaf.position.length()
      stalk.quaternion.setFromUnitVectors(v(0,1),leaf.position.clone().normalize())
      twig.add(stalk)
      return twig
    })
    rig.anchors.push(()=>{
      bones[a].updateWorldMatrix(true,false)
      bones[b].updateWorldMatrix(true,false)
      fork.updateWorldMatrix(true,false)
      inverse.copy(fork.matrixWorld).invert()
      point.copy(localA).applyMatrix4(bones[a].matrixWorld)
        .lerp(other.copy(localB).applyMatrix4(bones[b].matrixWorld),mix).applyMatrix4(inverse)
      for(const twig of twigs) twig.position.copy(point)
    })
  })
  rig.guardian.add(skin)
  return skin
}


// Install after the combat flash material is assigned. Keep the bark grain
// and lighting as the colour drains from the tree.
export function paleBark(skin:T.Object3D,pallor:{value:number}){
  skin.traverse(node=>{
    if(!(node instanceof T.Mesh)) return
    tintBark(node.material,pallor)
  })
}

function tintBark(material:T.Material,pallor:{value:number}){
  material.customProgramCacheKey=()=>'arrayan-pallor'
  material.onBeforeCompile=shader=>{
    shader.uniforms.pallor=pallor
    shader.fragmentShader='uniform float pallor;\n'+shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      float grain=dot(diffuseColor.rgb,vec3(.299,.587,.114));
      vec3 ash=vec3(1.,.96,.86)*(.042+.71*sqrt(grain));
      diffuseColor.rgb=mix(diffuseColor.rgb,ash,.76*pallor);
    `)
  }
  material.needsUpdate=true
}
