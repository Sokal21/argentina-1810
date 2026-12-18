import * as T from 'three';

// One shared pixel frame. The middle 40 × 4 stays clear for the life strip.
function texture(w:number,h:number,paint:(g:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  paint(canvas.getContext('2d')!)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.magFilter=map.minFilter=T.NearestFilter
  map.generateMipmaps=false
  return map
}

let maps:{frame:T.Texture; blood:T.Texture}|undefined
export function foeBar(){
  return maps??={
    frame:texture(58,14,g=>{
      const rect=(x:number,y:number,w:number,h:number,c:string)=>{
        g.fillStyle=c
        g.fillRect(x,y,w,h)
      }
      rect(7,2,44,10,'#180f0b')
      rect(6,4,46,6,'#180f0b')
      for(let x=8;x<50;x++){
        const knot=Math.round(Math.sin(x*.55)+Math.cos(x*.24))
        rect(x,3,1,1,knot>0?'#94644a':'#69422f')
        rect(x,10,1,1,knot<0?'#764b35':'#492c20')
        if(knot===2) rect(x,2,1,1,'#583628')
      }
      const tip=[
        '  ##       ',
        '  #gg#     ',
        '  #ggG#  ##',
        '   #gg###b#',
        '### #g#Bb# ',
        '#ggg##Bb#  ',
        ' #Gg#bbB#  ',
        '  ##bBbb#  ',
        '   #Bb#B#  ',
        '  #gg##bB# ',
        ' #Gg#  #bB#',
        ' #g#    ## ',
        ' ##        ',
      ]
      const ink:Record<string,string>={'#':'#19130d',g:'#576437',G:'#a7ac5a',b:'#573426',B:'#9e6c51'}
      for(let i=0;i<2;i++){
        tip.forEach((line,y)=>[...line].forEach((c,x)=>{if(ink[c]) rect(x,y,1,1,ink[c])}))
        g.translate(58,14)
        g.rotate(Math.PI)
      }
    }),
    blood:texture(1,4,g=>{
      ;['#ff8854','#e64329','#c72e1c','#922017'].forEach((c,y)=>{
        g.fillStyle=c
        g.fillRect(0,y,1,1)
      })
    })
  }
}
