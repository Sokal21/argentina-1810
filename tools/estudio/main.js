import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {createSet,getActor} from './set.js'

const $=id=>document.getElementById(id)
const fps=24, storeKey='1810-estudio-1'
const sizes={'9':[720,1280],'16':[1280,720],'1':[960,960]}
const labels={caminata_mixamo:'Caminar · Mixamo',reposo_mixamo:'Reposo · Mixamo'}
const defaults={name:'Inti · Caminata',actor:'Inti',action:'caminata_mixamo',ratio:'9',set:'Campamento',
  props:false,guest:"Sin acompañante",follow:true,move:false,travel:true,stop:false,pace:1,duration:5,x:-3,z:0,heading:90,light:1,keys:[]}
const canvas=document.querySelector('canvas')
const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
const world=createSet(), camera=new T.PerspectiveCamera(40,1,.035,140)
const orbit=new OrbitControls(camera,canvas)
orbit.minDistance=.25; orbit.maxDistance=42
orbit.minPolarAngle=.06;orbit.maxPolarAngle=Math.PI*.85
let library=JSON.parse(localStorage.getItem(storeKey)||'null')||{shots:[structuredClone(defaults)],index:0}
let guest,shot,actor,playing=false,time=0,edit=0,updating=false,locked=false,dirty=false
const vec=a=>new T.Vector3().fromArray(a)
const pos=new T.Vector3()
function tell(msg=''){
  $('status').hidden=!msg
  $('status').textContent=msg
}
function lock(value){
  locked=value
  for(const el of document.querySelectorAll('aside,.toolbar,#transport,header'))el.inert=value
  orbit.enabled=!value
}
function resize(){
  const [w,h]=sizes[shot.ratio],stage=$('stage')
  const factor=Math.min((stage.clientWidth-18)/w,(stage.clientHeight-14)/h)
  Object.assign($('frame').style,{width:w*factor+'px',height:h*factor+'px'})
  if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false)
  camera.aspect=w/h
  $('spec').textContent=w+' × '+h+' · 24 FPS'
}
// Integrate the gait weight so the root slows down as the idle takes over.
function gait(t){
  if(!shot.stop||shot.action!=='caminata_mixamo')return {seconds:t,idle:0}
  const span=Math.min(.48,shot.duration*.4),begin=shot.duration-1.65*span
  const u=T.MathUtils.clamp((t-begin)/span,0,1)
  return {seconds:Math.min(t,begin)+span*(u-u**3+.5*u**4),idle:u*u*(3-2*u)}
}
function position(t){
  const yaw=T.MathUtils.degToRad(shot.heading)
  const d=shot.travel && shot.action==='caminata_mixamo'?actor.stride*gait(t).seconds*shot.pace:0
  return new T.Vector3(shot.x+d*Math.sin(yaw),0,shot.z+d*Math.cos(yaw))
}
function offset(t){return shot.follow?position(t):new T.Vector3()}
function preset(){
  const angle=T.MathUtils.degToRad(shot.heading)
  const [yaw,height,distance,target]=({
    side:[-90,1.14,3.0,.5],three:[-45,1.35,3,.5],front:[0,1.15,3.1,.5],
    duo:[-105,1.28,5.6,.49],back:[180,1.32,3.2,.5],wide:[-55,4.8,9,.42],close:[-18,actor.height*.9,1.12,.83]
  })[$('preset').value]
  const a=angle+T.MathUtils.degToRad(yaw)
  const center=position(time).sub(offset(time))
  if($('preset').value==='duo')center.add(new T.Vector3(Math.sin(angle)*.6,0,Math.cos(angle)*.6))
  const eye=center.clone().add(new T.Vector3(Math.sin(a)*distance,height,Math.cos(a)*distance))
  return {eye:eye.toArray(),aim:center.setY(actor.height*target).toArray(),fov:40}
}
function render(){
  updating=true
  pos.copy(position(time))
  actor.body.position.x=pos.x;actor.body.position.z=pos.z
  actor.body.rotation.y=T.MathUtils.degToRad(shot.heading)
  if(shot.action==='caminata_mixamo'){
    const {idle}=gait(time)
    actor.actions.get(shot.action).setEffectiveWeight(1-idle)
    actor.actions.get('reposo_mixamo').setEffectiveWeight(idle)
  }
  actor.mixer.setTime(time*shot.pace)
  if(guest){
    const end=position(shot.duration)
    const yaw=actor.body.rotation.y
    guest.body.position.x=end.x+1.2*Math.sin(yaw)
    guest.body.position.z=end.z+1.2*Math.cos(yaw)
    guest.body.rotation.y=yaw+Math.PI
    guest.mixer.setTime(time)
  }
  const [a,b]=shot.keys
  const t=shot.move?T.MathUtils.smoothstep(time,0,shot.duration):0
  const shift=offset(time)
  // Interpolate camera angles around the subject instead of cutting through it.
  function polar(k){return new T.Spherical().setFromVector3(vec(k.eye).sub(vec(k.aim)))}
  const from=polar(a),to=polar(b)
  const delta=to.theta-from.theta
  orbit.target.copy(vec(a.aim).lerp(vec(b.aim),t)).add(shift)
  camera.position.setFromSphericalCoords(T.MathUtils.lerp(from.radius,to.radius,t),
    T.MathUtils.lerp(from.phi,to.phi,t),from.theta+t*Math.atan2(Math.sin(delta),Math.cos(delta))).add(orbit.target)
  camera.fov=T.MathUtils.lerp(a.fov,b.fov,t)
  camera.updateProjectionMatrix()
  orbit.update()
  renderer.render(world.scene,camera)
  $('time').value=Math.round(time*fps)
  $('tc').textContent=time.toFixed(2)+' / '+shot.duration.toFixed(1)+' s'
  $('fov').value=camera.fov
  $('fovVal').textContent=Math.round(camera.fov)+'°'
  for(const [k,id] of ['start','end'].entries())$(id).setAttribute('aria-pressed',time===shot.duration*k)
  updating=false
}
function pause(){playing=false;$('play').textContent='▶'}
function seek(t){pause();time=Math.max(0,Math.min(shot.duration,t));render()}
function setKey(i){
  edit=i
  $('keyNote').textContent='Editando '+(i?'final':'inicio')+' · Mové la cámara para ajustar.'
  seek(i*shot.duration)
}
function capture(){
  const o=offset(time)
  return {eye:camera.position.clone().sub(o).toArray(),aim:orbit.target.clone().sub(o).toArray(),fov:camera.fov}
}
function manual(){
  pause()
  shot.keys[shot.move?edit:0]=capture()
  if(!shot.move)shot.keys[1]=structuredClone(shot.keys[0])
  if(shot.move)time=edit*shot.duration
  render();save()
}
orbit.addEventListener('start',()=>{
  if(shot.move)setKey(time>shot.duration/2?1:0)
  else pause()
})
orbit.addEventListener('change',()=>{if(!updating&&!locked&&actor)manual()})
function play(){
  if(playing)return pause()
  if(time>=shot.duration)time=0
  playing=true;$('play').textContent='Ⅱ'
  const begin=performance.now()-1000*time
  play.begin=begin
  function step(now){
    if(!playing||begin!==play.begin)return
    time=Math.max(0,Math.min(shot.duration,(now-begin)/1000))
    render()
    if(time>=shot.duration)pause()
    else requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}
const sliders=[
  ['lens','fov','Campo de visión',15,90,1,'°'],
  ['motion','duration','Duración',1,15,.5,' s'],
  ['motion','pace','Ritmo',.25,2,.05,'×'],
  ['motion','heading','Dirección',-180,180,1,'°'],
  ['motion','x','Inicio X',-10,10,.1,' m'],
  ['motion','z','Inicio Z',-10,10,.1,' m'],
  ['light','light','Intensidad de luz',.25,2,.05,'×']
]
function controls(){
  for(const [parent,id,title,min,max,step,unit] of sliders){
    const label=document.createElement('label')
    label.innerHTML=title+'<output id="'+id+'Val"></output><input type="range" id="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'">'
    $(parent).append(label)
    $(id).oninput=()=>{
      pause()
      const v=Number($(id).value)
      if(id==='fov'){
        camera.fov=v
        if(shot.move)edit=time>shot.duration/2?1:0
        manual();return
      }
      if(id==='duration')time=time*v/shot.duration
      shot[id]=v
      $(id+'Val').textContent=v+unit
      sync();render();save()
    }
  }
}
function sync(){
  for(const [,id,,,,,unit] of sliders)if(id!=='fov'){
    $(id).value=shot[id];$(id+'Val').textContent=shot[id]+unit
  }
  for(const id of ['actor','action','set','ratio','name','guest'])$(id).value=shot[id]
  for(const id of ['follow','move','travel','props','stop'])$(id).checked=shot[id]
  $('stop').disabled=shot.action!=='caminata_mixamo'
  $('travel').disabled=shot.action!=='caminata_mixamo'
  $('keys').hidden=!shot.move
  $('time').max=shot.duration*fps
  $('ticks').replaceChildren()
  for(let i=0;i<=4;i++){
    const tick=document.createElement('span')
    tick.textContent=+(shot.duration*i/4).toFixed(2)+'s'
    $('ticks').append(tick)
  }
  for(const id of ['kultrun','rama','mosquete','sable','granada','mosquete_mano']){
    const prop=actor.body.getObjectByName(id)
    if(prop)prop.visible=shot.props&&!['granada','mosquete_mano'].includes(id)
  }
  $('props').disabled=!['Cabral','Inti'].includes(shot.actor)
  world.mood(shot.set,shot.light)
  resize()
}
function action(){
  actor.mixer.stopAllAction()
  actor.actions.get(shot.action).reset().setEffectiveWeight(1).play()
  if(shot.action==='caminata_mixamo')actor.actions.get('reposo_mixamo').reset().setEffectiveWeight(0).play()
}
async function loadShot(index){
  pause();lock(true);tell('Preparando el set…')
  try{
    const next=library.shots[index]
    const model=await getActor(next.actor)
    if(!next.guest||next.guest===next.actor)next.guest='Sin acompañante'
    const companion=next.guest==='Sin acompañante'?null:await getActor(next.guest)
    if(actor)world.scene.remove(actor.body)
    if(guest)world.scene.remove(guest.body)
    guest=companion
    if(guest){
      world.scene.add(guest.body)
      guest.mixer.stopAllAction()
      guest.actions.get(guest.clips[0]).reset().play()
    }
    actor=model;world.scene.add(actor.body)
    library.index=index;shot=next;time=0;edit=0
    $('action').replaceChildren(...actor.clips.slice().sort((a,b)=>Number(b in labels)-Number(a in labels))
      .map(n=>new Option(labels[n]||n.replaceAll('_',' '),n)))
    if(!actor.actions.has(shot.action))shot.action=actor.clips[0]
    if(!shot.keys.length)shot.keys=[preset(),preset()]
    action();sync();setKey(0);save();tell()
  }catch(e){tell('No se pudo abrir el plano. '+e.message)}
  finally{lock(false)}
}
function list(){
  $('remove').disabled=library.shots.length<2
  $('shots').replaceChildren(...library.shots.map((s,i)=>{
    const btn=document.createElement('button'),img=new Image(),name=document.createElement('span'),sub=document.createElement('small')
    if(i===library.index)btn.className='selected'
    if(s.thumb)img.src=s.thumb
    name.textContent=s.name||'Sin título'
    sub.textContent=s.actor+'  ·  '+s.duration+' s'
    name.append(sub);btn.append(img,name)
    btn.onclick=()=>loadShot(i)
    return btn
  }))
}
function flush(){
  clearTimeout(dirty)
  const thumb=document.createElement('canvas')
  thumb.width=96;thumb.height=Math.round(96/camera.aspect)
  thumb.getContext('2d').drawImage(canvas,0,0,thumb.width,thumb.height)
  shot.thumb=thumb.toDataURL('image/jpeg',.72)
  try{localStorage.setItem(storeKey,JSON.stringify(library))}
  catch{$('saveInfo').textContent='Sin espacio. Guardá el JSON.'}
  list();dirty=false
}
function save(){clearTimeout(dirty);dirty=setTimeout(flush,180)}
window.addEventListener('pagehide',()=>{if(dirty)flush()})
function download(blob,ext){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(blob)
  link.download=(shot.name||'Plano')+'.'+ext
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
function frame(type){
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Fotograma vacío')),type,.95))
}
async function exportVideo(){
  pause();flush();lock(true)
  const original=time,frames=[],count=shot.duration*fps
  try{
    for(let i=0;i<count;i++){
      time=i/fps;render()
      tell('Renderizando · '+(i+1)+' / '+count)
      frames.push(await frame('image/jpeg'))
    }
    tell('Codificando MP4…')
    const res=await fetch('/exportar',{method:'POST',body:new Blob(frames,{type:'application/x-1810-frames'})})
    if(!res.ok||!res.headers.get('content-type')?.includes('video/mp4'))throw Error('Usá el servidor del estudio en el puerto 5181.')
    const blob=await res.blob()
    if(!blob.size)throw Error('Revisá FFmpeg.')
    download(blob,'mp4');tell()
  }catch(e){tell('Error al exportar. '+e.message);setTimeout(()=>tell(),6000)}
  finally{lock(false);seek(original)}
}
function importShot(s){
  if(!s||(s.guest&&!Array.from($('guest').options).some(o=>o.value===s.guest))||!['actor','ratio','set'].every(k=>[...$(k).options].some(o=>o.value===s[k]))||
      !Array.isArray(s.keys)||s.keys.length!==2||typeof s.name!=='string'||
      !s.keys.every(k=>Number.isFinite(k.fov)&&k.fov>=15&&k.fov<=90&&[k.eye,k.aim].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)))||
      !sliders.every(([,id,,lo,hi])=>id==='fov'||(Number.isFinite(s[id])&&s[id]>=lo&&s[id]<=hi)))throw Error()
  const clean=structuredClone(defaults)
  for(const k of Object.keys(clean))if(typeof clean[k]===typeof s[k])clean[k]=s[k]
  clean.duration=Math.round(clean.duration*2)/2
  return clean
}
controls()
$('add').onclick=()=>{
  flush()
  const copy=structuredClone(shot)
  copy.name+=' · copia'
  loadShot(library.shots.push(copy)-1)
}
$('remove').onclick=()=>{
  if(library.shots.length<2||!confirm('¿Eliminar este plano?'))return
  clearTimeout(dirty)
  library.shots.splice(library.index,1)
  loadShot(Math.max(0,library.index-1))
}
$('name').oninput=()=>{shot.name=$('name').value;save()}
$('backup').onclick=()=>download(new Blob([JSON.stringify({...shot,thumb:undefined},null,2)],{type:'application/json'}),'json')
$('open').onclick=()=>$('file').click()
$('file').onchange=async()=>{
  try{
    const file=$('file').files[0]
    if(file.size>1e6)throw Error()
    const copy=importShot(JSON.parse(await file.text()))
    flush();loadShot(library.shots.push(copy)-1)
  }catch{alert('Elegí el JSON de un plano del estudio.')}
  $('file').value=''
}
$('actor').onchange=()=>{
  shot.actor=$('actor').value
  shot.action=defaults.action
  loadShot(library.index)
}
$('action').onchange=()=>{shot.action=$('action').value;action();sync();seek(0);save()}
$('move').onchange=()=>{
  shot.move=$('move').checked
  if(!shot.move)shot.keys[0]=capture()
  sync();setKey(0);save()
}
$('follow').onchange=()=>{
  const sign=shot.follow?1:-1
  shot.keys.forEach((key,i)=>{
    const delta=position(shot.move?i*shot.duration:time).multiplyScalar(sign)
    for(const field of ['eye','aim'])key[field]=vec(key[field]).add(delta).toArray()
  })
  shot.follow=!shot.follow;pause();render();save()
}
$('guest').onchange=()=>{shot.guest=$('guest').value;loadShot(library.index)}
$('props').onchange=()=>{shot.props=$('props').checked;sync();render();save()}
$('travel').onchange=()=>{shot.travel=$('travel').checked;seek(0);save()}
$('stop').onchange=()=>{shot.stop=$('stop').checked;seek(time);save()}
for(const id of ['ratio','set'])$(id).onchange=()=>{shot[id]=$(id).value;sync();render();save()}
$('reset').onclick=$('preset').onchange=()=>{
  pause()
  if(shot.move)setKey(time>shot.duration/2?1:0)
  shot.keys[shot.move?edit:0]=preset()
  if(!shot.move)shot.keys[1]=structuredClone(shot.keys[0])
  render();save()
}
$('start').onclick=()=>setKey(0)
$('end').onclick=()=>setKey(1)
$('guides').onclick=()=>{
  $('grid').hidden=!$('grid').hidden
  $('guides').setAttribute('aria-pressed',!$('grid').hidden)
}
$('zero').onclick=()=>seek(0)
$('time').oninput=()=>seek(Number($('time').value)/fps)
$('play').onclick=play
$('photo').onclick=async()=>download(await frame('image/png'),'png')
$('video').onclick=exportVideo
window.addEventListener('keydown',e=>{
  if(locked||e.target.closest('input,select')||e.altKey||e.metaKey||e.ctrlKey)return
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)play()}
  if(e.code==='ArrowRight'||e.code==='ArrowLeft'){
    e.preventDefault();seek((Math.round(time*fps)+(e.code==='ArrowRight'?1:-1))/fps)
  }
})
new ResizeObserver(()=>{if(actor&&!locked){resize();render()}}).observe($('stage'))
lock(true)
world.ready.then(()=>loadShot(library.index)).catch(e=>tell(e.message))
$('meeting').onclick=async()=>{
  flush()
  const copy={...defaults,keys:[],name:'Encuentro · Inti',guest:'Madre',move:true,stop:true,duration:4}
  $('preset').value='side'
  await loadShot(library.shots.push(copy)-1)
  $('preset').value='duo'
  setKey(1)
  shot.keys[1]=preset()
  render();flush()
  setKey(0)
}
