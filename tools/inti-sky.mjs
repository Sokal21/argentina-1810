// Run from the project root with node tools/inti-sky.mjs. Requires ffmpeg and Playwright Chromium.
import { renderSky } from './inti-render.mjs';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
const stem = 'assets/historia/inti/la-ultima-esperanza-cielo';
const W = 512, H = 288, fps = 24, seconds = 8, total = fps * seconds;
const {sin, cos, PI, pow, exp, round, min, max} = Math, tau = 2 * PI;
const raw = ['-f','rawvideo','-pix_fmt','rgb24'];
const base = execFileSync('ffmpeg',['-v','error','-i',stem+'.png',...raw,'-']);
const rgb = Buffer.alloc(W*H*3);
let seed = 1879;
const random = () => (seed = 16807 * seed % 2147483647) / 2147483647;
const list = (n,fn) => Array.from({length:n},(_,i)=>fn(i));
const flames = [[64,150,21,21],[144,172,12,10]];
const tongues = flames.flatMap(([cx,y,w,h])=>list(w,i=>({
  x:cx-w+i*2, y:y-round(1.5*cos(i)), h:h*(0.38+random()*0.72)*(1-0.55*Math.abs(i/w*2-1)),
  phase:random()*tau, speed:8+Math.floor(random()*9)
})));
const sparks = list(100,i=>({
  from:flames[i%4===0?1:0], dx:2*random()-1, phase:random(), speed:2+Math.floor(random()*4),
  rise:22+random()*81, drift:8+random()*47, hot:random()
}));
const wisps = list(14,()=>({phase:random(),dx:random()*2-1, speed:2+Math.floor(random()*3)}));
const fire=[1,.40,.09], gold=[1,.77,.35], cyan=[.25,.9,1], red=[1,.13,.04];
function add(x,y,c,v){
  if(x<0||x>=W||y<0||y>=H)return;
  const k=(x+W*y)*3;
  for(let j=0;j<3;j++)rgb[k+j]=max(0,min(255,round(rgb[k+j]+v*c[j])));
}
function glow(x,y,r,c,v,aspect=1){
  for(let j=max(0,Math.floor(y-r*aspect));j<=min(H-1,y+r*aspect);j++){
    for(let i=max(0,Math.floor(x-r));i<=min(W-1,x+r);i++){
      const d=1-((i-x)**2+((j-y)/aspect)**2)/(r*r);
      if(d>0)add(i,j,c,v*d*d);
    }
  }
}
function frame(f){
  const u=f/total, a=tau*u;
  for(const [i,[x,y,w]] of flames.entries()){
    const light=1+.21*sin(11*a+i)+.15*cos(19*a+4*i)+.08*sin(33*a);
    glow(x,y-5,w*2.4,fire,36*light);
    glow(x+9,223,w*3.4,fire,14*light,.22);
    glow(x+34,193,w*1.4,fire,8*light);
  }
  for(const p of tongues){
    const t=p.speed*a+p.phase,h=p.h*(.76+.25*sin(t)+.17*sin(t*2));
    for(let j=0;j<h;j++){
      const q=j/h,x=round(p.x+q*(3+2*sin(t-4*q)+1.5*cos(p.phase+q*6)));
      const v=(1-q*.74)*(88+33*cos(t));
      add(x,p.y-j,fire,v);
      if(q<.68)add(x-1,p.y-j,fire,v*.69);
      if(q<.32)add(x,p.y-j,gold,v*.67);
    }
  }
  for(const p of sparks){
    const t=(u*p.speed+p.phase)%1,[cx,cy,w]=p.from;
    const x=round(cx+p.dx*w+t*t*p.drift+t*4*sin(12*t+p.dx*5));
    const y=round(cy-3-t*p.rise);
    const v=pow(sin(PI*t),.7)*(80+p.hot*158)*(.8+.2*cos(26*t));
    add(x,y,p.hot>.7?gold:fire,v);
    if(p.hot>.53)add(x,y+1,fire,v*.45);
    if(p.hot>.86)glow(x,y,3,fire,v*.12);
  }
  const pulse=(.5+.5*sin(3*a-.4))**2;
  const glint=pulse**6;
  glow(290,134,28+9*pulse,cyan,12+39*pulse);
  glow(290,130,8,cyan,32+100*pulse);
  glow(290,130,14,cyan,125*glint,.09);
  glow(290,130,1.3,cyan,150*glint,6);
  glow(290,154,9,cyan,15+48*pulse,1.25);
  // Grazing light on the exposed shoulder and silver trim.
  for(let y=149;y<177;y++)for(let x=254;x<285;x++){
    const k=(y*W+x)*3;
    if(base[k+2]>base[k]+7 && base[k+2]<115)
      add(x,y,cyan,(9+65*pulse)*exp(-((x-279)**2+(y-158)**2)/220));
  }
  glow(290,133,16,cyan,22+20*pulse);
  glow(288,140,6,cyan,21+22*pulse);
  glow(280,160,12,cyan,6+8*pulse);
  for(const p of wisps){
    const t=(p.phase+p.speed*u)%1;
    const x=round(290+7*p.dx+3*sin(t*tau+p.dx)), y=round(138-27*t);
    const v=sin(t*PI)**2*(.6+.4*pulse);
    glow(x,y,2.6,cyan,38*v);
    add(x,y,cyan,208*v);
  }
  const omen=pow(.5+.5*cos(a-PI*1.21),5)*(.94+.06*sin(9*a));
  for(const x of [393,404]){
    glow(x,37.5,10,red,40*omen);
    glow(x,37.5,4,red,96*omen,.76);
    glow(x,37,6,red,66*omen**3,.19);
    add(x,37,[1,.47,.24],185*omen);
    add(x,38,[1,.28,.12],160*omen);
  }
  return rgb;
}

const input=['-v','error','-y',...raw,'-s','512x288','-r',String(fps),'-i','pipe:0'];
const scale=['-vf','scale=2048:1152:flags=neighbor'];

const video=spawn('ffmpeg',[...input,...scale,'-c:v','libx264','-preset','fast','-crf','13','-pix_fmt','yuv420p','-movflags','+faststart',stem+'-bruma.mp4'],{stdio:['pipe','ignore','inherit']});
const closed=once(video,'close');
let first;
try {
  await renderSky(base,W,H,total,async (i,sky)=>{
    sky.copy(rgb);
    const pixels=Buffer.from(frame(i));
    if(i===0)first=pixels;
    if(i===total){
      if(!first.equals(pixels))throw Error('Loop seam');
      return;
    }
    if(i===116)execFileSync('ffmpeg',[...input,...scale,'-frames:v','1',stem+'-bruma.png'],{input:pixels});
    if(!video.stdin.write(pixels))await once(video.stdin,'drain');
  });
} finally { video.stdin.end(); }
if((await closed)[0])throw Error('Encoding failed');
