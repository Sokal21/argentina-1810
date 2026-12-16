// Run with node tools/inti-column.mjs from the project root.
import { renderSky } from './inti-render.mjs';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
const stem = 'assets/historia/inti/la-columna';
const raw = ['-f','rawvideo','-pix_fmt','rgb24'];
const base = execFileSync('ffmpeg',['-v','error','-i',stem+'.png',...raw,'-']);
const video = spawn('ffmpeg',['-v','error','-y',...raw,'-s','512x288','-r','24','-i','pipe:0',
  '-vf','scale=2048:1152:flags=neighbor','-c:v','libx264','-preset','fast','-crf','13',
  '-pix_fmt','yuv420p','-movflags','+faststart',stem+'-sol-intro.mp4'],{stdio:['pipe','ignore','inherit']});
const closed = once(video,'close');
let seed = 1879;
const rand = () => (seed = seed*16807 % 2147483647)/2147483647;
const motes = Array.from({length:89},(_,i)=>({
  magic:i<12, x:rand(), y:rand(), start:rand(), speed:rand()
}));
try {
  await renderSky(base,512,288,96,async(i,rgb)=>{
    if(i===96)return;
    for(const m of motes){
      const t = (m.start+i/96)%1;
      const x = Math.round(m.magic ? 383+m.x*13+5*t : m.x*480-70+t*(90+132*m.speed));
      const y = Math.round(m.magic ? 64-32*t : 48+m.y*212-t*65+3*Math.sin(9*t+m.x*12));
      if(x<1||x>511||y<0||y>286)continue;
      const k = (y*512+x)*3;
      const brightness = 166*Math.sin(Math.PI*t)**2;
      const tint = m.magic ? [.2,.9,1] : [1,.62,.23];
      for(let j=0;j<3;j++){
        rgb[k+j]=Math.min(255,rgb[k+j]+brightness*tint[j]);
        if(!m.magic && m.speed>.55)rgb[k+j-3]=Math.min(255,rgb[k+j-3]+brightness*tint[j]*.48);
      }
    }
    if(i===42)execFileSync('ffmpeg',['-v','error','-y',...raw,'-s','512x288','-i','pipe:0',
      '-vf','scale=2048:1152:flags=neighbor','-frames:v','1',stem+'-sol.png'],{input:rgb});
    if(!video.stdin.write(rgb))await once(video.stdin,'drain');
  },'inti-column.frag');
} finally { video.stdin.end(); }
if((await closed)[0])throw Error('Encoding failed');
