import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

// Read the shader pass back before drawing foreground particles, so sparks stay sharp.
export async function renderSky(base, width, height, count, consume, shader = 'inti-sky.frag') {
  const browser = await chromium.launch({args:['--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage();
    await page.evaluate(({source, pixels, width, height}) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const gl = canvas.getContext('webgl2');
      if (!gl) throw Error('WebGL2 unavailable');
      const program = gl.createProgram();
      function attach(type, code) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, code);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program, shader);
      }
      attach(gl.VERTEX_SHADER, `#version 300 es
        void main() {
          vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
          gl_Position = vec4(p,0.,1.);
        }`);
      attach(gl.FRAGMENT_SHADER, source);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,width,height,0,gl.RGB,gl.UNSIGNED_BYTE,
        Uint8Array.from(atob(pixels), c => c.charCodeAt(0)));
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      for (const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
      const phase = gl.getUniformLocation(program,'phase');
      const rgba = new Uint8Array(width*height*4);
      const rgb = new Uint8Array(width*height*3);
      window.render = t => {
        gl.uniform1f(phase,t);
        gl.drawArrays(gl.TRIANGLES,0,3);
        gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
        for(let i=0,j=0;i<rgba.length;i+=4){
          rgb[j++]=rgba[i]; rgb[j++]=rgba[i+1]; rgb[j++]=rgba[i+2];
        }
        let text='';
        for(let i=0;i<rgb.length;i+=8192)text+=String.fromCharCode(...rgb.subarray(i,i+8192));
        return btoa(text);
      };
    },{source:readFileSync(new URL(shader,import.meta.url),'utf8'),pixels:base.toString('base64'),width,height});
    for(let i=0;i<=count;i++){
      const data=await page.evaluate(t=>window.render(t),2*Math.PI*(i%count)/count);
      await consume(i,Buffer.from(data,'base64'));
    }
  } finally { await browser.close(); }
}
