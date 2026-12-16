#version 300 es
precision highp float;
uniform sampler2D art;
uniform float phase;
out vec4 color;

float oval(vec2 p, vec2 centre, vec2 radius) {
  vec2 d = (p-centre)/radius;
  return exp(-dot(d,d));
}
void main(){
  vec2 p = gl_FragCoord.xy - .5;
  vec2 uv = p;
  float t = phase;
  float wind = sin(.23*p.x-3.*t)+.4*sin(.38*p.x-5.*t);
  // Pin the cloth at the shoulder, and the tiny flag at its pole.
  uv.y += 2.3*wind*smoothstep(431.,462.,p.x)*oval(p,vec2(458,91),vec2(20,14));
  uv.y += 1.3*sin(.62*p.x-3.*t)*smoothstep(198.,205.,p.x)*oval(p,vec2(205,110),vec2(5,5));
  uv.x -= wind*smoothstep(217.,245.,p.y)*(1.-smoothstep(244.,283.,p.y))*(1.-smoothstep(160.,230.,p.x));
  vec3 c = texture(art,(uv+.5)/vec2(textureSize(art,0))).rgb;
  float haze = oval(p,vec2(244,208),vec2(97,18))+oval(p,vec2(161,156),vec2(55,16))+oval(p,vec2(211,117),vec2(50,9));
  float dust = .45+.23*sin(.088*p.x+.18*p.y-2.*t)+.19*sin(.13*p.x-.26*p.y-3.*t)+.12*cos(.29*p.x+.1*p.y-4.*t);
  c += vec3(.24,.13,.065)*haze*dust*smoothstep(.08,.38,c.r);
  // A warm corona and shafts above the ridge, plus lens bloom across its silhouette.
  vec2 sun = vec2(133.,78.);
  vec2 delta = p-sun;
  float radius = length(delta);
  float warmth = .5-.5*cos(t);
  float sky = smoothstep(.24,.49,c.r)*(1.-smoothstep(80.,89.,p.y));
  float angle = atan(delta.y,delta.x+.001);
  float rays = pow(.5+.5*cos(17.*angle+.6*sin(t)+1.4*sin(5.*angle)),7.)
             + .45*pow(.5+.5*sin(31.*angle-.8*cos(t)),4.);
  float air = oval(p,sun,vec2(86.,50.)*(.85+.28*warmth));
  float corona = exp(-max(radius-14.,0.)/(9.+9.*warmth));
  float shaft = rays*exp(-max(radius-18.,0.)/37.)*smoothstep(13.,22.,radius);
  float glint = oval(p,sun,vec2(83.,1.7));
  c += vec3(1.,.39,.075)*air*(.34+.25*warmth)*(.26+.74*sky);
  c += vec3(1.,.64,.20)*corona*(.78+.37*warmth)*(.14+.86*sky);
  c += vec3(1.,.70,.26)*shaft*sky*(.36+.44*warmth);
  c += vec3(1.,.79,.46)*glint*(.24+.45*warmth);
  c += vec3(.5,.68,.77)*oval(p,sun,vec2(16.))*sky;
  float pulse = pow(.5+.5*sin(2.*t-.95),2.);
  vec2 d = p-vec2(389,54);
  vec3 blue = vec3(.24,.88,1.);
  c += blue*(.36*oval(p,vec2(389,54),vec2(16))*pulse+.16*oval(p,vec2(393,75),vec2(11,13))*pulse);
  c += blue*.83*pow(pulse,5.)*(exp(-abs(d.x)*.15-abs(d.y)*2.)+exp(-abs(d.y)*.2-abs(d.x)*2.));
  color=vec4(c,1.);
}
