// node tools/estudio/servidor.mjs
import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import { pipeline } from 'node:stream'
const host = '127.0.0.1', port = 5181
const origin = 'http://' + host + ':' + port
let busy = false
const server = await createServer({
  configFile: false, publicDir: 'assets',
  server: { host, port, strictPort: true, cors: false },
  plugins: [{
    name: 'estudio-local',
    configureServer(server) {
      server.middlewares.use('/exportar', (req,res) => {
        const bytes = Number(req.headers['content-length'])
        if (req.method !== 'POST' || req.headers.origin !== origin ||
            req.headers['content-type'] !== 'application/x-1810-frames' ||
            !(bytes > 0 && bytes <= 384 * 1024 ** 2)) {
          res.writeHead(403).end(); return
        }
        if (busy) {res.writeHead(409).end(); return}
        busy = true
        // Only accept JPEG frames on stdin. No output file or request-controlled flags.
        const proc = spawn('ffmpeg',['-v','error','-protocol_whitelist','pipe','-f','mjpeg',
          '-framerate','24','-i','pipe:0','-frames:v','360','-an','-c:v','libx264',
          '-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-movflags','frag_keyframe+empty_moov+default_base_moof',
          '-f','mp4','pipe:1'], {timeout:120000})
        proc.stderr.pipe(process.stderr,{end:false})
        proc.on('error',()=>{if(!res.headersSent)res.writeHead(500).end()})
        res.setHeader('Content-Type','video/mp4')
        proc.stdout.pipe(res,{end:false})
        res.on('close',()=>{if(!res.writableEnded)proc.kill()})
        pipeline(req,proc.stdin,err=>{if(err)proc.kill()})
        proc.on('close',code=>{
          busy = false
          if(code) res.destroy()
          else res.end()
        })
      })
    }
  }]
})
await server.listen()
console.log(origin+'/estudio.html')
